import { emptyProfile, TIER_LEVELS } from './schema.js';

// AI가 준 raw 프로필을 스키마에 맞게 정규화한다 (누락 채움, 위계 보정, _meta 보장)
export function normalizeProfile(raw) {
  const base = emptyProfile();
  if (typeof raw !== 'object' || raw === null) return base;

  const out = { ...base, ...raw };
  out.history = { ...base.history, ...(raw.history || {}) };
  out.achievements = { ...base.achievements, ...(raw.achievements || {}) };
  out._meta = { ...base._meta, ...(raw._meta || {}) };
  out._meta.uncertain = [...(out._meta.uncertain || [])];

  out.expertise_tier = (raw.expertise_tier || []).map(t => {
    if (TIER_LEVELS.includes(t.level)) return t;
    out._meta.uncertain.push(`전문성 위계 보정: ${t.skill || '?'} (${t.level} → 개념학습)`);
    return { ...t, level: '개념학습' };
  });
  return out;
}
