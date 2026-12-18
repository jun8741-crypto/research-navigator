import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEquipmentBlock } from '../src/zeusCatalog/buildEquipmentBlock.js';

// ★byRegion은 건수 내림차순이라는 전제이므로 픽스처도 그 순서를 지킨다.
//   정렬되지 않은 픽스처를 쓰면 상위 5개 계산이 실제와 달라져 테스트가 거짓 통과한다.
//   항등식: 148+62+41+38+29+21 = 339, +regionUnknown 2 = count 341
const CAT = { byType: {
  '투과전자현미경': {
    count: 341, institutions: 109, priceMedian: 820000000, topModels: [],
    byRegion: { '충청남도': 148, '서울특별시': 62, '경기도': 41, '대전광역시': 38, '경상북도': 29, '부산광역시': 21 },
    regionUnknown: 2,
  },
  '원심분리기': {
    count: 1025, institutions: 300, priceMedian: 15000000, topModels: [],
    byRegion: { '서울특별시': 525, '경기도': 500 }, regionUnknown: 0,
  },
} };

const item = (o) => ({ name: '', category: 'other', purpose: '', step: '', spec: '', alternative: '', requiredBy: '', priority: 'supporting', zeusType: '', ...o });

test('buildEquipmentBlock: 매칭된 장비의 집계를 본문에 담는다', () => {
  const set = { equipment: [item({ name: 'TEM', zeusType: '투과전자현미경', priority: 'essential' })] };
  const { text } = buildEquipmentBlock(set, CAT);
  assert.ok(text.includes('투과전자현미경'));
  assert.ok(text.includes('341'));
  assert.ok(text.includes('109'));
  assert.ok(text.includes('필수'));
});

test('buildEquipmentBlock: 지역은 짧은 이름으로 쓴다', () => {
  const set = { equipment: [item({ name: 'TEM', zeusType: '투과전자현미경' })] };
  const { text } = buildEquipmentBlock(set, CAT);
  assert.ok(text.includes('충남 148'));   // '충청남'이 아니라 '충남'
  assert.ok(text.includes('경북 29'));    // '경상북'이 아니라 '경북'
  assert.ok(text.includes('서울 62'));
});

test('buildEquipmentBlock: 지역은 상위 5개만 쓰고 나머지와 미상을 합이 맞게 적는다', () => {
  const set = { equipment: [item({ name: 'TEM', zeusType: '투과전자현미경' })] };
  const { text } = buildEquipmentBlock(set, CAT);
  // 상위 5 = 충남148·서울62·경기41·대전38·경북29 = 318
  // 나머지 = 부산 21(1개 시도), 미상 2 → 318 + 21 + 2 = 341 = count
  assert.ok(text.includes('외 1개 시도 21'));
  assert.ok(text.includes('주소 미상 2'));
});

test('buildEquipmentBlock: essential 장비를 앞에 놓는다', () => {
  const set = { equipment: [
    item({ name: '원심분리기', zeusType: '원심분리기', priority: 'supporting' }),
    item({ name: 'TEM', zeusType: '투과전자현미경', priority: 'essential' }),
  ] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);
  assert.ok(text.indexOf('투과전자현미경') < text.indexOf('원심분리기'));
  assert.equal(mapData[0].typeKo, '투과전자현미경');
});

test('buildEquipmentBlock: 같은 유형은 하나로 병합하고 이름을 잇는다', () => {
  const set = { equipment: [
    item({ name: 'TEM', zeusType: '투과전자현미경' }),
    item({ name: 'EDS Detector', zeusType: '투과전자현미경' }),
  ] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);
  assert.equal(mapData.length, 1);
  assert.ok(mapData[0].name.includes('TEM'));
  assert.ok(mapData[0].name.includes('EDS Detector'));
  assert.equal(mapData[0].count, 341); // 합산하지 않는다 — 같은 유형이므로
  assert.equal(text.split('투과전자현미경').length - 1, 1); // 본문에 한 번만
});

test('buildEquipmentBlock: 한글 괄호 병기를 제거해 블록 head의 괄호가 중첩되지 않는다', () => {
  const set = { equipment: [
    item({ name: 'TEM (투과전자현미경)', zeusType: '투과전자현미경', priority: 'essential' }),
  ] };
  const { text } = buildEquipmentBlock(set, CAT);

  assert.ok(text.includes('1. 투과전자현미경(TEM) · 필수'));
  assert.doesNotMatch(text, /\([^()]*\(/);
});

test('buildEquipmentBlock: 이름 전체가 괄호이면 괄호 안 내용을 짧은 이름으로 쓴다', () => {
  const set = { equipment: [item({ name: '(원심분리기)', zeusType: '원심분리기' })] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);

  assert.ok(text.includes('원심분리기(원심분리기)'));
  assert.equal(mapData[0].name, '원심분리기');
});

test('buildEquipmentBlock: 같은 유형의 이름이 축약 후 같으면 한 번만 표시한다', () => {
  const set = { equipment: [
    item({ name: 'TEM (투과전자현미경)', zeusType: '투과전자현미경' }),
    item({ name: 'TEM (전자현미경)', zeusType: '투과전자현미경' }),
  ] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);

  assert.ok(text.includes('투과전자현미경(TEM)'));
  assert.ok(!text.includes('TEM · TEM'));
  assert.equal(mapData[0].name, 'TEM');
});

test('buildEquipmentBlock: 본문과 지도 데이터가 같은 짧은 이름을 쓴다', () => {
  const set = { equipment: [
    item({ name: 'TEM (투과전자현미경)', zeusType: '투과전자현미경' }),
    item({ name: 'EDS Detector (에너지분산 분광기)', zeusType: '투과전자현미경' }),
  ] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);

  assert.equal(mapData[0].name, 'TEM · EDS Detector');
  assert.ok(text.includes(`투과전자현미경(${mapData[0].name})`));
});

test('buildEquipmentBlock: 해당 없음은 개수만 요약한다', () => {
  const set = { equipment: [
    item({ name: 'TEM', zeusType: '투과전자현미경' }),
    item({ name: 'PyTorch', zeusType: '' }),
    item({ name: 'NumPy', zeusType: '' }),
  ] };
  const { text } = buildEquipmentBlock(set, CAT);
  assert.ok(text.includes('2종'));
  assert.ok(!text.includes('PyTorch')); // 개별 이름은 본문에 넣지 않는다
});

test('buildEquipmentBlock: 매칭이 하나도 없으면 빈 문자열을 낸다', () => {
  const set = { equipment: [item({ name: 'PyTorch', zeusType: '' })] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);
  assert.equal(text, '');
  assert.deepEqual(mapData, []);
});

test('buildEquipmentBlock: 빈 입력을 안전하게 처리한다', () => {
  assert.deepEqual(buildEquipmentBlock(null, CAT), { text: '', mapData: [] });
  assert.deepEqual(buildEquipmentBlock({ equipment: [] }, CAT), { text: '', mapData: [] });
  assert.deepEqual(buildEquipmentBlock({ equipment: [item({ name: 'X' })] }, null), { text: '', mapData: [] });
});

test('buildEquipmentBlock: 부모 유형 폴백은 근사임을 표시한다', () => {
  // 문자열이 아닌 항목이지만 zeusType이 환각이면 이름 추측 폴백을 타고,
  // '극저온 투과전자현미경'은 PARENT_TYPE으로 '투과전자현미경'에 근사 매칭된다.
  const set = { equipment: [item({ name: '극저온 투과전자현미경', zeusType: '없는유형' })] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);
  assert.ok(text.includes('유사 유형 기준'));
  assert.equal(mapData[0].approximate, true);
});

test('buildEquipmentBlock: ToS 고지를 본문에 포함한다', () => {
  const set = { equipment: [item({ name: 'TEM', zeusType: '투과전자현미경' })] };
  const { text } = buildEquipmentBlock(set, CAT);
  assert.ok(text.includes('집계 통계'));
});

test('buildEquipmentBlock: 이름이 비면 빈 괄호를 남기지 않는다', () => {
  // equipmentSchema가 name을 필수로 강제하지 않아 빈 문자열이 실제로 들어올 수 있다.
  // 그때 '투과전자현미경()'이 연구계획서 본문에 그대로 실리면 안 된다.
  const set = { equipment: [item({ name: '', zeusType: '투과전자현미경', priority: 'essential' })] };
  const { text, mapData } = buildEquipmentBlock(set, CAT);
  assert.ok(!text.includes('()'), `빈 괄호가 남았다: ${text}`);
  assert.ok(text.includes('1. 투과전자현미경 · 필수'), text);
  assert.equal(mapData[0].name, '');
});
