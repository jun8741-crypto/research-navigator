// 실행가능성 점수 범위 (정직한 평가용)
export const FEASIBILITY_MIN = 1;
export const FEASIBILITY_MAX = 5;

// 빈 아이디어 후보 (M2 상세설계 §4)
export function emptyIdea() {
  return { title: '', researchQuestion: '', significance: '', feasibility: FEASIBILITY_MIN, profileFit: '', novelty: '' };
}

const IDEA_FIELDS = ['title', 'researchQuestion', 'significance', 'feasibility', 'profileFit', 'novelty'];

// 아이디어 구조 검증
export function validateIdea(idea) {
  const errors = [];
  if (typeof idea !== 'object' || idea === null) return { valid: false, errors: ['idea must be object'] };
  for (const f of IDEA_FIELDS) if (!(f in idea)) errors.push(`missing field: ${f}`);
  if (typeof idea.feasibility === 'number' &&
      (idea.feasibility < FEASIBILITY_MIN || idea.feasibility > FEASIBILITY_MAX)) {
    errors.push(`feasibility out of range: ${idea.feasibility}`);
  }
  return { valid: errors.length === 0, errors };
}

// feasibility를 1~5 정수로 보정
function clampFeasibility(v) {
  const n = Math.round(Number(v));
  if (Number.isNaN(n)) return FEASIBILITY_MIN;
  return Math.min(FEASIBILITY_MAX, Math.max(FEASIBILITY_MIN, n));
}

// raw 아이디어 → 스키마에 맞게 정규화 (누락 채움, feasibility 보정)
export function normalizeIdea(raw) {
  if (typeof raw !== 'object' || raw === null) return emptyIdea();
  return {
    title: String(raw.title ?? ''),
    researchQuestion: String(raw.researchQuestion ?? ''),
    significance: String(raw.significance ?? ''),
    feasibility: clampFeasibility(raw.feasibility),
    profileFit: String(raw.profileFit ?? ''),
    novelty: String(raw.novelty ?? '')
  };
}

// 아이디어 배열 정규화
export function normalizeIdeaSet(rawArray) {
  if (!Array.isArray(rawArray)) return [];
  return rawArray.map(normalizeIdea);
}
