import { normalizeIdeaSet } from '../idea/ideaSchema.js';

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function convertCandidate(raw) {
  const source = isObject(raw) ? raw : {};
  const noveltyStatus = source.novelty_status == null ? '' : String(source.novelty_status);
  const novelty = String(source.novelty_hypothesis ?? '');

  return {
    normalized: {
      title: source.title,
      researchQuestion: source.research_question,
      significance: source.problem,
      feasibility: source.feasibility?.score,
      profileFit: asArray(source.profile_fit).map(String).join('\n'),
      novelty: noveltyStatus ? `${novelty} (신규성 확인: ${noveltyStatus})` : novelty,
    },
    meta: {
      id: source.id,
      hypothesisDirection: source.hypothesis_direction,
      feasibilityRationale: source.feasibility?.rationale,
      resources: asArray(source.resources),
      risks: asArray(source.risks),
      evidenceGaps: asArray(source.evidence_gaps),
    },
  };
}

function convert(raw) {
  const source = isObject(raw) ? raw : {};
  const candidates = Array.isArray(source.candidates)
    ? source.candidates
    : (isObject(source.selected) ? [source.selected] : []);
  const converted = candidates.map(convertCandidate);
  const ideas = normalizeIdeaSet(converted.map(item => item.normalized));

  // 공용 정규화기는 고정 스키마만 남기므로 런 재처리에 필요한 근거는 정규화 뒤에 복원한다.
  ideas.forEach((idea, index) => {
    idea._meta = converted[index].meta;
  });

  return {
    ideas,
    selectedId: isObject(source.selected) && source.selected.id != null
      ? String(source.selected.id)
      : '',
  };
}

export function fromRunIdea(raw) {
  try {
    return convert(raw);
  } catch {
    // 손상된 외부 JSON 하나가 같은 드롭의 다른 산출물 적용까지 막아서는 안 된다.
    return { ideas: [], selectedId: '' };
  }
}
