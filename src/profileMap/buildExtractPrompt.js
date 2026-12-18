// 맵 단계: 파일 1개 → 사실 추출 프롬프트. 추출은 받아쓰기에 가까운 작업이라 mini 모델로 충분.
// 12만 자 초과 파일은 12만 자 청크로 나눠 전부 읽는다 — 절단(truncate)이 아니라 분할 완독.
export const CHUNK_LEN = 120000;

export const EXTRACT_SYSTEM =
  '당신은 문서에서 연구자 프로필 관련 사실을 추출하는 분석가입니다. 요약·해석하지 않고 지시된 JSON 스키마로만 답합니다.';

const NOTE_SCHEMA =
  '{"docType":"cv|paper|patent|report|other","identity_facts":["전문분야·기법·관심사·지향 관련 사실"],"history_facts":["학위·소속·직위·기간 관련 사실"],"achievement_facts":["논문(제목·저널·연도)·특허·수상·과제 관련 사실"],"_uncertain":["파일 내 불명확 항목"]}';

export function buildExtractPrompts(doc) {
  const text = doc?.text || '';
  const chunks = [];
  for (let i = 0; i < text.length; i += CHUNK_LEN) chunks.push(text.slice(i, i + CHUNK_LEN));
  if (!chunks.length) chunks.push(''); // 빈 텍스트 방어 — 호출부 단순화
  return chunks.map((chunk, i) => {
    const partNote = chunks.length > 1
      ? ` (전체 ${chunks.length}조각 중 ${i + 1}번째 조각 — 이 조각에 보이는 사실만 추출)` : '';
    return `아래 파일 하나에서 연구자 프로필에 관련된 사실만 추출하세요${partNote}.

[규칙]
1. 요약·해석 금지 — 자료에 적힌 사실을 짧은 한 줄씩 그대로 옮긴다.
2. 자료에 없는 내용 금지(추정·창작 금지). 불명확하면 _uncertain에 넣는다.
3. 수치·연도·기관명·저널명 등 구체 정보는 뭉개지 말고 그대로 보존한다.
4. 해당 없는 범주는 빈 배열로 둔다.
5. 아래 JSON 스키마로만 출력한다(설명 문장 금지).

[스키마]
${NOTE_SCHEMA}

[파일: ${doc?.name || ''}]
${chunk}`;
  });
}
