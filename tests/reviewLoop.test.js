import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideRevision, scoreTrend } from '../src/m7/reviewLoop.js';
import { emptyReview } from '../src/m7/reviewSchema.js';
import { mergeReviews } from '../src/m7/mergeReviews.js';

const cfg = { targetRatio: 0.8, maxIter: 3 };

function review(total, maxTotal, flags = {}) {
  return { total, maxTotal, sectionFlags: flags };
}

test('decideRevision: 목표 총점 도달 → done, 재생성 없음', () => {
  const d = decideRevision(review(85, 100, { necessity: { needsRevision: true } }), 1, cfg);
  assert.equal(d.done, true);
  assert.deepEqual(d.sectionsToRevise, []);
});

test('decideRevision: 목표 미달 + 약점 있음 → 약점 섹션 반환', () => {
  const d = decideRevision(review(60, 100, {
    necessity: { needsRevision: true }, strategy: { needsRevision: true }, impact: { needsRevision: false },
  }), 1, cfg);
  assert.equal(d.done, false);
  assert.deepEqual(d.sectionsToRevise.sort(), ['necessity', 'strategy']);
});

test('decideRevision: maxIter 도달 → done(미달이어도)', () => {
  const d = decideRevision(review(60, 100, { necessity: { needsRevision: true } }), 3, cfg);
  assert.equal(d.done, true);
  assert.deepEqual(d.sectionsToRevise, []);
  assert.match(d.reason, /최대 반복/);
});

test('decideRevision: 미달이지만 약점 섹션 0 → done', () => {
  const d = decideRevision(review(60, 100, { necessity: { needsRevision: false } }), 1, cfg);
  assert.equal(d.done, true);
  assert.deepEqual(d.sectionsToRevise, []);
});

test('decideRevision: maxTotal 0 → ratio 0(0으로 나눔 방지)', () => {
  const d = decideRevision(review(0, 0, { necessity: { needsRevision: true } }), 1, cfg);
  assert.equal(d.done, false);
  assert.deepEqual(d.sectionsToRevise, ['necessity']);
});

test('scoreTrend: 이력에서 total 배열 추출', () => {
  assert.deepEqual(scoreTrend([{ total: 62 }, { total: 76 }, { total: 85 }]), [62, 76, 85]);
  assert.deepEqual(scoreTrend([]), []);
});

test('decideRevision: blocking이면 targetRatio 도달이어도 미종료(maxIter 전)', () => {
  const review = {
    total: 90, maxTotal: 100, blocking: true,
    sectionFlags: { strategy: { needsRevision: true, reason: 'r' } },
  };
  const d = decideRevision(review, 1, { targetRatio: 0.8, maxIter: 3 });
  assert.equal(d.done, false);
  assert.deepEqual(d.sectionsToRevise, ['strategy']);
});

test('decideRevision: blocking이어도 maxIter 도달 시 정직 종료', () => {
  const review = { total: 90, maxTotal: 100, blocking: true, sectionFlags: {} };
  const d = decideRevision(review, 3, { targetRatio: 0.8, maxIter: 3 });
  assert.equal(d.done, true);
});

test('decideRevision: 근거 공백만 있는 섹션은 개선 대상에서 뺀다', () => {
  const nrf = emptyReview();
  nrf.criteria[2].weaknesses = ['방법 서술이 모호하다']; // → strategy
  nrf.sectionFlags.strategy = { needsRevision: true, reason: '' };
  nrf.sectionFlags.capability = { needsRevision: true, reason: '' };
  nrf.evidenceGaps = [{ text: '예비 결과 없음', sectionKey: 'capability', criterionKey: 'capability', action: '', source: '형식 심사' }];
  const merged = mergeReviews(nrf, null);
  const d = decideRevision(merged, 1);
  assert.deepEqual(d.sectionsToRevise, ['strategy']);
  assert.equal(d.done, false);
});

test('decideRevision: 남은 지적이 전부 근거 공백이면 종료하고 건수를 사유에 싣는다', () => {
  const nrf = emptyReview();
  nrf.sectionFlags.capability = { needsRevision: true, reason: '' };
  nrf.evidenceGaps = [
    { text: '예비 결과 없음', sectionKey: 'capability', criterionKey: 'capability', action: '', source: '형식 심사' },
    { text: '문헌 비교 없음', sectionKey: 'necessity', criterionKey: 'creativity', action: '', source: '형식 심사' },
  ];
  const d = decideRevision(mergeReviews(nrf, null), 1);
  assert.equal(d.done, true);
  assert.deepEqual(d.sectionsToRevise, []);
  assert.match(d.reason, /직접 채워야/);
  assert.match(d.reason, /2/);
});

test('decideRevision: 목표 도달·최대 반복 종료는 그대로다', () => {
  const nrf = emptyReview();
  nrf.criteria[0].score = 50; nrf.criteria[1].score = 20; nrf.criteria[2].score = 15;
  nrf.criteria[3].score = 10; nrf.criteria[4].score = 5;
  nrf.total = 100;
  const reached = decideRevision(mergeReviews(nrf, null), 1);
  assert.equal(reached.done, true);
  assert.match(reached.reason, /목표 총점 도달/);
});

test('decideRevision: 근거 공백 없이 섹션 플래그만 남으면 기존처럼 개선한다', () => {
  const nrf = emptyReview();
  nrf.sectionFlags.strategy = { needsRevision: true, reason: '논리 연결이 끊긴다' };
  const d = decideRevision(mergeReviews(nrf, null), 1);
  assert.equal(d.done, false);
  assert.deepEqual(d.sectionsToRevise, ['strategy']);
});
