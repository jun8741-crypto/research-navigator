// AI 프록시 (OpenAI) — Vercel Functions(Node.js). 키는 환경변수로만 보관하고 프론트에 노출하지 않는다.
// 보안: POST 강제 + Origin 허용목록 + 프롬프트 길이 상한 + 업스트림 격리 + 에러 메시지 일반화.
// ⚠️ 인증·IP별 rate limit·일일 토큰 예산은 공개 배포 전 보강 (M1 설계 §11).
//
// 비동기 패턴 제거 배경:
//   netlify는 동기 함수 30초 하드리밋이라 background 함수 + /tmp 저장 + 폴링(3함수)으로 우회했다.
//   Vercel은 Fluid Compute로 전 플랜 maxDuration 기본 300초 → 단일 AI 콜(~38초)을 동기로 반환할 수 있다.
//   덕분에 background·폴링·/tmp 가 전부 불필요해지고, "인스턴스별 /tmp 폴링 불일치" 문제도 소멸한다.
//   클라이언트(app.js)는 paper 9콜·plan 6콜을 순차로 호출하며 콜 단위로 진행률(N/9)을 렌더한다.

// 단일 AI 콜 실측: gpt-4.1-mini ~38초, gpt-5(reasoning)는 아이디어 프롬프트에서 ~68초까지 관찰.
// reasoning 계열은 보이지 않는 추론 시간이 길어 90초로는 계획서급 콜이 잘릴 수 있다 →
// Fluid Compute 전 플랜 한도인 300초로 상향. 런어웨이·비용은 max_completion_tokens 캡이 방어한다.
import { localDevExempt } from './_localDev.js';
import { encodeFinishNotice } from '../src/ai/streamProtocol.js';
import { extractUsage, mergeUsage } from '../src/ai/normalizeUsage.js';
import { describeUpstreamError } from '../src/ai/upstreamError.js';

export const config = { maxDuration: 300 };

const MAX_PROMPT_LEN = 400000; // 프롬프트 길이 상한 (남용 방지)
const DEFAULT_SYSTEM = '당신은 연구자 지원 분석가입니다. 지시된 JSON 스키마로만 답합니다.';

export default async function handler(req, res) {
  try {
    // 1) POST만 허용
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'method not allowed' });
    }

    // 1b) 앱 키 게이트 (APP_KEY가 설정된 경우에만 강제 — Hobby 플랜은 프로덕션 별칭을
    //     강제 공개하므로, 비용이 발생하는 API를 패스코드로 잠근다)
    //     로컬은 면제한다. `vercel dev`가 링크된 프로젝트의 env를 끌어와 APP_KEY가 같이
    //     딸려오는데, 이 게이트가 막으려는 것은 공개 배포지 개발자 노트북이 아니다.
    const appKey = localDevExempt() ? '' : (process.env.APP_KEY || '');
    if (appKey && req.headers?.['x-app-key'] !== appKey) {
      return res.status(401).json({ error: 'app key required' });
    }

    // 2) Origin 허용목록 (ALLOWED_ORIGINS가 설정된 경우에만 강제)
    const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const origin = req.headers?.origin || '';
    if (allowed.length && !allowed.includes(origin)) {
      return res.status(403).json({ error: 'forbidden origin' });
    }

    // 3) 입력 검증 + 길이 상한 (prompt 필수, system 선택)
    //    Vercel은 application/json 본문을 자동 파싱하지만, 문자열로 오는 경우까지 방어한다.
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { prompt, system } = body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt required' });
    }
    if (system != null && typeof system !== 'string') {
      return res.status(400).json({ error: 'system must be string' });
    }
    if ((prompt.length + (system?.length || 0)) > MAX_PROMPT_LEN) {
      return res.status(413).json({ error: 'prompt too large' });
    }

    // 3b) 모델 티어·생성 파라미터 오버라이드 (허용목록 검증 — 남용 차단, 스펙 §4.1)
    //     구체 모델명은 env로만: 클라이언트는 티어 별칭(mini/main/review)만 안다.
    const { tier, temperature, maxTokens } = body;
    const TIER_ENV = { mini: 'AI_MODEL_MINI', main: 'AI_MODEL_MAIN', review: 'AI_MODEL_REVIEW', profile: 'AI_MODEL_PROFILE' };
    if (tier != null && !(typeof tier === 'string' && Object.hasOwn(TIER_ENV, tier))) {
      return res.status(400).json({ error: 'invalid tier' });
    }
    if (temperature != null && (typeof temperature !== 'number' || !Number.isFinite(temperature))) {
      return res.status(400).json({ error: 'temperature must be number' });
    }
    if (maxTokens != null && (typeof maxTokens !== 'number' || !Number.isFinite(maxTokens))) {
      return res.status(400).json({ error: 'maxTokens must be number' });
    }
    // profile tier는 전용 env가 없으면 MAIN으로 폴백 — "프로필만 다른 모델" 스위치를
    // 다른 단계(아이디어·계획서=main)에 부작용 없이 제공한다.
    const resolved = (tier && process.env[TIER_ENV[tier]])
      || (tier === 'profile' && process.env.AI_MODEL_MAIN)
      || process.env.AI_MODEL || 'gpt-4.1-mini';
    // provider 분기: env 모델값의 'anthropic:' 접두사 → Anthropic Messages API 라우팅 (스펙 §5)
    const isAnthropic = resolved.startsWith('anthropic:');
    const model = isAnthropic ? resolved.slice('anthropic:'.length) : resolved;
    const temp = temperature != null ? Math.max(0, Math.min(1, temperature)) : 0.3;
    const maxTok = maxTokens != null ? Math.max(1, Math.min(8000, Math.round(maxTokens))) : 4000;

    // reasoning 계열(gpt-5*, o1/o3/o4*)은 max_tokens·temperature를 지원하지 않는다
    // (max_completion_tokens 필수, temperature는 기본값 고정) — 실측 2026-07-10.
    // 주의: reasoning_tokens는 보이지 않는 예산으로 먼저 차감되어 content 예산을 잠식한다.
    // 실측: 아이디어 프롬프트에서 reasoning_tokens 2,400+ (예산 4000의 61%).
    // content 예산을 실질적으로 보장하기 위해 요청 예산의 3배(상한 24000)로 설정한다.
    const isReasoning = /^(gpt-5|o\d)/.test(model);

    // 4) 업스트림 호출 (스트리밍) — provider별 요청 형식 분기
    let upstream;
    if (isAnthropic) {
      if (!process.env.ANTHROPIC_API_KEY) {
        return res.status(502).json({ error: 'Anthropic 모델이 설정되었지만 ANTHROPIC_API_KEY가 없습니다' });
      }
      upstream = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          // adaptive thinking의 사고 토큰은 max_tokens 예산에서 차감된다(gpt-5 reasoning_tokens와
          // 동일 계열의 함정) → OpenAI reasoning과 같은 3배 확장(상한 24000).
          max_tokens: Math.min(maxTok * 3, 24000),
          // temperature 미전송: Claude Opus 4.8은 temperature 파라미터를 400으로 거부한다.
          thinking: { type: 'adaptive' },
          stream: true,
          system: system || DEFAULT_SYSTEM,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
    } else {
      upstream = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.AI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          ...(isReasoning
            ? { max_completion_tokens: Math.min(maxTok * 3, 24000) }
            : { max_tokens: maxTok, temperature: temp }),
          stream: true,
          stream_options: { include_usage: true },
          messages: [
            { role: 'system', content: system || DEFAULT_SYSTEM },
            { role: 'user', content: prompt },
          ],
        }),
      });
    }

    // 5) 업스트림 비-2xx → 스트림 시작 전에 502 JSON (에러는 항상 JSON)
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      const described = describeUpstreamError(upstream.status, detail);
      console.error('AI API 오류:', isAnthropic ? 'anthropic' : 'openai', upstream.status, described.code, detail);
      return res.status(502).json({ error: described.message });
    }

    // 6) SSE를 읽어 delta.content만 plain-text로 흘린다(클라는 SSE 파싱 불필요)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    // 종료 사유를 잡아 둔다. 예산 초과로 잘린 응답(length/max_tokens)은 본문이 중간에서
    // 끊겨 클라이언트 JSON 파서가 실패하는데, delta만 흘리면 정상 종료와 구별할 수 없다.
    // 본문 delta는 그대로 흘리고, 비정상 종료 사유만 스트림 끝의 프로토콜 통지로 전달한다.
    let finishReason = null;
    let usage = null;
    let charsOut = 0;
    const handleSseLine = (line) => {
      const t = line.trim();
      if (!t.startsWith('data:')) return;
      const data = t.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const json = JSON.parse(data);
        const delta = isAnthropic
          ? (json.type === 'content_block_delta' && json.delta?.type === 'text_delta' ? json.delta.text : null)
          : json.choices?.[0]?.delta?.content;
        const reason = isAnthropic
          ? (json.type === 'message_delta' ? json.delta?.stop_reason : null)
          : json.choices?.[0]?.finish_reason;
        usage = mergeUsage(usage, extractUsage(json, isAnthropic));
        if (reason) finishReason = reason;
        if (delta) { charsOut += delta.length; res.write(delta); }
      } catch { /* 부분/비-JSON 라인은 무시 */ }
    };
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? ''; // 마지막 미완성 라인 보존
      for (const line of lines) handleSseLine(line);
    }
    buffer += decoder.decode();
    if (buffer) handleSseLine(buffer);
    // 정상 종료는 openai 'stop' / anthropic 'end_turn'. 그 외는 잘림을 의심할 근거다.
    const cleanStop = finishReason === 'stop' || finishReason === 'end_turn';
    if (usage) {
      console.info('[generate] usage', JSON.stringify({ model, ...usage }));
    }
    if (!cleanStop) {
      console.warn('[generate] 비정상 종료', JSON.stringify({
        model, finishReason, charsOut, maxTok, isReasoning,
      }));
      // 종료 사유를 본문 끝에 덧붙여 클라이언트가 잘림을 인지할 수 있게 한다.
      // 헤더는 이미 나갔고 finishReason은 스트림이 끝난 뒤에야 확정되므로 본문 채널을 쓴다.
    }
    if (!cleanStop || usage) {
      const noticeUsage = usage ? { ...usage, model } : null;
      res.write(encodeFinishNotice(cleanStop ? null : finishReason, noticeUsage));
    }
    return res.end();
  } catch (e) {
    console.error('generate 처리 오류:', e);
    return res.status(500).json({ error: 'internal error: ' + (e?.message || 'unknown') });
  }
}
