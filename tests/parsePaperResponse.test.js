import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePaperResponse } from '../src/m6/parsePaperResponse.js';

// 9개 배열: 0~6 산문, 7 참고문헌 JSON, 8 초록 JSON
const full = [
  '본 연구의 배경이다.',
  '주 연구질문은 다음과 같다.',
  '선행연구 (Kim, 2020)를 검토한다.',
  '연구 방법을 서술한다.',
  '기대 결과를 제시한다.',
  '기대 효과와 한계를 논의한다.',
  '핵심 기여는 다음과 같다.',
  '{"references":[{"citation":"Hong, G. (2020). 유기 반도체 박막 합성. Nano.","uncertain":false},{"citation":"Lee (2019). TiO2.","uncertain":true}]}',
  '{"body":"본 연구는 ~를 제안한다.","keywords":["유기 반도체","TEM","합성","결함 분석","제안서"]}',
];

test('9배열을 섹션·참고문헌·초록으로 매핑', () => {
  const { paper, ok } = parsePaperResponse(full);
  assert.equal(ok, true);
  assert.equal(paper.sections.intro.body, '본 연구의 배경이다.');
  assert.equal(paper.sections.conclusion.body, '핵심 기여는 다음과 같다.');
  assert.equal(paper.sections.abstract.body, '본 연구는 ~를 제안한다.');
  assert.deepEqual(paper.keywords, ['유기 반도체', 'TEM', '합성', '결함 분석', '제안서']);
});

test('참고문헌: scholarUrl 계산 + uncertain 보존', () => {
  const { paper } = parsePaperResponse(full);
  assert.equal(paper.references.length, 2);
  assert.ok(paper.references[0].scholarUrl.startsWith('https://scholar.google.com/scholar?q='));
  assert.ok(paper.references[0].scholarUrl.includes(encodeURIComponent('Hong, G. (2020). 유기 반도체 박막 합성. Nano.')));
  assert.equal(paper.references[1].uncertain, true);
});

test('참고문헌 코드펜스 ```json 벗겨 파싱', () => {
  const arr = [...full];
  arr[7] = '```json\n{"references":[{"citation":"A (2021)."}]}\n```';
  const { paper } = parsePaperResponse(arr);
  assert.equal(paper.references.length, 1);
  assert.equal(paper.references[0].uncertain, false);
});

test('부분 배열(3개)도 ok=true, 나머지 섹션 빈 본문', () => {
  const { paper, ok } = parsePaperResponse(['서론만', '', '']);
  assert.equal(ok, true);
  assert.equal(paper.sections.intro.body, '서론만');
  assert.equal(paper.sections.method.body, '');
  assert.equal(paper.references.length, 0);
});

test('전부 비면 ok=false', () => {
  assert.equal(parsePaperResponse(['', '', '', '', '', '', '', '', '']).ok, false);
  assert.equal(parsePaperResponse([]).ok, false);
});

test('초록이 산문(JSON 아님)이면 body로 폴백', () => {
  const arr = [...full];
  arr[8] = '초록 산문 본문이다.';
  const { paper } = parsePaperResponse(arr);
  assert.equal(paper.sections.abstract.body, '초록 산문 본문이다.');
});
