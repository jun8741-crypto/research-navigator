// 추천 장비명 → ZEUS 카탈로그 실재 조회 (스펙 §6.2). 카탈로그는 주입(순수 함수).
// 매핑은 기존 M5 자산(equipmentNameMap 40종)을 재사용한다.
import { mapEquipNameToKorean } from '../zeus/equipmentNameMap.js';

// 세부 유형 → ZEUS 표준분류 소분류(부모 유형) 폴백.
// 카탈로그 leaf 키는 std_category 소분류라 세부 변종(극저온·고분해능 등)이 없다 —
// 정확 매칭 실패 시 부모 유형의 실데이터라도 보여주는 편이 "확인 불가"보다 정확하다.
const PARENT_TYPE = {
  '극저온투과전자현미경': '투과전자현미경',
  '고분해능투과전자현미경': '투과전자현미경',
  '주사투과전자현미경': '투과전자현미경',
  '전계방출주사전자현미경': '주사전자현미경',
  '플라즈마세정기': '세정장비',
};

// 카탈로그 hit → 반환 형태(공통). byRegion·regionUnknown은 블록과 지도가 함께 쓴다.
function hitResult(typeKo, hit, matchSource, extra = {}) {
  return {
    found: true, typeKo, matchSource,
    count: hit.count, institutions: hit.institutions, priceMedian: hit.priceMedian,
    topModels: hit.topModels ?? [],
    byRegion: hit.byRegion ?? {}, regionUnknown: hit.regionUnknown ?? 0,
    ...extra,
  };
}

/**
 * 장비 → ZEUS 카탈로그 조회. 4분기로 갈린다.
 *   1) zeusType이 카탈로그에 실재       → 채택(matchSource 'ai')
 *   2) zeusType 키가 있는데 빈 문자열    → 해당 없음(notApplicable)
 *   3) zeusType이 있으나 카탈로그에 없음 → AI 환각이므로 이름 추측으로 폴백
 *   4) 폴백도 실패                      → 진짜 못 찾음
 * 2)와 4)를 가르는 것이 이 함수의 핵심이다. 둘을 뭉개면 'PyTorch는 원래 없는 것'과
 * 'TEM을 놓친 것'이 같은 신호가 된다.
 * @param {string|{name?:string, zeusType?:string}} nameOrItem - 장비명 또는 장비 항목
 * @param {{byType: object}} catalog - 주입된 카탈로그(순수 함수 유지)
 */
export function lookupEquipment(nameOrItem, catalog) {
  const byType = catalog?.byType;
  if (!byType) return { found: false, typeKo: '', matchSource: 'none' };

  const isItem = typeof nameOrItem === 'object' && nameOrItem !== null;
  const raw = String((isItem ? nameOrItem.name : nameOrItem) ?? '').trim();
  // zeusType '키가 있는지'로 신·구 호출을 가른다. 문자열 호출엔 이 개념이 없으므로
  // 해당 없음 판정을 적용하면 안 된다(하위호환).
  const hasZeusField = isItem && Object.hasOwn(nameOrItem, 'zeusType');
  const zeusType = hasZeusField ? String(nameOrItem.zeusType ?? '').trim() : '';

  // 1) AI가 지정한 유형이 카탈로그에 실재하는가
  if (zeusType && byType[zeusType]) return hitResult(zeusType, byType[zeusType], 'ai');

  // 1b) AI가 원칙 2(name의 괄호 병기)를 zeusType에도 적용해 '투과전자현미경(TEM)'처럼
  //     쓰는 사례가 실측됐다. 괄호를 떼고 한 번 더 본다. 뗀 값이 카탈로그에 실재할
  //     때만 채택한다 — 없는 유형을 억지로 맞추지 않는다.
  if (zeusType) {
    const stripped = zeusType.replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (stripped && stripped !== zeusType && byType[stripped]) {
      return hitResult(stripped, byType[stripped], 'ai');
    }
  }

  // 2) 해당 없음 — AI가 "ZEUS 등록 대상이 아니다"라고 판단한 경우
  if (hasZeusField && !zeusType) {
    return { found: false, typeKo: '', matchSource: 'none', notApplicable: true };
  }

  // 3) 이름 추측 폴백 (zeusType 환각이거나 문자열 호출)
  const abbr = raw.replace(/\(.*\)/, '').trim();
  const paren = (raw.match(/\(([^)]+)\)/) || [])[1]?.trim() ?? '';
  // AI의 세부 유형 판단은 이름 추측보다 직접적인 신호이므로 부모 유형 탐색에서도 먼저 본다.
  const candidates = [zeusType, mapEquipNameToKorean(abbr), paren, raw].filter(Boolean);
  for (const typeKo of candidates) {
    if (byType[typeKo]) return hitResult(typeKo, byType[typeKo], 'namemap');
  }
  for (const typeKo of candidates) {
    // 같은 유형의 띄어쓰기 차이로 실데이터 폴백이 갈리지 않도록 키와 조회값을 함께 정규화한다.
    const parentType = PARENT_TYPE[typeKo.replace(/\s/g, '')];
    if (parentType && byType[parentType]) {
      return hitResult(parentType, byType[parentType], 'parent', { approximate: true });
    }
  }

  // 4) 진짜 못 찾음
  return { found: false, typeKo: candidates[0] ?? '', matchSource: 'none' };
}
