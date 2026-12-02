import type { Config } from 'tailwindcss';

// 공통 Tailwind preset. 값은 CSS 토큰이 소유하고 이 파일은 유틸리티 이름만 연결한다.
// 프로젝트 preset은 presets: [이 preset]으로 받고 자기 역할만 extend한다.
const color = (name: string) => `var(--ds-color-${name})`;
const typeRole = (name: string): [string, { lineHeight: string; fontWeight: string; letterSpacing: string }] => [
  `var(--ds-type-${name}-size)`,
  { lineHeight: `var(--ds-type-${name}-line-height)`, fontWeight: `var(--ds-type-${name}-weight)`, letterSpacing: `var(--ds-type-${name}-tracking)` },
];
const preset = {
  theme: {
    extend: {
      colors: {
        background: color('background'), foreground: { DEFAULT: color('foreground'), subtle: color('foreground-subtle') },
        'surface-sunken': color('surface-sunken'), overlay: color('overlay'),
        link: color('link'),
        // 면 위의 마우스 올림·누름. 비활성은 색이 아니라 opacity-disabled 하나로 표시한다.
        surface: { hover: color('surface-hover'), pressed: color('surface-pressed') },
        card: { DEFAULT: color('card'), foreground: color('card-foreground') },
        popover: { DEFAULT: color('popover'), foreground: color('popover-foreground') },
        primary: { DEFAULT: color('primary'), foreground: color('primary-foreground'), hover: color('action-hover'), active: color('action-active') },
        secondary: { DEFAULT: color('secondary'), foreground: color('secondary-foreground') },
        muted: { DEFAULT: color('muted'), foreground: color('muted-foreground') },
        accent: { DEFAULT: color('accent'), foreground: color('accent-foreground') },
        destructive: { DEFAULT: color('destructive'), foreground: color('destructive-foreground'), muted: color('destructive-muted'), border: color('destructive-border'), hover: color('destructive-hover') },
        border: { DEFAULT: color('border'), strong: color('border-strong') }, input: color('input'), ring: color('ring'),
        success: { DEFAULT: color('success'), foreground: color('success-foreground'), muted: color('success-muted'), border: color('success-border') },
        warning: { DEFAULT: color('warning'), foreground: color('warning-foreground'), muted: color('warning-muted'), border: color('warning-border') },
        info: { DEFAULT: color('info'), foreground: color('info-foreground'), muted: color('info-muted'), border: color('info-border') },
        highlight: { DEFAULT: color('highlight'), muted: color('highlight-muted') },
      },
      fontFamily: { sans: ['var(--ds-font-family-sans)'], mono: ['var(--ds-font-family-mono)'] },
      fontSize: {
        display: typeRole('display'), 'title-lg': typeRole('title-lg'), title: typeRole('title'),
        'body-lg': typeRole('body-lg'), body: typeRole('body'), 'body-sm': typeRole('body-sm'),
        caption: typeRole('caption'), micro: typeRole('micro'), mono: typeRole('mono'),
      },
      lineHeight: { tight: 'var(--ds-line-height-tight)', normal: 'var(--ds-line-height-normal)', relaxed: 'var(--ds-line-height-relaxed)' },
      spacing: {
        0: 'var(--ds-space-0)', 0.5: 'var(--ds-space-0-5)', 1: 'var(--ds-space-1)', 1.5: 'var(--ds-space-1-5)',
        2: 'var(--ds-space-2)', 2.5: 'var(--ds-space-2-5)', 3: 'var(--ds-space-3)',
        4: 'var(--ds-space-4)', 5: 'var(--ds-space-5)', 6: 'var(--ds-space-6)', 8: 'var(--ds-space-8)',
        10: 'var(--ds-space-10)', 12: 'var(--ds-space-12)', 16: 'var(--ds-space-16)', 24: 'var(--ds-space-24)',
        control: 'var(--ds-control-height)', 'control-sm': 'var(--ds-control-height-sm)', 'control-lg': 'var(--ds-control-height-lg)', touch: 'var(--ds-touch-target)', 'touch-min': 'var(--ds-touch-target-min)',
        'icon-xs': 'var(--ds-icon-size-xs)', 'icon-sm': 'var(--ds-icon-size-sm)',
        'icon-base': 'var(--ds-icon-size-base)', 'icon-md': 'var(--ds-icon-size-md)', 'icon-lg': 'var(--ds-icon-size-lg)',
      },
      strokeWidth: { icon: 'var(--ds-icon-stroke-width)', emphasis: 'var(--ds-icon-stroke-width-strong)' },
      maxWidth: { content: 'var(--ds-content-width)' },
      borderRadius: {
        xs: 'var(--ds-radius-xs)', sm: 'var(--ds-radius-sm)', md: 'var(--ds-radius-md)', lg: 'var(--ds-radius-lg)',
        xl: 'var(--ds-radius-xl)', '2xl': 'var(--ds-radius-2xl)', '3xl': 'var(--ds-radius-3xl)', full: 'var(--ds-radius-full)',
        control: 'var(--ds-radius-control)', surface: 'var(--ds-radius-surface)', dialog: 'var(--ds-radius-dialog)',
      },
      // 쌓임 순서는 이름으로만 쓴다.
      zIndex: { dropdown: 'var(--ds-z-dropdown)', sticky: 'var(--ds-z-sticky)', overlay: 'var(--ds-z-overlay)', modal: 'var(--ds-z-modal)', popover: 'var(--ds-z-popover)', toast: 'var(--ds-z-toast)', tooltip: 'var(--ds-z-tooltip)' },
      opacity: { disabled: 'var(--ds-opacity-disabled)', scrim: 'var(--ds-opacity-scrim)' },
      outlineWidth: { focus: 'var(--ds-focus-width)' },
      outlineOffset: { focus: 'var(--ds-focus-offset)' },
      boxShadow: { sm: 'var(--ds-shadow-sm)', md: 'var(--ds-shadow-md)', lg: 'var(--ds-shadow-lg)' },
      transitionDuration: { fast: 'var(--ds-duration-fast)', base: 'var(--ds-duration-base)', slow: 'var(--ds-duration-slow)' },
      transitionTimingFunction: { out: 'var(--ds-ease-out)', 'in-out': 'var(--ds-ease-in-out)', hover: 'var(--ds-ease-hover)', drawer: 'var(--ds-ease-drawer)' },
      // 진입은 transform·opacity만 쓴다. 이동·반복은 쓰는 쪽에서 motion-reduce:animate-none(또는 motion-safe:)으로 끈다.
      keyframes: {
        shimmer: { from: { backgroundPosition: '140% 0' }, to: { backgroundPosition: '-140% 0' } },
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' } },
        pop: { from: { opacity: '0', transform: 'scale(0.96)' } },
        rise: { from: { transform: 'translateY(4px)' } },
        fade: { from: { opacity: '0' } },
        sweep: { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(250%)' } },
      },
      animation: {
        spin: 'spin var(--ds-duration-spin) var(--ds-ease-linear) infinite',
        shimmer: 'shimmer 1.5s var(--ds-ease-linear) infinite',
        'fade-up': 'fade-up var(--ds-duration-base) var(--ds-ease-out) both',
        pop: 'pop var(--ds-duration-base) var(--ds-ease-out) both',
        rise: 'rise var(--ds-duration-fast) var(--ds-ease-out)',
        fade: 'fade var(--ds-duration-base) var(--ds-ease-out) both',
        // 짧은 조회에는 보이지 않게 160ms 뒤에 나타난다.
        'fade-late': 'fade var(--ds-duration-fast) var(--ds-ease-out) 160ms both',
        sweep: 'sweep 1.4s var(--ds-ease-in-out) infinite',
      },
    },
  },
} satisfies Partial<Config>;
export default preset;
