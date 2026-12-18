import { emptyProfile } from './schema.js';

// 분할 생성된 부분 프로필들(정체성·이력·성과)을 완전한 프로필 1개로 병합한다.
// 각 부분은 자기 담당 필드만 채워 오므로, 있으면 채우고 없으면 빈 구조를 유지한다.
// _meta(sources·uncertain)는 모든 부분의 합집합(중복 제거).
export function mergeProfileParts(parts) {
  const base = emptyProfile();
  const sources = new Set();
  const uncertain = new Set();
  const scalarOrArrayKeys = ['summary', 'expertise', 'skills', 'interests', 'aspiration', 'education_activity', 'leadership', 'expertise_tier'];

  for (const part of parts || []) {
    if (!part || typeof part !== 'object') continue;
    for (const key of scalarOrArrayKeys) {
      if (part[key] !== undefined) base[key] = part[key];
    }
    if (part.history && typeof part.history === 'object') {
      base.history = { education: part.history.education || [], career: part.history.career || [] };
    }
    if (part.achievements && typeof part.achievements === 'object') {
      base.achievements = {
        papers: part.achievements.papers || [],
        patents: part.achievements.patents || [],
        awards: part.achievements.awards || [],
        projects: part.achievements.projects || [],
      };
    }
    if (part._meta && typeof part._meta === 'object') {
      (part._meta.sources || []).forEach((s) => sources.add(s));
      (part._meta.uncertain || []).forEach((u) => uncertain.add(u));
    }
  }
  base._meta = { sources: [...sources], uncertain: [...uncertain] };
  return base;
}
