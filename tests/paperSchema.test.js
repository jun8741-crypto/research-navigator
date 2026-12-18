import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyPaper, normalizePaper, validatePaper, PAPER_SECTION_KEYS } from '../src/m6/paperSchema.js';

test('emptyPaper: 8개 산문 섹션 + 빈 references/keywords', () => {
  const p = emptyPaper();
  assert.equal(PAPER_SECTION_KEYS.length, 8);
  for (const k of PAPER_SECTION_KEYS) {
    assert.ok(p.sections[k], `섹션 ${k} 존재`);
    assert.equal(p.sections[k].body, '');
    assert.equal(typeof p.sections[k].heading, 'string');
  }
  assert.deepEqual(p.references, []);
  assert.deepEqual(p.keywords, []);
});

test('normalizePaper: 누락 섹션·필드를 기본값으로 채움', () => {
  const p = normalizePaper({ sections: { intro: { body: '  배경이다.  ' } }, keywords: ['a', '', 'b'] });
  assert.equal(p.sections.intro.body, '배경이다.'); // trim
  assert.equal(p.sections.conclusion.body, '');      // 누락 → 빈 본문
  assert.equal(p.sections.intro.heading, '서론');    // heading 강제
  assert.deepEqual(p.keywords, ['a', 'b']);          // 빈 문자열 제거
});

test('normalizePaper: references citation 없는 항목 제거 + 필드 보정', () => {
  const p = normalizePaper({ references: [{ citation: 'Kim (2020). X.', uncertain: true }, { citation: '' }] });
  assert.equal(p.references.length, 1);
  assert.equal(p.references[0].uncertain, true);
});

test('normalizePaper: 비객체 입력은 emptyPaper', () => {
  assert.deepEqual(normalizePaper(null), emptyPaper());
});

test('validatePaper: 정상/비정상 판정', () => {
  assert.equal(validatePaper(emptyPaper()).valid, true);
  assert.equal(validatePaper(null).valid, false);
  assert.equal(validatePaper({ sections: {}, references: [], keywords: [] }).valid, false); // 섹션 누락
});
