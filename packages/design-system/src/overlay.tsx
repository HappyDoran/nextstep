// NextStep 상세 창: 공통 Sheet의 머리 띠를 추천 분류 색으로 칠한다.
import type { ComponentProps } from 'react';
import { Sheet as CoreSheet } from './core/index.js';
import { classBar, type Classification } from './display.js';

export function Sheet({ classification, ...props }: Omit<ComponentProps<typeof CoreSheet>, 'accent'> & { classification?: Classification | undefined }) {
  return <CoreSheet {...props} accent={classification ? classBar[classification] : undefined} />;
}
