import { emptyReview, normalizeReview } from './reviewSchema.js';

// 코드펜스(``` ... ```) 또는 첫 { ~ 마지막 } 구간을 추출해 JSON 파싱.
function extractJson(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:\w+)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first !== -1 && last > first) s = s.slice(first, last + 1);
  return s;
}

// 심사위원 AI 텍스트 → { review, ok }. 파싱 실패 시 ok=false + emptyReview(빈 화면 방지).
export function parseReviewResponse(aiText) {
  try {
    const raw = JSON.parse(extractJson(aiText));
    return { review: normalizeReview(raw), ok: true };
  } catch {
    return { review: emptyReview(), ok: false };
  }
}
