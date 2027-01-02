// 사람인 공개 페이지 해석. robots.txt가 허용한 검색 목록(/zf_user/search)과 공고 상세(/zf_user/jobs/view·relay/view-detail)만 읽는다.
// OpenAPI 승인 전까지의 1차 수집 경로다(2026-11-10 사용자 결정).
import type { JobFamily, Profile } from '@nextstep/contracts';
import type { Career, CollectedPosting, CollectFailure } from './types.js';
import { htmlText, imageUrls, politeGet } from './http.js';
import { careerOk, regionOk, searchWords } from './filter.js';

export const ORIGIN = 'https://www.saramin.co.kr';

export type SaraminPosting = Omit<CollectedPosting, 'body' | 'bodyFailure'>;

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

export function listPostingIds(html: string) {
  return [...new Set([...html.matchAll(/class="item_recruit" value="(\d+)"/g)].map(m => m[1]!))];
}

// 검색이 받는 조건(실제 확인): 정규직(job_type=1). 경력은 여러 값을 함께 주면 신입만 돌아와 수집 후 거른다. 지역은 상세에서 거른다.
export function saraminSearchUrl(word: string, f: Profile) {
  const q = new URLSearchParams({ searchword: word, recruitPageCount: '50' });
  if (f.employmentTypes.length === 1 && f.employmentTypes[0] === '정규직') q.set('job_type', '1');
  return `${ORIGIN}/zf_user/search/recruit?${q}`;
}

// 핵심 정보의 경력 표기: '신입', '경력 3년 ↑', '경력 4~10년', '신입·경력 3년 ↓', '경력무관(신입포함)'.
export function parseCareers(raw: string): Career[] {
  if (/무관/.test(raw)) return [{ type: 'ANY', fromYears: null, toYears: null }];
  const careers: Career[] = [];
  if (raw.includes('신입')) careers.push({ type: 'NEWBIE', fromYears: null, toYears: null });
  const exp = raw.match(/경력\s*(?:(\d+)\s*~\s*(\d+)\s*년|(\d+)\s*년\s*([↑↓]))?/);
  if (exp) {
    const [, from, to, n, dir] = exp;
    const years = from ? [Number(from), Number(to)] : n ? (dir === '↑' ? [Number(n), null] : [null, Number(n)]) : [null, null];
    careers.push({ type: 'EXPERIENCED', fromYears: years[0] ?? null, toYears: years[1] ?? null });
  }
  return careers;
}

export function companyInfo(html: string) {
  const dd = (label: string) => { const m = html.match(new RegExp(`<dt>\\s*${label}[\\s\\S]{0,40}?</dt>\\s*<dd[^>]*>([\\s\\S]*?)</dd>`)); return m ? text(m[1]!) : ''; };
  const count = dd('사원수').match(/^([\d,]+)\s*명/)?.[1];
  return { companyType: dd('기업형태').slice(0, 100) || null, employeeCount: count ? Number(count.replace(/,/g, '')) || null : null };
}

export function parsePosting(id: string, html: string): SaraminPosting | { code: 'parse_failed' } {
  const title = html.match(/class="tit_job">([\s\S]*?)<\/h1>/)?.[1];
  // 회사 링크의 속성 순서가 공고마다 다르다(2026-11-27 'class="company" title=...' 형식으로 해석 실패 2건).
  const company = html.match(/<a\b[^>]*\bclass="company"[^>]*>/)?.[0].match(/title="([^"]*)"/)?.[1];
  if (!title || !company) return { code: 'parse_failed' };
  const summary = html.slice(html.indexOf('jv_cont jv_summary'), html.indexOf('jv_cont jv_howto'));
  const facts = Object.fromEntries([...summary.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(m => [text(m[1]!), text(m[2]!)]));
  // 마감일이 없으면 상시·채용시 마감이다.
  const end = html.match(/<dt class="end">마감일<\/dt>\s*<dd>(\d{4})\.(\d{2})\.(\d{2}) (\d{2}:\d{2})<\/dd>/);
  const area = html.match(/jv_location"[^>]*data-address="([^"]*)"/)?.[1] ?? facts['근무지역'] ?? '';
  return {
    source: 'saramin', sourceId: id, url: `${ORIGIN}/zf_user/jobs/view?rec_idx=${id}`,
    title: text(title), company: text(company),
    deadline: end ? `${end[1]}-${end[2]}-${end[3]}T${end[4]}:59+09:00` : null, alwaysHire: !end,
    // 근무지는 우편번호를 빼고 주소 앞부분(시·구)만 쓴다.
    location: text(area).replace(/^\(\d+\)\s*/, '').replace(/지도보기/, '').split(/\s+/).slice(0, 2).join(' ') || null,
    remote: null,
    careers: parseCareers(facts['경력'] ?? ''),
    // 공고 페이지 기업정보 칸: '기업형태 중소기업, 스타트업, 주식회사', '사원수 62 명 (2025년 기준)'(2027-01-02 확인). 없으면 미확인.
    ...companyInfo(html),
    // 홈페이지 지원은 사람인 추적 경유 링크라 외부 URL로 쓰지 않고 공고 URL로 이동한다.
    externalApplyUrl: null,
  };
}

export async function fetchSaramin(id: string): Promise<CollectedPosting | CollectFailure> {
  const page = await politeGet(`${ORIGIN}/zf_user/jobs/view?rec_idx=${id}`);
  if ('code' in page) return { source: 'saramin', id, code: page.code };
  const p = parsePosting(id, page.text);
  if ('code' in p) return { source: 'saramin', id, code: p.code };
  const raw = await politeGet(`${ORIGIN}/zf_user/jobs/relay/view-detail?rec_idx=${id}&rec_seq=0`, { referer: p.url });
  const body = 'text' in raw ? htmlText(raw.text) : raw;
  return { ...p, body: 'text' in body ? body.text : null, bodyFailure: 'code' in body ? body.code : null,
    ...('code' in body && body.code === 'body_image_only' && 'text' in raw ? { bodyImages: imageUrls(raw.text) } : {}) };
}

// 이미 분석해 둔 공고(skip)는 상세를 다시 받지 않고 세지도 않아 새 공고로 자리를 채운다(사용자 요청 2026-11-27, 마감은 0시 재확인이 본다).
export async function collectSaramin(family: JobFamily, limit: number, f: Profile, skip: (id: string) => boolean = () => false) {
  const postings: CollectedPosting[] = [];
  const failures: CollectFailure[] = [];
  const ids: string[] = [];
  // 새 공고가 모자라면 다음 검색어로 넘어간다(첫 검색어가 막히면 출처 실패).
  for (const [i, word] of searchWords(family, f).entries()) {
    if (ids.length >= limit * 3) break;
    const list = await politeGet(saraminSearchUrl(word, f));
    if ('code' in list) { if (i === 0) return { postings, failures: [{ source: 'saramin' as const, code: list.code }] }; break; }
    for (const id of listPostingIds(list.text)) if (!ids.includes(id) && !skip(id)) ids.push(id);
  }
  // 지역·경력은 상세에서 확인해 거르므로 목록을 세 배까지 본다.
  for (const id of ids.slice(0, limit * 3)) {
    if (postings.length >= limit) break;
    const r = await fetchSaramin(id);
    if ('code' in r) failures.push(r); else if (regionOk(r, f) && careerOk(r, f)) postings.push(r);
  }
  return { postings, failures };
}
