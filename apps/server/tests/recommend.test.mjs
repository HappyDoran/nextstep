import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../dist/app.js';
import { openDatabase } from '../dist/database.js';
import { createInvite } from '../dist/auth.js';
import { signIn } from './fake-google.mjs';
import { runNext, claim, recoverExpired, startWorker } from '../dist/recommend/jobs.js';
import { createHandler, isNotHiring, parsePostingLink, recheckVisible } from '../dist/recommend/pipeline.js';

// 출처·AI를 가짜로 바꿔 작업·저장·격리 규칙만 확인한다(실제 수집·AI 검증이 아님).
const posting = (source, sourceId, title, body = '필수: React 3년') => ({ source, sourceId, url: `https://example.com/${source}/${sourceId}`, title, company: '가상회사', deadline: '2099-01-01T00:00:00+09:00', alwaysHire: false, location: '서울', remote: false, careers: [], companyType: null, employeeCount: null, externalApplyUrl: null, body, bodyFailure: null });
function fakeDeps(calls) {
  return {
    collect: {
      jobkorea: async family => { calls.push(`jobkorea:${family}`); return { postings: [posting('jobkorea', '1', '프론트엔드 개발자')], failures: [] }; },
      saramin: async family => { calls.push(`saramin:${family}`); return { postings: [posting('saramin', '2', '프론트엔드')], failures: [{ source: 'saramin', id: '9', code: 'blocked' }] }; },
      wanted: async () => ({ postings: [], failures: [] }),
      // 점핏 공고 ID는 사람인 공고 번호와 같아 사람인으로 이미 받은 공고는 다시 저장하지 않는다.
      jumpit: async family => { calls.push(`jumpit:${family}`); return { postings: [posting('jumpit', '2', '점핏 중복 공고')], failures: [] }; },
    },
    fetchOne: { saramin: async id => posting('saramin', id, '링크'), jobkorea: async () => ({ source: 'jobkorea', code: 'not_found' }), wanted: async id => posting('wanted', id, '링크 공고')},
    extract: async p => { calls.push(`extract:${p.title}`); return { jobFamilies: ['프론트엔드'], required: [{ text: 'React 실무 3년', type: 'skill', keys: ['React'], years: 3, practical: true }], preferred: [], remote: '없음', portfolioRequired: false, employmentTypes: ['정규직'] }; },
    // 지원자 사실 추출은 갱신 작업당 한 번이며, 공고 원문이 아니라 서류만 받는다.
    candidate: async text => { calls.push('candidate'); assert.equal(text.includes('필수: React'), false); return { careers: [{ family: '프론트엔드', months: 36, stack: ['React'] }], skills: ['React'], experiences: [], roles: [], education: '대졸' }; },
  };
}
async function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'nextstep-rec-'));
  const path = join(dir, 'db.sqlite');
  const app = createApp(path);
  const signup = async email => {
    const db = openDatabase(path); const inviteCode = createInvite(db); db.close();
    const cookie = (await signIn(app, email, inviteCode));
    await app.inject({ method: 'PUT', url: '/documents/resume', headers: { cookie, 'content-type': 'application/pdf', 'x-filename': 'r.pdf' }, payload: readFileSync(new URL('./fixtures/resume-text.pdf', import.meta.url)) });
    await app.inject({ method: 'PUT', url: '/profile', headers: { cookie }, payload: { jobFamilies: ['프론트엔드'], experiences: [{ jobFamily: '프론트엔드', years: 3 }], regions: ['서울'], remoteOk: true, employmentTypes: ['정규직'], skills: ['React'], summary: '' } });
    return cookie;
  };
  return { dir, path, app, signup, done: async () => { await app.close(); rmSync(dir, { recursive: true, force: true }); } };
}

test('갱신 작업: 세 출처를 수집하고 원문 없이 조건·판정을 저장하며 중복 작업을 합친다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const first = (await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } })).json();
    const again = (await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } })).json();
    assert.equal(first.id, again.id);
    assert.equal(first.status, '대기');
    const db = openDatabase(s.path);
    const calls = [];
    // 실행 중에는 진행(끝낸 출처 묶음 수·전체·받은 공고·남은 시간 어림)을 result에 적는다.
    const seen = [];
    const deps = fakeDeps(calls);
    const jobkorea = deps.collect.jobkorea;
    deps.collect.jobkorea = async (...args) => { seen.push(JSON.parse(db.prepare('SELECT result FROM jobs WHERE id = ?').get(first.id).result).progress); return jobkorea(...args); };
    try {
      assert.equal(await runNext(db, createHandler(db, deps)), true);
      assert.equal(await runNext(db, createHandler(db, fakeDeps(calls))), false);
    } finally { db.close(); }
    assert.equal(seen[0].done, 1);
    assert.equal(seen[0].total, 4, '직무 1개 × 출처 4곳');
    assert.equal(typeof seen[0].etaSeconds, 'number');
    // 출처는 순서대로 수집하고, 판정 순서는 확인 시각이 같으면 정해지지 않는다.
    assert.deepEqual(calls, ['saramin:프론트엔드', 'extract:프론트엔드', 'jobkorea:프론트엔드', 'extract:프론트엔드 개발자', 'jumpit:프론트엔드', 'candidate']);
    const job = (await s.app.inject({ url: `/jobs/${first.id}`, headers: { cookie: a } })).json();
    // 가짜 사람인이 상세 한 건 실패를 돌려주므로 일부 실패다.
    assert.equal(job.status, '일부 실패');
    const list = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json();
    assert.deepEqual(list.items.map(i => i.source).sort(), ['jobkorea', 'saramin']);
    assert.equal(list.items[0].classification, '기본');
    assert.equal(list.items[0].postingStatus, '모집중');
    assert.equal(list.items[0].companyType, null);
    assert.equal(list.lastJob.id, first.id);
    // 데스크톱 알림용 마지막 갱신: 끝난 작업과 그 작업이 판정한 기본·도전 건수, 다른 사용자는 자기 것만.
    const latest = (await s.app.inject({ url: '/jobs/latest', headers: { cookie: a } })).json();
    assert.equal(latest.job.id, first.id);
    assert.deepEqual(latest.counts, { basic: list.items.filter(i => i.classification === '기본').length, challenge: list.items.filter(i => i.classification === '도전').length });
    const other = await s.signup('latest-other@example.com');
    assert.deepEqual((await s.app.inject({ url: '/jobs/latest', headers: { cookie: other } })).json(), { job: null, counts: null, overview: null });
    assert.equal((await s.app.inject({ url: '/jobs/latest' })).statusCode, 401);
    // 연결 상태: 출처는 마지막 갱신의 실패로(가짜 사람인 상세 실패), AI는 닿지 않는 주소면 연결 실패, 메일은 연결 전.
    process.env.NEXTSTEP_OLLAMA_URL = 'http://127.0.0.1:9';
    const conn = (await s.app.inject({ url: '/settings/connections', headers: { cookie: a } })).json();
    delete process.env.NEXTSTEP_OLLAMA_URL;
    assert.equal(conn.ai.status, '연결 실패');
    assert.equal(conn.mail, null);
    // 가짜 사람인은 공고를 받은 뒤 상세 한 건만 실패하므로 일부 실패다.
    const saramin = conn.sources.find(x => x.source === 'saramin');
    assert.equal(saramin.status, '일부 실패');
    assert.ok(saramin.collected > 0);
    assert.equal(Object.values(saramin.failures).reduce((a, b) => a + b, 0), 1);
    assert.equal(conn.sources.find(x => x.source === 'jobkorea').status, '정상');
    assert.deepEqual((await s.app.inject({ url: '/settings/connections', headers: { cookie: other } })).json().sources.map(x => x.status), ['확인 전', '확인 전', '확인 전', '확인 전']);
    assert.equal((await s.app.inject({ url: '/settings/connections' })).statusCode, 401);
    // 모든 출처가 막혀 갱신이 실패(collect_failed)해도 출처별 실패로 보인다(확인 전이 아니다).
    const blockedDb = new DatabaseSync(s.path);
    const otherId = blockedDb.prepare('SELECT id FROM users WHERE email = ?').get('latest-other@example.com').id;
    blockedDb.prepare("INSERT INTO jobs (id, user_id, kind, status, error_code, result, created_at, finished_at) VALUES ('blocked-all', ?, 'refresh', '실패', 'collect_failed', ?, ?, ?)")
      .run(otherId, JSON.stringify({ sourceFailures: ['saramin:blocked'], sourceCollected: { saramin: 0 } }), new Date().toISOString(), new Date().toISOString());
    blockedDb.close();
    assert.equal((await s.app.inject({ url: '/settings/connections', headers: { cookie: other } })).json().sources.find(x => x.source === 'saramin').status, '실패');
    const raw = new DatabaseSync(s.path);
    assert.equal(JSON.stringify(raw.prepare('SELECT * FROM postings').all()).includes('필수: React 3년'), false);
    raw.close();
  } finally { await s.done(); }
});

test('수집한 공고는 갱신한 사용자 자료로만 저장되고 다른 사용자와 공유하지 않는다. 판정 기준이 같으면 다시 판정하지 않는다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const b = await s.signup('b@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const calls = [];
    let db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps(calls))); } finally { db.close(); }
    let list = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json();
    assert.equal(list.items.length, 2);
    assert.equal(list.lastJob.status, '일부 실패');
    // B는 A가 모은 공고를 받지 않고, 자기 갱신에서 따로 수집·저장한다.
    assert.deepEqual((await s.app.inject({ url: '/recommendations', headers: { cookie: b } })).json().items, []);
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: b } });
    const callsB = [];
    db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps(callsB))); } finally { db.close(); }
    assert.ok(callsB.includes('jobkorea:프론트엔드') && callsB.includes('extract:프론트엔드 개발자'));
    const raw = new DatabaseSync(s.path);
    assert.equal(raw.prepare('SELECT count(*) n FROM postings').get().n, 4);
    assert.equal(raw.prepare('SELECT count(DISTINCT owner_user_id) n FROM postings').get().n, 2);
    raw.close();
    // 같은 기준으로 다시 실행하면 지원자 추출(AI 호출)도 다시 하지 않는다.
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const again = [];
    db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps(again))); } finally { db.close(); }
    assert.equal(again.filter(c => c === 'candidate').length, 0);
  } finally { await s.done(); }
});

test('링크 판정은 그 사용자 전용이고, 숨김·작업 조회는 본인 것만 된다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const b = await s.signup('b@example.com');
    assert.equal((await s.app.inject({ method: 'POST', url: '/postings/link', headers: { cookie: a }, payload: { url: 'https://www.saramin.co.kr/x' } })).statusCode, 400);
    const job = (await s.app.inject({ method: 'POST', url: '/postings/link', headers: { cookie: a }, payload: { url: 'https://www.wanted.co.kr/wd/123?utm=x' } })).json();
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
    assert.equal((await s.app.inject({ url: `/jobs/${job.id}`, headers: { cookie: b } })).statusCode, 404);
    const listA = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json();
    assert.equal(listA.items.length, 1);
    assert.equal(listA.items[0].linkOnly, true);
    assert.deepEqual((await s.app.inject({ url: '/recommendations', headers: { cookie: b } })).json().items, []);
    const id = listA.items[0].postingId;
    assert.equal((await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/hide`, headers: { cookie: b }, payload: { hidden: true } })).statusCode, 404);
    assert.equal((await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/hide`, headers: { cookie: a }, payload: { hidden: true } })).statusCode, 200);
    assert.equal((await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items[0].hidden, true);
    // 마감 확인 표시: 다른 사용자는 못 바꾸고, 표시하면 마감으로 보이며 취소할 수 있다.
    assert.equal((await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/closed`, headers: { cookie: b }, payload: { closed: true } })).statusCode, 404);
    assert.equal((await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/closed`, headers: { cookie: a }, payload: { closed: 'yes' } })).statusCode, 400);
    assert.equal((await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/closed`, headers: { cookie: a }, payload: { closed: true } })).statusCode, 200);
    const closed = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items[0];
    assert.equal(closed.postingStatus, '마감');
    assert.ok(closed.closedAt);
    await s.app.inject({ method: 'PUT', url: `/recommendations/${id}/closed`, headers: { cookie: a }, payload: { closed: false } });
    assert.equal((await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items[0].closedAt, null);
    // 계정 삭제 시 개인 링크 공고·추천·작업이 함께 지워진다.
    await s.app.inject({ method: 'DELETE', url: '/account', headers: { cookie: a } });
    const raw = new DatabaseSync(s.path);
    assert.equal(raw.prepare('SELECT count(*) n FROM postings').get().n, 0);
    assert.equal(raw.prepare('SELECT count(*) n FROM jobs').get().n, 0);
    raw.close();
  } finally { await s.done(); }
});

test('프로필·이력서가 없으면 작업이 실패로 끝나고, 실행 만료 작업은 재시작 후 다시 대기로 돌아간다', async () => {
  const s = await setup();
  try {
    const db0 = openDatabase(s.path); const inviteCode = createInvite(db0); db0.close();
    const c = (await signIn(s.app, 'c@example.com', inviteCode));
    const job = (await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: c } })).json();
    const db = openDatabase(s.path);
    try {
      await runNext(db, createHandler(db, fakeDeps([])));
      assert.equal((await s.app.inject({ url: `/jobs/${job.id}`, headers: { cookie: c } })).json().errorCode, 'profile_or_resume_missing');
      const next = (await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: c } })).json();
      assert.notEqual(next.id, job.id);
      claim(db);
      db.prepare("UPDATE jobs SET lease_until = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(next.id);
      recoverExpired(db);
      assert.equal(db.prepare('SELECT status FROM jobs WHERE id = ?').get(next.id).status, '대기');
    } finally { db.close(); }
  } finally { await s.done(); }
});

test('공고 링크 해석은 지원 출처 상세만 받는다', () => {
  assert.deepEqual(parsePostingLink('https://www.saramin.co.kr/zf_user/jobs/relay/view?view_type=search&rec_idx=55484655&location=ts'), { source: 'saramin', id: '55484655' });
  assert.deepEqual(parsePostingLink('https://www.saramin.co.kr/zf_user/jobs/view?rec_idx=55484655'), { source: 'saramin', id: '55484655' });
  assert.deepEqual(parsePostingLink('https://jumpit.saramin.co.kr/position/55566561?x=1'), { source: 'jumpit', id: '55566561' });
  assert.deepEqual(parsePostingLink('https://www.jobkorea.co.kr/Recruit/GI_Read/50050518?Oem_Code=C1'), { source: 'jobkorea', id: '50050518' });
  assert.deepEqual(parsePostingLink('https://www.wanted.co.kr/wd/397013'), { source: 'wanted', id: '397013' });
  // 자소설닷컴은 출처에서 뺐다(2026-11-25, 사이트 차단).
  assert.equal(parsePostingLink('https://jasoseol.com/recruit/107128'), undefined);
  for (const bad of ['http://www.wanted.co.kr/wd/1', 'https://evil.example/wd/1', 'https://www.wanted.co.kr.evil.example/wd/1', 'https://jasoseol.com/career/1', 'https://www.saramin.co.kr/zf_user/company-info/view?rec_idx=1', 'https://www.saramin.co.kr/zf_user/jobs/view?rec_idx=1x', 'not a url']) assert.equal(parsePostingLink(bad), undefined);
});

test('교육생·부트캠프 모집은 채용 공고로 받지 않는다', () => {
  for (const t of ['청년취업사관학교 성북캠퍼스 6기 교육생 모집', '[취업·인턴 연계] SeSAC AI 서비스 기획·PM 부트캠프', '모빌리티 SW 스쿨 5기 클래스메이트 모집']) assert.equal(isNotHiring(t), true, t);
  for (const t of ['2026년 하반기 신입사원 채용', '2027 엔키업 채용연계형 인턴십', 'AI 영상 콘텐츠 크리에이터 (기획·제작)', '시니어 React Native 개발자']) assert.equal(isNotHiring(t), false, t);
});

test('사용자 필터에 맞지 않는 공고는 판정하지 않고, 필터를 바꾸면 기존 결과도 현재 필터로 거른다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const calls = [];
    const deps = fakeDeps(calls);
    deps.collect.jobkorea = async () => ({ postings: [posting('jobkorea', '1', '서울 공고'), { ...posting('jobkorea', '2', '하남 공고'), location: '경기 하남시' }, posting('jobkorea', '3', '프리랜서 공고')], failures: [] });
    deps.collect.saramin = async () => ({ postings: [], failures: [] });
    deps.collect.jumpit = async () => ({ postings: [], failures: [] });
    deps.extract = async p => ({ jobFamilies: ['프론트엔드'], required: [], preferred: [], remote: '없음', portfolioRequired: false, employmentTypes: p.title.includes('프리랜서') ? ['프리랜서'] : ['정규직'] });
    const db = openDatabase(s.path);
    try {
      await runNext(db, createHandler(db, deps));
      assert.deepEqual(db.prepare('SELECT p.title FROM recommendations r JOIN postings p ON p.id = r.posting_id').all().map(r => r.title), ['서울 공고']);
    } finally { db.close(); }
    assert.equal((await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items.length, 1);
    // 지역을 하남으로 바꾸면 다시 가져오기 전에도 서울 공고는 목록에서 빠진다.
    await s.app.inject({ method: 'PUT', url: '/profile', headers: { cookie: a }, payload: { jobFamilies: ['프론트엔드'], experiences: [], regions: ['경기 하남시'], remoteOk: false, employmentTypes: [], careerMax: null, skills: [], summary: '' } });
    assert.equal((await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items.length, 0);
  } finally { await s.done(); }
});

test('좋아요·별로·제외 복구·미확인 직접 확인은 그 사용자 목록에만 반영되고 다시 판정해도 유지된다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const b = await s.signup('b@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    let db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
    const [first, second] = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    const fb = (cookie, id, body) => s.app.inject({ method: 'PUT', url: `/recommendations/${id}/feedback`, headers: { cookie }, payload: body });
    assert.equal((await fb(b, first.postingId, { feedback: 'up' })).statusCode, 404);
    assert.equal((await fb(a, first.postingId, {})).statusCode, 400);
    assert.deepEqual((await fb(a, second.postingId, { feedback: 'up' })).json(), { feedback: 'up', reason: null, restored: false, confirmed: false, hidden: false });
    // 별로는 숨김으로도 처리하고, 피드백을 지우면 숨김도 풀린다.
    assert.equal((await fb(a, first.postingId, { feedback: 'down' })).json().hidden, true);
    // 별로 이유는 별로일 때만 남고 목록에 보인다. 정해진 이유만 받는다.
    assert.equal((await fb(a, first.postingId, { feedback: 'down', reason: '직무가 달라요' })).json().reason, '직무가 달라요');
    assert.equal((await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items.find(i => i.postingId === first.postingId).feedbackReason, '직무가 달라요');
    assert.equal((await fb(a, first.postingId, { feedback: 'down', reason: '아무거나' })).statusCode, 400);
    assert.equal((await fb(a, first.postingId, { feedback: null })).json().hidden, false);
    assert.equal((await fb(a, first.postingId, { restored: true })).json().restored, true);
    // 미확인 직접 확인: 원문에서 조건을 본 사용자가 표시하고 되돌릴 수 있다.
    assert.equal((await fb(a, second.postingId, { confirmed: true })).json().confirmed, true);
    assert.equal((await fb(a, second.postingId, { confirmed: 'x' })).statusCode, 400);
    // 같은 분류 안에서 좋아요가 위로 온다.
    let items = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    assert.equal(items[0].postingId, second.postingId);
    // 판정 기준이 바뀌어 다시 판정해도 피드백·복구는 남는다.
    db = openDatabase(s.path);
    try { db.prepare("UPDATE recommendations SET basis = 'old'").run(); } finally { db.close(); }
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
    items = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    assert.equal(items.find(i => i.postingId === second.postingId).feedback, 'up');
    assert.equal(items.find(i => i.postingId === first.postingId).restored, true);
    assert.equal(items.find(i => i.postingId === second.postingId).confirmed, true);
    assert.equal((await fb(a, second.postingId, { confirmed: false })).json().confirmed, false);
  } finally { await s.done(); }
});

test('작업자 시작 시 만료 전이라도 남아 있는 실행중 작업을 대기로 되돌린다(단일 작업자)', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const job = (await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } })).json();
    const db = openDatabase(s.path);
    try {
      claim(db);
      const stop = startWorker(db, async () => ({ status: '성공', result: {} }), 3_600_000);
      stop();
      assert.equal(db.prepare('SELECT status FROM jobs WHERE id = ?').get(job.id).status, '대기');
    } finally { db.close(); }
  } finally { await s.done(); }
});

test('출처 하나가 예외를 던져도 그 출처만 실패로 기록하고 나머지를 계속한다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const deps = fakeDeps([]);
    deps.collect.wanted = async () => { JSON.parse('<html>차단 안내</html>'); };
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
    const job = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().lastJob;
    assert.equal(job.status, '일부 실패');
    assert.ok(job.result.sourceFailures.includes('wanted:internal'));
    assert.equal(job.result.collected, 2);
  } finally { await s.done(); }
});

test('공고 조건이 나중에 저장되면 다시 판정하고, 바뀌지 않은 공고는 다시 추출·판정하지 않는다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const calls = [];
    const deps = fakeDeps(calls);
    deps.collect.saramin = async () => ({ postings: [], failures: [] });
    deps.collect.jumpit = async () => ({ postings: [], failures: [] });
    const extract = deps.extract;
    let fail = true;
    deps.extract = async p => { if (fail) throw Object.assign(new Error('x'), { code: 'ai_timeout' }); return extract(p); };
    const refresh = async () => {
      await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
      const db = openDatabase(s.path);
      try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
      return (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json();
    };
    assert.equal((await refresh()).items[0].classification, '미확인');
    fail = false;
    const second = await refresh();
    assert.equal(second.items[0].classification, '기본');
    assert.equal(second.lastJob.result.judged, 1);
    calls.length = 0;
    const third = await refresh();
    assert.equal(third.lastJob.result.judged, 0);
    assert.equal(calls.some(c => c.startsWith('extract:')), false, '이미 추출한 공고는 다시 추출하지 않는다');
  } finally { await s.done(); }
});

test('링크 작업이 대기 중일 때 다른 링크는 409로 알리고 같은 링크는 같은 작업을 돌려준다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const add = url => s.app.inject({ method: 'POST', url: '/postings/link', headers: { cookie: a }, payload: { url } });
    const first = await add('https://www.wanted.co.kr/wd/1');
    assert.equal(first.statusCode, 202);
    const same = await add('https://www.wanted.co.kr/wd/1');
    assert.equal(same.statusCode, 202);
    assert.equal(same.json().id, first.json().id);
    const other = await add('https://www.wanted.co.kr/wd/2');
    assert.equal(other.statusCode, 409);
    assert.match(other.json().message, /처리하는 중/);
  } finally { await s.done(); }
});

test('저장된 마감 값을 읽을 수 없어도 추천 목록은 열리고 그 공고는 미확인으로 보인다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); db.prepare("UPDATE postings SET deadline = '채용시 마감'").run(); } finally { db.close(); }
    const res = await s.app.inject({ url: '/recommendations', headers: { cookie: a } });
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().items.every(i => i.postingStatus === '미확인'));
  } finally { await s.done(); }
});

test('마감 확인 표시는 다시 수집해도 남고, 다음 갱신에서 마감으로 제외된다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const refresh = async () => {
      await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
      const db = openDatabase(s.path);
      try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
      return (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    };
    const [first] = await refresh();
    assert.notEqual(first.classification, '제외');
    await s.app.inject({ method: 'PUT', url: `/recommendations/${first.postingId}/closed`, headers: { cookie: a }, payload: { closed: true } });
    // 출처는 여전히 마감일 2099년으로 내보내지만 표시는 유지되고, 다시 판정해 제외한다.
    const after = (await refresh()).find(i => i.postingId === first.postingId);
    assert.ok(after.closedAt);
    assert.equal(after.postingStatus, '마감');
    assert.equal(after.classification, '제외');
  } finally { await s.done(); }
});

test('매일 밤 재확인: 오래 확인 안 한 노출 공고를 상세로 다시 읽어 조기 마감·삭제를 반영하고, 마감된 공고는 다시 묻지 않는다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    let db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
    const calls = [];
    const fetchOne = {
      saramin: async id => { calls.push(`saramin:${id}`); return { ...posting('saramin', id, '프론트엔드'), deadline: '2026-01-01T00:00:00+09:00' }; },
      jobkorea: async id => { calls.push(`jobkorea:${id}`); return { source: 'jobkorea', code: 'not_found' }; },
    };
    const later = Date.now() + 7 * 60 * 60_000;
    db = openDatabase(s.path);
    try {
      // 재확인은 직원 수를 받지 않으므로(null) 저장된 값을 지우지 않는다.
      db.prepare("UPDATE postings SET employee_count = 58 WHERE source = 'saramin'").run();
      // 방금 갱신으로 확인한 공고는 아직 묻지 않는다.
      assert.equal(await recheckVisible(db, Date.now(), fetchOne), 0);
      // 3시간이 지나면 사람인은 조기 마감(마감일 지남), 잡코리아는 사라짐으로 확인한다.
      assert.equal(await recheckVisible(db, later, fetchOne), 2);
      assert.deepEqual(calls.sort(), ['jobkorea:1', 'saramin:2']);
      assert.equal(db.prepare("SELECT employee_count FROM postings WHERE source = 'saramin'").get().employee_count, 58);
    } finally { db.close(); }
    const items = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    const bySource = Object.fromEntries(items.map(i => [i.source, i]));
    assert.equal(bySource.saramin.postingStatus, '마감');
    assert.ok(bySource.jobkorea.closedAt);
    // 마감된 공고는 다음 회차에 다시 묻지 않고, 공고 갱신이 실행 중이면 회차를 건너뛴다.
    calls.length = 0;
    db = openDatabase(s.path);
    try {
      assert.equal(await recheckVisible(db, later + 7 * 60 * 60_000, fetchOne), 0);
      assert.deepEqual(calls, []);
      // 공고 갱신이 실행 중이면 출처 요청이 겹치지 않게 건너뛴다(null, 0시 안에서 다시 시도).
      db.prepare("UPDATE jobs SET status = '실행중' WHERE kind = 'refresh'").run();
      assert.equal(await recheckVisible(db, later, fetchOne), null);
    } finally { db.close(); }
  } finally { await s.done(); }
});

test('공고 갱신: 이미 분석한 공고는 수집기가 건너뛰게 하고, 로컬 추출은 실행당 40건까지만 한다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    const seen = [];
    const many = Array.from({ length: 45 }, (_, i) => posting('saramin', String(100 + i), `프론트엔드 ${i}`));
    // 상한이 찬 뒤의 이미지 공고는 읽어도 조건을 못 뽑으므로(내 AI 없음) 글자 인식 자리를 쓰지 않는다.
    many.push({ ...posting('saramin', '200', '이미지 공고', null), bodyFailure: 'body_image_only', bodyImages: ['https://img.example.com/200.png'] });
    const calls = [];
    const deps = fakeDeps(calls);
    let imageReads = 0;
    deps.imageText = async () => { imageReads++; return null; };
    const empty = async () => ({ postings: [], failures: [] });
    deps.collect = {
      saramin: async (_family, limit, _profile, skip) => { seen.push({ limit, skipKnown: skip('100'), skipNew: skip('999') }); return { postings: many.filter(p => !skip(p.sourceId)), failures: [] }; },
      jobkorea: empty, wanted: empty, jumpit: empty,
    };
    const run = async () => {
      await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
      const db = openDatabase(s.path);
      try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
    };
    await run();
    assert.equal(calls.filter(c => c.startsWith('extract:')).length, 40);
    assert.equal(imageReads, 0);
    assert.deepEqual(seen[0], { limit: 15, skipKnown: false, skipNew: false });
    // 두 번째 실행: 분석한 공고는 건너뛰고, 상한으로 못 뽑은 5건만 다시 받아 뽑는다.
    calls.length = 0;
    await run();
    assert.equal(seen[1].skipKnown, true);
    assert.equal(calls.filter(c => c.startsWith('extract:')).length, 5);
    assert.equal(imageReads, 1);
  } finally { await s.done(); }
});

test('선호: 제외 회사는 목록에서 빠지고, 관심 회사·선호 기술은 위로 올리며 근거를 보이고, 상단 막대에 새 공고·지금 기본 수를 준다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, fakeDeps([]))); } finally { db.close(); }
    const base = { jobFamilies: ['프론트엔드'], experiences: [{ jobFamily: '프론트엔드', years: 3 }], regions: ['서울'], remoteOk: true, employmentTypes: ['정규직'], skills: ['React'], summary: '' };
    const save = extra => s.app.inject({ method: 'PUT', url: '/profile', headers: { cookie: a }, payload: { ...base, ...extra } });
    const list = async () => (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    assert.equal((await save({ favoriteCompanies: ['(주)가상회사'], preferredSkills: ['react'], avoidSkills: [] })).statusCode, 200);
    const [item] = await list();
    assert.equal(item.boost, 4);
    assert.deepEqual(item.signals, ['관심 회사', '선호 기술: react']);
    assert.ok(item.firstSeenAt);
    // 피하는 기술이 필수 조건에 있으면 아래로(빼지는 않음).
    // 선호 기술을 비우면 프로필 기술로 대신 올린다(선호 입력은 선택).
    await save({ avoidSkills: ['React'] });
    assert.equal((await list())[0].boost, -1);
    assert.deepEqual((await list())[0].signals, ['내 기술: React', '피하는 기술: React']);
    // 관심 회사를 비워도 좋아요한 회사는 올린다.
    await save({});
    await s.app.inject({ method: 'PUT', url: `/recommendations/${item.postingId}/feedback`, headers: { cookie: a }, payload: { feedback: 'up' } });
    assert.deepEqual((await list()).find(i => i.postingId === item.postingId).signals, ['전에 관심 보인 회사', '내 기술: React']);
    // 지원한 회사: 회사 이름이 같은 지원 건의 가장 최근 상태를 보인다. 불합격한 회사는 관심 회사로 올리지 않는다.
    assert.equal(item.applied, null);
    // 불합격은 회사 전체를 뺀다: 좋아요·같은 회사 다른 지원 건이 있어도 올리지 않는다.
    assert.equal((await s.app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: { company: '(주)가상회사', roleTitle: '다른 직무', status: '지원 완료' } })).statusCode, 201);
    assert.equal((await s.app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: { company: '가상회사', roleTitle: '예전 지원', status: '불합격' } })).statusCode, 201);
    const rejected = (await list()).find(i => i.postingId === item.postingId);
    assert.equal(rejected.applied.status, '불합격');
    assert.deepEqual(rejected.signals, ['내 기술: React']);
    // 지원한 공고는 추천에서 빠지고 지원 현황에서만 본다. '미지원'으로 저장만 한 공고는 남는다.
    const saved = (await s.app.inject({ method: 'POST', url: '/applications', headers: { cookie: a }, payload: { company: item.company, roleTitle: item.title, postingUrl: item.url } })).json();
    assert.ok((await list()).some(i => i.postingId === item.postingId));
    const before = (await s.app.inject({ url: '/jobs/latest', headers: { cookie: a } })).json();
    assert.equal((await s.app.inject({ method: 'PATCH', url: `/applications/${saved.id}`, headers: { cookie: a }, payload: { status: '지원 완료' } })).statusCode, 200);
    assert.ok(!(await list()).some(i => i.postingId === item.postingId));
    assert.equal(item.classification, '기본');
    const after = (await s.app.inject({ url: '/jobs/latest', headers: { cookie: a } })).json();
    assert.equal(after.overview.basicNow, before.overview.basicNow - 1);
    // 갱신 완료 건수에도 지원한 공고를 넣지 않는다(완료 조건 9).
    assert.equal(after.counts.basic, before.counts.basic - 1);
    assert.equal((await s.app.inject({ method: 'PATCH', url: `/applications/${saved.id}`, headers: { cookie: a }, payload: { status: '미지원' } })).statusCode, 200);
    // 지원 이력은 '미지원' 저장을 빼고 만든다: 더 최근인 미지원 건 대신 예전 불합격을 보인다.
    assert.equal((await list()).find(i => i.postingId === item.postingId).applied.status, '불합격');
    // 제외 회사는 목록에서 빠진다.
    await save({ excludeCompanies: ['가상 회사'] });
    assert.deepEqual(await list(), []);
    const latest = (await s.app.inject({ url: '/jobs/latest', headers: { cookie: a } })).json();
    assert.equal(latest.overview.newPostings, 2);
    assert.equal(typeof latest.overview.basicNow, 'number');
  } finally { await s.done(); }
});

test('목록 보기용 요구 연차: 신입·무관이 있으면 0, 경력직만이면 가장 낮은 하한, 모르면 null', async () => {
  const { requiredYears } = await import('../dist/recommend/routes.js');
  assert.equal(requiredYears([]), null);
  assert.equal(requiredYears([{ type: 'NEWBIE', fromYears: null }, { type: 'EXPERIENCED', fromYears: 3 }]), 0);
  assert.equal(requiredYears([{ type: 'EXPERIENCED', fromYears: 5 }, { type: 'EXPERIENCED', fromYears: 2 }]), 2);
  assert.equal(requiredYears([{ type: 'EXPERIENCED', fromYears: null }]), null);
});

test('본문이 이미지뿐인 공고는 저장할 때 글자를 읽어 조건을 뽑고, 판정 근거에 이미지에서 읽은 본문이라고 남긴다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const calls = [];
    const deps = fakeDeps(calls);
    const images = [];
    deps.collect.jobkorea = async () => ({ postings: [{ ...posting('jobkorea', '7', '이미지 공고', null), bodyFailure: 'body_image_only', bodyImages: ['https://img.example.com/1.png'] }, { ...posting('jobkorea', '8', '못 읽은 이미지 공고', null), bodyFailure: 'body_image_only', bodyImages: ['https://img.example.com/2.png'] }], failures: [] });
    deps.imageText = async (urls, referer) => { images.push([urls, referer]); return urls[0].endsWith('1.png') ? '자격 요건\nReact 실무 3년 이상' : null; };
    const extracted = [];
    const extract = deps.extract;
    deps.extract = async p => { extracted.push(p); return extract(p); };
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
    assert.deepEqual(images.map(([u, r]) => [u[0], r]), [['https://img.example.com/1.png', 'https://example.com/jobkorea/7'], ['https://img.example.com/2.png', 'https://example.com/jobkorea/8']]);
    assert.equal(extracted.find(p => p.title === '이미지 공고').body, '자격 요건\nReact 실무 3년 이상');
    const items = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    assert.ok(items.find(i => i.title === '이미지 공고').unknown.includes('본문은 이미지에서 읽은 글(잘못 읽었을 수 있음)'));
    // 읽지 못하면 지금처럼 본문이 이미지라 미확인이다.
    const unread = items.find(i => i.title === '못 읽은 이미지 공고');
    assert.equal(unread.classification, '미확인');
    assert.match(unread.reason, /본문이 이미지/);
    // 못 읽은 공고는 같은 이미지면 다음 갱신에서 다시 읽지 않고, 이미지가 바뀌면 다시 읽는다.
    const again = async () => {
      images.length = 0;
      await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
      const db2 = openDatabase(s.path);
      try { await runNext(db2, createHandler(db2, deps)); } finally { db2.close(); }
      return images.map(([u]) => u[0]);
    };
    // (조건을 뽑은 공고 7은 실제 수집기가 건너뛴다.)
    const unreadOnly = image => async () => ({ postings: [{ ...posting('jobkorea', '8', '못 읽은 이미지 공고', null), bodyFailure: 'body_image_only', bodyImages: [image] }], failures: [] });
    deps.collect.jobkorea = unreadOnly('https://img.example.com/2.png');
    assert.deepEqual(await again(), []);
    deps.collect.jobkorea = unreadOnly('https://img.example.com/3.png');
    assert.deepEqual(await again(), ['https://img.example.com/3.png']);
    // 차단·받기 실패 같은 일시 실패(imageText가 던짐)는 못 읽음 표시를 남기지 않고, 다음 갱신 한 번은 건너뛴 뒤 그다음 갱신이 다시 읽는다.
    const read = deps.imageText;
    deps.imageText = async (urls, referer) => { images.push([urls, referer]); throw new Error('image_unread'); };
    // 같은 공고가 한 실행에 두 번(여러 직군) 들어와도 두 번째 사본이 'retry'를 지우거나 건너뛰는 실행에서 다시 읽지 않는다.
    const twice = unreadOnly('https://img.example.com/4.png');
    deps.collect.jobkorea = async () => { const { postings } = await twice(); return { postings: [...postings, ...postings], failures: [] }; };
    assert.deepEqual(await again(), ['https://img.example.com/4.png']);
    deps.imageText = read;
    assert.deepEqual(await again(), []);
    assert.deepEqual(await again(), ['https://img.example.com/4.png']);
    assert.deepEqual(await again(), []);
    // 링크로 직접 넣으면 못 읽음 표시가 있어도 다시 읽는다.
    images.length = 0;
    deps.fetchOne.jobkorea = async () => ({ ...posting('jobkorea', '8', '못 읽은 이미지 공고', null), bodyFailure: 'body_image_only', bodyImages: ['https://img.example.com/4.png'] });
    await s.app.inject({ method: 'POST', url: '/postings/link', headers: { cookie: a }, payload: { url: 'https://www.jobkorea.co.kr/Recruit/GI_Read/8' } });
    const db3 = openDatabase(s.path);
    try { await runNext(db3, createHandler(db3, deps)); } finally { db3.close(); }
    assert.deepEqual(images.map(([u]) => u[0]), ['https://img.example.com/4.png']);
  } finally { await s.done(); }
});

test('한 번 갱신에서 글자를 읽는 이미지 공고는 10건까지이고 나머지는 다음 갱신이 읽는다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const deps = fakeDeps([]);
    let reads = 0;
    deps.collect.jobkorea = async () => ({ postings: Array.from({ length: 12 }, (_, i) => ({ ...posting('jobkorea', `i${i}`, `이미지 공고 ${i}`, null), bodyFailure: 'body_image_only', bodyImages: [`https://img.example.com/${i}.png`] })), failures: [] });
    deps.imageText = async () => { reads++; return null; };
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
    assert.equal(reads, 10);
  } finally { await s.done(); }
});

test('채용 절차: 본문(또는 절차 전용 칸)에서 읽은 단계를 저장해 추천 응답에 주고, 없으면 null이다', async () => {
  const s = await setup();
  try {
    const a = await s.signup('a@example.com');
    await s.app.inject({ method: 'POST', url: '/postings/refresh', headers: { cookie: a } });
    const deps = fakeDeps([]);
    deps.collect.jobkorea = async () => ({ postings: [posting('jobkorea', '21', '절차 공고', '필수: React 3년\n[전형절차]\n서류전형 → 1차면접 → 최종합격'), { ...posting('jobkorea', '22', '절차 칸 공고'), processText: '서류 - 과제 - 면접' }, posting('jobkorea', '23', '절차 없는 공고')], failures: [] });
    const db = openDatabase(s.path);
    try { await runNext(db, createHandler(db, deps)); } finally { db.close(); }
    const items = (await s.app.inject({ url: '/recommendations', headers: { cookie: a } })).json().items;
    const by = t => items.find(i => i.title === t).process;
    assert.deepEqual(by('절차 공고'), ['서류전형', '1차면접', '최종합격']);
    assert.deepEqual(by('절차 칸 공고'), ['서류', '과제', '면접']);
    assert.equal(by('절차 없는 공고'), null);
  } finally { await s.done(); }
});
