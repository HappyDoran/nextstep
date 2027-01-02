import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { politeGet } from '../dist/sources/http.js';
import * as wanted from '../dist/sources/wanted.js';

// 원티드 상세 App Router 모양: RSC 줄 문자열을 여러 push로 나눠 보낸다(실제 페이지도 객체 중간에서 끊긴다).
const page = data => {
  const flight = `5:["$","div",null,{"children":["$","$L6",null,${JSON.stringify(data)}]}]\n`;
  const cut = Math.floor(flight.length / 2);
  return `<html><script>self.__next_f.push([0])</script>${[flight.slice(0, cut), flight.slice(cut)].map(s => `<script>self.__next_f.push([1,${JSON.stringify(s)}])</script>`).join('')}</html>`;
};

test('차단 응답을 받은 호스트에는 다시 요청하지 않는다', async () => {
  let hits = 0;
  const server = createServer((_req, res) => { hits++; res.writeHead(429).end(); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/a`;
    assert.equal((await politeGet(url)).code, 'blocked');
    assert.deepEqual(await politeGet(url.replace('/a', '/b')), { code: 'blocked' });
    assert.equal(hits, 1);
  } finally { server.close(); }
});

test('원티드 상세에서 마감·상시·경력·원격·외부 지원 URL을 읽고 기업 규모는 미확인으로 둔다', () => {
  const base = { id: 1, position: '가상 프론트엔드', status: 'active', company: { company_name: '가상회사' }, address: { location: '서울', district: '강남구' }, career: { annual_from: 2, annual_to: 6, is_newbie: false, is_expert: true }, is_remote_work: false, out_link: 'https://careers.example.com/1', due_time: '2026-12-01', main_tasks: '업무', requirements: '자격', preferred_points: '우대' };
  const parsed = wanted.parseDetail('1', page({ initialData: base }));
  // 날짜만 오는 마감은 그날 KST 끝으로 본다(UTC 자정으로 읽으면 KST 오전 9시에 마감 처리된다).
  assert.equal(parsed.deadline, '2026-12-01T23:59:59+09:00');
  assert.equal(wanted.parseDetail('1', page({ initialData: { ...base, due_time: '2026-12-01T00:00:00' } })).deadline, '2026-12-01T23:59:59+09:00');
  assert.equal(parsed.alwaysHire, false);
  assert.deepEqual(parsed.careers, [{ type: 'EXPERIENCED', fromYears: 2, toYears: 6 }]);
  assert.equal(parsed.location, '서울 강남구');
  assert.equal(parsed.externalApplyUrl, 'https://careers.example.com/1');
  assert.equal(parsed.employeeCount, null);
  const always = wanted.parseDetail('1', page({ initialData: { ...base, due_time: null, out_link: 'javascript:x', career: { is_newbie: true, is_expert: true } } }));
  assert.equal(always.alwaysHire, true);
  // 닫힌 공고는 마감일이 없어도 상시가 아니라 마감(확인 시각)으로 둔다.
  const closed = wanted.parseDetail('1', page({ initialData: { ...base, status: 'close', due_time: null } }));
  assert.equal(closed.alwaysHire, false);
  assert.ok(Date.parse(closed.deadline) <= Date.now());
  assert.equal(always.externalApplyUrl, null);
  assert.equal(always.careers[0].type, 'ANY');
  assert.deepEqual(wanted.parseDetail('2', page({ initialData: base })), { code: 'parse_failed' });
  // 문자열 안의 중괄호·따옴표는 객체 끝으로 보지 않는다.
  assert.equal(wanted.parseDetail('1', page({ initialData: { ...base, main_tasks: '"}{ 업무' } })).body.mainTasks, '"}{ 업무');
  assert.deepEqual(wanted.parseDetail('1', '<html></html>'), { code: 'parse_failed' });
  assert.deepEqual(wanted.listIds('{"data":[{"id":5},{"id":"x"}]}'), ['5']);
});

test('원티드 회사 페이지는 필터(제외 회사·채용 아님 포함)를 통과한 공고와 링크 추가에만 받고, 재확인은 받지 않는다', async () => {
  const detail = (id, location, position = `공고 ${id}`, company = '가상회사') => page({ initialData: { id, position, status: 'active', company: { company_name: company, company_id: 90 + id }, address: { location }, main_tasks: '업무' } });
  const details = { '/wd/1': detail(1, '부산'), '/wd/2': detail(2, '서울'), '/wd/3': detail(3, '서울', '프론트엔드 부트캠프 5기 교육생 모집'), '/wd/4': detail(4, '서울', '공고 4', '제외회사') };
  const urls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    urls.push(new URL(url).pathname);
    const path = new URL(url).pathname;
    const text = path.startsWith('/api/') ? '{"data":[{"id":1},{"id":2},{"id":3},{"id":4}]}' : details[path] ?? '"employee":{"total":58}';
    return { ok: true, status: 200, text: async () => text };
  };
  try {
    const f = { jobFamilies: ['프론트엔드'], experiences: [], regions: ['서울'], remoteOk: false, employmentTypes: [], careerMax: null, skills: [], summary: '', excludeCompanies: ['제외회사'] };
    const { postings } = await wanted.collectWanted('프론트엔드', 5, f);
    assert.deepEqual(postings.map(p => [p.sourceId, p.employeeCount]), [['2', 58]]);
    assert.deepEqual(urls.slice(1), ['/wd/1', '/wd/2', '/company/92', '/wd/3', '/wd/4']);
    urls.length = 0;
    // 마감 재확인(링크 아님)은 상세만 읽는다.
    assert.equal((await wanted.fetchWanted('1')).employeeCount, null);
    assert.deepEqual(urls, ['/wd/1']);
    urls.length = 0;
    // 사용자가 링크로 넣은 공고는 필터와 상관없이 회사 페이지 직원 수를 받는다.
    assert.equal((await wanted.fetchWanted('1', true)).employeeCount, 58);
    assert.deepEqual(urls, ['/wd/1', '/company/91']);
  } finally { globalThis.fetch = original; }
});

test('사용자 선호 필터: 출처 요청 조건과 수집 후 지역·경력·고용 형태 거르기', async () => {
  const { regionOk, careerOk, employmentOk } = await import('../dist/sources/filter.js');
  const { wantedListQuery } = await import('../dist/sources/wanted.js');
  const { jobkoreaSearchUrl } = await import('../dist/sources/jobkorea.js');
  const base = { jobFamilies: ['프론트엔드'], experiences: [], regions: [], remoteOk: false, employmentTypes: [], careerMax: null, skills: [], summary: '' };
  const f = { ...base, regions: ['서울', '경기 성남시'], careerMax: 2, employmentTypes: ['정규직'] };
  // 지역: 비우면 전국, 시·군·구까지 앞부분 일치, 근무지 미기재는 통과, 원격 허용이면 전면 원격 통과.
  assert.equal(regionOk({ location: '경기 하남시', remote: false, careers: [] }, base), true);
  assert.equal(regionOk({ location: '서울특별시 강남구', remote: false, careers: [] }, f), true);
  assert.equal(regionOk({ location: '경기 성남시 분당구', remote: false, careers: [] }, f), true);
  assert.equal(regionOk({ location: '경기 하남시', remote: false, careers: [] }, f), false);
  assert.equal(regionOk({ location: null, remote: null, careers: [] }, f), true);
  assert.equal(regionOk({ location: '부산', remote: true, careers: [] }, { ...f, remoteOk: true }), true);
  // 경력: 요구 하한이 상한을 넘는 경력직만 제외.
  assert.equal(careerOk({ location: null, remote: null, careers: [{ type: 'EXPERIENCED', fromYears: 3, toYears: null }] }, f), false);
  assert.equal(careerOk({ location: null, remote: null, careers: [{ type: 'EXPERIENCED', fromYears: 1, toYears: 5 }] }, f), true);
  assert.equal(careerOk({ location: null, remote: null, careers: [{ type: 'NEWBIE', fromYears: null, toYears: null }] }, f), true);
  // 고용 형태: 미기재는 통과.
  assert.equal(employmentOk({ location: null, remote: null, careers: [], employmentTypes: ['프리랜서'] }, f), false);
  assert.equal(employmentOk({ location: null, remote: null, careers: [], employmentTypes: ['미기재'] }, f), true);
  // 출처 요청: 원티드는 시·도와 연차 범위, 잡코리아는 경력 범위·정규직.
  const q = wantedListQuery('프론트엔드', 15, f);
  assert.deepEqual(q.getAll('locations'), ['seoul.all', 'gyeonggi.all']);
  assert.deepEqual(q.getAll('years'), ['0', '2']);
  assert.deepEqual(wantedListQuery('프론트엔드', 15, { ...f, remoteOk: true }).getAll('locations'), ['all']);
  const u = new URL(jobkoreaSearchUrl('프론트엔드', f));
  assert.equal(u.searchParams.get('careerMax'), '2');
  assert.equal(u.searchParams.get('jobtype'), '1');
});

test('점핏 상세의 마감·상시·경력·근무지·본문을 읽고 기업 규모는 미확인으로 둔다', async () => {
  const jumpit = await import('../dist/sources/jumpit.js');
  const detail = { title: '가상 백엔드 개발자', companyName: '가상회사', newcomer: true, minCareer: 2, maxCareer: 5, closedAt: '2026-12-13 23:59:59', alwaysOpen: false, location: '서울 금천구 가상로 1, 4층', responsibility: '- API 개발', qualifications: '- Java 실무 2년', preferredRequirements: '' };
  const p = jumpit.parseDetail('55566561', JSON.stringify({ result: detail }));
  assert.equal(p.url, 'https://jumpit.saramin.co.kr/position/55566561');
  assert.equal(p.deadline, '2026-12-13T23:59:59+09:00');
  assert.equal(p.location, '서울 금천구');
  assert.deepEqual(p.careers, [{ type: 'NEWBIE', fromYears: null, toYears: null }, { type: 'EXPERIENCED', fromYears: 2, toYears: 5 }]);
  assert.equal(p.companyType, null);
  assert.match(p.body, /\[자격 요건\]\n- Java 실무 2년/);
  assert.equal(jumpit.parseDetail('1', JSON.stringify({ result: { ...detail, alwaysOpen: true } })).alwaysHire, true);
  assert.deepEqual(jumpit.parseDetail('1', JSON.stringify({ result: {} })), { code: 'parse_failed' });
  assert.deepEqual(jumpit.listItems('{"result":{"positions":[{"id":1},{"id":"x"}]}}').map(i => i.id), [1]);
});

test('연결이 한 번 끊기면 같은 간격을 두고 한 번만 다시 요청한다', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; if (calls === 1) throw new TypeError('fetch failed'); return { ok: true, status: 200, text: async () => 'ok' }; };
  try {
    assert.deepEqual(await politeGet('https://retry.example/a'), { text: 'ok' });
    assert.equal(calls, 2);
    calls = -10;
    globalThis.fetch = async () => { calls++; throw new TypeError('fetch failed'); };
    assert.deepEqual(await politeGet('https://retry.example/b'), { code: 'network' });
    assert.equal(calls, -8, '두 번까지만 시도');
  } finally { globalThis.fetch = original; }
});

test('출처 마감 값을 시각대 있는 ISO로 맞추고 읽을 수 없으면 미확인(null)으로 둔다', async () => {
  const { kstDeadline } = await import('../dist/sources/http.js');
  assert.equal(kstDeadline('2026-12-01'), '2026-12-01T23:59:59+09:00');
  assert.equal(kstDeadline('2026-12-01T18:00:00'), '2026-12-01T18:00:00+09:00');
  assert.equal(kstDeadline('2026-12-01 18:00:00'), '2026-12-01T18:00:00+09:00');
  assert.equal(kstDeadline('2026-12-01T09:00:00.000Z'), '2026-12-01T09:00:00.000Z');
  assert.equal(kstDeadline('2026-12-01T23:59:59+09:00'), '2026-12-01T23:59:59+09:00');
  assert.equal(kstDeadline('채용시 마감'), null);
  assert.equal(kstDeadline(null), null);
});

test('응답 본문을 읽다 실패하면(시간 초과 등) 예외 대신 연결 실패로 돌려준다', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); } });
  try {
    assert.deepEqual(await politeGet('https://body-timeout.example/a'), { code: 'network' });
  } finally { globalThis.fetch = original; }
});

test('검색어: 직무 기본어 → 선호 기술(없으면 프로필 기술 앞 2개) → 다른 이름, 같은 공고는 회사·제목으로 알아본다', async () => {
  const { searchWords, postingKey } = await import('../dist/sources/filter.js');
  assert.deepEqual(searchWords('앱 개발', { skills: ['Swift', 'Kotlin', 'Java'], preferredSkills: [] }), ['앱 개발', '앱 개발 Swift', '앱 개발 Kotlin', 'iOS 개발자', 'Android 개발자', 'Flutter']);
  assert.deepEqual(searchWords('기획', { skills: ['Figma'], preferredSkills: ['SQL'] }), ['서비스 기획', '서비스 기획 SQL', '프로덕트 매니저']);
  assert.equal(postingKey('(주)휴넷', '[휴넷] IOS 앱 개발자 [정규직/경력]'), postingKey('휴넷', 'iOS 앱개발자'));
  assert.notEqual(postingKey('휴넷', '백엔드 개발자 (신입)'), postingKey('휴넷', '백엔드 개발자 (경력)'));
});

test('이미지 본문: https 이미지 주소만 앞 6장까지 모으고, 글자 인식 잡음 줄(글자 6자 미만)은 뺀다', async () => {
  const { imageUrls } = await import('../dist/sources/http.js');
  const { cleanOcrText } = await import('../dist/documents/ocr.js');
  const html = `<img src="https://a.example.com/1.png?x=1&amp;y=2"><IMG alt="" src='https://a.example.com/2.jpg'><img src="http://a.example.com/3.png"><img src="https://a.example.com/1.png?x=1&amp;y=2">`
    + Array.from({ length: 8 }, (_, i) => `<img src="https://b.example.com/${i}.png">`).join('');
  const urls = imageUrls(html);
  assert.deepEqual(urls.slice(0, 2), ['https://a.example.com/1.png?x=1&y=2', 'https://a.example.com/2.jpg']);
  assert.equal(urls.length, 6);
  assert.equal(urls.some(u => u.startsWith('http:')), false);
  assert.equal(cleanOcrText('ㆍ React 실무 3년 이상\n=|\nm\n오\n우리는 이렇게 일해요'), 'ㆍ React 실무 3년 이상\n우리는 이렇게 일해요');
  // 조건 절 제목 줄(오인식 포함)과 글머리표 짧은 조건 줄은 남기고, 장식 잡음은 뺀다.
  assert.equal(cleanOcrText('자격요건\n* Figma\n[우데사항]\n우대 사항\n- Go\nSS ==\n~ ㅡ =\n| |l |\n@ 으 ~ ㆍ'), '자격요건\n* Figma\n[우데사항]\n우대 사항\n- Go');
});

test('이미지 본문: 일시 실패(받기 실패·차단·이미지 아님·글자 인식 오류)면 읽은 글이 100자 미만일 때 던지고, 영구 실패(404)는 읽은 것으로 쳐 못 읽음(null)이다', async () => {
  const { imageBodyText } = await import('../dist/sources/image-body.js');
  const original = globalThis.fetch;
  const headers = type => ({ get: name => name === 'content-type' ? type : null });
  const image = { ok: true, status: 200, headers: headers('image/png'), arrayBuffer: async () => new ArrayBuffer(4) };
  const responses = {
    ok: async () => image,
    network: async () => { throw new TypeError('fetch failed'); },
    blocked: async () => ({ ok: false, status: 429, headers: headers(null) }),
    missing: async () => ({ ok: false, status: 404, headers: headers(null) }),
    html: async () => ({ ok: true, status: 200, headers: headers('text/html'), arrayBuffer: async () => new ArrayBuffer(4) }),
  };
  let fetched = 0;
  globalThis.fetch = async url => { fetched++; return responses[new URL(url).pathname.slice(1)](); };
  const short = async () => '자격요건 React 3년';
  const long = async () => 'React 실무 경험 3년 이상 '.repeat(8);
  const urls = names => names.map(n => `https://img.example.com/${n}`);
  try {
    await assert.rejects(imageBodyText(urls(['ok', 'network']), 'https://example.com', short), /image_unread/);
    // 403·429를 준 호스트는 같은 프로세스에서 다시 요청하지 않는다(일시 실패라 던짐).
    await assert.rejects(imageBodyText(['https://cdn.blocked.example/blocked'], 'https://example.com', short), /image_unread/);
    fetched = 0;
    await assert.rejects(imageBodyText(['https://cdn.blocked.example/ok'], 'https://example.com', long), /image_unread/);
    assert.equal(fetched, 0);
    await assert.rejects(imageBodyText(urls(['ok']), 'https://example.com', async () => null), /image_unread/);
    // 200인데 이미지가 아닌 응답(차단 페이지·캡차 HTML)도 일시 실패다.
    await assert.rejects(imageBodyText(urls(['html']), 'https://example.com', short), /image_unread/);
    assert.equal(await imageBodyText(urls(['ok', 'missing']), 'https://example.com', short), null);
    assert.equal(await imageBodyText(urls(['ok']), 'https://example.com', long), ('React 실무 경험 3년 이상 '.repeat(8)).trim());
    // 뒤쪽 이미지가 일시 실패해도 앞에서 100자 이상 읽었으면 그 글을 쓴다.
    assert.equal(await imageBodyText(urls(['ok', 'network']), 'https://example.com', long), ('React 실무 경험 3년 이상 '.repeat(8)).trim());
    // 앞 이미지(스페이서·추적 픽셀)가 일시 실패해도 뒤 이미지를 읽는다.
    assert.equal(await imageBodyText(urls(['html', 'ok']), 'https://example.com', long), ('React 실무 경험 3년 이상 '.repeat(8)).trim());
    // 공고당 2분이 지나 글자 인식을 못 한 이미지가 남으면 일시 실패다(못 읽음 표시 안 함).
    const now = Date.now;
    const slow = async () => { const later = now() + 121_000; Date.now = () => later; return '자격요건 React 3년'; };
    try { await assert.rejects(imageBodyText(urls(['ok', 'ok']), 'https://example.com', slow), /image_unread/); } finally { Date.now = now; }
  } finally { globalThis.fetch = original; }
});

test('채용 절차: 제목 뒤 화살표 줄을 단계로 읽고, 절차가 아닌 화살표·제목 없는 줄은 읽지 않는다', async () => {
  const { parseProcess } = await import('../dist/sources/process.js');
  assert.deepEqual(parseProcess('[전형절차]\r\n 전형절차 : 서류전형 → 1차면접 → 인적성검사 → 2차면접 → 최종합격\r\n\r\n• 필요 시 레퍼런스 체크'), ['서류전형', '1차면접', '인적성검사', '2차면접', '최종합격']);
  // 사람인 본문은 공백이 한 칸으로 합쳐져 들어온다.
  assert.deepEqual(parseProcess('경조 휴가 지원 채용절차 ・지원서 제출 → 인터뷰 전형 → 처우 협의 → 최종합격 ・모든 입사자는 90일의 수습 기간'), ['지원서 제출', '인터뷰 전형', '처우 협의', '최종합격']);
  assert.deepEqual(parseProcess('Hiring Process\n서류 전형 > 과제 전형 > 기술 면접 > 컬처핏 면접 > 최종 합격\n\n[참고]'), ['서류 전형', '과제 전형', '기술 면접', '컬처핏 면접', '최종 합격']);
  assert.equal(parseProcess('React → Next.js 전환 경험이 있으신 분 → 우대'), null);
  assert.equal(parseProcess('채용 전형 결과는 합격 여부와 관계없이 7일 이내 안내합니다.'), null);
  assert.equal(parseProcess(null), null);
  // 실제 형식(2027-01-02): 제목이 두 번, 마지막 단계 뒤 이모지 안내, 절차 전용 칸의 '-' 구분.
  assert.deepEqual(parseProcess('전형방법 및 제출서류 전형절차 서류전형 → 1차면접 → 2차면접(필요시) → 최종합격 ※ 일정 조율'), ['서류전형', '1차면접', '2차면접(필요시)', '최종합격']);
  assert.deepEqual(parseProcess('채용 절차 서류전형 → 1차면접 → 2차면접 → 최종합격 🛎️ 유의사항 허위 기재 시'), ['서류전형', '1차면접', '2차면접', '최종합격']);
  assert.deepEqual(parseProcess('서류전형 - 실무면접 - 인성검사 - 임원면접 -채용검진 - 최종합격\r\n• 근무지역 : 서울', true), ['서류전형', '실무면접', '인성검사', '임원면접', '채용검진', '최종합격']);
  assert.equal(parseProcess('서류 통과자에 한해 개별 연락 후 대면 면접', true), null);
  assert.deepEqual(parseProcess('■ 서류전형 > 인·적성검사 > 과제 또는 라이브 코딩(필요시) > 최종합격', true), ['서류전형', '인·적성검사', '과제 또는 라이브 코딩(필요시)', '최종합격']);
});

test('원티드: 상세의 회사 ID·절차 칸(hire_rounds)을 읽고, 회사 페이지에서 직원 수를 읽는다', async () => {
  const { parseProcess } = await import('../dist/sources/process.js');
  const base = { id: 3, position: '가상 프론트엔드', status: 'active', company: { company_name: '가상회사', company_id: 77 }, hire_rounds: '• 지원서 제출 ＞ 인터뷰 전형 ＞ 처우 협의 ＞ 최종합격\n• 모든 입사자는 수습 90일', main_tasks: '업무', requirements: '자격', preferred_points: '우대' };
  const parsed = wanted.parseDetail('3', page({ initialData: base }));
  assert.equal(parsed.companyId, 77);
  assert.deepEqual(parseProcess(parsed.processText, true), ['지원서 제출', '인터뷰 전형', '처우 협의', '최종합격']);
  // 회사 페이지는 RSC 조각 안에 이스케이프된 JSON으로 온다(2027-01-02 실제 형식).
  assert.equal(wanted.parseEmployees('x\\"employee\\":{\\"total\\":58,\\"hired\\":null,\\"source\\":\\"NPS\\"}'), 58);
  assert.equal(wanted.parseEmployees('"employee":{"total":0}'), null);
  assert.equal(wanted.parseEmployees('<html></html>'), null);
});
