import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyPlan, normalizePlan, validatePlan, PLAN_SECTION_KEYS } from '../src/m7/planSchema.js';

test('emptyPlan: 6문항 섹션, 빈 body', () => {
  const p = emptyPlan();
  assert.equal(PLAN_SECTION_KEYS.length, 6);
  for (const k of PLAN_SECTION_KEYS) {
    assert.ok(p.sections[k], `섹션 ${k}`);
    assert.equal(p.sections[k].body, '');
    assert.equal(typeof p.sections[k].heading, 'string');
  }
});

test('normalizePlan: 누락 섹션 채움 + body trim + heading 강제', () => {
  const p = normalizePlan({ sections: { necessity: { body: '  필요성이다.  ' } } });
  assert.equal(p.sections.necessity.body, '필요성이다.');
  assert.equal(p.sections.impact.body, '');
  assert.equal(p.sections.necessity.heading, '연구과제의 필요성');
});

test('normalizePlan: 비객체 입력은 emptyPlan', () => {
  assert.deepEqual(normalizePlan(null), emptyPlan());
});

test('validatePlan: 정상/비정상', () => {
  assert.equal(validatePlan(emptyPlan()).valid, true);
  assert.equal(validatePlan(null).valid, false);
  assert.equal(validatePlan({ sections: {} }).valid, false);
});
