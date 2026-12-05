import type { DatabaseSync } from 'node:sqlite';
import { jobFamilySchema, profileSchema, type JobFamily } from '@nextstep/contracts';
import { aiState, postingTaskInput, queuePosting } from '../ai/remote.js';
import { seoulParts } from '../schedule.js';
import { DEV_FAMILIES } from '../sources/types.js';
import type { PipelineDeps } from './pipeline.js';

// 학습용 공고(사용자 결정 2026-12-02, Mac 책임 줄이기): 운영자 계정(NEXTSTEP_TRAINING_EMAIL)의 그날 첫 갱신 뒤
// 여섯 직무 전부에서 공개 공고를 따로 모아, 운영자 실행기(Codex·Claude)가 21시 갱신 일을 끝낸 뒤 분석하게 일로 올린다.
// 결과는 submit이 ai_samples(posting_id = 'train:출처:번호')에 남기고 로컬 모델 학습(distill)이 홈서버 표본으로 읽는다.
// 추천 목록·판정에는 쓰지 않는다(postings에 저장하지 않음). 개인 프로필은 쓰지 않는다.
// 하루 몫은 경로마다 140건(10건 묶음 14번, 주간 사용량 약 20%, 사용자 결정 2026-12-01). 아직 분석하지 않은 일이 그만큼 밀려 있으면 모으지 않는다.
export const TRAINING_DAILY = 140;
const PER_CELL = 7; // 직무·출처 22칸 × 7 ≈ 150건
export const trainingRef = (source: string, id: string) => `train:${source}:${id}`;
// 오늘 올렸는지는 첫 일을 올릴 때에야 보이므로, 모으는 중인 사용자를 막아 두 갱신이 겹쳐도 하루 몫을 두 번 모으지 않는다.
// ponytail: 프로세스 안 잠금, 서버를 여러 프로세스로 띄우면 DB 표시로 바꾼다.
const running = new Set<string>();

export async function collectTraining(db: DatabaseSync, collect: PipelineDeps['collect'], userId: string, now = Date.now()) {
  if (running.has(userId)) return 0;
  running.add(userId);
  try { return await collectOnce(db, collect, userId, now); } finally { running.delete(userId); }
}

async function collectOnce(db: DatabaseSync, collect: PipelineDeps['collect'], userId: string, now: number) {
  const email = process.env.NEXTSTEP_TRAINING_EMAIL?.trim().toLowerCase();
  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email: string } | undefined;
  if (!email || user?.email.toLowerCase() !== email) return 0;
  const ai = aiState(db, userId, now);
  if (!ai.registered || !ai.settings.sendPostings) return 0;
  // 하루(한국 시각) 한 번: 오늘 이미 올렸거나, 아직 분석하지 않은 학습 일이 하루 몫만큼 밀려 있으면 건너뛴다.
  const dayStart = new Date(`${seoulParts(new Date(now)).date}T00:00:00+09:00`).toISOString();
  if (db.prepare("SELECT 1 FROM ai_tasks WHERE user_id = ? AND ref LIKE 'train:%' AND created_at >= ?").get(userId, dayStart)) return 0;
  const backlog = (db.prepare("SELECT count(DISTINCT ref) n FROM ai_tasks WHERE user_id = ? AND ref LIKE 'train:%' AND status = '대기'").get(userId) as { n: number }).n;
  if (backlog >= TRAINING_DAILY) return 0;
  // 이미 표본·일이 있거나 운영자 추천 공고로 받은 공고(같은 번호)는 다시 모으지 않는다.
  const known = (source: string) => (id: string) => Boolean(
    db.prepare('SELECT 1 FROM ai_samples WHERE user_id = ? AND posting_id = ?').get(userId, trainingRef(source, id))
    || db.prepare('SELECT 1 FROM ai_tasks WHERE user_id = ? AND ref = ?').get(userId, trainingRef(source, id))
    || db.prepare('SELECT 1 FROM postings WHERE owner_user_id = ? AND source = ? AND source_id = ?').get(userId, source, id));
  const families = jobFamilySchema.options as readonly JobFamily[];
  const profile = profileSchema.parse({ jobFamilies: families, experiences: [], regions: [], remoteOk: true, employmentTypes: [], skills: [], summary: '' });
  let queued = 0;
  for (const family of families) {
    for (const source of ['saramin', 'jobkorea', 'wanted', 'jumpit'] as const) {
      if (source === 'jumpit' && !DEV_FAMILIES.includes(family)) continue;
      const left = TRAINING_DAILY - backlog - queued;
      if (left <= 0) return queued;
      let postings;
      try { ({ postings } = await collect[source](family, Math.min(PER_CELL, left), profile, known(source))); } catch { continue; }
      for (const p of postings) {
        if (!p.body || known(source)(p.sourceId)) continue;
        const ref = trainingRef(source, p.sourceId);
        queuePosting(db, userId, ref, postingTaskInput({ id: ref, title: p.title, company: p.company, body: p.body }), ai.registeredProviders);
        if (++queued >= TRAINING_DAILY - backlog) return queued;
      }
    }
  }
  return queued;
}
