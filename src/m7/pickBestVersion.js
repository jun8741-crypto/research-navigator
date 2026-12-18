// 개선이 점수를 올린다는 보장이 없으므로 최고점 판본을 골라 원본보다 나쁜 결과를 막는다.
export function pickBestVersion(versions) {
  if (!Array.isArray(versions)) return null;
  const list = versions.filter(v => (
    v && typeof v === 'object' && !Array.isArray(v)
    && typeof v.total === 'number' && Number.isFinite(v.total)
  ));
  if (list.length === 0) return null;

  let best = list[0];
  for (const candidate of list.slice(1)) {
    // 초과할 때만 교체하면 동점에서 원본에 더 가까운 이른 판본이 유지된다.
    if (candidate.total > best.total) {
      best = candidate;
    }
  }
  return best;
}
