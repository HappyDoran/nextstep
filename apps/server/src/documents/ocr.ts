import { execFile } from 'node:child_process';
import { mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
// 스캔 쪽을 이미지로 바꿔(pdftoppm) 글자를 읽는다(tesseract, 한국어+영어). 시스템 도구가 없으면 null을 돌려 기존처럼 경고만 한다.
// 홈서버: apt install poppler-utils tesseract-ocr tesseract-ocr-kor / macOS: brew install poppler tesseract tesseract-lang
// 공고 본문 이미지(2027-01-02): 한 덩어리 글 모드(--psm 6)로 읽으면 장식 그림에서 나오는 잡음이 줄어든다(사람인 실제 공고 1건 비교, psm 4·11보다 나음).
// 도구가 없거나 시간이 지나면 null.
export async function ocrImage(image: Uint8Array, timeoutMs: number): Promise<string | null> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'nextstep-ocr-')));
  try {
    writeFileSync(join(dir, 'in.img'), image, { mode: 0o600 });
    const { stdout } = await run('tesseract', [join(dir, 'in.img'), '-', '-l', 'kor+eng', '--psm', '6'], { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 });
    return stdout;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 그림·장식에서 나온 잡음 줄을 뺀다: 한글·영문·숫자가 6자 미만인 줄은 버린다.
// ponytail: 글자 수 기준 하나뿐이다. 짧은 조건 줄('경력 3년')도 빠질 수 있어, 실제로 빠지는 조건이 보이면 기준을 낮추거나 사전 단어로 바꾼다.
export const cleanOcrText = (text: string) => text.split('\n').map(l => l.trim()).filter(l => l.replace(/[^가-힣A-Za-z0-9]/g, '').length >= 6).join('\n');

export async function ocrPdfPages(pdf: Uint8Array, pages: number[], timeoutMs: number): Promise<Map<number, string> | null> {
  if (!pages.length) return new Map();
  // leptonica(tesseract)는 '/tmp'로 시작하는 경로를 자체 임시 폴더로 바꿔 읽으므로 실제 경로를 넘긴다(macOS /tmp → /private/tmp).
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'nextstep-ocr-')));
  const deadline = Date.now() + timeoutMs;
  const left = () => Math.max(1000, deadline - Date.now());
  try {
    writeFileSync(join(dir, 'in.pdf'), pdf, { mode: 0o600 });
    const out = new Map<number, string>();
    for (const page of pages) {
      await run('pdftoppm', ['-r', '200', '-gray', '-png', '-f', String(page), '-l', String(page), join(dir, 'in.pdf'), join(dir, `p${page}`)], { timeout: left() });
      const image = readdirSync(dir).find(f => f.startsWith(`p${page}-`) || f === `p${page}.png`);
      if (!image) continue;
      const { stdout } = await run('tesseract', [join(dir, image), '-', '-l', 'kor+eng'], { timeout: left(), maxBuffer: 10 * 1024 * 1024 });
      out.set(page, stdout.trim());
    }
    return out;
  } catch {
    // 도구가 없거나(ENOENT) 시간이 초과되면 OCR 없이 진행한다.
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
