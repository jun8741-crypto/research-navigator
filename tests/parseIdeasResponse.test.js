import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIdeasResponse } from '../src/idea/parseIdeasResponse.js';

test('ideas 배열을 파싱·정규화한다', () => {
  const r = parseIdeasResponse('{"ideas":[{"title":"T","researchQuestion":"Q","significance":"S","feasibility":3,"profileFit":"F"}]}');
  assert.equal(r.ok, true);
  assert.equal(r.ideas.length, 1);
  assert.equal(r.ideas[0].title, 'T');
});

test('```json 코드펜스를 벗겨 파싱한다', () => {
  const r = parseIdeasResponse('```json\n{"ideas":[{"title":"x"}]}\n```');
  assert.equal(r.ok, true);
  assert.equal(r.ideas[0].title, 'x');
  assert.equal(r.ideas[0].researchQuestion, ''); // 누락 필드 정규화
});

test('feasibility가 범위 밖이면 정규화로 보정', () => {
  const r = parseIdeasResponse('{"ideas":[{"title":"a","feasibility":9}]}');
  assert.equal(r.ideas[0].feasibility, 5);
});

test('빈/깨진 응답은 ok=false + 빈 배열', () => {
  assert.deepEqual(parseIdeasResponse('깨진 텍스트'), { ideas: [], ok: false });
  assert.deepEqual(parseIdeasResponse(''), { ideas: [], ok: false });
});

test('ideas 키가 없으면 ok=false', () => {
  const r = parseIdeasResponse('{"foo":1}');
  assert.equal(r.ok, false);
  assert.deepEqual(r.ideas, []);
});
