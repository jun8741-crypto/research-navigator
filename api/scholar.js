// Semantic Scholar Graph API 프록시 (스펙 §5.1). API 키가 없으면 비인증 공유 할당량을 사용한다.
// 실패는 502 JSON — 클라이언트(searchLiterature glue)는 빈 문헌 블록으로 폴백한다(graceful).
// 업스트림 실패 시 1회만 재시도하며, 429는 Retry-After를 우선 적용한다.
import { localDevExempt } from './_localDev.js';

export const config = { maxDuration: 20 };

const S2_BASE = 'https://api.semanticscholar.org/graph/v1/paper/search';
const FIELDS = 'title,abstract,year,citationCount,url';

// 429는 잠시 뒤 재요청하라는 뜻이므로 서버 지시를 우선하고, 그 외 실패는 기존 대기를 유지한다.
function backoffMs(err) {
  if (err?.retryAfterMs != null) return err.retryAfterMs;
  return err?.status === 429 ? 1200 : 800;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

    // 인증은 선택이다. 키가 없으면 무인증 공유 풀로 동작하고,
    // SEMANTIC_SCHOLAR_API_KEY가 있으면 전용 할당량으로 옮겨간다.
    const S2_KEY = process.env.SEMANTIC_SCHOLAR_API_KEY || '';

    // 1b) 앱 키 게이트 (APP_KEY가 설정된 경우에만 강제 — Hobby 플랜은 프로덕션 별칭을
    //     강제 공개하므로, 비용이 발생하는 API를 패스코드로 잠근다)
    //     로컬은 면제 — generate.js와 같은 규칙을 쓴다.
    const appKey = localDevExempt() ? '' : (process.env.APP_KEY || '');
    if (appKey && req.headers?.['x-app-key'] !== appKey) {
      return res.status(401).json({ error: 'app key required' });
    }

    // Origin 허용목록 (ALLOWED_ORIGINS가 설정된 경우에만 강제)
    const allowed = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const origin = req.headers?.origin || '';
    if (allowed.length && !allowed.includes(origin)) {
      return res.status(403).json({ error: 'forbidden origin' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { query, limit } = body;
    if (!query || typeof query !== 'string') return res.status(400).json({ error: 'query required' });
    if (query.length > 500) return res.status(413).json({ error: 'query too large' });
    const lim = Math.max(1, Math.min(10, Number(limit) || 8));

    const url = `${S2_BASE}?query=${encodeURIComponent(query)}&limit=${lim}&fields=${FIELDS}`;

    // 시도 1회분 — 성공하면 upstream 응답을 반환, 실패(비-2xx)면 throw.
    // fetch() 자체가 던지는 예외(네트워크 오류·AbortController 타임아웃)도 호출부가 동일하게 catch한다.
    const attemptFetch = async () => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 8000); // 시도당 8초 상한(스펙 §8)
      try {
        const upstream = await fetch(url, {
          signal: ctl.signal,
          ...(S2_KEY ? { headers: { 'x-api-key': S2_KEY } } : {}),
        });
        if (!upstream.ok) {
          const err = new Error(`scholar 응답 오류 ${upstream.status}`);
          err.status = upstream.status;
          // Semantic Scholar가 사용하는 초 단위 Retry-After만 처리한다. 파싱 실패·음수는 무시한다.
          const retryAfter = upstream.headers?.get?.('retry-after');
          const ra = Number(retryAfter);
          if (retryAfter != null && Number.isFinite(ra) && ra >= 0) {
            err.retryAfterMs = Math.min(ra * 1000, 3000);
          }
          throw err;
        }
        return upstream;
      } finally {
        clearTimeout(timer);
      }
    };

    // 단일 재시도 루프 — 429는 Retry-After 또는 1200ms, 그 외 실패는 기존 800ms를 적용한다.
    // 정확히 1회만 재시도하며, 2차도 실패하면 502로 응답한다.
    let upstream;
    let lastErr;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        upstream = await attemptFetch();
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        if (attempt < 2) await new Promise((r) => setTimeout(r, backoffMs(e)));
      }
    }
    if (lastErr) {
      return res.status(502).json({ error: 'scholar 검색 실패: ' + (lastErr?.name === 'AbortError' ? 'timeout' : lastErr?.message ?? 'upstream') });
    }

    const data = await upstream.json();
    const papers = (Array.isArray(data.data) ? data.data : []).map(p => ({
      title: String(p.title ?? ''),
      abstract: String(p.abstract ?? ''),
      year: Number(p.year) || null,
      citationCount: Number(p.citationCount) || 0,
      url: String(p.url ?? ''),
    }));
    return res.status(200).json({ papers });
  } catch (e) {
    return res.status(502).json({ error: 'scholar 검색 실패: ' + (e?.name === 'AbortError' ? 'timeout' : 'upstream') });
  }
}
