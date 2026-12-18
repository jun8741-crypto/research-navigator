// 단계별 모델 정책 — 단일 진실 공급원 (스펙 §4.1).
// tier는 서버(api/generate.js)가 env 모델명으로 매핑한다:
//   mini→AI_MODEL_MINI, main→AI_MODEL_MAIN, review→AI_MODEL_REVIEW (폴백 AI_MODEL),
//   profile→AI_MODEL_PROFILE(폴백 AI_MODEL_MAIN).
// review 티어를 생성(main)과 분리하는 이유: 같은 모델이 자기 글을 심사하면
// 자기 선호 편향으로 점수가 후해져 루프가 조기 수렴한다 → 교차 심사.

export const TIERS = ['mini', 'main', 'review', 'profile'];

export const MODEL_POLICY = {
  profileExtract: { tier: 'mini',    temperature: 0.1, maxTokens: 4000 }, // 맵 — 받아쓰기 추출, 저비용·저온도
  profile:        { tier: 'profile', temperature: 0.3, maxTokens: 4000 }, // 리듀스 — env AI_MODEL_PROFILE(미설정 시 MAIN 폴백)
  idea:         { tier: 'main',   temperature: 0.4, maxTokens: 4000 },
  design:       { tier: 'main',   temperature: 0.4, maxTokens: 4000 },
  // 장비 목록은 JSON이 길고 reasoning 모델이 완성 예산의 상당 부분을 사고 토큰으로 먼저 쓴다.
  equipment:    { tier: 'main',   temperature: 0.4, maxTokens: 8000 },
  plan:         { tier: 'main',   temperature: 0.4, maxTokens: 8000 }, // 최종 산출물, 작문 깊이
  revise:       { tier: 'main',   temperature: 0.4, maxTokens: 8000 },
  // 심사 출력은 strengths·evidenceGaps(항목당 4필드)·criteria 6개(comment+weaknesses)·
  // sectionFlags 6개로 커졌다. 예산 2000에서는 한국어 응답이 length로 잘려 심사가 통째로 실패했다.
  review:       { tier: 'review', temperature: 0.1, maxTokens: 8000 }, // 심사는 일관성 우선
  domainReview: { tier: 'review', temperature: 0.1, maxTokens: 4000 },
  detectDomain: { tier: 'mini',   temperature: 0.1, maxTokens: 1000 }, // 분류 작업, 저비용
};

export function policyFor(stageId) {
  return MODEL_POLICY[stageId] || { tier: 'main', temperature: 0.4, maxTokens: 4000 };
}
