// 판정(기본·도전·미확인·제외) 일치율(P1-19): 같은 공고를 Codex·Claude·로컬 조건으로 각각 판정해 비교한다.
// 정답은 Codex·Claude 판정이 같은 공고의 그 판정이다(사람 검토 없음, 사용자 결정 2026-11-28). DB는 읽기 전용으로 열고 아무것도 저장하지 않는다.
// 운영 자료는 홈서버에서 실행한다(개인 자료를 옮기지 않음): node dist/verify/judge-agreement.js <DB 경로> <이메일>
import { DatabaseSync } from 'node:sqlite';
import { judgeSamples } from '../recommend/pipeline.js';

const [path, email] = process.argv.slice(2);
if (!path || !email) throw new Error('사용법: judge-agreement <DB 경로> <이메일>');
const db = new DatabaseSync(path, { readOnly: true });
const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
if (!user) throw new Error('사용자 없음');
const rows = await judgeSamples(db, user.id);
const both = rows.filter(r => r.codex && r.claude);
const gold = both.filter(r => r.codex === r.claude);
const withLocal = gold.filter(r => r.local);
const pct = (n: number, d: number) => `${n}/${d}${d ? ` (${Math.round(n / d * 100)}%)` : ''}`;
console.log(`필터 통과 표본 ${rows.length}, Codex·Claude 둘 다 ${both.length}`);
console.log(`Codex·Claude 판정 일치(정답) ${pct(gold.length, both.length)}`);
console.log(`로컬 판정이 정답과 같음 ${pct(withLocal.filter(r => r.local === r.codex).length, withLocal.length)}`);
const tally = (pick: (r: typeof rows[number]) => string | null, list: typeof rows) => Object.entries(list.reduce<Record<string, number>>((a, r) => { const k = pick(r) ?? '-'; a[k] = (a[k] ?? 0) + 1; return a; }, {})).map(([k, n]) => `${k} ${n}`).join(' · ');
console.log(`정답 분포: ${tally(r => r.codex, gold)}`);
console.log(`로컬 분포(정답 공고): ${tally(r => r.local, withLocal)}`);
const pairs = (a: 'codex' | 'local', list: typeof rows, ref: 'claude' | 'codex') => tally(r => `${r[ref]}→${r[a]}`, list.filter(r => r[a] && r[a] !== r[ref]));
console.log(`Codex·Claude가 다른 공고(Claude→Codex): ${pairs('codex', both, 'claude') || '없음'}`);
console.log(`로컬 오판(정답→로컬): ${pairs('local', withLocal, 'codex') || '없음'}`);
