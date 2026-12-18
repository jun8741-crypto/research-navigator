import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createProfile, saveProfile, getActive, setActive, loadDB } from '../src/store/profileStore.js';

// 인메모리 localStorage mock
class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

beforeEach(() => { globalThis.localStorage = new MemStorage(); });

test('createProfile: 새 프로필 생성 후 active로 지정', () => {
  const id = createProfile('연구자A', 1000);
  const active = getActive();
  assert.equal(active.id, id);
  assert.equal(active.name, '연구자A');
  assert.equal(active.confirmed, false);
});

test('saveProfile: patch 병합 + updatedAt 갱신', () => {
  const id = createProfile('연구자A', 1000);
  saveProfile(id, { confirmed: true }, 2000);
  const active = getActive();
  assert.equal(active.confirmed, true);
  assert.equal(active.updatedAt, 2000);
});

test('빈 저장소는 기본 DB 반환', () => {
  assert.deepEqual(loadDB(), { activeId: null, profiles: {} });
});

test('setActive: 활성 프로필 전환', () => {
  const a = createProfile('A', 1000);
  const b = createProfile('B', 1001);
  setActive(a);
  assert.equal(getActive().id, a);
});
