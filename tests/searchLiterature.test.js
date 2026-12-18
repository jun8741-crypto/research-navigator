import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupePapers, buildLiteratureBlock } from '../src/scholar/searchLiterature.js';

test('dedupePapers: 제목(대소문자 무시) 중복 제거', () => {
  const out = dedupePapers([
    { title: 'Deep TEM Denoising', year: 2024 },
    { title: 'deep tem denoising', year: 2023 },
    { title: 'Other', year: 2022 },
  ]);
  assert.equal(out.length, 2);
});

test('buildLiteratureBlock: 제목·연도·피인용수·초록 요약 포함', () => {
  const block = buildLiteratureBlock([
    { title: 'T1', abstract: 'A'.repeat(500), year: 2024, citationCount: 12, url: 'https://x' },
  ]);
  assert.ok(block.includes('[관련 최신 문헌]'));
  assert.ok(block.includes('T1'));
  assert.ok(block.includes('2024'));
  assert.ok(block.includes('피인용 12'));
  assert.ok(!block.includes('A'.repeat(400))); // 초록은 300자 이내로 절단
});

test('buildLiteratureBlock: 빈 배열 → 빈 문자열(graceful — 주입 생략)', () => {
  assert.equal(buildLiteratureBlock([]), '');
  assert.equal(buildLiteratureBlock(null), '');
});
