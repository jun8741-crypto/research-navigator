// 도메인 심사 응답 파서 — 모드별 정규화. 실패 시 파이프라인을 막지 않는 안전 기본값(스펙 §8).
import { PLAN_SECTION_KEYS } from '../m7/planSchema.js';
import { normalizeEvidenceGaps } from '../m7/reviewSchema.js';

function extractJson(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:\w+)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b > a) s = s.slice(a, b + 1);
  return s;
}

const FITS = ['적합', '부적합', '보류'];

function emptyDesignResult() { return { verdict: 'pass', issues: [], suggestions: [] }; }
function emptyEquipmentResult() { return { items: [], missing: [] }; }
function emptyPlanResult() {
  const sectionFlags = {};
  for (const k of PLAN_SECTION_KEYS) sectionFlags[k] = { needsRevision: false, reason: '' };
  return { sectionFlags, weaknesses: [], blocking: false, comment: '', evidenceGaps: [] };
}

function strArray(v) { return Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : []; }

function normalizeDesign(raw) {
  return {
    verdict: raw.verdict === 'pass' ? 'pass' : 'revise', // 허용 밖 → revise 안전측
    issues: strArray(raw.issues),
    suggestions: strArray(raw.suggestions),
  };
}

function normalizeEquipment(raw) {
  const items = (Array.isArray(raw.items) ? raw.items : []).map(it => ({
    name: String(it?.name ?? '').trim(),
    fit: FITS.includes(it?.fit) ? it.fit : '보류',
    reason: String(it?.reason ?? '').trim(),
    replacement: String(it?.replacement ?? '').trim(),
  })).filter(it => it.name);
  const missing = (Array.isArray(raw.missing) ? raw.missing : []).map(m => ({
    name: String(m?.name ?? '').trim(),
    reason: String(m?.reason ?? '').trim(),
  })).filter(m => m.name);
  return { items, missing };
}

function normalizePlan(raw) {
  const base = emptyPlanResult();
  for (const k of PLAN_SECTION_KEYS) {
    const f = raw.sectionFlags?.[k];
    if (f) base.sectionFlags[k] = { needsRevision: Boolean(f.needsRevision), reason: String(f.reason ?? '').trim() };
  }
  base.weaknesses = strArray(raw.weaknesses);
  base.blocking = Boolean(raw.blocking);
  base.comment = String(raw.comment ?? '').trim();
  // 양쪽 심사관이 같은 기준으로 나눠야 근거 공백만 남은 종료 상태를 판정할 수 있다.
  base.evidenceGaps = normalizeEvidenceGaps(raw.evidenceGaps, '도메인 심사');
  return base;
}

const NORMALIZERS = { design: normalizeDesign, equipment: normalizeEquipment, plan: normalizePlan };
const EMPTIES = { design: emptyDesignResult, equipment: emptyEquipmentResult, plan: emptyPlanResult };

export function parseDomainReview(mode, text) {
  const empty = EMPTIES[mode] ?? emptyDesignResult;
  try {
    const raw = JSON.parse(extractJson(text));
    return { result: (NORMALIZERS[mode] ?? normalizeDesign)(raw), ok: true };
  } catch {
    return { result: empty(), ok: false };
  }
}
