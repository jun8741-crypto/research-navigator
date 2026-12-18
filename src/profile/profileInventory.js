// 심사관에게 "신청자가 이미 무엇을 가지고 있는가"만 알려준다.
// 이 목록이 없으면 심사관은 프로필에 있는 근거를 "새로 채워야 할 것"으로 오분류한다(실측 2회 재현).
// 반대로 틀린 목록은 안 준 것보다 나쁘다 — 심사관이 그것을 사실로 받아 없던 결함을 만든다.
// 그래서 확실하지 않은 항목은 0으로 적지 않고 줄 자체를 생략한다.

function count(value) {
  if (Array.isArray(value)) return value.length;
  return 0;
}

function arrayOf(primary, fallback) {
  if (Array.isArray(primary)) return primary;
  return Array.isArray(fallback) ? fallback : [];
}

function compactText(value) {
  // 프로필의 긴 서술이나 개행이 목록 경계를 침범하면 심사관이 자료 대신 본문으로 오인한다.
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function names(value, take) {
  return (Array.isArray(value) ? value : [])
    .slice(0, take)
    .map(item => compactText(item?.name ?? item?.title ?? item?.skill))
    .filter(Boolean);
}

// 0이나 추출 실패는 줄을 만들지 않는다. 침묵과 거짓은 비용이 다르다.
function line(label, n, examples = []) {
  if (!Number.isFinite(n) || n <= 0) return '';
  const tail = examples.length ? ` (예: ${examples.join(' / ')})` : '';
  return `- ${label} ${n}건${tail}`;
}

function paperCount(papers, normalizedPapers) {
  if (papers && typeof papers === 'object' && !Array.isArray(papers)) {
    const declared = Number(papers.journal_article_count);
    if (Number.isFinite(declared) && declared > 0) return declared;
    const journalArticles = count(papers.journal_articles);
    if (journalArticles > 0) return journalArticles;
  }
  return count(normalizedPapers);
}

function tierLine(tiers) {
  if (!Array.isArray(tiers) || tiers.length === 0) return '';
  let parts;
  if (tiers.some(t => Array.isArray(t?.areas))) {
    parts = tiers.slice(0, 4).map(t => {
      const areas = names(t?.areas, 4);
      const tier = compactText(t?.tier);
      return tier && areas.length ? `${tier}: ${areas.join(', ')}` : '';
    }).filter(Boolean);
  } else {
    const grouped = new Map();
    for (const item of tiers) {
      const tier = compactText(item?.level);
      const area = compactText(item?.skill ?? item?.name);
      if (!tier || !area) continue;
      if (!grouped.has(tier) && grouped.size >= 4) continue;
      const areas = grouped.get(tier) ?? [];
      // 웹 스키마는 established와 extension을 모두 확장으로 합치므로 다섯 번째 원본 tier까지 보존한다.
      if (areas.length < 5) areas.push(area);
      grouped.set(tier, areas);
    }
    parts = [...grouped].map(([tier, areas]) => `${tier}: ${areas.join(', ')}`);
  }
  return parts.length ? `- 전문성 위계 — ${parts.join(' | ')}` : '';
}

export function buildProfileInventory(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return '';
  const achievements = profile.achievements && typeof profile.achievements === 'object' && !Array.isArray(profile.achievements)
    ? profile.achievements
    : {};
  const history = profile.history && typeof profile.history === 'object' && !Array.isArray(profile.history)
    ? profile.history
    : {};
  const lines = [
    line('학술지 논문', paperCount(profile.papers, achievements.papers)),
    line('특허', count(arrayOf(profile.patents, achievements.patents))),
    line('연구과제', count(arrayOf(profile.projects, achievements.projects))),
    line('수상', count(arrayOf(profile.awards, achievements.awards))),
    line('학력', count(arrayOf(profile.education, history.education))),
    line('경력', count(arrayOf(profile.career, history.career))),
    line('장비 운용 경험', count(profile.equipment_experience), names(profile.equipment_experience, 3)),
    tierLine(profile.expertise_tier),
  ].filter(Boolean);
  return lines.join('\n');
}
