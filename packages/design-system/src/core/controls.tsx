'use client';
// 훅·이벤트를 쓰는 클라이언트 컴포넌트. Next.js 서버 컴포넌트에서 import해도 경계가 여기서 나뉜다.
import { ChevronDown, LoaderCircle, Upload } from 'lucide-react';
import { useId, useState, type ButtonHTMLAttributes, type DragEvent, type KeyboardEvent, type InputHTMLAttributes, type PropsWithChildren, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export const focus = 'focus-visible:outline focus-visible:outline-focus focus-visible:outline-ring focus-visible:outline-offset-focus';
export const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

const buttonVariant = {
  primary: 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active',
  secondary: 'border-border-strong bg-card text-foreground hover:enabled:bg-surface-hover active:enabled:bg-surface-pressed',
  quiet: 'border-transparent bg-transparent text-muted-foreground font-medium hover:enabled:bg-surface-hover active:enabled:bg-surface-pressed',
  // 되돌릴 수 없는 동작의 확인(ConfirmDialog 등). 목록 안 가벼운 삭제는 글자형 danger.
  destructive: 'border-destructive bg-destructive text-destructive-foreground hover:enabled:bg-destructive-hover hover:enabled:border-destructive-hover',
  danger: 'border-transparent bg-transparent text-destructive font-medium enabled:hover:bg-destructive-muted',
} as const;
const buttonSize = { md: 'h-control px-4 text-body-sm', sm: 'h-control-sm px-3 text-caption' } as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonVariant; size?: keyof typeof buttonSize; loading?: boolean };
/** 버튼 모양의 링크(외부 지원 페이지 등)에 같은 모양을 쓴다. */
export const buttonClass = (variant: keyof typeof buttonVariant = 'primary', size: keyof typeof buttonSize = 'md', className?: string) =>
  join('inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border font-sans font-semibold transition-[color,background-color,border-color,transform] duration-fast ease-hover motion-safe:active:enabled:scale-[0.97] disabled:cursor-not-allowed [&:disabled:not([aria-busy=true])]:opacity-50 aria-busy:cursor-progress motion-reduce:transition-none', buttonVariant[variant], buttonSize[size], focus, className);
/**
 * 화면마다 주된 행동 하나만 primary로 둔다. 아이콘만 있으면 aria-label을 준다.
 * loading: 누를 수 없게 하고 회전 아이콘을 앞에 붙인다. 흐리게 하지 않고 글자·폭을 유지해 자리가 흔들리지 않는다.
 */
export function Button({ variant = 'primary', size = 'md', loading = false, disabled, className, children, ...props }: ButtonProps) {
  return <button type="button" {...props} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
    {loading ? <LoaderCircle className="size-icon-base shrink-0 stroke-emphasis animate-spin motion-reduce:animate-none" aria-hidden="true" focusable="false" /> : null}
    {children}
  </button>;
}

const control = join('w-full rounded-control border border-border-strong bg-card px-3 text-body-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground', focus);

/** 라벨·도움말·오류를 묶는다. 오류가 있으면 입력에 aria-invalid를 함께 준다. */
export function Field({ label, help, error, children }: PropsWithChildren<{ label: ReactNode; help?: ReactNode; error?: ReactNode }>) {
  // 도움말은 라벨 밖에 두어 입력의 이름에 섞이지 않게 한다. 오류는 role="alert"로 알린다.
  return <div className="grid gap-1.5">
    <label className="grid gap-1.5 text-body-sm font-semibold text-foreground"><span>{label}</span>{children}</label>
    {error ? <p role="alert" className="text-caption text-destructive">{error}</p> : help ? <p className="text-caption text-muted-foreground">{help}</p> : null}
  </div>;
}
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={join(control, 'h-control', className)} />;
}
/**
 * 입력하며 고르는 칸(Combobox). 네이티브 datalist라 목록 밖 값도 입력할 수 있다.
 * 목록 밖 값을 막아야 하면 Select를 쓴다. id는 페이지 안에서 겹치지 않게 준다.
 */
export function Combobox({ id, options, className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'list'> & { id: string; options: readonly string[] }) {
  return <><input {...props} id={id} list={`${id}-options`} autoComplete="off" className={join(control, 'h-control', className)} />
    <datalist id={`${id}-options`}>{options.map(option => <option key={option} value={option} />)}</datalist></>;
}
/** 날짜 고르기(DatePicker). 네이티브 date 입력이라 달력·키보드·모바일 휠을 브라우저가 맡는다. 값은 YYYY-MM-DD. */
export function DateInput({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input type="date" {...props} className={join(control, 'h-control cursor-pointer', className)} />;
}
/** 범위 안의 수 고르기(Slider). 네이티브 range라 화살표·Home·End가 동작한다. 지금 값은 옆에 글자로도 보여 준다. */
export function Slider({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <input type="range" {...props} className={join('h-touch-min w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50', focus, className)} />;
}
export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={join(control, 'min-h-24 resize-y py-2.5', className)} />;
}
export function Select({ className, size = 'md', ...props }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { size?: 'md' | 'sm' }) {
  // 브라우저 기본 화살표는 테두리에 붙어 보여(사용자 요청 2026-11-24) 숨기고 안쪽에 같은 모양을 둔다.
  return <span className={join('relative', size === 'sm' ? 'inline-grid' : 'grid')}>
    <select {...props} className={join(control, 'cursor-pointer appearance-none', size === 'sm' ? 'h-control-sm w-auto pr-8 text-caption' : 'h-control pr-10', className)} />
    <ChevronDown aria-hidden="true" focusable="false" className={join('pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground', size === 'sm' ? 'right-2.5 size-3.5' : 'right-3.5 size-4')} />
  </span>;
}

/** 켜고 끄는 설정. 네이티브 체크박스라 키보드·폼 동작을 그대로 쓴다. */
export function Toggle({ children, className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <label className={join('inline-flex cursor-pointer items-center gap-2.5 text-body-sm text-foreground', className)}>
    <input type="checkbox" role="switch" {...props} className={join('relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-border-strong transition-colors duration-fast checked:bg-primary disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none', "after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-card after:transition-transform after:duration-fast after:content-[''] checked:after:translate-x-4 motion-reduce:after:transition-none", focus)} />
    {children}
  </label>;
}

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;
// 체크박스·라디오 한 칸. 글자 첫 줄(body-sm 21px)에 맞춰 위에서 2px 내린다. 오류면 aria-invalid로 테두리를 붉힌다.
const box = join('mt-0.5 size-icon-base shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed aria-[invalid=true]:outline aria-[invalid=true]:outline-1 aria-[invalid=true]:outline-destructive', focus);
const choice = 'inline-flex cursor-pointer items-start gap-2 text-body-sm text-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:text-muted-foreground';
/** 네이티브 체크박스와 라벨(children). 여러 줄 라벨도 첫 줄에 맞춘다. */
export function Checkbox({ children, className, ...props }: ChoiceProps) {
  return <label className={join(choice, className)}><input type="checkbox" {...props} className={box} /><span>{children}</span></label>;
}
/** 네이티브 라디오와 라벨(children). 같은 묶음은 같은 name을 주고 fieldset·legend로 감싼다. */
export function Radio({ children, className, ...props }: ChoiceProps) {
  return <label className={join(choice, className)}><input type="radio" {...props} className={box} /><span>{children}</span></label>;
}

const chip = 'inline-flex h-control-sm cursor-pointer items-center gap-1.5 rounded-full border px-3 text-body-sm transition-colors duration-fast motion-reduce:transition-none';
/** 여러 개를 고르는 둥근 선택지(버튼). 폼 안에서 체크박스로 써야 하면 CheckChip을 쓴다. */
export function OptionChip({ selected, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return <button type="button" aria-pressed={selected} {...props} className={join(chip, selected ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'border-border-strong bg-card text-muted-foreground hover:bg-muted', focus, className)} />;
}
/** OptionChip과 같은 모양의 체크박스 칩(희망 직무·고용 형태 등). 네이티브 체크박스라 폼 값·키보드를 그대로 쓴다. */
export function CheckChip({ children, className, ...props }: ChoiceProps) {
  return <label className={join(chip, 'gap-2 border-border-strong bg-card text-muted-foreground hover:bg-muted has-[:checked]:border-primary has-[:checked]:bg-secondary has-[:checked]:font-semibold has-[:checked]:text-secondary-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:outline has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-offset-focus has-[[aria-invalid=true]]:border-destructive', className)}>
    <input type="checkbox" {...props} className="size-icon-base shrink-0 cursor-pointer accent-primary focus:outline-none disabled:cursor-not-allowed" />{children}
  </label>;
}

/** 파일 놓는 곳: 끌어다 놓거나 눌러서 고르면 onFile로 넘긴다. 실제 입력은 숨기고 라벨이 버튼 역할을 한다. 같은 파일을 다시 고를 수 있게 고른 뒤 값을 비운다. */
export function FileInput({ title, hint, accept, busy = false, disabled = false, error, onFile, className }: { title: ReactNode; hint?: ReactNode; accept?: string; busy?: boolean; disabled?: boolean; error?: ReactNode; onFile: (file: File) => void; className?: string }) {
  const id = useId();
  const [over, setOver] = useState(false);
  const off = busy || disabled;
  const take = (file: File | undefined) => { if (file && !off) onFile(file); };
  const onDrop = (event: DragEvent) => { event.preventDefault(); setOver(false); take(event.dataTransfer.files[0]); };
  const icon = 'size-icon-lg shrink-0 stroke-icon text-primary';
  return <div className={join('grid gap-1.5', className)}>
    <label htmlFor={id} onDragOver={e => { e.preventDefault(); if (!off) setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
      className={join('flex cursor-pointer flex-col items-center gap-2 rounded-surface border-2 border-dashed px-6 py-7 text-center transition-colors duration-fast has-[:focus-visible]:outline has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-ring motion-reduce:transition-none',
        over ? 'border-primary bg-secondary' : error ? 'border-destructive bg-background' : 'border-border-strong bg-background hover:border-primary hover:bg-muted', busy && 'pointer-events-none opacity-70', disabled && 'cursor-not-allowed opacity-50')}>
      <input id={id} type="file" accept={accept} className="sr-only" disabled={off} aria-invalid={error ? true : undefined} onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
      {busy ? <LoaderCircle className={join(icon, 'animate-spin motion-reduce:animate-none')} aria-hidden="true" focusable="false" /> : <Upload className={icon} aria-hidden="true" focusable="false" />}
      {/* 처리 중으로 바뀐 제목을 화면 낭독기가 읽게 한다. */}
      <span aria-live="polite" className="text-body-sm font-semibold text-foreground">{title}</span>
      {hint ? <span className="text-caption text-muted-foreground">{hint}</span> : null}
    </label>
    {error ? <p role="alert" className="text-caption text-destructive">{error}</p> : null}
  </div>;
}

/**
 * 하나만 고르는 보기 전환(상태별/회사별). 같은 자리의 내용 묶음을 바꾸면 Tabs.
 * 선택 = 연한 secondary 면 + primary 테두리 + 굵게(주 버튼처럼 꽉 찬 면을 쓰지 않음), 비선택 = 카드 면 + 본문 글자(비활성처럼 흐리게 하지 않음).
 */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1.5">
    {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)} className={join('h-control-sm cursor-pointer rounded-full border px-4 text-body-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 duration-fast motion-reduce:transition-none', option.value === value ? 'border-primary bg-secondary font-semibold text-secondary-foreground' : 'border-border-strong bg-card text-foreground hover:enabled:bg-muted', focus)}>{option.label}</button>)}
  </div>;
}

/**
 * 같은 자리의 내용 묶음을 바꾸는 탭(설정 구역 등). 고른 탭만 Tab 키로 들어가고 화살표·Home·End로 옮긴다.
 * 내용은 TabPanel(같은 id)로 감싼다. 세로(orientation="vertical")는 왼쪽 목록형, 가로는 밑줄형.
 */
export function Tabs<T extends string>({ id, label, options, value, onChange, orientation = 'horizontal', className }: { id: string; label: string; options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void; orientation?: 'horizontal' | 'vertical'; className?: string }) {
  const vertical = orientation === 'vertical';
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex(o => o.value === value);
    const [prev, next] = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const to = event.key === prev ? i - 1 : event.key === next ? i + 1 : event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    const target = options[(to + options.length) % options.length]!;
    onChange(target.value);
    document.getElementById(`${id}-tab-${target.value}`)?.focus();
  };
  return <div role="tablist" aria-label={label} aria-orientation={orientation} onKeyDown={move} className={join(vertical ? 'flex flex-col gap-1' : 'flex gap-1 border-b border-border', className)}>
    {options.map(option => {
      const selected = option.value === value;
      return <button key={option.value} id={`${id}-tab-${option.value}`} type="button" role="tab" aria-selected={selected} aria-controls={`${id}-panel`} tabIndex={selected ? 0 : -1} onClick={() => onChange(option.value)}
        className={join('cursor-pointer text-body-sm transition-colors duration-fast motion-reduce:transition-none', focus, vertical
          ? join('h-control rounded-control px-3 text-left', selected ? 'bg-secondary font-bold text-secondary-foreground' : 'text-muted-foreground hover:bg-surface-hover')
          : join('-mb-px border-b-2 px-3.5 py-2.5', selected ? 'border-foreground font-bold text-foreground' : 'border-transparent font-medium text-muted-foreground hover:text-foreground'))}>{option.label}</button>;
    })}
  </div>;
}
/** Tabs가 고른 내용. id·value는 Tabs와 같게 준다. */
export function TabPanel({ id, value, className, children }: PropsWithChildren<{ id: string; value: string; className?: string }>) {
  return <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`} className={className}>{children}</div>;
}
