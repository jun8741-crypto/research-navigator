// 연구계획서 6섹션 전체 + 평가지표 → 심사위원 채점 JSON 요청 프롬프트(단일 호출).
import { RUBRIC } from '../m7/rubric.js';
import { PLAN_SECTION_KEYS } from '../m7/planSchema.js';

function rubricBlock() {
  return RUBRIC.criteria
    .map(c => `- ${c.key} (${c.label}, 최대 ${c.maxScore}점): ${c.description}`)
    .join('\n');
}

function planBlock(plan) {
  const s = plan.sections || {};
  return PLAN_SECTION_KEYS
    .map(k => `[${k}] ${s[k]?.heading ?? ''}\n${s[k]?.body ?? ''}`)
    .join('\n\n');
}

export function buildReviewPrompt(plan, inventory) {
  const inv = typeof inventory === 'string' ? inventory.trim() : '';
  // 목록이 없으면 블록 자체를 만들지 않는다. 빈 블록은 "가진 게 없다"로 읽혀 오분류를 키운다.
  const inventoryBlock = inv
    ? `\n[신청자가 이미 보유한 자료 — 계획서에 아직 인용되지 않았을 수 있다]\n${inv}\n이 목록에 있는 것은 계획서에 인용·정리하면 되므로 근거 공백이 아니라 문장 결함으로 분류한다.\n`
    : '';
  return `당신은 한국연구재단(NRF) 개인기초연구 연구계획서를 심사하는 평가위원입니다. 아래 평가지표로 계획서를 엄정하게 채점하고 약점을 지적하세요.

[평가지표]
${rubricBlock()}

[연구계획서 6섹션]
${planBlock(plan)}
${inventoryBlock}
[지시]
1. 각 평가 영역(key)을 0~최대점으로 채점하고, comment(한 문장)와 weaknesses(약점 배열, 없으면 빈 배열)를 작성한다.
2. 6개 섹션(necessity, objectives, strategy, capability, impact, etc) 각각에 대해 재생성이 필요한지(needsRevision)와 그 이유(reason)를 판단한다. 점수가 충분히 높은 섹션은 needsRevision=false로 둔다.
3. 근거 없는 칭찬·과장 금지. 실재하지 않는 사실을 지어내지 않는다.
4. 계획서 전체에서 평가위원이 실제로 인정할 만한 강점을 간결한 문장 배열로 작성한다. 근거 없는 칭찬은 지어내지 않으며, 인정할 강점이 없으면 빈 배열로 둔다.
5. 각 지적을 두 종류로 나눈다. 판정 질문은 하나다 — 이 지적을 계획서와 라이프사이클 산출물(프로필·아이디어·실험설계·장비)만 보고 해소할 수 있는가.
   - 그렇다 → weaknesses(문장 결함). 논리 연결 단절, 산출물에 있는 근거를 인용하지 않음, 모호한 표현 등.
   - 아니다 → evidenceGaps(근거 공백). 새 정보 없이는 채울 수 없는 것. 선행연구 비교, 조작인자 결정, 예비 실험 결과, 장비 접근·승인·협력자 등.
   evidenceGaps의 각 항목에는 어느 문항(sectionKey)·어느 평가영역(criterionKey)에 걸리는지와 신청자가 무엇을 하면 되는지(action)를 적는다. 특정할 수 없으면 빈 문자열로 둔다.
6. 아래 JSON 형식으로만 출력한다(설명·머리말·코드펜스 없이 JSON 본문만).

{
  "strengths": [],
  "evidenceGaps": [
    { "text": "", "sectionKey": "", "criterionKey": "", "action": "" }
  ],
  "criteria": [
    { "key": "creativity", "score": 0, "comment": "", "weaknesses": [] }
  ],
  "sectionFlags": {
    "necessity": { "needsRevision": false, "reason": "" },
    "objectives": { "needsRevision": false, "reason": "" },
    "strategy": { "needsRevision": false, "reason": "" },
    "capability": { "needsRevision": false, "reason": "" },
    "impact": { "needsRevision": false, "reason": "" },
    "etc": { "needsRevision": false, "reason": "" }
  }
}`;
}
