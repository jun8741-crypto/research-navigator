// idea 에이전트: 확정 프로필 → 아이디어 후보 3~5개.
import { buildIdeaPrompt } from '../ai/buildIdeaPrompt.js';
import { parseIdeasResponse } from '../idea/parseIdeasResponse.js';
import { saveIdeaSet } from '../store/ideaStore.js';

export const ideaAgent = {
  id: 'idea', label: '아이디어', icon: '💡',
  role: '확정 프로필 → 연구 아이디어 후보 3~5개',
  systemPrompt: '당신은 연구 주제 설계자입니다. 실현 가능한 후보만 제시하고, profileFit을 자료에 근거해 인용합니다. 지시된 JSON 스키마로만 답합니다.',
  enabled: true,
  dependsOn: ['profile'],
  buildPrompt: (input) => buildIdeaPrompt(input.profile, input.params || {}),
  parse: (aiText) => parseIdeasResponse(aiText), // { ideas, ok }
  persist: (profileId, output) => saveIdeaSet(profileId, output.ideas, Date.now()),
  gate: 'select',
};
