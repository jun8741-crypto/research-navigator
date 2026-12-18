// equipment 에이전트: 실험설계 + 프로필 → 장비추천.
import { buildEquipmentPrompt } from '../ai/buildEquipmentPrompt.js';
import { parseEquipmentResponse } from '../equipment/parseEquipmentResponse.js';
import { saveEquipmentSet } from '../store/equipmentStore.js';
import { CATALOG } from '../zeusCatalog/catalog.data.js';

export const equipmentAgent = {
  id: 'equipment', label: '장비추천', icon: '🔧',
  role: '실험설계 + 프로필 → 장비추천',
  systemPrompt: '당신은 연구장비 추천 전문가입니다. 장비명은 영어 약어(TEM·XRD 등)로, 연구유형에 맞춰 추천합니다. 지시된 JSON 스키마로만 답합니다.',
  enabled: true,
  dependsOn: ['design', 'profile'],
  // 표준분류 목록을 프롬프트에 실어 AI가 zeusType을 직접 고르게 한다(문자열 추측 대체).
  buildPrompt: (input) => buildEquipmentPrompt(input.design, input.profile, {
    ...(input.params || {}),
    zeusTypes: Object.keys(CATALOG.byType),
  }),
  parse: (aiText) => parseEquipmentResponse(aiText), // { set:{researchType,equipment}, ok }
  persist: (profileId, output, _files, ctx = {}) =>
    saveEquipmentSet(profileId, ctx.ideaTitle || '', output.set.researchType, output.set.equipment, Date.now()),
  gate: 'confirm', // 생성 후 사용자가 확인해야 다음(ZEUS 지도)으로 진행
};
