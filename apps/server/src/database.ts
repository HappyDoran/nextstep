import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

export const SCHEMA_VERSION = 29;

// 쓰기 트랜잭션(BEGIN IMMEDIATE)에서 fn을 동기로 실행한다. fn 안에서 await하지 않는다.
// fn이 직접 ROLLBACK하고 돌아오면 COMMIT하지 않고, 예외면 되돌린 뒤 다시 던진다.
export function tx<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    if (db.isTransaction) db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(filename: string) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  try {
    if (filename !== ':memory:') chmodSync(filename, 0o600);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    db.exec('BEGIN IMMEDIATE');
    const version = Number((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
    if (version > SCHEMA_VERSION) throw new Error('지원하지 않는 DB 버전입니다.');
    if (version < 1) {
      db.exec(`CREATE TABLE service_metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
        INSERT INTO service_metadata VALUES ('service', 'nextstep');
        PRAGMA user_version = 1;`);
    }
    if (version < 2) {
      // P1-02: 초대 계정·세션과 사용자 소유 자료(지원 건). 사용자 삭제 시 소유 자료는 외래키로 함께 지운다.
      db.exec(`CREATE TABLE users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL
        ) STRICT;
        CREATE TABLE invites (
          code_hash TEXT PRIMARY KEY,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          used_at TEXT
        ) STRICT;
        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL
        ) STRICT;
        CREATE INDEX sessions_user ON sessions(user_id);
        CREATE TABLE applications (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          company TEXT NOT NULL,
          role_title TEXT NOT NULL,
          posting_url TEXT,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        ) STRICT;
        CREATE INDEX applications_user ON applications(user_id, created_at);
        PRAGMA user_version = 2;`);
    }
    if (version < 3) {
      // P1-03: 열람은 개인 상태와 별도 속성이다. 상태·열람 변경은 최소 이력으로 남긴다. 자동 ON/OFF는 사용자 설정이다.
      db.exec(`ALTER TABLE applications ADD COLUMN read_status TEXT NOT NULL DEFAULT '정보 없음';
        ALTER TABLE users ADD COLUMN auto_enabled INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE application_events (
          id TEXT PRIMARY KEY,
          application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
          field TEXT NOT NULL,
          from_value TEXT,
          to_value TEXT NOT NULL,
          source TEXT NOT NULL,
          at TEXT NOT NULL
        ) STRICT;
        CREATE INDEX application_events_app ON application_events(application_id, at);
        PRAGMA user_version = 3;`);
    }
    if (version < 4) {
      // P1-04: 사용자당 활성 이력서 한 개(원본은 비공개 파일, 추출 본문은 DB)와 사용자가 확인한 프로필·필터.
      db.exec(`CREATE TABLE documents (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          filename TEXT NOT NULL,
          size INTEGER NOT NULL,
          storage_key TEXT NOT NULL,
          text TEXT NOT NULL,
          created_at TEXT NOT NULL,
          UNIQUE (user_id, kind)
        ) STRICT;
        CREATE TABLE profiles (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          data TEXT NOT NULL,
          updated_at TEXT NOT NULL
        ) STRICT;
        PRAGMA user_version = 4;`);
    }
    if (version < 5) {
      // P1-04: 공고 사실(원문 없음)·작업 기록·사용자별 추천. owner_user_id가 있으면 사용자가 넣은 링크로 가져온 개인 공고다.
      db.exec(`CREATE TABLE postings (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          source_id TEXT NOT NULL,
          owner_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          url TEXT NOT NULL,
          title TEXT NOT NULL,
          company TEXT NOT NULL,
          deadline TEXT,
          always_hire INTEGER NOT NULL,
          location TEXT,
          remote INTEGER,
          careers TEXT NOT NULL,
          company_type TEXT,
          employee_count INTEGER,
          external_apply_url TEXT,
          requirements TEXT,
          body_failure TEXT,
          collected_mode TEXT NOT NULL,
          checked_at TEXT NOT NULL
        ) STRICT;
        CREATE UNIQUE INDEX postings_key ON postings(source, source_id, ifnull(owner_user_id, ''));
        CREATE TABLE jobs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          payload TEXT,
          status TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          error_code TEXT,
          result TEXT,
          created_at TEXT NOT NULL,
          started_at TEXT,
          finished_at TEXT,
          lease_until TEXT
        ) STRICT;
        CREATE UNIQUE INDEX jobs_active ON jobs(user_id, kind) WHERE status IN ('대기', '실행중');
        CREATE INDEX jobs_queue ON jobs(status, created_at);
        CREATE TABLE recommendations (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          posting_id TEXT NOT NULL REFERENCES postings(id) ON DELETE CASCADE,
          basis TEXT NOT NULL,
          classification TEXT NOT NULL,
          judgement TEXT NOT NULL,
          hidden INTEGER NOT NULL DEFAULT 0,
          evaluated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, posting_id)
        ) STRICT;
        PRAGMA user_version = 5;`);
    }
    if (version < 6) {
      // P1-05: 네이버 연결(비밀번호는 암호화), 편지함별 확보 위치, 채용 메일 최소 근거, 확인 요청, 정정 재적용 억제.
      db.exec(`CREATE TABLE mail_connections (
          user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          provider TEXT NOT NULL,
          account TEXT NOT NULL,
          secret TEXT NOT NULL,
          status TEXT NOT NULL,
          consent_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_success_at TEXT,
          last_error TEXT,
          range_incomplete INTEGER NOT NULL DEFAULT 0
        ) STRICT;
        CREATE TABLE mail_cursors (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          mailbox TEXT NOT NULL,
          uid_validity TEXT NOT NULL,
          last_uid INTEGER NOT NULL,
          PRIMARY KEY (user_id, mailbox)
        ) STRICT;
        CREATE TABLE mail_messages (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          provider TEXT NOT NULL,
          message_key TEXT NOT NULL,
          received_at TEXT,
          subject TEXT NOT NULL,
          platform TEXT,
          classification TEXT NOT NULL,
          evidence TEXT,
          posting_key TEXT,
          application_id TEXT REFERENCES applications(id) ON DELETE SET NULL,
          outcome TEXT NOT NULL,
          processed_at TEXT NOT NULL,
          UNIQUE (user_id, provider, message_key)
        ) STRICT;
        CREATE TABLE review_requests (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          message_id TEXT NOT NULL REFERENCES mail_messages(id) ON DELETE CASCADE,
          reason TEXT NOT NULL,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          resolved_at TEXT,
          UNIQUE (message_id)
        ) STRICT;
        CREATE TABLE evidence_suppressions (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          message_key TEXT NOT NULL,
          application_id TEXT,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, message_key)
        ) STRICT;
        ALTER TABLE applications ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual';
        ALTER TABLE application_events ADD COLUMN message_id TEXT;
        PRAGMA user_version = 6;`);
    }
    if (version < 7) {
      // P1-05: 보관한 메일을 나중에 해석할 때 본문을 다시 조회할 위치(편지함·UIDVALIDITY·UID). 본문은 저장하지 않는다.
      db.exec(`ALTER TABLE mail_messages ADD COLUMN mailbox TEXT;
        ALTER TABLE mail_messages ADD COLUMN uid_validity TEXT;
        ALTER TABLE mail_messages ADD COLUMN uid INTEGER;
        ALTER TABLE mail_messages ADD COLUMN interpret_attempts INTEGER NOT NULL DEFAULT 0;
        PRAGMA user_version = 7;`);
    }
    if (version < 8) {
      // P1-06: 1차 자동화 권한은 초대 테스트 권한(가입 시 부여). 예약 실행은 사용자·날짜·종류별 한 번만 만든다.
      db.exec(`ALTER TABLE users ADD COLUMN test_permission INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE jobs ADD COLUMN scheduled INTEGER NOT NULL DEFAULT 0;
        CREATE TABLE schedule_runs (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          run_date TEXT NOT NULL,
          kind TEXT NOT NULL,
          job_id TEXT,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, run_date, kind)
        ) STRICT;
        PRAGMA user_version = 8;`);
    }
    if (version < 9) {
      // P1-04: 텍스트가 없는 PDF 쪽 번호(JSON 배열). 이미지 쪽이 섞인 이력서를 사용자에게 경고한다.
      db.exec(`ALTER TABLE documents ADD COLUMN empty_pages TEXT NOT NULL DEFAULT '[]';
        PRAGMA user_version = 9;`);
    }
    if (version < 10) {
      // 공고는 사용자별 갱신으로 그 사용자 자료로만 저장한다(사용자 결정 2026-11-10). 공용 공고와 그 추천은 지우고 다음 갱신에서 다시 모은다.
      // acquired_by: auto(자동 수집)·link(사용자가 넣은 링크).
      db.exec(`DELETE FROM postings WHERE owner_user_id IS NULL;
        ALTER TABLE postings RENAME COLUMN collected_mode TO acquired_by;
        UPDATE postings SET acquired_by = 'link';
        PRAGMA user_version = 10;`);
    }
    // 버전 11의 사용자별 OpenAI 키 표(ai_settings)는 로컬 LLM 전환으로 없앴다(P1-10). 15에서 기존 표를 지운다.
    if (version < 12) {
      // P1-11: 포트폴리오·경력기술서 kind, OCR로 읽은 쪽 번호, 사용자가 MD를 고쳤는지.
      db.exec(`ALTER TABLE documents ADD COLUMN ocr_pages TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE documents ADD COLUMN edited INTEGER NOT NULL DEFAULT 0;
        PRAGMA user_version = 12;`);
    }
    if (version < 13) {
      // P1-12: 조회한 범위 시작(covered_since)·과거 범위 넓히기 목표(backfill_since)와 편지함별 진행 위치.
      // 이전 연결은 최초 조회 기본값(동의 시각 기준 90일)으로 채운다.
      db.exec(`ALTER TABLE mail_connections ADD COLUMN covered_since TEXT;
        ALTER TABLE mail_connections ADD COLUMN backfill_since TEXT;
        UPDATE mail_connections SET covered_since = strftime('%Y-%m-%dT%H:%M:%fZ', consent_at, '-90 days');
        CREATE TABLE mail_backfill (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          mailbox TEXT NOT NULL,
          uid_validity TEXT NOT NULL,
          below_uid INTEGER NOT NULL,
          PRIMARY KEY (user_id, mailbox)
        ) STRICT;
        PRAGMA user_version = 13;`);
    }
    if (version < 14) {
      // P1-13: 추천 피드백·제외 복구, 지원 건 필드 잠금(JSON 배열), 확인 요청 보류.
      db.exec(`ALTER TABLE recommendations ADD COLUMN feedback TEXT;
        ALTER TABLE recommendations ADD COLUMN restored INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE applications ADD COLUMN locked_fields TEXT NOT NULL DEFAULT '[]';
        ALTER TABLE review_requests ADD COLUMN held INTEGER NOT NULL DEFAULT 0;
        PRAGMA user_version = 14;`);
    }
    if (version < 15) {
      // P1-10: 사용자별 OpenAI 키 기능 제거. 암호문이 빈 페이지에 남지 않게 덮어쓰며 지운다.
      db.exec(`PRAGMA secure_delete = ON;
        DROP TABLE IF EXISTS ai_settings;
        PRAGMA secure_delete = OFF;
        PRAGMA user_version = 15;`);
    }
    if (version < 16) {
      // 확인 목록 묶음 처리: 확인 요청에 AI가 읽은 회사·직무를 남겨 회사별로 묶고 연결 대상을 제안한다.
      db.exec(`ALTER TABLE review_requests ADD COLUMN company TEXT;
        ALTER TABLE review_requests ADD COLUMN role_title TEXT;
        PRAGMA user_version = 16;`);
    }
    if (version < 17) {
      // 구글 로그인 전환(기획서 0.2.12): 이메일·비밀번호 로그인을 없앤다. 계정은 구글 sub로 찾고,
      // 기존 계정은 같은 이메일의 첫 구글 로그인에서 연결했다(미연결 계정이 없어 2026-12-08 그 경로를 지움). 비밀번호 해시는 덮어써 지운다(열은 호환용으로 빈 값).
      // login_codes: 데스크톱 앱이 기본 브라우저 로그인 결과를 넘겨받는 1회용 코드(해시만, 2분).
      db.exec(`ALTER TABLE users ADD COLUMN google_sub TEXT;
        CREATE UNIQUE INDEX users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
        PRAGMA secure_delete = ON;
        UPDATE users SET password_hash = '';
        PRAGMA secure_delete = OFF;
        CREATE TABLE login_codes (
          code_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TEXT NOT NULL
        ) STRICT;
        PRAGMA user_version = 17;`);
    }
    if (version < 18) {
      // 가입 흐름 변경(기획서 0.2.13): 구글 로그인 먼저, 미등록 계정은 그 계정 전용 초대 코드를 요청해 입력한다.
      // invites.google_sub: 요청한 구글 계정에만 쓰이는 코드(NULL은 운영자가 명령으로 만든 누구나 쓰는 코드).
      // pending_logins: 코드 입력을 기다리는 구글 계정(14일). 앱을 다시 열어도 입력 화면부터 잇는다.
      // login_codes: 데스크톱 1회용 코드가 등록 계정(user_id) 또는 입력 대기 계정(google_sub·email)을 넘긴다.
      db.exec(`ALTER TABLE invites ADD COLUMN google_sub TEXT;
        CREATE TABLE pending_logins (
          token_hash TEXT PRIMARY KEY,
          google_sub TEXT NOT NULL,
          email TEXT NOT NULL,
          expires_at TEXT NOT NULL
        ) STRICT;
        DROP TABLE login_codes;
        CREATE TABLE login_codes (
          code_hash TEXT PRIMARY KEY,
          user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
          google_sub TEXT,
          email TEXT,
          expires_at TEXT NOT NULL,
          CHECK ((user_id IS NULL) != (google_sub IS NULL))
        ) STRICT;
        PRAGMA user_version = 18;`);
    }
    if (version < 19) {
      // 서류 버전 기록: kind별 여러 버전(최대 DOCUMENT_VERSION_MAX)을 두고 활성(active = 1) 하나만 추천·조회에 쓴다.
      // UNIQUE (user_id, kind)를 없애려 표를 다시 만든다(documents를 참조하는 외래키 없음). 기존 문서는 활성으로 남긴다.
      db.exec(`CREATE TABLE documents_new (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          filename TEXT NOT NULL,
          size INTEGER NOT NULL,
          storage_key TEXT NOT NULL,
          text TEXT NOT NULL,
          created_at TEXT NOT NULL,
          empty_pages TEXT NOT NULL DEFAULT '[]',
          ocr_pages TEXT NOT NULL DEFAULT '[]',
          edited INTEGER NOT NULL DEFAULT 0,
          active INTEGER NOT NULL DEFAULT 1
        ) STRICT;
        INSERT INTO documents_new (id, user_id, kind, filename, size, storage_key, text, created_at, empty_pages, ocr_pages, edited, active)
          SELECT id, user_id, kind, filename, size, storage_key, text, created_at, empty_pages, ocr_pages, edited, 1 FROM documents;
        DROP TABLE documents;
        ALTER TABLE documents_new RENAME TO documents;
        CREATE UNIQUE INDEX documents_active ON documents(user_id, kind) WHERE active = 1;
        CREATE INDEX documents_user_kind ON documents(user_id, kind, created_at);
        PRAGMA user_version = 19;`);
    }
    if (version < 20) {
      // 사용자가 원문에서 마감을 확인한 시각. 출처가 마감을 늦게 반영(조기 마감)해도 다시 수집이 지우지 않는다.
      // 이전 버전을 다시 실행하는 경우(시험의 버전 되돌림)에도 열을 두 번 만들지 않는다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('postings') WHERE name = 'closed_at'").get()) db.exec('ALTER TABLE postings ADD COLUMN closed_at TEXT');
      db.exec('PRAGMA user_version = 20');
    }
    if (version < 21) {
      // 자소설닷컴 출처 제거(사용자 결정 2026-11-25, 사이트가 자동 요청 차단): 받아 둔 자소설닷컴 공고와 그 추천(외래키로 함께)을 지운다.
      // 지원 현황·메일 기록은 개인 자료라 남긴다.
      db.exec("DELETE FROM postings WHERE source = 'jasoseol'; PRAGMA user_version = 21;");
    }
    if (version < 22) {
      // 내 AI 연결(사용자 결정 2026-11-26): 각 사용자의 기기 실행기가 자기 Codex·Claude 계정으로 분석할 일과 그 결과.
      // ai_tasks.input에는 모델 입력(공고 본문·서류 글)이 들어가므로 끝나면 지우고 최대 3일만 둔다(retention.ts).
      // fallback_at: 이 시각까지 아무도 끝내지 않으면 서버 로컬 모델로 처리. null이면 로컬 결과가 이미 있고 내 AI 결과로 바꿀 일(승격).
      // candidate_facts: 서류 묶음(지시문 버전+본문 해시)별 지원자 사실. 서류가 바뀔 때만 다시 뽑는다.
      db.exec(`CREATE TABLE IF NOT EXISTS ai_tasks (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          ref TEXT NOT NULL,
          input TEXT NOT NULL,
          status TEXT NOT NULL,
          lease_until TEXT,
          fallback_at TEXT,
          created_at TEXT NOT NULL
        ) STRICT;
        CREATE UNIQUE INDEX IF NOT EXISTS ai_tasks_ref ON ai_tasks(user_id, kind, ref);
        CREATE TABLE IF NOT EXISTS candidate_facts (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          docs_key TEXT NOT NULL,
          facts TEXT NOT NULL,
          provider TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (user_id, docs_key)
        ) STRICT;`);
      // 이전 버전을 다시 실행하는 경우(시험의 버전 되돌림)에도 열을 두 번 만들지 않는다.
      for (const column of ['ai_settings', 'ai_runner', 'ai_runner_seen_at', 'ai_usage']) {
        if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = ?").get(column)) db.exec(`ALTER TABLE users ADD COLUMN ${column} TEXT`);
      }
      db.exec('PRAGMA user_version = 22');
    }
    if (version < 23) {
      // 별로 이유(P1-19 ② 정확도 측정, 2026-11-27): 판정이 어디서 틀렸는지 모은다. 별로를 지우면 함께 지운다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('recommendations') WHERE name = 'feedback_reason'").get()) db.exec('ALTER TABLE recommendations ADD COLUMN feedback_reason TEXT');
      db.exec('PRAGMA user_version = 23');
    }
    if (version < 24) {
      // 새 공고 표시(P1-19 ④, 2026-11-27): 그 사용자 자료로 처음 들어온 시각. 기존 공고는 마지막 확인 시각으로 채운다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('postings') WHERE name = 'first_seen_at'").get()) db.exec('ALTER TABLE postings ADD COLUMN first_seen_at TEXT; UPDATE postings SET first_seen_at = checked_at');
      db.exec('PRAGMA user_version = 24');
    }
    if (version < 25) {
      // Claude 경로·로컬 모델 학습(사용자 결정 2026-11-28).
      // ai_tasks.provider: 공고 일은 경로(codex·claude)마다 하나씩 둔다. ''는 어느 경로든 받는 일(서류, 이전 버전에서 쌓인 일).
      // ai_samples: 같은 공고 입력에 대한 경로별(codex·claude·local) 조건 추출 결과. 공개 채용공고 본문만 두며 서류·메일은 넣지 않는다.
      // 로컬 모델을 Codex·Claude 결과에 맞춰 학습·평가하는 자료이며 90일 뒤 지운다(retention.ts).
      if (!db.prepare("SELECT 1 FROM pragma_table_info('ai_tasks') WHERE name = 'provider'").get()) db.exec("ALTER TABLE ai_tasks ADD COLUMN provider TEXT NOT NULL DEFAULT ''");
      db.exec(`DROP INDEX IF EXISTS ai_tasks_ref;
        CREATE UNIQUE INDEX IF NOT EXISTS ai_tasks_ref_provider ON ai_tasks(user_id, kind, ref, provider);
        CREATE TABLE IF NOT EXISTS ai_samples (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          posting_id TEXT NOT NULL,
          version TEXT NOT NULL,
          input TEXT NOT NULL,
          codex TEXT,
          claude TEXT,
          local TEXT,
          local_model TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (user_id, posting_id, version)
        ) STRICT;
        PRAGMA user_version = 25;`);
    }
    if (version < 26) {
      // AI 해석이 잘못된 출력·시간 초과로 한도(3번)에 이른 메일은 연결 불명에 멈춰 있었다(2026-11-17 실제 1건).
      // 이제 한도에서 제목 정보로 반영하거나 확인 요청으로 넘기므로, 멈춘 메일을 한 번 더 해석하게 되돌린다.
      db.exec("UPDATE mail_messages SET interpret_attempts = 2 WHERE outcome = 'unlinked' AND interpret_attempts >= 3; PRAGMA user_version = 26;");
    }
    if (version < 27) {
      // 미확인 직접 풀기(2027-01-02): 사용자가 원문에서 조건을 확인한 미확인 공고는 기본으로 본다. 다시 판정해도 유지한다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('recommendations') WHERE name = 'confirmed'").get()) db.exec('ALTER TABLE recommendations ADD COLUMN confirmed INTEGER NOT NULL DEFAULT 0');
      db.exec('PRAGMA user_version = 27');
    }
    if (version < 28) {
      // 채용 절차(2027-01-02): 본문에서 읽은 단계 목록(JSON). 본문은 저장하지 않는다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('postings') WHERE name = 'process'").get()) db.exec('ALTER TABLE postings ADD COLUMN process TEXT');
      db.exec('PRAGMA user_version = 28');
    }
    if (version < 29) {
      // 글자 인식으로 100자를 못 읽은 본문 이미지 주소(줄바꿈으로 이음, 2027-01-02 갱신 17분→49분). 같은 이미지면 다음 갱신에서 다시 읽지 않는다.
      if (!db.prepare("SELECT 1 FROM pragma_table_info('postings') WHERE name = 'image_text_failed'").get()) db.exec('ALTER TABLE postings ADD COLUMN image_text_failed TEXT');
      db.exec('PRAGMA user_version = 29');
    }
    db.exec('COMMIT');
    // 버전 확인 뒤에 설정해 거부한 미래 DB의 저널 모드를 바꾸지 않는다.
    db.exec('PRAGMA journal_mode = WAL');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
