import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zeusSearchUrl } from '../src/zeus/zeusSearchUrl.js';

const BASE = 'https://www.zeus.go.kr/search?keyword=';

test('영어 약어는 한글 정식 장비명으로 검색(ZEUS는 한글 등록)', () => {
  assert.equal(zeusSearchUrl('TEM'), BASE + encodeURIComponent('투과전자현미경'));
  assert.equal(zeusSearchUrl('XRD'), BASE + encodeURIComponent('X선 회절분석기'));
});

test('영어 풀네임 + 괄호 약어도 약어를 매핑해 한글로 검색', () => {
  assert.equal(
    zeusSearchUrl('Transmission Electron Microscopy (TEM)'),
    BASE + encodeURIComponent('투과전자현미경'),
  );
});

test('약어 + 괄호 한글병기도 한글 정식명으로 검색', () => {
  assert.equal(zeusSearchUrl('TEM (투과전자현미경)'), BASE + encodeURIComponent('투과전자현미경'));
});

test('하이픈 약어(FE-SEM·Cryo-TEM)도 정규화 매핑', () => {
  assert.equal(zeusSearchUrl('FE-SEM'), BASE + encodeURIComponent('전계방출 주사전자현미경'));
  assert.equal(zeusSearchUrl('Cryo-TEM'), BASE + encodeURIComponent('극저온 투과전자현미경'));
});

test('매핑에 없는 영어명은 원문으로 검색(폴백)', () => {
  assert.equal(zeusSearchUrl('X-ray Diffraction'), BASE + encodeURIComponent('X-ray Diffraction'));
});

test('이미 한글 장비명이면 그대로 인코딩', () => {
  assert.equal(zeusSearchUrl('투과전자현미경'), BASE + encodeURIComponent('투과전자현미경'));
});

test('매핑 없는 영어 + 괄호 한글병기는 괄호 안 한글로 검색', () => {
  assert.equal(
    zeusSearchUrl('Spark Plasma Sintering (방전플라즈마소결기)'),
    BASE + encodeURIComponent('방전플라즈마소결기'),
  );
});

test('빈/잘못된 입력은 ZEUS 메인으로 폴백', () => {
  assert.equal(zeusSearchUrl(''), 'https://www.zeus.go.kr/main');
  assert.equal(zeusSearchUrl(null), 'https://www.zeus.go.kr/main');
  assert.equal(zeusSearchUrl('   '), 'https://www.zeus.go.kr/main');
});

test('특수문자는 인코딩되어 주입 안전', () => {
  const url = zeusSearchUrl('A&B "C" <x>');
  assert.ok(!url.includes('"') && !url.includes('<'), '특수문자가 인코딩됨');
  assert.ok(url.startsWith(BASE));
});
