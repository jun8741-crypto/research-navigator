import { emptyProfile } from '../profile/schema.js';

const TIER_LEVEL_MAP = {
  primary: '주력',
  established: '확장',
  extension: '확장',
  learning: '개념학습',
};

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function collectSources(value, sources, visited) {
  if (typeof value !== 'object' || value === null || visited.has(value)) return;
  visited.add(value);

  if (Array.isArray(value)) {
    for (const item of value) collectSources(item, sources, visited);
    return;
  }

  for (const [key, nested] of Object.entries(value)) {
    if (key === 'sources' && Array.isArray(nested)) {
      for (const source of nested) if (typeof source === 'string') sources.add(source);
    }
    collectSources(nested, sources, visited);
  }
}

function convertExpertiseTier(groups, uncertain) {
  const result = [];

  for (const group of asArray(groups)) {
    if (!isObject(group)) continue;
    const hasKnownTier = Object.hasOwn(TIER_LEVEL_MAP, group.tier);
    const level = hasKnownTier ? TIER_LEVEL_MAP[group.tier] : '개념학습';

    for (const area of asArray(group.areas)) {
      if (!isObject(area)) continue;
      const skill = typeof area.name === 'string' ? area.name : '';
      result.push({ ...area, skill, level });

      // 4단계 위계를 3단계로 접을 때 과대표현을 피하려고 established를 아래 등급에 둔 사실을 남긴다.
      if (group.tier === 'established') {
        uncertain.push(`전문성 위계 축약: ${skill} (원본 tier=established → 확장)`);
      } else if (!hasKnownTier) {
        uncertain.push(`전문성 위계 보정: ${skill} (원본 tier=${String(group.tier)} → 개념학습)`);
      }
    }
  }

  return result;
}

function collectPaperExtras(papers) {
  if (!isObject(papers)) return [];

  const details = {};
  for (const key of [
    'journal_article_count',
    'academic_works_not_counted_as_journal_articles',
    'aggregate_claim_needs_confirmation',
  ]) {
    if (key in papers) details[key] = papers[key];
  }

  // 웹앱 스키마에 그릇이 없는 사실도 잃지 않도록 출처 영역과 함께 _extra에 보관한다.
  return Object.keys(details).length ? [{ papers: details }] : [];
}

export function isRunProfile(raw) {
  return isObject(raw)
    && isObject(raw.summary)
    && typeof raw.summary.text === 'string';
}

export function fromRunProfile(raw) {
  const source = isObject(raw) ? raw : {};
  const profile = emptyProfile();
  const uncertain = asArray(source.needs_confirmation)
    .map((item) => isObject(item) ? item.question : undefined)
    .filter((question) => typeof question === 'string');
  const sources = new Set();
  collectSources(source, sources, new WeakSet());

  profile.summary = typeof source.summary?.text === 'string' ? source.summary.text : '';
  profile.aspiration = typeof source.aspiration?.text === 'string' ? source.aspiration.text : '';
  profile.expertise = asArray(source.expertise);
  profile.skills = asArray(source.skills);
  profile.interests = asArray(source.interests);
  profile.history = {
    education: asArray(source.education),
    career: asArray(source.career),
  };
  profile.achievements = {
    papers: asArray(source.papers?.journal_articles),
    patents: asArray(source.patents),
    awards: asArray(source.awards),
    projects: asArray(source.projects),
  };
  profile.equipment_experience = asArray(source.equipment_experience);
  profile.expertise_tier = convertExpertiseTier(source.expertise_tier, uncertain);
  profile._extra = collectPaperExtras(source.papers);
  profile._meta = { sources: [...sources], uncertain };

  return profile;
}
