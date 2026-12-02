import { ChevronDown, LoaderCircle, Upload } from 'lucide-react';
import { useId, useState, type ButtonHTMLAttributes, type DragEvent, type InputHTMLAttributes, type PropsWithChildren, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export const focus = 'focus-visible:outline focus-visible:outline-focus focus-visible:outline-ring focus-visible:outline-offset-focus';
export const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

const buttonVariant = {
  primary: 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active',
  secondary: 'border-border-strong bg-card text-foreground hover:enabled:bg-muted',
  quiet: 'border-transparent bg-transparent text-muted-foreground font-medium hover:enabled:bg-muted',
  danger: 'border-transparent bg-transparent text-destructive font-medium enabled:hover:bg-destructive-muted',
} as const;
const buttonSize = { md: 'h-control px-4 text-body-sm', sm: 'h-control-sm px-3 text-caption' } as const;

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonVariant; size?: keyof typeof buttonSize };
/** 버튼 모양의 링크(외부 지원 페이지 등)에 같은 모양을 쓴다. */
export const buttonClass = (variant: keyof typeof buttonVariant = 'primary', size: keyof typeof buttonSize = 'md', className?: string) =>
  join('inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control border font-sans font-semibold transition-[color,background-color,border-color,transform] duration-fast ease-hover motion-safe:active:enabled:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none', buttonVariant[variant], buttonSize[size], focus, className);
/** 화면마다 주된 행동 하나만 primary로 둔다. 아이콘만 있으면 aria-label을 준다. */
export function Button({ variant = 'primary', size = 'md', className, ...props }: ButtonProps) {
  return <button type="button" {...props} className={buttonClass(variant, size, className)} />;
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

/** 하나만 고르는 보기 전환(상태별/회사별, 설정 구역). */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (value: T) => void }) {
  return <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1.5">
    {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)} className={join('h-control-sm cursor-pointer rounded-full border px-4 text-body-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 duration-fast motion-reduce:transition-none', option.value === value ? 'border-foreground bg-foreground font-semibold text-background' : 'border-border-strong bg-card text-muted-foreground hover:enabled:bg-muted', focus)}>{option.label}</button>)}
  </div>;
}
