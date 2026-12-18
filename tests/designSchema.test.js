import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDesign, validateDesign, normalizeDesign, RESEARCH_TYPES } from '../src/design/designSchema.js';

test('RESEARCH_TYPES: 4종', () => {
  assert.deepEqual(RESEARCH_TYPES, ['experimental', 'theoretical', 'computational', 'review']);
});

test('emptyDesign: 중첩 구조(method·protocol·_meta)를 가짐', () => {
  const d = emptyDesign();
  assert.deepEqual(d.hypotheses, []);
  assert.deepEqual(d.method, { design: '', sample: '', dataCollection: '', analysis: '', ethics: '' });
  assert.deepEqual(d.protocol, { steps: [], controls: '', metrics: '', validationAnchor: '' });
  assert.deepEqual(d._meta, { profileId: '', ideaTitle: '' });
});

test('validateDesign: 유효 researchType + 구조면 valid', () => {
  const d = emptyDesign();
  d.researchType = 'experimental';
  assert.equal(validateDesign(d).valid, true);
});

test('validateDesign: 잘못된 researchType 감지', () => {
  const d = emptyDesign();
  d.researchType = 'guess';
  const r = validateDesign(d);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(e => e.includes('researchType')));
});

test('normalizeDesign: 잘못된 researchType은 빈 문자열로', () => {
  assert.equal(normalizeDesign({ researchType: 'xyz' }).researchType, '');
  assert.equal(normalizeDesign({ researchType: 'computational' }).researchType, 'computational');
});

test('normalizeDesign: 중첩 method·protocol 누락 채움', () => {
  const d = normalizeDesign({ method: { design: 'D' }, protocol: { steps: ['s1'] } });
  assert.equal(d.method.design, 'D');
  assert.equal(d.method.analysis, '');
  assert.deepEqual(d.protocol.steps, ['s1']);
  assert.equal(d.protocol.controls, '');
});

test('normalizeDesign: hypotheses가 배열 아니면 빈 배열', () => {
  assert.deepEqual(normalizeDesign({ hypotheses: 'x' }).hypotheses, []);
});

test('normalizeDesign: 객체 아니면 빈 설계', () => {
  assert.deepEqual(normalizeDesign(null).method, emptyDesign().method);
});
