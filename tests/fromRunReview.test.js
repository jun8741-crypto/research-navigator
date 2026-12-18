import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunReview } from '../src/adapters/fromRunReview.js';
import { validateReview } from '../src/m7/reviewSchema.js';

function makeIteration(iteration = 1) {
  return {
    iteration,
    rubric: { name: 'NRF' },
    total: 74,
    max_score: 100,
    criteria: {
      '표현이 바뀐 창의성': { score: 36, max_score: 50, assessment: '도전적임' },
      '표현이 바뀐 목표': { score: 15, max_score: 20, assessment: '명확함' },
      '표현이 바뀐 방법': { score: 11, max_score: 15, assessment: '보완 필요' },
      '표현이 바뀐 기반': { score: 8, max_score: 10, assessment: '충분함' },
      '표현이 바뀐 효과': { score: 4, max_score: 5, assessment: '타당함' },
    },
    strengths: ['통합성'],
    weaknesses: ['정량 근거 부족'],
    blocking_issues: ['공고 확인'],
    revisions: ['목표 수치화'],
    stop_reason: '목표 점수 미달',
  };
}

test('한글 criteria 이름이 달라도 max_score로 웹앱 rubric 항목에 매핑한다', () => {
  const [result] = fromRunReview([makeIteration()]);

  assert.deepEqual(result.criteria.map(({ key, score, maxScore, comment }) => ({ key, score, maxScore, comment })), [
    { key: 'creativity', score: 36, maxScore: 50, comment: '도전적임' },
    { key: 'objectives', score: 15, maxScore: 20, comment: '명확함' },
    { key: 'method', score: 11, maxScore: 15, comment: '보완 필요' },
    { key: 'capability', score: 8, maxScore: 10, comment: '충분함' },
    { key: 'impact', score: 4, maxScore: 5, comment: '타당함' },
  ]);
  assert.equal(result.total, 74);
  assert.equal(result.maxTotal, 100);
});

test('max_score를 알 수 없으면 CLI criteria 등장 순서로 폴백한다', () => {
  const [result] = fromRunReview([{
    iteration: 1,
    criteria: {
      첫째: { score: 7, max_score: 999, assessment: '첫 평가' },
      둘째: { score: 6, assessment: '둘 평가' },
    },
  }]);

  assert.equal(result.criteria[0].score, 7);
  assert.equal(result.criteria[0].comment, '첫 평가');
  assert.equal(result.criteria[1].score, 6);
  assert.equal(result.criteria[1].comment, '둘 평가');
});

test('배점 매핑과 순서 폴백이 같은 key를 가리키면 남은 rubric 항목에 보존한다', () => {
  const [result] = fromRunReview([{
    iteration: 1,
    criteria: {
      배점누락: { score: 9, assessment: '폴백 평가' },
      뒤늦은창의성: { score: 41, max_score: 50, assessment: '배점 평가' },
    },
  }]);

  assert.equal(result.criteria.find(({ key }) => key === 'creativity').score, 41);
  assert.equal(result.criteria.find(({ key }) => key === 'objectives').score, 9);
});

test('정규화 뒤 반복 회차의 CLI 전용 정보를 메타데이터에 보존한다', () => {
  const raw = makeIteration(2);
  const [result] = fromRunReview([raw]);

  assert.deepEqual(result._meta, {
    iteration: 2,
    reviewedAt: null,
    source: 'run',
    strengths: raw.strengths,
    weaknesses: raw.weaknesses,
    blockingIssues: raw.blocking_issues,
    revisions: raw.revisions,
    stopReason: raw.stop_reason,
    rubric: raw.rubric,
  });
});

test('모든 회차를 유효한 웹앱 심사 배열로 변환한다', () => {
  const result = fromRunReview([makeIteration(1), makeIteration(2)]);

  assert.equal(result.length, 2);
  for (const review of result) {
    assert.deepEqual(validateReview(review), { valid: true, errors: [] });
  }
});

test('배열이 아니거나 빈 배열이면 예외 없이 빈 배열을 반환한다', () => {
  for (const raw of [null, undefined, {}, '심사', []]) {
    assert.doesNotThrow(() => fromRunReview(raw));
    assert.deepEqual(fromRunReview(raw), []);
  }
});

test('변환 과정에서 CLI 심사 이력을 변경하지 않는다', () => {
  const raw = [makeIteration()];
  const before = JSON.stringify(raw);

  fromRunReview(raw);

  assert.equal(JSON.stringify(raw), before);
});

test('fromRunReview: evidence_gaps를 camelCase로 읽는다', () => {
  const [review] = fromRunReview([{
    iteration: 1, total: 70, max_score: 100, criteria: {},
    evidence_gaps: [{ text: '예비 결과 없음', section_key: 'capability', criterion_key: 'capability', action: '파일럿', source: '도메인 심사' }],
  }]);
  assert.equal(review.evidenceGaps.length, 1);
  assert.equal(review.evidenceGaps[0].sectionKey, 'capability');
  assert.equal(review.evidenceGaps[0].source, '도메인 심사');
});

test('fromRunReview: evidence_gaps가 없는 옛 파일은 빈 배열', () => {
  const [review] = fromRunReview([{ iteration: 1, total: 74, max_score: 100, criteria: {}, strengths: ['통합성'] }]);
  assert.deepEqual(review.evidenceGaps, []);
  assert.deepEqual(review._meta.strengths, ['통합성'], '기존 왕복이 깨지면 안 된다');
});
