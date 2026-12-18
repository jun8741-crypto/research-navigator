// 도메인 전문가 심사 프롬프트 3모드 (스펙 §6.3·§7.2). system은 buildDomainPersona가 담당.
import { PLAN_SECTION_KEYS } from '../m7/planSchema.js';

function designPrompt(payload) {
  return `아래 실험설계를 분야 전문가 관점에서 심사하세요.

[심사 기준]
1. 과학적 타당성: 가설-방법-분석의 논리 연결이 성립하는가.
2. 방법론 적절성: 이 분야 표준 방법·대조군·검증 지표가 갖춰졌는가.
3. 실현가능성: 프로필 역량·통상 자원으로 수행 가능한가.

[지시]
- 통과 수준이면 verdict="pass", 중요한 결함이 있으면 verdict="revise"로 하고 issues에 결함을, suggestions에 개선 방향을 쓴다.
- 아래 JSON으로만 출력한다(설명 문장 금지). 텍스트는 한국어.

{"verdict":"pass|revise","issues":[],"suggestions":[]}

[실험설계]
${JSON.stringify(payload.design ?? {})}`;
}

function equipmentPrompt(payload) {
  return `아래 추천 장비 목록을 분야 전문가 관점에서 심사하세요.

[심사 기준]
1. 적합성: 각 장비가 이 실험설계에 실제로 필요한가(requiredBy가 타당한가).
2. 누락: 이 분야 표준 워크플로에서 필수인데 빠진 장비가 있는가(전처리·시료준비 포함).
3. ZEUS 대조 노트에 "실재 확인 불가"인 장비는 우선 재검토한다.

[지시]
- 각 장비를 fit="적합"|"부적합"|"보류"로 판정하고 reason을 쓴다. 부적합이면 replacement(대체 장비)를 제안한다.
- 누락 장비는 missing에 {name, reason}으로 쓴다(없으면 빈 배열).
- 아래 JSON으로만 출력한다(설명 문장 금지). 텍스트는 한국어(name은 영어 약어 허용).

{"items":[{"name":"","fit":"적합|부적합|보류","reason":"","replacement":""}],"missing":[{"name":"","reason":""}]}

[추천 장비]
${JSON.stringify(payload.equipment ?? [])}

[실험설계]
${JSON.stringify(payload.design ?? {})}

[ZEUS 대조 노트]
${payload.zeusNotes ?? '(없음)'}`;
}

function planPrompt(payload) {
  const s = payload.plan?.sections ?? {};
  const planBlock = PLAN_SECTION_KEYS
    .map(k => `[${k}] ${s[k]?.heading ?? ''}\n${s[k]?.body ?? ''}`)
    .join('\n\n');
  return `아래 연구계획서를 분야 전문가 관점에서 내용 심사하세요(형식·배점 심사는 별도 위원이 수행 — 당신은 내용만).

[심사 기준]
1. 과학적 타당성: 주장·가설이 분야 지식과 모순되지 않는가.
2. 방법론 적절성: 추진전략이 이 분야 표준 관행에 맞는가.
3. 실현가능성: 목표-기간-역량의 균형이 현실적인가.

[지시]
- 섹션별로 needsRevision과 reason을 판단한다(6섹션: ${PLAN_SECTION_KEYS.join(', ')}).
- weaknesses에 내용 약점을 구체적으로 나열한다(없으면 빈 배열).
- 연구가 성립하지 않을 수준의 중대 결함이 있을 때만 blocking=true.
- 지적을 두 종류로 나눈다. 계획서와 라이프사이클 산출물만 보고 해소할 수 있으면 weaknesses에, 새 정보(연구자의 결정·문헌·예비 실험·장비 접근·승인)가 필요하면 evidenceGaps(근거 공백)에 넣는다. evidenceGaps 항목에는 sectionKey·criterionKey·action을 함께 적고 특정할 수 없으면 빈 문자열로 둔다.
- 아래 JSON으로만 출력한다(설명 문장 금지). 텍스트는 한국어.

{"sectionFlags":{${PLAN_SECTION_KEYS.map(k => `"${k}":{"needsRevision":false,"reason":""}`).join(',')}},"weaknesses":[],"blocking":false,"comment":"","evidenceGaps":[]}

[연구계획서]
${planBlock}`;
}

const BUILDERS = { design: designPrompt, equipment: equipmentPrompt, plan: planPrompt };

export function buildDomainReviewPrompt(mode, payload = {}) {
  const b = BUILDERS[mode];
  if (!b) throw new Error(`unknown domain review mode: ${mode}`);
  return b(payload);
}
