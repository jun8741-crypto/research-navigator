import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseExtractResponse, mergeNoteParts } from '../src/profileMap/parseExtractResponse.js';

const DOC = { name: 'cv.pdf', priority: 'core' };
const RAW = '{"docType":"cv","identity_facts":["PL 분광 4년"],"history_facts":["한빛소재연구소 연구원"],"achievement_facts":["유기 반도체 논문 2019"],"_uncertain":[]}';

test('정상 JSON → ok + note(source·priority는 doc에서 강제)', () => {
  const r = parseExtractResponse(RAW, DOC);
  assert.equal(r.ok, true);
  assert.equal(r.note.source, 'cv.pdf');
  assert.equal(r.note.priority, 'core');
  assert.deepEqual(r.note.identity_facts, ['PL 분광 4년']);
});

test('모델이 source를 다르게 줘도 로컬 파일명이 이긴다(신뢰 경계)', () => {
  const withSource = '{"source":"가짜.pdf","docType":"cv","identity_facts":[],"history_facts":[],"achievement_facts":[],"_uncertain":[]}';
  assert.equal(parseExtractResponse(withSource, DOC).note.source, 'cv.pdf');
});

test('```json 코드펜스·설명 문장 섞여도 파싱', () => {
  const r = parseExtractResponse('추출 결과:\n```json\n' + RAW + '\n```', DOC);
  assert.equal(r.ok, true);
});

test('facts 키 누락·비배열은 빈 배열로 보정, 비문자열 항목 제거', () => {
  const r = parseExtractResponse('{"docType":"cv","identity_facts":["ok", 42, ""]}', DOC);
  assert.equal(r.ok, true);
  assert.deepEqual(r.note.identity_facts, ['ok']);
  assert.deepEqual(r.note.history_facts, []);
});

test('비JSON·빈 응답은 ok:false + error', () => {
  assert.equal(parseExtractResponse('생성 실패했습니다', DOC).ok, false);
  assert.equal(parseExtractResponse('', DOC).ok, false);
});

test('mergeNoteParts: 청크 노트들의 facts를 concat', () => {
  const a = parseExtractResponse('{"docType":"cv","identity_facts":["A"],"history_facts":[],"achievement_facts":[],"_uncertain":[]}', DOC);
  const b = parseExtractResponse('{"docType":"cv","identity_facts":["B"],"history_facts":[],"achievement_facts":[],"_uncertain":[]}', DOC);
  const m = mergeNoteParts([a, b], DOC);
  assert.equal(m.ok, true);
  assert.deepEqual(m.note.identity_facts, ['A', 'B']);
});

test('mergeNoteParts: 일부 청크 실패는 무시, 전 청크 실패만 ok:false', () => {
  const okOne = parseExtractResponse(RAW, DOC);
  const bad = { ok: false, error: 'JSON 파싱 실패' };
  assert.equal(mergeNoteParts([bad, okOne], DOC).ok, true);
  assert.equal(mergeNoteParts([bad, bad], DOC).ok, false);
});
