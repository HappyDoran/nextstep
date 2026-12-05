// 구조 검사의 프로젝트별 정답. 검사 구현은 scripts/check-structure.mjs가 소유한다.
export default {
  scope: '@nextstep',
  // workspace → 허용하는 내부 의존. 새 workspace는 여기와 TECH_RULES.md 책임 표, 역할 소유 표에 함께 등록한다.
  graph: {
    'apps/web': ['@nextstep/contracts', '@nextstep/design-system'],
    'apps/server': ['@nextstep/contracts'],
    // Electron 상주 앱은 웹을 창으로 열고 서버를 HTTP로만 부르므로 내부 패키지를 import하지 않는다.
    'apps/desktop': [],
    'packages/contracts': [],
    'packages/design-system': [],
  },
  // 브라우저·공통 코드라서 Node 내장 모듈과 서버 런타임을 import하면 안 되는 workspace.
  browserOwners: ['apps/web', 'packages/contracts', 'packages/design-system'],
  // 데스크톱 주 프로세스 런타임(electron)도 브라우저·공통 코드에 들어가면 안 된다.
  serverPackages: ['fastify', 'electron'],
  // Git에 추적되면 안 되는 경로. .env.example은 허용한다.
  forbiddenPaths: [/(^|\/)(\.env(?:\..*)?|\.data|uploads|\.private)(\/|$)/, /\.(db|sqlite|sqlite3)(-|$)/, /(^|\/)LLM_REPORT\.md$/i],
  allowedPaths: [/(^|\/)\.env\.example$/],
};
