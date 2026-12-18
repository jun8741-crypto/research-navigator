// 라이프사이클 산출물 → 연구 제안서 초안 9섹션 프롬프트 배열.
// 0~6 산문, 7 참고문헌(JSON), 8 초록(JSON). runAgent가 순차 비동기 호출한다.

// 섹션 정의 (생성 순서)
const PAPER_PARTS = [
  { kind: 'prose', heading: '서론', instruction: '연구 배경, 문제 제기, 연구 목적을 서술한다. 아이디어의 주제와 의의를 배경·목적에 녹인다.' },
  { kind: 'prose', heading: '연구 질문 및 가설', instruction: '주 연구질문과 세부 질문, 검증 가능한 가설(H1·H2), 변수 관계를 서술한다. 실험설계의 가설을 반영한다.' },
  { kind: 'prose', heading: '문헌 검토', instruction: '선행연구를 논점별로 정리하고 연구 갭을 도출한다. 실재하는 문헌만 (저자, 연도)로 인용하고, 불확실하면 [출처 확인 필요]로 표시한다. 없는 저자·논문·DOI를 지어내지 않는다.' },
  { kind: 'prose', heading: '연구 방법', instruction: '연구 설계, 대상/표본, 자료수집, 분석 방법, 윤리를 서술한다. 실험설계(method·protocol)와 추천 장비를 근거로 구체화한다.' },
  { kind: 'prose', heading: '기대 결과', instruction: '아직 수행하지 않은 연구이므로 "예상/기대 결과"로 명시해 서술 골격을 제시한다. 구체 수치·통계값은 지어내지 말고 필요한 자리에 [분석값 입력]으로 표시한다.' },
  { kind: 'prose', heading: '기대효과 및 논의', instruction: '예상 함의, 이론적·실무적 기여, 예상 한계를 서술한다. 없는 수치를 지어내지 않는다.' },
  { kind: 'prose', heading: '결론', instruction: '핵심 기여를 한 문장으로 압축하고, 요약과 후속 연구 방향을 서술한다.' },
  { kind: 'json', heading: '참고문헌', instruction: '문헌 검토에서 인용한 실재 문헌을 APA 형식 citation 문자열로 정리한다. 존재가 불확실하면 uncertain을 true로 한다. URL·DOI는 넣지 않는다(검색 링크는 시스템이 생성한다).', schema: '{"references":[{"citation":"저자 (연도). 제목. 저널/출판사.","uncertain":false}]}' },
  { kind: 'json', heading: '초록', instruction: '원고 전체를 요약한 초록을 작성한다(연구 목적·방법·기대결과·기대효과 균형). 핵심 키워드 5개를 keywords에 담는다.', schema: '{"body":"초록 본문(한 단락)","keywords":["키워드1","키워드2","키워드3","키워드4","키워드5"]}' },
];

export const PAPER_PART_KINDS = PAPER_PARTS.map((p) => p.kind);

// 개별 섹션 프롬프트 문자열 생성.
function buildPaperPrompt(part, ctx) {
  const fmt = part.kind === 'json'
    ? `아래 JSON 스키마로만 출력한다(설명 문장 금지).\n[스키마]\n${part.schema}`
    : '한국어 학술 문어체 산문으로만 출력한다(JSON·제목·머리말 금지, 본문만).';
  return `당신은 한국어 학술 문어체로 연구 제안서 초안을 작성하는 논문 코치입니다. 아래 라이프사이클 산출물을 근거로 "${part.heading}" 섹션을 작성하세요.

[원칙]
1. 학술 문어체 평서형(~이다/~하였다/~로 나타날 것이다)을 쓰고, 경어체(~입니다/~합니다)는 금지한다.
2. 아직 수행하지 않은 연구의 제안서이므로 결과·효과는 "예상/기대"로 명시한다.
3. 선행연구·이론은 실재하는 문헌만 (저자, 연도)로 인용하고, 불확실하면 [출처 확인 필요]로 표시한다. 저자·논문·DOI·수치를 지어내지 않는다.
4. 출력 텍스트는 한국어로 쓴다(입력 자료가 영어여도).
5. ${part.instruction}
6. ${fmt}

[연구자 프로필]
${ctx.profile}
[연구 주제·아이디어]
${ctx.idea}
[실험설계]
${ctx.design}
[추천 장비]
${ctx.equipment}`;
}

// 입력(profile·idea·design·equipment) → 9개 섹션 프롬프트 배열.
export function buildPaperPromptParts(input) {
  const inp = input || {};
  const ctx = {
    profile: JSON.stringify(inp.profile ? { summary: inp.profile.summary, expertise: inp.profile.expertise } : {}),
    idea: JSON.stringify(inp.idea ? { title: inp.idea.title, researchQuestion: inp.idea.researchQuestion, significance: inp.idea.significance } : {}),
    design: JSON.stringify(inp.design || {}),
    equipment: JSON.stringify((inp.equipment?.equipment || []).map((e) => e.name)),
  };
  return PAPER_PARTS.map((part) => buildPaperPrompt(part, ctx));
}
