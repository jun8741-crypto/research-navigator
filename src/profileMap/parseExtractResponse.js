// 맵 응답(JSON) → 노트. source·priority는 모델 출력이 아니라 로컬 파일 정보에서 강제한다(신뢰 경계).
// 파싱 관용성은 기존 parseAIResponse와 동일 계열: 코드펜스 제거 → 중괄호 범위 추출 → JSON.parse.

const FACT_KEYS = ['identity_facts', 'history_facts', 'achievement_facts', '_uncertain'];

export function parseExtractResponse(text, doc) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: '빈 응답' };
  let s = text.trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a !== -1 && b > a) s = s.slice(a, b + 1);
  let raw;
  try { raw = JSON.parse(s); } catch { return { ok: false, error: 'JSON 파싱 실패' }; }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, error: '객체가 아님' };
  const note = {
    source: doc?.name || '',
    priority: doc?.priority || 'other',
    docType: typeof raw.docType === 'string' && raw.docType ? raw.docType : 'other',
  };
  for (const k of FACT_KEYS) {
    note[k] = Array.isArray(raw[k]) ? raw[k].filter((f) => typeof f === 'string' && f.trim()) : [];
  }
  return { ok: true, note };
}

// 청크별 파싱 결과를 파일 1개의 노트로 병합(facts concat). 일부 청크 실패는 무시, 전 청크 실패만 실패.
export function mergeNoteParts(results, doc) {
  const okOnes = (results || []).filter((r) => r?.ok);
  if (!okOnes.length) return { ok: false, error: results?.[0]?.error || '전 청크 추출 실패' };
  const note = {
    source: doc?.name || '',
    priority: doc?.priority || 'other',
    docType: okOnes[0].note.docType,
  };
  for (const k of FACT_KEYS) note[k] = okOnes.flatMap((r) => r.note[k]);
  return { ok: true, note };
}
