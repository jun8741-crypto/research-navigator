// 심사 결과 데이터 모델. criteria 키·maxScore는 rubric에서, 섹션 키는 planSchema에서 가져와 단일 진실 공급원 유지.
import { RUBRIC, maxTotal } from './rubric.js';
import { PLAN_SECTION_KEYS } from './planSchema.js';

const CRITERION_KEYS = RUBRIC.criteria.map(c => c.key);

function clamp(n, lo, hi) {
  const v = Number(n);
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function normalizeStringArray(value) {
  return Array.isArray(value) ? value.map(item => String(item).trim()).filter(Boolean) : [];
}

// 모델이 지어낸 키를 그대로 두면 화면이 엉뚱한 문항으로 안내한다. 모르면 빈 문자열로 접는다.
function pickKnown(value, allowed) {
  const key = String(value ?? '').trim();
  return allowed.includes(key) ? key : '';
}

// 근거 공백은 문장 수정이 아니라 사용자의 결정·조사·실험으로만 채울 수 있다.
// 두 심사 파서가 같은 계약을 써야 분류가 조용히 어긋나지 않으므로 정규화는 이곳에만 둔다.
export function normalizeEvidenceGaps(value, source) {
  if (!Array.isArray(value)) return [];
  const label = String(source ?? '').trim();
  return value
    .filter(item => item && typeof item === 'object' && !Array.isArray(item))
    .map(item => ({
      text: String(item.text ?? '').trim(),
      sectionKey: pickKnown(item.sectionKey, PLAN_SECTION_KEYS),
      criterionKey: pickKnown(item.criterionKey, CRITERION_KEYS),
      action: String(item.action ?? '').trim(),
      source: label,
    }))
    .filter(gap => gap.text);
}

export function emptyReview() {
  const criteria = RUBRIC.criteria.map(c => ({
    key: c.key, label: c.label, score: 0, maxScore: c.maxScore, comment: '', weaknesses: [],
  }));
  const sectionFlags = {};
  for (const k of PLAN_SECTION_KEYS) sectionFlags[k] = { needsRevision: false, reason: '' };
  return {
    criteria,
    total: 0,
    maxTotal: maxTotal(),
    sectionFlags,
    evidenceGaps: [],
    _meta: { iteration: 0, reviewedAt: null, strengths: [] },
  };
}

export function normalizeReview(raw) {
  const base = emptyReview();
  if (typeof raw !== 'object' || raw === null) return base;
  const rawById = Object.fromEntries((Array.isArray(raw.criteria) ? raw.criteria : []).map(c => [c?.key, c]));
  base.criteria = base.criteria.map(c => {
    const src = rawById[c.key] || {};
    return {
      ...c,
      score: clamp(src.score ?? 0, 0, c.maxScore),
      comment: String(src.comment ?? '').trim(),
      weaknesses: normalizeStringArray(src.weaknesses),
    };
  });
  base.total = base.criteria.reduce((s, c) => s + c.score, 0);
  base.evidenceGaps = normalizeEvidenceGaps(raw.evidenceGaps, '형식 심사');
  for (const k of PLAN_SECTION_KEYS) {
    const f = raw.sectionFlags?.[k];
    if (f) base.sectionFlags[k] = { needsRevision: Boolean(f.needsRevision), reason: String(f.reason ?? '').trim() };
  }
  base._meta = {
    iteration: Number(raw._meta?.iteration ?? 0) || 0,
    reviewedAt: raw._meta?.reviewedAt ?? null,
    strengths: normalizeStringArray(raw.strengths !== undefined ? raw.strengths : raw._meta?.strengths),
  };
  return base;
}

export function validateReview(r) {
  const errors = [];
  if (typeof r !== 'object' || r === null) return { valid: false, errors: ['review must be object'] };
  if (!Array.isArray(r.criteria)) errors.push('criteria must be array');
  if (typeof r.sectionFlags !== 'object' || r.sectionFlags === null) errors.push('sectionFlags must be object');
  return { valid: errors.length === 0, errors };
}
