'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { applicationSchema, mailConnectionSchema, meSchema, profileDraftSchema, resumeSchema, reviewSchema, type DocumentKind, type Job, type Me, type Profile } from '@nextstep/contracts';
import { formatWhen, markSignedIn, prefsStore } from './prefs';

export const ME_KEY = ['auth', 'me'];
const MESSAGES: Record<number, string> = {
  400: '입력값을 확인하세요.',
  401: '로그인이 필요합니다.',
  404: '찾을 수 없습니다. 목록을 새로 고치세요.',
  429: '요청이 반복되었습니다. 잠시 후 다시 시도하세요.',
};

// 화면이 정한 문구 → 공통 문구 → 서버 응답의 message(같은 상태 코드라도 경우가 갈리는 안내) 순으로 쓴다.
export class RequestError extends Error {
  constructor(readonly status: number, messages: Record<number, string> = {}, serverMessage?: string) {
    super(messages[status] ?? MESSAGES[status] ?? serverMessage ?? '요청을 처리하지 못했습니다. 서버 연결을 확인하고 다시 시도하세요.');
  }
}

/** 로컬 LLM·메일함을 기다리는 요청의 제한 시간. 동일 출처 경유 route의 API 대기 시간(120초)과 같다. */
export const SLOW = 120_000;
/** 서류 업로드 제한 시간(업로드 + 변환). 동일 출처 경유 route의 서류 업로드 대기 시간(10분)과 같다. */
export const UPLOAD = 600_000;

// 동일 출처 API 경유 호출. 응답 계약 검증은 호출하는 쪽이 schema로 한다. 기본 10초, 오래 걸리는 요청은 timeout으로 늘린다.
export async function call(path: string, init?: RequestInit & { messages?: Record<number, string>; timeout?: number }) {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(init?.timeout ?? 10_000), ...(init?.body ? { headers: { 'content-type': 'application/json' } } : {}) });
  } catch {
    throw new RequestError(0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: unknown } | null;
    throw new RequestError(response.status, init?.messages, typeof body?.message === 'string' ? body.message : undefined);
  }
  return response.status === 204 ? null : (response.json() as Promise<unknown>);
}

/** 있으면 값, 없으면(기본 404, 로그인 조회는 401) null인 조회. */
export async function optional(path: string, missing = 404) {
  try { return await call(path); } catch (error) { if (error instanceof RequestError && error.status === missing) return null; throw error; }
}
const fetchMe = async () => { const data = await optional('auth/me', 401); const me = data === null ? null : meSchema.parse(data); markSignedIn(me !== null); return me; };

/** 작업 결과의 분석 실패 원인 코드 → 사용자 문구(추천·메일 결과 공용). 모델·처리 방식은 사용자에게 보이지 않는다. */
export const AI_CAUSES: Record<string, string> = { ai_network: '분석 연결 실패', ai_timeout: '분석 시간 초과', ai_model_unavailable: '분석 준비 안 됨', ai_http: '분석 오류', ai_invalid_output: '분석 결과 형식 오류' };

/** 네이버 메일 연결(없으면 null). 상태바·설정·시작 단계가 같은 캐시를 같은 형태로 쓴다. poll이면 동기화 작업 중에 3초마다, 아니면 1분마다 다시 읽는다. */
export function useMailConnection(me: Me, poll = false) {
  const client = useQueryClient();
  const key = ['mail', 'connection', me.id];
  return useQuery({
    // 메일 설정 화면(poll)은 창으로 돌아오면 다시 읽고, 상태바는 1분 조회에 맡긴다.
    queryKey: key, retry: false, refetchOnWindowFocus: poll,
    queryFn: async () => {
      const data = await optional('mail/connection');
      const next = data === null ? null : mailConnectionSchema.parse(data);
      // 메일 확인 작업(설정·트레이·예약 어느 쪽이든)이 새로 끝났으면 메일이 바꾼 지원 현황·확인 목록을 다시 읽는다.
      const before = client.getQueryData<typeof next>(key)?.lastJob;
      const job = next?.lastJob;
      if (client.getQueryData(key) !== undefined && job && !ACTIVE_JOB.includes(job.status) && (before?.id !== job.id || before.status !== job.status)) {
        void client.invalidateQueries({ queryKey: ['applications', me.id] });
        void client.invalidateQueries({ queryKey: ['reviews', me.id] });
      }
      return next;
    },
    refetchInterval: q => (poll && q.state.data?.lastJob && ACTIVE_JOB.includes(q.state.data.lastJob.status) ? 3000 : 60_000),
  });
}

/** 화면마다 다른 조회 옵션(창으로 돌아올 때 다시 읽기·주기 조회). 같은 키의 관찰자들이 캐시를 함께 쓴다. */
type ListOptions = { refetchOnWindowFocus?: boolean; refetchInterval?: number };
/** 지원 현황 목록. 지원 현황·추천 상세·확인 목록이 같은 캐시를 쓴다. */
export const useApplications = (me: Me, options?: ListOptions) => useQuery({ queryKey: ['applications', me.id], queryFn: async () => applicationSchema.array().parse(await call('applications')), retry: false, ...options });
/** 확인 목록. 앱 틀(대기 건수)과 확인 목록 화면이 같은 캐시를 쓴다. */
export const useReviews = (me: Me, options?: ListOptions) => useQuery({ queryKey: ['reviews', me.id], queryFn: async () => reviewSchema.array().parse(await call('reviews')), retry: false, ...options });
/** 저장한 프로필(없으면 null). 설정·추천 필터 요약·시작 단계가 같은 캐시를 쓴다. 프로필 본문은 읽는 쪽이 검증한다. */
export const useProfile = (me: Me) => useQuery({ queryKey: ['profile', me.id], retry: false, queryFn: async () => (await optional('profile')) as { profile: Profile; updatedAt: string } | null });
/** 사용 중인 서류(없으면 null). 설정 서류 구역과 시작 단계가 같은 캐시를 쓴다. */
export const useDocument = (me: Me, kind: DocumentKind) => useQuery({ queryKey: ['documents', kind, me.id], retry: false, queryFn: async () => { const doc = await optional(`documents/${kind}`); return doc === null ? null : resumeSchema.parse(doc); } });

/**
 * 프로필 초안 작업(없으면 null). 앱 틀이 구독해 화면을 옮겨도 만드는 동안 3초마다 읽고,
 * 이 창에서 지켜보던 작업이 끝나면 알림 키(DRAFT_NOTICE)에 작업 id를 적어 어느 화면에서든 알린다.
 */
export const draftKey = (me: Me) => ['profile', 'draft', me.id];
export const noticeKey = (me: Me) => ['profile', 'draft-notice', me.id];
export function useProfileDraft(me: Me) {
  const client = useQueryClient();
  return useQuery({
    queryKey: draftKey(me), retry: false, refetchOnWindowFocus: false,
    queryFn: async () => {
      const job = profileDraftSchema.parse(await call('profile/draft')).job;
      const before = client.getQueryData<Job | null>(draftKey(me));
      if (before && ACTIVE_JOB.includes(before.status) && job?.id === before.id && job.finishedAt) client.setQueryData(noticeKey(me), job.id);
      return job;
    },
    refetchInterval: q => (q.state.data && ACTIVE_JOB.includes(q.state.data.status) ? 3000 : false),
  });
}
/** 초안 완료 알림(작업 id, 없으면 null). 서버에서 읽지 않는 화면 안 값이다. */
export const useDraftNotice = (me: Me) => useQuery({ queryKey: noticeKey(me), queryFn: () => null as string | null, staleTime: Infinity, gcTime: Infinity });

/** 처리 중인 작업 상태. */
export const ACTIVE_JOB: string[] = ['대기', '실행중'];
export const SOURCE_NAMES = { saramin: '사람인', jobkorea: '잡코리아', wanted: '원티드', jumpit: '점핏' } as const;
/** 목록·창의 버튼 아이콘 크기. */
export const buttonIcon = 'size-icon-base shrink-0 stroke-emphasis';
export const monthDay = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}`; };

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, retry: false, refetchOnWindowFocus: false });
}

/** 이 기기 화면 설정(prefs.ts). 바꾸면 이 창과 다른 창이 함께 다시 그린다. */
export const usePrefs = () => useSyncExternalStore(prefsStore.subscribe, prefsStore.get, prefsStore.server);
/** 설정 일반 구역의 시간 표기(상대·절대)를 따르는 시각 문구. */
export function useWhen() {
  const { timeFormat } = usePrefs();
  // 상대 표기는 시간이 지나면 바뀌므로 1분마다 다시 그린다.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timeFormat !== 'relative') return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [timeFormat]);
  return (iso: string) => formatWhen(iso, timeFormat, now);
}

/**
 * 이 기기에 기억하는 보기 조건(추천 필터·정렬, 지원 현황 묶음 등). 사용자별 키에 두고 로그아웃·계정 삭제 때 지운다.
 * 로그인 후에만 그리는 화면에서 쓴다(서버 렌더링 값과 어긋나지 않게). valid를 통과하지 못한 저장 값은 버린다.
 */
export function useStored<T>(me: Me, name: string, initial: T, valid: (value: unknown) => boolean) {
  const key = `nextstep:view:${me.id}:${name}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
      return saved !== null && valid(saved) ? saved as T : initial;
    } catch { return initial; }
  });
  const set = (next: T) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* 이번 화면에만 적용 */ }
  };
  return [value, set] as const;
}
