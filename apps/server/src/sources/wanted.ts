// wanted 공개 페이지 해석. 수집 정책(모드)은 호출하는 쪽이 확인한다.
import type { JobFamily, Profile } from '@nextstep/contracts';
import type { Career, CollectedPosting, CollectFailure } from './types.js';
import { kstDeadline, politeGet } from './http.js';
import { isNotHiring, passesFilter } from './filter.js';

export const ORIGIN = 'https://www.wanted.co.kr';
export const PER_ROLE = 3;
// 원티드 직무 태그 ID(2026-11-07 목록 응답으로 확인, 서버 개발자 872·QA 676은 2026-11-14 확인).
export const ROLES: Record<JobFamily, number[]> = { 프론트엔드: [669], '앱 개발': [677, 678, 10111], 디자인: [597, 599], 기획: [559, 565], 백엔드: [872], QA: [676] };

export type WantedPosting = {
  id: string;
  url: string;
  title: string;
  company: string;
  deadline: string | null;
  alwaysHire: boolean;
  active: boolean;
  careers: Career[];
  location: string | null;
  remote: boolean | null;
  externalApplyUrl: string | null;
  // 원티드 상세에는 기업 유형·직원 수가 없다. 직원 수는 회사 페이지에서 따로 읽는다(collectWanted, 필터 통과 공고만).
  companyType: null;
  employeeCount: null;
  companyId: number | null;
  processText: string | null;
  body: { mainTasks: string; requirements: string; preferred: string };
};

type Detail = {
  id?: number;
  position?: string;
  status?: string;
  due_time?: string | null;
  company?: { company_name?: string; company_id?: number };
  hire_rounds?: string | null;
  address?: { location?: string; district?: string } | null;
  career?: { annual_from?: number | null; annual_to?: number | null; is_newbie?: boolean; is_expert?: boolean } | null;
  is_remote_work?: boolean | null;
  out_link?: string | null;
  main_tasks?: string;
  requirements?: string;
  preferred_points?: string;
};

export function listIds(json: string) {
  const data = (JSON.parse(json) as { data?: { id?: number }[] }).data ?? [];
  return data.map(item => String(item.id)).filter(id => /^\d+$/.test(id));
}

// 원티드 상세는 2026-12-23께 App Router로 바뀌어 __NEXT_DATA__가 없어졌다. 같은 모양의 initialData가 RSC 스트림(self.__next_f.push) 안에 있어 그 객체만 잘라 읽는다.
function initialData(html: string): Detail | undefined {
  const flight = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map(m => JSON.parse(m[1]!) as string).join('');
  const key = '"initialData":';
  const start = flight.indexOf(`${key}{`) + key.length;
  if (start < key.length) return undefined;
  let depth = 0;
  let inString = false;
  for (let i = start; i < flight.length; i++) {
    const c = flight[i];
    if (inString) { if (c === '\\') i++; else if (c === '"') inString = false; }
    else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(flight.slice(start, i + 1)) as Detail;
  }
  return undefined;
}

export function parseDetail(id: string, html: string): WantedPosting | { code: 'parse_failed' } {
  let d: Detail | undefined;
  try {
    d = initialData(html);
  } catch {
    return { code: 'parse_failed' };
  }
  if (!d?.position || !d.company?.company_name || String(d.id) !== id) return { code: 'parse_failed' };
  const c = d.career;
  const careers: WantedPosting['careers'] = [];
  if (c?.is_newbie && !c.is_expert) careers.push({ type: 'NEWBIE', fromYears: null, toYears: null });
  else if (c?.is_expert) careers.push({ type: c.is_newbie ? 'ANY' : 'EXPERIENCED', fromYears: c.annual_from ?? null, toYears: c.annual_to ?? null });
  const location = [d.address?.location, d.address?.district].filter(Boolean).join(' ') || null;
  return {
    id,
    url: `${ORIGIN}/wd/${id}`,
    title: d.position,
    company: d.company.company_name,
    // 원티드는 마감일 없는 공고를 상시로 표시한다. 이미 닫힌 공고는 마감일이 없으면 확인한 시각을 마감으로 둔다(상시·모집중으로 보이지 않게).
    // 새 페이지는 날짜만 있는 마감을 T00:00:00으로 보낸다. 그날 0시에 닫히지 않게 날짜로 읽는다.
    deadline: kstDeadline(d.due_time?.replace(/T00:00:00$/, '')) ?? (d.status === 'active' ? null : new Date().toISOString()),
    alwaysHire: d.status === 'active' && !d.due_time,
    active: d.status === 'active',
    careers,
    location,
    remote: typeof d.is_remote_work === 'boolean' ? d.is_remote_work : null,
    externalApplyUrl: d.out_link && /^https:\/\//.test(d.out_link) ? d.out_link : null,
    companyType: null,
    employeeCount: null,
    companyId: d.company.company_id ?? null,
    processText: d.hire_rounds ?? null,
    body: { mainTasks: d.main_tasks ?? '', requirements: d.requirements ?? '', preferred: d.preferred_points ?? '' },
  };
}


async function wantedDetail(id: string): Promise<{ posting: CollectedPosting; companyId: number | null } | CollectFailure> {
  const page = await politeGet(`${ORIGIN}/wd/${id}`);
  if ('code' in page) return { source: 'wanted', id, code: page.code };
  const p = parseDetail(id, page.text);
  if ('code' in p) return { source: 'wanted', id, code: p.code };
  const body = [`[주요업무]\n${p.body.mainTasks}`, `[자격요건]\n${p.body.requirements}`, `[우대사항]\n${p.body.preferred}`].join('\n\n');
  return {
    companyId: p.companyId,
    posting: {
      source: 'wanted', sourceId: id, url: p.url, title: p.title, company: p.company, deadline: p.deadline, alwaysHire: p.alwaysHire,
      location: p.location, remote: p.remote, careers: p.careers, companyType: null, employeeCount: null, externalApplyUrl: p.externalApplyUrl,
      body: p.active ? body : null, bodyFailure: p.active ? null : 'closed', processText: p.processText,
    },
  };
}

// 링크 추가(link)·밤 마감 재확인용. 회사 페이지는 사용자가 직접 고른 링크 추가에서만 받는다
// (재확인은 직원 수 null, 저장된 값은 upsertPosting이 지우지 않음).
export async function fetchWanted(id: string, link = false): Promise<CollectedPosting | CollectFailure> {
  const r = await wantedDetail(id);
  if ('code' in r) return r;
  if (link && r.companyId) r.posting.employeeCount = await companyEmployees(r.companyId);
  return r.posting;
}

// 회사 페이지(/company/:id, robots 허용)의 직원 수. 국민연금 가입자 수 기준이라 실제보다 적을 수 있다(2027-01-02 확인: 포스타입 58명, source NPS).
// ponytail: 프로세스 메모리 캐시(재시작하면 다시 받음). 회사당 한 번이면 충분해 DB에 두지 않는다.
const employees = new Map<number, number | null>();
export function parseEmployees(html: string) {
  const n = Number(html.match(/\\?"employee\\?":\{\\?"total\\?":(\d+)/)?.[1]);
  return n > 0 ? n : null;
}
async function companyEmployees(id: number) {
  if (!employees.has(id)) {
    const page = await politeGet(`${ORIGIN}/company/${id}`);
    employees.set(id, 'text' in page ? parseEmployees(page.text) : null);
  }
  return employees.get(id)!;
}

// 원티드 목록의 시·도 지역 값(서울·경기 성남시 실제 확인, 나머지는 같은 규칙).
const LOCATIONS: Record<string, string> = { 서울: 'seoul', 경기: 'gyeonggi', 인천: 'incheon', 부산: 'busan', 대구: 'daegu', 대전: 'daejeon', 광주: 'gwangju', 울산: 'ulsan', 세종: 'sejong', 강원: 'gangwon', 충북: 'chungbuk', 충남: 'chungnam', 전북: 'jeonbuk', 전남: 'jeonnam', 경북: 'gyeongbuk', 경남: 'gyeongnam', 제주: 'jeju' };

// 사용자 필터를 목록 요청에 넣는다. 원격 허용이거나 모르는 지역이면 전체로 받고 수집 후 거른다.
export function wantedListQuery(family: JobFamily, limit: number, f: Profile) {
  const sido = f.regions.map(r => LOCATIONS[r.trim().split(/\s+/)[0]!]);
  const query = new URLSearchParams({ country: 'kr', limit: String(limit), job_sort: 'job.latest_order' });
  if (!f.regions.length || f.remoteOk || sido.some(s => !s)) query.append('locations', 'all');
  else for (const s of new Set(sido)) query.append('locations', `${s}.all`);
  if (f.careerMax === null) query.append('years', '-1');
  else { query.append('years', '0'); query.append('years', String(f.careerMax)); }
  for (const tag of ROLES[family]) query.append('tag_type_ids', String(tag));
  return query;
}

// 이미 분석해 둔 공고(skip)는 상세를 다시 받지 않고 세지도 않아 새 공고로 자리를 채운다(사용자 요청 2026-11-27, 마감은 0시 재확인이 본다).
export async function collectWanted(family: JobFamily, limit: number, f: Profile, skip: (id: string) => boolean = () => false) {
  const postings: CollectedPosting[] = [];
  const failures: CollectFailure[] = [];
  // 수집 후 거르는 몫과 이미 분석한 공고를 생각해 목록은 넉넉히(최대 100건) 받고 상세는 세 배까지 본다.
  const list = await politeGet(`${ORIGIN}/api/v4/jobs?${wantedListQuery(family, Math.min(100, limit * 6), f)}`, { accept: 'application/json' });
  if ('code' in list) return { postings, failures: [{ source: 'wanted' as const, code: list.code }] };
  for (const id of listIds(list.text).filter(id => !skip(id)).slice(0, limit * 3)) {
    if (postings.length >= limit) break;
    const r = await wantedDetail(id);
    if ('code' in r) { failures.push(r); continue; }
    // 회사 페이지는 필터를 통과한 공고에만 받는다(약관 위험 검토 2027-01-02). 고용 형태는 본문 추출 전이라 미기재로 통과.
    if (!passesFilter(r.posting, f) || isNotHiring(r.posting.title)) continue;
    if (r.companyId) r.posting.employeeCount = await companyEmployees(r.companyId);
    postings.push(r.posting);
  }
  return { postings, failures };
}
