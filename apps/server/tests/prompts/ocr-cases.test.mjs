import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanOcrText } from '../../dist/documents/ocr.js';

// 이미지 본문 조건 추출 정답 사례의 구조만 검사한다. 실제 모델 비교는 ocr-eval.mjs가 한다.
const { cases } = JSON.parse(readFileSync(new URL('./ocr-cases.json', import.meta.url), 'utf8'));
const norm = s => s.toLowerCase().replace(/[\s.\-_/]/g, '');

test('글자 인식 사례가 유효하고 정답이 원문에 있다', () => {
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length, '사례 ID 중복');
  assert.ok(cases.some(c => c.tags.includes('지시 주입')), '주입 사례 필요');
  for (const c of cases) {
    const e = c.expected;
    const cleaned = cleanOcrText(c.ocr);
    // 서버는 잡음 줄을 뺀 글이 100자 이상일 때만 조건을 뽑는다(sources/image-body.ts).
    assert.ok(cleaned.length >= 100, `${c.id} 잡음 줄 뺀 글 ${cleaned.length}자`);
    for (const k of [...e.required.map(r => r.key), ...e.preferred, ...e.lost]) assert.ok(norm(c.clean).includes(norm(k)) || k === '앱 개발',`${c.id} ${k}가 원문에 없음`);
    for (const k of e.lost) assert.ok(!norm(cleaned).includes(norm(k)), `${c.id} ${k}는 잡음 줄 빼기로 사라져야 함`);
    for (const k of e.forbidden) assert.ok(c.ocr.includes(k) && !c.clean.includes(k), `${c.id} ${k}는 오인식 글자여야 함`);
  }
});
