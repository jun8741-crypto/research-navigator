// CLI와 웹앱이 같은 판정을 호출해야 두 루프의 분량 정책이 조용히 갈라지지 않는다.
import { REVISION_LIMITS } from './rubric.js';

function positiveLength(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// 비율만 말하면 모델이 환산하지 않으므로 프롬프트에는 구체적인 글자수를 전달한다.
export function softLimit(baselineLength, limits = REVISION_LIMITS) {
  const baseline = positiveLength(baselineLength);
  if (!baseline) return 0;
  return Math.round(baseline * limits.softRatio);
}

export function acceptRevision({ baselineLength, currentBody, revisedBody, limits = REVISION_LIMITS }) {
  const current = typeof currentBody === 'string' ? currentBody : '';
  const revised = typeof revisedBody === 'string' ? revisedBody.trim() : '';
  // 빈 응답으로 원문을 지우기보다 다음 회차에서 다시 평가받는 편이 안전하다.
  if (!revised) return { body: current, accepted: false, reason: '빈 응답' };

  const baseline = positiveLength(baselineLength);
  // 기준선을 모르는 상태에서 길이를 근거로 개선을 버리는 손해를 피한다.
  if (!baseline) return { body: revised, accepted: true, reason: '' };

  const cap = Math.round(baseline * limits.hardRatio);
  if (revised.length > cap) {
    return { body: current, accepted: false, reason: `분량 초과(${revised.length}자 > 상한 ${cap}자)` };
  }
  return { body: revised, accepted: true, reason: '' };
}
