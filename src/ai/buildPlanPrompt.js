// 라이프사이클 산출물 → NRF 개인기초 연구계획서 6문항 프롬프트 배열(전부 산문).

// 문항 정의 (NRF 개인기초연구 연구계획서 표준 6문항)
const PLAN_PARTS = [
  {
    heading: '연구과제의 필요성',
    instruction: '제안 연구의 개념을 핵심어 중심으로 간략히 제시하고, 연구가설과 그 도출근거, 본 연구의 중요성을 서술한다. 해당 시 향후 연구주제의 심화·발전 가능성도 한 단락으로 덧붙인다.',
  },
  {
    heading: '연구과제의 목표 및 내용',
    instruction: '최종 연구목표를 제시하고 연구내용·목표·범위를 서술한다. 연구기간·연구비의 적정성은 데이터가 없으면 "예시/제안"임을 명시하며, 금액·수치를 지어내지 않는다.',
  },
  {
    heading: '추진전략·방법 및 추진체계',
    instruction: '연구목표 달성을 위한 구체적 추진전략과 방법을 실험설계(method·protocol)와 추천 장비를 근거로 서술하고, 추진체계를 기술한다.',
  },
  {
    heading: '연구자의 연구 수행역량',
    instruction: '프로필에 제시된 연구자의 실제 업적·선행연구·경력만을 근거로 본 연구 수행역량을 서술한다. 프로필에 없는 논문·특허·실적을 지어내지 않는다.',
  },
  {
    heading: '활용방안 및 기대효과',
    instruction: '연구성과의 활용방안과, 과학기술적·경제산업적·사회적 세 측면의 기대효과·파급효과를 서술한다.',
  },
  {
    heading: '기타',
    instruction: '연구윤리 준수·안전 등 추가로 필요한 사항을 간략히 서술한다(없으면 짧게). 과장·날조 금지.',
  },
];

export const PLAN_PART_KINDS = PLAN_PARTS.map(() => 'prose');

/**
 * 개별 문항 프롬프트 문자열 생성.
 * @param {{ heading: string, instruction: string }} part - 문항 정의
 * @param {{ profile: string, idea: string, design: string, equipment: string }} ctx - JSON 직렬화된 컨텍스트
 * @param {string} literatureBlock - (선택) 문헌 블록. 필요성 문항(0번)에만 주입된다.
 * @param {string} equipmentBlock - (선택) ZEUS 장비 집계 블록. 추진전략 문항(2번)에만 주입된다.
 * @returns {string} LLM에 전달할 프롬프트 문자열
 */
function buildPlanPrompt(part, ctx, literatureBlock = '', equipmentBlock = '') {
  return `당신은 한국연구재단(NRF) 개인기초연구 연구계획서를 작성하는 연구기획 코치입니다. 아래 라이프사이클 산출물을 근거로 "${part.heading}" 문항을 작성하세요.

[원칙]
1. 학술 문어체 평서형(~이다/~하였다/~로 기대된다)을 쓰고, 경어체(~입니다/~합니다)는 금지한다.
2. 출력 텍스트는 한국어로 쓴다.
3. 연구자 업적·선행연구는 프로필에 실재하는 것만 쓰고, 외부 문헌은 실재하는 것만 (저자, 연도)로 인용한다. 불확실하면 [출처 확인 필요], 수치·금액은 데이터가 없으면 [기재 필요]로 표시한다. 지어내지 않는다.
4. ${part.instruction}
5. 한국어 학술 문어체 산문으로만 출력한다(JSON·제목·머리말 금지, 본문만).

[문체 예시]
"본 연구는 저온 용액공정 유기 반도체 박막의 결함 밀도 한계를 첨가제 설계로 극복하고자 한다." (이 밀도의 학술 문어체로 쓴다 — 내용 복제 금지, 문체만 참고)

[출력 전 자기검증]
- 일반론 문장("~은 중요하다" 류)이 남아 있지 않은가?
- 모든 주장에 라이프사이클 산출물의 근거가 있는가?
- 지어낸 수치·문헌·업적이 없는가?

${literatureBlock ? `\n${literatureBlock}\n(위 문헌은 실재 논문이다 — 필요성 서술에서 (저자·제목 일부, 연도) 형태로 인용 가능. 목록 밖 문헌은 지어내지 않는다.)\n` : ''}
${equipmentBlock ? `\n${equipmentBlock}\n(위 수치는 ZEUS 공개 데이터의 집계 통계다 — 장비 접근·공동활용·대체경로 등 확보 계획의 근거로 인용 가능. 목록 밖 장비나 특정 기관명은 지어내지 않는다.)\n` : ''}
[연구자 프로필]
${ctx.profile}
[연구 주제·아이디어]
${ctx.idea}
[실험설계]
${ctx.design}
[추천 장비]
${ctx.equipment}`;
}

/**
 * 라이프사이클 산출물 입력 → NRF 연구계획서 6문항 프롬프트 배열.
 * 04 수행역량 문항에는 profile.achievements·history를 포함해 실제 업적을 주입한다.
 * @param {{ profile, idea, design, equipment } | null} input - orchestrator buildInput 결과
 * @param {{ literatureBlock?: string, equipmentBlock?: string }} opts - 문헌은 0번, 장비 집계는 2번 문항에만 주입.
 * @returns {string[]} 6개 문항 프롬프트 문자열 배열
 */
export function buildPlanPromptParts(input, opts = {}) {
  const inp = input || {};

  // 04 수행역량 문항용으로 achievements·history 포함한 확장 프로필 직렬화
  const profileFull = inp.profile
    ? {
        summary: inp.profile.summary,
        expertise: inp.profile.expertise,
        achievements: inp.profile.achievements,   // 업적(논문·특허 등) 주입
        history: inp.profile.history,              // 경력 이력 주입
      }
    : {};

  const ctx = {
    profile: JSON.stringify(profileFull),
    idea: JSON.stringify(
      inp.idea
        ? {
            title: inp.idea.title,
            researchQuestion: inp.idea.researchQuestion,
            significance: inp.idea.significance,
          }
        : {}
    ),
    design: JSON.stringify(inp.design || {}),
    equipment: JSON.stringify((inp.equipment?.equipment || []).map((e) => e.name)),
  };

  const lit = String(opts.literatureBlock ?? '');
  // 문헌은 필요성(0), 장비 집계는 추진전략(2)에만 넣는다. 6문항 전부에 실으면
  // 같은 입력이 6번 반복돼 비용이 늘고 무관한 문항까지 장비 이야기를 쓴다.
  const eq = String(opts.equipmentBlock ?? '');
  return PLAN_PARTS.map((part, i) => buildPlanPrompt(part, ctx, i === 0 ? lit : '', i === 2 ? eq : ''));
}
