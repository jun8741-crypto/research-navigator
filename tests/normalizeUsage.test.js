import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractUsage, mergeUsage } from '../src/ai/normalizeUsage.js';

test('OpenAI 마지막 청크의 추론 토큰을 포함한 usage를 공통 형태로 바꾼다', () => {
  assert.deepEqual(extractUsage({
    choices: [],
    usage: {
      prompt_tokens: 120,
      completion_tokens: 45,
      completion_tokens_details: { reasoning_tokens: 30 },
      total_tokens: 165,
    },
  }, false), {
    promptTokens: 120,
    completionTokens: 45,
    reasoningTokens: 30,
    totalTokens: 165,
  });
});

test('OpenAI total_tokens가 없으면 입력과 출력 토큰의 합으로 계산한다', () => {
  assert.deepEqual(extractUsage({
    usage: { prompt_tokens: 8, completion_tokens: 5 },
  }, false), {
    promptTokens: 8,
    completionTokens: 5,
    reasoningTokens: 0,
    totalTokens: 13,
  });
});

test('Anthropic message_start와 message_delta에서 각각 usage 조각을 뽑는다', () => {
  assert.deepEqual(extractUsage({
    type: 'message_start',
    message: { usage: { input_tokens: 22 } },
  }, true), {
    promptTokens: 22,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 22,
  });
  assert.deepEqual(extractUsage({
    type: 'message_delta',
    usage: { output_tokens: 11 },
  }, true), {
    promptTokens: 0,
    completionTokens: 11,
    reasoningTokens: 0,
    totalTokens: 11,
  });
});

test('usage가 없는 청크와 비객체 입력은 예외 없이 null을 반환한다', () => {
  for (const value of [null, undefined, 3, 'data', [], {}, { usage: null }]) {
    assert.equal(extractUsage(value, false), null);
    assert.equal(extractUsage(value, true), null);
  }
});

test('숫자가 아닌 토큰 값은 0으로 바꾸고 NaN을 만들지 않는다', () => {
  assert.deepEqual(extractUsage({
    usage: {
      prompt_tokens: '12',
      completion_tokens: NaN,
      completion_tokens_details: { reasoning_tokens: Infinity },
      total_tokens: null,
    },
  }, false), {
    promptTokens: 0,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
  });
});

test('usage 조각을 누적하고 잘못된 누산 입력도 오염시키지 않는다', () => {
  const first = mergeUsage(null, {
    promptTokens: 20,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 20,
  });
  assert.deepEqual(mergeUsage(first, {
    promptTokens: 0,
    completionTokens: 7,
    reasoningTokens: NaN,
    totalTokens: 7,
  }), {
    promptTokens: 20,
    completionTokens: 7,
    reasoningTokens: 0,
    totalTokens: 27,
  });
  assert.equal(mergeUsage(null, null), null);
});
