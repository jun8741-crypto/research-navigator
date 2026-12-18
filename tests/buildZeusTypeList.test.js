import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZeusTypeList } from '../src/zeusCatalog/buildZeusTypeList.js';

test('주입된 모든 ZEUS 유형을 가나다순 마크다운 목록으로 만든다', () => {
  const markdown = buildZeusTypeList({
    byType: {
      현미경: {},
      건조기: {},
      전자식저울: {},
    },
  });

  assert.deepEqual(
    markdown.split('\n').filter(line => line.startsWith('- ')),
    ['- 건조기', '- 전자식저울', '- 현미경'],
  );
  assert.match(markdown, /3개/);
  assert.match(markdown, /글자 그대로/);
  assert.match(markdown, /지어내지/);
});

test('카탈로그가 없거나 유형이 비어 있어도 빈 목록 안내를 만든다', () => {
  for (const catalog of [null, {}, { byType: {} }]) {
    assert.doesNotThrow(() => buildZeusTypeList(catalog));
    assert.match(buildZeusTypeList(catalog), /0개/);
  }
});
