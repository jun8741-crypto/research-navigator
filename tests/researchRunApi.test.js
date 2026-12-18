import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import handler, { buildRunDashboard, safeZeusUrl } from '../api/research-run.js';

function mockRes() {
  return {
    statusCode: 200, body: null, headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(key, value) { this.headers[key] = value; },
  };
}

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rn-dashboard-'));
  const run = path.join(root, 'nrf-test-001');
  for (const dir of ['profile', 'idea', 'design', 'equipment', 'zeus', 'plan', 'review', 'audit']) await fs.mkdir(path.join(run, dir), { recursive: true });
  const json = (relative, value) => fs.writeFile(path.join(run, relative), JSON.stringify(value), 'utf8');
  await json('run.json', { run_id:'nrf-test-001', active_stage:null, updated_at:'2026-08-02T00:00:00Z', stages:{ audit:{ status:'done' } }, approvals:{} });
  await json('profile/profile.json', { summary:'요약', expertise_tier:[{ area:'XRD', level:'주력', duration:'3년' }], _meta:{ narrative_unresolved_questions:[] } });
  await json('idea/selected.json', { selected:{ title:'주제', research_question:'질문', hypothesis_direction:'가설', feasibility:{ rationale:'가능' }, evidence_gaps:[] } });
  await json('design/design.json', { research_question:'질문', hypothesis:'가설', objectives:['목표'], risks:[{}], unresolved_questions:[] });
  await json('equipment/equipment.json', { equipment:[{ priority:'required' }, { priority:'optional' }], resource_gaps:[], access_validation_plan:[] });
  await json('zeus/equipment-evidence.json', { evidence_status:'needs_confirmation', unresolved_questions:['접근성 미확정'], entries:[{ equipment:'TEM', priority:'required', zeus_search_url:'https://www.zeus.go.kr/search?keyword=TEM', accessed_at:'2026-08-02T00:00:00Z', access_status:'unverified' }] });
  await json('plan/nrf-plan.json', { active_notice_status:'unverified', sections:[{ title:'필요성', content:'내용', claim_status:'inferred', source_artifacts:[] }], unresolved_claims:['공고 확인'] });
  await json('review/history.json', { rubric_disclaimer:'비공식', rubric:{ a:100 }, iterations:[{ iteration:1, scores:{ total:76 }, blocking_issues:[], stop_reason:'근거 공백' }] });
  await fs.writeFile(path.join(run, 'audit/final-audit.md'), '# Research Navigator Final Audit\n\n## Classification: WARN\n');
  return { root, run };
}

test('research-run: local run artifact summary is safe and structured', async (t) => {
  const { root, run } = await fixture();
  t.after(() => fs.rm(root, { recursive:true, force:true }));
  const dashboard = await buildRunDashboard(run);
  assert.equal(dashboard.run.id, 'nrf-test-001');
  assert.equal(dashboard.equipment.required, 1);
  assert.equal(dashboard.review.iterations[0].total, 76);
  assert.equal(dashboard.audit.status, 'WARN');
  assert.equal(dashboard.zeus.entries[0].url, 'https://www.zeus.go.kr/search?keyword=TEM');
});

test('research-run: missing dashboard gate never exposes local artifacts', async (t) => {
  const previousLocal = process.env.LOCAL_DEV;
  const previousDashboard = process.env.LOCAL_RESEARCH_DASHBOARD;
  process.env.LOCAL_DEV = '1';
  delete process.env.LOCAL_RESEARCH_DASHBOARD;
  t.after(() => {
    if (previousLocal === undefined) delete process.env.LOCAL_DEV; else process.env.LOCAL_DEV = previousLocal;
    if (previousDashboard === undefined) delete process.env.LOCAL_RESEARCH_DASHBOARD; else process.env.LOCAL_RESEARCH_DASHBOARD = previousDashboard;
  });
  const res = mockRes();
  await handler({ method:'GET', query:{ runId:'nrf-test-001' } }, res);
  assert.equal(res.statusCode, 404);
});

test('research-run: local mode rejects invalid run IDs', async (t) => {
  const previous = process.env.LOCAL_DEV;
  const previousDashboard = process.env.LOCAL_RESEARCH_DASHBOARD;
  process.env.LOCAL_DEV = '1';
  process.env.LOCAL_RESEARCH_DASHBOARD = '1';
  t.after(() => {
    if (previous === undefined) delete process.env.LOCAL_DEV; else process.env.LOCAL_DEV = previous;
    if (previousDashboard === undefined) delete process.env.LOCAL_RESEARCH_DASHBOARD; else process.env.LOCAL_RESEARCH_DASHBOARD = previousDashboard;
  });
  const res = mockRes();
  await handler({ method:'GET', query:{ runId:'../secrets' } }, res);
  assert.equal(res.statusCode, 400);
});

test('research-run: local mode resolves latest run and lists available runs', async (t) => {
  const { root } = await fixture();
  const previousLocal = process.env.LOCAL_DEV;
  const previousDashboard = process.env.LOCAL_RESEARCH_DASHBOARD;
  const previousRoot = process.env.RESEARCH_NAVIGATOR_RUNS_DIR;
  process.env.LOCAL_DEV = '1';
  process.env.LOCAL_RESEARCH_DASHBOARD = '1';
  process.env.RESEARCH_NAVIGATOR_RUNS_DIR = root;
  t.after(() => {
    fs.rm(root, { recursive:true, force:true });
    if (previousLocal === undefined) delete process.env.LOCAL_DEV; else process.env.LOCAL_DEV = previousLocal;
    if (previousDashboard === undefined) delete process.env.LOCAL_RESEARCH_DASHBOARD; else process.env.LOCAL_RESEARCH_DASHBOARD = previousDashboard;
    if (previousRoot === undefined) delete process.env.RESEARCH_NAVIGATOR_RUNS_DIR; else process.env.RESEARCH_NAVIGATOR_RUNS_DIR = previousRoot;
  });
  const res = mockRes();
  await handler({ method:'GET', query:{ runId:'latest' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.run.id, 'nrf-test-001');
  assert.deepEqual(res.body.availableRuns.map((run) => run.id), ['nrf-test-001']);
  assert.equal(res.headers['Cache-Control'], 'no-store, private, max-age=0');
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
});

test('research-run: deployed runtime remains closed even with both local flags', async (t) => {
  const previousLocal = process.env.LOCAL_DEV;
  const previousDashboard = process.env.LOCAL_RESEARCH_DASHBOARD;
  const previousVercel = process.env.VERCEL;
  process.env.LOCAL_DEV = '1';
  process.env.LOCAL_RESEARCH_DASHBOARD = '1';
  process.env.VERCEL = '1';
  t.after(() => {
    if (previousLocal === undefined) delete process.env.LOCAL_DEV; else process.env.LOCAL_DEV = previousLocal;
    if (previousDashboard === undefined) delete process.env.LOCAL_RESEARCH_DASHBOARD; else process.env.LOCAL_RESEARCH_DASHBOARD = previousDashboard;
    if (previousVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = previousVercel;
  });
  const res = mockRes();
  await handler({ method:'GET', query:{ runId:'latest' } }, res);
  assert.equal(res.statusCode, 404);
});

test('research-run: rich workflow artifacts are normalized for dashboard display', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rn-dashboard-rich-'));
  const run = path.join(root, 'nrf-rich-001');
  for (const dir of ['profile', 'idea', 'design', 'equipment', 'zeus', 'plan', 'review', 'audit']) await fs.mkdir(path.join(run, dir), { recursive: true });
  const json = (relative, value) => fs.writeFile(path.join(run, relative), JSON.stringify(value), 'utf8');
  await json('run.json', { run_id:'nrf-rich-001', active_stage:null, updated_at:'2026-08-02T00:00:00Z', stages:{ audit:{ status:'done' } }, approvals:{} });
  await json('profile/profile.json', {
    summary:{ text:'근거 기반 연구자 요약' },
    expertise_tier:[{ tier:'primary', areas:[{ name:'XRD', duration:'약 3년', scope:'주력 구조 분석' }] }],
    needs_confirmation:['장비 직접 운용 범위 확인'],
  });
  await json('design/design.json', {
    research_question:'질문',
    hypothesis:{ primary:'검증 가능한 가설', interpretation_limit:'인과 기전으로 단정하지 않음' },
    objectives:[{ objective:'목표 1' }], risks:[{}], unresolved_questions:[],
  });
  await json('equipment/equipment.json', {
    equipment:[{ priority:'required' }],
    resource_gaps:[{ resource:'TEM', gap:'접근성 미확정' }],
    access_validation_plan:[],
  });
  await json('review/history.json', [{ iteration:1, total:74, max_score:100, stop_reason:'근거 공백으로 중단' }]);
  const dashboard = await buildRunDashboard(run);
  t.after(() => fs.rm(root, { recursive:true, force:true }));

  assert.equal(dashboard.profile.summary, '근거 기반 연구자 요약');
  assert.deepEqual(dashboard.profile.expertiseTier, [{ level:'primary', area:'XRD', duration:'약 3년', detail:'주력 구조 분석' }]);
  assert.deepEqual(dashboard.profile.unresolvedQuestions, ['장비 직접 운용 범위 확인']);
  assert.equal(dashboard.design.hypothesis, '검증 가능한 가설');
  assert.deepEqual(dashboard.design.objectives, ['목표 1']);
  assert.deepEqual(dashboard.equipment.resourceGaps, ['TEM: 접근성 미확정']);
  assert.equal(dashboard.review.iterations[0].total, 74);
  assert.equal(dashboard.review.iterations[0].stopReason, '근거 공백으로 중단');
});

test('research-run: assurance projection detects stale proof, gate, and snapshot without returning raw fingerprints', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rn-dashboard-assurance-'));
  const run = path.join(root, 'nrf-assurance-001');
  const snapshotId = '20260804T000000Z-ingestion';
  await Promise.all(['proof', 'audit', `snapshots/${snapshotId}`].map((dir) => fs.mkdir(path.join(run, dir), { recursive: true })));
  const manifest = JSON.stringify({ schema_version:'1.1', stage:'ingestion', files:[] });
  const digest = crypto.createHash('sha256').update(manifest).digest('hex');
  const fingerprint = crypto.createHash('sha256').update('manifest.json').update('\0').update(Buffer.from(digest, 'hex')).digest('hex');
  await fs.writeFile(path.join(run, 'manifest.json'), manifest);
  await fs.writeFile(path.join(run, 'proof/ingestion.proof.json'), JSON.stringify({ kind:'research-navigator-proof', stage:'ingestion', created_at:'2026-08-04T00:00:00Z', artifact_hashes:{ 'manifest.json':digest } }));
  await fs.writeFile(path.join(run, 'audit/findings.json'), JSON.stringify({ status:'WARN', findings:[{ id:'ACCESS_UNVERIFIED', severity:'warn', artifact:'equipment/equipment.json', owner:'rn-equipment', invalidate_from:'equipment', requires_human_approval:true, message:'접근성 확인 필요' }] }));
  await fs.writeFile(path.join(run, `snapshots/${snapshotId}/snapshot.json`), JSON.stringify({ kind:'research-navigator-snapshot', snapshot_id:snapshotId, stage:'ingestion', created_at:'2026-08-04T00:00:00Z', files:{ 'manifest.json':digest } }));
  await fs.writeFile(path.join(run, 'run.json'), JSON.stringify({
    run_id:'nrf-assurance-001', artifact_contract_version:'1.1', active_stage:'profile', updated_at:'2026-08-04T00:00:00Z', stages:{ ingestion:{ status:'done' }, profile:{ status:'active' } },
    approvals:{ material_scope:{ approved_at:'2026-08-04T00:00:00Z', note:'do not expose', scope:{ action:'local_manifest_review', destination:'local directory', allowed_actions:['classify'], forbidden_actions:['external_upload'], input_artifacts:['manifest.json'], input_fingerprint:fingerprint } } },
    last_known_good:{ ingestion:`snapshots/${snapshotId}` },
  }));
  t.after(() => fs.rm(root, { recursive:true, force:true }));

  let dashboard = await buildRunDashboard(run);
  assert.equal(dashboard.assurance.proofs.find((item) => item.stage === 'ingestion').status, 'pass');
  assert.equal(dashboard.assurance.gates[0].status, 'pass');
  assert.equal('inputFingerprint' in dashboard.assurance.gates[0], false);
  assert.equal(JSON.stringify(dashboard).includes(fingerprint), false);
  assert.equal(dashboard.run.approvalCount, 1);
  assert.equal(dashboard.assurance.findings.items[0].owner, 'rn-equipment');
  assert.equal(dashboard.assurance.snapshots[0].status, 'pass');

  await fs.writeFile(path.join(run, 'manifest.json'), JSON.stringify({ schema_version:'1.1', stage:'ingestion', files:['changed'] }));
  dashboard = await buildRunDashboard(run);
  assert.equal(dashboard.assurance.proofs.find((item) => item.stage === 'ingestion').status, 'stale');
  assert.equal(dashboard.assurance.gates[0].status, 'stale');
  assert.equal(dashboard.assurance.snapshots[0].status, 'changed');
});

// 감사 문서의 판정 표기는 런마다 다르다(영문 라벨·한글 라벨·판정 전용 섹션).
// 어느 형식이든 같은 판정으로 읽혀야 대시보드 배지가 UNKNOWN으로 죽지 않는다.
test('research-run: audit verdict is read from every audit document format', async (t) => {
  const { root, run } = await fixture();
  t.after(() => fs.rm(root, { recursive:true, force:true }));
  const auditFile = path.join(run, 'audit/final-audit.md');
  const cases = [
    ['영문 라벨', '# Final Audit\n\n## Classification: WARN\n\n## PASS — state\n본문\n', 'WARN'],
    ['라벨 뒤 부연', '# Final Audit\n\n## Classification: WARN — workflow closed\n\n## PASS — state\n', 'WARN'],
    ['한글 라벨', '# 최종 감사\n\n## 판정: BLOCKED\n\n## 후속 조치\n1. 확인\n', 'BLOCKED'],
    ['판정 전용 섹션', '# Final audit — WARN: pending\n\n## Verdict\n\n**PASS**\n\n## Privacy checks\n본문\n', 'PASS'],
    ['판정 없음', '# 최종 감사\n\n## 후속 조치\n1. 확인\n', 'UNKNOWN'],
  ];
  for (const [label, markdown, expected] of cases) {
    await fs.writeFile(auditFile, markdown);
    const dashboard = await buildRunDashboard(run);
    assert.equal(dashboard.audit.status, expected, `${label} 형식의 판정을 읽지 못했습니다`);
  }
});

test('research-run: ZEUS 링크는 https와 www.zeus.go.kr만 통과시킨다', () => {
  assert.equal(safeZeusUrl('https://www.zeus.go.kr/search?keyword=TEM'), 'https://www.zeus.go.kr/search?keyword=TEM');
  assert.equal(safeZeusUrl('javascript:alert(1)'), '');
  assert.equal(safeZeusUrl('http://www.zeus.go.kr/main'), '');
  assert.equal(safeZeusUrl('https://evil.example/www.zeus.go.kr'), '');
  assert.equal(safeZeusUrl('https://www.zeus.go.kr.evil.example/'), '');
  assert.equal(safeZeusUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(safeZeusUrl(''), '');
  assert.equal(safeZeusUrl(null), '');
});

test('research-run: 심사 회차는 숫자만 내보낸다', async (t) => {
  const { root, run } = await fixture();
  t.after(() => fs.rm(root, { recursive:true, force:true }));
  await fs.writeFile(path.join(run, 'review/history.json'), JSON.stringify([
    { iteration:'<img src=x onerror=alert(1)>', total:70 },
    { iteration:'2', total:72 },
  ]), 'utf8');
  const dashboard = await buildRunDashboard(run);
  assert.equal(dashboard.review.iterations[0].iteration, 0);
  assert.equal(dashboard.review.iterations[1].iteration, 2);
});
