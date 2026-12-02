import type { ButtonHTMLAttributes, PropsWithChildren, ReactNode } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';

import { focus, join } from './controls.js';

/** 추천 분류. 화면은 서버가 준 값을 그대로 넘기고, 색은 글자와 함께만 쓴다. */
export type Classification = '기본' | '도전' | '미확인' | '제외';
const classText = { 기본: 'text-class-basic', 도전: 'text-class-challenge', 미확인: 'text-class-unknown', 제외: 'text-class-exclude' } as const;
export const classTag = { 기본: 'bg-class-basic-muted text-class-basic', 도전: 'bg-class-challenge-muted text-class-challenge', 미확인: 'bg-class-unknown-muted text-class-unknown', 제외: 'bg-class-exclude-muted text-class-exclude' } as const;
export const classBar = { 기본: 'before:bg-class-basic', 도전: 'before:bg-class-challenge', 미확인: 'before:bg-class-unknown', 제외: 'before:bg-class-exclude' } as const;

/** 둥근 표시. 분류를 주면 분류 색, 아니면 회색. */
export function Tag({ classification, children }: PropsWithChildren<{ classification?: Classification }>) {
  return <span className={join('inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-caption font-bold', classification ? classTag[classification] : 'bg-muted text-muted-foreground')}>{children ?? classification}</span>;
}
export function ClassLabel({ classification }: { classification: Classification }) {
  return <span className={join('text-caption font-bold', classText[classification])}>{classification}</span>;
}

/** 마감·상태 묶음. onToggle을 주면 접고 펼칠 수 있다. */
export function Lane({ title, count, expanded = true, onToggle, children }: PropsWithChildren<{ title: ReactNode; count: ReactNode; expanded?: boolean; onToggle?: () => void }>) {
  return <section className="mb-7">
    <div className="mb-2.5 flex items-center gap-2.5">
      {/* 화면 제목(h1) 아래 묶음 제목이라 h2. 접을 수 있으면 제목 안에 버튼을 둔다. */}
      <h2 className="text-body-sm font-extrabold text-foreground">{onToggle
        ? <button type="button" aria-expanded={expanded} onClick={onToggle} className={join('inline-flex cursor-pointer items-center gap-1.5', focus)}><ChevronDown className={join('size-icon-sm shrink-0 stroke-emphasis transition-transform duration-fast motion-reduce:transition-none', !expanded && '-rotate-90')} aria-hidden="true" focusable="false" />{title}</button>
        : title}</h2>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      <span className="text-caption font-semibold tabular-nums text-muted-foreground">{count}</span>
    </div>
    {expanded ? children : null}
  </section>;
}

/** 카드 줄 묶음. 안에 Row를 둔다. */
export function RowList({ children }: PropsWithChildren) {
  return <ul className="divide-y divide-border overflow-hidden rounded-surface border border-border bg-card">{children}</ul>;
}
/**
 * 카드 줄 하나. 상세를 여는 RowTrigger를 안에 두면 줄 전체가 눌린다.
 * 줄 안의 다른 조작(상태 선택 등)은 relative z-10을 주어 RowTrigger 위에 둔다(버튼 안에 버튼을 넣지 않는다).
 */
export function Row({ classification, className, children }: PropsWithChildren<{ classification?: Classification; className?: string }>) {
  return <li className={join("relative grid items-center gap-4 py-3.5 pl-6 pr-5 transition-colors duration-fast hover:bg-muted motion-reduce:transition-none before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-r before:content-['']", classification ? classBar[classification] : 'before:bg-border-strong', className)}>{children}</li>;
}
export function RowTrigger({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={join("cursor-pointer text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-focus focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring", className)} />;
}
/** 줄 오른쪽 마감 표시. 3일 이하는 강조한다. null이면 상시. */
export function DueDate({ days, date }: { days: number | null; date?: string }) {
  if (days === null) return <span className="text-right text-body-sm font-bold text-muted-foreground">상시</span>;
  // 음수는 이미 마감된 공고: 강조하지 않고 '마감'으로 보인다.
  return <span className={join('grid text-right tabular-nums', days < 0 ? 'text-muted-foreground' : days <= 3 ? 'text-destructive' : 'text-foreground')}><span className="text-body-lg font-extrabold">{days < 0 ? '마감' : days === 0 ? '오늘' : `D-${days}`}</span>{date ? <span className="text-micro font-normal text-muted-foreground">{date}</span> : null}</span>;
}

/** 빈 상태와 오류. 오류는 다시 시도 같은 행동을 함께 준다. */
export function StatePanel({ tone = 'empty', title, description, actions }: { tone?: 'empty' | 'error'; title: ReactNode; description: ReactNode; actions?: ReactNode }) {
  return <div role={tone === 'error' ? 'alert' : undefined} className={join('max-w-2xl animate-fade-up rounded-surface px-11 py-10 motion-reduce:animate-fade', tone === 'error' ? 'bg-destructive-muted' : 'border-2 border-dashed border-border-strong bg-card')}>
    <h2 className={join('text-body-lg font-extrabold', tone === 'error' ? 'text-destructive' : 'text-foreground')}>{title}</h2>
    <p className="mt-1.5 text-body-sm text-muted-foreground">{description}</p>
    {actions ? <div className="mt-5 flex flex-wrap gap-2">{actions}</div> : null}
  </div>;
}
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={join('h-3 animate-shimmer rounded-full bg-gradient-to-r from-muted via-border to-muted bg-[length:280%_100%] motion-reduce:animate-none', className)} />;
}

/** 글 덩어리 자리를 잡는 스켈레톤 줄들. 화면 낭독기에는 label을 읽어 준다(줄 자체는 aria-hidden). */
export function Loading({ label, lines = 3, className }: { label?: string; lines?: number; className?: string }) {
  return <div className={join('grid gap-2.5', className)}>
    {label ? <p role="status" className="sr-only">{label}</p> : null}
    {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={i === lines - 1 ? 'w-2/3' : 'w-full'} />)}
  </div>;
}
/** 알림 자리(아래 가운데). 화면 낭독기가 새 알림을 읽도록 늘 그려 두고 안에 Toast를 넣거나 뺀다. */
export function ToastRegion({ className, children }: PropsWithChildren<{ className?: string }>) {
  return <div role="status" className={join('pointer-events-none fixed inset-x-0 z-10 flex justify-center', className ?? 'bottom-12')}>{children}</div>;
}
/** 어두운 Toast 위의 행동 버튼(Button variant="quiet"에 붙임). */
export const toastAction = '!text-background hover:enabled:bg-transparent hover:enabled:underline';
/** 아래 가운데에 잠깐 뜨는 알림. 되돌리기처럼 행동을 붙일 수 있다. ToastRegion 안에 둔다. */
export function Toast({ children, action }: PropsWithChildren<{ action?: ReactNode }>) {
  return <div className="pointer-events-auto flex animate-fade-up items-center gap-3.5 rounded-full bg-foreground py-2.5 motion-reduce:animate-fade pl-5 pr-2.5 text-body-sm text-background shadow-lg">{children}{action}</div>;
}

/** NextStep 로고 마크: 인디고 면 위에 올라가는 계단과 다음 한 칸(점). 테마 역할 색을 따른다. 장식이면 label을 비운다. */
export function LogoMark({ className = 'size-9', label, inverse = false }: { className?: string; label?: string; inverse?: boolean }) {
  // Tailwind가 클래스 이름을 찾도록 전체 이름으로 적는다. inverse는 인디고 면 위에 올릴 때 쓴다.
  const [face, line, dot] = inverse ? ['fill-primary-foreground', 'stroke-primary', 'fill-primary'] : ['fill-primary', 'stroke-primary-foreground', 'fill-primary-foreground'];
  return <svg viewBox="0 0 32 32" className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: 'false' })}>
    <rect width="32" height="32" rx="9" className={face} />
    <path d="M7.5 23.5h5v-5h5v-5h5" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={line} />
    <circle cx="23.5" cy="8.5" r="2.25" className={dot} />
  </svg>;
}
/** 마크 + 글자. 로그인 전 소개 면처럼 이름을 함께 보여 줄 때 쓴다. */
export function Logo({ inverse = false }: { inverse?: boolean }) {
  return <span className="inline-flex items-center gap-2.5 text-title font-extrabold tracking-tight"><LogoMark className="size-8" inverse={inverse} />NextStep</span>;
}
/** 구글 로그인 버튼용 G 마크. 브랜드 4색 리터럴이며 테마 토큰을 쓰지 않는다. */
export function GoogleMark() {
  return <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>;
}

const bannerTone = {
  info: { box: 'border-info-border bg-info-muted', icon: Info, color: 'text-info' },
  success: { box: 'border-success-border bg-success-muted', icon: CircleCheck, color: 'text-success' },
  warning: { box: 'border-warning-border bg-warning-muted', icon: TriangleAlert, color: 'text-warning' },
  destructive: { box: 'border-destructive-border bg-destructive-muted', icon: CircleAlert, color: 'text-destructive' },
} as const;
/**
 * 화면·구역 단위의 지속 알림(불러오기 실패·주의할 상태). 잠깐 알림은 Toast, 입력 하나의 오류는 Field error.
 * 오류(destructive)는 role="alert"로 바로 읽히고 나머지는 role="status". 색과 함께 아이콘·글자로 뜻을 전한다.
 */
export function Banner({ tone = 'info', title, children, action, onDismiss, className }: PropsWithChildren<{ tone?: keyof typeof bannerTone; title?: ReactNode; action?: ReactNode; onDismiss?: () => void; className?: string }>) {
  const { box, icon: Icon, color } = bannerTone[tone];
  return <div role={tone === 'destructive' ? 'alert' : 'status'} className={join('flex items-start gap-3 rounded-xl border px-4 py-3.5 text-body-sm', box, className)}>
    <Icon className={join('mt-0.5 size-icon-md shrink-0 stroke-icon', color)} aria-hidden="true" focusable="false" />
    <div className="grid min-w-0 flex-1 gap-0.5">
      {title ? <p className="font-bold text-foreground">{title}</p> : null}
      {children ? <div className={title ? 'text-muted-foreground' : 'text-foreground'}>{children}</div> : null}
    </div>
    {action}
    {onDismiss ? <button type="button" aria-label="알림 닫기" onClick={onDismiss} className={join('grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-surface-hover', focus)}><X className="size-icon-base shrink-0 stroke-emphasis" aria-hidden="true" focusable="false" /></button> : null}
  </div>;
}
