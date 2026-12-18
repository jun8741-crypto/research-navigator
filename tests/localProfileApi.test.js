import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import handler from '../api/local-profile.js';

function mockRes() {
  return {
    statusCode: 200, body: null, headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(key, value) { this.headers[key] = value; },
  };
}

function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name]; else process.env[name] = value;
}

async function fixture(t, content = JSON.stringify({ name:'테스트 연구자', expertise:['TEM'] })) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'local-profile-'));
  const profilePath = path.join(root, 'profile.json');
  await fs.writeFile(profilePath, content, 'utf8');
  const previous = Object.fromEntries([
    'LOCAL_DEV', 'LOCAL_RESEARCH_DASHBOARD', 'LOCAL_PROFILE_PATH', 'VERCEL', 'VERCEL_ENV',
  ].map((name) => [name, process.env[name]]));
  process.env.LOCAL_DEV = '1';
  process.env.LOCAL_RESEARCH_DASHBOARD = '1';
  process.env.LOCAL_PROFILE_PATH = profilePath;
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  t.after(async () => {
    await fs.rm(root, { recursive:true, force:true });
    for (const [name, value] of Object.entries(previous)) restoreEnv(name, value);
  });
  return { profilePath };
}

test('local-profile: 게이트가 꺼져 있으면 로컬 파일 내용을 노출하지 않는다', async (t) => {
  await fixture(t, JSON.stringify({ secret:'노출 금지' }));
  delete process.env.LOCAL_RESEARCH_DASHBOARD;
  const res = mockRes();

  await handler({ method:'GET', query:{} }, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error:'not found' });
  assert.equal(JSON.stringify(res.body).includes('노출 금지'), false);
});

test('local-profile: GET이 아닌 요청은 거부한다', async (t) => {
  await fixture(t);
  const res = mockRes();

  await handler({ method:'POST', query:{} }, res);

  assert.equal(res.statusCode, 405);
  assert.deepEqual(res.body, { error:'method not allowed' });
});

test('local-profile: probe는 파일 메타데이터만 반환한다', async (t) => {
  const { profilePath } = await fixture(t);
  const resolvedPath = await fs.realpath(profilePath);
  const stat = await fs.stat(resolvedPath);
  const res = mockRes();

  await handler({ method:'GET', query:{ probe:'1' } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    available:true, path:resolvedPath, size:stat.size, updatedAt:stat.mtime.toISOString(),
  });
  assert.equal('profile' in res.body, false);
  assert.equal(res.headers['Cache-Control'], 'no-store, private, max-age=0');
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
});

test('local-profile: 유효한 profile.json을 객체로 반환한다', async (t) => {
  const profile = { name:'테스트 연구자', nested:{ field:42 } };
  const { profilePath } = await fixture(t, JSON.stringify(profile));
  const resolvedPath = await fs.realpath(profilePath);
  const stat = await fs.stat(resolvedPath);
  const res = mockRes();

  await handler({ method:'GET', query:{} }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { path:resolvedPath, updatedAt:stat.mtime.toISOString(), profile });
});

test('local-profile: 파일이 없으면 404를 반환한다', async (t) => {
  const { profilePath } = await fixture(t);
  await fs.rm(profilePath);
  const res = mockRes();

  await handler({ method:'GET', query:{} }, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error:'profile not found' });
});

test('local-profile: JSON이 아닌 파일은 422를 반환한다', async (t) => {
  await fixture(t, '{잘못된 JSON');
  const res = mockRes();

  await handler({ method:'GET', query:{} }, res);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.body, { error:'profile.json을 JSON으로 읽을 수 없습니다' });
});
