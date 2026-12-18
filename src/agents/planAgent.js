// plan 에이전트: 프로필·아이디어·실험설계·장비 → NRF 개인기초 연구계획서(6문항).
import { buildPlanPromptParts, PLAN_PART_KINDS } from '../ai/buildPlanPrompt.js';
import { parsePlanResponse } from '../m7/parsePlanResponse.js';
import { savePlan } from '../store/planStore.js';

export const planAgent = {
  id: 'plan', label: '연구계획서', icon: '📋',
  role: '프로필·아이디어·실험설계·장비 → NRF 개인기초 연구계획서(6문항)',
  systemPrompt: '당신은 한국연구재단(NRF) 개인기초연구 연구계획서를 학술 문어체로 작성하는 연구기획 코치입니다. 실재하는 업적·문헌만 쓰고, 수치·출처를 지어내지 않습니다.',
  enabled: true,
  dependsOn: ['profile', 'idea', 'design', 'equipment'],
  buildPrompt: (input) => buildPlanPromptParts(input, {
    literatureBlock: input.params?.literatureBlock ?? '',
    equipmentBlock: input.params?.equipmentBlock ?? '',
  }),
  parse: (aiTexts) => parsePlanResponse(aiTexts), // { plan, ok }
  persist: (profileId, output) => savePlan(profileId, output.plan, Date.now()),
  partKinds: PLAN_PART_KINDS, // 6문항 전부 prose
  gate: 'confirm',
};
