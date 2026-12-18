// 추천 장비 + ZEUS 집계 카탈로그 → 연구계획서 03 문항용 텍스트와 지도용 데이터.
// ★한 계산에서 둘을 함께 반환한다. 각자 조회하면 언젠가 한쪽만 고쳐져 화면 숫자와
//   계획서 숫자가 어긋나는데, 그런 버그는 조용해서 발견이 늦다.
// ★집계 통계만 쓴다 — 개별 레코드·기관명 목록은 담지 않는다(ZEUS ToS 제10조).
import { lookupEquipment } from './lookupEquipment.js';
import { coordsOf } from '../zeus/sidoCoords.js';

const TOP_REGIONS = 5;

// 짧은 이름은 sidoCoords의 표에서 가져온다. 문자열 규칙으로 만들면 '충청남도'가
// '충남'이 아니라 '충청남'이 되고, 지도 툴팁과 본문 표기가 갈린다.
function shortOf(sido) {
  return coordsOf(sido)?.short ?? String(sido);
}

// byRegion은 건수 내림차순이라고 전제한다(정렬을 여기서 다시 하지 않는다).
function formatRegions(byRegion, regionUnknown) {
  const entries = Object.entries(byRegion ?? {});
  if (!entries.length) return regionUnknown ? `주소 미상 ${regionUnknown}` : '';
  const top = entries.slice(0, TOP_REGIONS);
  const rest = entries.slice(TOP_REGIONS);
  const head = top.map(([k, v]) => `${shortOf(k)} ${v}`).join(' · ');
  const restSum = rest.reduce((a, [, v]) => a + v, 0);
  const tail = [];
  if (rest.length) tail.push(`외 ${rest.length}개 시도 ${restSum}`);
  if (regionUnknown) tail.push(`주소 미상 ${regionUnknown}`);
  // 합이 count와 맞는지는 카탈로그가 보장한다(count === sum(byRegion) + regionUnknown).
  return tail.length ? `${head} (${tail.join(', ')})` : head;
}

function formatPrice(won) {
  if (!won) return '';
  const eok = won / 100000000;
  if (eok >= 1) return `취득가 중앙값 ${eok.toFixed(1)}억원.`;
  return `취득가 중앙값 ${Math.round(won / 10000).toLocaleString()}만원.`;
}

function shortenName(name) {
  const raw = String(name ?? '').trim();
  const withoutParen = raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (withoutParen) return withoutParen;

  // 괄호만 있는 이름은 원본을 되살리면 블록 조합 시 중첩되므로 안쪽 표기를 우선한다.
  const paren = (raw.match(/\(([^)]*)\)/) || [])[1]?.replace(/\s+/g, ' ').trim() ?? '';
  return paren || raw;
}

/**
 * @param {{equipment?: Array}} equipmentSet - 04 산출 장비 세트
 * @param {{byType: object}} catalog - 주입된 ZEUS 집계 카탈로그
 * @returns {{text: string, mapData: Array}} text는 03 문항용, mapData는 지도용
 */
export function buildEquipmentBlock(equipmentSet, catalog) {
  const items = Array.isArray(equipmentSet?.equipment) ? equipmentSet.equipment : [];
  if (!items.length || !catalog?.byType) return { text: '', mapData: [] };

  const merged = new Map(); // typeKo → { names, hit, essential }
  let notApplicable = 0;
  let notFound = 0;

  for (const item of items) {
    const r = lookupEquipment(item, catalog);
    if (!r.found) {
      if (r.notApplicable) notApplicable += 1;
      else notFound += 1;
      continue;
    }
    const cur = merged.get(r.typeKo);
    const isEssential = item?.priority === 'essential';
    // 본문과 지도 데이터가 같은 표기를 공유하도록 병합 전에 한 번만 축약한다.
    const shortName = shortenName(item?.name);
    if (cur) {
      if (shortName && !cur.names.includes(shortName)) cur.names.push(shortName);
      cur.essential = cur.essential || isEssential;
    } else {
      merged.set(r.typeKo, { names: shortName ? [shortName] : [], hit: r, essential: isEssential });
    }
  }

  if (!merged.size) return { text: '', mapData: [] };

  // essential 먼저, 그 안에서는 보유 대수 내림차순.
  const entries = [...merged.values()].sort((a, b) => {
    if (a.essential !== b.essential) return a.essential ? -1 : 1;
    return (b.hit.count ?? 0) - (a.hit.count ?? 0);
  }).map((entry) => ({ ...entry, name: entry.names.join(' · ') }));

  const mapData = entries.map((e) => ({
    name: e.name,
    typeKo: e.hit.typeKo,
    count: e.hit.count ?? 0,
    byRegion: e.hit.byRegion ?? {},
    regionUnknown: e.hit.regionUnknown ?? 0,
    approximate: e.hit.approximate === true,
  }));

  const lines = entries.map((e, i) => {
    const h = e.hit;
    // 이름이 없으면 괄호를 아예 붙이지 않는다. 스키마가 name을 필수로 강제하지 않아
    // 빈 문자열이 들어올 수 있는데, 그때 '투과전자현미경()'이 계획서에 그대로 실린다.
    const head = `${i + 1}. ${h.typeKo}${e.name ? `(${e.name})` : ''} · ${e.essential ? '필수' : '보조'}`
      + `${h.approximate ? ' · 유사 유형 기준' : ''}`;
    const stat = ` — 전국 ${h.count}대, ${h.institutions}개 기관.`;
    const region = formatRegions(h.byRegion, h.regionUnknown);
    const price = formatPrice(h.priceMedian);
    return [head + stat, region && `   ${region}.`, price && `   ${price}`].filter(Boolean).join('\n');
  });

  const notes = [];
  if (notApplicable) notes.push(`※ 소프트웨어·실험실 기본기구 ${notApplicable}종은 ZEUS 등록 대상이 아니어서 제외.`);
  if (notFound) notes.push(`※ ${notFound}종은 ZEUS 표준분류에서 대응 유형을 찾지 못해 제외.`);
  notes.push('※ ZEUS 공개 데이터의 집계 통계이며 개별 장비 정보는 포함하지 않는다.');

  const text = ['[국가연구시설장비(ZEUS) 보유 현황 — 추천 장비 중 등록 대상]', ...lines, ...notes].join('\n');
  return { text, mapData };
}
