import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEquipmentResponse } from '../src/equipment/parseEquipmentResponse.js';

test('장비 세트를 파싱·정규화한다', () => {
  const r = parseEquipmentResponse('{"researchType":"experimental","equipment":[{"name":"TEM","category":"analysis","purpose":"관찰","step":"분석"}]}');
  assert.equal(r.ok, true);
  assert.equal(r.set.equipment.length, 1);
  assert.equal(r.set.equipment[0].name, 'TEM');
});

test('```json 코드펜스를 벗겨 파싱', () => {
  const r = parseEquipmentResponse('```json\n{"researchType":"experimental","equipment":[{"name":"SEM"}]}\n```');
  assert.equal(r.ok, true);
  assert.equal(r.set.equipment[0].name, 'SEM');
  assert.equal(r.set.equipment[0].category, 'other'); // 누락 정규화
});

test('equipment가 비면 ok=false', () => {
  const r = parseEquipmentResponse('{"researchType":"experimental","equipment":[]}');
  assert.equal(r.ok, false);
});

test('빈/깨진 응답은 ok=false', () => {
  assert.equal(parseEquipmentResponse('깨짐').ok, false);
  assert.equal(parseEquipmentResponse('').ok, false);
});
