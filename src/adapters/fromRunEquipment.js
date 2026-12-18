import { normalizeEquipmentSet } from '../equipment/equipmentSchema.js';

const CATEGORY_RULES = [
  ['software', ['소프트웨어', '프로그램', '코드', '라이브러리', '주석', '기록 관리']],
  ['compute', ['워크스테이션', '서버', 'GPU', '연산', '저장소', '백업', '클러스터']],
  ['analysis', ['TEM', 'SEM', 'XRD', 'XPS', 'EDS', 'EELS', '현미경', '분광', '영상', '측정', '분석', '검출']],
  ['synthesis', ['합성', '반응', '성장', '증착', '가스', '배기', '정제', '분산', '작업대']],
];

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function categoryOf(name, purpose) {
  const combined = `${String(name ?? '')} ${String(purpose ?? '')}`;
  for (const [category, keywords] of CATEGORY_RULES) {
    if (keywords.some(keyword => combined.includes(keyword))) return category;
  }
  return 'other';
}

function convert(raw) {
  const source = isObject(raw) ? raw : {};
  const originals = asArray(source.equipment).map(item => isObject(item) ? item : {});
  const equipment = originals.map(item => ({
    name: item.name,
    purpose: item.purpose,
    step: item.stage,
    requiredBy: item.stage,
    spec: item.minimum_specification,
    alternative: asArray(item.alternatives).map(String).join(' / '),
    priority: item.priority === 'required' ? 'essential' : 'supporting',
    category: categoryOf(item.name, item.purpose),
    zeusType: '',
  }));
  const normalized = normalizeEquipmentSet({ researchType: '', equipment });

  normalized.equipment.forEach((item, index) => {
    const original = originals[index];
    item._meta = {
      dependencies: original.dependencies,
      rationale: original.rationale,
      access_status: original.access_status,
    };
  });

  // category는 화면 정리용 분류라 유도해도 외부 사실을 주장하지 않지만, zeusType은 장비 대수 같은
  // 검증 가능한 근거를 연결하므로 추측하지 않고 CLI가 표준분류를 제공할 때까지 비워 둔다.
  normalized._meta.categoryDerived = true;
  normalized._meta.zeusUnresolved = normalized.equipment.filter(item => !item.zeusType).length;
  normalized._meta.zeusNote = 'CLI 산출물에 ZEUS 표준분류가 없어 미지정.';
  normalized._meta.resource_gaps = source.resource_gaps;
  normalized._meta.access_validation_plan = source.access_validation_plan;
  normalized._meta.unresolved_questions = source.unresolved_questions;
  return normalized;
}

export function fromRunEquipment(raw) {
  try {
    return convert(raw);
  } catch {
    // 비정상 getter 같은 JSON 바깥 입력 하나가 다른 런 산출물 적용까지 중단시키지 않게 폴백한다.
    return convert({});
  }
}
