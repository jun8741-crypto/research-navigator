import { emptyPlan, normalizePlan, PLAN_SECTION_KEYS } from './planSchema.js';

// 코드펜스(``` ... ```) 제거 후 본문만 반환
function stripFence(text) {
  let s = String(text ?? '').trim();
  const fence = s.match(/```(?:\w+)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  return s;
}

// AI 텍스트 6배열 → plan 객체(전부 산문). 부분 배열 허용, 전부 비면 ok=false.
export function parsePlanResponse(aiTexts) {
  const arr = Array.isArray(aiTexts) ? aiTexts : [aiTexts];
  const plan = emptyPlan();
  PLAN_SECTION_KEYS.forEach((key, i) => {
    const t = stripFence(arr[i]);
    if (t) plan.sections[key].body = t;
  });
  const ok = Object.values(plan.sections).some((s) => s.body);
  return { plan: normalizePlan(plan), ok };
}
