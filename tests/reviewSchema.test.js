import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyReview, normalizeReview, validateReview } from '../src/m7/reviewSchema.js';
import { RUBRIC, maxTotal } from '../src/m7/rubric.js';

test('emptyReview: rubric 기준 criteria + 섹션 플래그 + maxTotal', () => {
  const r = emptyReview();
  assert.equal(r.criteria.length, RUBRIC.criteria.length);
  assert.equal(r.total, 0);
  assert.equal(r.maxTotal, maxTotal());
  for (const k of ['necessity', 'objectives', 'strategy', 'capability', 'impact', 'etc']) {
    assert.equal(r.sectionFlags[k].needsRevision, false);
  }
});

test('normalizeReview: 점수 합산 + maxScore 클램프 + total 계산', () => {
  // 클램프 기대값은 RUBRIC에서 파생 — 배점 변경에 견고하게.
  const objMax = RUBRIC.criteria.find(c => c.key === 'objectives').maxScore;
  const raw = {
    criteria: [
      { key: 'creativity', score: 20 },
      { key: 'objectives', score: 999 }, // maxScore 초과 → 클램프
    ],
    sectionFlags: { necessity: { needsRevision: true, reason: '근거 부족' } },
  };
  const r = normalizeReview(raw);
  const creativity = r.criteria.find(c => c.key === 'creativity');
  const objectives = r.criteria.find(c => c.key === 'objectives');
  assert.equal(creativity.score, 20);
  assert.equal(objectives.score, objMax); // maxScore로 클램프
  assert.equal(r.total, r.criteria.reduce((s, c) => s + c.score, 0));
  assert.equal(r.sectionFlags.necessity.needsRevision, true);
  assert.equal(r.sectionFlags.necessity.reason, '근거 부족');
});

test('normalizeReview: 비객체 입력은 emptyReview', () => {
  assert.deepEqual(normalizeReview(null), emptyReview());
});

test('validateReview: 정상/비정상', () => {
  assert.equal(validateReview(emptyReview()).valid, true);
  assert.equal(validateReview(null).valid, false);
});
