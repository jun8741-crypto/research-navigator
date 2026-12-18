import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { savePlan, getPlan, loadDB } from '../src/store/planStore.js';

class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
beforeEach(() => { globalThis.localStorage = new MemStorage(); });

const plan = { sections: { necessity: { heading: '연구과제의 필요성', body: '필요성' } } };

test('savePlan + getPlan 라운드트립', () => {
  savePlan('u_1', plan, 1000);
  const rec = getPlan('u_1');
  assert.equal(rec.profileId, 'u_1');
  assert.equal(rec.updatedAt, 1000);
  assert.equal(rec.plan.sections.necessity.body, '필요성');
});

test('빈 저장소는 기본 DB', () => {
  assert.deepEqual(loadDB(), { plans: {} });
});

test('없는 profileId면 null', () => {
  assert.equal(getPlan('nope'), null);
});

test('재호출 덮어쓰기', () => {
  savePlan('u_1', plan, 1000);
  savePlan('u_1', plan, 2000);
  assert.equal(getPlan('u_1').updatedAt, 2000);
});
