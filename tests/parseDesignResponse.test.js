import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDesignResponse } from '../src/design/parseDesignResponse.js';

test('설계 객체를 파싱·정규화한다', () => {
  const r = parseDesignResponse('{"researchType":"experimental","hypotheses":["H1"],"method":{"design":"D"},"protocol":{"steps":["s1"]}}');
  assert.equal(r.ok, true);
  assert.equal(r.design.researchType, 'experimental');
  assert.equal(r.design.method.design, 'D');
});

test('```json 코드펜스를 벗겨 파싱', () => {
  const r = parseDesignResponse('```json\n{"researchType":"computational"}\n```');
  assert.equal(r.ok, true);
  assert.equal(r.design.researchType, 'computational');
});

test('잘못된 researchType이면 ok=false', () => {
  const r = parseDesignResponse('{"researchType":"guess"}');
  assert.equal(r.ok, false);
  assert.equal(r.design.researchType, '');
});

test('빈/깨진 응답은 ok=false', () => {
  assert.equal(parseDesignResponse('깨짐').ok, false);
  assert.equal(parseDesignResponse('').ok, false);
});
