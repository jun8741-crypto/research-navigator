// evaluation 단계(07): AI 심사 평가 결과(평가지표 점수·약점·총점 추이) view 단계.
// AI 호출 없음 — runPlanReviewLoop(연구계획서 단계)이 reviewStore에 채운 심사 결과를 표시한다.
export const evaluationStage = {
  id: 'evaluation', label: 'AI 심사 평가', icon: '🎓',
  role: '연구계획서 AI 심사 결과(평가지표 점수·약점·총점 추이) 표시',
  type: 'view',
  systemPrompt: '',
  enabled: true,
  dependsOn: ['plan'],
  buildPrompt: () => '',
  parse: () => ({ ok: true }),
  persist: () => {},
  gate: null,
};
