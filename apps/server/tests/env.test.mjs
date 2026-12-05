import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intEnv } from '../dist/env.js';

test('정수 환경 변수: 기본값·정상값·모양 오류·범위 오류 문구 구분', () => {
  assert.equal(intEnv('NEXTSTEP_SCHEDULE_HOUR', 21, 0, 23, {}), 21);
  assert.equal(intEnv('NEXTSTEP_SCHEDULE_HOUR', 21, 0, 23, { NEXTSTEP_SCHEDULE_HOUR: '0' }), 0);
  assert.equal(intEnv('NEXTSTEP_API_PORT', 4100, 1, 65535, { NEXTSTEP_API_PORT: '65535' }), 65535);
  for (const raw of ['', ' ', '9.5', 'abc', '-1', '-0', '0x15', '2e1', '+21', ' 21\n', '021']) {
    assert.throws(() => intEnv('NEXTSTEP_SCHEDULE_HOUR', 21, 0, 23, { NEXTSTEP_SCHEDULE_HOUR: raw }), /^Error: NEXTSTEP_SCHEDULE_HOUR는 앞자리 0 없는 부호 없는 십진 정수여야 합니다\.$/, raw);
  }
  assert.throws(() => intEnv('NEXTSTEP_SCHEDULE_HOUR', 21, 0, 23, { NEXTSTEP_SCHEDULE_HOUR: '24' }), /^Error: NEXTSTEP_SCHEDULE_HOUR는 0~23 정수여야 합니다\.$/);
  assert.throws(() => intEnv('NEXTSTEP_API_PORT', 4100, 1, 65535, { NEXTSTEP_API_PORT: '0' }), /^Error: NEXTSTEP_API_PORT는 1~65535 정수여야 합니다\.$/);
  assert.throws(() => intEnv('NEXTSTEP_API_PORT', 4100, 1, 65535, { NEXTSTEP_API_PORT: '12345678901234567890' }), /^Error: NEXTSTEP_API_PORT는 1~65535 정수여야 합니다\.$/);
});
