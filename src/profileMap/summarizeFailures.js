const FALLBACK_MESSAGE = '자료 추출에 모두 실패했습니다. 잠시 후 다시 시도하세요.';
const UNKNOWN_REASON = '알 수 없는 오류';

export function summarizeFailures(failures) {
  try {
    if (!Array.isArray(failures) || failures.length === 0) return FALLBACK_MESSAGE;

    const counts = new Map();

    for (const failure of failures) {
      const reason = typeof failure?.error === 'string' && failure.error.trim()
        ? failure.error.trim()
        : UNKNOWN_REASON;
      const count = (counts.get(reason) || 0) + 1;
      counts.set(reason, count);
    }

    const mostCommonCount = Math.max(...counts.values());
    // Map의 삽입 순서를 이용해야 최종 횟수가 동수일 때 최초 등장 사유가 안정적으로 선택된다.
    const mostCommonReason = [...counts].find(([, count]) => count === mostCommonCount)?.[0] || UNKNOWN_REASON;
    const otherReasonCount = counts.size - 1;
    return otherReasonCount === 0
      ? `자료 추출에 모두 실패했습니다: ${mostCommonReason}`
      : `자료 추출에 모두 실패했습니다: ${mostCommonReason} (외 ${otherReasonCount}종 사유)`;
  } catch {
    // 실패 목록 자체가 손상돼도 사용자에게 원래의 안전한 안내는 남겨야 한다.
    return FALLBACK_MESSAGE;
  }
}
