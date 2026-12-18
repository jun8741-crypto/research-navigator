import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewPrompt } from '../src/ai/buildReviewPrompt.js';
import { fromRunReview } from '../src/adapters/fromRunReview.js';
import { emptyPlan } from '../src/m7/planSchema.js';
import { mergeReviews } from '../src/m7/mergeReviews.js';
import { parseReviewResponse } from '../src/m7/parseReviewResponse.js';
import { normalizeReview } from '../src/m7/reviewSchema.js';
import { toRunReviewEntry } from '../src/m7/toRunReviewEntry.js';

const domainResult = {
  sectionFlags: {},
  weaknesses: [],
  blocking: false,
  comment: '',
};

function runGeneratedReview(raw) {
  const { review, ok } = parseReviewResponse(JSON.stringify(raw));
  assert.equal(ok, true);
  return toRunReviewEntry(mergeReviews(review, domainResult), 1, {
    stopReason: '',
    revisions: [],
  });
}

test('모델이 생성한 강점이 심사 생성 파이프라인 끝까지 보존된다', () => {
  const entry = runGeneratedReview({ strengths: ['A', 'B'] });

  assert.deepEqual(entry.strengths, ['A', 'B']);
});

test('모델이 강점을 생략하거나 빈 배열로 보내면 빈 배열을 출력한다', () => {
  assert.deepEqual(runGeneratedReview({}).strengths, []);
  assert.deepEqual(runGeneratedReview({ strengths: [] }).strengths, []);
});

test('모델이 강점에 배열이 아닌 잡값을 보내면 빈 배열로 정규화한다', () => {
  for (const strengths of ['강점', 1, null, { text: '강점' }]) {
    assert.deepEqual(runGeneratedReview({ strengths }).strengths, []);
  }
});

test('모델이 보낸 강점 배열에서 문자열을 정제하고 빈 원소를 제거한다', () => {
  const entry = runGeneratedReview({ strengths: ['  구체적 강점  ', '', '   ', 42] });

  assert.deepEqual(entry.strengths, ['구체적 강점', '42']);
});

test('심사 프롬프트가 계획서 전체 강점을 최상위 JSON 배열로 요구한다', () => {
  const prompt = buildReviewPrompt(emptyPlan());
  const templateStart = prompt.lastIndexOf('\n{');
  const template = JSON.parse(prompt.slice(templateStart + 1));

  assert.ok(prompt.includes('강점'));
  assert.deepEqual(template.strengths, []);
  assert.equal(Object.hasOwn(template.criteria[0], 'strengths'), false);
  assert.equal(Object.hasOwn(template.sectionFlags, 'strengths'), false);
});

test('이미 정규화된 리뷰의 메타 강점은 재정규화해도 보존된다', () => {
  const review = normalizeReview({ _meta: { strengths: ['  재정규화 강점  ', ' '] } });

  assert.deepEqual(review._meta.strengths, ['재정규화 강점']);
});

test('최상위 모델 강점이 기존 메타 강점보다 우선한다', () => {
  const review = normalizeReview({
    strengths: ['모델 강점'],
    _meta: { strengths: ['이전 강점'] },
  });

  assert.deepEqual(review._meta.strengths, ['모델 강점']);
  assert.equal(Object.hasOwn(review, 'strengths'), false);
});

test('CLI 심사 강점은 임포트 후 다시 내보내도 그대로 보존된다', () => {
  const original = {
    iteration: 1,
    total: 74,
    max_score: 100,
    criteria: {},
    strengths: ['통합성', '실현 가능성', '파급력', '연구진 역량'],
  };
  const [review] = fromRunReview([original]);
  const roundTrip = toRunReviewEntry(review, 1, { stopReason: '', revisions: [] });

  assert.deepEqual(roundTrip.strengths, original.strengths);
});
