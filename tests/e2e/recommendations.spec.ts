import { test, expect } from '@playwright/test';
import { alert, deleteAccount, signup } from './helpers';

const fixture = (name: string) => `apps/server/tests/fixtures/${name}`;

test('이력서 등록·버전 되돌리기·실패 시 유지·프로필 저장과 초안 실패 알림', async ({ page }) => {
  await signup(page, `e2e-rec-${Date.now()}@example.com`);
  try {
    // 추천이 없는 첫 화면은 시작 단계를 보여 주고, 이력서·프로필 전에는 가져오기를 막는다.
    await page.goto('/recommendations');
    await expect(page.getByRole('heading', { name: '추천을 받으려면' })).toBeVisible();
    await expect(page.getByRole('button', { name: '공고 가져오기' })).toBeDisabled();
    await page.goto('/settings');
    await page.getByRole('tab', { name: '서류', exact: true }).click();
    // 파일을 고르면 바로 올린다(별도 등록 버튼 없음).
    await page.getByLabel(/이력서 올리기/).setInputFiles(fixture('resume-text.pdf'));
    await expect(page.getByRole('heading', { name: 'resume-text.pdf' })).toBeVisible();
    await page.getByText('읽어 들인 내용 확인·고치기').click();
    await expect(page.getByLabel('읽어 들인 내용')).toHaveValue(/프론트엔드 개발자 경력 3년/);
    // 읽어 들인 내용을 고치면 저장되고 고침 표시가 남는다.
    await page.getByLabel('읽어 들인 내용').fill('# 가상 지원자\n프론트엔드 개발자 경력 3년, React·TypeScript 실무');
    await page.getByRole('button', { name: '내용 저장' }).click();
    await expect(page.getByText('내용 고침')).toBeVisible();
    // 새 파일을 올리면 새 버전이 사용 중이 되고, 이전 버전으로 되돌릴 수 있다.
    await page.getByLabel(/새 이력서 버전 올리기/).setInputFiles(fixture('resume-text.pdf'));
    await expect(page.getByRole('button', { name: '이 버전 사용' })).toBeVisible();
    await expect(page.getByText('내용 고침')).toBeVisible();
    await page.getByRole('button', { name: '이 버전 사용' }).click();
    await expect(page.getByRole('heading', { name: 'resume-text.pdf' }).locator('..')).toContainText('내용 고침');
    // 선택 서류(경력기술서)는 이력서와 따로 등록된다.
    await page.getByRole('button', { name: '경력기술서' }).click();
    await page.getByLabel(/경력기술서 올리기/).setInputFiles(fixture('resume-text.pdf'));
    await expect(page.getByRole('heading', { name: 'resume-text.pdf' })).toBeVisible();
    await page.getByRole('button', { name: '이력서 (필수)' }).click();
    await page.getByLabel(/새 이력서 버전 올리기/).setInputFiles(fixture('resume-encrypted.pdf'));
    await expect(alert(page)).toContainText('암호가 걸린 PDF');
    await expect(alert(page)).toContainText('기존 이력서는 유지됩니다.');
    await expect(page.getByRole('heading', { name: 'resume-text.pdf' })).toBeVisible();

    // 입력칸 제안은 이미 읽어 둔 서류 결과다. e2e는 AI를 부르지 않으므로 응답만 모의로 바꿔 표시 규칙을 본다.
    await page.route('**/api/profile/hints', route => route.fulfill({ json: { profile: { jobFamilies: ['앱 개발'], experiences: [{ jobFamily: '앱 개발', years: 1.5 }], regions: [], remoteOk: false, employmentTypes: [], careerMax: null, skills: ['React', 'Swift'], summary: '' } } }));
    await page.getByRole('tab', { name: '프로필·필터', exact: true }).click();
    await page.getByRole('button', { name: '이력서로 초안 만들기' }).click();
    // 초안은 서버 작업이라 설정 창을 닫아도 계속되고, 끝나면 다른 화면에서도 알린다.
    // e2e 서버는 닿지 않는 Ollama 주소를 써서 실패 흐름만 확인한다(실제 AI 호출 없음). 모델·처리 방식은 화면에 적지 않는다.
    await page.keyboard.press('Escape');
    await expect(page.getByText('프로필 초안을 만들지 못했어요')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: '확인하기' }).click();
    await expect(alert(page)).toContainText('초안을 만들지 못했습니다');
    await expect(page.getByText('프로필 초안을 만들지 못했어요')).toHaveCount(0);
    await expect(page.getByText(/Ollama|qwen|로컬 AI/)).toHaveCount(0);
    await page.getByRole('checkbox', { name: '앱 개발' }).check();
    // 포커스가 가면 서류에서 찾은 값을 제안하고, 누르면 채운다(이미 적은 기술은 다시 제안하지 않음).
    const appRow = page.locator('div').filter({ has: page.getByRole('checkbox', { name: '앱 개발' }) }).last();
    // 직무 이름에 공백이 있어도('앱 개발') 안내가 입력칸 설명으로 읽힌다. 키보드로 채우면 포커스가 입력칸으로 돌아온다.
    await appRow.getByRole('spinbutton').focus();
    await expect(appRow.getByRole('spinbutton')).toHaveAccessibleDescription(/서류 기준 1.5년/);
    await page.keyboard.press('Tab');
    await expect(appRow.getByRole('button', { name: '서류 기준 1.5년 채우기' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(appRow.getByRole('spinbutton')).toHaveValue('1.5');
    await expect(appRow.getByRole('spinbutton')).toBeFocused();
    const skills = page.getByLabel('업무·도구·기술 (쉼표로 구분)');
    await skills.fill('React');
    await expect(page.getByRole('button', { name: 'React 더하기' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Swift 더하기' }).click();
    await expect(skills).toHaveValue('React, Swift');
    // 키보드만으로 연달아 고른다: 누른 칩이 빠져도 포커스가 입력칸으로 돌아와 상자가 닫히지 않는다.
    await skills.fill('');
    await expect(page.getByRole('group', { name: '서류에서 찾은 기술' })).toBeVisible();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(skills).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(skills).toHaveValue('React, Swift');
    await expect(skills).toBeFocused();
    await page.unroute('**/api/profile/hints');
    // 선호: 연봉 하한·관심 회사·선호 회사 유형도 함께 저장된다.
    await page.getByLabel(/희망 연봉 하한/).fill('4500');
    await page.getByLabel(/관심 회사/).fill('가상회사, 다른회사');
    await page.getByRole('checkbox', { name: '벤처·스타트업' }).check();
    await page.getByRole('button', { name: '프로필 저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: '마지막 저장' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: '앱 개발' })).toBeChecked();
    await expect(page.getByLabel('업무·도구·기술 (쉼표로 구분)')).toHaveValue('React, Swift');
    await expect(page.getByLabel(/희망 연봉 하한/)).toHaveValue('4500');
    await expect(page.getByLabel(/관심 회사/)).toHaveValue('가상회사, 다른회사');
    await expect(page.getByRole('checkbox', { name: '벤처·스타트업' })).toBeChecked();
    await page.goto('/recommendations');
    await expect(page.getByRole('link', { name: /이력서 올리기.*완료/ })).toBeVisible();
    await expect(page.getByRole('button', { name: '공고 가져오기' })).toBeEnabled();
  } finally { await deleteAccount(page); }
});

test('추천 목록 표시·관심 없음·지원 현황 저장과 작업 실패 표시', async ({ page }) => {
  await signup(page, `e2e-rec2-${Date.now()}@example.com`);
  try {
    await page.goto('/recommendations');
    // 이력서·프로필이 없으면 갱신 작업이 이유와 함께 실패로 끝난다(실제 작업자 처리).
    await page.getByRole('button', { name: '새로 가져오기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '실패' })).toContainText('이력서와 프로필을 먼저 저장하세요', { timeout: 15_000 });
    await page.getByRole('button', { name: '링크로 판정' }).click();
    await page.getByLabel('공고 링크', { exact: true }).fill('https://www.saramin.co.kr/x');
    await page.getByRole('button', { name: '판정', exact: true }).click();
    await expect(alert(page)).toContainText('공고 상세 링크');
    await page.getByRole('button', { name: '취소' }).click();

    // 상세 행동 API는 웹 중계를 통과해 서버까지 간다(중계 허용 목록 누락 시 404). 잘못된 값은 서버가 400으로 거른다.
    for (const action of ['hide', 'feedback', 'closed']) {
      const res = await page.request.put(`/api/recommendations/none/${action}`, { data: { hidden: 'x', closed: 'x', feedback: 'x' }, headers: { origin: new URL(page.url()).origin } });
      expect(res.status(), action).toBe(400);
    }
    // 판정 결과 화면은 응답을 모의로 바꿔 표시 규칙만 확인한다(실제 수집·AI 검증 아님).
    const item = { requiredYears: 3, jobFamilies: ['프론트엔드'], firstSeenAt: new Date().toISOString(), boost: 2, applied: { status: '불합격', updatedAt: '2026-11-20T00:00:00.000Z' }, postingId: 'p1', source: 'wanted', linkOnly: true, url: 'https://www.wanted.co.kr/wd/1', externalApplyUrl: null, title: '가상 프론트엔드', company: '가상회사', deadline: null, alwaysHire: false, postingStatus: '미확인', companyType: null, employeeCount: null, checkedAt: '2026-11-07T00:00:00.000Z', classification: '미확인', met: ['React 실무 3년'], unmet: [], unknown: ['기업 유형·규모 미기재'], reason: '필수 기술 일부 확인 불가', hidden: false, evaluatedAt: '2026-11-07T00:00:00.000Z' };
    const excluded = { ...item, requiredYears: 0, jobFamilies: ['백엔드'], firstSeenAt: null, boost: 0, applied: null, postingId: 'p2', source: 'jobkorea', linkOnly: false, url: 'https://www.jobkorea.co.kr/Recruit/GI_Read/2', title: '가상 백엔드', company: '다른회사', employeeCount: 120, classification: '제외', unmet: ['공고 직무가 희망 직무와 다름'], reason: '공고 직무가 희망 직무와 다름' };
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [item, excluded], lastJob: null } }));
    let feedbackBody: unknown;
    await page.route('**/api/recommendations/p2/feedback', route => { feedbackBody = route.request().postDataJSON(); return route.fulfill({ json: { feedback: null, restored: true, hidden: false } }); });
    await page.reload();
    // 줄을 누르면 상세 창이 열리고 근거·행동은 창에서 본다.
    const row = (title: string) => page.getByRole('button', { name: new RegExp(title) });
    await row('가상 프론트엔드').click();
    const card = page.getByRole('dialog');
    await expect(card).toContainText('마감 미확인');
    await expect(card).toContainText('기업 유형·규모 미확인');
    await expect(card).toContainText('채용 절차 미확인');
    // 지원 이력은 회사 단위 사실이라 목록 줄처럼 회사 이름 바로 뒤에 둔다.
    await expect(card).toContainText('가상회사 · 지원 이력 불합격(11/20) · 원티드 · 링크 판정');
    await expect(card.getByRole('link', { name: /지원 페이지 열기/ })).toHaveAttribute('href', 'https://www.wanted.co.kr/wd/1');
    // 별로예요는 이유를 고르게 하고, 고른 이유를 함께 보낸다(판정 정확도 측정용).
    let downBody: unknown;
    await page.route('**/api/recommendations/p1/feedback', route => { downBody = route.request().postDataJSON(); return route.fulfill({ json: { feedback: 'down', reason: '직무가 달라요', restored: false, hidden: true } }); });
    await card.getByRole('button', { name: '별로예요' }).click();
    // 저장 뒤 목록을 다시 읽는 응답까지 기다려야 아래에서 바꾼 목록 응답과 섞이지 않는다.
    const downRefetch = page.waitForResponse(res => new URL(res.url()).pathname === '/api/recommendations');
    await card.getByRole('group', { name: '별로인 이유' }).getByRole('button', { name: '직무가 달라요' }).click();
    await expect.poll(() => downBody).toEqual({ feedback: 'down', reason: '직무가 달라요' });
    await downRefetch;
    await page.unroute('**/api/recommendations/p1/feedback');
    // 미확인 직접 풀기: 원문에서 조건을 확인했으면 기본으로 보게 표시한다.
    // 저장 직후 목록을 다시 불러오므로 목록 응답을 먼저 확인된 상태로 바꿔 둔다.
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [{ ...item, confirmed: true }, excluded], lastJob: null } }));
    let confirmBody: unknown;
    await page.route('**/api/recommendations/p1/feedback', route => { confirmBody = route.request().postDataJSON(); return route.fulfill({ json: { feedback: null, reason: null, restored: false, confirmed: true, hidden: false } }); });
    await card.getByRole('button', { name: '조건 맞아요, 기본으로 보기' }).click();
    await expect.poll(() => confirmBody).toEqual({ confirmed: true });
    await page.unroute('**/api/recommendations/p1/feedback');
    // 직접 확인한 공고는 상세 창도 목록 줄처럼 기본으로 보이고, 본 이유는 서버 판정 그대로 둔다.
    await card.getByRole('button', { name: '닫기' }).click();
    await row('가상 프론트엔드').click();
    await expect(card.getByText('기본', { exact: true })).toBeVisible();
    await expect(card.getByText('직접 확인', { exact: true })).toBeVisible();
    await expect(card).toContainText('미확인으로 본 이유');
    await expect(card.getByRole('button', { name: '확인 취소' })).not.toHaveAttribute('aria-pressed');
    await page.unroute('**/api/recommendations');
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [item, excluded], lastJob: null } }));
    await card.getByRole('button', { name: '지원 현황에 저장' }).click();
    await expect(card.getByRole('button', { name: '지원 현황에 저장됨' })).toBeVisible();
    await card.getByRole('button', { name: '닫기' }).click();
    // 다시 열어도 같은 공고 URL의 지원 건이 있으면 저장됨으로 보인다(중복 저장 방지).
    await row('가상 프론트엔드').click();
    await expect(card.getByRole('button', { name: '지원 현황에 저장됨' })).toBeDisabled();
    await card.getByRole('button', { name: '닫기' }).click();
    // 분류별 건수와 고급 필터(출처·검색).
    await expect(page.getByRole('button', { name: '제외 1' })).toBeVisible();
    // 목록 줄에서 바로 지원 현황에 저장한다(상세를 열지 않음).
    const backend = page.getByRole('listitem').filter({ hasText: '가상 백엔드' });
    await backend.getByRole('button', { name: '저장', exact: true }).click();
    await expect(backend.getByRole('button', { name: '저장됨' })).toBeDisabled();
    await page.getByLabel('출처').selectOption('jobkorea');
    await expect(row('가상 프론트엔드')).toHaveCount(0);
    // 보기 조건(출처·정렬)은 이 기기에 기억해 다시 열어도 유지된다.
    await page.getByLabel('정렬').selectOption('분류순');
    await page.reload();
    await expect(page.getByLabel('출처')).toHaveValue('jobkorea');
    await expect(page.getByLabel('정렬')).toHaveValue('분류순');
    await page.getByLabel('출처').selectOption('전체');
    // 요구 연차순·직무순은 공고 요구 경력 하한·공고 직무로 묶는다.
    await page.getByLabel('정렬').selectOption('요구 연차순');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/신입·경력 무관/, /3년 이상/]);
    await page.getByLabel('정렬').selectOption('직무순');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/프론트엔드/, /백엔드/]);
    await page.getByLabel('정렬').selectOption('새 공고순');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/오늘 새로/, /처음 본 날 모름/]);
    await page.getByLabel('정렬').selectOption('내 선호순');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/선호에 맞음/, /선호 근거 없음/]);
    await page.getByLabel('정렬').selectOption('기업 규모순');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/50~299명/, /직원 수 미확인/]);
    // 같은 회사에 지원한 적이 있으면 줄에 가장 최근 지원 상태를 보인다.
    await expect(row('가상 프론트엔드')).toContainText('지원 이력 불합격(11/20)');
    await expect(row('가상 백엔드')).not.toContainText('지원 이력');
    await page.getByLabel('정렬').selectOption('마감순');
    await page.getByLabel('검색(제목·회사)').fill('다른회사');
    await expect(row('가상 백엔드')).toBeVisible();
    await expect(row('가상 프론트엔드')).toHaveCount(0);
    // 제외 공고는 상세 창에서 직접 복구할 수 있다.
    await row('가상 백엔드').click();
    await page.getByRole('dialog').getByRole('button', { name: '제외 복구' }).click();
    await expect.poll(() => feedbackBody).toEqual({ restored: true });
    await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();
    await page.getByLabel('검색(제목·회사)').fill('');
    await page.getByRole('button', { name: '도전' }).click();
    await expect(page.getByRole('heading', { name: '조건에 맞는 추천이 없어요' })).toBeVisible();
    await page.unroute('**/api/recommendations/p2/feedback');
    await page.unroute('**/api/recommendations');
    await page.goto('/');
    const saved = page.getByRole('listitem').filter({ hasText: '가상 프론트엔드' });
    await expect(saved.getByRole('combobox', { name: '상태' })).toHaveValue('미지원');
  } finally { await deleteAccount(page); }
});

test('마감된 공고는 지원 여부와 관계없이 추천 목록에서 빠지고, 다른 곳에서 시작한 갱신도 따라간다', async ({ page }) => {
  await signup(page, `e2e-rec3-${Date.now()}@example.com`);
  try {
    // 표시 규칙만 확인한다(추천·작업 응답은 모의, 실제 수집 아님).
    const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const base = { linkOnly: false, externalApplyUrl: null, company: '가상회사', alwaysHire: false, postingStatus: '모집중', companyType: null, employeeCount: null, checkedAt: '2026-11-07T00:00:00.000Z', classification: '기본', met: [], unmet: [], unknown: [], reason: '조건 맞음', hidden: false, evaluatedAt: '2026-11-07T00:00:00.000Z' };
    const past = Array.from({ length: 31 }, (_, i) => ({ ...base, postingId: `old${i}`, source: 'saramin', url: `https://www.saramin.co.kr/zf_user/jobs/view?rec_idx=${i}`, title: `지난 공고 ${i}`, deadline: at(-2 - i) }));
    const soon = { ...base, postingId: 'soon', source: 'wanted', url: 'https://www.wanted.co.kr/wd/9', title: '곧 마감 공고', deadline: at(3) };
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [...past, soon], lastJob: null } }));
    // 트레이·자동 갱신 등 다른 곳에서 시작한 갱신 작업.
    const job = { id: 'outside', kind: 'refresh', status: '실행중', errorCode: null, result: null, createdAt: '2026-11-07T00:00:00.000Z', finishedAt: null };
    await page.route('**/api/jobs/latest', route => route.fulfill({ json: { job, counts: null } }));
    await page.route('**/api/jobs/outside', route => route.fulfill({ json: job }));
    // 지난 공고 30은 지원 완료했어도 추천 목록에서는 빠진다(지원 현황에서 관리).
    expect((await page.request.post('/api/applications', { data: { company: '가상회사', roleTitle: '지난 공고 30', postingUrl: past[30]!.url, status: '지원 완료' }, headers: { origin: new URL(page.url()).origin } })).status()).toBe(201);
    await page.goto('/recommendations');
    await expect(page.getByRole('heading', { name: '7일 안에 마감' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: '곧 마감 공고' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '마감 지남' })).toHaveCount(0);
    await expect(page.getByRole('listitem').filter({ hasText: '지난 공고 30' })).toHaveCount(0);
    await expect(page.getByRole('listitem').filter({ hasText: '지난 공고 0' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '새로 가져오기' })).toBeDisabled();
    await expect(page.getByRole('status').filter({ hasText: '창을 닫아도 서버에서 계속합니다' })).toBeVisible();
    // 목록이 기억한 지난 작업보다 마지막 갱신이 나중이면 마지막 갱신 결과를 보인다.
    const old = { id: 'old', kind: 'refresh', status: '일부 실패', errorCode: null, result: { collected: 84, judged: 44 }, createdAt: '2026-11-06T00:00:00.000Z', finishedAt: '2026-11-06T00:30:00.000Z' };
    const done = { ...job, status: '성공', result: { collected: 74, judged: 51 }, finishedAt: '2026-11-07T00:20:00.000Z' };
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [soon], lastJob: old } }));
    await page.route('**/api/jobs/latest', route => route.fulfill({ json: { job: done, counts: null } }));
    await page.reload();
    await expect(page.getByRole('status').filter({ hasText: '성공: 공고 74건 확인' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: '일부 실패' })).toHaveCount(0);
    // 갱신 작업 없이 판정이 바뀌어도(내 AI 결과 뒤 재판정) 창을 띄워 둔 채 1분 안에 목록에 보인다.
    await page.clock.install();
    await page.reload();
    await expect(page.getByRole('listitem').filter({ hasText: '곧 마감 공고' })).toBeVisible();
    const fresh = { ...soon, postingId: 'fresh', url: 'https://www.wanted.co.kr/wd/10', title: '새로 들어온 공고' };
    await page.route('**/api/recommendations', route => route.fulfill({ json: { items: [soon, fresh], lastJob: old } }));
    await page.clock.runFor(61_000);
    await expect(page.getByRole('listitem').filter({ hasText: '새로 들어온 공고' })).toBeVisible();
  } finally { await deleteAccount(page); }
});

test('설정 내 AI 연결: Codex·Claude 연결 전 안내와 보낼 항목·경로 저장(실제 AI 호출 아님)', async ({ page }) => {
  await signup(page, `e2e-ai-${Date.now()}@example.com`);
  try {
    await page.goto('/#settings-ai');
    const dialog = page.getByRole('dialog', { name: '설정' });
    await expect(dialog.getByText('연결 전')).toHaveCount(2);
    await expect(dialog.getByText('codex login')).toBeVisible();
    await expect(dialog.getByText('claude', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('switch', { name: '메일 보내기(준비 중)' })).toBeDisabled();
    await dialog.getByRole('switch', { name: '공고 보내기' }).uncheck();
    await dialog.getByRole('switch', { name: 'Claude 쓰기' }).uncheck();
    await dialog.getByRole('button', { name: '저장' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '저장했어요' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('dialog', { name: '설정' }).getByRole('switch', { name: '공고 보내기' })).not.toBeChecked();
    await expect(page.getByRole('dialog', { name: '설정' }).getByRole('switch', { name: 'Claude 쓰기' })).not.toBeChecked();
    await expect(page.getByRole('dialog', { name: '설정' }).getByRole('switch', { name: 'Codex 쓰기' })).toBeChecked();
  } finally { await deleteAccount(page); }
});
