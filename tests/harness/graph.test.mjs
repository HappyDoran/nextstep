import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createChecker } from '../../scripts/check-structure.mjs';
import config from '../../structure.config.mjs';
const root = fileURLToPath(new URL('../..', import.meta.url));
const { dependencyErrors, importErrors } = createChecker(root, config);
const scope = config.scope;
test('서버에서 UI 의존을 차단하고 웹의 공통 계약 소비는 허용한다', () => {
  assert.equal(dependencyErrors('apps/server', { [`${scope}/design-system`]: 'workspace:*' }).length, 1);
  assert.deepEqual(dependencyErrors('apps/web', { [`${scope}/contracts`]: 'workspace:*' }), []);
});
test('정적·동적·재수출 경로에서 workspace 탈출과 src 참조를 거부한다', () => {
  for (const source of ["import x from '../../server/src/app.js'", `export * from '${scope}/contracts/src/index'`, `await import('${scope}/server')`, "require('node:fs')", "import fs from 'fs'", "import x from 'fastify'", `import x from '${scope}/design-system/missing'`, 'import(path)']) {
    assert.ok(importErrors('apps/web', 'apps/web/src/test.ts', source).length > 0, source);
  }
  assert.deepEqual(importErrors('apps/server', 'apps/server/src/app.ts', "import { openDatabase } from './database.js'"), []);
  assert.deepEqual(importErrors('apps/web', 'apps/web/src/test.ts', `import { healthSchema } from '${scope}/contracts'`), []);
  assert.deepEqual(importErrors('apps/web', 'apps/web/src/test.ts', `import preset from '${scope}/design-system/tailwind-preset'`), []);
});
test('데스크톱 런타임은 웹·공통 패키지에서 막고 데스크톱 앱은 내부 패키지를 쓰지 않는다', () => {
  assert.ok(importErrors('apps/web', 'apps/web/src/test.ts', "import { app } from 'electron'").length > 0);
  assert.ok(importErrors('packages/design-system', 'packages/design-system/src/test.ts', "require('child_process')").length > 0);
  assert.equal(dependencyErrors('apps/desktop', { [`${scope}/contracts`]: 'workspace:*' }).length, 1);
  assert.deepEqual(importErrors('apps/desktop', 'apps/desktop/src/main.ts', "import { app } from 'electron'"), []);
});
