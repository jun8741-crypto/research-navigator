import { normalizeIdeaSet } from './ideaSchema.js';

// AI 응답 텍스트에서 아이디어 배열을 추출·정규화한다. 실패 시 빈 배열로 폴백.
export function parseIdeasResponse(text) {
  if (typeof text !== 'string' || !text.trim()) return { ideas: [], ok: false };
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1 && b > a) s = s.slice(a, b + 1);
  try {
    const obj = JSON.parse(s);
    const ideas = normalizeIdeaSet(obj.ideas);
    return { ideas, ok: ideas.length > 0 };
  } catch {
    return { ideas: [], ok: false };
  }
}
