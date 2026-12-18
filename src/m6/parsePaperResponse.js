import { emptyPaper, normalizePaper } from './paperSchema.js';

// 산문 섹션(배열 인덱스 0~6)과 섹션 키 매핑
const PROSE_KEYS = ['intro', 'questions', 'literature', 'method', 'expectedResults', 'discussion', 'conclusion'];

// 코드 펜스(```json ... ```) 제거 후 트림
function stripFence(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  return s;
}

// 코드 펜스 제거 + 중괄호 추출 후 JSON.parse 시도. 실패 시 null 반환
function extractJSON(text) {
  let s = stripFence(text);
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1 && b > a) s = s.slice(a, b + 1);
  try { return JSON.parse(s); } catch { return null; }
}

/**
 * AI 텍스트 9배열 → paper 객체 변환.
 * - 인덱스 0~6: 산문 섹션 (intro ~ conclusion)
 * - 인덱스 7: 참고문헌 JSON {"references":[{citation, uncertain}]}
 * - 인덱스 8: 초록 JSON {"body", "keywords"}, 실패 시 산문 폴백
 * scholarUrl은 citation에서 직접 계산 (AI URL 날조 방지).
 * 부분 배열·일부 섹션 실패 허용. 전부 비면 ok=false.
 */
export function parsePaperResponse(aiTexts) {
  const arr = Array.isArray(aiTexts) ? aiTexts : [aiTexts];
  const paper = emptyPaper();

  // 0~6: 산문 섹션 body 설정
  PROSE_KEYS.forEach((key, i) => {
    const t = stripFence(arr[i]);
    if (t) paper.sections[key].body = t;
  });

  // 7: 참고문헌 JSON 파싱. scholarUrl은 citation으로 계산
  const refObj = extractJSON(arr[7]);
  if (refObj && Array.isArray(refObj.references)) {
    paper.references = refObj.references
      .map((r) => {
        const citation = String(r?.citation ?? '').trim();
        return {
          citation,
          scholarUrl: citation
            ? `https://scholar.google.com/scholar?q=${encodeURIComponent(citation)}`
            : '',
          uncertain: Boolean(r?.uncertain),
        };
      })
      .filter((r) => r.citation);
  }

  // 8: 초록 JSON 파싱. JSON 실패 시 산문 전체를 body로 폴백
  const absObj = extractJSON(arr[8]);
  if (absObj && (absObj.body || absObj.keywords)) {
    if (absObj.body) paper.sections.abstract.body = String(absObj.body).trim();
    if (Array.isArray(absObj.keywords)) {
      paper.keywords = absObj.keywords
        .map((k) => String(k).trim())
        .filter(Boolean)
        .slice(0, 8);
    }
  } else {
    const t = stripFence(arr[8]);
    if (t) paper.sections.abstract.body = t;
  }

  // 섹션 본문 또는 참고문헌이 하나라도 있으면 ok=true
  const hasContent =
    Object.values(paper.sections).some((s) => s.body) || paper.references.length > 0;

  return { paper: normalizePaper(paper), ok: hasContent };
}
