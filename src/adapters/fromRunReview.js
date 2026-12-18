import { normalizeReview } from '../m7/reviewSchema.js';

const KEY_BY_MAX_SCORE = new Map([
  [50, 'creativity'],
  [20, 'objectives'],
  [15, 'method'],
  [10, 'capability'],
  [5, 'impact'],
]);

const FALLBACK_KEYS = ['creativity', 'objectives', 'method', 'capability', 'impact'];

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function convertIteration(raw) {
  const source = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};
  const cliCriteria = source.criteria && typeof source.criteria === 'object' && !Array.isArray(source.criteria)
    ? Object.values(source.criteria)
    : [];
  const items = cliCriteria.map(criterion => (
    typeof criterion === 'object' && criterion !== null && !Array.isArray(criterion)
      ? criterion
      : {}
  ));
  const assignedKeys = items.map(item => KEY_BY_MAX_SCORE.get(Number(item.max_score)) || null);
  const usedKeys = new Set(assignedKeys.filter(Boolean));
  const criteria = items.map((item, index) => {
    let key = assignedKeys[index];
    if (!key) {
      const positionalKey = FALLBACK_KEYS[index];
      key = positionalKey && !usedKeys.has(positionalKey)
        ? positionalKey
        : FALLBACK_KEYS.find(candidate => !usedKeys.has(candidate));
      if (key) usedKeys.add(key);
    }
    return {
      key,
      score: item.score,
      comment: item.assessment,
    };
  }).filter(criterion => criterion.key);

  // normalizeReview가 rubric 계약과 총점을 확정한 뒤 반복 회차의 부가 근거를 보존한다.
  const review = normalizeReview({ criteria, _meta: { iteration: source.iteration } });
  // 옛 런 파일에는 이 키가 없으므로 누락과 잡값 모두 빈 배열로 받아야 이력 임포트가 유지된다.
  review.evidenceGaps = asArray(source.evidence_gaps)
    .filter(gap => gap && typeof gap === 'object' && !Array.isArray(gap))
    .map(gap => ({
      text: String(gap.text ?? ''),
      sectionKey: String(gap.section_key ?? ''),
      criterionKey: String(gap.criterion_key ?? ''),
      action: String(gap.action ?? ''),
      source: String(gap.source ?? ''),
    }))
    .filter(gap => gap.text);
  review._meta.source = 'run';
  review._meta.strengths = asArray(source.strengths);
  review._meta.weaknesses = asArray(source.weaknesses);
  review._meta.blockingIssues = asArray(source.blocking_issues);
  review._meta.revisions = asArray(source.revisions);
  review._meta.stopReason = source.stop_reason;
  review._meta.rubric = source.rubric;
  return review;
}

export function fromRunReview(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw.map(item => {
    try {
      return convertIteration(item);
    } catch {
      // 한 회차가 손상돼도 나머지 심사 이력은 계속 변환할 수 있어야 한다.
      return convertIteration({});
    }
  });
}
