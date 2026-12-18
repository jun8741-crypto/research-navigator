const KEY = 'review_db';

function loadDB() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { reviews: {} };
  } catch {
    return { reviews: {} };
  }
}

function persist(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

// 프로필별 심사 이력과 선택된 판본을 저장해 화면 재진입 후에도 문서와 점수가 어긋나지 않게 한다.
export function saveReviewHistory(profileId, history, now, adopted) {
  const db = loadDB();
  db.reviews[profileId] = { profileId, history, updatedAt: now };
  if (adopted && typeof adopted === 'object' && !Array.isArray(adopted)) {
    db.reviews[profileId].adopted = { ...adopted };
  }
  persist(db);
}

export function getReviewHistory(profileId) {
  return loadDB().reviews[profileId] || null;
}

// 화면과 수동 보완이 같은 심사를 골라야 채택 판본의 점수·약점이 서로 어긋나지 않는다.
export function reviewFromHistoryRecord(record) {
  const history = Array.isArray(record?.history) ? record.history : [];
  const adoptedIndex = record?.adopted?.reviewIndex;
  if (Number.isInteger(adoptedIndex) && history[adoptedIndex]) return history[adoptedIndex];
  return history[history.length - 1] || null;
}
