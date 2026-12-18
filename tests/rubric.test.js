import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RUBRIC, LOOP_CONFIG, maxTotal } from '../src/m7/rubric.js';

test('RUBRIC: 5개 평가 영역, 각 필수 필드', () => {
  assert.equal(RUBRIC.criteria.length, 5);
  for (const c of RUBRIC.criteria) {
    assert.equal(typeof c.key, 'string');
    assert.equal(typeof c.label, 'string');
    assert.ok(c.maxScore > 0, `${c.key}.maxScore > 0`);
    assert.ok(Array.isArray(c.sections) && c.sections.length > 0, `${c.key}.sections`);
    assert.equal(typeof c.description, 'string');
  }
});

test('maxTotal: 가중치 합과 일치', () => {
  const sum = RUBRIC.criteria.reduce((s, c) => s + c.maxScore, 0);
  assert.equal(maxTotal(), sum);
});

test('LOOP_CONFIG: targetRatio(0~1) + maxIter(정수>0)', () => {
  assert.ok(LOOP_CONFIG.targetRatio > 0 && LOOP_CONFIG.targetRatio <= 1);
  assert.ok(Number.isInteger(LOOP_CONFIG.maxIter) && LOOP_CONFIG.maxIter > 0);
});
