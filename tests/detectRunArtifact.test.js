import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectRunArtifact } from '../src/adapters/detectRunArtifact.js';

test('summary.text 문자열 구조를 CLI 프로필로 판별한다', () => {
  assert.equal(detectRunArtifact({ summary: { text: '연구자' } }), 'profile');
});

test('문자열 title과 content를 가진 sections 배열을 CLI 계획서로 판별한다', () => {
  assert.equal(detectRunArtifact({
    sections: [{ title: '연구 필요성', content: '필요성 본문' }],
  }), 'plan');
});

test('iteration 숫자와 criteria 객체를 가진 배열을 CLI 심사 이력으로 판별한다', () => {
  assert.equal(detectRunArtifact([{ iteration: 1, criteria: {} }]), 'review');
});

test('research_question 문자열을 가진 비어 있지 않은 후보 또는 selected를 CLI 아이디어로 판별한다', () => {
  assert.equal(detectRunArtifact({
    candidates: [{ id: 'idea-1', research_question: '질문은 무엇인가?' }],
  }), 'idea');
  assert.equal(detectRunArtifact({
    selected: { id: 'idea-1', research_question: '질문은 무엇인가?' },
  }), 'idea');
});

test('자유 연구유형 객체와 배열 프로토콜을 CLI 실험설계로 판별한다', () => {
  assert.equal(detectRunArtifact({
    research_type: { type: '단계적 관찰·가설검증 연구' },
    protocol: [],
  }), 'design');
});

test('이름과 용도가 문자열인 비어 있지 않은 장비 배열을 CLI 장비로 판별한다', () => {
  assert.equal(detectRunArtifact({
    equipment: [{ name: '원심분리기', purpose: '시료 분리' }],
  }), 'equipment');
});

test('원소가 없는 계획서와 심사 배열은 산출물로 판별하지 않는다', () => {
  assert.equal(detectRunArtifact([]), null);
  assert.equal(detectRunArtifact({ sections: [] }), null);
  assert.equal(detectRunArtifact({ candidates: [] }), null);
  assert.equal(detectRunArtifact({ equipment: [] }), null);
});

test('원소가 하나라도 필수 구조를 충족하지 않으면 산출물로 판별하지 않는다', () => {
  assert.equal(detectRunArtifact([{ iteration: 1 }]), null);
  assert.equal(detectRunArtifact({ sections: [{ title: 'A' }] }), null);
  assert.equal(detectRunArtifact({ equipment: [{ name: 'A' }] }), null);
});

test('웹앱 산출물과 불완전한 CLI 구조는 판별하지 않는다', () => {
  const values = [
    null,
    'profile.json',
    { summary: { text: 1 } },
    { sections: { necessity: { body: '본문' } } },
    { sections: [{ title: '제목' }] },
    [{ iteration: '1', criteria: {} }],
    [{ iteration: 1, criteria: [] }],
    { candidates: [{ research_question: 1 }] },
    { selected: { research_question: 1 } },
    { research_type: { type: 1 }, protocol: [] },
    { research_type: { type: 'experimental' }, protocol: {} },
    { researchType: 'experimental', protocol: { steps: [] } },
    { equipment: [{ name: 1, purpose: '분석' }] },
    { equipment: [{ name: '현미경', purpose: 1 }] },
  ];

  for (const value of values) assert.equal(detectRunArtifact(value), null);
});
