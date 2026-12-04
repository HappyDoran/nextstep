// 학습 표본(2026-12-01~03): 운영자 Mac이 공개 채용공고를 6개 직무 모두에서 모으고 운영자 본인 Codex·Claude 계정으로
// 실행기와 같은 지시문·스키마·10건 묶음으로 분석해 둔 자료(.data/distill/corpus/, 커밋 안 함, 권한 600).
// 2026-12-04부터 학습용 공고 수집·분석은 홈서버 21시 갱신 + 데스크톱 실행기가 한다(사용자 결정 2026-12-02, 5130f5a).
// 남은 자료는 distill.ts가 모은 날부터 90일(홈서버 표본 보관 기간과 같게, 약 2027-03-03)까지만 합쳐 쓴다.
// ponytail: 만료 뒤 이 파일·distill.ts corpusSamples·.data/distill/corpus/를 지운다.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Requirements } from '../prompts/requirements.js';

export type CorpusPosting = { source: string; sourceId: string; title: string; company: string; body: string; at: string };
const CORPUS_DIR = fileURLToPath(new URL('../../.data/distill/corpus/', import.meta.url));
const KEEP_MS = 90 * 86_400_000;
const read = <T>(name: string): Record<string, T> => existsSync(`${CORPUS_DIR}${name}`) ? JSON.parse(readFileSync(`${CORPUS_DIR}${name}`, 'utf8')) as Record<string, T> : {};

export function readCorpus() {
  const postings = Object.fromEntries(Object.entries(read<CorpusPosting>('postings.json')).filter(([, p]) => Date.now() - Date.parse(p.at) <= KEEP_MS));
  return { postings, codex: read<Requirements | null>('codex.json'), claude: read<Requirements | null>('claude.json') };
}
