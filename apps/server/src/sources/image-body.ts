import { cleanOcrText, ocrImage } from '../documents/ocr.js';
import { politeGetImage } from './http.js';

// 본문이 이미지뿐인 공고의 글자를 읽는다(2027-01-02 사용자 요청). 이미지를 한 장씩 받아 글자 인식 후 잡음 줄을 뺀다.
// 읽은 글은 조건 추출에만 쓰고 저장하지 않는다. 공고 하나에 최대 2분, 읽은 글이 100자 미만이면 null(본문이 이미지로 남음).
const POSTING_OCR_MS = 120_000;

// 일시 실패(받기 실패·차단·tesseract 오류)한 이미지는 건너뛰고 나머지를 읽는다. 공고당 2분이 지나면 남은 이미지는 일시 실패로 본다.
// 읽은 글이 100자 이상이면 그 글을 쓰고, 아니면 일시 실패가 있었을 때 던져 못 읽음(null)과 나눈다.
// 못 읽음은 모든 이미지를 글자 인식까지 끝냈거나 영구 실패('gone')로 건너뛰었는데 100자 미만일 때만이다(호출자가 같은 이미지를 다시 읽지 않게 표시함).
// ponytail: 늘 2분을 넘기거나 늘 차단되는 공고는 일시 실패가 이어져 갱신 두 번에 한 번 자리 하나를 쓴다. 낭비가 보이면 연속 일시 실패 횟수를 세어 몇 번 넘으면 못 읽음으로 바꾼다.
export async function imageBodyText(urls: string[], referer: string, ocr = ocrImage): Promise<string | null> {
  const deadline = Date.now() + POSTING_OCR_MS;
  const parts: string[] = [];
  let failed = false;
  for (const url of urls) {
    if (Date.now() >= deadline) { failed = true; break; }
    const image = await politeGetImage(url, referer);
    if (image === 'gone') continue;
    const text = image && await ocr(image, Math.max(1000, deadline - Date.now()));
    if (text == null) { failed = true; continue; }
    parts.push(cleanOcrText(text));
  }
  const body = parts.filter(Boolean).join('\n');
  if (body.length >= 100) return body;
  if (failed) throw new Error('image_unread');
  return null;
}
