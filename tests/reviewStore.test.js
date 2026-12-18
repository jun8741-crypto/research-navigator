import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// localStorage 폴리필(node 환경) — 기존 store 테스트와 동일 방식
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
};

const { saveReviewHistory, getReviewHistory, reviewFromHistoryRecord } = await import('../src/store/reviewStore.js');

beforeEach(() => mem.clear());

test('saveReviewHistory/getReviewHistory: 프로필별 심사 이력 저장·조회', () => {
  saveReviewHistory('p1', [{ total: 62 }, { total: 76 }], 1000);
  const rec = getReviewHistory('p1');
  assert.equal(rec.history.length, 2);
  assert.equal(rec.history[1].total, 76);
  assert.equal(rec.updatedAt, 1000);
});

test('getReviewHistory: 없으면 null', () => {
  assert.equal(getReviewHistory('none'), null);
});

test('saveReviewHistory: 채택 회차를 선택적으로 함께 저장한다', () => {
  saveReviewHistory('p1', [{ total: 57 }, { total: 42 }, { total: 45 }], 1000, {
    reviewIndex: 0,
    total: 57,
  });
  const rec = getReviewHistory('p1');
  assert.deepEqual(rec.adopted, { reviewIndex: 0, total: 57 });
  assert.equal(rec.history[rec.adopted.reviewIndex].total, 57);
});

test('saveReviewHistory: 채택 정보가 없으면 기존 저장 형태를 유지한다', () => {
  saveReviewHistory('p1', [{ total: 62 }], 1000);
  const rec = getReviewHistory('p1');
  assert.equal('adopted' in rec, false);
});

test('reviewFromHistoryRecord: 채택 회차가 있으면 마지막 회차보다 우선한다', () => {
  const history = [{ total: 57 }, { total: 42 }, { total: 45 }];
  assert.equal(reviewFromHistoryRecord({ history, adopted: { reviewIndex: 0 } }), history[0]);
});

test('reviewFromHistoryRecord: 채택 회차가 없거나 잘못되면 마지막 심사로 폴백한다', () => {
  const history = [{ total: 57 }, { total: 45 }];
  for (const adopted of [undefined, null, {}, { reviewIndex: '0' }, { reviewIndex: 99 }]) {
    assert.equal(reviewFromHistoryRecord({ history, adopted }), history[1]);
  }
  assert.equal(reviewFromHistoryRecord(null), null);
});
