import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FINISH_MARK,
  encodeFinishNotice,
  splitFinishNotice,
  isTruncated,
} from '../src/ai/streamProtocol.js';

test('종료 통지는 NUL로 시작하고 종료 사유를 JSON으로 담는다', () => {
  const notice = encodeFinishNotice('length');

  assert.ok(notice.startsWith(FINISH_MARK));
  assert.deepEqual(JSON.parse(notice.slice(FINISH_MARK.length)), { finishReason: 'length' });
});

test('종료 사유가 없으면 종료 통지를 만들지 않는다', () => {
  assert.equal(encodeFinishNotice(null), '');
});

test('usage만 있어도 종료 통지를 만들고 있는 필드만 담는다', () => {
  const usage = { promptTokens: 10, completionTokens: 3, reasoningTokens: 2, totalTokens: 13 };
  const notice = encodeFinishNotice(null, usage);

  assert.deepEqual(JSON.parse(notice.slice(FINISH_MARK.length)), { usage });
});

test('종료 사유와 usage가 모두 없으면 종료 통지를 만들지 않는다', () => {
  assert.equal(encodeFinishNotice(null, null), '');
});

test('본문과 종료 통지를 분리한다', () => {
  assert.deepEqual(splitFinishNotice(`본문${encodeFinishNotice('length')}`), {
    content: '본문',
    finishReason: 'length',
    usage: null,
  });
});

test('본문에서 usage 종료 통지를 분리한다', () => {
  const usage = { promptTokens: 10, completionTokens: 3, reasoningTokens: 2, totalTokens: 13 };
  assert.deepEqual(splitFinishNotice(`본문${encodeFinishNotice(null, usage)}`), {
    content: '본문',
    finishReason: null,
    usage,
  });
});

test('종료 통지가 없는 평문은 그대로 보존한다', () => {
  assert.deepEqual(splitFinishNotice('평문 본문'), {
    content: '평문 본문',
    finishReason: null,
    usage: null,
  });
});

test('JSON 본문도 종료 통지와 분리할 때 온전히 보존한다', () => {
  const content = '{"a":1}';

  assert.deepEqual(splitFinishNotice(`${content}${encodeFinishNotice('length')}`), {
    content,
    finishReason: 'length',
    usage: null,
  });
});

test('깨진 종료 통지는 사유를 버리되 앞쪽 본문은 보존한다', () => {
  assert.deepEqual(splitFinishNotice(`본문${FINISH_MARK}{깨진-json`), {
    content: '본문',
    finishReason: null,
    usage: null,
  });
});

test('문자열이 아닌 입력은 빈 본문과 종료 사유·usage 없음으로 처리한다', () => {
  assert.deepEqual(splitFinishNotice(null), { content: '', finishReason: null, usage: null });
});

test('두 공급자의 예산 초과 종료 사유를 잘림으로 판정한다', () => {
  assert.equal(isTruncated('length'), true);
  assert.equal(isTruncated('max_tokens'), true);
});

test('정상 종료와 사유 없음은 잘림으로 판정하지 않는다', () => {
  assert.equal(isTruncated('stop'), false);
  assert.equal(isTruncated('end_turn'), false);
  assert.equal(isTruncated(null), false);
});
