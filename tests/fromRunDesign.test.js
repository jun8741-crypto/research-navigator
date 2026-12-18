import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunDesign } from '../src/adapters/fromRunDesign.js';
import { validateDesign } from '../src/design/designSchema.js';

function makeRunDesign() {
  return {
    research_type: {
      type: '단계적 관찰·가설검증 연구',
      design: '다기관 반복측정 설계',
      scope_statement: '계면 변화만 해석한다.',
      evidence_status: { design: 'mixed' },
    },
    research_question: '처리 조건이 안정성에 영향을 주는가?',
    hypothesis: {
      primary: '처리군의 안정성이 더 높다.',
      secondary: '효과는 시간에 따라 커진다.',
      interpretation_limit: '인과성은 제한적으로 해석한다.',
      effect_status: 'unverified',
    },
    objectives: [{ id: 'O1', statement: '변화를 정량화한다.' }],
    variables: { independent: ['처리 조건'], dependent: ['안정성'] },
    controls: [{ id: 'C1', type: '음성대조', description: '무처리군' }],
    samples: {
      unit_hierarchy: ['배치', '시편'],
      independent_batches: 3,
      time_stages: ['0일', '7일'],
      sample_size: { per_group: 12 },
      field_selection: '무작위 5시야',
      inclusion: ['결함 없는 시편'],
      exclusion: ['오염 시편'],
      exclusion_rule: '측정 전 결정',
    },
    protocol: [{ id: 'P1', step: '시편을 세정한다.', duration: '10분' }],
    measurements: [{ id: 'M1', name: '계면 거칠기', method: 'AFM', quality_check: '표준시편 교정' }],
    analysis_plan: [{ id: 'A1', analysis: '군간 차이', methods: ['혼합모형', '부트스트랩'] }],
    milestones: [{ id: 'MS1', decision_gate: '변동계수 10% 이하이면 진행' }],
    risks: [{ id: 'R1', risk: '배치 편차' }],
    fallback_paths: [{ trigger: '편차 과다', action: '배치 추가' }],
  };
}

test('CLI 실측 연구유형을 experimental로 접고 원본 판정 근거를 보존한다', () => {
  const result = fromRunDesign(makeRunDesign());

  assert.equal(result.researchType, 'experimental');
  assert.equal(result._meta.researchTypeOriginal, '단계적 관찰·가설검증 연구');
});

test('연구유형 키워드는 리뷰, 이론, 계산 우선순위로 판정한다', () => {
  const cases = [
    ['계산 기반 문헌 리뷰', 'review'],
    ['시뮬레이션을 포함한 이론 연구', 'theoretical'],
    ['in silico 모델링 연구', 'computational'],
    ['관찰·가설검증 연구', 'experimental'],
  ];

  for (const [type, expected] of cases) {
    assert.equal(fromRunDesign({ research_type: { type, design: '' }, protocol: [] }).researchType, expected);
  }
  assert.equal(fromRunDesign({
    research_type: { type: '관찰 연구', design: '문헌 고찰을 포함한 설계' },
    protocol: [],
  }).researchType, 'review');
});

test('가설과 방법론 및 프로토콜을 사람이 읽는 웹앱 필드로 변환한다', () => {
  const result = fromRunDesign(makeRunDesign());

  assert.deepEqual(result.hypotheses, ['처리군의 안정성이 더 높다.', '효과는 시간에 따라 커진다.']);
  assert.equal(result.method.design, '다기관 반복측정 설계');
  assert.match(result.method.sample, /unit_hierarchy: 배치, 시편/);
  assert.match(result.method.sample, /independent_batches: 3/);
  assert.match(result.method.sample, /sample_size: \{"per_group":12\}/);
  assert.equal(result.method.dataCollection, 'M1 계면 거칠기: AFM (품질확인: 표준시편 교정)');
  assert.equal(result.method.analysis, 'A1 군간 차이: 혼합모형, 부트스트랩');
  assert.equal(result.method.ethics, '');
  assert.deepEqual(result.protocol.steps, ['P1 시편을 세정한다.']);
  assert.equal(result.protocol.controls, 'C1 음성대조: 무처리군');
  assert.equal(result.protocol.metrics, '계면 거칠기');
  assert.equal(result.protocol.validationAnchor, '변동계수 10% 이하이면 진행');
  assert.deepEqual(result._meta.missingFields, ['ethics']);
});

test('결정 게이트가 없으면 해석 한계를 검증 앵커로 사용한다', () => {
  const raw = makeRunDesign();
  raw.milestones = [{ id: 'MS1' }];

  assert.equal(fromRunDesign(raw).protocol.validationAnchor, '인과성은 제한적으로 해석한다.');
});

test('요약에 쓰이지 않은 필드를 포함해 존재하는 CLI 원본 키를 runExtras에 보존한다', () => {
  const raw = makeRunDesign();
  const result = fromRunDesign(raw);

  assert.deepEqual(result._meta.runExtras, raw);
  assert.notStrictEqual(result._meta.runExtras, raw);
});

test('어떤 일반 입력에도 예외 없이 유효한 웹앱 설계를 반환한다', () => {
  for (const raw of [null, undefined, [], '설계', {}, { research_type: null }, { protocol: '잘못됨' }]) {
    assert.doesNotThrow(() => fromRunDesign(raw));
    assert.deepEqual(validateDesign(fromRunDesign(raw)), { valid: true, errors: [] });
    assert.equal(fromRunDesign(raw).researchType, 'experimental');
  }
});

test('변환 과정에서 CLI 실험설계 입력을 변경하지 않는다', () => {
  const raw = makeRunDesign();
  const before = JSON.stringify(raw);

  fromRunDesign(raw);

  assert.equal(JSON.stringify(raw), before);
});
