import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectFileType } from '../src/parse/detect.js';

test('detectFileType: 지원 확장자를 형식으로 매핑한다', () => {
  assert.equal(detectFileType('cv.pdf'), 'pdf');
  assert.equal(detectFileType('이력.XLSX'), 'xlsx');     // 대소문자 무시
  assert.equal(detectFileType('자소서.docx'), 'docx');
  assert.equal(detectFileType('note.txt'), 'txt');
  assert.equal(detectFileType('PROFILE.md'), 'md');
});

test('detectFileType: 미지원/무확장자는 unsupported', () => {
  assert.equal(detectFileType('계약서.hwp'), 'unsupported');
  assert.equal(detectFileType('scan'), 'unsupported');
});
