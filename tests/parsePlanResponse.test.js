import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlanResponse } from '../src/m7/parsePlanResponse.js';

const full = [
  '본 연구의 필요성이다.',
  '연구 목표와 내용이다.',
  '추진전략과 방법이다.',
  '연구자는 유기 반도체 논문 등 업적을 보유하였다.',
  '활용방안과 기대효과이다.',
  '연구윤리를 준수한다.',
];

test('6배열을 6문항 섹션으로 매핑', () => {
  const { plan, ok } = parsePlanResponse(full);
  assert.equal(ok, true);
  assert.equal(plan.sections.necessity.body, '본 연구의 필요성이다.');
  assert.equal(plan.sections.capability.body, '연구자는 유기 반도체 논문 등 업적을 보유하였다.');
  assert.equal(plan.sections.etc.body, '연구윤리를 준수한다.');
});

test('코드펜스 제거', () => {
  const arr = [...full];
  arr[0] = '```\n필요성 본문\n```';
  assert.equal(parsePlanResponse(arr).plan.sections.necessity.body, '필요성 본문');
});

test('부분 배열도 ok=true, 나머지 빈 본문', () => {
  const { plan, ok } = parsePlanResponse(['필요성만']);
  assert.equal(ok, true);
  assert.equal(plan.sections.necessity.body, '필요성만');
  assert.equal(plan.sections.impact.body, '');
});

test('전부 비면 ok=false', () => {
  assert.equal(parsePlanResponse(['', '', '', '', '', '']).ok, false);
  assert.equal(parsePlanResponse([]).ok, false);
});
