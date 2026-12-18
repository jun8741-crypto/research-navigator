// zeus 단계: M5 ZEUS 지도. AI/API 호출 없는 view 단계(컨셉 UI).
// M4 equipment 데이터로 ZEUS 검색 링크 + Leaflet 컨셉 지도를 렌더한다(app.js renderZeus).
export const zeusAgent = {
  id: 'zeus', label: 'ZEUS 지도', icon: '🗺️',
  role: '추천 장비를 ZEUS(국가연구시설장비)에서 찾기 + 위치 지도(연동 예정)',
  type: 'view',
  systemPrompt: '',
  enabled: true,
  dependsOn: ['equipment'],
  buildPrompt: () => '',
  parse: () => ({ ok: true }),
  persist: () => {},
  gate: null,
};
