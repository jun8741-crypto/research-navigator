import test from 'node:test';
import assert from 'node:assert/strict';
import { SIDO_COORDS, coordsOf } from '../src/zeus/sidoCoords.js';

test('sidoCoords: 17개 시도를 모두 담는다', () => {
  assert.equal(Object.keys(SIDO_COORDS).length, 17);
});

test('sidoCoords: 좌표가 남한 범위 안에 있다', () => {
  for (const [name, c] of Object.entries(SIDO_COORDS)) {
    assert.ok(c.lat > 33 && c.lat < 39, `${name} 위도 이상: ${c.lat}`);
    assert.ok(c.lng > 125 && c.lng < 132, `${name} 경도 이상: ${c.lng}`);
  }
});

test('sidoCoords: 짧은 이름은 규칙이 아니라 표로 정해진다', () => {
  // '충청남도'.replace(/도$/,'')는 '충청남'이 되므로 규칙으로 유도할 수 없다.
  assert.equal(SIDO_COORDS['충청남도'].short, '충남');
  assert.equal(SIDO_COORDS['경상북도'].short, '경북');
  assert.equal(SIDO_COORDS['전라남도'].short, '전남');
  assert.equal(SIDO_COORDS['서울특별시'].short, '서울');
  assert.equal(SIDO_COORDS['경기도'].short, '경기');
  assert.equal(SIDO_COORDS['강원특별자치도'].short, '강원');
});

test('sidoCoords: 키는 현행 시도 명칭만 쓴다', () => {
  // 정규화 이후 명칭만 키로 존재해야 한다. 옛 명칭이 키에 있으면 매칭이 갈린다.
  assert.ok(SIDO_COORDS['강원특별자치도']);
  assert.ok(SIDO_COORDS['전북특별자치도']);
  assert.ok(!SIDO_COORDS['강원도']);
  assert.ok(!SIDO_COORDS['전라북도']);
});

test('sidoCoords: 모르는 이름은 null을 낸다', () => {
  assert.equal(coordsOf('없는도'), null);
  assert.equal(coordsOf(''), null);
  assert.equal(coordsOf(null), null);
});
