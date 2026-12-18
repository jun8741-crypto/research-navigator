import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { savePaper, getPaper, loadDB } from '../src/store/paperStore.js';

// 인메모리 localStorage mock (다른 store 테스트와 동일 패턴)
class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
beforeEach(() => { globalThis.localStorage = new MemStorage(); });

const paper = { sections: { intro: { heading: '서론', body: '배경' } }, references: [], keywords: ['a'] };

test('savePaper: profileId 기준 저장 + getPaper 조회', () => {
  savePaper('u_1', paper, 1000);
  const rec = getPaper('u_1');
  assert.equal(rec.profileId, 'u_1');
  assert.equal(rec.updatedAt, 1000);
  assert.equal(rec.paper.sections.intro.body, '배경');
});

test('빈 저장소는 기본 DB', () => {
  assert.deepEqual(loadDB(), { papers: {} });
});

test('getPaper: 없는 profileId면 null', () => {
  assert.equal(getPaper('nope'), null);
});

test('savePaper 재호출 시 덮어쓰기', () => {
  savePaper('u_1', paper, 1000);
  savePaper('u_1', { ...paper, keywords: ['b'] }, 2000);
  assert.equal(getPaper('u_1').updatedAt, 2000);
  assert.deepEqual(getPaper('u_1').paper.keywords, ['b']);
});
