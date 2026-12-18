// profile 에이전트: 맵 단계 추출 노트 → 연구 프로필 9항목(리듀스).
// 분할 생성: 정체성·이력·성과 3조각을 병렬로 짧게 생성(각 호출 ~15초)해 병합.
// 동기 함수 30초 한도 안에서 풍부한 프로필(논문 다수 포함)을 만들기 위함.
import { buildProfilePromptParts } from '../ai/buildPrompt.js';
import { parseProfileResponse } from '../profile/parseAIResponse.js';
import { mergeProfileParts } from '../profile/mergeProfileParts.js';
import { normalizeProfile } from '../profile/normalize.js';
import { createProfile, saveProfile } from '../store/profileStore.js';

export const profileAgent = {
  id: 'profile', label: '프로필', icon: '🧭',
  role: '자료 분석 → 연구 프로필 9항목 생성',
  systemPrompt: '당신은 연구 프로필 분석가입니다. 자료에 없는 내용은 만들지 말고, 불확실하면 표시합니다. 지시된 JSON 스키마로만 답합니다.',
  enabled: true,
  dependsOn: [],
  buildPrompt: (input) => buildProfilePromptParts(input.notes), // 배열 → runAgent가 순차 호출
  // 분할 응답 배열을 부분 프로필로 파싱 → 병합. 전부 실패할 때만 에러로 드러낸다.
  parse: (aiTexts) => {
    const texts = Array.isArray(aiTexts) ? aiTexts : [aiTexts];
    const results = texts.map((t) => parseProfileResponse(t));
    if (results.every((r) => !r.ok)) {
      throw new Error('AI 응답을 프로필로 해석하지 못했습니다(출력이 잘렸을 수 있음 — 자료를 줄여 다시 시도하세요).');
    }
    const merged = mergeProfileParts(results.filter((r) => r.ok).map((r) => r.profile));
    return normalizeProfile(merged);
  },
  // output = 정규화 프로필. files = 업로드 메타(app.js가 전달). 새 프로필 생성 후 저장.
  persist: (_profileId, output, files = []) => {
    const id = createProfile('내 프로필', Date.now());
    saveProfile(id, { profile: output, uploadedFiles: files }, Date.now());
    return id;
  },
  partKinds: ['json', 'json', 'json'],
  gate: 'confirm',
};
