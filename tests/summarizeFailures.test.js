import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeFailures } from '../src/profileMap/summarizeFailures.js';

const FALLBACK = '자료 추출에 모두 실패했습니다. 잠시 후 다시 시도하세요.';

test('빈 배열·null·비배열은 기존 폴백 문구를 반환한다', () => {
  for (const failures of [[], null, undefined, '실패']) {
    assert.equal(summarizeFailures(failures), FALLBACK);
  }
});

test('모든 실패 사유가 같으면 해당 사유만 표시한다', () => {
  const result = summarizeFailures([
    { name: 'a.pdf', error: 'API 키 오류' },
    { name: 'b.pdf', error: 'API 키 오류' },
  ]);

  assert.equal(result, '자료 추출에 모두 실패했습니다: API 키 오류');
  assert.doesNotMatch(result, /\(외/);
});

test('여러 사유면 최빈 사유와 나머지 사유 종류 수를 표시한다', () => {
  const result = summarizeFailures([
    { name: 'a', error: '크레딧 소진' },
    { name: 'b', error: '잘못된 패스코드' },
    { name: 'c', error: '크레딧 소진' },
    { name: 'd', error: '파일 손상' },
  ]);

  assert.equal(result, '자료 추출에 모두 실패했습니다: 크레딧 소진 (외 2종 사유)');
});

test('최빈 사유가 동수면 반복 호출에도 먼저 나온 사유를 선택한다', () => {
  const failures = [
    { name: 'a', error: '먼저 나온 오류' },
    { name: 'b', error: '나중 오류' },
    { name: 'c', error: '나중 오류' },
    { name: 'd', error: '먼저 나온 오류' },
  ];

  for (let i = 0; i < 5; i += 1) {
    assert.equal(summarizeFailures(failures), '자료 추출에 모두 실패했습니다: 먼저 나온 오류 (외 1종 사유)');
  }
});

test('비어 있거나 없는 error는 알 수 없는 오류로 집계한다', () => {
  const result = summarizeFailures([
    { name: 'a', error: '' },
    { name: 'b' },
    { name: 'c', error: '파일 손상' },
  ]);

  assert.equal(result, '자료 추출에 모두 실패했습니다: 알 수 없는 오류 (외 1종 사유)');
});

test('잘못된 배열 항목도 예외 없이 알 수 없는 오류로 집계한다', () => {
  assert.doesNotThrow(() => summarizeFailures([null, undefined, 1]));
  assert.equal(summarizeFailures([null, undefined, 1]), '자료 추출에 모두 실패했습니다: 알 수 없는 오류');
});
