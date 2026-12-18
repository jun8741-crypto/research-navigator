import { reviewAgent } from '../agents/reviewAgent.js';
import { domainReviewAgent } from '../agents/domainReviewAgent.js';
import { reviseAgent } from '../agents/reviseAgent.js';
import { mergeReviews, labeledWeaknesses } from './mergeReviews.js';
import { decideRevision, scoreTrend } from './reviewLoop.js';
import { LOOP_CONFIG } from './rubric.js';
import { acceptRevision, softLimit } from './acceptRevision.js';
import { pickBestVersion } from './pickBestVersion.js';

function copyPlan(plan) {
  const source = plan && typeof plan === 'object' && !Array.isArray(plan) ? plan : {};
  const sourceSections = source.sections && typeof source.sections === 'object' && !Array.isArray(source.sections)
    ? source.sections
    : {};
  const sections = {};
  for (const [key, section] of Object.entries(sourceSections)) {
    sections[key] = section && typeof section === 'object' && !Array.isArray(section)
      ? { ...section }
      : section;
  }
  return {
    ...source,
    sections,
    _meta: source._meta && typeof source._meta === 'object' && !Array.isArray(source._meta)
      ? { ...source._meta }
      : source._meta,
  };
}

async function callSafely(runner, prompt, system) {
  try {
    const text = await runner(prompt, system);
    return { text, failed: false };
  } catch {
    // 실행 환경의 실패가 순수 정책 루프까지 전파되면 실행기 주입의 이점이 사라진다.
    return { text: '', failed: true };
  }
}

function resultOf(history, plan, iterations, stopReason) {
  return { history, plan, iterations, stopReason, trend: scoreTrend(history) };
}

export async function runReviewLoop({ plan, runAgents, config = LOOP_CONFIG, inventory = '' }) {
  const currentPlan = copyPlan(plan);
  const history = [];
  // 직전 판본을 기준으로 삼으면 허용 배수가 회차마다 복리로 늘어나므로 진입 시점에 고정한다.
  const baselineLengths = {};
  for (const [key, section] of Object.entries(currentPlan.sections ?? {})) {
    baselineLengths[key] = typeof section?.body === 'string' ? section.body.length : 0;
  }
  // 개선이 점수를 떨어뜨렸을 때 되돌릴 수 있도록 심사받은 판본만 보관한다.
  const versions = [];
  let iterations = 0;
  let stopReason = '';

  for (let iteration = 1; iteration <= config.maxIter; iteration += 1) {
    iterations = iteration;
    let reviewPrompt;
    let domainPrompt;
    try {
      reviewPrompt = reviewAgent.buildPrompt(currentPlan, inventory);
      domainPrompt = domainReviewAgent.buildPrompt('plan', { plan: currentPlan });
    } catch {
      stopReason = '심사 프롬프트를 만들 수 없어 종료했다.';
      break;
    }

    // 두 Promise를 같은 시점에 만든 뒤 함께 기다려야 CLI에서도 두 프로세스가 실제로 겹친다.
    const [reviewCall, domainCall] = await Promise.all([
      callSafely(runAgents?.review, reviewPrompt, reviewAgent.systemPrompt),
      callSafely(runAgents?.domainReview, domainPrompt, domainReviewAgent.systemPrompt),
    ]);

    const nrfParsed = reviewAgent.parse(reviewCall.text);
    if (reviewCall.failed || !nrfParsed.ok) {
      stopReason = reviewCall.failed
        ? '형식 심사 실행에 실패해 루프를 종료했다.'
        : '형식 심사 응답을 해석할 수 없어 루프를 종료했다.';
      break;
    }

    const domainParsed = domainReviewAgent.parse('plan', domainCall.text);
    const domainOk = !domainCall.failed && domainParsed.ok;
    const domainResult = domainOk ? domainParsed.result : null;
    const merged = mergeReviews(nrfParsed.review, domainResult);
    merged._meta = { ...merged._meta, iteration };
    merged.domainReviewFailed = !domainOk;
    merged.domainReviewError = domainOk
      ? ''
      : domainCall.failed ? '도메인 심사 실행 실패' : '도메인 심사 응답 파싱 실패';
    history.push(merged);
    // 현재 계획이 방금 심사받은 판본이므로 개선 적용 전에 스냅샷을 남겨야 점수와 문서가 일치한다.
    versions.push({ total: merged.total, plan: copyPlan(currentPlan), reviewIndex: history.length - 1 });

    const decision = decideRevision(merged, iteration, config);
    if (decision.done) {
      stopReason = decision.reason;
      break;
    }

    for (const sectionKey of decision.sectionsToRevise) {
      const section = currentPlan.sections?.[sectionKey];
      if (!section || typeof section !== 'object' || Array.isArray(section)) continue;
      const prompt = reviseAgent.buildPrompt({
        sectionKey,
        heading: section.heading || sectionKey,
        body: section.body || '',
        flag: merged.sectionFlags?.[sectionKey],
        weaknesses: labeledWeaknesses(nrfParsed.review, domainResult, sectionKey),
        ctx: {},
        maxChars: softLimit(baselineLengths[sectionKey]),
      });
      const revised = await callSafely(runAgents?.revise, prompt, reviseAgent.systemPrompt);
      if (revised.failed) continue;
      const verdict = acceptRevision({
        baselineLength: baselineLengths[sectionKey],
        currentBody: currentPlan.sections[sectionKey].body || '',
        revisedBody: revised.text,
      });
      currentPlan.sections[sectionKey].body = verdict.body;
    }
  }

  if (!stopReason) stopReason = '실행할 심사 회차가 없어 종료했다.';
  // 최고점 판본을 최종본으로 삼아 루프가 원본보다 나쁜 결과물을 내놓지 못하게 한다.
  const best = pickBestVersion(versions);
  const finalPlan = best ? best.plan : currentPlan;
  if (best) {
    const maxTotalOf = history[best.reviewIndex]?.maxTotal ?? 0;
    stopReason += ` — ${best.reviewIndex + 1}회차 판본을 채택했다(${best.total}/${maxTotalOf}점)`;
  }
  return {
    ...resultOf(history, finalPlan, iterations, stopReason),
    adopted: best ? { iteration: best.reviewIndex + 1, total: best.total } : null,
  };
}
