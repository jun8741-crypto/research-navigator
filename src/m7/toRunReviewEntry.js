function emptyEntry(iteration = 0) {
  return {
    iteration,
    rubric: {},
    total: 0,
    max_score: 0,
    criteria: {},
    strengths: [],
    weaknesses: [],
    blocking_issues: [],
    evidence_gaps: [],
    revisions: [],
    stop_reason: '',
  };
}

function arrayCopy(value) {
  return Array.isArray(value) ? [...value] : [];
}

function safeNumber(value) {
  try {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  } catch {
    return 0;
  }
}

export function toRunReviewEntry(review, iteration, extra) {
  const safeIteration = safeNumber(iteration);
  try {
    const source = review && typeof review === 'object' && !Array.isArray(review) ? review : {};
    const options = extra && typeof extra === 'object' && !Array.isArray(extra) ? extra : {};
    const items = Array.isArray(source.criteria) ? source.criteria : [];
    const rubric = {};
    const criteria = {};
    const weaknesses = [];

    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const label = String(item.label ?? '');
      if (!label) continue;
      rubric[label] = item.maxScore;
      criteria[label] = {
        score: item.score,
        max_score: item.maxScore,
        assessment: item.comment,
      };
      weaknesses.push(...arrayCopy(item.weaknesses));
    }

    return {
      iteration: safeIteration,
      rubric,
      total: safeNumber(source.total),
      max_score: safeNumber(source.maxTotal),
      criteria,
      strengths: arrayCopy(source._meta?.strengths),
      weaknesses,
      blocking_issues: arrayCopy(source.domainWeaknesses),
      // 런 파일은 원소까지 snake_case여야 CLI가 별도 변환 없이 읽을 수 있다.
      evidence_gaps: (Array.isArray(source.evidenceGaps) ? source.evidenceGaps : []).map(gap => ({
        text: String(gap?.text ?? ''),
        section_key: String(gap?.sectionKey ?? ''),
        criterion_key: String(gap?.criterionKey ?? ''),
        action: String(gap?.action ?? ''),
        source: String(gap?.source ?? ''),
      })),
      revisions: arrayCopy(options.revisions),
      stop_reason: String(options.stopReason ?? ''),
    };
  } catch {
    // 외부 산출물에 비정상 getter가 있어도 전체 history 직렬화는 계속되어야 한다.
    return emptyEntry(safeIteration);
  }
}
