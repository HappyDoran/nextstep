// 클래스 문자열 도우미. 'use client'가 없는 모듈이라 서버 컴포넌트(display.tsx 등)에서도 부를 수 있다.
// 클라이언트 모듈(controls.tsx)에 두면 Next.js 서버 컴포넌트가 함수 대신 클라이언트 참조를 받아 실패한다.
export const focus = 'focus-visible:outline focus-visible:outline-focus focus-visible:outline-ring focus-visible:outline-offset-focus';
export const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');
