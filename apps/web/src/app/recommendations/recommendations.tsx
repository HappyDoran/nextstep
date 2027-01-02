'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, LoaderCircle, RefreshCw } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banner, Button, buttonClass, ClassLabel, classTag, DueDate, Field, Input, Lane, Row, RowList, RowTrigger, Select, Sheet, Skeleton, StatePanel, Tag, Toggle } from '@nextstep/design-system';
import { feedbackReasonSchema, jobFamilySchema, jobSchema, profileSchema, type FeedbackReason, recommendationClassSchema, recommendationListSchema, type Job, type Me, type Recommendation } from '@nextstep/contracts';
import { ACTIVE_JOB, AI_CAUSES, buttonIcon as icon, call, monthDay, SOURCE_NAMES, useApplications, useDocument, useMailConnection, useProfile, useStored, useWhen } from '../api-client';
import { Account } from '../account';
import { Frame, progressText, SignedIn, useLatestRefresh } from '../frame';
import { formatWhen } from '../prefs';

const CLASSES = recommendationClassSchema.options;
// 사용자가 제외에서 되살린 공고는 '복구' 묶음으로 따로 본다.
const GROUPS = [...CLASSES, '복구'] as const;
type Group = (typeof GROUPS)[number];
// 판정이 미확인인 동안 사용자가 원문에서 조건을 확인했으면 기본으로 본다(다시 판정해 도전·제외가 되면 그 판정을 따름).
const shownClass = (i: Recommendation) => (i.confirmed && i.classification === '미확인' ? '기본' : i.classification);
const groupOf = (i: Recommendation): Group => (i.restored ? '복구' : shownClass(i));
const DAY = 86_400_000;
const PAGE = 30;
const ERRORS: Record<string, string> = {
  profile_or_resume_missing: '설정에서 이력서와 프로필을 먼저 저장하세요.',
  collect_failed: '공고를 가져오지 못했습니다. 잠시 후 다시 시도하세요.',
  unsupported_link: '지원하지 않는 링크입니다.',
  lease_expired: '처리 시간이 초과되었습니다. 다시 시도하세요.',
  fetch_blocked: '공고 사이트가 접속을 막았습니다. 잠시 후 다시 시도하세요.',
  fetch_not_found: '공고를 찾을 수 없습니다(마감·삭제).',
  fetch_http_error: '공고 사이트 응답 오류입니다. 잠시 후 다시 시도하세요.',
  fetch_network: '공고 사이트에 연결하지 못했습니다.',
  fetch_parse_failed: '공고 화면 형식을 읽지 못했습니다.',
  internal: '처리 중 오류가 났습니다. 다시 시도하세요.',
};

function JobStatus({ job }: { job: Job | null }) {
  const when = useWhen();
  if (!job) return null;
  const result = job.result as { collected?: number; judged?: number; sourceFailures?: string[]; aiFailures?: number; aiFailureCodes?: Record<string, number> } | null;
  const aiCauses = Object.keys(result?.aiFailureCodes ?? {}).map(c => AI_CAUSES[c]).filter(Boolean);
  const text = job.status === '대기' ? '공고 가져오기를 기다리고 있습니다.' : job.status === '실행중' ? `${progressText(job.result)}. 창을 닫아도 서버에서 계속합니다.`
    : job.status === '실패' ? `실패: ${ERRORS[job.errorCode ?? ''] ?? job.errorCode ?? '알 수 없는 오류'}`
      : `${job.status}: 공고 ${result?.collected ?? 0}건 확인, ${result?.judged ?? 0}건 판정${result?.sourceFailures?.length ? ` · 출처 실패 ${result.sourceFailures.length}건(${[...new Set(result.sourceFailures.map(f => f.split(':')[0]))].join(', ')})` : ''}${result?.aiFailures ? ` · 분석 실패 ${result.aiFailures}건${aiCauses.length ? `(${aiCauses.join(', ')})` : ''}` : ''}`;
  return <p role="status" className={`mb-4 text-body-sm ${job.status === '실패' ? 'text-destructive' : 'text-muted-foreground'}`}>{text}{job.finishedAt ? ` (${when(job.finishedAt)})` : ''}</p>;
}

export function Recommendations() {
  return <SignedIn signedOut={<div className="flex flex-col gap-4"><h1 className="text-title-lg">추천</h1><p>로그인 후 이용하세요.</p><Account /></div>}>{me => <RecommendationList me={me} />}</SignedIn>;
}

/** 마감 묶음: 남은 날로 나눈다. 상시·마감 미확인은 맨 뒤. */
function laneOf(i: Recommendation, now: number) {
  if (i.closedAt) return '마감 지남';
  if (i.alwaysHire) return '상시 채용';
  if (!i.deadline) return '마감 미확인';
  const days = Math.floor((Date.parse(i.deadline) - now) / DAY);
  return days < 0 ? '마감 지남' : days < 7 ? '7일 안에 마감' : days < 14 ? '2주 안에 마감' : '그 이후';
}
const DUE_LANES = ['7일 안에 마감', '2주 안에 마감', '그 이후', '상시 채용', '마감 미확인', '마감 지남'];
// 정렬마다 묶음을 나눈다: 마감(남은 날)·분류·요구 연차(공고 요구 경력 하한, 내 경력과 차이)·직무(공고 직무 첫째)·새 공고(처음 본 때)·선호(서버 boost). 보는 방식만 바꾸고 판정은 그대로다.
const SORTS = ['마감순', '분류순', '요구 연차순', '직무순', '새 공고순', '내 선호순', '기업 규모순'] as const;
type Sort = (typeof SORTS)[number];
type LaneContext = { now: number; have: (i: Recommendation) => number | null };
const FAMILY_ORDER = jobFamilySchema.options as readonly string[];
const UNKNOWN_RANK = 1000;
const yearsText = (y: number) => `${Math.round(y * 10) / 10}년`;
function laneName(sort: Sort, i: Recommendation, { now, have }: LaneContext) {
  if (sort === '마감순') return laneOf(i, now);
  if (sort === '분류순') return groupOf(i);
  if (sort === '요구 연차순') {
    if (i.requiredYears === null) return '요구 경력 미기재';
    if (i.requiredYears === 0) return '신입·경력 무관';
    const mine = have(i);
    const gap = mine === null ? null : i.requiredYears - mine;
    return `${i.requiredYears}년 이상${gap === null ? '' : gap > 0 ? ` · ${yearsText(gap)} 부족` : ' · 경력 충족'}`;
  }
  if (sort === '직무순') return i.jobFamilies[0] ?? '직무 미확인';
  if (sort === '새 공고순') return NEW_LANES[newRank(i, now)]!;
  if (sort === '기업 규모순') return SIZE_LANES[sizeRank(i)]!;
  return i.boost > 0 ? '선호에 맞음' : i.boost < 0 ? '선호와 어긋남' : '선호 근거 없음';
}
function laneRank(sort: Sort, i: Recommendation, { now }: LaneContext) {
  if (sort === '마감순') return DUE_LANES.indexOf(laneOf(i, now));
  if (sort === '분류순') return GROUPS.indexOf(groupOf(i));
  if (sort === '요구 연차순') return i.requiredYears ?? UNKNOWN_RANK;
  if (sort === '직무순') { const f = i.jobFamilies[0]; return f === undefined ? UNKNOWN_RANK : FAMILY_ORDER.includes(f) ? FAMILY_ORDER.indexOf(f) : FAMILY_ORDER.length; }
  if (sort === '새 공고순') return newRank(i, now);
  if (sort === '기업 규모순') return sizeRank(i);
  return i.boost > 0 ? 0 : i.boost === 0 ? 1 : 2;
}
const NEW_LANES = ['오늘 새로', '이번 주', '그 이전', '처음 본 날 모름'];
// 직원 수 구간(작은 회사부터). 직원 수가 없으면 미확인(기업 유형 이름만으로 인원을 정하지 않는다).
const SIZE_LANES = ['직원 50명 미만', '직원 50~299명', '직원 300~999명', '직원 1,000명 이상', '직원 수 미확인'];
const sizeRank = (i: Recommendation) => (i.employeeCount === null ? 4 : i.employeeCount < 50 ? 0 : i.employeeCount < 300 ? 1 : i.employeeCount < 1000 ? 2 : 3);
function newRank(i: Recommendation, now: number) {
  if (!i.firstSeenAt) return 3;
  const age = now - Date.parse(i.firstSeenAt);
  return age < DAY ? 0 : age < 7 * DAY ? 1 : 2;
}
const isBool = (v: unknown) => typeof v === 'boolean';
const dueTime = (i: Recommendation) => (i.closedAt ? Date.parse(i.closedAt) : i.alwaysHire || !i.deadline ? Infinity : Date.parse(i.deadline));
// 지원 이력: 회사 이름이 같은 내 지원 건의 가장 최근 상태(예전 지원을 다시 보지 않도록).
const appliedText = (i: Recommendation) => (i.applied ? `지원 이력 ${i.applied.status}(${monthDay(i.applied.updatedAt)})` : null);

function RecommendationList({ me }: { me: Me }) {
  const client = useQueryClient();
  const key = ['recommendations', me.id];
  // 갱신 밖에서도 판정이 바뀐다(내 AI 결과 도착 뒤 재판정, 0시 재확인). 창을 띄워 둔 채여도 맞도록 상태바처럼 1분마다 다시 읽는다(2026-12-01 운영 화면).
  const list = useQuery({ queryKey: key, queryFn: async () => recommendationListSchema.parse(await call('recommendations')), retry: false, refetchOnWindowFocus: false, refetchInterval: 60_000 });
  const [jobId, setJobId] = useState<string | null>(null);
  // 처리중일 때만 작업 상태를 조회하고 끝나면 멈춘다. 끝나면 추천 목록과 상태바를 다시 읽는다.
  const job = useQuery({
    queryKey: ['jobs', me.id, jobId], enabled: Boolean(jobId), retry: false,
    queryFn: async () => {
      const j = jobSchema.parse(await call(`jobs/${jobId}`));
      if (!ACTIVE_JOB.includes(j.status)) { void client.invalidateQueries({ queryKey: key }); void client.invalidateQueries({ queryKey: ['jobs', 'latest', me.id] }); }
      return j;
    },
    // 작업 조회가 실패하면(서버 중단·404) 화면을 잠그지 않고 30초마다만 다시 본다.
    refetchInterval: q => (q.state.data && !ACTIVE_JOB.includes(q.state.data.status) ? false : q.state.status === 'error' ? 30_000 : 3000),
  });
  const running = Boolean(jobId) && !job.isError && (!job.data || ACTIVE_JOB.includes(job.data.status));
  // 다른 화면·트레이·자동 갱신이 시작한 갱신도 따라간다: 상태바가 읽는 마지막 갱신이 처리 중이면 그 작업을 조회 대상으로 삼는다.
  const latest = useLatestRefresh(me).data?.job;
  if (latest && ACTIVE_JOB.includes(latest.status) && latest.id !== jobId && !running) setJobId(latest.id);
  const refresh = useMutation({ mutationFn: async () => jobSchema.parse(await call('postings/refresh', { method: 'POST' })), onSuccess: j => setJobId(j.id) });
  const link = useMutation({
    mutationFn: async (url: string) => jobSchema.parse(await call('postings/link', { method: 'POST', body: JSON.stringify({ url }), messages: { 400: '사람인·잡코리아·원티드·점핏 공고 상세 링크(https)를 넣으세요.', 409: '앞서 넣은 링크를 처리하는 중이에요. 끝난 뒤 다시 넣으세요.' } })),
    onSuccess: j => { setJobId(j.id); setLinkOpen(false); },
  });
  const [linkOpen, setLinkOpen] = useState(false);
  // 보는 방식만 바꾼다(서버 판정은 그대로): 분류·출처·마감 임박·관심 없음·정렬은 이 기기에 기억하고 검색어는 기억하지 않는다.
  const [filter, setFilter] = useStored<Group | null>(me, 'recommendations.class', null, v => (GROUPS as readonly unknown[]).includes(v));
  const [showHidden, setShowHidden] = useStored(me, 'recommendations.hidden', false, isBool);
  const [source, setSource] = useStored<keyof typeof SOURCE_NAMES | '전체'>(me, 'recommendations.source', '전체', v => v === '전체' || (typeof v === 'string' && Object.hasOwn(SOURCE_NAMES, v)));
  const [soon, setSoon] = useStored(me, 'recommendations.soon', false, isBool);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useStored<Sort>(me, 'recommendations.sort', '마감순', v => (SORTS as readonly unknown[]).includes(v));
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const busy = running || refresh.isPending || link.isPending;
  // 이 화면이 따라가던 작업보다 상태바의 마지막 갱신이 나중이면 그것을 보인다(창을 띄워 둔 채 다음 날 갱신이 끝난 경우).
  const tracked = job.data ?? list.data?.lastJob ?? null;
  const currentJob = latest && (!tracked || latest.createdAt > tracked.createdAt) ? latest : tracked;
  const all = list.data?.items ?? [];
  // 창을 며칠 띄워 둬도 D-day·마감 묶음·7일 안 필터가 맞도록 1분마다 기준 시각을 다시 잡는다.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);
  // 마감된 공고는 목록에서 뺀다. 지원한 공고는 공고가 마감돼도 전형이 이어지므로 지원 현황에서 마감 표시 없이 관리한다(사용자 요청 2026-11-24).
  // 목록 줄의 '저장' 표시: 같은 공고 URL로 저장한 지원 건이 있으면 저장됨.
  const savedApps = useApplications(me, { refetchOnWindowFocus: false });
  const savedUrls = new Set((savedApps.data ?? []).map(a => a.postingUrl));
  // 요구 연차순 묶음의 부족한 연차: 공고 직무와 같은 내 직무 경력(없으면 가장 긴 경력)과 비교한다.
  const experiences = profileSchema.safeParse(useProfile(me).data?.profile).data?.experiences ?? [];
  const ctx: LaneContext = { now, have: i => {
    const same = experiences.filter(e => i.jobFamilies.includes(e.jobFamily));
    const pool = same.length ? same : experiences;
    return pool.length ? Math.max(...pool.map(e => e.years)) : null;
  } };
  const q = search.trim().toLowerCase();
  const matches = (i: Recommendation) => i.hidden === showHidden && laneOf(i, now) !== '마감 지남' && (source === '전체' || i.source === source)
    && (!soon || (!i.closedAt && !i.alwaysHire && i.deadline !== null && Date.parse(i.deadline) >= now && Date.parse(i.deadline) - now <= 7 * DAY))
    && (!q || `${i.title} ${i.company}`.toLowerCase().includes(q));
  const visible = all.filter(matches);
  const counts = Object.fromEntries(GROUPS.map(g => [g, visible.filter(i => groupOf(i) === g).length])) as Record<Group, number>;
  const items = visible.filter(i => !filter || groupOf(i) === filter)
    // 그리는 묶음 순서대로 먼저 나눠야 앞 30건이 화면 위 묶음부터 채워진다.
    // 같은 묶음 안에서는 선호(관심 회사·선호 기술 등, 서버가 계산한 boost)가 높은 공고를 먼저, 그다음 마감순.
    // 새 공고순은 같은 묶음 안에서도 늦게 들어온 공고를 먼저 둔다.
    .sort((a, b) => laneRank(sort, a, ctx) - laneRank(sort, b, ctx) || (sort === '새 공고순' ? (b.firstSeenAt ?? '').localeCompare(a.firstSeenAt ?? '') : 0) || b.boost - a.boost || dueTime(a) - dueTime(b));
  const shown = items.slice(0, limit);
  const laneNames = [...new Set(items.map(i => laneName(sort, i, ctx)))];
  const lanes = laneNames.map(name => ({
    name,
    total: items.filter(i => laneName(sort, i, ctx) === name).length,
    rows: shown.filter(i => laneName(sort, i, ctx) === name),
  })).filter(l => l.rows.length > 0);
  const opened = all.find(i => i.postingId === openId) ?? null;
  const submitLink = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); link.mutate(String(new FormData(e.currentTarget).get('url'))); };

  const actions = <>
    <Button variant="secondary" onClick={() => setLinkOpen(true)}>링크로 판정</Button>
    <Button disabled={busy} onClick={() => refresh.mutate()}>{busy ? <LoaderCircle className={`${icon} animate-spin motion-reduce:animate-none`} aria-hidden="true" focusable="false" /> : <RefreshCw className={icon} aria-hidden="true" focusable="false" />}새로 가져오기</Button>
  </>;
  return <Frame me={me} title="추천" description="서류와 희망 조건으로 고른 공고" actions={actions}>
    <JobStatus job={currentJob} />
    {refresh.isError && <Banner className="mb-4" tone="destructive" title="공고를 새로 가져오지 못했어요">{refresh.error.message}</Banner>}

    <div className="mb-4 flex flex-wrap items-center gap-1.5 text-body-sm text-muted-foreground" role="group" aria-label="분류 필터">
      <span className="mr-1">판정 <b className="text-foreground tabular-nums">{list.data ? visible.length : '–'}</b>건 중</span>
      {GROUPS.filter(g => g !== '복구' || counts[g] > 0).map(g => <button key={g} type="button" aria-pressed={filter === g} onClick={() => { setFilter(filter === g ? null : g); setLimit(PAGE); }}
        className={`inline-flex h-control-sm cursor-pointer items-center gap-1.5 rounded-full border px-3 focus-visible:outline focus-visible:outline-focus focus-visible:outline-ring ${filter === g ? 'border-border-strong bg-card font-semibold text-foreground' : 'border-transparent hover:bg-muted'}`}>
        {g === '복구' ? g : <ClassLabel classification={g} />} <b className="tabular-nums text-foreground">{list.data ? counts[g] : '–'}</b>
      </button>)}
      {filter && <button type="button" onClick={() => setFilter(null)} className="ml-1 cursor-pointer font-semibold text-primary">전체 보기</button>}
    </div>

    <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="보기 조건">
      <div className="w-72"><Input aria-label="검색(제목·회사)" placeholder="공고·회사 검색" value={search} onChange={e => setSearch(e.target.value)} /></div>
      <div className="w-36"><Select aria-label="출처" value={source} onChange={e => setSource(e.target.value as typeof source)}>
        <option value="전체">출처 전체</option>{Object.entries(SOURCE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select></div>
      <Toggle checked={soon} onChange={e => setSoon(e.target.checked)}>7일 안에 마감</Toggle>
      <Toggle checked={showHidden} onChange={e => setShowHidden(e.target.checked)}>관심 없음만 보기</Toggle>
      <div className="ml-auto w-36"><Select aria-label="정렬" value={sort} onChange={e => setSort(e.target.value as Sort)}>{SORTS.map(o => <option key={o}>{o}</option>)}</Select></div>
    </div>
    <FilterSummary me={me} />

    {list.isPending ? <><p role="status" className="sr-only">추천을 불러오고 있습니다.</p><RowList>{[0, 1, 2, 3].map(i => <Row key={i} className="grid-cols-[4.5rem_1fr_5rem]"><Skeleton className="w-10" /><div className="grid gap-2"><Skeleton className="h-3.5 w-3/5" /><Skeleton className="w-1/3" /></div><Skeleton className="h-4 w-10 justify-self-end" /></Row>)}</RowList></>
      : list.isError ? <StatePanel tone="error" title="추천을 불러오지 못했어요" description={list.error.message} actions={<Button variant="secondary" onClick={() => { void list.refetch(); }}>다시 시도</Button>} />
        : all.length === 0 ? <SetupSteps me={me} busy={busy} onRefresh={() => refresh.mutate()} />
          : items.length === 0 ? <StatePanel title="조건에 맞는 추천이 없어요" description="분류·검색·출처·마감 조건을 바꾸거나 관심 없음만 보기를 꺼 보세요." />
            : <>
              {lanes.map(l => <Lane key={l.name} title={l.name} count={`${l.total}건`}>
                <RowList>{l.rows.map(item => <Row key={item.postingId} classification={shownClass(item)} className="grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,14rem)_5rem_auto]">
                  <ClassLabel classification={shownClass(item)} />
                  <RowTrigger onClick={() => setOpenId(item.postingId)}>
                    <span className="block truncate text-body font-bold">{item.title}</span>
                    <span className="block truncate text-caption text-muted-foreground">{isNew(item, now) && <b className="mr-1 font-bold text-primary">새 공고</b>}{item.company}{item.applied && <b className="font-semibold text-foreground"> · {appliedText(item)}</b>} · {SOURCE_NAMES[item.source]}{item.linkOnly ? ' · 링크 판정' : ''}{item.restored ? ' · 직접 복구' : ''}{shownClass(item) !== item.classification ? ' · 직접 확인' : ''}{item.feedback === 'up' ? ' · 좋아요' : ''}{item.signals.map(sig => ` · ${sig}`).join('')}</span>
                  </RowTrigger>
                  <span className="line-clamp-2 text-caption text-muted-foreground">{item.reason}</span>
                  <DueDate days={item.closedAt ? -1 : item.alwaysHire || !item.deadline ? null : Math.floor((Date.parse(item.deadline) - now) / DAY)} {...(item.deadline && !item.alwaysHire ? { date: monthDay(item.deadline) } : {})} />
                  <RowActions item={item} me={me} listKey={key} saved={savedUrls.has(item.url)} />
                </Row>)}</RowList>
              </Lane>)}
              {items.length > limit && <div className="flex justify-center"><Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>{PAGE}건 더 보기 <span className="tabular-nums text-primary">{shown.length} / {items.length}</span></Button></div>}
            </>}

    {opened && <Detail item={opened} me={me} listKey={key} onClose={() => setOpenId(null)} />}
    <Sheet open={linkOpen} onClose={() => setLinkOpen(false)} size="sm" title="공고 링크로 판정" meta="사람인·잡코리아·원티드·점핏 공고 상세 링크">
      <form onSubmit={submitLink} className="grid gap-4">
        <Field label="공고 링크" {...(link.isError ? { error: link.error.message } : {})}><Input name="url" type="url" required pattern="https://.*" placeholder="https://www.saramin.co.kr/zf_user/jobs/view?rec_idx=…" aria-invalid={link.isError} /></Field>
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setLinkOpen(false)}>취소</Button><Button type="submit" disabled={busy}>판정</Button></div>
      </form>
    </Sheet>
  </Frame>;
}

// 이 사용자 자료로 24시간 안에 처음 들어온 공고.
const isNew = (i: Recommendation, now: number) => i.firstSeenAt !== null && now - Date.parse(i.firstSeenAt) < DAY;

// 목록 줄에서 바로: 지원 현황에 저장(미지원으로), 관심 없음(숨김). 줄 전체를 덮는 열기 버튼 위에 놓는다.
function RowActions({ item, me, listKey, saved }: { item: Recommendation; me: Me; listKey: string[]; saved: boolean }) {
  const client = useQueryClient();
  const hide = useMutation({ mutationFn: () => call(`recommendations/${item.postingId}/hide`, { method: 'PUT', body: JSON.stringify({ hidden: !item.hidden }) }), onSuccess: () => client.invalidateQueries({ queryKey: listKey }) });
  const track = useMutation({
    mutationFn: () => call('applications', { method: 'POST', body: JSON.stringify({ company: item.company.slice(0, 200), roleTitle: item.title.slice(0, 200), postingUrl: item.url }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['applications', me.id] }),
  });
  return <div className="relative z-10 flex gap-1">
    <Button size="sm" variant="quiet" disabled={saved || track.isPending} onClick={() => track.mutate()}>{saved || track.isSuccess ? '저장됨' : '저장'}</Button>
    <Button size="sm" variant="quiet" disabled={hide.isPending} onClick={() => hide.mutate()}>{item.hidden ? '숨김 해제' : '관심 없음'}</Button>
  </div>;
}

function Detail({ item, me, listKey, onClose }: { item: Recommendation; me: Me; listKey: string[]; onClose: () => void }) {
  const when = useWhen();
  const client = useQueryClient();
  const hide = useMutation({ mutationFn: (hidden: boolean) => call(`recommendations/${item.postingId}/hide`, { method: 'PUT', body: JSON.stringify({ hidden }) }), onSuccess: () => client.invalidateQueries({ queryKey: listKey }) });
  // 피드백(좋아요는 같은 분류 안에서 위로, 별로는 숨김)과 제외 복구는 내 목록에만 반영된다.
  // 원문에서 마감을 확인하면 표시한다(다음 갱신 판정에서 마감으로 제외). 잘못 눌렀으면 취소한다.
  const close = useMutation({ mutationFn: (closed: boolean) => call(`recommendations/${item.postingId}/closed`, { method: 'PUT', body: JSON.stringify({ closed }) }), onSuccess: () => client.invalidateQueries({ queryKey: listKey }) });
  const [askReason, setAskReason] = useState(false);
  const feedback = useMutation({ mutationFn: (body: { feedback?: 'up' | 'down' | null; reason?: FeedbackReason; restored?: boolean; confirmed?: boolean }) => call(`recommendations/${item.postingId}/feedback`, { method: 'PUT', body: JSON.stringify(body) }), onSuccess: () => client.invalidateQueries({ queryKey: listKey }) });
  // 지원 현황에 미지원으로 저장만 한다. 지원 완료는 사용자가 직접 바꾼다.
  const track = useMutation({
    mutationFn: () => call('applications', { method: 'POST', body: JSON.stringify({ company: item.company.slice(0, 200), roleTitle: item.title.slice(0, 200), postingUrl: item.url }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['applications', me.id] }),
  });
  // 이미 같은 공고 URL로 저장한 지원 건이 있으면 저장됨으로 보인다(서버도 같은 URL은 새로 만들지 않는다).
  const apps = useApplications(me, { refetchOnWindowFocus: false });
  const saved = track.isSuccess || Boolean(apps.data?.some(a => a.postingUrl === item.url));
  const deadline = item.closedAt ? `마감 확인 ${formatWhen(item.closedAt, 'absolute')}` : item.alwaysHire ? '상시채용' : item.deadline ? formatWhen(item.deadline, 'absolute') : '마감 미확인';
  const size = item.companyType || item.employeeCount ? [item.companyType, item.employeeCount ? `${item.employeeCount.toLocaleString('ko-KR')}명` : null].filter(Boolean).join(' · ') : '기업 유형·규모 미확인';
  const reasonTone = classTag[item.classification];
  const section = (title: string, mark: string, tone: string, values: string[]) => <section>
    <h3 className="mb-2 text-body-sm font-extrabold">{title} <span className="text-muted-foreground tabular-nums">{values.length}</span></h3>
    {values.length ? <ul className="grid gap-1.5 text-body-sm">{values.map(v => <li key={v} className="flex gap-2.5"><span aria-hidden="true" className={`w-4 shrink-0 text-center font-extrabold ${tone}`}>{mark}</span>{v}</li>)}</ul> : <p className="text-body-sm text-muted-foreground">없음</p>}
  </section>;
  const error = hide.error ?? track.error ?? feedback.error ?? close.error;
  return <Sheet open onClose={onClose} classification={item.classification} title={item.title}
    eyebrow={<div className="flex flex-wrap gap-1.5"><Tag classification={item.classification} />{item.signals.map(sig => <Tag key={sig}>{sig}</Tag>)}{item.restored && <Tag>직접 복구</Tag>}{shownClass(item) !== item.classification && <Tag>직접 확인</Tag>}{item.feedback === 'up' && <Tag>좋아요</Tag>}{item.applied && <Tag>{appliedText(item)}</Tag>}</div>}
    meta={`${item.company} · ${SOURCE_NAMES[item.source]}${item.linkOnly ? ' · 링크 판정' : ''}`}
    footer={<>
      <Button variant="quiet" disabled={hide.isPending || feedback.isPending} onClick={() => item.feedback === 'down' ? feedback.mutate({ feedback: null }) : hide.mutate(!item.hidden)}>{item.hidden ? '숨김 해제' : '관심 없음'}</Button>
      <Button variant="quiet" disabled={close.isPending} onClick={() => close.mutate(!item.closedAt)}>{item.closedAt ? '마감 표시 취소' : '마감됐어요'}</Button>
      <div className="ml-auto flex flex-wrap gap-2">
        <Button variant="secondary" disabled={track.isPending || saved} onClick={() => track.mutate()}>{saved ? '지원 현황에 저장됨' : '지원 현황에 저장'}</Button>
        {item.externalApplyUrl && <a href={item.url} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')}>원문 보기</a>}
        <a href={item.externalApplyUrl ?? item.url} target="_blank" rel="noopener noreferrer" className={buttonClass()}><ExternalLink className={icon} aria-hidden="true" focusable="false" />지원 페이지 열기</a>
      </div>
    </>}>
    <dl className="grid grid-cols-2 overflow-hidden rounded-surface border border-border text-body-sm md:grid-cols-4">
      {[['마감', deadline], ['모집 상태', item.postingStatus], ['기업 규모', size], ['마지막 확인', when(item.checkedAt)]].map(([k, v]) => <div key={k} className="border-border px-4 py-3 [&:not(:first-child)]:border-l"><dt className="text-caption text-muted-foreground">{k}</dt><dd className="mt-0.5 font-bold">{v}</dd></div>)}
    </dl>
    <div className="rounded-surface border border-border px-4 py-3 text-body-sm"><p className="text-caption text-muted-foreground">채용 절차</p><p className="mt-0.5 font-bold">{item.process ? item.process.join(' → ') : '공고에 적힌 절차를 찾지 못했어요'}</p></div>
    <div className={`rounded-surface px-4 py-3.5 ${reasonTone}`}><p className="text-caption font-bold">{item.classification}으로 본 이유</p><p className="text-body-sm font-semibold text-foreground">{item.reason}</p></div>
    {section('맞는 점', '✓', 'text-class-basic', item.met)}
    {section('불충족', '✕', 'text-class-exclude', item.unmet)}
    {section('확인 못 한 조건', '?', 'text-muted-foreground', item.unknown)}
    {/* 미확인 직접 풀기: 원문에서 조건을 보고 맞으면 기본으로 본다. 안 맞으면 별로예요·관심 없음을 쓴다. */}
    {item.classification === '미확인' && <div className="flex flex-wrap items-center gap-2 text-body-sm text-muted-foreground">
      {item.confirmed ? '원문에서 조건을 확인해 기본으로 보고 있어요.' : '원문에서 위 조건을 확인했나요?'}
      <Button size="sm" variant="secondary" aria-pressed={item.confirmed} disabled={feedback.isPending} onClick={() => feedback.mutate({ confirmed: !item.confirmed })}>{item.confirmed ? '확인 취소' : '조건 맞아요, 기본으로 보기'}</Button>
    </div>}
    <div className="flex flex-wrap items-center gap-2 text-body-sm text-muted-foreground">
      이 판정이 맞나요?
      <Button size="sm" variant="secondary" aria-pressed={item.feedback === 'up'} disabled={feedback.isPending} onClick={() => feedback.mutate({ feedback: item.feedback === 'up' ? null : 'up' })}>{item.feedback === 'up' ? '좋아요 취소' : '좋아요'}</Button>
      {item.feedback !== 'down' && !askReason && <Button size="sm" variant="secondary" disabled={feedback.isPending} onClick={() => setAskReason(true)}>별로예요</Button>}
      {(item.classification === '제외' || item.restored) && <Button size="sm" variant="secondary" disabled={feedback.isPending} onClick={() => feedback.mutate({ restored: !item.restored })}>{item.restored ? '복구 취소' : '제외 복구'}</Button>}
    </div>
    {/* 별로 이유는 판정 정확도를 재고 고치는 데 쓴다. 고르면 그 공고는 숨긴다. */}
    {askReason && item.feedback !== 'down' && <div role="group" aria-label="별로인 이유" className="flex flex-wrap items-center gap-2 text-body-sm text-muted-foreground">
      어디가 안 맞나요?
      {feedbackReasonSchema.options.map(reason => <Button key={reason} size="sm" variant="secondary" disabled={feedback.isPending} onClick={() => feedback.mutate({ feedback: 'down', reason }, { onSuccess: () => setAskReason(false) })}>{reason}</Button>)}
      <Button size="sm" variant="quiet" onClick={() => setAskReason(false)}>취소</Button>
    </div>}
    {item.feedback === 'down' && item.feedbackReason && <p className="text-body-sm text-muted-foreground">별로: {item.feedbackReason}</p>}
    <p className="text-caption text-muted-foreground">공고 확인 {when(item.checkedAt)} · 판정 {when(item.evaluatedAt)}. 지원은 기본 브라우저에서 직접 하고, 마치면 지원 현황에서 상태를 바꾸세요.</p>
    {error && <p role="alert" className="text-body-sm text-destructive">{error.message}</p>}
  </Sheet>;
}

// 지금 적용 중인 공고 필터. 사용자가 고른 값만 보여 주고 바꾸는 곳(설정)으로 안내한다.
function FilterSummary({ me }: { me: Me }) {
  const profile = useProfile(me);
  const p = profile.data ? profileSchema.safeParse(profile.data.profile) : null;
  if (!p?.success) return <p className="mb-6 text-caption text-muted-foreground">공고 필터가 없습니다. <a href="#settings-profile" className="font-semibold text-primary">설정</a>에서 프로필과 필터를 저장하세요.</p>;
  const f = p.data;
  const text = [
    f.jobFamilies.join('·'),
    `${f.regions.length ? f.regions.join('·') : '전국'}${f.remoteOk ? '(+전면 원격)' : ''}`,
    f.employmentTypes.length ? f.employmentTypes.join('·') : '고용 형태 전체',
    f.careerMax === null ? '경력 제한 없음' : `경력 ${f.careerMax}년 이하`,
  ].join(' · ');
  return <p className="mb-6 text-caption text-muted-foreground" aria-label="적용 중인 공고 필터">적용 중인 필터: {text} <a href="#settings-profile" className="ml-1 font-semibold text-primary">필터 바꾸기</a></p>;
}

/** 추천이 없는 첫 화면: 시작 단계와 완료 여부(기획서 4절 사용 편의). 각 단계는 설정 창의 해당 구역을 연다. */
function SetupSteps({ me, busy, onRefresh }: { me: Me; busy: boolean; onRefresh: () => void }) {
  // 설정 화면들과 같은 조회(같은 캐시)를 써서 거기서 저장하면 여기도 바로 바뀐다.
  const resume = useDocument(me, 'resume');
  const profile = useProfile(me);
  const mail = useMailConnection(me);
  const ready = Boolean(resume.data) && Boolean(profile.data);
  const failed = resume.isError || profile.isError;
  const steps = [
    { done: Boolean(resume.data), title: '이력서 올리기', desc: '추천의 기준이 돼요. 경력기술서·포트폴리오는 선택이에요.', href: '#settings-documents' },
    { done: Boolean(profile.data), title: '프로필·필터 저장', desc: '희망 직무와 지역·고용 형태 같은 조건을 골라요.', href: '#settings-profile' },
    { done: Boolean(mail.data), title: '네이버 메일 연결 (선택)', desc: '지원한 뒤 결과 메일로 지원 현황을 자동으로 바꿔요.', href: '#settings-mail' },
  ];
  return <section aria-labelledby="setup-title" className="max-w-2xl rounded-surface border border-border bg-card p-6">
    <h2 id="setup-title" className="text-title font-extrabold">추천을 받으려면</h2>
    <p className="mt-1 text-body-sm text-muted-foreground">두 단계만 마치면 공고를 가져와 서류와 맞춰 볼 수 있어요.</p>
    <ol className="mt-5 grid gap-2">{steps.map((s, i) => <li key={s.href}>
      <a href={s.href} className="flex items-center gap-4 rounded-control border border-border px-4 py-3 text-foreground no-underline hover:bg-muted">
        <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-caption font-bold ${s.done ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'}`}>{s.done ? <Check className="size-icon-sm stroke-emphasis" /> : i + 1}</span>
        <span className="min-w-0 flex-1"><span className="block text-body-sm font-semibold">{s.title}</span><span className="block text-caption text-muted-foreground">{s.desc}</span></span>
        <span className="text-caption font-semibold text-muted-foreground">{s.done ? '완료' : '하기'}</span>
      </a>
    </li>)}</ol>
    <div className="mt-5 flex items-center gap-3">
      <Button disabled={!ready || busy} onClick={onRefresh}>공고 가져오기</Button>
      {failed ? <span role="alert" className="text-caption text-destructive">저장한 서류·프로필을 확인하지 못했어요. <button type="button" className="cursor-pointer font-semibold underline" onClick={() => { void resume.refetch(); void profile.refetch(); }}>다시 확인</button></span>
        : !ready && <span className="text-caption text-muted-foreground">이력서와 프로필을 저장하면 누를 수 있어요.</span>}
    </div>
  </section>;
}
