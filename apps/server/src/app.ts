import Fastify, { type FastifyError } from 'fastify';
import { healthSchema } from '@nextstep/contracts';
import { openDatabase } from './database.js';
import { registerAuth } from './auth.js';
import { registerApplications } from './applications.js';
import { registerUserSettings } from './user-settings.js';
import { registerProfile } from './profile.js';
import { registerDocuments, removeUserFiles } from './documents/routes.js';
import { dirname, join } from 'node:path';
import { createSuggestHandler, registerRecommendations } from './recommend/routes.js';
import { createHandler, documentsText, rejudge, startRecheck } from './recommend/pipeline.js';
import { registerAi, startAiSweeper } from './ai/remote.js';
import { extractCandidate } from './prompts/candidate.js';
import { startWorker, type ClaimedJob } from './recommend/jobs.js';
import { startScheduler } from './schedule.js';
import { loadSecretKey } from './secrets.js';
import { registerMail } from './mail/routes.js';
import { createMailHandler } from './mail/sync.js';
import { naverBackfill, naverBodies, naverSource, type MailBodySource, type MailSource } from './mail/naver.js';
import { interpretMail } from './prompts/mail.js';

const SECURITY_HEADERS = {
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

export function createApp(databasePath: string, options: { secureCookie?: boolean; worker?: boolean; scheduleHour?: number; mailSource?: MailSource; mailBodies?: MailBodySource } = {}) {
  const db = openDatabase(databasePath);
  // 원본 파일은 DB 옆 비공개 디렉터리에 둔다(Git 제외 경로).
  const filesDir = join(dirname(databasePath), 'files');
  // 개인 자료를 로그에 남기지 않는다. 관측 이벤트는 별도 허용 목록으로 추가한다.
  const app = Fastify({ logger: false, bodyLimit: 1024 * 1024 });
  // 기본 보안 헤더: 웹(next.config.ts)과 같은 값. API는 127.0.0.1 전용이지만 웹이 응답을 옮길 때를 대비해 둔다.
  app.addHook('onRequest', async (_request, reply) => { reply.headers(SECURITY_HEADERS); });
  app.get('/health', async () => {
    const version = db.prepare('PRAGMA user_version').get() as { user_version: number };
    return healthSchema.parse({ service: 'nextstep', status: 'ok', database: 'ready', schemaVersion: version.user_version });
  });
  registerAuth(app, db, { secureCookie: options.secureCookie ?? false, onAccountDeleted: userId => removeUserFiles(filesDir, userId) });
  registerApplications(app, db);
  registerUserSettings(app, db);
  registerProfile(app, db);
  registerDocuments(app, db, filesDir);
  // 연결 비밀정보 키는 DB와 다른 파일(또는 환경 변수)에 둔다.
  const secretKey = loadSecretKey(join(dirname(databasePath), 'secret.key'));
  registerRecommendations(app, db);
  // 내 AI 연결: 사용자 기기 실행기가 자기 Codex로 분석할 일을 받고 결과를 올린다. 결과가 들어오면 그 사용자 판정을 다시 한다.
  registerAi(app, db, { documents: userId => documentsText(db, userId)?.text, onApplied: userId => { void rejudge(db, userId).catch(() => 0); } });
  // AI는 서버의 로컬 LLM 하나로 처리한다. 설정 화면에는 모델 이름만 보여 준다.
  const mailSource = options.mailSource ?? naverSource;
  const mailBodies = options.mailBodies ?? naverBodies;
  registerMail(app, db, secretKey, mailSource, mailBodies);
  // 수집·추천 작업은 요청 경로 밖의 작업자가 처리한다. 테스트는 worker:false로 끄고 직접 실행한다.
  if (options.worker) {
    const recommend = createHandler(db);
    const mail = createMailHandler(db, secretKey, mailSource, { interpret: interpretMail, bodies: mailBodies }, naverBackfill);
    // 초안 작업은 요청이 바로 돌리고, 작업자는 서버 재시작으로 다시 대기가 된 것만 맡는다.
    const suggest = createSuggestHandler(db);
    const stop = startWorker(db, (job: ClaimedJob) => (job.kind === 'mail' ? mail(job) : job.kind === 'suggest' ? suggest(job) : recommend(job)));
    // 예약 실행은 작업자와 같은 서버 프로세스에서 돈다. 브라우저를 닫아도 계속된다.
    const stopSchedule = startScheduler(db, options.scheduleHour ?? 21);
    const stopRecheck = startRecheck(db);
    const stopSweeper = startAiSweeper(db, extractCandidate);
    app.addHook('onClose', async () => { stop(); stopSchedule(); stopRecheck(); stopSweeper(); });
  }
  app.setErrorHandler((error: FastifyError, _request, reply) => {
    // 4xx는 Fastify가 판정한 클라이언트 오류이므로 상태를 유지한다. 내부 메시지는 노출하지 않는다.
    const status = error.statusCode !== undefined && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    void reply.status(status).send({ message: status === 500 ? '요청을 처리하지 못했습니다.' : '요청을 확인하세요.' });
  });
  // 작업자를 먼저 멈춘 뒤 DB를 닫는다(onClose는 등록 순서대로 실행).
  app.addHook('onClose', async () => { db.close(); });
  return app;
}
