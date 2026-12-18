import { emptyProfile } from '../profile/schema.js';

const KEY = 'profile_db';

// localStorage 또는 메모리 저장소에서 DB 로드
export function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { activeId: null, profiles: {} };
  } catch {
    return { activeId: null, profiles: {} };
  }
}

// DB를 localStorage에 저장
function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 새 프로필 생성. now = 시간 주입(테스트 재현성)
export function createProfile(name, now) {
  const db = loadDB();
  const id = 'u_' + now;
  db.profiles[id] = {
    id,
    createdAt: now,
    updatedAt: now,
    name: name || '새 프로필',
    uploadedFiles: [],
    profile: emptyProfile(),
    confirmed: false
  };
  db.activeId = id;
  persist(db);
  return id;
}

// 프로필 부분 갱신 + updatedAt 갱신
export function saveProfile(id, patch, now) {
  const db = loadDB();
  if (!db.profiles[id]) return false;
  db.profiles[id] = { ...db.profiles[id], ...patch, updatedAt: now };
  persist(db);
  return true;
}

// 활성 프로필 반환
export function getActive() {
  const db = loadDB();
  return db.activeId ? db.profiles[db.activeId] : null;
}

// 활성 프로필 전환
export function setActive(id) {
  const db = loadDB();
  if (db.profiles[id]) {
    db.activeId = id;
    persist(db);
  }
}
