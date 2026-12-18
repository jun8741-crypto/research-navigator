// 심사 에이전트 — registry 비포함(선형 단계 아님, runPlanReviewLoop이 직접 호출).
import { buildReviewPrompt } from '../ai/buildReviewPrompt.js';
import { parseReviewResponse } from '../m7/parseReviewResponse.js';

export const reviewAgent = {
  id: 'review',
  label: '심사',
  systemPrompt: '당신은 NRF 개인기초연구 연구계획서를 평가지표로 엄정하게 채점하는 평가위원입니다. 근거 없는 점수·칭찬을 주지 않습니다.',
  buildPrompt: (plan, inventory) => buildReviewPrompt(plan, inventory),
  parse: (aiText) => parseReviewResponse(aiText), // { review, ok }
  partKinds: ['json'],
};
