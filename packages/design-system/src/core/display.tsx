import type { PropsWithChildren, ReactNode } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';

import { focus, join } from './controls.js';

/** 둥근 표시. tone에 색 클래스(예: 'bg-success-muted text-success')를 주면 그 색, 없으면 회색. */
export function Tag({ tone, className, children }: PropsWithChildren<{ tone?: string | undefined; className?: string }>) {
  return <span className={join('inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-caption font-bold', tone ?? 'bg-muted text-muted-foreground', className)}>{children}</span>;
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
