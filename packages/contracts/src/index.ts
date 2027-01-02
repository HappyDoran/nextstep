import { z } from 'zod';
export const applicationStatusSchema = z.enum(['미지원', '지원 완료', '전형 진행중', '합격', '불합격']);
export const postingStatusSchema = z.enum(['모집중', '마감', '미확인']);
export const readStatusSchema = z.enum(['열람', '미열람', '정보 없음']);
export const healthSchema = z.object({ service: z.literal('nextstep'), status: z.literal('ok'), database: z.literal('ready'), schemaVersion: z.number().int().positive() });
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

export const sourceIdSchema = z.enum(['saramin', 'jobkorea', 'wanted', 'jumpit']);
export type SourceId = z.infer<typeof sourceIdSchema>;

// 초대 계정 인증: 구글 로그인 먼저, 미등록 계정은 초대 코드를 요청·입력해 가입한다(기획서 0.2.13).
// 데스크톱 앱 로그인: 기본 브라우저의 구글 로그인 뒤 앱으로 넘겨받은 1회용 코드.
export const desktopExchangeSchema = z.object({ code: z.string().regex(/^[\w-]{43}$/), nonce: z.string().regex(/^[\w-]{43}$/) }).strict();
export const meSchema = z.object({ id: z.string(), email: z.string() });
// 코드 입력을 기다리는 구글 계정. requested: 운영자에게 그 계정 전용 코드 요청 알림이 갔다(유효한 코드가 있다).
export const pendingSchema = z.object({ email: z.string(), requested: z.boolean() });
export type Pending = z.infer<typeof pendingSchema>;
export const inviteCodeSchema = z.object({ code: z.string().trim().min(8).max(64) }).strict();
export type Me = z.infer<typeof meSchema>;

// 지원 건: 사용자 소유 자료. URL은 식별자가 아니며 없을 수 있다.
export const applicationCreateSchema = z.object({
  company: z.string().trim().min(1).max(200),
  roleTitle: z.string().trim().min(1).max(200),
  postingUrl: z.url({ protocol: /^https$/ }).max(2000).optional(),
  status: applicationStatusSchema.default('미지원'),
}).strict();
export const applicationSchema = z.object({
  id: z.string(),
  company: z.string(),
  roleTitle: z.string(),
  postingUrl: z.string().nullable(),
  status: applicationStatusSchema,
  readStatus: readStatusSchema,
  // 사용자가 잠근 필드는 메일로 바꾸지 않는다(기획서 5절).
  lockedFields: z.array(z.enum(['status', 'readStatus'])).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
// 지원 현황 CSV 가져오기: 다른 곳(엑셀·Notion 내보내기)에서 관리하던 지원 건을 한 번에 옮긴다.
// 필수 열은 회사·직무·상태, 선택 열은 공고URL. 같은 회사·직무(또는 같은 공고 URL)가 이미 있으면 건너뛴다.
export const applicationImportSchema = z.object({ csv: z.string().min(1).max(2_000_000) }).strict();
export const applicationImportResultSchema = z.object({
  imported: z.number().int(),
  duplicates: z.number().int(),
  invalid: z.number().int(),
  // 가져온 지원 건으로 다시 연결해 보도록 해석 대기로 되돌린 확인 요청(연결 불명) 수.
  requeued: z.number().int(),
});
export type ApplicationImportResult = z.infer<typeof applicationImportResultSchema>;
// 직접 수정: 보낸 필드만 바꾼다. postingUrl은 null로 지울 수 있다.
export const applicationUpdateSchema = z.object({
  company: z.string().trim().min(1).max(200).optional(),
  roleTitle: z.string().trim().min(1).max(200).optional(),
  postingUrl: z.url({ protocol: /^https$/ }).max(2000).nullable().optional(),
  status: applicationStatusSchema.optional(),
  readStatus: readStatusSchema.optional(),
  lockedFields: z.array(z.enum(['status', 'readStatus'])).max(2).optional(),
}).strict().refine(value => Object.keys(value).length > 0);
export const applicationEventSchema = z.object({
  field: z.enum(['status', 'readStatus']),
  from: z.string().nullable(),
  to: z.string(),
  source: z.enum(['manual', 'mail', 'import']),
  at: z.string(),
});
export const applicationDetailSchema = applicationSchema.extend({ events: z.array(applicationEventSchema) });
export const automationSchema = z.object({ enabled: z.boolean() }).strict();
export type Application = z.infer<typeof applicationSchema>;

// 이력서: 사용자당 활성 문서 한 개. 추출 실패 사유는 사용자에게 재등록 경로와 함께 보여 준다.
export const resumeFailureSchema = z.enum(['unsupported_type', 'too_large', 'encrypted', 'damaged', 'scanned_or_empty', 'timeout']);
// 서류: 이력서(필수)·포트폴리오·경력기술서(선택). 모두 MD 텍스트로 바꿔 저장하고 사용자가 확인·수정한다.
export const documentKindSchema = z.enum(['resume', 'portfolio', 'career']);
export type DocumentKind = z.infer<typeof documentKindSchema>;
export const DOCUMENT_TEXT_MAX = 200_000;
// 요청 본문 상한(가장 큰 업로드인 Notion ZIP 50MB). 웹 경유 route가 이 값을 넘는 본문을 API로 넘기지 않고 413으로 거절한다.
export const UPLOAD_MAX_BYTES = 50 * 1024 * 1024;
export const resumeSchema = z.object({ id: z.string(), kind: documentKindSchema.default('resume'), filename: z.string(), size: z.number().int(), createdAt: z.string(), text: z.string(), emptyPages: z.array(z.number().int()).default([]), ocrPages: z.array(z.number().int()).default([]), edited: z.boolean().default(false) });
export type Resume = z.infer<typeof resumeSchema>;
// 서류 버전: 종류마다 올린 파일을 버전으로 남기고, 사용 중(active)인 하나만 추천에 쓴다. 목록에는 본문을 싣지 않는다.
export const DOCUMENT_VERSION_MAX = 10;
export const documentVersionSchema = z.object({ id: z.string(), filename: z.string(), size: z.number().int(), createdAt: z.string(), edited: z.boolean(), active: z.boolean() });

// 프로필·필터: 사용자가 확인한 사실만 저장한다. 직무는 기획서 3절 여섯 직무, 복수 선택은 OR.
// 선호(지역·원격·고용 형태·요구 경력)는 사용자만 고른다. 빈 목록·null은 제한 없음(전국·전체)이다.
export const jobFamilySchema = z.enum(['프론트엔드', '앱 개발', '디자인', '기획', '백엔드', 'QA']);
export type JobFamily = z.infer<typeof jobFamilySchema>;
export const companyTypeSchema = z.enum(['대기업', '중견기업', '중소기업', '벤처·스타트업']);
export const employmentTypeSchema = z.enum(['정규직', '계약직', '인턴', '프리랜서']);
export const profileSchema = z.object({
  jobFamilies: z.array(jobFamilySchema).min(1).max(6),
  experiences: z.array(z.object({ jobFamily: jobFamilySchema, years: z.number().min(0).max(50) })).max(6),
  regions: z.array(z.string().trim().min(1).max(40)).max(10),
  remoteOk: z.boolean(),
  employmentTypes: z.array(employmentTypeSchema).max(4),
  // 공고 요구 경력 상한(년). null이면 제한 없음. 이전 저장분 호환을 위해 기본값 null.
  careerMax: z.number().int().min(0).max(30).nullable().default(null),
  skills: z.array(z.string().trim().min(1).max(60)).max(60),
  summary: z.string().trim().max(2000),
  // 선호(P1-19 ④, 2026-11-27). 이전 저장분 호환을 위해 모두 기본값이 있다.
  // 희망 연봉 하한(만원): 공고가 밝힌 연봉 상한이 이보다 낮으면 제외. 미기재 공고는 통과.
  salaryMin: z.number().int().min(0).max(100000).nullable().default(null),
  // 제외 회사: 이름이 들어간 공고는 판정·목록에서 뺀다. 관심 회사: 목록에서 위로, 표시.
  excludeCompanies: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  favoriteCompanies: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  // 쓰고 싶은 기술은 위로, 피하고 싶은 기술이 필수인 공고는 아래로(빼지는 않음).
  preferredSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  avoidSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  // 선호 회사 유형(공고가 밝힌 경우만 비교, 위로 올리기만 한다).
  companyTypes: z.array(companyTypeSchema).max(4).default([]),
}).strict();
export type Profile = z.infer<typeof profileSchema>;

// 작업: 화면 요청과 분리해 처리하고 상태를 조회한다.
export const jobStatusSchema = z.enum(['대기', '실행중', '성공', '일부 실패', '실패']);
export const jobSchema = z.object({
  id: z.string(),
  kind: z.enum(['refresh', 'link', 'mail', 'suggest']),
  status: jobStatusSchema,
  errorCode: z.string().nullable(),
  result: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
/** 프로필 초안 작업(결과 result.profile). 저장했거나 버렸으면 null. */
export const profileDraftSchema = z.object({ job: jobSchema.nullable() });
/** 프로필 입력칸 제안: 이미 읽어 둔 서류로 만든 직무 경력·기술. 읽은 결과가 없으면 null. */
export const profileHintsSchema = z.object({ profile: profileSchema.nullable() });
export type Job = z.infer<typeof jobSchema>;
export const linkRequestSchema = z.object({ url: z.url({ protocol: /^https$/ }).max(2000) }).strict();

// 추천: 공고 사실과 판정 근거. 기업 유형·규모는 출처 명시값만, 없으면 null(미확인).
export const recommendationClassSchema = z.enum(['기본', '도전', '미확인', '제외']);
// 별로 이유(P1-19 정확도 측정): 판정이 어디서 틀렸는지 모은다.
export const feedbackReasonSchema = z.enum(['직무가 달라요', '경력이 안 맞아요', '기술이 안 맞아요', '지역·근무 형태', '회사(규모·분야)', '기타']);
export const recommendationSchema = z.object({
  postingId: z.string(),
  source: sourceIdSchema,
  linkOnly: z.boolean(),
  url: z.string(),
  externalApplyUrl: z.string().nullable(),
  title: z.string(),
  company: z.string(),
  deadline: z.string().nullable(),
  alwaysHire: z.boolean(),
  postingStatus: postingStatusSchema,
  // 사용자가 원문에서 마감을 확인해 표시한 시각(출처가 아직 모집중으로 보여도 마감으로 다룬다).
  closedAt: z.string().nullable().default(null),
  companyType: z.string().nullable(),
  employeeCount: z.number().nullable(),
  // 본문에서 읽은 채용 절차 단계(예: 서류 → 1차 면접 → 최종합격). 못 읽으면 null.
  process: z.array(z.string()).nullable().default(null),
  checkedAt: z.string(),
  classification: recommendationClassSchema,
  met: z.array(z.string()),
  unmet: z.array(z.string()),
  unknown: z.array(z.string()),
  reason: z.string(),
  hidden: z.boolean(),
  // 사용자 피드백(좋아요는 위로, 별로는 숨김)과 제외 복구. 그 사용자 목록에만 쓰고 회사·직무 전체 차단으로 해석하지 않는다.
  feedback: z.enum(['up', 'down']).nullable().default(null),
  feedbackReason: feedbackReasonSchema.nullable().default(null),
  // 선호로 정한 순서 보정값과 그 근거 표시(관심 회사·선호 기술·피하는 기술·선호 유형). 클수록 위.
  boost: z.number().default(0),
  signals: z.array(z.string()).default([]),
  // 이 사용자 자료로 처음 들어온 시각(새 공고 표시).
  firstSeenAt: z.string().nullable().default(null),
  restored: z.boolean().default(false),
  // 미확인 공고를 사용자가 원문에서 확인함: 판정이 미확인인 동안 기본으로 본다.
  confirmed: z.boolean().default(false),
  // 목록 보기용: 공고 요구 경력 하한(신입·무관 0, 미기재 null)과 공고 직무(추출 결과, 기타 제외).
  // 회사 이름이 같은 내 지원 건의 가장 최근 상태와 그 시각(없으면 null).
  applied: z.object({ status: applicationStatusSchema, updatedAt: z.string() }).nullable().default(null),
  requiredYears: z.number().nullable().default(null),
  jobFamilies: z.array(z.string()).default([]),
  evaluatedAt: z.string(),
});
export type FeedbackReason = z.infer<typeof feedbackReasonSchema>;
export const recommendationFeedbackSchema = z.object({ feedback: z.enum(['up', 'down']).nullable().optional(), reason: feedbackReasonSchema.nullable().optional(), restored: z.boolean().optional(), confirmed: z.boolean().optional() }).strict().refine(v => Object.keys(v).length > 0);
export type Recommendation = z.infer<typeof recommendationSchema>;
export const recommendationListSchema = z.object({ items: z.array(recommendationSchema), lastJob: jobSchema.nullable() });
// 데스크톱 상주 앱 알림용: 마지막 공고 갱신 작업과 그 작업이 판정한 기본·도전 건수(끝나기 전에는 null).
export const latestRefreshSchema = z.object({ job: jobSchema.nullable(), counts: z.object({ basic: z.number().int(), challenge: z.number().int() }).nullable(),
  // 상단 막대: 마지막 갱신으로 새로 들어온 공고 수와 지금 보이는 기본 추천 수(마감·숨김 제외).
  overview: z.object({ newPostings: z.number().int(), basicNow: z.number().int() }).nullable().default(null) });

// 네이버 메일 연결: 애플리케이션 비밀번호는 서버에서 암호화 저장하고 다시 내보내지 않는다.
export const mailConnectRequestSchema = z.object({
  account: z.email().max(254),
  appPassword: z.string().min(1).max(100),
  // 조회 범위는 가입 시점부터다(가입 전 메일은 '과거 범위 넓히기'로 직접 가져온다, 기획서 4절 2026-11-22).
  consent: z.literal(true),
}).strict();
// 과거 범위 넓히기: 지금 조회한 범위보다 오래된 메일을 별도 작업으로 가져온다. 현재 조회 위치는 바꾸지 않는다.
export const mailBackfillRequestSchema = z.object({ days: z.union([z.literal(90), z.literal(180), z.literal(365), z.literal(730)]) }).strict();
export const mailConnectionSchema = z.object({
  provider: z.literal('naver'),
  account: z.string(),
  status: z.enum(['정상', '인증 실패']),
  consentAt: z.string(),
  lastSuccessAt: z.string().nullable(),
  lastError: z.string().nullable(),
  rangeIncomplete: z.boolean(),
  // 조회한 범위의 시작 시각과, 넓히는 중이면 목표 시작 시각.
  coveredSince: z.string().nullable(),
  backfillSince: z.string().nullable(),
  lastJob: jobSchema.nullable(),
});

// 확인 목록: 연결 불명·모호·최종 결과 충돌. 처리는 연결·새 지원 건 확정·무시만 제공한다.
export const mailStatusSchema = z.enum(['지원 완료', '전형 진행중', '합격', '불합격', '열람', '모호']);
export const reviewSchema = z.object({
  id: z.string(),
  reason: z.enum(['연결 불명', '모호', '최종 결과 충돌']),
  createdAt: z.string(),
  subject: z.string(),
  receivedAt: z.string().nullable(),
  platform: z.string().nullable(),
  classification: mailStatusSchema,
  evidence: z.string().nullable(),
  // 보류한 항목은 목록 아래에 따로 두고 언제든 다시 처리한다.
  held: z.boolean().default(false),
  // AI가 메일에서 읽은 회사·직무(없을 수 있음)와, 같은 회사 지원 건이 하나뿐일 때의 연결 제안. 확정은 사용자가 한다.
  company: z.string().nullable().default(null),
  roleTitle: z.string().nullable().default(null),
  suggestedApplicationId: z.string().nullable().default(null),
});
export type Review = z.infer<typeof reviewSchema>;
// 메일 전체 보기 응답. 서버는 저장하지 않고 열 때마다 메일함에서 읽는다.
export const reviewBodySchema = z.object({ text: z.string(), fromAddress: z.string() });
const reviewStatus = mailStatusSchema.exclude(['모호']).optional();
export const reviewActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('link'), applicationId: z.string().min(1), status: reviewStatus }).strict(),
  z.object({ action: z.literal('create'), company: z.string().trim().min(1).max(200), roleTitle: z.string().trim().min(1).max(200), status: reviewStatus }).strict(),
  z.object({ action: z.literal('ignore') }).strict(),
  z.object({ action: z.literal('hold'), held: z.boolean() }).strict(),
]);

// 자동 갱신 상태: 최근 예약 실행 결과(앱이 꺼져 있던 동안 처리된 것 포함)를 다음 실행에서 보여 준다.
export const automationStatusSchema = z.object({
  enabled: z.boolean(),
  lastScheduled: z.array(z.object({ kind: z.string(), status: jobStatusSchema.nullable(), finishedAt: z.string().nullable(), runDate: z.string() })),
});

// 설정 '연결 상태': 로컬 AI는 확인할 때마다 실제로 묻고, 메일·공고 출처는 마지막 실행 결과를 보여 준다.
export const connectionStatusSchema = z.object({
  checkedAt: z.string(),
  ai: z.object({ model: z.string(), status: z.enum(['정상', '모델 없음', '연결 실패']) }),
  mail: z.object({ status: z.enum(['정상', '인증 실패']), lastSuccessAt: z.string().nullable(), lastError: z.string().nullable() }).nullable(),
  // 일부 실패: 공고는 받았지만 일부 상세를 읽지 못함. 실패: 받은 공고 없이 실패. collected는 기록이 없던 예전 작업이면 null.
  sources: z.array(z.object({ source: sourceIdSchema, status: z.enum(['정상', '일부 실패', '실패', '확인 전']), failures: z.record(z.string(), z.number().int()), collected: z.number().int().nullable(), finishedAt: z.string().nullable() })),
});

// 내 AI 연결(사용자 결정 2026-11-26, Claude 추가 2026-11-28): 각 사용자가 자기 기기 실행기(데스크톱 앱)에서 자기 Codex·Claude 계정으로
// 공고·서류를 분석한다. 서버는 AI 로그인 정보를 보관하지 않는다. 기본값: Codex·Claude 모두 씀, 공고·서류 보냄, 메일 안 보냄, 경로마다 하루 30번.
export const aiProviderSchema = z.enum(['codex', 'claude']);
export type AiProvider = z.infer<typeof aiProviderSchema>;
export const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  codex: z.boolean(),
  claude: z.boolean(),
  sendPostings: z.boolean(),
  sendDocuments: z.boolean(),
  sendMail: z.boolean(),
  dailyLimit: z.number().int().min(1).max(200),
}).strict();
export type AiSettings = z.infer<typeof aiSettingsSchema>;
export const AI_SETTINGS_DEFAULT: AiSettings = { enabled: true, codex: true, claude: true, sendPostings: true, sendDocuments: true, sendMail: false, dailyLimit: 30 };
/** 실행기가 1분마다 알리는 그 기기의 상태(설치·로그인 여부만, 로그인 정보는 보내지 않음). */
const runnerToolSchema = z.object({ installed: z.boolean(), loggedIn: z.boolean(), version: z.string().max(80).nullable() }).strict();
export const aiRunnerReportSchema = z.object({
  device: z.string().max(100),
  codex: runnerToolSchema,
  // Claude를 알리지 않는 이전 앱도 받는다.
  claude: runnerToolSchema.optional(),
}).strict();
export const aiStatusSchema = z.object({
  settings: aiSettingsSchema,
  runner: aiRunnerReportSchema.nullable(),
  seenAt: z.string().nullable(),
  // 지금 내 AI로 분석할 수 있음(실행기가 3분 안에 알렸고 켠 경로 중 하나라도 로그인됨, 켜짐). providers: 지금 쓸 수 있는 경로.
  active: z.boolean(),
  providers: z.array(aiProviderSchema),
  // 오늘 경로별 분석 횟수(하루 상한은 경로마다 따로).
  usage: z.object({ date: z.string(), codex: z.number().int(), claude: z.number().int() }),
  pending: z.number().int(),
  remotePostings: z.number().int(),
  remoteDocuments: z.boolean(),
});
/** 실행기가 받아 가는 분석 한 번(모델 호출 한 번). prompt·schema는 서버가 만든다. 일이 없으면 kind null. */
export const aiClaimSchema = z.object({
  kind: z.enum(['posting', 'candidate']).nullable(),
  taskIds: z.array(z.string()),
  prompt: z.string(),
  schema: z.record(z.string(), z.unknown()),
});
/** 실행기가 어느 경로로 받을지 알린다(이전 앱은 본문 없이 Codex). */
export const aiClaimRequestSchema = z.object({ provider: aiProviderSchema }).strict();
export const aiSubmitSchema = z.object({
  provider: aiProviderSchema,
  taskIds: z.array(z.string()).min(1).max(10),
  // 성공이면 모델 결과(JSON) 그대로. 서버가 일 종류 스키마로 다시 검증한다. 실패면 error 코드만.
  output: z.unknown().optional(),
  error: z.enum(['not_logged_in', 'usage_limit', 'timeout', 'invalid_output', 'failed']).optional(),
}).strict();
