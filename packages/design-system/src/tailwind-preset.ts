import type { Config } from 'tailwindcss';

// 값은 CSS 토큰이 소유하고 이 파일은 유틸리티 이름만 연결한다.
const color = (name: string) => `var(--ns-color-${name})`;
const typeRole = (name: string): [string, { lineHeight: string; fontWeight: string; letterSpacing: string }] => [
  `var(--ns-type-${name}-size)`,
  { lineHeight: `var(--ns-type-${name}-line-height)`, fontWeight: `var(--ns-type-${name}-weight)`, letterSpacing: `var(--ns-type-${name}-tracking)` },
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
        'class-basic': { DEFAULT: color('class-basic'), muted: color('class-basic-muted') },
        'class-challenge': { DEFAULT: color('class-challenge'), muted: color('class-challenge-muted') },
        'class-unknown': { DEFAULT: color('class-unknown'), muted: color('class-unknown-muted') },
        'class-exclude': { DEFAULT: color('class-exclude'), muted: color('class-exclude-muted') },
      },
      fontFamily: { sans: ['var(--ns-font-family-sans)'], mono: ['var(--ns-font-family-mono)'] },
      fontSize: {
        display: typeRole('display'), 'title-lg': typeRole('title-lg'), title: typeRole('title'),
        'body-lg': typeRole('body-lg'), body: typeRole('body'), 'body-sm': typeRole('body-sm'),
        caption: typeRole('caption'), micro: typeRole('micro'), mono: typeRole('mono'),
      },
      lineHeight: { tight: 'var(--ns-line-height-tight)', normal: 'var(--ns-line-height-normal)', relaxed: 'var(--ns-line-height-relaxed)' },
      spacing: {
        0: 'var(--ns-space-0)', 0.5: 'var(--ns-space-0-5)', 1: 'var(--ns-space-1)', 1.5: 'var(--ns-space-1-5)',
        2: 'var(--ns-space-2)', 2.5: 'var(--ns-space-2-5)', 3: 'var(--ns-space-3)',
        4: 'var(--ns-space-4)', 5: 'var(--ns-space-5)', 6: 'var(--ns-space-6)', 8: 'var(--ns-space-8)',
        10: 'var(--ns-space-10)', 12: 'var(--ns-space-12)', 16: 'var(--ns-space-16)', 24: 'var(--ns-space-24)',
        control: 'var(--ns-control-height)', 'control-sm': 'var(--ns-control-height-sm)', 'control-lg': 'var(--ns-control-height-lg)', touch: 'var(--ns-touch-target)', 'touch-min': 'var(--ns-touch-target-min)',
        rail: 'var(--ns-rail-width)', header: 'var(--ns-header-height)', statusbar: 'var(--ns-statusbar-height)',
        'icon-xs': 'var(--ns-icon-size-xs)', 'icon-sm': 'var(--ns-icon-size-sm)',
        'icon-base': 'var(--ns-icon-size-base)', 'icon-md': 'var(--ns-icon-size-md)', 'icon-lg': 'var(--ns-icon-size-lg)',
      },
      strokeWidth: { icon: 'var(--ns-icon-stroke-width)', emphasis: 'var(--ns-icon-stroke-width-strong)' },
      maxWidth: { content: 'var(--ns-content-width)' },
      borderRadius: {
        xs: 'var(--ns-radius-xs)', sm: 'var(--ns-radius-sm)', md: 'var(--ns-radius-md)', lg: 'var(--ns-radius-lg)',
        xl: 'var(--ns-radius-xl)', '2xl': 'var(--ns-radius-2xl)', '3xl': 'var(--ns-radius-3xl)', full: 'var(--ns-radius-full)',
        control: 'var(--ns-radius-control)', surface: 'var(--ns-radius-surface)', dialog: 'var(--ns-radius-dialog)',
      },
      // 쌓임 순서는 이름으로만 쓴다.
      zIndex: { dropdown: 'var(--ns-z-dropdown)', sticky: 'var(--ns-z-sticky)', overlay: 'var(--ns-z-overlay)', modal: 'var(--ns-z-modal)', popover: 'var(--ns-z-popover)', toast: 'var(--ns-z-toast)', tooltip: 'var(--ns-z-tooltip)' },
      opacity: { disabled: 'var(--ns-opacity-disabled)', scrim: 'var(--ns-opacity-scrim)' },
      outlineWidth: { focus: 'var(--ns-focus-width)' },
      outlineOffset: { focus: 'var(--ns-focus-offset)' },
      boxShadow: { sm: 'var(--ns-shadow-sm)', md: 'var(--ns-shadow-md)', lg: 'var(--ns-shadow-lg)' },
      transitionDuration: { fast: 'var(--ns-duration-fast)', base: 'var(--ns-duration-base)', slow: 'var(--ns-duration-slow)' },
      transitionTimingFunction: { out: 'var(--ns-ease-out)', 'in-out': 'var(--ns-ease-in-out)', hover: 'var(--ns-ease-hover)', drawer: 'var(--ns-ease-drawer)' },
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
        spin: 'spin var(--ns-duration-spin) var(--ns-ease-linear) infinite',
        shimmer: 'shimmer 1.5s var(--ns-ease-linear) infinite',
        'fade-up': 'fade-up var(--ns-duration-base) var(--ns-ease-out) both',
        pop: 'pop var(--ns-duration-base) var(--ns-ease-out) both',
        rise: 'rise var(--ns-duration-fast) var(--ns-ease-out)',
        fade: 'fade var(--ns-duration-base) var(--ns-ease-out) both',
        // 짧은 조회에는 보이지 않게 160ms 뒤에 나타난다.
        'fade-late': 'fade var(--ns-duration-fast) var(--ns-ease-out) 160ms both',
        sweep: 'sweep 1.4s var(--ns-ease-in-out) infinite',
      },
    },
  },
} satisfies Partial<Config>;
export default preset;
