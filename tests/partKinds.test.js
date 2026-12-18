import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paperAgent } from '../src/agents/paperAgent.js';
import { planAgent } from '../src/agents/planAgent.js';
import { profileAgent } from '../src/agents/profileAgent.js';

test('paper partKinds = 본문 7 prose + 참고문헌·초록 2 json', () => {
  assert.deepEqual(paperAgent.partKinds,
    ['prose', 'prose', 'prose', 'prose', 'prose', 'prose', 'prose', 'json', 'json']);
});

test('plan partKinds = 6문항 전부 prose', () => {
  assert.deepEqual(planAgent.partKinds, ['prose', 'prose', 'prose', 'prose', 'prose', 'prose']);
});

test('profile partKinds = 3분할 전부 json', () => {
  assert.deepEqual(profileAgent.partKinds, ['json', 'json', 'json']);
});
