'use client';
// 훅·이벤트를 쓰는 클라이언트 컴포넌트. Next.js 서버 컴포넌트에서 import해도 경계가 여기서 나뉜다.
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type PropsWithChildren, type ReactNode, type SyntheticEvent } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { Button } from './controls.js';
import { focus, join } from './classes.js';

/**
 * 상세·입력 창. 네이티브 <dialog>의 showModal로 포커스 가두기·Esc·바깥 비활성을 브라우저에 맡긴다.
 * 주된 행동은 footer(아래 고정 줄)에 둔다. accent는 머리 위 띠 색 클래스(기본 'before:bg-primary').
 */
export function Sheet({ open, onClose, title, eyebrow, meta, accent, footer, size = 'md', children }: PropsWithChildren<{ open: boolean; onClose: () => void; title: ReactNode; eyebrow?: ReactNode; meta?: ReactNode; accent?: string | undefined; footer?: ReactNode; size?: 'md' | 'sm' | 'lg' }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // 바깥 누르기로 닫기: 누른 곳과 뗀 곳이 모두 바깥일 때만(입력 칸에서 끌어 선택하다 바깥에서 떼도 닫히지 않게).
  const downOutside = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  // 안에 띄운 확인 창의 close도 React 트리를 따라 올라오므로 이 창이 닫힌 것만 받는다.
  return <dialog ref={ref} onClose={event => { if (event.target === event.currentTarget) onClose(); }} onMouseDown={event => { downOutside.current = event.target === ref.current; }} onClick={event => { if (event.target === ref.current && downOutside.current) onClose(); }} aria-labelledby={titleId}
    className={`m-auto max-h-[calc(100dvh-4rem)] w-[calc(100vw-2rem)] overflow-hidden rounded-dialog bg-card p-0 text-foreground shadow-lg backdrop:bg-black/40 backdrop:animate-fade open:flex open:flex-col open:animate-pop motion-reduce:open:animate-fade ${size === 'sm' ? 'max-w-lg' : size === 'lg' ? 'h-[min(52rem,calc(100dvh-4rem))] max-w-5xl' : 'max-w-3xl'}`}>
    <header className={`relative border-b border-border px-8 pb-5 pt-7 before:absolute before:inset-x-0 before:top-0 before:h-1.5 before:content-[''] ${accent ?? 'before:bg-primary'}`}>
      {eyebrow}
      <h2 id={titleId} className="mt-2.5 pr-10 text-title font-extrabold text-balance">{title}</h2>
      {meta ? <p className="mt-1 text-body-sm text-muted-foreground">{meta}</p> : null}
      <button type="button" onClick={onClose} aria-label="닫기" className="absolute right-4 top-4 grid size-9 cursor-pointer place-items-center rounded-full bg-muted text-muted-foreground focus-visible:outline focus-visible:outline-focus focus-visible:outline-ring focus-visible:outline-offset-focus"><X className="size-icon-base shrink-0 stroke-emphasis" aria-hidden="true" focusable="false" /></button>
    </header>
    {/* 넘치면 본문만 스크롤한다. 자식은 줄어들지 않게 둔다(overflow-hidden 자식이 잘리는 문제). */}
    <div className="flex min-h-0 flex-col gap-5 overflow-auto px-8 py-6 [&>*]:shrink-0">{children}</div>
    {footer ? <footer className="flex items-center gap-2 border-t border-border bg-background px-8 py-4">{footer}</footer> : null}
  </dialog>;
}

/**
 * 되돌리기 어려운 동작의 확인 창(window.confirm 대신). 네이티브 dialog라 포커스가 갇히고,
 * 첫 포커스는 취소(안전한 쪽), Esc는 취소다. 바깥 누르기로는 닫지 않는다(실수로 고른 것으로 보지 않게).
 */
export function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = '취소', tone = 'default', onConfirm, onCancel }: { open: boolean; title: ReactNode; description?: ReactNode; confirmLabel: string; cancelLabel?: string; tone?: 'default' | 'destructive'; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) { dialog.showModal(); dialog.querySelector<HTMLButtonElement>('[data-cancel]')?.focus(); }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} role="alertdialog" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} onCancel={event => { event.preventDefault(); onCancel(); }}
    className="m-auto w-[calc(100vw-2rem)] max-w-md rounded-dialog bg-card p-6 text-foreground shadow-lg backdrop:bg-overlay backdrop:opacity-scrim backdrop:animate-fade open:animate-pop motion-reduce:open:animate-fade">
    <h2 id={titleId} className="text-title font-extrabold text-balance">{title}</h2>
    {description ? <p id={descriptionId} className="mt-2 text-body-sm text-muted-foreground">{description}</p> : null}
    <div className="mt-6 flex justify-end gap-2">
      <Button variant="secondary" data-cancel onClick={onCancel}>{cancelLabel}</Button>
      <Button variant={tone === 'destructive' ? 'destructive' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
    </div>
  </dialog>;
}

export type ConfirmOptions = { title: ReactNode; description?: ReactNode; confirmLabel: string; tone?: 'default' | 'destructive' };
/**
 * window.confirm처럼 쓰는 확인: const [confirm, dialog] = useConfirm(); 화면에 {dialog}를 두고
 * if (await confirm({ title, confirmLabel, tone: 'destructive' })) 삭제();
 */
export function useConfirm() {
  const [asked, setAsked] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>(resolve => setAsked({ ...options, resolve })), []);
  const finish = (ok: boolean) => { asked?.resolve(ok); setAsked(null); };
  const dialog = <ConfirmDialog open={asked !== null} title={asked?.title} description={asked?.description} confirmLabel={asked?.confirmLabel ?? ''} tone={asked?.tone ?? 'default'} onConfirm={() => finish(true)} onCancel={() => finish(false)} />;
  return [confirm, dialog] as const;
}

/** Menu 안 한 줄 모양. 링크(<a role="menuitem">)에도 같은 모양을 쓴다. */
export const menuItemClass = (danger = false) => join('flex h-control w-full cursor-pointer items-center gap-2.5 rounded-control px-3 text-left text-body-sm no-underline hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50', danger ? 'text-destructive' : 'text-foreground', focus);
/**
 * 동작 모음(계정·더보기). 네이티브 popover라 바깥 누르기·Esc로 닫힌다. 여는 버튼에 popoverTarget={id}와 aria-haspopup="menu"를 준다.
 * 열리면 첫 항목에 포커스, 위아래 화살표·Home·End로 옮긴다.
 * 위치: 여는 버튼(popovertarget의 암묵 앵커) 아래에 왼쪽을 맞춰 붙고, 자리가 없으면 위·반대쪽으로 뒤집힌다(CSS anchor positioning).
 * side="beside"는 버튼 오른쪽에 붙어 위로 펼친다(아래쪽 끝의 계정 메뉴 등).
 * ponytail: anchor positioning이 없는 브라우저(현재 Firefox)에서는 화면 가운데에 뜬다 — 필요해지면 JS 위치 계산을 더한다.
 */
const menuSide = { below: 'mt-1 [position-area:bottom_span-right]', beside: 'ml-2 [position-area:right_span-top]' } as const;
export function Menu({ id, label, side = 'below', className, children }: PropsWithChildren<{ id: string; label: string; side?: keyof typeof menuSide; className?: string }>) {
  const ref = useRef<HTMLDivElement>(null);
  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])];
  const onToggle = (event: SyntheticEvent) => { if ((event.nativeEvent as ToggleEvent).newState === 'open') items()[0]?.focus(); };
  const onKeyDown = (event: KeyboardEvent) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const to = event.key === 'ArrowDown' ? i + 1 : event.key === 'ArrowUp' ? i - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : null;
    if (to === null || !list.length) return;
    event.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  };
  return <div ref={ref} id={id} popover="auto" role="menu" aria-label={label} onToggle={onToggle} onKeyDown={onKeyDown}
    className={join('m-0 w-64 [position-try-fallbacks:flip-block,flip-inline] rounded-surface border border-border bg-popover p-1.5 text-popover-foreground shadow-lg [&:popover-open]:animate-pop motion-reduce:[&:popover-open]:animate-fade', menuSide[side], className)}>{children}</div>;
}
export function MenuItem({ icon: Icon, danger = false, className, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; danger?: boolean }) {
  return <button type="button" role="menuitem" {...props} className={join(menuItemClass(danger), className)}>
    {Icon ? <Icon className="size-icon-base shrink-0 stroke-icon" aria-hidden="true" focusable="false" /> : null}{children}
  </button>;
}
export function MenuSeparator() {
  return <div role="separator" className="my-1 border-t border-border" />;
}
