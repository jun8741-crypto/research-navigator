import { normalizeDesign } from '../design/designSchema.js';

const RUN_EXTRA_KEYS = [
  'research_type',
  'research_question',
  'hypothesis',
  'objectives',
  'variables',
  'controls',
  'samples',
  'protocol',
  'measurements',
  'analysis_plan',
  'milestones',
  'risks',
  'fallback_paths',
];

const SAMPLE_KEYS = [
  'unit_hierarchy',
  'independent_batches',
  'time_stages',
  'sample_size',
  'field_selection',
  'inclusion',
  'exclusion',
  'exclusion_rule',
];

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function text(value) {
  return value == null ? '' : String(value);
}

function researchTypeOf(researchType) {
  const combined = `${text(researchType.type)} ${text(researchType.design)}`.toLowerCase();
  if (['리뷰', '문헌', '고찰', 'review'].some(keyword => combined.includes(keyword))) return 'review';
  if (['이론', 'theoretical', '해석적'].some(keyword => combined.includes(keyword))) return 'theoretical';
  if (['계산', '시뮬레이션', '모델링', 'computational', 'in silico'].some(keyword => combined.includes(keyword))) {
    return 'computational';
  }
  return 'experimental';
}

function readable(value) {
  if (Array.isArray(value)) return value.map(text).join(', ');
  if (isObject(value)) {
    try { return JSON.stringify(value); } catch { return text(value); }
  }
  return text(value);
}

function sampleLines(samples) {
  if (!isObject(samples)) return '';
  return SAMPLE_KEYS
    .filter(key => Object.prototype.hasOwnProperty.call(samples, key))
    .map(key => `${key}: ${readable(samples[key])}`)
    .join('\n');
}

function measurementLine(raw) {
  const item = isObject(raw) ? raw : {};
  return `${text(item.id)} ${text(item.name)}: ${text(item.method)} (품질확인: ${text(item.quality_check)})`.trim();
}

function analysisLine(raw) {
  const item = isObject(raw) ? raw : {};
  return `${text(item.id)} ${text(item.analysis)}: ${asArray(item.methods).map(text).join(', ')}`.trim();
}

function protocolStep(raw) {
  const item = isObject(raw) ? raw : {};
  return `${text(item.id)} ${text(item.step)}`.trim();
}

function controlLine(raw) {
  const item = isObject(raw) ? raw : {};
  return `${text(item.id)} ${text(item.type)}: ${text(item.description)}`.trim();
}

function runExtrasOf(source) {
  return Object.fromEntries(
    RUN_EXTRA_KEYS
      .filter(key => Object.prototype.hasOwnProperty.call(source, key))
      .map(key => [key, source[key]]),
  );
}

function convert(raw) {
  const source = isObject(raw) ? raw : {};
  const researchType = isObject(source.research_type) ? source.research_type : {};
  const hypothesis = isObject(source.hypothesis) ? source.hypothesis : {};
  const measurements = asArray(source.measurements);
  const milestones = asArray(source.milestones);
  const decisionGates = milestones
    .map(item => isObject(item) ? text(item.decision_gate) : '')
    .filter(Boolean);

  const design = normalizeDesign({
    researchType: researchTypeOf(researchType),
    hypotheses: [hypothesis.primary, hypothesis.secondary].map(text).filter(Boolean),
    method: {
      design: researchType.design,
      sample: sampleLines(source.samples),
      dataCollection: measurements.map(measurementLine).join('\n'),
      analysis: asArray(source.analysis_plan).map(analysisLine).join('\n'),
      ethics: '',
    },
    protocol: {
      steps: asArray(source.protocol).map(protocolStep),
      controls: asArray(source.controls).map(controlLine).join('\n'),
      metrics: measurements
        .map(item => isObject(item) ? text(item.name) : '')
        .filter(Boolean)
        .join(' · '),
      validationAnchor: decisionGates.length
        ? decisionGates.join('\n')
        : text(hypothesis.interpretation_limit),
    },
  });

  // 자유 서술을 네 유형으로 접은 판정과 화면 요약은 원문을 대체할 수 없으므로 함께 보존한다.
  design._meta.researchTypeOriginal = text(researchType.type);
  design._meta.missingFields = ['ethics'];
  design._meta.runExtras = runExtrasOf(source);
  return design;
}

export function fromRunDesign(raw) {
  try {
    return convert(raw);
  } catch {
    // 비정상 getter 등 JSON 바깥 입력도 임포트 루프 전체를 중단시키지 않게 안전한 설계로 폴백한다.
    return convert({});
  }
}
