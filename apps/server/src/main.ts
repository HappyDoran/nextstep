import { resolve } from 'node:path';
import { createApp } from './app.js';
import { intEnv } from './env.js';
const port = intEnv('NEXTSTEP_API_PORT', 4100, 1, 65535);
const scheduleHour = intEnv('NEXTSTEP_SCHEDULE_HOUR', 21, 0, 23);
// 배포 환경(HTTPS)에서는 NEXTSTEP_SECURE_COOKIE=1로 세션 쿠키에 Secure를 붙인다.
const app = createApp(process.env.NEXTSTEP_DB_PATH ?? resolve('.data/nextstep.sqlite'), { secureCookie: process.env.NEXTSTEP_SECURE_COOKIE === '1', worker: true, scheduleHour });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close(); });
await app.listen({ host: '127.0.0.1', port });
console.info(`NextStep API: http://127.0.0.1:${port}`);
