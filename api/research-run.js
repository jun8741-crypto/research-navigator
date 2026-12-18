import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  localResearchDashboardEnabled,
  resolveArtifactPath,
  resolveRunDirectory,
  trustedRunsRoot,
} from './_localResearch.js';

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const STAGES = ['ingestion', 'profile', 'idea', 'design', 'equipment', 'zeus', 'plan', 'review', 'audit'];
const ARTIFACTS = [
  'manifest.json',
  'profile/profile.json', 'profile/evidence.md',
  'idea/candidates.json', 'idea/selected.json',
  'design/design.json',
  'equipment/equipment.json',
  'zeus/equipment-evidence.json', 'zeus/evidence.md',
  'plan/nrf-plan.json', 'plan/nrf-plan.md',
  'review/history.json', 'review/final-review.md',
  'audit/final-audit.md', 'audit/findings.json',
  ...STAGES.map((stage) => `proof/${stage}.proof.json`),
];
const SOURCE_ARTIFACTS = new Set(ARTIFACTS.filter((item) => !item.startsWith('proof/')));
const SNAPSHOT_REF = /^snapshots\/([0-9TZ-]+-[a-z]+)$/;

async function availableRuns(root) {
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });
    const runs = await Promise.all(entries
      .filter((entry) => entry.isDirectory() && RUN_ID.test(entry.name))
      .map(async (entry) => {
        try {
          const runDir = await resolveRunDirectory(root, entry.name);
          const runJson = runDir && await resolveArtifactPath(runDir, 'run.json');
          if (!runJson) return null;
          const stat = await fs.stat(runJson);
          return { id: entry.name, updatedAt: stat.mtime.toISOString() };
        } catch { return null; }
      }));
    return runs.filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch { return []; }
}

async function readJson(runDir, relativePath) {
  const file = await resolveArtifactPath(runDir, relativePath);
  try { return file ? JSON.parse(await fs.readFile(file, 'utf8')) : null; } catch { return null; }
}

async function readText(runDir, relativePath) {
  const file = await resolveArtifactPath(runDir, relativePath);
  try { return file ? await fs.readFile(file, 'utf8') : ''; } catch { return ''; }
}

async function hashArtifact(runDir, relativePath) {
  if (!SOURCE_ARTIFACTS.has(relativePath)) return null;
  const file = await resolveArtifactPath(runDir, relativePath);
  if (!file) return null;
  try { return crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'); } catch { return null; }
}

function asArray(value) { return Array.isArray(value) ? value : []; }
// ZEUS 링크는 화면에서 그대로 href가 된다. javascript: 같은 주소가 섞이지 않도록 https와 ZEUS 호스트만 통과시킨다.
export function safeZeusUrl(value) {
  try {
    const url = new URL(String(value ?? ''));
    return url.protocol === 'https:' && url.hostname === 'www.zeus.go.kr' ? url.href : '';
  } catch {
    return '';
  }
}
function textValue(value, fallback = '') {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (!value || typeof value !== 'object') return fallback;
  return textValue(value.text ?? value.primary ?? value.objective ?? value.gap ?? value.description ?? value.name, fallback);
}
function displayList(values) { return asArray(values).map((value) => textValue(value)).filter(Boolean); }
// 감사 문서의 판정 표기는 런마다 다르다. 라벨형("## Classification: WARN — 부연",
// "## 판정: WARN")을 먼저 보고, 없으면 판정 전용 섹션("## Verdict" 아래 "**WARN**") 본문을 읽는다.
// 하위 근거 헤딩("## PASS — state_predecessors")을 전체 판정으로 오인하지 않도록 둘 다 앵커를 건다.
function auditStatus(markdown) {
  const text = String(markdown || '');
  const labeled = text.match(/^#{1,6}[ \t]*(?:Classification|판정)[ \t]*[:\uff1a][ \t]*\*{0,2}(PASS|WARN|BLOCKED)\b/im);
  if (labeled) return labeled[1].toUpperCase();
  const section = text.match(/^#{1,6}[ \t]*(?:Verdict|판정)[ \t]*$\n([\s\S]*?)(?=\n#{1,6}[ \t]|(?![\s\S]))/im);
  const inSection = section?.[1].match(/\b(PASS|WARN|BLOCKED)\b/i);
  return inSection ? inSection[1].toUpperCase() : 'UNKNOWN';
}

function expertiseTiers(tiers) {
  return asArray(tiers).flatMap((tier) => {
    if (Array.isArray(tier?.areas)) return tier.areas.map((area) => ({
      level: textValue(tier.tier, '확인 필요'), area: textValue(area.name), duration: textValue(area.duration), detail: textValue(area.scope),
    }));
    return [{ level: textValue(tier?.level, '확인 필요'), area: textValue(tier?.area), duration: textValue(tier?.duration), detail: textValue(tier?.scope) }];
  }).filter((tier) => tier.area);
}

function selectedIdea(idea) {
  const selected = idea?.selected || idea;
  return selected && typeof selected === 'object' ? {
    title: selected.title || '', researchQuestion: selected.research_question || '', hypothesisDirection: selected.hypothesis_direction || '',
    feasibility: selected.feasibility || null, evidenceGaps: asArray(selected.evidence_gaps),
  } : null;
}

function reviewSummary(history) {
  const source = Array.isArray(history) ? history : history?.iterations;
  const iterations = asArray(source).map((item) => ({
    iteration: Number(item.iteration) || 0, total: item.total ?? item.scores?.total ?? null, scores: item.scores || {},
    blockingIssues: asArray(item.blocking_issues), stopReason: item.stop_reason || '',
  }));
  return { disclaimer: history?.rubric_disclaimer || '', rubric: history?.rubric || {}, iterations };
}

async function proofSummary(runDir) {
  return Promise.all(STAGES.map(async (stage) => {
    const proof = await readJson(runDir, `proof/${stage}.proof.json`);
    if (!proof || proof.kind !== 'research-navigator-proof' || proof.stage !== stage || !proof.artifact_hashes || typeof proof.artifact_hashes !== 'object') {
      return { stage, status: 'missing', createdAt: null, artifactCount: 0, changed: [] };
    }
    const entries = Object.entries(proof.artifact_hashes).filter(([relative]) => SOURCE_ARTIFACTS.has(relative));
    const comparisons = await Promise.all(entries.map(async ([relative, expected]) => [relative, expected === await hashArtifact(runDir, relative)]));
    const changed = comparisons.filter(([, matches]) => !matches).map(([relative]) => relative);
    return { stage, status: changed.length ? 'stale' : 'pass', createdAt: proof.created_at || null, artifactCount: entries.length, changed };
  }));
}

async function approvalFingerprint(runDir, inputArtifacts) {
  if (!Array.isArray(inputArtifacts) || !inputArtifacts.length || inputArtifacts.some((item) => !SOURCE_ARTIFACTS.has(item))) return null;
  const values = await Promise.all([...inputArtifacts].sort().map(async (relative) => [relative, await hashArtifact(runDir, relative)]));
  if (values.some(([, digest]) => !digest)) return null;
  const hash = crypto.createHash('sha256');
  for (const [relative, digest] of values) hash.update(relative).update('\0').update(Buffer.from(digest, 'hex'));
  return hash.digest('hex');
}

async function gateSummary(runDir, approvals) {
  return Promise.all(Object.entries(approvals || {}).map(async ([gate, approval]) => {
    const scope = approval?.scope;
    if (!scope || typeof scope !== 'object') return { gate, status: 'legacy', approvedAt: approval?.approved_at || null, scoped: false };
    const current = await approvalFingerprint(runDir, scope.input_artifacts);
    const stale = !current || current !== scope.input_fingerprint;
    return {
      gate, status: stale ? 'stale' : 'pass', approvedAt: approval?.approved_at || null, scoped: true,
      action: textValue(scope.action), destination: textValue(scope.destination),
      allowedCount: asArray(scope.allowed_actions).length, forbiddenCount: asArray(scope.forbidden_actions).length,
      inputCount: asArray(scope.input_artifacts).length,
    };
  }));
}

async function findingsSummary(runDir) {
  const findings = await readJson(runDir, 'audit/findings.json');
  const items = asArray(findings?.findings).slice(0, 30).map((finding) => ({
    id: textValue(finding?.id), severity: textValue(finding?.severity, 'info'), artifact: textValue(finding?.artifact),
    owner: textValue(finding?.owner), invalidateFrom: textValue(finding?.invalidate_from),
    requiresHumanApproval: finding?.requires_human_approval === true,
    message: textValue(finding?.message).slice(0, 360),
  })).filter((finding) => finding.id);
  return { status: textValue(findings?.status, items.length ? 'WARN' : 'UNKNOWN'), count: items.length, items };
}

async function snapshotSummary(runDir, lastKnownGood) {
  const entries = Object.entries(lastKnownGood || {}).filter(([stage, reference]) => STAGES.includes(stage) && typeof reference === 'string' && SNAPSHOT_REF.test(reference));
  return Promise.all(entries.map(async ([stage, reference]) => {
    const snapshotId = SNAPSHOT_REF.exec(reference)?.[1];
    const manifest = snapshotId ? await readJson(runDir, `${reference}/snapshot.json`) : null;
    if (!manifest || manifest.kind !== 'research-navigator-snapshot' || manifest.stage !== stage || !manifest.files || typeof manifest.files !== 'object') {
      return { stage, snapshotId: snapshotId || '', status: 'missing', changed: [], missing: [] };
    }
    const comparisons = await Promise.all(Object.entries(manifest.files)
      .filter(([relative]) => SOURCE_ARTIFACTS.has(relative))
      .map(async ([relative, expected]) => [relative, await hashArtifact(runDir, relative), expected]));
    const missing = comparisons.filter(([, actual]) => !actual).map(([relative]) => relative);
    const changed = comparisons.filter(([, actual, expected]) => actual && actual !== expected).map(([relative]) => relative);
    return { stage, snapshotId, createdAt: manifest.created_at || null, status: changed.length || missing.length ? 'changed' : 'pass', changed, missing };
  }));
}

export async function buildRunDashboard(runDir) {
  try { runDir = await fs.realpath(runDir); } catch { return null; }
  const [run, profile, selected, design, equipment, zeus, plan, history, profileEvidence, zeusEvidence, finalReview, finalAudit] = await Promise.all([
    readJson(runDir, 'run.json'), readJson(runDir, 'profile/profile.json'), readJson(runDir, 'idea/selected.json'),
    readJson(runDir, 'design/design.json'), readJson(runDir, 'equipment/equipment.json'), readJson(runDir, 'zeus/equipment-evidence.json'),
    readJson(runDir, 'plan/nrf-plan.json'), readJson(runDir, 'review/history.json'), readText(runDir, 'profile/evidence.md'),
    readText(runDir, 'zeus/evidence.md'), readText(runDir, 'review/final-review.md'), readText(runDir, 'audit/final-audit.md'),
  ]);
  if (!run) return null;
  const [proofs, gates, findings, snapshots] = await Promise.all([
    proofSummary(runDir), gateSummary(runDir, run.approvals), findingsSummary(runDir), snapshotSummary(runDir, run.last_known_good),
  ]);
  const equipmentItems = asArray(equipment?.equipment);
  const planSections = asArray(plan?.sections).map((section) => ({ title: section.title || '', content: section.content || '', claimStatus: section.claim_status || 'needs_confirmation', sources: asArray(section.source_artifacts) }));
  const artifactAvailability = await Promise.all(ARTIFACTS.map(async (relativePath) => {
    try {
      const file = await resolveArtifactPath(runDir, relativePath);
      if (!file) return { path: relativePath, available: false, updatedAt: null };
      const stat = await fs.stat(file);
      return { path: relativePath, available: true, updatedAt: stat.mtime.toISOString() };
    } catch { return { path: relativePath, available: false, updatedAt: null }; }
  }));
  return {
    run: { id: run.run_id || path.basename(runDir), activeStage: run.active_stage, updatedAt: run.updated_at || null, stages: run.stages || {}, approvalCount: Object.keys(run.approvals || {}).length, artifactContractVersion: run.artifact_contract_version || 'legacy' },
    assurance: { proofs, gates, findings, snapshots },
    profile: profile ? { summary: textValue(profile.summary), expertise: asArray(profile.expertise), expertiseTier: expertiseTiers(profile.expertise_tier), unresolvedQuestions: displayList(profile.needs_confirmation || profile.unresolved_questions || profile._meta?.narrative_unresolved_questions), evidence: profileEvidence } : null,
    idea: selectedIdea(selected),
    design: design ? { researchQuestion: design.research_question || '', hypothesis: textValue(design.hypothesis), objectives: displayList(design.objectives), riskCount: asArray(design.risks).length, unresolvedQuestions: asArray(design.unresolved_questions) } : null,
    equipment: equipment ? { total: equipmentItems.length, required: equipmentItems.filter((item) => item.priority === 'required').length, resourceGaps: asArray(equipment.resource_gaps).map((gap) => { if (!gap || typeof gap !== 'object') return textValue(gap); const resource = textValue(gap.resource); const detail = textValue(gap.gap ?? gap.description); return resource && detail ? `${resource}: ${detail}` : resource || detail; }).filter(Boolean), accessValidationPlan: asArray(equipment.access_validation_plan) } : null,
    zeus: zeus ? { status: zeus.evidence_status || 'needs_confirmation', entries: asArray(zeus.entries).map((entry) => ({ equipment: entry.equipment || '', priority: entry.priority || '', url: safeZeusUrl(entry.zeus_search_url), accessedAt: entry.accessed_at || null, accessStatus: entry.access_status || 'unverified' })), unresolvedQuestions: asArray(zeus.unresolved_questions), evidence: zeusEvidence } : null,
    plan: plan ? { activeNoticeStatus: plan.active_notice_status || 'unverified', sections: planSections, unresolvedClaims: asArray(plan.unresolved_claims) } : null,
    review: { ...reviewSummary(history), finalReview }, audit: { status: auditStatus(finalAudit), content: finalAudit }, artifacts: artifactAvailability,
  };
}

export default async function handler(req, res) {
  if (!localResearchDashboardEnabled()) return res.status(404).json({ error: 'not found' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'method not allowed' });
  let root;
  try { root = await trustedRunsRoot(); } catch { return res.status(404).json({ error: 'run not found' }); }
  const runs = await availableRuns(root);
  const requestedRunId = String(req.query?.runId || 'latest').trim();
  const runId = requestedRunId === 'latest' ? runs[0]?.id : requestedRunId;
  if (!runId || !RUN_ID.test(runId)) return res.status(400).json({ error: 'valid runId required' });
  const runDir = await resolveRunDirectory(root, runId);
  if (!runDir) return res.status(404).json({ error: 'run not found' });
  const dashboard = await buildRunDashboard(runDir);
  if (!dashboard) return res.status(404).json({ error: 'run not found' });
  dashboard.availableRuns = runs;
  res.setHeader('Cache-Control', 'no-store, private, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).json(dashboard);
}
