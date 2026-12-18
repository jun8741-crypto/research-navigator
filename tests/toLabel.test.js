import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toLabel } from '../src/profile/toLabel.js';

// AI가 expertise/skills 등을 문자열 또는 객체 어느 쪽으로도 반환할 수 있어,
// chip 렌더 시 [object Object]가 나오던 버그를 방지하는 정규화 함수.

test('문자열은 그대로 반환', () => {
  assert.equal(toLabel('투과전자현미경'), '투과전자현미경');
});

test('전문분야 객체 {area, details, duration, level}는 area를 라벨로', () => {
  assert.equal(
    toLabel({ area: '투과전자현미경(TEM)', details: 'XRD 운영', duration: '4년', level: '주력' }),
    '투과전자현미경(TEM)',
  );
});

test('흔한 라벨 키(name·title·skill)를 인식', () => {
  assert.equal(toLabel({ name: '나노소재' }), '나노소재');
  assert.equal(toLabel({ title: '논문제목' }), '논문제목');
  assert.equal(toLabel({ skill: 'Python' }), 'Python');
});

test('라벨 키가 없으면 문자열 값들을 구분자로 결합', () => {
  assert.equal(toLabel({ foo: 'A', bar: 'B' }), 'A · B');
});

test('null·undefined는 빈 문자열', () => {
  assert.equal(toLabel(null), '');
  assert.equal(toLabel(undefined), '');
});

test('숫자 등 원시값은 문자열화', () => {
  assert.equal(toLabel(5), '5');
});

test('빈 객체는 빈 문자열 ([object Object] 금지)', () => {
  assert.equal(toLabel({}), '');
});

test('빈 문자열·공백뿐인 라벨 키는 건너뛰고 다음 값 사용', () => {
  assert.equal(toLabel({ area: '   ', details: '실제내용' }), '실제내용');
});
