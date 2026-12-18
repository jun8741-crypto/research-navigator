import { normalizeDesign, RESEARCH_TYPES } from './designSchema.js';

// AI 응답 텍스트에서 설계 객체를 추출·정규화한다. 유효 researchType이 없으면 ok=false.
export function parseDesignResponse(text) {
  if (typeof text !== 'string' || !text.trim()) return { design: normalizeDesign(null), ok: false };
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1 && b > a) s = s.slice(a, b + 1);
  try {
    const design = normalizeDesign(JSON.parse(s));
    return { design, ok: RESEARCH_TYPES.includes(design.researchType) };
  } catch {
    return { design: normalizeDesign(null), ok: false };
  }
}
