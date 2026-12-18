import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildExtractPrompts, CHUNK_LEN, EXTRACT_SYSTEM } from '../src/profileMap/buildExtractPrompt.js';

test('12만 자 이하 파일은 프롬프트 1개', () => {
  const p = buildExtractPrompts({ name: 'cv.pdf', text: 'a'.repeat(CHUNK_LEN) });
  assert.equal(p.length, 1);
});

test('12만 자 + 1자는 프롬프트 2개(청크 경계)', () => {
  const p = buildExtractPrompts({ name: 'big.pdf', text: 'a'.repeat(CHUNK_LEN + 1) });
  assert.equal(p.length, 2);
  assert.ok(p[1].includes('2번째'), '조각 표시 포함');
});

test('청크들을 합치면 원문 전체가 포함된다(절단 없음)', () => {
  const text = 'x'.repeat(CHUNK_LEN) + 'MARKER_END';
  const p = buildExtractPrompts({ name: 'big.pdf', text });
  assert.ok(p[1].includes('MARKER_END'), '두 번째 청크에 원문 꼬리 포함');
});

test('프롬프트에 파일명·추출 규칙·스키마 필드 포함', () => {
  const [p] = buildExtractPrompts({ name: 'cv.pdf', text: '유기 반도체 7편' });
  assert.ok(p.includes('cv.pdf'));
  assert.ok(p.includes('유기 반도체 7편'));
  assert.ok(p.includes('요약·해석 금지'));
  assert.ok(p.includes('identity_facts') && p.includes('history_facts') && p.includes('achievement_facts'));
  assert.ok(p.includes('_uncertain'));
});

test('빈 텍스트도 프롬프트 1개(호출부 방어)', () => {
  assert.equal(buildExtractPrompts({ name: 'empty.txt', text: '' }).length, 1);
});

test('EXTRACT_SYSTEM은 JSON 고정 지시 포함', () => {
  assert.ok(EXTRACT_SYSTEM.includes('JSON'));
});
