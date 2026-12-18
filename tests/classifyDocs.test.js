import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyDoc, classifyDocs } from '../src/profileMap/classifyDocs.js';

test('파일명에 CV/이력/실적 시그널 → core', () => {
  assert.equal(classifyDoc({ name: 'CV_Hong.pdf', text: 'x' }).priority, 'core');
  assert.equal(classifyDoc({ name: '연구실적목록.xlsx', text: 'x' }).priority, 'core');
  assert.equal(classifyDoc({ name: '이력서_2026.docx', text: 'x' }).priority, 'core');
});

test('내용에 학력+경력+논문 목록 공존(2개 이상) → core', () => {
  const d = { name: 'unnamed.txt', text: '학력: 가상대학교 박사\n경력: 한빛소재연구소 연구원\n논문: 7편' };
  const r = classifyDoc(d);
  assert.equal(r.priority, 'core');
  assert.ok(r.reason.length > 0, '판정 근거 문자열 포함');
});

test('Abstract + DOI/References 패턴 → paper', () => {
  const d = { name: 'nano_letters_2020.pdf', text: 'Abstract\nWe report...\ndoi: 10.1021/acs.nanolett' };
  assert.equal(classifyDoc(d).priority, 'paper');
});

test('시그널 없으면 other 폴백(실패 개념 없음)', () => {
  assert.equal(classifyDoc({ name: 'memo.txt', text: '회의 메모' }).priority, 'other');
  assert.equal(classifyDoc({ name: '', text: '' }).priority, 'other');
});

test('core 판정이 paper 판정보다 우선(CV 안에 DOI가 있어도 core)', () => {
  const d = { name: 'CV.pdf', text: 'Abstract 포함 논문목록 doi: 10.1000/x' };
  assert.equal(classifyDoc(d).priority, 'core');
});

test('classifyDocs는 원본을 변형하지 않고 priority·reason을 붙인 새 배열 반환', () => {
  const docs = [{ name: 'cv.pdf', text: 'x' }];
  const out = classifyDocs(docs);
  assert.equal(out[0].priority, 'core');
  assert.equal(out[0].name, 'cv.pdf');
  assert.equal(docs[0].priority, undefined, '원본 비변형');
});
