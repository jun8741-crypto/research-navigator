import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toRunReviewEntry } from '../src/m7/toRunReviewEntry.js';
import { fromRunReview } from '../src/adapters/fromRunReview.js';
import { emptyReview } from '../src/m7/reviewSchema.js';

function makeReview() {
  const review = emptyReview();
  const scores = [41, 17, 12, 9, 4];
  review.criteria.forEach((criterion, index) => {
    criterion.score = scores[index];
    criterion.comment = `${criterion.label} 평가`;
    criterion.weaknesses = index < 2 ? [`약점 ${index + 1}`] : [];
  });
  review.total = scores.reduce((sum, score) => sum + score, 0);
  review.domainWeaknesses = ['도메인 결함'];
  review._meta.strengths = ['강점'];
  return review;
}

test('웹앱 심사를 CLI history 항목으로 변환한다', () => {
  const review = makeReview();
  const entry = toRunReviewEntry(review, 2, {
    stopReason: '목표 도달',
    revisions: ['필요성 개선'],
  });

  assert.equal(entry.iteration, 2);
  assert.equal(entry.total, 83);
  assert.equal(entry.max_score, 100);
  assert.deepEqual(entry.strengths, ['강점']);
  assert.deepEqual(entry.weaknesses, ['약점 1', '약점 2']);
  assert.deepEqual(entry.blocking_issues, ['도메인 결함']);
  assert.deepEqual(entry.revisions, ['필요성 개선']);
  assert.equal(entry.stop_reason, '목표 도달');

  for (const criterion of review.criteria) {
    assert.equal(entry.rubric[criterion.label], criterion.maxScore);
    assert.deepEqual(entry.criteria[criterion.label], {
      score: criterion.score,
      max_score: criterion.maxScore,
      assessment: criterion.comment,
    });
  }
});

test('CLI 변환 후 fromRunReview 왕복에서 항목별 점수와 총점을 보존한다', () => {
  const original = makeReview();
  const [roundTrip] = fromRunReview([toRunReviewEntry(original, 1)]);

  assert.equal(roundTrip.total, original.total);
  assert.equal(roundTrip.maxTotal, original.maxTotal);
  assert.deepEqual(
    roundTrip.criteria.map(({ key, score, maxScore }) => ({ key, score, maxScore })),
    original.criteria.map(({ key, score, maxScore }) => ({ key, score, maxScore })),
  );
});

test('잘못된 입력과 접근 중 예외를 내는 입력도 안전한 빈 항목으로 바꾼다', () => {
  const hostile = {};
  Object.defineProperty(hostile, 'criteria', { get() { throw new Error('접근 실패'); } });

  for (const value of [null, undefined, {}, '심사', hostile]) {
    assert.doesNotThrow(() => toRunReviewEntry(value, 1));
    const entry = toRunReviewEntry(value, 1);
    assert.equal(typeof entry, 'object');
    assert.deepEqual(entry.criteria, {});
    assert.deepEqual(entry.revisions, []);
  }
});

test('숫자로 바꿀 수 없는 회차 값도 예외 없이 기본 회차로 변환한다', () => {
  const hostileIteration = { valueOf() { throw new Error('변환 실패'); } };

  for (const iteration of [Symbol('회차'), hostileIteration]) {
    assert.doesNotThrow(() => toRunReviewEntry(makeReview(), iteration));
    assert.equal(toRunReviewEntry(makeReview(), iteration).iteration, 0);
  }
});

test('입력 심사와 extra 배열을 변경하지 않는다', () => {
  const review = makeReview();
  const extra = { stopReason: '종료', revisions: ['수정'] };
  const beforeReview = JSON.stringify(review);
  const beforeExtra = JSON.stringify(extra);

  const entry = toRunReviewEntry(review, 1, extra);
  entry.revisions.push('추가');
  entry.weaknesses.push('추가');

  assert.equal(JSON.stringify(review), beforeReview);
  assert.equal(JSON.stringify(extra), beforeExtra);
});

test('toRunReviewEntry: evidenceGaps를 snake_case로 내보낸다', () => {
  const review = emptyReview();
  review.evidenceGaps = [{ text: '문헌 비교 없음', sectionKey: 'necessity', criterionKey: 'creativity', action: '검색', source: '형식 심사' }];
  const entry = toRunReviewEntry(review, 1, { stopReason: '', revisions: [] });
  assert.deepEqual(entry.evidence_gaps, [
    { text: '문헌 비교 없음', section_key: 'necessity', criterion_key: 'creativity', action: '검색', source: '형식 심사' },
  ]);
});

test('toRunReviewEntry: evidenceGaps가 없으면 빈 배열', () => {
  const entry = toRunReviewEntry(emptyReview(), 1, {});
  assert.deepEqual(entry.evidence_gaps, []);
});
