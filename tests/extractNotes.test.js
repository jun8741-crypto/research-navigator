import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractNotes } from '../src/profileMap/extractNotes.js';
import { CHUNK_LEN } from '../src/profileMap/buildExtractPrompt.js';

const NOTE_JSON = '{"docType":"cv","identity_facts":["F"],"history_facts":[],"achievement_facts":[],"_uncertain":[]}';
const docs = (n) => Array.from({ length: n }, (_, i) => ({ name: `f${i}.txt`, text: 'x', priority: 'other' }));

test('파일 수만큼 노트 생성, source 매핑 정확', async () => {
  const { notes, failures } = await extractNotes(docs(3), { callAI: async () => NOTE_JSON });
  assert.equal(notes.length, 3);
  assert.equal(failures.length, 0);
  assert.ok(notes.some((n) => n.source === 'f0.txt'));
});

test('동시 실행 상한(concurrency) 준수', async () => {
  let inFlight = 0; let peak = 0;
  const callAI = async () => {
    inFlight++; peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    inFlight--;
    return NOTE_JSON;
  };
  await extractNotes(docs(12), { callAI, concurrency: 4 });
  assert.ok(peak <= 4, `동시 ${peak}건 ≤ 4`);
});

test('개별 파일 실패는 failures로 격리, 나머지 계속(graceful)', async () => {
  const callAI = async (prompt) => {
    if (prompt.includes('f1.txt')) throw new Error('네트워크 오류');
    return NOTE_JSON;
  };
  const { notes, failures } = await extractNotes(docs(3), { callAI });
  assert.equal(notes.length, 2);
  assert.deepEqual(failures.map((f) => f.name), ['f1.txt']);
});

test('12만 자 초과 파일은 청크 2콜 후 facts 병합(분할 완독)', async () => {
  let calls = 0;
  const big = [{ name: 'big.pdf', text: 'a'.repeat(CHUNK_LEN + 10), priority: 'core' }];
  const { notes } = await extractNotes(big, { callAI: async () => { calls++; return NOTE_JSON; } });
  assert.equal(calls, 2, '청크당 1콜');
  assert.equal(notes.length, 1, '파일당 노트 1개');
  assert.deepEqual(notes[0].identity_facts, ['F', 'F'], '청크 facts concat');
});

test('onProgress가 done/total/파일명으로 호출되고, 그 오류는 추출을 막지 않음', async () => {
  const seen = [];
  const onProgress = (done, total, name) => { seen.push([done, total, name]); throw new Error('렌더 오류'); };
  const { notes } = await extractNotes(docs(2), { callAI: async () => NOTE_JSON, onProgress });
  assert.equal(notes.length, 2);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1][0], 2);
});

test('빈 docs는 빈 결과(에러 없음)', async () => {
  const { notes, failures } = await extractNotes([], { callAI: async () => NOTE_JSON });
  assert.deepEqual(notes, []); assert.deepEqual(failures, []);
});
