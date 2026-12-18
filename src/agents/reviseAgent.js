// 개선 에이전트 — registry 비포함. 약점 섹션을 산문으로 재작성.
import { buildRevisePrompt } from '../ai/buildRevisePrompt.js';

export const reviseAgent = {
  id: 'revise',
  label: '개선',
  systemPrompt: '당신은 NRF 개인기초연구 연구계획서를 심사 지적에 맞춰 보완하는 연구기획 코치입니다. 실재 근거만 쓰고 지어내지 않습니다.',
  buildPrompt: (args) => buildRevisePrompt(args),
  partKinds: ['prose'],
};
