import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickBestVersion } from '../src/m7/pickBestVersion.js';

const v = (total, reviewIndex) => ({ total, reviewIndex, plan: { tag: `v${reviewIndex}` } });

test('pickBestVersion: 점수가 떨어지면 첫 판본을 고른다(실측 57→42→45)', () => {
  const best = pickBestVersion([v(57, 0), v(42, 1), v(45, 2)]);
  assert.equal(best.total, 57);
  assert.equal(best.reviewIndex, 0);
  assert.equal(best.plan.tag, 'v0');
});

test('pickBestVersion: 점수가 오르면 마지막 판본을 고른다', () => {
  const best = pickBestVersion([v(62, 0), v(76, 1), v(85, 2)]);
  assert.equal(best.total, 85);
  assert.equal(best.reviewIndex, 2);
});

test('pickBestVersion: 동점이면 더 이른 판본을 고른다', () => {
  const best = pickBestVersion([v(70, 0), v(70, 1), v(70, 2)]);
  assert.equal(best.reviewIndex, 0);
});

test('pickBestVersion: 중간이 최고점이면 그것을 고른다', () => {
  const best = pickBestVersion([v(50, 0), v(80, 1), v(60, 2)]);
  assert.equal(best.reviewIndex, 1);
});

test('pickBestVersion: 빈 입력·잘못된 입력은 null', () => {
  for (const bad of [[], null, undefined, 'x', 42, {}]) {
    assert.equal(pickBestVersion(bad), null, `입력=${JSON.stringify(bad)}`);
  }
});

test('pickBestVersion: 점수가 숫자가 아닌 원소는 최고점이 되지 않는다', () => {
  const best = pickBestVersion([v(30, 0), { total: undefined, reviewIndex: 1, plan: {} }, v(40, 2)]);
  assert.equal(best.reviewIndex, 2);
});

test('pickBestVersion: null·문자열 점수는 후보에서 제외한다', () => {
  const best = pickBestVersion([
    { total: null, reviewIndex: 0, plan: { tag: 'null' } },
    { total: '40', reviewIndex: 1, plan: { tag: 'string' } },
    v(0, 2),
  ]);
  assert.equal(best.reviewIndex, 2);
});

test('pickBestVersion: 유효한 숫자 점수가 하나도 없으면 null', () => {
  assert.equal(pickBestVersion([
    { total: null, reviewIndex: 0, plan: {} },
    { total: '40', reviewIndex: 1, plan: {} },
    { total: NaN, reviewIndex: 2, plan: {} },
  ]), null);
});
