// M6 논문 초안(제안서) 데이터 모델. 산문 8섹션 + 구조화 references/keywords.
export const PAPER_SECTION_KEYS = ['intro', 'questions', 'literature', 'method', 'expectedResults', 'discussion', 'conclusion', 'abstract'];

const HEADINGS = {
  intro: '서론', questions: '연구 질문 및 가설', literature: '문헌 검토', method: '연구 방법',
  expectedResults: '기대 결과', discussion: '기대효과 및 논의', conclusion: '결론', abstract: '초록',
};

// 빈 paper (모든 섹션 heading 고정, body 빈 문자열)
export function emptyPaper() {
  const sections = {};
  for (const k of PAPER_SECTION_KEYS) sections[k] = { heading: HEADINGS[k], body: '' };
  return { sections, references: [], keywords: [], _meta: { generatedAt: null, sourceProfileId: '', ideaTitle: '' } };
}

// 정규화: 누락 섹션 채움, heading 강제, body·keywords trim, references citation 없는 항목 제거
export function normalizePaper(raw) {
  const base = emptyPaper();
  if (typeof raw !== 'object' || raw === null) return base;
  for (const k of PAPER_SECTION_KEYS) {
    base.sections[k] = { heading: HEADINGS[k], body: String(raw.sections?.[k]?.body ?? '').trim() };
  }
  base.references = Array.isArray(raw.references)
    ? raw.references.map((r) => ({
        citation: String(r?.citation ?? '').trim(),
        scholarUrl: String(r?.scholarUrl ?? '').trim(),
        uncertain: Boolean(r?.uncertain),
      })).filter((r) => r.citation)
    : [];
  base.keywords = Array.isArray(raw.keywords)
    ? raw.keywords.map((k) => String(k).trim()).filter(Boolean)
    : [];
  base._meta = {
    generatedAt: raw._meta?.generatedAt ?? null,
    sourceProfileId: String(raw._meta?.sourceProfileId ?? ''),
    ideaTitle: String(raw._meta?.ideaTitle ?? ''),
  };
  return base;
}

// 검증: sections 8개 존재·references/keywords 배열
export function validatePaper(p) {
  const errors = [];
  if (typeof p !== 'object' || p === null) return { valid: false, errors: ['paper must be object'] };
  if (typeof p.sections !== 'object' || p.sections === null) errors.push('sections must be object');
  else for (const k of PAPER_SECTION_KEYS) if (!(k in p.sections)) errors.push(`missing section: ${k}`);
  if (!Array.isArray(p.references)) errors.push('references must be array');
  if (!Array.isArray(p.keywords)) errors.push('keywords must be array');
  return { valid: errors.length === 0, errors };
}
