import { normalizeEquipmentSet } from './equipmentSchema.js';

// AI 응답 텍스트에서 장비 세트를 추출·정규화한다. equipment가 비면 ok=false.
export function parseEquipmentResponse(text) {
  if (typeof text !== 'string' || !text.trim()) return { set: normalizeEquipmentSet(null), ok: false };
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a !== -1 && b !== -1 && b > a) s = s.slice(a, b + 1);
  try {
    const set = normalizeEquipmentSet(JSON.parse(s));
    return { set, ok: set.equipment.length > 0 };
  } catch {
    return { set: normalizeEquipmentSet(null), ok: false };
  }
}
