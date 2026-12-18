// 장비명 → ZEUS(zeus.go.kr) 장비 검색 딥링크.
// ZEUS는 장비를 한글 정식명으로 등록하므로, AI가 내놓는 영어 약어(TEM·XRD 등)는
// equipmentNameMap으로 한글 정식명으로 바꿔야 검색 정확도가 오른다.
// 키워드는 encodeURIComponent로 인코딩(주입·인코딩 안전). 빈 입력은 ZEUS 메인으로 폴백.
import { mapEquipNameToKorean } from './equipmentNameMap.js';

const BASE = 'https://www.zeus.go.kr/search?keyword=';
const MAIN = 'https://www.zeus.go.kr/main';

const hasHangul = (s) => /[가-힣]/.test(s);

// 입력(여러 형태: "TEM", "TEM (투과전자현미경)", "Transmission Electron Microscopy (TEM)",
// "투과전자현미경")에서 ZEUS 검색에 가장 정확한 키워드를 고른다.
function pickKeyword(name) {
  const m = name.match(/\(([^)]+)\)/);
  const inside = m ? m[1].trim() : '';
  const outside = name.replace(/\([^)]*\)/, '').trim();
  // 1) 약어 매핑 우선: 괄호 밖 → 괄호 안 → 전체 순으로 한글 정식명을 찾는다.
  for (const cand of [outside, inside, name]) {
    const ko = mapEquipNameToKorean(cand);
    if (ko) return ko;
  }
  // 2) 매핑 실패면 한글 우선: 괄호 안 한글 → 괄호 밖 한글(ZEUS는 한글 매칭이 정확).
  if (hasHangul(inside)) return inside;
  if (hasHangul(outside)) return outside;
  // 3) 그 외에는 원문 폴백.
  return outside || inside || name;
}

export function zeusSearchUrl(equipName) {
  const name = String(equipName ?? '').trim();
  if (!name) return MAIN;
  const keyword = pickKeyword(name).trim();
  if (!keyword) return MAIN;
  return BASE + encodeURIComponent(keyword);
}
