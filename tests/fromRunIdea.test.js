import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunIdea } from '../src/adapters/fromRunIdea.js';
import { validateIdea } from '../src/idea/ideaSchema.js';

function makeCandidate(id = 'idea-1') {
  return {
    id,
    title: '계면 안정성 연구',
    problem: '장기 안정성 근거가 부족하다.',
    research_question: '처리 조건이 계면 안정성을 높이는가?',
    hypothesis_direction: '처리 강도가 증가하면 안정성이 높아진다.',
    profile_fit: ['표면 분석 경험', '통계 모델링 역량'],
    novelty_hypothesis: '처리 이력과 계면 변화를 함께 설명한다.',
    novelty_status: 'unverified',
    feasibility: { score: 7, rationale: '보유 장비로 측정 가능' },
    resources: ['현미경'],
    risks: ['시료 편차'],
    evidence_gaps: ['선행연구 재확인'],
  };
}

test('CLI 후보 전부를 웹앱 아이디어로 정규화하고 실행가능성 범위를 보정한다', () => {
  const result = fromRunIdea({ candidates: [makeCandidate('idea-1'), makeCandidate('idea-2')] });

  assert.equal(result.ideas.length, 2);
  assert.deepEqual(result.ideas[0], {
    title: '계면 안정성 연구',
    researchQuestion: '처리 조건이 계면 안정성을 높이는가?',
    significance: '장기 안정성 근거가 부족하다.',
    feasibility: 5,
    profileFit: '표면 분석 경험\n통계 모델링 역량',
    novelty: '처리 이력과 계면 변화를 함께 설명한다. (신규성 확인: unverified)',
    _meta: {
      id: 'idea-1',
      hypothesisDirection: '처리 강도가 증가하면 안정성이 높아진다.',
      feasibilityRationale: '보유 장비로 측정 가능',
      resources: ['현미경'],
      risks: ['시료 편차'],
      evidenceGaps: ['선행연구 재확인'],
    },
  });
  assert.equal(result.selectedId, '');
});

test('selected 산출물 하나만 있으면 한 후보로 변환하고 선택 id를 반환한다', () => {
  const result = fromRunIdea({ selected: makeCandidate('selected-2') });

  assert.equal(result.ideas.length, 1);
  assert.equal(result.ideas[0]._meta.id, 'selected-2');
  assert.equal(result.selectedId, 'selected-2');
});

test('후보와 selected가 함께 있으면 후보 목록을 유지하고 selected id만 읽는다', () => {
  const result = fromRunIdea({
    candidates: [makeCandidate('idea-1'), makeCandidate('idea-2')],
    selected: makeCandidate('idea-2'),
  });

  assert.equal(result.ideas.length, 2);
  assert.equal(result.selectedId, 'idea-2');
});

test('정규화된 모든 아이디어가 웹앱 계약을 통과한다', () => {
  const { ideas } = fromRunIdea({ candidates: [makeCandidate()] });

  for (const idea of ideas) {
    assert.deepEqual(validateIdea(idea), { valid: true, errors: [] });
  }
});

test('어떤 일반 입력에도 예외 없이 빈 결과 또는 정규화된 결과를 반환한다', () => {
  for (const raw of [null, undefined, [], '아이디어', {}, { candidates: '잘못됨' }, { selected: [] }]) {
    assert.doesNotThrow(() => fromRunIdea(raw));
    assert.deepEqual(fromRunIdea(raw), { ideas: [], selectedId: '' });
  }
});

test('변환 과정에서 CLI 아이디어 입력을 변경하지 않는다', () => {
  const raw = { candidates: [makeCandidate()] };
  const before = JSON.stringify(raw);

  fromRunIdea(raw);

  assert.equal(JSON.stringify(raw), before);
});
