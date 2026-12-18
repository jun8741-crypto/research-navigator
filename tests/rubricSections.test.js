import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criteriaKeysForSection, REVISION_LIMITS, RUBRIC } from '../src/m7/rubric.js';

test('criteriaKeysForSection: strategy는 method 하나만 담당한다', () => {
  assert.deepEqual(criteriaKeysForSection('strategy'), ['method']);
});

test('criteriaKeysForSection: necessity는 creativity와 objectives 둘을 받는다', () => {
  assert.deepEqual(criteriaKeysForSection('necessity'), ['creativity', 'objectives']);
});

test('criteriaKeysForSection: capability·impact·etc 매핑', () => {
  assert.deepEqual(criteriaKeysForSection('capability'), ['capability']);
  assert.deepEqual(criteriaKeysForSection('impact'), ['impact']);
  assert.deepEqual(criteriaKeysForSection('etc'), ['impact']);
});

test('criteriaKeysForSection: 모르는 키·빈 값은 빈 배열', () => {
  assert.deepEqual(criteriaKeysForSection('없는섹션'), []);
  assert.deepEqual(criteriaKeysForSection(''), []);
  assert.deepEqual(criteriaKeysForSection(undefined), []);
  assert.deepEqual(criteriaKeysForSection(null), []);
});

test('평가지표의 모든 섹션이 최소 한 항목에 매핑된다', () => {
  const covered = new Set(RUBRIC.criteria.flatMap(c => c.sections));
  for (const key of covered) {
    assert.ok(criteriaKeysForSection(key).length > 0, `${key}가 비었다`);
  }
  // 하나라도 빠지면 해당 섹션은 약점을 전달받지 못한다.
  assert.equal(covered.size, 6);
});

test('REVISION_LIMITS: 권고선이 거부선보다 낮다', () => {
  assert.equal(REVISION_LIMITS.softRatio, 1.5);
  assert.equal(REVISION_LIMITS.hardRatio, 2.0);
  assert.ok(REVISION_LIMITS.softRatio < REVISION_LIMITS.hardRatio);
});
