// 연구 유형 (M3 상세설계 §6)
export const RESEARCH_TYPES = ['experimental', 'theoretical', 'computational', 'review'];

// 빈 연구설계 (M3 상세설계 §4)
export function emptyDesign() {
  return {
    researchType: '',
    hypotheses: [],
    method: { design: '', sample: '', dataCollection: '', analysis: '', ethics: '' },
    protocol: { steps: [], controls: '', metrics: '', validationAnchor: '' },
    _meta: { profileId: '', ideaTitle: '' }
  };
}

// 설계 구조 검증
export function validateDesign(d) {
  const errors = [];
  if (typeof d !== 'object' || d === null) return { valid: false, errors: ['design must be object'] };
  if (!RESEARCH_TYPES.includes(d.researchType)) errors.push(`invalid researchType: ${d.researchType}`);
  for (const k of ['hypotheses', 'method', 'protocol', '_meta']) {
    if (!(k in d)) errors.push(`missing field: ${k}`);
  }
  return { valid: errors.length === 0, errors };
}

// raw 설계 → 스키마에 맞게 정규화 (중첩 누락 채움, researchType 보정)
export function normalizeDesign(raw) {
  const base = emptyDesign();
  if (typeof raw !== 'object' || raw === null) return base;
  const rt = RESEARCH_TYPES.includes(raw.researchType) ? raw.researchType : '';
  const m = raw.method || {};
  const p = raw.protocol || {};
  const meta = raw._meta || {};
  return {
    researchType: rt,
    hypotheses: Array.isArray(raw.hypotheses) ? raw.hypotheses.map(String) : [],
    method: {
      design: String(m.design ?? ''),
      sample: String(m.sample ?? ''),
      dataCollection: String(m.dataCollection ?? ''),
      analysis: String(m.analysis ?? ''),
      ethics: String(m.ethics ?? '')
    },
    protocol: {
      steps: Array.isArray(p.steps) ? p.steps.map(String) : [],
      controls: String(p.controls ?? ''),
      metrics: String(p.metrics ?? ''),
      validationAnchor: String(p.validationAnchor ?? '')
    },
    _meta: {
      profileId: String(meta.profileId ?? ''),
      ideaTitle: String(meta.ideaTitle ?? '')
    }
  };
}
