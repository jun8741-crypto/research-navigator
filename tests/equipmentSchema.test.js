import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyEquipment, emptyEquipmentSet, normalizeEquipmentItem, normalizeEquipmentSet, validateEquipmentSet, EQUIPMENT_CATEGORIES } from '../src/equipment/equipmentSchema.js';

test('EQUIPMENT_CATEGORIES: 5종', () => {
  assert.deepEqual(EQUIPMENT_CATEGORIES, ['synthesis', 'analysis', 'software', 'compute', 'other']);
});

test('emptyEquipment: name·category·purpose·step·spec·alternative·requiredBy·priority·zeusType', () => {
  assert.deepEqual(emptyEquipment(), { name: '', category: 'other', purpose: '', step: '', spec: '', alternative: '', requiredBy: '', priority: 'supporting', zeusType: '' });
});

test('emptyEquipmentSet: researchType·equipment·_meta', () => {
  const s = emptyEquipmentSet();
  assert.equal(s.researchType, '');
  assert.deepEqual(s.equipment, []);
  assert.deepEqual(s._meta, { profileId: '', ideaTitle: '' });
});

test('normalizeEquipmentItem: 잘못된 category는 other', () => {
  assert.equal(normalizeEquipmentItem({ name: 'TEM', category: 'xxx' }).category, 'other');
  assert.equal(normalizeEquipmentItem({ name: 'TEM', category: 'analysis' }).category, 'analysis');
});

test('normalizeEquipmentItem: 누락 필드 채움', () => {
  const e = normalizeEquipmentItem({ name: 'XRD' });
  assert.equal(e.name, 'XRD');
  assert.equal(e.purpose, '');
});

test('normalizeEquipmentSet: 잘못된 researchType은 빈 문자열, equipment 정규화', () => {
  const s = normalizeEquipmentSet({ researchType: 'zzz', equipment: [{ name: 'SEM', category: 'analysis' }] });
  assert.equal(s.researchType, '');
  assert.equal(s.equipment[0].name, 'SEM');
});

test('normalizeEquipmentSet: equipment가 배열 아니면 빈 배열', () => {
  assert.deepEqual(normalizeEquipmentSet({ equipment: 'x' }).equipment, []);
});

test('validateEquipmentSet: 유효 researchType이면 valid', () => {
  const s = emptyEquipmentSet();
  s.researchType = 'experimental';
  assert.equal(validateEquipmentSet(s).valid, true);
});

test('validateEquipmentSet: 잘못된 researchType 감지', () => {
  const s = emptyEquipmentSet();
  s.researchType = 'nope';
  assert.equal(validateEquipmentSet(s).valid, false);
});

test('equipmentSchema: requiredBy·priority 필드 — 기본값과 보정', () => {
  const e = emptyEquipment();
  assert.equal(e.requiredBy, '');
  assert.equal(e.priority, 'supporting');
  const n = normalizeEquipmentItem({ name: 'TEM', requiredBy: '3단계 미세구조 분석', priority: 'essential' });
  assert.equal(n.requiredBy, '3단계 미세구조 분석');
  assert.equal(n.priority, 'essential');
  const bad = normalizeEquipmentItem({ name: 'X', priority: 'critical' });
  assert.equal(bad.priority, 'supporting');
});

test('equipmentSchema: zeusType이 없으면 빈 문자열로 채운다', () => {
  const item = normalizeEquipmentItem({ name: 'TEM' });
  assert.equal(item.zeusType, '');
});

test('equipmentSchema: zeusType 문자열을 보존한다', () => {
  const item = normalizeEquipmentItem({ name: 'TEM', zeusType: '투과전자현미경' });
  assert.equal(item.zeusType, '투과전자현미경');
});

test('equipmentSchema: 비문자열 zeusType은 문자열로 강제한다', () => {
  assert.equal(normalizeEquipmentItem({ name: 'X', zeusType: 123 }).zeusType, '123');
  assert.equal(normalizeEquipmentItem({ name: 'X', zeusType: null }).zeusType, '');
});

test('equipmentSchema: emptyEquipment에도 zeusType이 있다', () => {
  assert.equal(emptyEquipment().zeusType, '');
});
