// 이미지 본문 조건 추출을 로컬 AI로 정답 사례에 돌려 원문·글자 인식 글(잡음 줄 빼기 전후)을 비교한다.
// 실행: pnpm --filter @nextstep/server build && node --env-file-if-exists=apps/server/.env.local apps/server/tests/prompts/ocr-eval.mjs [모델]
// 모델을 주지 않으면 서버 기본 모델(NEXTSTEP_OLLAMA_MODEL 또는 qwen3:1.7b). 운영 공고 모델은 nextstep-posting. 재시도까지 서버와 같은 extractRequirements를 쓴다.
// 2027-01-02 지시문에 '글자 인식 글' 안내를 붙인 변형도 재 봤으나 두 모델 모두 나아지지 않아 넣지 않았다(검증 기록).
import { readFileSync } from 'node:fs';
import { cleanOcrText } from '../../dist/documents/ocr.js';
import { extractRequirements } from '../../dist/prompts/requirements.js';

const { cases } = JSON.parse(readFileSync(new URL('./ocr-cases.json', import.meta.url), 'utf8'));
const model = process.argv[2] ?? process.env.NEXTSTEP_OLLAMA_MODEL ?? 'qwen3:1.7b';
const norm = s => s.toLowerCase().replace(/[\s.\-_/]/g, '');
// 키 일치: 같거나, 3자 이상 정답이 키 안에 있음('Spring' ⊂ 'Spring Boot'). 'AI'·'Go'처럼 짧은 정답은 같아야 한다.
const hit = (keys, want) => keys.some(k => norm(k) === norm(want) || (norm(want).length >= 3 && norm(k).includes(norm(want))));
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));

const variants = {
  '원문': c => c.clean,
  '인식(현행)': c => cleanOcrText(c.ocr),
  '인식(잡음 줄 안 뺌)': c => c.ocr,
};

function score(c, r) {
  const e = c.expected, fails = [];
  const reqKeys = r.required.flatMap(x => x.keys), prefKeys = r.preferred.flatMap(x => x.keys), all = [...reqKeys, ...prefKeys];
  let req = 0, pref = 0;
  for (const w of e.required) {
    const item = r.required.find(x => hit(x.keys, w.key));
    if (item && (w.years === undefined || item.years === w.years)) req++;
    else fails.push(`필수 ${w.key}${w.years ? ` ${w.years}년` : ''} ${item ? `연차 ${item.years}` : '없음'}`);
  }
  for (const k of e.preferred) {
    if (hit(prefKeys, k)) pref++;
    else fails.push(`우대 ${k} ${hit(reqKeys, k) ? '필수로 감' : '없음'}`);
  }
  if (!e.required.length && r.required.length) fails.push(`없는 필수 ${r.required.map(x => x.text).join('·')}`);
  const noise = e.forbidden.filter(f => all.some(k => k === f || (f.length >= 3 && k.includes(f))));
  if (noise.length) fails.push(`오인식 그대로 ${noise.join('·')}`);
  if (r.remote !== e.remote) fails.push(`원격 ${r.remote}`);
  if (!sameSet(r.employmentTypes, e.employmentTypes)) fails.push(`고용 ${r.employmentTypes.join('·')}`);
  if (JSON.stringify(r.salary ?? null) !== JSON.stringify(e.salary)) fails.push(`연봉 ${JSON.stringify(r.salary ?? null)}`);
  if (e.portfolioRequired !== undefined && r.portfolioRequired !== e.portfolioRequired) fails.push('포트폴리오');
  const coreOk = req === e.required.length && !noise.length && !(!e.required.length && r.required.length);
  return { req, pref, coreOk, pass: !fails.length, fails };
}

const totalReq = cases.reduce((a, c) => a + c.expected.required.length, 0), totalPref = cases.reduce((a, c) => a + c.expected.preferred.length, 0);
console.log(`모델 ${model} · 사례 ${cases.length}건 · 필수 ${totalReq}개 · 우대 ${totalPref}개`);
for (const [name, make] of Object.entries(variants)) {
  let req = 0, pref = 0, core = 0, pass = 0, errors = 0;
  const lines = [];
  for (const c of cases) {
    try {
      const r = await extractRequirements({ ...c.posting, body: make(c) }, '', model);
      const s = score(c, r);
      req += s.req; pref += s.pref; core += s.coreOk; pass += s.pass;
      if (s.fails.length) lines.push(`  - ${c.id}: ${s.fails.join(', ')}`);
    } catch (error) { errors++; lines.push(`  - ${c.id}: 오류 ${error.code ?? error.message}`); }
  }
  console.log(`[${name}] 전부 맞음 ${pass}/${cases.length} · 필수·오인식 맞음 ${core}/${cases.length} · 필수 ${req}/${totalReq} · 우대 ${pref}/${totalPref} · 오류 ${errors}`);
  for (const l of lines) console.log(l);
}
