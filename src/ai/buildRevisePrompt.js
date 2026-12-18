// 약점으로 지적된 단일 섹션을 심사평을 반영해 개선하는 프롬프트(산문 출력).
// 원칙 2가 이 프롬프트의 핵심이다. 심사관은 개선자가 채울 수 없는 것(선행연구 비교·예비 결과)을
// 요구하고, 개선자는 사실을 지어낼 수 없다. 예전에는 그 자리에 [출처 확인 필요]를 쓰라고 안내했는데,
// 모델이 그것을 확장해 핵심 가설까지 [증가/감소] 같은 빈칸 서식으로 바꿔 놓았다. 그러면 심사관이
// 빈칸을 세어 "미정"으로 감점하고, 회차마다 빈칸이 늘어 총점이 내려간다(실측 59→48→36).
// 그래서 빈칸 대신 주장 수위를 낮추고 한계를 문장으로 밝히게 한다 — 정확성은 유지하면서.
/**
 * @param {{sectionKey, heading, body, flag:{reason}, weaknesses:string[],
 *          ctx:{profile,idea,design,equipment}, maxChars?:number}} args
 * @returns {string}
 */
export function buildRevisePrompt(args) {
  const { heading, body, flag, weaknesses = [], ctx = {}, maxChars } = args;
  const weakLines = weaknesses.length ? weaknesses.map(w => `- ${w}`).join('\n') : '- (구체 약점 없음)';
  const limit = Number(maxChars);
  // 비율 대신 글자수를 직접 줘야 모델이 상한을 일관되게 적용할 수 있다.
  const lengthRule = Number.isFinite(limit) && limit > 0
    ? `\n5. 분량은 ${Math.round(limit)}자 이내로 쓴다. 약점 해소에 필요한 만큼만 늘리고, 기존 내용을 장황하게 늘려 쓰지 않는다.`
    : '';
  return `당신은 한국연구재단(NRF) 개인기초연구 연구계획서를 보완하는 연구기획 코치입니다. "${heading}" 문항을 심사 지적에 따라 개선하세요.

[현재 본문]
${body}

[심사위원 지적]
${flag?.reason ?? ''}

[보완할 약점]
${weakLines}

[원칙]
1. 심사 지적과 약점을 해소하되, 라이프사이클 산출물에 실재하는 근거만 사용한다. 수치·문헌·업적을 지어내지 않는다.
2. 근거가 없는 항목은 대괄호나 빈칸으로 남기지 않는다. 대신 과도한 주장의 수위를 낮추고, 무엇이 확인되면 어떻게 진행할지를 실행 게이트와 결론 범위 제한으로 산문에 녹여 쓴다. 확인되지 않은 사실은 확인되지 않았다고 문장으로 밝힌다.
3. 학술 문어체 평서형(~이다/~하였다/~로 기대된다)을 쓰고 경어체는 금지한다.
4. 한국어 학술 문어체 산문으로만 출력한다(JSON·제목·머리말 금지, 개선된 본문만).${lengthRule}

[연구자 프로필]
${ctx.profile ?? '{}'}
[연구 주제·아이디어]
${ctx.idea ?? '{}'}
[실험설계]
${ctx.design ?? '{}'}
[추천 장비]
${ctx.equipment ?? '[]'}`;
}
