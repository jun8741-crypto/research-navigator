import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveDesign, getDesign, loadDB } from '../src/store/designStore.js';

// 인메모리 localStorage mock
class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

beforeEach(() => { globalThis.localStorage = new MemStorage(); });

const design = { researchType: 'experimental' };

test('saveDesign: profileId 기준 저장 + getDesign 조회', () => {
  saveDesign('u_1', '아이디어A', design, 1000);
  const d = getDesign('u_1');
  assert.equal(d.profileId, 'u_1');
  assert.equal(d.ideaTitle, '아이디어A');
  assert.equal(d.design.researchType, 'experimental');
  assert.equal(d.updatedAt, 1000);
});

test('빈 저장소는 기본 DB', () => {
  assert.deepEqual(loadDB(), { designs: {} });
});

test('getDesign: 없는 profileId면 null', () => {
  assert.equal(getDesign('nope'), null);
});

test('saveDesign 재호출 시 덮어쓰기', () => {
  saveDesign('u_1', 'A', { researchType: 'experimental' }, 1000);
  saveDesign('u_1', 'A', { researchType: 'computational' }, 2000);
  assert.equal(getDesign('u_1').design.researchType, 'computational');
  assert.equal(getDesign('u_1').updatedAt, 2000);
});
