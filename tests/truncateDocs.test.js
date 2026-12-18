import { test } from 'node:test';
import assert from 'node:assert/strict';
import { truncateDocs } from '../src/docs/truncateDocs.js';

const len = (docs) => docs.reduce((s, d) => s + d.text.length, 0);

test('상한 이하면 원문 그대로, truncated=false', () => {
  const docs = [{ name: 'a', text: 'abc' }, { name: 'b', text: 'de' }];
  const r = truncateDocs(docs, 100);
  assert.equal(r.truncated, false);
  assert.deepEqual(r.docs, docs);
});

test('상한 초과면 비례 축소, truncated=true, 총길이 <= 상한', () => {
  const docs = [{ name: 'a', text: 'x'.repeat(60) }, { name: 'b', text: 'y'.repeat(40) }];
  const r = truncateDocs(docs, 50);
  assert.equal(r.truncated, true);
  assert.ok(len(r.docs) <= 50, `총길이 ${len(r.docs)} <= 50`);
  // 비례 축소: a는 b의 1.5배 길이를 유지
  assert.ok(r.docs[0].text.length > r.docs[1].text.length);
});

test('원본 배열·객체를 변형하지 않음(불변)', () => {
  const docs = [{ name: 'a', text: 'z'.repeat(100) }];
  truncateDocs(docs, 10);
  assert.equal(docs[0].text.length, 100, '원본 유지');
});

test('빈 배열은 그대로, truncated=false', () => {
  const r = truncateDocs([], 50);
  assert.equal(r.truncated, false);
  assert.deepEqual(r.docs, []);
});

test('name 등 다른 필드는 보존', () => {
  const docs = [{ name: 'cv.pdf', text: 'q'.repeat(80) }];
  const r = truncateDocs(docs, 40);
  assert.equal(r.docs[0].name, 'cv.pdf');
});
