import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveEquipmentSet, getEquipmentSet, loadDB } from '../src/store/equipmentStore.js';

// 인메모리 localStorage mock
class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

beforeEach(() => { globalThis.localStorage = new MemStorage(); });

const equipment = [{ name: 'TEM', category: 'analysis' }];

test('saveEquipmentSet: profileId 기준 저장 + getEquipmentSet 조회', () => {
  saveEquipmentSet('u_1', '아이디어A', 'experimental', equipment, 1000);
  const s = getEquipmentSet('u_1');
  assert.equal(s.profileId, 'u_1');
  assert.equal(s.ideaTitle, '아이디어A');
  assert.equal(s.researchType, 'experimental');
  assert.equal(s.equipment.length, 1);
  assert.equal(s.updatedAt, 1000);
});

test('빈 저장소는 기본 DB', () => {
  assert.deepEqual(loadDB(), { sets: {} });
});

test('getEquipmentSet: 없는 profileId면 null', () => {
  assert.equal(getEquipmentSet('nope'), null);
});

test('saveEquipmentSet 재호출 시 덮어쓰기', () => {
  saveEquipmentSet('u_1', 'A', 'experimental', equipment, 1000);
  saveEquipmentSet('u_1', 'A', 'computational', [{ name: 'HPC', category: 'compute' }], 2000);
  assert.equal(getEquipmentSet('u_1').researchType, 'computational');
  assert.equal(getEquipmentSet('u_1').updatedAt, 2000);
});
