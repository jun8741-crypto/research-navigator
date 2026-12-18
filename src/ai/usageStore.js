const STORAGE_KEY = 'ai_usage_db';
const MAX_DAYS = 60;
const TOKEN_FIELDS = ['promptTokens', 'completionTokens', 'reasoningTokens', 'totalTokens'];

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function emptyTotals() {
  return {
    calls: 0,
    promptTokens: 0,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
    byModel: {},
  };
}

function emptyCounter() {
  return {
    calls: 0,
    promptTokens: 0,
    completionTokens: 0,
    reasoningTokens: 0,
    totalTokens: 0,
  };
}

function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object' || Array.isArray(usage)) return null;
  const normalized = {
    promptTokens: finiteNumber(usage.promptTokens),
    completionTokens: finiteNumber(usage.completionTokens),
    reasoningTokens: finiteNumber(usage.reasoningTokens),
    totalTokens: finiteNumber(usage.totalTokens),
  };
  if (!normalized.totalTokens) {
    normalized.totalTokens = normalized.promptTokens + normalized.completionTokens;
  }
  return TOKEN_FIELDS.some((field) => normalized[field] !== 0) ? normalized : null;
}

function addUsage(target, usage, calls = 0) {
  target.calls += finiteNumber(calls);
  for (const field of TOKEN_FIELDS) target[field] += finiteNumber(usage?.[field]);
}

function setOwn(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function normalizeTotals(value) {
  const totals = emptyTotals();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return totals;
  totals.calls = finiteNumber(value.calls);
  for (const field of TOKEN_FIELDS) totals[field] = finiteNumber(value[field]);
  if (value.byModel && typeof value.byModel === 'object' && !Array.isArray(value.byModel)) {
    for (const [model, modelValue] of Object.entries(value.byModel)) {
      const modelTotals = emptyCounter();
      modelTotals.calls = finiteNumber(modelValue?.calls);
      for (const field of TOKEN_FIELDS) modelTotals[field] = finiteNumber(modelValue?.[field]);
      setOwn(totals.byModel, model, modelTotals);
    }
  }
  return totals;
}

function load(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) || '{"days":{}}');
    if (!parsed?.days || typeof parsed.days !== 'object' || Array.isArray(parsed.days)) return { days: {} };
    const days = {};
    for (const [date, value] of Object.entries(parsed.days)) days[date] = normalizeTotals(value);
    return { days };
  } catch {
    return { days: {} };
  }
}

function save(storage, db) {
  try { storage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch { /* 저장소 차단은 AI 호출을 실패시키지 않는다. */ }
}

export function createUsageStore({ storage, today }) {
  return {
    record(rawUsage, model = '') {
      const usage = normalizeUsage(rawUsage);
      if (!usage) return;

      const db = load(storage);
      const date = today();
      const day = db.days[date] || emptyTotals();
      const modelName = typeof model === 'string' ? model : '';
      const modelTotals = Object.hasOwn(day.byModel, modelName)
        ? day.byModel[modelName]
        : emptyCounter();
      addUsage(day, usage, 1);
      addUsage(modelTotals, usage, 1);
      setOwn(day.byModel, modelName, modelTotals);
      db.days[date] = day;

      // ISO 날짜 키는 문자열 정렬과 시간 순서가 같아 별도 Date 의존성이 필요 없다.
      const recentDates = Object.keys(db.days).sort().reverse().slice(0, MAX_DAYS);
      db.days = Object.fromEntries(recentDates.map((key) => [key, db.days[key]]));
      save(storage, db);
    },

    summary() {
      const db = load(storage);
      const todayTotals = db.days[today()] || emptyTotals();
      const total = emptyTotals();
      for (const day of Object.values(db.days)) {
        addUsage(total, day, day.calls);
        for (const [model, modelValue] of Object.entries(day.byModel || {})) {
          const modelTotals = Object.hasOwn(total.byModel, model)
            ? total.byModel[model]
            : emptyCounter();
          addUsage(modelTotals, modelValue, modelValue.calls);
          setOwn(total.byModel, model, modelTotals);
        }
      }
      return { today: todayTotals, total };
    },

    reset() {
      try { storage.removeItem(STORAGE_KEY); } catch { /* 저장소 차단 상태에서도 호출 계약을 유지한다. */ }
    },
  };
}

export function formatUsageSummary(summary) {
  const todayTotal = finiteNumber(summary?.today?.totalTokens);
  if (!todayTotal) return '';
  const reasoning = finiteNumber(summary?.today?.reasoningTokens);
  const allTimeTotal = finiteNumber(summary?.total?.totalTokens);
  const format = (value) => Math.trunc(value).toLocaleString('en-US');
  return `오늘 토큰 ${format(todayTotal)} (추론 ${format(reasoning)}) · 누적 ${format(allTimeTotal)}`;
}
