// 채용 절차: 본문의 '전형절차·채용 프로세스' 같은 제목 뒤 'A → B → C' 줄을 단계 목록으로 읽는다(AI 없이 규칙).
// 실제 예(2027-01-02): 점핏 '전형절차 : 서류전형 → 1차면접 → 인적성검사 → 2차면접 → 최종합격', 사람인 '채용절차 ・지원서 제출 → 인터뷰 전형 → 처우 협의 → 최종합격'.
const HEAD = /(?:전형|채용|선발)\s*(?:절차|프로세스|과정|단계|방법)|hiring\s*process|recruit(?:ment|ing)?\s*process/i;
const ARROW = /\s*(?:→|->|➝|➔|➜|⇒|▶|►|〉|>|＞)\s*/;
// 절차 전용 칸(점핏 recruitProcess, 원티드 hire_rounds '• 지원서 제출 ＞ 인터뷰 전형')은 제목 없이 '서류전형 - 실무면접 - 최종합격'처럼도 쓴다(2027-01-02 실제).
const DASH = /\s*(?:→|->|➝|➔|➜|⇒|▶|►|〉|>|＞)\s*|\s+-\s*/;
// ponytail: 한 단계 30자·단계 10개 상한. 화살표 없이 번호 목록으로만 쓴 절차는 읽지 않는다.
export function parseProcess(text: string | null | undefined, dedicated = false): string[] | null {
  if (!text) return null;
  const at = dedicated ? 0 : text.search(HEAD);
  if (at < 0) return null;
  const parts = text.slice(at, at + 500).split(dedicated ? DASH : ARROW);
  if (parts.length < 3) return null;
  // 첫 단계는 제목·구분 기호 뒤, 마지막 단계는 다음 문장·기호 앞에서 자른다.
  // 제목이 여러 번 나오면('전형방법 및 제출서류 전형절차 서류전형') 마지막 제목 뒤부터다.
  const first = parts[0]!.split(new RegExp(HEAD.source, 'gi')).pop()!.split(/[:：\]\n]|[・•·\-*※]\s|\s[・•·]/).pop()!;
  const steps = [first, ...parts.slice(1, -1)];
  // 마지막 단계는 글자·숫자·공백·괄호만 이어진 앞부분이다('최종합격 🛎️ 유의사항' → '최종합격').
  const last = parts.at(-1)!.match(/^[\p{L}\p{N} ()·/&+]*/u)![0].replace(/\s+[・•※].*$/, '');
  steps.push(last.length > 15 ? last.split(/\s/)[0]! : last);
  const clean = steps.map(s => s.replace(/^\s*(?:\d+[.)]|[(]\d+[)]|[:：・•·\-*■□◆◇▪●○])\s*/, '').trim());
  // 가운데 단계가 길면 화살표가 절차가 아닌 다른 문장에 쓰인 것이다.
  const end = clean.findIndex((s, i) => !s || s.length > 30 || i >= 10);
  const result = end < 0 ? clean : clean.slice(0, end);
  return result.length >= 3 ? result : null;
}
