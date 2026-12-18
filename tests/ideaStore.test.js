import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveIdeaSet, getIdeaSet, selectIdea, loadDB } from '../src/store/ideaStore.js';

// 인메모리 localStorage mock
class MemStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
}

beforeEach(() => { globalThis.localStorage = new MemStorage(); });

const ideas = [{ title: 'A' }, { title: 'B' }];

test('saveIdeaSet: profileId 기준 저장 + getIdeaSet 조회', () => {
  saveIdeaSet('u_1', ideas, 1000);
  const set = getIdeaSet('u_1');
  assert.equal(set.profileId, 'u_1');
  assert.equal(set.ideas.length, 2);
  assert.equal(set.selectedIndex, null);
  assert.equal(set.updatedAt, 1000);
});

test('빈 저장소는 기본 DB', () => {
  assert.deepEqual(loadDB(), { sets: {} });
});

test('selectIdea: 선택 인덱스 저장', () => {
  saveIdeaSet('u_1', ideas, 1000);
  assert.equal(selectIdea('u_1', 1, 2000), true);
  assert.equal(getIdeaSet('u_1').selectedIndex, 1);
});

test('selectIdea: 없는 profileId면 false', () => {
  assert.equal(selectIdea('nope', 0, 1000), false);
});

test('saveIdeaSet 재호출 시 selectedIndex 보존', () => {
  saveIdeaSet('u_1', ideas, 1000);
  selectIdea('u_1', 0, 1500);
  saveIdeaSet('u_1', [{ title: 'C' }], 2000);
  assert.equal(getIdeaSet('u_1').selectedIndex, 0);
});
