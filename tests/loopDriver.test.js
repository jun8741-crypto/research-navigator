import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runReviewLoop } from '../src/m7/loopDriver.js';
import { emptyPlan, PLAN_SECTION_KEYS } from '../src/m7/planSchema.js';

function makePlan() {
  const plan = emptyPlan();
  for (const key of PLAN_SECTION_KEYS) plan.sections[key].body = `${key} 원문`;
  return plan;
}

function reviewText(scores, flagged = []) {
  return JSON.stringify({
    criteria: [
      { key: 'creativity', score: scores[0], comment: '창의성 평가', weaknesses: ['근거 부족'] },
      { key: 'objectives', score: scores[1], comment: '목표 평가', weaknesses: [] },
      { key: 'method', score: scores[2], comment: '방법 평가', weaknesses: [] },
      { key: 'capability', score: scores[3], comment: '역량 평가', weaknesses: [] },
      { key: 'impact', score: scores[4], comment: '효과 평가', weaknesses: [] },
    ],
    sectionFlags: Object.fromEntries(PLAN_SECTION_KEYS.map(key => [key, {
      needsRevision: flagged.includes(key),
      reason: flagged.includes(key) ? '보완 필요' : '',
    }])),
  });
}

const DOMAIN_OK = JSON.stringify({ sectionFlags: {}, weaknesses: [], blocking: false, comment: '적합' });

test('runReviewLoop: inventory를 주면 심사 프롬프트에 실린다', async () => {
  const prompts = [];
  await runReviewLoop({
    plan: makePlan(),
    inventory: '- 학술지 논문 16건',
    runAgents: {
      review: async (p) => { prompts.push(p); return reviewText([50, 20, 15, 10, 5], []); },
      domainReview: async () => DOMAIN_OK,
      revise: async () => '개선',
    },
  });
  assert.ok(prompts.length > 0);
  assert.ok(prompts[0].includes('학술지 논문 16건'));
});

test('runReviewLoop: inventory가 없으면 심사 프롬프트에 블록이 없다', async () => {
  const prompts = [];
  await runReviewLoop({
    plan: makePlan(),
    runAgents: {
      review: async (p) => { prompts.push(p); return reviewText([50, 20, 15, 10, 5], []); },
      domainReview: async () => DOMAIN_OK,
      revise: async () => '개선',
    },
  });
  assert.ok(!prompts[0].includes('이미 보유'));
});

test('형식·도메인 심사를 병렬 실행하고 목표 점수에 도달하면 개선 없이 종료한다', async () => {
  let live = 0;
  let peak = 0;
  let reviseCalls = 0;
  const concurrent = result => async () => {
    live += 1;
    peak = Math.max(peak, live);
    await new Promise(resolve => setTimeout(resolve, 10));
    live -= 1;
    return result;
  };

  const result = await runReviewLoop({
    plan: makePlan(),
    runAgents: {
      review: concurrent(reviewText([45, 18, 13, 8, 4])),
      domainReview: concurrent(DOMAIN_OK),
      revise: async () => { reviseCalls += 1; return '호출되면 안 됨'; },
    },
  });

  assert.equal(peak, 2);
  assert.equal(result.iterations, 1);
  assert.deepEqual(result.trend, [88]);
  assert.match(result.stopReason, /목표|도달/);
  assert.equal(reviseCalls, 0);
});

test('정책 결정이 고른 섹션만 개선하고 주입한 최대 회차를 따른다', async () => {
  const input = makePlan();
  const before = JSON.stringify(input);
  const revisedPrompts = [];
  let reviewCall = 0;

  const result = await runReviewLoop({
    plan: input,
    config: { targetRatio: 1, maxIter: 2 },
    runAgents: {
      // 동점이면 이른 판본을 채택하므로 두 번째 판본의 점수를 올려 개선 반영 자체를 검증한다.
      review: async () => reviewText(reviewCall++ === 0 ? [20, 8, 5, 3, 1] : [21, 8, 5, 3, 1], ['necessity']),
      domainReview: async () => DOMAIN_OK,
      revise: async (prompt, system) => {
        revisedPrompts.push({ prompt, system });
        return '  개선된 필요성  ';
      },
    },
  });

  assert.equal(result.iterations, 2);
  assert.equal(result.history.length, 2);
  assert.equal(result.plan.sections.necessity.body, '개선된 필요성');
  assert.equal(result.plan.sections.strategy.body, 'strategy 원문');
  assert.equal(JSON.stringify(input), before);
  assert.equal(revisedPrompts.length, 1);
  assert.ok(revisedPrompts[0].prompt.includes('[형식 심사] 근거 부족'));
  assert.equal(typeof revisedPrompts[0].system, 'string');
  assert.match(result.stopReason, /최대|반복/);
});

test('도메인 실행·파싱 실패는 회차에 기록하고 형식 심사만으로 계속한다', async () => {
  for (const domainReview of [async () => { throw new Error('실패'); }, async () => 'JSON 아님']) {
    const result = await runReviewLoop({
      plan: makePlan(),
      runAgents: {
        review: async () => reviewText([45, 18, 13, 8, 4]),
        domainReview,
        revise: async () => '개선문',
      },
    });

    assert.equal(result.history[0].total, 88);
    assert.equal(result.history[0].domainReviewed, false);
    assert.equal(result.history[0].domainReviewFailed, true);
  }
});

test('형식 심사 실행·파싱 실패는 예외 대신 종료 사유를 반환한다', async () => {
  for (const review of [async () => { throw new Error('실패'); }, async () => 'JSON 아님']) {
    const result = await runReviewLoop({
      plan: makePlan(),
      runAgents: { review, domainReview: async () => DOMAIN_OK, revise: async () => '개선문' },
    });

    assert.equal(result.history.length, 0);
    assert.equal(result.iterations, 1);
    assert.equal(typeof result.stopReason, 'string');
    assert.ok(result.stopReason.length > 0);
  }
});

test('개선 실행기가 실패하거나 빈 응답을 주면 기존 본문을 지운 채 진행하지 않는다', async () => {
  for (const revise of [async () => { throw new Error('실패'); }, async () => '   ']) {
    const result = await runReviewLoop({
      plan: makePlan(),
      config: { targetRatio: 1, maxIter: 2 },
      runAgents: {
        review: async () => reviewText([20, 8, 5, 3, 1], ['necessity']),
        domainReview: async () => DOMAIN_OK,
        revise,
      },
    });

    assert.equal(result.plan.sections.necessity.body, 'necessity 원문');
  }
});

test('CLI는 존재하지 않는 runDir을 한국어로 설명하고 종료 코드 1을 반환한다', async () => {
  const script = fileURLToPath(new URL('../scripts/run-review-loop.mjs', import.meta.url));
  const child = spawn(process.execPath, [script, '/tmp/does-not-exist-review-loop-test']);
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const code = await new Promise(resolve => child.on('close', resolve));

  assert.equal(code, 1);
  assert.match(output, /실패|없|읽/);
  assert.doesNotMatch(output, /\n\s+at\s/);
});

test('runReviewLoop: 점수가 떨어지면 최고점 판본을 돌려준다', async () => {
  // 전부 목표 미만으로 유지해 세 판본 중 최고점을 실제로 비교하게 한다.
  const scoreSets = [[40, 10, 8, 5, 3], [20, 5, 4, 2, 1], [20, 5, 4, 2, 1]];
  let call = 0;
  const plan = makePlan();
  const 원본 = plan.sections.necessity.body;
  const result = await runReviewLoop({
    plan,
    runAgents: {
      review: async () => reviewText(scoreSets[Math.min(call++, scoreSets.length - 1)], ['necessity']),
      domainReview: async () => DOMAIN_OK,
      revise: async () => '완전히 다른 개선 본문',
    },
  });
  assert.equal(result.adopted.iteration, 1);
  assert.equal(result.plan.sections.necessity.body, 원본, '최고점이던 1회차 판본이 돌아와야 한다');
  assert.deepEqual(result.trend, result.history.map(r => r.total), '총점 추이는 그대로 정직해야 한다');
  assert.match(result.stopReason, /1회차 판본을 채택/);
});

test('runReviewLoop: 기준선의 2배를 넘는 개선은 버리고 원문을 유지한다', async () => {
  // 마지막 판본을 채택시켜 본문 유지가 최고점 선택이 아니라 분량 거부 때문임을 분리해 검증한다.
  const scoreSets = [[10, 4, 3, 2, 1], [20, 6, 5, 3, 2], [30, 8, 6, 4, 2]];
  let call = 0;
  const plan = makePlan();
  const 원문 = 'x'.repeat(100);
  plan.sections.necessity.body = 원문;
  const result = await runReviewLoop({
    plan,
    runAgents: {
      review: async () => reviewText(scoreSets[Math.min(call++, scoreSets.length - 1)], ['necessity']),
      domainReview: async () => DOMAIN_OK,
      revise: async () => 'y'.repeat(201),
    },
  });
  assert.equal(result.adopted.iteration, 3, '마지막 판본이 채택된 상태여야 검증이 성립한다');
  assert.equal(result.plan.sections.necessity.body, 원문, '초과분은 버려지고 원문이 남아야 한다');
});

test('runReviewLoop: 상한 이내 개선은 실제로 반영된다', async () => {
  const scoreSets = [[10, 4, 3, 2, 1], [20, 6, 5, 3, 2], [30, 8, 6, 4, 2]];
  let call = 0;
  const plan = makePlan();
  plan.sections.necessity.body = 'x'.repeat(100);
  const result = await runReviewLoop({
    plan,
    runAgents: {
      review: async () => reviewText(scoreSets[Math.min(call++, scoreSets.length - 1)], ['necessity']),
      domainReview: async () => DOMAIN_OK,
      revise: async () => 'z'.repeat(150),
    },
  });
  assert.equal(result.plan.sections.necessity.body, 'z'.repeat(150));
});

test('runReviewLoop: 개선 프롬프트에 분량 상한이 실린다', async () => {
  const prompts = [];
  const plan = makePlan();
  plan.sections.necessity.body = 'x'.repeat(1000);
  await runReviewLoop({
    plan,
    runAgents: {
      review: async () => reviewText([10, 4, 3, 2, 1], ['necessity']),
      domainReview: async () => DOMAIN_OK,
      revise: async (prompt) => { prompts.push(prompt); return '짧은 개선'; },
    },
  });
  assert.ok(prompts.length > 0, '개선이 최소 한 번은 돌아야 한다');
  assert.ok(prompts[0].includes('1500자'), '기준선 1000자의 1.5배가 지시돼야 한다');
});
