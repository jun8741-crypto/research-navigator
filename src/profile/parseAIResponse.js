import { emptyProfile } from './schema.js';

// AI 응답 텍스트에서 JSON을 추출·파싱한다. 실패 시 빈 프로필로 폴백.
export function parseProfileResponse(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { profile: emptyProfile(), ok: false };
  }

  let s = text.trim();

  // ```json ... ``` 코드펜스 제거
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    s = fence[1].trim();
  }

  // 첫 { 부터 마지막 } 까지 추출
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1 && b > a) {
    s = s.slice(a, b + 1);
  }

  // JSON 파싱 시도
  try {
    return { profile: JSON.parse(s), ok: true };
  } catch {
    return { profile: emptyProfile(), ok: false };
  }
}
