import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../src/core/check.mjs';

// 공통 코어 검사: 코어 파일 무변경(manifest 해시), NextStep tokens.css가 brand 단계 외 공통 토큰을 덮어쓰지 않음,
// 모든 var(--ds-*) 참조, Light·Dark 대비(본문·피드백 4.5:1, 포커스·입력 경계 3:1). 분류 글자는 자기 연한 배경과 카드 위에서 4.5:1.
test('공통 코어 검사와 분류 색 대비를 통과한다', () => {
  const extraPairs = ['basic', 'challenge', 'unknown', 'exclude'].flatMap(role => [[`class-${role}`, `class-${role}-muted`, 4.5], [`class-${role}`, 'card', 4.5]]);
  assert.deepEqual(check({ extraPairs }), []);
});
