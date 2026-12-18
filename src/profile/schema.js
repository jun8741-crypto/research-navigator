// 프로필 전문성 위계 등급 (정확성 원칙: 과대표현 방지)
export const TIER_LEVELS = ['주력', '확장', '개념학습'];

// 빈 프로필 스키마 (M1 상세설계 §4 + 2026-07-28 CLI 추출 설계 §6)
export function emptyProfile() {
  return {
    summary: '',
    expertise: [],
    history: { education: [], career: [] },
    skills: [],
    interests: [],
    aspiration: '',
    achievements: { papers: [], patents: [], awards: [], projects: [] },
    education_activity: [],
    leadership: [],
    expertise_tier: [],
    // 확장 필드 — REQUIRED에 넣지 않는다(기존 프로필 JSON 임포트 호환).
    equipment_experience: [], // 장비 운영·교육 이력 (장비·ZEUS 단계에서 활용)
    certifications: [],       // 자격증
    service: [],              // 봉사·학회활동
    _extra: [],               // 스키마에 그릇이 없는 사실의 보관함(안전망)
    _meta: { sources: [], uncertain: [] }
  };
}

const REQUIRED = ['summary', 'expertise', 'history', 'skills', 'interests', 'aspiration', 'achievements', '_meta'];

// 프로필 구조 검증
export function validateProfile(p) {
  const errors = [];
  if (typeof p !== 'object' || p === null) return { valid: false, errors: ['profile must be object'] };
  for (const k of REQUIRED) if (!(k in p)) errors.push(`missing field: ${k}`);
  for (const t of (p.expertise_tier || [])) {
    if (!TIER_LEVELS.includes(t.level)) errors.push(`invalid tier level: ${t.level}`);
  }
  return { valid: errors.length === 0, errors };
}
