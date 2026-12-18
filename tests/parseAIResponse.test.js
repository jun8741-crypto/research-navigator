import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProfileResponse } from '../src/profile/parseAIResponse.js';

test('순수 JSON 문자열을 파싱한다', () => {
  const r = parseProfileResponse('{"summary":"연구자"}');
  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, '연구자');
});

test('```json 코드펜스를 벗겨 파싱한다', () => {
  const r = parseProfileResponse('```json\n{"summary":"x"}\n```');
  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, 'x');
});

test('앞뒤 잡텍스트가 있어도 첫 { ~ 마지막 } 추출', () => {
  const r = parseProfileResponse('다음은 결과입니다:\n{"summary":"y"} 끝.');
  assert.equal(r.ok, true);
  assert.equal(r.profile.summary, 'y');
});

test('파싱 실패 시 빈 프로필 폴백 + ok=false', () => {
  const r = parseProfileResponse('완전히 깨진 텍스트');
  assert.equal(r.ok, false);
  assert.deepEqual(r.profile.expertise, []);
});
