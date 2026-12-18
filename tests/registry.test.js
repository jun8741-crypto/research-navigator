import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registry } from '../src/agents/registry.js';

const REQUIRED = ['id', 'label', 'icon', 'role', 'systemPrompt', 'enabled', 'dependsOn', 'buildPrompt', 'parse', 'persist', 'gate'];

test('registry: 실행 순서가 profile→idea→design→equipment→zeus→paper→plan→evaluation', () => {
  assert.deepEqual(registry.map(a => a.id), ['profile', 'idea', 'design', 'equipment', 'zeus', 'paper', 'plan', 'evaluation']);
});

test('registry: 각 에이전트가 필수 필드를 모두 가짐', () => {
  for (const agent of registry) {
    for (const key of REQUIRED) {
      assert.ok(key in agent, `${agent.id} 에이전트에 ${key} 누락`);
    }
    assert.equal(typeof agent.buildPrompt, 'function', `${agent.id}.buildPrompt`);
    assert.equal(typeof agent.parse, 'function', `${agent.id}.parse`);
    assert.equal(typeof agent.persist, 'function', `${agent.id}.persist`);
    assert.ok(Array.isArray(agent.dependsOn), `${agent.id}.dependsOn 배열`);
  }
});

test('registry: 게이트 값은 profile=confirm, idea=select, design·equipment=confirm, zeus=null', () => {
  const byId = Object.fromEntries(registry.map(a => [a.id, a]));
  assert.equal(byId.profile.gate, 'confirm');
  assert.equal(byId.idea.gate, 'select');
  assert.equal(byId.design.gate, 'confirm'); // 생성 후 사용자 확인 필요
  assert.equal(byId.equipment.gate, 'confirm'); // 생성 후 사용자 확인 필요
  assert.equal(byId.zeus.gate, null);
  assert.equal(byId.paper.gate, 'confirm'); // 마지막 단계, 생성 후 확인
  assert.equal(byId.plan.gate, 'confirm'); // 연구계획서, 생성 후 확인
  assert.equal(byId.evaluation.gate, null); // AI 심사 평가 view 단계
});

test('registry: zeus·evaluation은 활성화된 view 단계', () => {
  const zeus = registry.find(a => a.id === 'zeus');
  assert.equal(zeus.enabled, true);
  assert.equal(zeus.type, 'view');
  const evaluation = registry.find(a => a.id === 'evaluation');
  assert.equal(evaluation.enabled, true);
  assert.equal(evaluation.type, 'view');
});

test('registry: 의존성 선언이 스펙과 일치', () => {
  const byId = Object.fromEntries(registry.map(a => [a.id, a]));
  assert.deepEqual(byId.profile.dependsOn, []);
  assert.deepEqual(byId.idea.dependsOn, ['profile']);
  assert.deepEqual(byId.design.dependsOn, ['idea', 'profile']);
  assert.deepEqual(byId.equipment.dependsOn, ['design', 'profile']);
  assert.deepEqual(byId.paper.dependsOn, ['profile', 'idea', 'design', 'equipment']);
  assert.deepEqual(byId.plan.dependsOn, ['profile', 'idea', 'design', 'equipment']);
  assert.deepEqual(byId.evaluation.dependsOn, ['plan']);
});

test('profileAgent.parse: AI 텍스트를 정규화 프로필로 위임 변환', () => {
  const byId = Object.fromEntries(registry.map(a => [a.id, a]));
  const aiText = JSON.stringify({ summary: 'S', expertise: ['X'], aspiration: 'A' });
  const out = byId.profile.parse(aiText);
  assert.equal(out.summary, 'S'); // normalizeProfile 통과 결과
});

test('registry: paper(M6)는 비활성화(enabled:false)', () => {
  const byId = Object.fromEntries(registry.map(a => [a.id, a]));
  assert.equal(byId.paper.enabled, false); // 논문 단계 비활성·보존
});

test('registry: plan(연구계획서)은 활성', () => {
  const byId = Object.fromEntries(registry.map(a => [a.id, a]));
  assert.equal(byId.plan.enabled, true);
});
