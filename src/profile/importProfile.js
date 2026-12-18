// 외부 도구(Claude Code 등)로 만든 프로필 JSON을 AI 콜 없이 수용하는 문(안전밸브).
// 계약: confirm 화면의 "JSON 복사" 결과와 같은 형태. 최소 검증 후 normalize 재사용.
import { normalizeProfile } from './normalize.js';
import { fromRunProfile, isRunProfile } from '../adapters/fromRunProfile.js';

export function importProfile(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'JSON 텍스트가 비어 있습니다' };
  let raw;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'JSON 형식이 아닙니다' }; }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: '객체 형태의 프로필 JSON이 필요합니다' };
  }
  // CLI 형식에는 웹앱 필수 키가 없으므로, 공통 검증보다 먼저 웹앱 계약으로 맞춰야 한다.
  if (isRunProfile(raw)) raw = fromRunProfile(raw);
  const missing = [];
  if (typeof raw.summary !== 'string' || !raw.summary.trim()) missing.push('summary');
  if (!raw.history || typeof raw.history !== 'object' || Array.isArray(raw.history)) missing.push('history');
  if (!raw.achievements || typeof raw.achievements !== 'object' || Array.isArray(raw.achievements)) missing.push('achievements');
  if (missing.length) return { ok: false, error: `필수 필드가 없습니다: ${missing.join(', ')}` };
  return { ok: true, profile: normalizeProfile(raw) };
}
