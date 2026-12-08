import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../dist/app.js';
import { openDatabase } from '../dist/database.js';
import { createInvite, windowLimiter } from '../dist/auth.js';
import { discord, googleCallback, inviteCodeIn, signIn } from './fake-google.mjs';

function invite(path) {
  const db = openDatabase(path);
  try { return createInvite(db); } finally { db.close(); }
}
async function signup(app, path, email) {
  return signIn(app, email, invite(path));
}
const b64 = value => Buffer.from(value).toString('base64url');
const rejected = async (promise, reason) => assert.equal((await promise).headers.location ?? '', `/?login_error=${reason}`);

test('두 계정의 지원 건은 서로 조회·삭제할 수 없고 재시작 후에도 유지된다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-auth-'));
  const path = join(dir, 'db.sqlite');
  try {
    let app = createApp(path);
    let idA;
    try {
      const a = await signup(app, path, 'a@example.com');
      const b = await signup(app, path, 'b@example.com');
      const created = await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: { company: '가상회사', roleTitle: '프론트엔드' } });
      assert.equal(created.statusCode, 201);
      idA = created.json().id;
      assert.equal(created.json().status, '미지원');
      // 같은 공고 URL은 다시 저장해도 기존 건을 돌려준다(다른 사용자는 따로 만든다).
      const url = { company: '가상회사', roleTitle: '백엔드', postingUrl: 'https://example.com/jobs/1' };
      const first = await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: url });
      const again = await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: url });
      assert.equal(first.statusCode, 201);
      assert.equal(again.statusCode, 200);
      assert.equal(again.json().id, first.json().id);
      assert.equal((await app.inject({ method: 'DELETE', url: `/applications/${first.json().id}`, headers: { cookie: a } })).statusCode, 204);
      assert.deepEqual((await app.inject({ url: '/applications', headers: { cookie: b } })).json(), []);
      assert.equal((await app.inject({ url: `/applications/${idA}`, headers: { cookie: b } })).statusCode, 404);
      assert.equal((await app.inject({ method: 'DELETE', url: `/applications/${idA}`, headers: { cookie: b } })).statusCode, 404);
      // 본문으로 다른 사용자 ID를 보내도 받아들이지 않는다.
      assert.equal((await app.inject({ method: 'POST', url: '/applications', headers: { cookie: b }, payload: { company: 'x', roleTitle: 'y', userId: 'someone' } })).statusCode, 400);
      assert.equal((await app.inject({ url: '/applications' })).statusCode, 401);
      assert.equal((await app.inject({ url: '/applications', headers: { cookie: 'ns_session=forged' } })).statusCode, 401);
      assert.equal((await app.inject({ url: '/applications', headers: { cookie: 'ns_session=%E0%A4%A' } })).statusCode, 401);
    } finally { await app.close(); }

    app = createApp(path);
    try {
      // 가입한 뒤에는 초대 코드 없이 같은 구글 계정으로 로그인한다.
      const a = await signIn(app, 'A@example.com');
      assert.deepEqual((await app.inject({ url: '/applications', headers: { cookie: a } })).json().map(x => x.id), [idA]);
      assert.equal((await app.inject({ method: 'POST', url: '/auth/logout', headers: { cookie: a } })).statusCode, 204);
      assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: a } })).statusCode, 401);
    } finally { await app.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const cookieOf = (response, name) => [response.headers['set-cookie']].flat().map(String).find(v => v.startsWith(`${name}=`) && !v.startsWith(`${name}=;`))?.split(';')[0];

test('미등록 구글 계정은 로그인 즉시 그 계정 전용 초대 코드 요청이 운영자 Discord로 가고, 코드를 넣어야 가입한다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-invite-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    await signIn(app, 'warmup@example.com', invite(path));
    const sent = discord.messages.length;
    await assert.rejects(signIn(app, 'new@example.com'), e => e.response.headers.location === '/' && Boolean(e.pending));
    assert.equal(discord.messages.length, sent + 1);
    const message = discord.messages.at(-1);
    assert.match(message.content, /new@example\.com/);
    assert.deepEqual(message.allowed_mentions, { parse: [] });
    const code = inviteCodeIn(message);
    assert.match(code, /^[\w-]{16}$/);
    // 다시 로그인해도(앱을 닫았다 열어도) 같은 요청이 이어지고 알림을 또 보내지 않는다.
    const again = cookieOf(await googleCallback(app, 'new@example.com'), 'ns_pending');
    assert.equal(discord.messages.length, sent + 1);
    assert.deepEqual((await app.inject({ url: '/auth/pending', headers: { cookie: again } })).json(), { email: 'new@example.com', requested: true });
    assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: again } })).statusCode, 401);
    // 그 계정 전용 코드는 다른 구글 계정이 쓸 수 없다.
    const other = cookieOf(await googleCallback(app, 'other@example.com'), 'ns_pending');
    assert.equal((await app.inject({ method: 'POST', url: '/auth/invite', headers: { cookie: other }, payload: { code } })).statusCode, 403);
    assert.equal((await app.inject({ method: 'POST', url: '/auth/invite', headers: { cookie: again }, payload: { code: 'wrong-code-123' } })).statusCode, 403);
    assert.equal((await app.inject({ method: 'POST', url: '/auth/invite', payload: { code } })).statusCode, 401);
    const joined = await app.inject({ method: 'POST', url: '/auth/invite', headers: { cookie: again }, payload: { code } });
    assert.equal(joined.statusCode, 201);
    assert.equal(joined.json().email, 'new@example.com');
    assert.equal((await app.inject({ url: '/auth/pending', headers: { cookie: again } })).statusCode, 401);
    // 가입한 뒤에는 코드 없이 바로 로그인한다.
    const session = await signIn(app, 'NEW@example.com');
    assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: session } })).json().email, 'new@example.com');
    // 운영자 명령 코드는 누구나 한 번, 만료 전에만 쓴다.
    const general = invite(path);
    await signIn(app, 'c@example.com', general);
    await assert.rejects(signIn(app, 'd@example.com', general), e => e.response.statusCode === 403);
    const expired = invite(path);
    const db = new DatabaseSync(path);
    db.prepare("UPDATE invites SET expires_at = '2000-01-01T00:00:00.000Z' WHERE used_at IS NULL AND google_sub IS NULL").run();
    db.close();
    await assert.rejects(signIn(app, 'd@example.com', expired), e => e.response.statusCode === 403);
    // 확인 안 된 이메일은 거부하고, 이메일·비밀번호 로그인은 없다.
    await assert.rejects(signIn(app, 'unverified@example.com'), e => e.response.headers.location === '/?login_error=failed');
    assert.equal((await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'a@example.com', password: 'correct horse battery' } })).statusCode, 404);
    // 로그아웃하면 코드 입력 대기도 끝난다.
    const waiting = cookieOf(await googleCallback(app, 'later@example.com'), 'ns_pending');
    assert.equal((await app.inject({ method: 'POST', url: '/auth/logout', headers: { cookie: waiting } })).statusCode, 204);
    assert.equal((await app.inject({ url: '/auth/pending', headers: { cookie: waiting } })).statusCode, 401);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('Discord 알림을 보내지 못하면 요청하지 않은 것으로 두고 다음 로그인에서 다시 보낸다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-notify-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    await signIn(app, 'warmup@example.com', invite(path));
    discord.fails = true;
    const pending = cookieOf(await googleCallback(app, 'retry@example.com'), 'ns_pending');
    assert.deepEqual((await app.inject({ url: '/auth/pending', headers: { cookie: pending } })).json(), { email: 'retry@example.com', requested: false });
    discord.fails = false;
    const sent = discord.messages.length;
    const next = cookieOf(await googleCallback(app, 'retry@example.com'), 'ns_pending');
    assert.equal(discord.messages.length, sent + 1);
    assert.equal((await app.inject({ url: '/auth/pending', headers: { cookie: next } })).json().requested, true);
    const webhook = process.env.NEXTSTEP_DISCORD_WEBHOOK_URL;
    delete process.env.NEXTSTEP_DISCORD_WEBHOOK_URL;
    try {
      const none = cookieOf(await googleCallback(app, 'nowebhook@example.com'), 'ns_pending');
      assert.equal((await app.inject({ url: '/auth/pending', headers: { cookie: none } })).json().requested, false);
    } finally { process.env.NEXTSTEP_DISCORD_WEBHOOK_URL = webhook; }
  } finally { discord.fails = false; await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('구글 로그인은 state가 맞아야 하고, 기존 비밀번호 계정은 같은 이메일이어도 자동으로 연결되지 않는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-google-'));
  const path = join(dir, 'db.sqlite');
  let app = createApp(path);
  try {
    await signIn(app, 'warmup@example.com', invite(path));
    const start = await app.inject({ url: '/auth/google/start' });
    const location = new URL(start.headers.location);
    assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(location.searchParams.get('redirect_uri'), 'http://127.0.0.1:3100/api/auth/google/callback');
    const cookie = String(start.headers['set-cookie']).split(';')[0];
    await rejected(app.inject({ url: `/auth/google/callback?code=${b64('warmup@example.com')}&state=wrong`, headers: { cookie } }), 'failed');
    await rejected(app.inject({ url: `/auth/google/callback?code=${b64('warmup@example.com')}&state=${location.searchParams.get('state')}` }), 'failed');
    await app.close();
    // 비밀번호 시절(DB 버전 16) 계정: 버전 17 이행이 비밀번호 해시를 지운다. 같은 이메일의 구글 로그인은 그 계정에 붙지 않고 미등록(코드 입력 대기)이다.
    const raw = new DatabaseSync(path);
    raw.exec("INSERT INTO users (id, email, password_hash, created_at) VALUES ('old', 'old@example.com', 'scrypt$x', '2026-01-01'); PRAGMA user_version = 16; DROP TABLE pending_logins; ALTER TABLE invites DROP COLUMN google_sub; DROP INDEX users_google_sub; DROP TABLE login_codes; ALTER TABLE users DROP COLUMN google_sub;");
    raw.close();
    app = createApp(path);
    const unlinked = await signIn(app, 'old@example.com').catch(error => error);
    assert.ok(unlinked.pending, 'ns_pending 대기 쿠키를 받아야 한다');
    // 코드를 입력해도 같은 이메일 계정이 있어 가입·연결되지 않고 운영자 문의 안내를 받는다.
    const joined = await app.inject({ method: 'POST', url: '/auth/invite', headers: { cookie: unlinked.pending }, payload: { code: invite(path) } });
    assert.equal(joined.statusCode, 409);
    assert.match(joined.json().message, /자동으로 연결할 수 없습니다\. 운영자에게 문의하세요/);
    const check = new DatabaseSync(path);
    assert.deepEqual({ ...check.prepare("SELECT password_hash, google_sub FROM users WHERE id = 'old'").get() }, { password_hash: '', google_sub: null });
    check.close();
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('데스크톱 로그인 코드는 앱 주소로 넘어가 시작한 앱의 임의 값과 함께 한 번만, 2분 안에만 세션 또는 코드 입력 대기로 바뀐다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-desktop-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  const nonce = 'n'.repeat(43);
  try {
    await signIn(app, 'a@example.com', invite(path));
    const desktopCode = async email => {
      const callback = await googleCallback(app, email, 'desktop', nonce);
      assert.equal(cookieOf(callback, 'ns_session') ?? cookieOf(callback, 'ns_pending'), undefined);
      const url = new URL(callback.headers.location);
      assert.equal(url.protocol, 'nextstep:');
      return url.searchParams.get('code');
    };
    const exchange = (code, sent = nonce) => app.inject({ method: 'POST', url: '/auth/desktop/exchange', payload: sent === null ? { code } : { code, nonce: sent } });
    // 임의 값 없이 시작한 데스크톱 로그인은 코드를 만들지 않는다.
    for (const query of ['', '&desktop_nonce=short']) assert.equal((await app.inject({ url: `/auth/google/start?client=desktop${query}` })).headers.location, '/?login_error=failed');
    const code = await desktopCode('a@example.com');
    // 다른 앱(임의 값이 다르거나 없음)에서는 바꿀 수 없다.
    assert.equal((await exchange(code, 'x'.repeat(43))).statusCode, 401);
    assert.equal((await exchange(code, null)).statusCode, 400);
    const first = await exchange(code);
    assert.equal(first.statusCode, 200);
    assert.equal(first.json().email, 'a@example.com');
    assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: cookieOf(first, 'ns_session') } })).statusCode, 200);
    assert.equal((await exchange(code)).statusCode, 401);
    // 미등록 계정은 앱 창에서도 코드 입력 대기로 이어진다.
    const waiting = await exchange(await desktopCode('desk@example.com'));
    assert.equal(waiting.statusCode, 202);
    assert.deepEqual(waiting.json(), { email: 'desk@example.com', requested: true });
    assert.equal((await app.inject({ url: '/auth/pending', headers: { cookie: cookieOf(waiting, 'ns_pending') } })).json().email, 'desk@example.com');
    const late = await desktopCode('a@example.com');
    const db = new DatabaseSync(path);
    db.prepare("UPDATE login_codes SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    db.close();
    assert.equal((await exchange(late)).statusCode, 401);
    assert.equal((await exchange('short')).statusCode, 400);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('만료 세션은 거부한다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-session-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    const a = await signup(app, path, 'a@example.com');
    const db = new DatabaseSync(path);
    db.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    db.close();
    assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: a } })).statusCode, 401);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('계정 삭제는 세션·지원 건을 지우고 다른 계정에 영향이 없으며 삭제 후 자료가 되살아나지 않는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-delete-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    const a = await signup(app, path, 'a@example.com');
    const b = await signup(app, path, 'b@example.com');
    const payload = { company: '가상회사', roleTitle: '디자이너', postingUrl: 'https://example.com/1' };
    await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload });
    await app.inject({ method: 'POST', url: '/applications', headers: { cookie: b }, payload });
    const userA = (await app.inject({ url: '/auth/me', headers: { cookie: a } })).json().id;
    assert.equal((await app.inject({ method: 'DELETE', url: '/account', headers: { cookie: a } })).statusCode, 204);
    assert.equal((await app.inject({ url: '/applications', headers: { cookie: a } })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload })).statusCode, 401);
    assert.equal((await app.inject({ url: '/applications', headers: { cookie: b } })).json().length, 1);
    const db = new DatabaseSync(path);
    db.exec('PRAGMA foreign_keys = ON');
    assert.equal(db.prepare('SELECT count(*) AS n FROM applications WHERE user_id = ?').get(userA).n, 0);
    assert.equal(db.prepare('SELECT count(*) AS n FROM sessions WHERE user_id = ?').get(userA).n, 0);
    // 삭제 전에 시작된 작업이 늦게 쓰더라도 외래키가 거부한다.
    assert.throws(() => db.prepare("INSERT INTO applications (id, user_id, company, role_title, status, created_at, updated_at) VALUES ('late', ?, 'x', 'y', '미지원', 't', 't')").run(userA), /FOREIGN KEY/);
    db.close();
    assert.equal((await app.inject({ method: 'POST', url: '/applications', headers: { cookie: b }, payload: { ...payload, postingUrl: 'http://example.com' } })).statusCode, 400);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('지원 건 직접 수정은 본인 것만, 상태·열람 변경 이력을 남기고 지원하기 클릭과 무관하다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-patch-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    const a = await signup(app, path, 'a@example.com');
    const b = await signup(app, path, 'b@example.com');
    const created = (await app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: { company: '가상회사', roleTitle: 'iOS', postingUrl: 'https://example.com/1' } })).json();
    assert.equal(created.readStatus, '정보 없음');
    const patch = (cookie, payload) => app.inject({ method: 'PATCH', url: `/applications/${created.id}`, headers: { cookie }, payload });
    assert.equal((await patch(b, { status: '합격' })).statusCode, 404);
    assert.equal((await patch(a, {})).statusCode, 400);
    assert.equal((await patch(a, { status: '마감' })).statusCode, 400);
    assert.equal((await patch(a, { status: '지원 완료' })).json().status, '지원 완료');
    assert.equal((await patch(a, { readStatus: '열람', roleTitle: 'iOS 개발자' })).json().roleTitle, 'iOS 개발자');
    assert.equal((await patch(a, { status: '지원 완료', postingUrl: null })).json().postingUrl, null);
    const detail = (await app.inject({ url: `/applications/${created.id}`, headers: { cookie: a } })).json();
    assert.deepEqual(detail.events.map(e => [e.field, e.from, e.to]), [['readStatus', '정보 없음', '열람'], ['status', '미지원', '지원 완료']]);
    assert.equal((await app.inject({ url: `/applications/${created.id}`, headers: { cookie: b } })).statusCode, 404);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('자동 ON/OFF는 사용자별로 저장된다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-auto-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    const a = await signup(app, path, 'a@example.com');
    const b = await signup(app, path, 'b@example.com');
    assert.deepEqual((await app.inject({ url: '/settings/automation', headers: { cookie: a } })).json().enabled, false);
    assert.equal((await app.inject({ method: 'PUT', url: '/settings/automation', headers: { cookie: a }, payload: { enabled: 'yes' } })).statusCode, 400);
    await app.inject({ method: 'PUT', url: '/settings/automation', headers: { cookie: a }, payload: { enabled: true } });
    assert.deepEqual((await app.inject({ url: '/settings/automation', headers: { cookie: a } })).json().enabled, true);
    assert.deepEqual((await app.inject({ url: '/settings/automation', headers: { cookie: b } })).json().enabled, false);
    assert.equal((await app.inject({ url: '/settings/automation' })).statusCode, 401);
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

// 한도를 잠시 바꿔 시험하고 원래 값으로 되돌린다.
async function withEnv(values, run) {
  const prev = Object.fromEntries(Object.keys(values).map(k => [k, process.env[k]]));
  Object.assign(process.env, values);
  try { await run(); } finally { for (const [k, v] of Object.entries(prev)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
}

test('공개 로그인 경로는 IP별 한도를 넘으면 429이고, 다른 주소·로그인 상태 조회는 막지 않는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-rate-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    const session = await signIn(app, 'rate@example.com', invite(path));
    await withEnv({ NEXTSTEP_AUTH_RATE_LIMIT: '3', NEXTSTEP_AUTH_RATE_WINDOW_SEC: '600' }, async () => {
      const from = ip => ({ 'x-forwarded-for': ip });
      const post = (url, ip) => app.inject({ method: 'POST', url, headers: from(ip), payload: { code: 'x'.repeat(16) } });
      // 경로를 합산한다: 코드 입력 2번 + 시작 1번까지 통과.
      assert.equal((await post('/auth/invite', '203.0.113.5')).statusCode, 401);
      assert.equal((await post('/auth/invite', '203.0.113.5')).statusCode, 401);
      assert.equal((await app.inject({ url: '/auth/google/start', headers: from('203.0.113.5') })).statusCode, 302);
      const over = await post('/auth/desktop/exchange', '203.0.113.5');
      assert.equal(over.statusCode, 429);
      assert.ok(Number(over.headers['retry-after']) >= 1);
      // 브라우저가 앞에 꾸민 주소를 붙여도 프록시가 붙인 마지막 주소로 센다. 뒤의 loopback(웹 서버)은 건너뛴다.
      assert.equal((await post('/auth/invite', '198.51.100.9, 203.0.113.5, 127.0.0.1')).statusCode, 429);
      assert.equal((await post('/auth/invite', '198.51.100.9')).statusCode, 401);
      // 브라우저가 여는 GET은 JSON 대신 로그인 오류 화면으로 보낸다(데스크톱 앱 로그인 시작도 같다).
      await rejected(app.inject({ url: '/auth/google/start', headers: from('203.0.113.5') }), 'failed');
      await rejected(app.inject({ url: `/auth/google/start?client=desktop&desktop_nonce=${'n'.repeat(43)}`, headers: from('203.0.113.5') }), 'failed');
      await rejected(app.inject({ url: '/auth/google/callback?code=x&state=y', headers: from('203.0.113.5') }), 'failed');
      // 접속 주소가 loopback뿐이면 모두 한 키로 묶이지 않도록 세지 않는다.
      for (let i = 0; i < 5; i++) assert.equal((await post('/auth/invite', '127.0.0.1, ::1')).statusCode, 401);
      // 한도 밖 경로: 로그인 상태 조회는 계속 된다.
      assert.equal((await app.inject({ url: '/auth/me', headers: { cookie: session, ...from('203.0.113.5') } })).statusCode, 200);
    });
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('미등록 계정이 몰려도 운영자 알림은 시간당 한도까지만 보내고, 넘은 계정은 요청 안 됨으로 남는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-notify-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    await signIn(app, 'warm-notify@example.com', invite(path));
    // 앞의 가입(warm-notify)도 알림 1건을 썼으므로 한도 3 = 이후 2건.
    await withEnv({ NEXTSTEP_INVITE_NOTIFY_LIMIT: '3' }, async () => {
      const sent = discord.messages.length;
      const pendingOf = async email => {
        const callback = await googleCallback(app, email);
        return (await app.inject({ url: '/auth/pending', headers: { cookie: cookieOf(callback, 'ns_pending') } })).json();
      };
      assert.equal((await pendingOf('flood1@example.com')).requested, true);
      assert.equal((await pendingOf('flood2@example.com')).requested, true);
      for (let i = 3; i <= 6; i++) assert.equal((await pendingOf(`flood${i}@example.com`)).requested, false);
      // 이미 요청한 계정이 다시 로그인해도 알림이 늘지 않는다.
      assert.equal((await pendingOf('flood1@example.com')).requested, true);
      assert.equal(discord.messages.length, sent + 2);
    });
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('보내지 못한 운영자 알림은 시간당 한도를 쓰지 않는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-notify-fail-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  try {
    await signIn(app, 'warm-fail@example.com', invite(path));
    // 앞의 가입(warm-fail)이 알림 1건을 썼으므로 한도 2 = 이후 1건.
    await withEnv({ NEXTSTEP_INVITE_NOTIFY_LIMIT: '2' }, async () => {
      const pendingOf = async email => {
        const callback = await googleCallback(app, email);
        return (await app.inject({ url: '/auth/pending', headers: { cookie: cookieOf(callback, 'ns_pending') } })).json();
      };
      discord.fails = true;
      try {
        for (let i = 0; i < 3; i++) assert.equal((await pendingOf('outage@example.com')).requested, false);
      } finally { discord.fails = false; }
      // 웹훅이 되살아나면 바로 보낸다(실패한 3번이 남은 1건을 쓰지 않았다).
      assert.equal((await pendingOf('outage@example.com')).requested, true);
      assert.equal((await pendingOf('after@example.com')).requested, false);
    });
  } finally { await app.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('횟수 제한 키는 상한까지만 두고 오래된 것부터 지운다', () => {
  const limit = windowLimiter(3);
  for (const key of ['a', 'b', 'c', 'd']) limit(key, 1, 60_000);
  assert.deepEqual(limit.keys(), ['b', 'c', 'd']);
  // refund는 센 1번을 되돌린다: 한도 2에서 d는 이미 1번, 되돌리면 2번 더 허용.
  assert.equal(limit('d', 2, 60_000), 0);
  limit.refund('d');
  assert.equal(limit('d', 2, 60_000), 0);
  assert.ok(limit('d', 2, 60_000) > 0);
});

test('한도 환경 변수가 잘못되면 서버가 시작하지 않는다', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-limit-env-'));
  try {
    for (const [name, value] of [['NEXTSTEP_AUTH_RATE_LIMIT', '0'], ['NEXTSTEP_AUTH_RATE_WINDOW_SEC', 'abc'], ['NEXTSTEP_INVITE_NOTIFY_LIMIT', '-1']]) {
      await withEnv({ [name]: value }, async () => assert.throws(() => createApp(join(dir, 'db.sqlite')), new RegExp(name)));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
