import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyIdea, validateIdea, normalizeIdea, normalizeIdeaSet, FEASIBILITY_MIN, FEASIBILITY_MAX } from '../src/idea/ideaSchema.js';

test('emptyIdea: 5개 필드를 가진 빈 아이디어', () => {
  const i = emptyIdea();
  assert.equal(i.title, '');
  assert.equal(i.researchQuestion, '');
  assert.equal(i.significance, '');
  assert.equal(i.feasibility, FEASIBILITY_MIN);
  assert.equal(i.profileFit, '');
});

test('validateIdea: 정상 아이디어는 valid', () => {
  const i = { title: 'T', researchQuestion: 'Q', significance: 'S', feasibility: 3, profileFit: 'F', novelty: 'N' };
  assert.equal(validateIdea(i).valid, true);
});

test('validateIdea: 필드 누락 감지', () => {
  assert.equal(validateIdea({ title: 'T' }).valid, false);
});

test('validateIdea: feasibility 범위 밖 감지', () => {
  const i = { title: 'T', researchQuestion: 'Q', significance: 'S', feasibility: 9, profileFit: 'F' };
  const r = validateIdea(i);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some(e => e.includes('feasibility')));
});

test('normalizeIdea: feasibility를 1~5 정수로 클램프', () => {
  assert.equal(normalizeIdea({ feasibility: 9 }).feasibility, FEASIBILITY_MAX);
  assert.equal(normalizeIdea({ feasibility: 0 }).feasibility, FEASIBILITY_MIN);
  assert.equal(normalizeIdea({ feasibility: 3.7 }).feasibility, 4);
  assert.equal(normalizeIdea({ feasibility: 'x' }).feasibility, FEASIBILITY_MIN);
});

test('normalizeIdea: 누락 필드를 빈 문자열로 채움', () => {
  const i = normalizeIdea({ title: 'T' });
  assert.equal(i.title, 'T');
  assert.equal(i.researchQuestion, '');
});

test('normalizeIdeaSet: 배열이 아니면 빈 배열', () => {
  assert.deepEqual(normalizeIdeaSet(null), []);
});

test('FEASIBILITY 범위 상수', () => {
  assert.equal(FEASIBILITY_MIN, 1);
  assert.equal(FEASIBILITY_MAX, 5);
});

test('ideaSchema: novelty 필드 — empty 기본값·normalize 보존', () => {
  assert.equal(emptyIdea().novelty, '');
  const n = normalizeIdea({ title: 'T', novelty: '기존 문헌 대비 저온 공정 조건 특화' });
  assert.equal(n.novelty, '기존 문헌 대비 저온 공정 조건 특화');
});
