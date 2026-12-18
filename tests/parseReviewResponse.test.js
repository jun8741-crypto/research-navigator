import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReviewResponse } from '../src/m7/parseReviewResponse.js';

test('parseReviewResponse: 정상 JSON → review + ok', () => {
  const json = JSON.stringify({
    criteria: [{ key: 'creativity', score: 20, comment: '독창적', weaknesses: ['차별성 약함'] }],
    sectionFlags: { necessity: { needsRevision: true, reason: '가설 근거 부족' } },
  });
  const { review, ok } = parseReviewResponse(json);
  assert.equal(ok, true);
  const creativity = review.criteria.find(c => c.key === 'creativity');
  assert.equal(creativity.score, 20);
  assert.equal(review.sectionFlags.necessity.needsRevision, true);
});

test('parseReviewResponse: 코드펜스 감싼 JSON 허용', () => {
  const fenced = '```json\n{"criteria":[{"key":"method","score":15}]}\n```';
  const { review, ok } = parseReviewResponse(fenced);
  assert.equal(ok, true);
  assert.equal(review.criteria.find(c => c.key === 'method').score, 15);
});

test('parseReviewResponse: 깨진 JSON → ok=false, emptyReview', () => {
  const { review, ok } = parseReviewResponse('{"criteria": [oops');
  assert.equal(ok, false);
  assert.equal(review.total, 0);
});
