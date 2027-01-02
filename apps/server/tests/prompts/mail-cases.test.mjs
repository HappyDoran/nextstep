import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 메일 해석 정답 사례의 구조만 검사한다. 실제 모델 비교는 mail-eval.mjs가 한다.
const { cases } = JSON.parse(readFileSync(new URL('./mail-cases.json', import.meta.url), 'utf8'));

test('메일 해석 사례가 유효하고 제목이 본문에 그대로 있다', () => {
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length, '사례 ID 중복');
  assert.ok(cases.some(c => c.tags.includes('지시 주입')), '주입 사례 필요');
  for (const c of cases) {
    const { subject, senderDomain, ruleStatus, body } = c.mail;
    assert.ok(subject && senderDomain && ruleStatus && body, c.id);
    assert.ok(typeof c.expected.company === 'string', c.id);
    if (c.expected.roleTitle !== null) assert.ok(!c.expected.roleTitle.includes(c.expected.company), `${c.id} 제목에 회사 이름이 들어감`);
    if (c.expected.roleTitle !== null) assert.ok(`${subject}\n${body}`.includes(c.expected.roleTitle), `${c.id} 제목이 메일에 적힌 그대로가 아님`);
  }
});
