// 문헌 검색 결과 → 프롬프트 주입용 블록 (스펙 §5.3). fetch는 app.js glue가 담당(순수 분리).

export function dedupePapers(papers) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(papers) ? papers : []) {
    const key = String(p?.title ?? '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

export function buildLiteratureBlock(papers) {
  const list = dedupePapers(papers);
  if (!list.length) return '';
  const lines = list.map((p, i) => {
    const abs = String(p.abstract ?? '').slice(0, 300);
    return `${i + 1}. ${p.title} (${p.year ?? '연도 미상'}, 피인용 ${p.citationCount ?? 0})${abs ? ` — ${abs}` : ''}`;
  });
  return `[관련 최신 문헌]\n${lines.join('\n')}`;
}
