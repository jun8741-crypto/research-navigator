import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapEquipNameToKorean } from '../src/zeus/equipmentNameMap.js';

test('영어 약어를 한글 정식 장비명으로 매핑', () => {
  assert.equal(mapEquipNameToKorean('TEM'), '투과전자현미경');
  assert.equal(mapEquipNameToKorean('XRD'), 'X선 회절분석기');
  assert.equal(mapEquipNameToKorean('SEM'), '주사전자현미경');
});

test('대소문자를 구분하지 않음', () => {
  assert.equal(mapEquipNameToKorean('tem'), '투과전자현미경');
  assert.equal(mapEquipNameToKorean('Xrd'), 'X선 회절분석기');
});

test('하이픈·공백·점을 무시하고 정규화 매핑', () => {
  assert.equal(mapEquipNameToKorean('FE-SEM'), '전계방출 주사전자현미경');
  assert.equal(mapEquipNameToKorean('fe sem'), '전계방출 주사전자현미경');
  assert.equal(mapEquipNameToKorean('ICP-MS'), '유도결합플라즈마 질량분석기');
});

test('전자현미경·전기방사 장비 매핑', () => {
  assert.equal(mapEquipNameToKorean('Cryo-TEM'), '극저온 투과전자현미경');
  assert.equal(mapEquipNameToKorean('HR-TEM'), '고분해능 투과전자현미경');
  assert.equal(mapEquipNameToKorean('electrospinning'), '전기방사');
});

test('매핑에 없는 입력은 null', () => {
  assert.equal(mapEquipNameToKorean('SomeUnknownTool'), null);
  assert.equal(mapEquipNameToKorean(''), null);
  assert.equal(mapEquipNameToKorean(null), null);
});

test('이미 한글인 장비명은 매핑 대상 아님(null)', () => {
  assert.equal(mapEquipNameToKorean('투과전자현미경'), null);
});
