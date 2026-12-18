import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptRevision, softLimit } from '../src/m7/acceptRevision.js';

const 원문 = '원래 본문';

test('acceptRevision: 상한 이내 개선본은 받아들인다', () => {
  const r = acceptRevision({ baselineLength: 100, currentBody: 원문, revisedBody: 'x'.repeat(150) });
  assert.equal(r.accepted, true);
  assert.equal(r.body.length, 150);
});

test('acceptRevision: 상한과 같으면 받아들인다(경계 포함)', () => {
  const r = acceptRevision({ baselineLength: 100, currentBody: 원문, revisedBody: 'x'.repeat(200) });
  assert.equal(r.accepted, true);
  assert.equal(r.body.length, 200);
});

test('acceptRevision: 상한을 넘기면 버리고 원문을 유지한다', () => {
  const r = acceptRevision({ baselineLength: 100, currentBody: 원문, revisedBody: 'x'.repeat(201) });
  assert.equal(r.accepted, false);
  assert.equal(r.body, 원문);
  assert.match(r.reason, /분량/);
});

test('acceptRevision: 빈 응답·공백만이면 원문을 유지한다', () => {
  for (const bad of ['', '   ', '\n\n', null, undefined, 42]) {
    const r = acceptRevision({ baselineLength: 100, currentBody: 원문, revisedBody: bad });
    assert.equal(r.accepted, false, `입력=${JSON.stringify(bad)}`);
    assert.equal(r.body, 원문);
  }
});

test('acceptRevision: 앞뒤 공백은 잘라서 받아들인다', () => {
  const r = acceptRevision({ baselineLength: 100, currentBody: 원문, revisedBody: '  개선된 본문  ' });
  assert.equal(r.accepted, true);
  assert.equal(r.body, '개선된 본문');
});

test('acceptRevision: 기준선을 모르면 길이로 거부하지 않는다', () => {
  for (const baseline of [0, -1, NaN, undefined, null, '많이']) {
    const r = acceptRevision({ baselineLength: baseline, currentBody: 원문, revisedBody: 'x'.repeat(9999) });
    assert.equal(r.accepted, true, `기준선=${String(baseline)}`);
  }
});

test('acceptRevision: limits를 주입하면 그 값을 쓴다', () => {
  const r = acceptRevision({
    baselineLength: 100, currentBody: 원문, revisedBody: 'x'.repeat(150),
    limits: { softRatio: 1.0, hardRatio: 1.2 },
  });
  assert.equal(r.accepted, false);
});

test('softLimit: 기준선의 1.5배를 반올림해 돌려준다', () => {
  assert.equal(softLimit(1000), 1500);
  assert.equal(softLimit(857), 1286);
});

test('softLimit: 기준선을 모르면 0(상한 없음)', () => {
  for (const bad of [0, -5, NaN, undefined, null, '없음']) {
    assert.equal(softLimit(bad), 0, `입력=${String(bad)}`);
  }
});
