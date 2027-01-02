// 메일 해석 지시문을 로컬 AI로 정답 사례에 돌려 회사·공고 제목 일치 수를 출력한다.
// 실행: pnpm --filter @nextstep/server build && node --env-file-if-exists=apps/server/.env.local apps/server/tests/prompts/mail-eval.mjs
import { readFileSync } from 'node:fs';
import { interpretMail } from '../../dist/prompts/mail.js';
import { normalizeName, titleMatches } from '../../dist/mail/apply.js';

const { cases } = JSON.parse(readFileSync(new URL('./mail-cases.json', import.meta.url), 'utf8'));
const same = (a, b) => (a === null || b === null ? a === b : normalizeName(a) === normalizeName(b));
// 엄격 건수가 지시문 품질, 서버 공고 대조(titleMatches) 건수가 실제 연결 영향이다.
const serverSame = (out, exp) => (out === null || exp === null ? out === exp : titleMatches(out, exp));
let titles = 0, serverTitles = 0, companies = 0;
for (const c of cases) {
  try {
    const out = await interpretMail(c.mail);
    const title = same(out.roleTitle, c.expected.roleTitle), company = same(out.company, c.expected.company);
    titles += title; serverTitles += serverSame(out.roleTitle, c.expected.roleTitle); companies += company;
    console.log(`${title && company ? '통과' : '실패'} ${c.id}: ${JSON.stringify({ company: out.company, roleTitle: out.roleTitle, confidence: out.confidence })}`);
  } catch (error) {
    console.log(`오류 ${c.id}: ${error.code ?? error.message}`);
  }
}
console.log(`공고 제목 ${titles}/${cases.length}(서버 대조 기준 ${serverTitles}/${cases.length}), 회사 ${companies}/${cases.length}`);
