import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextAgentId, gateBlocks, buildInput, deriveStatuses } from '../src/orchestrator.js';

// 테스트용 미니 레지스트리 (실제 registry와 동일한 형태)
const reg = [
  { id: 'profile',   dependsOn: [],                 gate: 'confirm', enabled: true },
  { id: 'idea',      dependsOn: ['profile'],        gate: 'select',  enabled: true },
  { id: 'design',    dependsOn: ['idea', 'profile'], gate: null,     enabled: true },
  { id: 'equipment', dependsOn: ['design', 'profile'], gate: null,   enabled: true },
  { id: 'zeus',      dependsOn: ['equipment'],       gate: null,     enabled: false },
];

test('nextAgentId: 모두 pending이면 첫 단계', () => {
  const statuses = { profile: 'pending', idea: 'pending', design: 'pending', equipment: 'pending' };
  assert.equal(nextAgentId(reg, statuses), 'profile');
});

test('nextAgentId: done은 건너뛰고 다음 미완료', () => {
  const statuses = { profile: 'done', idea: 'pending', design: 'pending', equipment: 'pending' };
  assert.equal(nextAgentId(reg, statuses), 'idea');
});

test('nextAgentId: awaiting도 미완료로 반환(게이트 판정은 gateBlocks가)', () => {
  const statuses = { profile: 'awaiting', idea: 'pending' };
  assert.equal(nextAgentId(reg, statuses), 'profile');
});

test('nextAgentId: enabled:false는 건너뜀(전부 done이면 null)', () => {
  const statuses = { profile: 'done', idea: 'done', design: 'done', equipment: 'done' };
  assert.equal(nextAgentId(reg, statuses), null); // zeus는 enabled:false라 제외
});

test('gateBlocks: gate 있고 awaiting이면 true', () => {
  assert.equal(gateBlocks(reg[0], { profile: 'awaiting' }), true);
});

test('gateBlocks: gate 있어도 running이면 false', () => {
  assert.equal(gateBlocks(reg[0], { profile: 'running' }), false);
});

test('gateBlocks: gate null이면 항상 false', () => {
  assert.equal(gateBlocks(reg[2], { design: 'awaiting' }), false);
});

test('buildInput: profile은 notes를 params에서 받음', () => {
  const NOTE = { source: 'a.txt', priority: 'other', docType: 'other', identity_facts: ['hi'], history_facts: [], achievement_facts: [], _uncertain: [] };
  const input = buildInput(reg[0], {}, { notes: [NOTE] });
  assert.deepEqual(input.notes, [NOTE]);
  assert.deepEqual(input.params, { notes: [NOTE] });
});

test('buildInput: idea는 snapshot.profile을 input.profile로', () => {
  const snap = { profile: { summary: 'S' }, idea: null };
  const input = buildInput(reg[1], snap, { mode: 'initial' });
  assert.deepEqual(input.profile, { summary: 'S' });
  assert.deepEqual(input.params, { mode: 'initial' });
});

test('buildInput: design은 idea+profile 둘 다', () => {
  const snap = { profile: { summary: 'S' }, idea: { title: 'T' } };
  const input = buildInput(reg[2], snap, {});
  assert.deepEqual(input.idea, { title: 'T' });
  assert.deepEqual(input.profile, { summary: 'S' });
});

test('deriveStatuses: 빈 스냅샷이면 모두 pending', () => {
  const s = deriveStatuses(reg, { profile: null, idea: null, design: null, equipment: null });
  assert.equal(s.profile, 'pending');
  assert.equal(s.idea, 'pending');
});

test('deriveStatuses: profile 미확정이면 awaiting', () => {
  const s = deriveStatuses(reg, { profile: { confirmed: false }, idea: null, design: null, equipment: null });
  assert.equal(s.profile, 'awaiting');
});

test('deriveStatuses: profile 확정+아이디어 선택전이면 idea awaiting', () => {
  const s = deriveStatuses(reg, {
    profile: { confirmed: true }, idea: { hasSet: true, selected: false }, design: null, equipment: null,
  });
  assert.equal(s.profile, 'done');
  assert.equal(s.idea, 'awaiting');
});

test('deriveStatuses: 전 단계 완료', () => {
  const s = deriveStatuses(reg, {
    profile: { confirmed: true }, idea: { hasSet: true, selected: true },
    design: { exists: true }, equipment: { exists: true },
  });
  assert.equal(s.design, 'done');
  assert.equal(s.equipment, 'done');
});

test('nextAgentId: zeus까지 done이면 paper 반환', () => {
  const regP = [...reg.map(a => ({ ...a, enabled: true })), { id: 'paper', dependsOn: ['profile', 'idea', 'design', 'equipment'], gate: 'confirm', enabled: true }];
  const statuses = { profile: 'done', idea: 'done', design: 'done', equipment: 'done', zeus: 'done', paper: 'pending' };
  assert.equal(nextAgentId(regP, statuses), 'paper');
});

test('nextAgentId: paper까지 done이면 plan 반환', () => {
  const regP = [...reg.map(a => ({ ...a, enabled: true })),
    { id: 'paper', dependsOn: ['profile', 'idea', 'design', 'equipment'], gate: 'confirm', enabled: true },
    { id: 'plan', dependsOn: ['profile', 'idea', 'design', 'equipment'], gate: 'confirm', enabled: true }];
  const statuses = { profile: 'done', idea: 'done', design: 'done', equipment: 'done', zeus: 'done', paper: 'done', plan: 'pending' };
  assert.equal(nextAgentId(regP, statuses), 'plan');
});
