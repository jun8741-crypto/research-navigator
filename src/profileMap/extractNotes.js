// 맵 오케스트레이션: 파일 간 병렬(동시 concurrency), 파일 내 청크는 순차.
// 개별 파일 실패는 failures로 격리 — 파일 1개가 전체 프로필 생성을 막지 않는다(graceful).
import { buildExtractPrompts, EXTRACT_SYSTEM } from './buildExtractPrompt.js';
import { parseExtractResponse, mergeNoteParts } from './parseExtractResponse.js';

export async function extractNotes(docs, { callAI, concurrency = 5, onProgress } = {}) {
  const notes = [];
  const failures = [];
  const queue = [...(docs || [])];
  const total = queue.length;
  let done = 0;

  async function worker() {
    while (queue.length) {
      const doc = queue.shift();
      try {
        const prompts = buildExtractPrompts(doc);
        const parts = [];
        for (const p of prompts) parts.push(parseExtractResponse(await callAI(p, EXTRACT_SYSTEM), doc));
        const merged = mergeNoteParts(parts, doc);
        if (merged.ok) notes.push(merged.note);
        else failures.push({ name: doc.name, error: merged.error });
      } catch (e) {
        failures.push({ name: doc.name, error: e?.message || '추출 실패' });
      }
      done += 1;
      if (onProgress) {
        try { onProgress(done, total, doc.name); } catch { /* 진행률 렌더 오류는 추출을 막지 않음 */ }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, total)) }, () => worker()));
  return { notes, failures };
}
