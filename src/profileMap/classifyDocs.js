// 맵 단계 앞의 휴리스틱 분류(AI 콜 없음): core(CV·실적 등 종합문서) / paper(논문) / other.
// 용도: ① 리듀스 코퍼스에서 core 노트 선두 배치(프롬프트 위치=주의 가중)
//      ② 사실 상충 시 core 우선 지시의 근거. reason은 UI 표시용(오분류 가시화).
const CORE_NAME = /(cv|resume|이력|경력|실적|업적|profile|프로필)/i;
const HEAD_LEN = 4000; // core 내용 시그널은 문서 앞부분만 본다(오탐 억제). paper의 References/DOI는 문서 끝에 위치하므로 전체를 스캔한다.

export function classifyDoc(doc) {
  const name = doc?.name || '';
  const text = doc?.text || '';
  const head = text.slice(0, HEAD_LEN);

  if (CORE_NAME.test(name)) {
    return { priority: 'core', reason: '파일명에 CV/이력/실적 시그널' };
  }
  const signals = [/(학력|학위|education)/i, /(경력|career|근무|소속)/i, /(논문|publication|papers|실적)/i]
    .filter((re) => re.test(head)).length;
  if (signals >= 2) {
    return { priority: 'core', reason: '내용에 학력·경력·논문 목록 공존' };
  }
  if (/\babstract\b/i.test(head) && (/\breferences\b/i.test(text) || /\bdoi\b|10\.\d{4,}\//i.test(text))) {
    return { priority: 'paper', reason: '내용에 Abstract + References/DOI 패턴' };
  }
  return { priority: 'other', reason: '종합문서·논문 시그널 없음' };
}

export function classifyDocs(docs) {
  return (docs || []).map((d) => ({ ...d, ...classifyDoc(d) }));
}
