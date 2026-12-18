// M7 연구계획서(NRF 개인기초 6문항) 데이터 모델. 전부 산문(references/keywords 없음).
export const PLAN_SECTION_KEYS = ['necessity', 'objectives', 'strategy', 'capability', 'impact', 'etc'];

const HEADINGS = {
  necessity: '연구과제의 필요성',
  objectives: '연구과제의 목표 및 내용',
  strategy: '추진전략·방법 및 추진체계',
  capability: '연구자의 연구 수행역량',
  impact: '활용방안 및 기대효과',
  etc: '기타',
};

export function emptyPlan() {
  const sections = {};
  for (const k of PLAN_SECTION_KEYS) sections[k] = { heading: HEADINGS[k], body: '' };
  return { sections, _meta: { generatedAt: null, sourceProfileId: '', ideaTitle: '' } };
}

export function normalizePlan(raw) {
  const base = emptyPlan();
  if (typeof raw !== 'object' || raw === null) return base;
  for (const k of PLAN_SECTION_KEYS) {
    base.sections[k] = { heading: HEADINGS[k], body: String(raw.sections?.[k]?.body ?? '').trim() };
  }
  base._meta = {
    generatedAt: raw._meta?.generatedAt ?? null,
    sourceProfileId: String(raw._meta?.sourceProfileId ?? ''),
    ideaTitle: String(raw._meta?.ideaTitle ?? ''),
  };
  return base;
}

export function validatePlan(p) {
  const errors = [];
  if (typeof p !== 'object' || p === null) return { valid: false, errors: ['plan must be object'] };
  if (typeof p.sections !== 'object' || p.sections === null) errors.push('sections must be object');
  else for (const k of PLAN_SECTION_KEYS) if (!(k in p.sections)) errors.push(`missing section: ${k}`);
  return { valid: errors.length === 0, errors };
}
