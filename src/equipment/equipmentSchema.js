import { RESEARCH_TYPES } from '../design/designSchema.js';

// 장비 카테고리 (M4 상세설계 §6, 연구유형 적응)
export const EQUIPMENT_CATEGORIES = ['synthesis', 'analysis', 'software', 'compute', 'other'];

// 장비 우선순위 (Task 10: requiredBy·priority 필드)
export const EQUIPMENT_PRIORITIES = ['essential', 'supporting'];

// 빈 장비 항목 (spec: 권장 사양, alternative: 대안 장비, requiredBy: 요구 단계, priority: 기본 supporting)
export function emptyEquipment() {
  return { name: '', category: 'other', purpose: '', step: '', spec: '', alternative: '', requiredBy: '', priority: 'supporting', zeusType: '' };
}

// 빈 장비 세트 (M4 상세설계 §4)
export function emptyEquipmentSet() {
  return { researchType: '', equipment: [], _meta: { profileId: '', ideaTitle: '' } };
}

// 장비 항목 정규화 (누락 채움, category·priority 보정)
export function normalizeEquipmentItem(raw) {
  if (typeof raw !== 'object' || raw === null) return emptyEquipment();
  const category = EQUIPMENT_CATEGORIES.includes(raw.category) ? raw.category : 'other';
  const priority = EQUIPMENT_PRIORITIES.includes(raw.priority) ? raw.priority : 'supporting';
  return {
    name: String(raw.name ?? ''),
    category,
    purpose: String(raw.purpose ?? ''),
    step: String(raw.step ?? ''),
    spec: String(raw.spec ?? ''),
    alternative: String(raw.alternative ?? ''),
    requiredBy: String(raw.requiredBy ?? ''),
    priority,
    // ZEUS 표준분류 소분류명. AI가 목록에서 고르며, 해당 없으면 빈 문자열이다.
    zeusType: String(raw.zeusType ?? '')
  };
}

// 장비 세트 정규화 (researchType 보정, equipment 정규화)
export function normalizeEquipmentSet(raw) {
  const base = emptyEquipmentSet();
  if (typeof raw !== 'object' || raw === null) return base;
  const rt = RESEARCH_TYPES.includes(raw.researchType) ? raw.researchType : '';
  return {
    researchType: rt,
    equipment: Array.isArray(raw.equipment) ? raw.equipment.map(normalizeEquipmentItem) : [],
    _meta: {
      profileId: String(raw._meta?.profileId ?? ''),
      ideaTitle: String(raw._meta?.ideaTitle ?? '')
    }
  };
}

// 장비 세트 검증
export function validateEquipmentSet(s) {
  const errors = [];
  if (typeof s !== 'object' || s === null) return { valid: false, errors: ['set must be object'] };
  if (!RESEARCH_TYPES.includes(s.researchType)) errors.push(`invalid researchType: ${s.researchType}`);
  if (!Array.isArray(s.equipment)) errors.push('equipment must be array');
  return { valid: errors.length === 0, errors };
}
