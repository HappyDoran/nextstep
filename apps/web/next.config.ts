import { execSync } from 'node:child_process';

// 설정 일반 구역의 웹 버전: 배포 스크립트가 NEXTSTEP_BUILD(커밋, turbo 캐시 키)로 넘긴다. 없으면 지금 커밋, git이 없으면 표시하지 않는다.
const build = process.env.NEXTSTEP_BUILD ?? (() => { try { return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return undefined; } })();
const config = { transpilePackages: ['@nextstep/design-system', '@nextstep/contracts'], poweredByHeader: false,
  // 인터넷 공개 뒤 기본 보안 헤더(여기 한 곳. API는 127.0.0.1 전용이라 브라우저에는 웹 응답만 닿는다):클릭재킹 방지(frame-ancestors), HTTPS 고정, MIME 추측 금지, 외부로 주소 경로를 넘기지 않음.
  headers: () => [{ source: '/:path*', headers: [
    { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ] }],
  ...(build ? { env: { NEXT_PUBLIC_BUILD: build } } : {}) };

export default config;
