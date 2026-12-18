import { isRunProfile } from './fromRunProfile.js';

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function detectRunArtifact(raw) {
  if (isRunProfile(raw)) return 'profile';

  // 빈 배열의 every는 공허참이므로 실제 원소가 있어야 산출물로 판별한다.
  if (isObject(raw) && Array.isArray(raw.sections) && raw.sections.length > 0
    && raw.sections.every(section => isObject(section)
      && typeof section.title === 'string'
      && typeof section.content === 'string')) {
    return 'plan';
  }

  if (Array.isArray(raw) && raw.length > 0
    && raw.every(review => isObject(review)
      && typeof review.iteration === 'number'
      && isObject(review.criteria))) {
    return 'review';
  }

  if (isObject(raw)) {
    const hasCandidates = Array.isArray(raw.candidates) && raw.candidates.length > 0
      && raw.candidates.every(candidate => isObject(candidate)
        && typeof candidate.research_question === 'string');
    const hasSelected = isObject(raw.selected)
      && typeof raw.selected.research_question === 'string';
    if (hasCandidates || hasSelected) return 'idea';
  }

  if (isObject(raw) && isObject(raw.research_type)
    && typeof raw.research_type.type === 'string'
    && Array.isArray(raw.protocol)) {
    return 'design';
  }

  // 빈 배열의 every는 공허참이므로 실제 장비가 있는 경우에만 산출물로 판별한다.
  if (isObject(raw) && Array.isArray(raw.equipment) && raw.equipment.length > 0
    && raw.equipment.every(item => isObject(item)
      && typeof item.name === 'string'
      && typeof item.purpose === 'string')) {
    return 'equipment';
  }

  return null;
}
