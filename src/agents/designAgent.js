// design 에이전트: 선택 아이디어 + 프로필 → 실험설계.
import { buildDesignPrompt } from '../ai/buildDesignPrompt.js';
import { parseDesignResponse } from '../design/parseDesignResponse.js';
import { saveDesign } from '../store/designStore.js';

export const designAgent = {
  id: 'design', label: '실험설계', icon: '🔬',
  role: '선택 아이디어 + 프로필 → 실험설계',
  systemPrompt: '당신은 연구 방법론 설계자입니다. 연구유형에 맞춰 설계하고 RQ–분석기법 정합성을 지킵니다. 수치·통계값을 날조하지 않습니다. 지시된 JSON 스키마로만 답합니다.',
  enabled: true,
  dependsOn: ['idea', 'profile'],
  buildPrompt: (input) => buildDesignPrompt(input.idea, input.profile, input.params || {}),
  parse: (aiText) => parseDesignResponse(aiText), // { design, ok }
  persist: (profileId, output, _files, ctx = {}) =>
    saveDesign(profileId, ctx.ideaTitle || '', output.design, Date.now()),
  gate: 'confirm', // 생성 후 사용자가 확인해야 다음(장비추천)으로 진행
};
