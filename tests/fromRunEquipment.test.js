import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRunEquipment } from '../src/adapters/fromRunEquipment.js';

test('CLI 장비 필드를 웹앱 장비 필드로 변환하고 원문 메타데이터를 보존한다', () => {
  const result = fromRunEquipment({
    equipment: [{
      name: '초음파 균질기',
      purpose: '시료 분산',
      stage: '전처리',
      priority: 'required',
      minimum_specification: '20 kHz',
      alternatives: ['교반기', '볼밀'],
      dependencies: ['전원'],
      rationale: '균일한 분산이 필요함',
      access_status: '공동활용 예정',
    }],
    resource_gaps: ['장비 미확보'],
    access_validation_plan: ['기관 문의'],
    unresolved_questions: ['예약 가능 여부'],
  });

  assert.deepEqual(result.equipment[0], {
    name: '초음파 균질기',
    category: 'synthesis',
    purpose: '시료 분산',
    step: '전처리',
    spec: '20 kHz',
    alternative: '교반기 / 볼밀',
    requiredBy: '전처리',
    priority: 'essential',
    zeusType: '',
    _meta: {
      dependencies: ['전원'],
      rationale: '균일한 분산이 필요함',
      access_status: '공동활용 예정',
    },
  });
  assert.equal(result.researchType, '');
  assert.deepEqual(result._meta.resource_gaps, ['장비 미확보']);
  assert.deepEqual(result._meta.access_validation_plan, ['기관 문의']);
  assert.deepEqual(result._meta.unresolved_questions, ['예약 가능 여부']);
  assert.equal(result._meta.categoryDerived, true);
  assert.equal(result._meta.zeusUnresolved, 1);
  assert.match(result._meta.zeusNote, /CLI 산출물에 ZEUS 표준분류가 없어 미지정/);
});

test('category는 software, compute, analysis, synthesis 순서로 먼저 일치한 값을 쓴다', () => {
  const result = fromRunEquipment({
    equipment: [
      { name: '블라인드 주석 환경', purpose: '영상 측정 소프트웨어' },
      { name: 'AI 분석 워크스테이션', purpose: 'GPU 연산' },
      { name: 'TEM', purpose: '영상 검출' },
      { name: '반응기', purpose: '가스 정제' },
      { name: '피펫', purpose: '액체 이동' },
    ],
  });

  assert.deepEqual(
    result.equipment.map(item => item.category),
    ['software', 'compute', 'analysis', 'synthesis', 'other'],
  );
});

test('optional과 알 수 없는 우선순위는 supporting으로 정규화한다', () => {
  const result = fromRunEquipment({
    equipment: [
      { name: 'A', purpose: '', priority: 'optional' },
      { name: 'B', purpose: '', priority: 'urgent' },
    ],
  });

  assert.deepEqual(result.equipment.map(item => item.priority), ['supporting', 'supporting']);
});

test('비정상 입력에도 예외 없이 빈 장비 세트로 폴백한다', () => {
  for (const raw of [null, undefined, {}, [], 'equipment']) {
    assert.doesNotThrow(() => fromRunEquipment(raw));
    assert.deepEqual(fromRunEquipment(raw).equipment, []);
  }
});
