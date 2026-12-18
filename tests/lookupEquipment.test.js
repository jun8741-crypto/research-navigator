import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookupEquipment } from '../src/zeusCatalog/lookupEquipment.js';

// 테스트 카탈로그 픽스처 — 기존 카탈로그와 동일 구조
const CAT = {
  byType: {
    '투과전자현미경': {
      count: 33,
      institutions: ['A', 'B'],
      priceMedian: 1000000,
      topModels: ['JEOL', 'FEI'],
    },
    '주사전자현미경': {
      count: 20,
      institutions: ['C'],
      priceMedian: 500000,
    },
    'X선 회절분석기': {
      count: 10,
      institutions: ['D'],
      priceMedian: 200000,
    },
    '세정장비': {
      count: 89,
      institutions: 52,
      priceMedian: 71390000,
    },
  },
};

test('lookupEquipment: 정확 매칭(TEM) — found=true, approximate 없음', () => {
  const r = lookupEquipment('TEM', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.ok(!r.approximate);
});

test('lookupEquipment: 세부 유형(Cryo-TEM)은 부모 유형(투과전자현미경)으로 폴백 + approximate 플래그', () => {
  const r = lookupEquipment('Cryo-TEM', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.approximate, true);
  assert.equal(r.count, 33);
});

test('lookupEquipment: 다른 세부 유형(HRTEM, 고분해능) 폴백', () => {
  const r = lookupEquipment('HRTEM', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.approximate, true);
});

test('lookupEquipment: 세부 유형(FE-SEM)은 부모 유형(주사전자현미경) 폴백', () => {
  const r = lookupEquipment('FE-SEM', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '주사전자현미경');
  assert.equal(r.approximate, true);
});

test('lookupEquipment: 괄호 병기 입력("XRD (X선 회절분석기)")도 매핑', () => {
  const r = lookupEquipment('XRD (X선 회절분석기)', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, 'X선 회절분석기');
});

test('lookupEquipment: 세부 유형(STEM, 주사투과전자현미경)은 부모 유형(투과전자현미경) 폴백', () => {
  const r = lookupEquipment('STEM', CAT);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.approximate, true);
});

test('lookupEquipment: 완전 미스면 found=false, approximate 없음', () => {
  const r = lookupEquipment('NonExistent', CAT);
  assert.equal(r.found, false);
  assert.ok(!r.approximate);
});

test('lookupEquipment: 카탈로그 null → found=false', () => {
  const r = lookupEquipment('TEM', null);
  assert.equal(r.found, false);
});

const CAT2 = { byType: {
  '투과전자현미경': { count: 341, institutions: 109, priceMedian: 820000000, topModels: [], byRegion: { '서울특별시': 62 }, regionUnknown: 2 },
  '주사전자현미경': { count: 1261, institutions: 400, priceMedian: 200000000, topModels: [], byRegion: {}, regionUnknown: 0 },
} };

test('lookupEquipment: zeusType이 카탈로그에 있으면 그대로 채택한다', () => {
  const r = lookupEquipment({ name: 'TEM', zeusType: '투과전자현미경' }, CAT2);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.count, 341);
  assert.equal(r.matchSource, 'ai');
});

test('lookupEquipment: hit이면 지역 분포를 함께 넘긴다', () => {
  const r = lookupEquipment({ name: 'TEM', zeusType: '투과전자현미경' }, CAT2);
  assert.deepEqual(r.byRegion, { '서울특별시': 62 });
  assert.equal(r.regionUnknown, 2);
});

test('lookupEquipment: zeusType이 빈 문자열이면 해당 없음이다', () => {
  const r = lookupEquipment({ name: 'PyTorch', zeusType: '' }, CAT2);
  assert.equal(r.found, false);
  assert.equal(r.notApplicable, true);
  assert.equal(r.matchSource, 'none');
});

test('lookupEquipment: 목록에 없는 zeusType은 환각이므로 이름 추측으로 폴백한다', () => {
  const r = lookupEquipment({ name: 'TEM (투과전자현미경)', zeusType: '없는유형명' }, CAT2);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.notEqual(r.matchSource, 'ai');
  assert.notEqual(r.notApplicable, true);
});

test('lookupEquipment: zeusType도 이름 추측도 실패하면 진짜 못 찾음이다', () => {
  const r = lookupEquipment({ name: '알수없는장비', zeusType: '없는유형명' }, CAT2);
  assert.equal(r.found, false);
  assert.equal(r.notApplicable, undefined);
  assert.equal(r.matchSource, 'none');
});

test('lookupEquipment: 문자열 인자는 기존 경로를 그대로 탄다(하위호환)', () => {
  const r = lookupEquipment('TEM (투과전자현미경)', CAT2);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.notApplicable, undefined); // 문자열엔 zeusType 개념이 없다
});

test('lookupEquipment: 부모 유형 폴백은 approximate와 parent를 표시한다', () => {
  const r = lookupEquipment({ name: '극저온 투과전자현미경', zeusType: '' }, CAT2);
  // zeusType이 빈 문자열이면 해당 없음이 우선이다(AI가 판단한 결과를 존중).
  assert.equal(r.notApplicable, true);
  // 문자열로 부르면 부모 유형 폴백이 동작한다.
  const r2 = lookupEquipment('극저온 투과전자현미경', CAT2);
  assert.equal(r2.found, true);
  assert.equal(r2.typeKo, '투과전자현미경');
  assert.equal(r2.approximate, true);
  assert.equal(r2.matchSource, 'parent');
});

test('lookupEquipment: AI zeusType의 세부 유형을 부모 유형으로 해결한다', () => {
  const r = lookupEquipment({
    name: 'Plasma Cleaner (플라즈마 세정기)',
    zeusType: '플라즈마세정기',
  }, CAT);

  assert.equal(r.found, true);
  assert.equal(r.typeKo, '세정장비');
  assert.equal(r.matchSource, 'parent');
  assert.equal(r.approximate, true);
  assert.equal(r.count, 89);
  assert.equal(r.institutions, 52);
  assert.equal(r.priceMedian, 71390000);
});

test('lookupEquipment: 부모 유형 후보의 공백 표기 차이를 같은 결과로 처리한다', () => {
  const compact = lookupEquipment({ name: '알 수 없는 이름', zeusType: '플라즈마세정기' }, CAT);
  const spaced = lookupEquipment({ name: '알 수 없는 이름', zeusType: '플라즈마 세정기' }, CAT);

  assert.deepEqual(spaced, compact);
  assert.equal(spaced.typeKo, '세정장비');
  assert.equal(spaced.matchSource, 'parent');
});

test('lookupEquipment: 공백 정규화 후에도 기존 부모 유형 4개가 동작한다', () => {
  const cases = [
    ['극저온 투과전자현미경', '투과전자현미경'],
    ['고분해능 투과전자현미경', '투과전자현미경'],
    ['주사투과전자현미경', '투과전자현미경'],
    ['전계방출 주사전자현미경', '주사전자현미경'],
  ];

  for (const [zeusType, expectedType] of cases) {
    const r = lookupEquipment({ name: '알 수 없는 이름', zeusType }, CAT);
    assert.equal(r.found, true, zeusType);
    assert.equal(r.typeKo, expectedType, zeusType);
    assert.equal(r.matchSource, 'parent', zeusType);
    assert.equal(r.approximate, true, zeusType);
  }
});

test('lookupEquipment: 부모 유형에도 없는 AI zeusType은 억지로 맞추지 않는다', () => {
  const r = lookupEquipment({ name: '알 수 없는 장비', zeusType: '관측되지않은세부유형' }, CAT);

  assert.equal(r.found, false);
  assert.equal(r.matchSource, 'none');
  assert.notEqual(r.notApplicable, true);
});

const CAT3 = { byType: {
  '투과전자현미경': { count: 341, institutions: 109, priceMedian: 8.2e8, topModels: [], byRegion: { '서울특별시': 62 }, regionUnknown: 2 },
} };

test('lookupEquipment: zeusType의 괄호 병기를 떼고 다시 조회한다', () => {
  // AI가 원칙 2(name의 괄호 병기)를 zeusType에도 적용하는 사례가 실측됐다.
  const r = lookupEquipment({ name: 'TEM', zeusType: '투과전자현미경(TEM)' }, CAT3);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
  assert.equal(r.matchSource, 'ai');
});

test('lookupEquipment: 괄호를 떼도 카탈로그에 없으면 억지로 맞추지 않는다', () => {
  const r = lookupEquipment({ name: 'EDS', zeusType: '에너지분산형 X-선분석기(EDS)' }, CAT3);
  assert.equal(r.found, false);
  assert.notEqual(r.notApplicable, true); // 빈 문자열이 아니므로 '해당 없음'은 아니다
});

test('lookupEquipment: 괄호 정규화가 해당 없음 판정을 덮지 않는다', () => {
  const r = lookupEquipment({ name: 'PyTorch', zeusType: '' }, CAT3);
  assert.equal(r.notApplicable, true);
});

test('lookupEquipment: 공백만 있는 괄호 표기도 처리한다', () => {
  const r = lookupEquipment({ name: 'TEM', zeusType: '투과전자현미경 (TEM)' }, CAT3);
  assert.equal(r.found, true);
  assert.equal(r.typeKo, '투과전자현미경');
});
