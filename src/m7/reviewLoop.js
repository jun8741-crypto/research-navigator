// 심사 루프 순수 정책 — 종료 판단 + 약점 섹션 선정. 부수효과 없음(orchestrator.js와 같은 철학).
import { LOOP_CONFIG } from './rubric.js';
import { sectionHasFixableWeakness } from './mergeReviews.js';

/**
 * 다음 행동 결정.
 * @param {{total:number, maxTotal:number, sectionFlags:Object}} review - 정규화된 심사 결과
 * @param {number} iteration - 현재 반복 회차(1부터)
 * @param {{targetRatio:number, maxIter:number}} config
 * @returns {{done:boolean, sectionsToRevise:string[], reason:string}}
 */
export function decideRevision(review, iteration, config = LOOP_CONFIG) {
  const ratio = review.maxTotal > 0 ? review.total / review.maxTotal : 0;
  // 종료 = 목표점수 도달 AND 도메인 중대결함 없음 (스펙 §7.2). blocking은 점수가 높아도 한 번 더.
  if (ratio >= config.targetRatio && !review.blocking) {
    return { done: true, sectionsToRevise: [], reason: `목표 총점 도달 (${review.total}/${review.maxTotal})` };
  }
  if (iteration >= config.maxIter) {
    return { done: true, sectionsToRevise: [], reason: `최대 반복(${config.maxIter}) 도달 — 현재 ${review.total}/${review.maxTotal}` };
  }
  const hasClassification = Object.hasOwn(review, 'evidenceGaps');
  const gaps = Array.isArray(review.evidenceGaps) ? review.evidenceGaps : [];
  const hasAnyFixableWeakness = (review.criteria ?? []).some(c => Array.isArray(c?.weaknesses) && c.weaknesses.length > 0)
    || (Array.isArray(review.domainWeaknesses) && review.domainWeaknesses.length > 0);
  const sectionsToRevise = Object.entries(review.sectionFlags || {})
    .filter(([, f]) => f && f.needsRevision)
    .map(([k]) => k)
    // 분류 필드가 없는 옛 호출은 기존 플래그 동작을 유지한다.
    .filter(k => {
      if (!hasClassification) return true;
      if (sectionHasFixableWeakness(review, k)) return true;
      if (!hasAnyFixableWeakness && gaps.length > 0) return false;
      // 공백으로 명시되지 않은 플래그 사유는 모델의 weaknesses 누락일 수 있어 기존처럼 개선한다.
      return !gaps.some(gap => gap?.sectionKey === k);
    });
  if (sectionsToRevise.length === 0) {
    // 근거 공백은 문안 수정으로 채울 수 없으므로 반복해도 점수가 오르지 않는다.
    const gapCount = gaps.length;
    return {
      done: true,
      sectionsToRevise: [],
      reason: gapCount > 0
        ? `문안 수정으로 더 올릴 수 없다 — 남은 ${gapCount}건은 직접 채워야 한다`
        : '개선할 약점 섹션 없음',
    };
  }
  return { done: false, sectionsToRevise, reason: `${sectionsToRevise.length}개 섹션 개선 필요` };
}

/**
 * 심사 이력에서 총점 추이 배열 추출.
 * @param {Array<{total:number}>} history
 * @returns {number[]}
 */
export function scoreTrend(history) {
  return (history || []).map(r => r.total);
}
