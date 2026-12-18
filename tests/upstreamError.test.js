import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeUpstreamError } from '../src/ai/upstreamError.js';

const CREDIT_BODY = '{"error":{"message":"You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.","type":"insufficient_quota","param":null,"code":"credit_balance_exhausted"}}';

test('실측 429 크레딧 소진 본문은 충전 안내와 정확한 code를 반환한다', () => {
  const result = describeUpstreamError(429, CREDIT_BODY);

  assert.match(result.message, /크레딧/);
  assert.match(result.message, /충전/);
  assert.equal(result.code, 'credit_balance_exhausted');
});

test('rate_limit_exceeded는 크레딧 소진과 다른 재시도 안내를 반환한다', () => {
  const body = JSON.stringify({ error: { code: 'rate_limit_exceeded', message: 'Too many requests' } });
  const result = describeUpstreamError(429, body);

  assert.match(result.message, /다시 시도/);
  assert.doesNotMatch(result.message, /크레딧/);
  assert.equal(result.code, 'rate_limit_exceeded');
});

test('code 없는 429는 속도 제한 안내로 폴백한다', () => {
  for (const body of [JSON.stringify({ error: { message: 'Slow down' } }), '{}']) {
    const result = describeUpstreamError(429, body);
    assert.equal(result.message, '요청이 몰려 일시적으로 제한되었습니다. 1~2분 뒤 다시 시도하세요.');
    assert.equal(result.code, '');
  }
});

test('invalid_api_key와 status 401은 API 키 안내를 반환한다', () => {
  const byCode = describeUpstreamError(400, JSON.stringify({ error: { code: 'invalid_api_key' } }));
  const byStatus = describeUpstreamError(401, JSON.stringify({ error: { message: 'Unauthorized' } }));

  assert.match(byCode.message, /AI_API_KEY/);
  assert.match(byStatus.message, /AI_API_KEY/);
});

test('model_not_found와 status 404는 모델 안내에 원문 메시지를 포함한다', () => {
  const byCode = describeUpstreamError(400, JSON.stringify({ error: { code: 'model_not_found', message: 'Unknown model alpha' } }));
  const byStatus = describeUpstreamError(404, JSON.stringify({ error: { message: 'Unknown model beta' } }));

  assert.match(byCode.message, /모델을 찾을 수 없습니다/);
  assert.match(byCode.message, /Unknown model alpha/);
  assert.match(byStatus.message, /Unknown model beta/);
});

test('context_length_exceeded는 입력 길이 안내를 반환한다', () => {
  const body = JSON.stringify({ error: { type: 'context_length_exceeded', message: 'too long' } });
  const result = describeUpstreamError(400, body);

  assert.match(result.message, /최대 길이/);
  assert.equal(result.code, 'context_length_exceeded');
});

test('알 수 없는 code에 원문 메시지가 있으면 상태와 메시지를 전달한다', () => {
  const body = JSON.stringify({ error: { code: 'new_error', message: '새로운 오류' } });

  assert.deepEqual(describeUpstreamError(503, body), {
    message: 'AI 응답 오류 503: 새로운 오류',
    code: 'new_error',
  });
});

test('해석할 수 없는 본문은 예외 없이 기존 폴백 문구를 반환한다', () => {
  for (const body of ['<html>error</html>', '', null, undefined]) {
    assert.doesNotThrow(() => describeUpstreamError(500, body));
    assert.deepEqual(describeUpstreamError(500, body), {
      message: 'AI 응답 오류 500 (키·모델·크레딧 확인)',
      code: '',
    });
  }
});

test('300자를 넘는 원문 메시지는 300자로 자르고 말줄임표를 붙인다', () => {
  const body = JSON.stringify({ error: { code: 'unknown', message: '가'.repeat(301) } });
  const result = describeUpstreamError(500, body);
  const prefix = 'AI 응답 오류 500: ';

  assert.equal(result.message, `${prefix}${'가'.repeat(300)}…`);
});

test('사용자 메시지에 포함된 sk- 토큰은 마스킹한다', () => {
  const body = JSON.stringify({ error: { code: 'unknown', message: 'leaked sk-secret_KEY-123 token' } });
  const result = describeUpstreamError(500, body);

  assert.equal(result.message, 'AI 응답 오류 500: leaked sk-*** token');
  assert.doesNotMatch(result.message, /secret_KEY/);
});

test('비정상 status를 포함한 어떤 기본 입력에도 예외를 던지지 않는다', () => {
  for (const status of [null, undefined, 'bad', Symbol('bad')]) {
    assert.doesNotThrow(() => describeUpstreamError(status, undefined));
  }
});
