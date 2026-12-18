// AI가 문자열 또는 객체로 반환하는 항목(전문분야·스킬 등)을 사람이 읽는 한 줄 라벨로 정규화한다.
// expertise가 LLM 비결정성으로 객체({area, details, duration, level})로 올 때
// chip 렌더에서 `[object Object]`가 되던 버그를 막는다.

// 객체에서 라벨로 쓸 키 우선순위 (전문분야=area, 논문=title, 일반=name·skill 등)
const LABEL_KEYS = ['area', 'title', 'name', 'skill', 'field', 'label', 'degree', 'value', 'text'];

export function toLabel(x) {
  if (x == null) return '';
  if (typeof x === 'string') return x;
  if (typeof x !== 'object') return String(x);
  for (const k of LABEL_KEYS) {
    if (typeof x[k] === 'string' && x[k].trim()) return x[k];
  }
  // 라벨 키가 없으면 문자열 값들을 구분자로 결합 (예: {foo,bar} → "A · B")
  const vals = Object.values(x).filter((v) => typeof v === 'string' && v.trim());
  return vals.length ? vals.join(' · ') : '';
}
