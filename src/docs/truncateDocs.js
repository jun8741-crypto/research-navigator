// 자료(docs)의 총 길이가 상한을 넘으면 비례 축소한다(함수 타임아웃 회피용).
// 입력+출력 합산이 응답시간을 결정하므로 입력도 보수적으로 잡는다.
// 순수함수: 원본 배열·객체를 변형하지 않고 새 배열을 반환한다.
export function truncateDocs(docs, maxLen) {
  const total = docs.reduce((s, d) => s + d.text.length, 0);
  const truncated = total > maxLen;
  if (!truncated) return { docs: docs.slice(), truncated: false };
  const ratio = maxLen / total;
  const out = docs.map((d) => ({ ...d, text: d.text.slice(0, Math.floor(d.text.length * ratio)) }));
  return { docs: out, truncated: true };
}
