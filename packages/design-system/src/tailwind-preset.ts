import type { Config } from 'tailwindcss';
import core from './core/tailwind-preset.js';

// 공통 유틸리티 이름은 코어 preset이 준다. 여기에는 NextStep 역할(분류 색·앱 틀 치수)만 더한다.
const color = (name: string) => `var(--ds-color-${name})`;
const preset = {
  presets: [core],
  theme: {
    extend: {
      colors: {
        'class-basic': { DEFAULT: color('class-basic'), muted: color('class-basic-muted') },
        'class-challenge': { DEFAULT: color('class-challenge'), muted: color('class-challenge-muted') },
        'class-unknown': { DEFAULT: color('class-unknown'), muted: color('class-unknown-muted') },
        'class-exclude': { DEFAULT: color('class-exclude'), muted: color('class-exclude-muted') },
      },
      spacing: { rail: 'var(--ds-rail-width)', header: 'var(--ds-header-height)', statusbar: 'var(--ds-statusbar-height)' },
    },
  },
} satisfies Partial<Config>;
export default preset;
