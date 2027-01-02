import { cleanOcrText, ocrImage } from '../documents/ocr.js';
import { politeGetImage } from './http.js';

// 본문이 이미지뿐인 공고의 글자를 읽는다(2027-01-02 사용자 요청). 이미지를 한 장씩 받아 글자 인식 후 잡음 줄을 뺀다.
// 읽은 글은 조건 추출에만 쓰고 저장하지 않는다. 공고 하나에 최대 2분, 읽은 글이 100자 미만이면 null(본문이 이미지로 남음).
const POSTING_OCR_MS = 120_000;

export async function imageBodyText(urls: string[], referer: string): Promise<string | null> {
  const deadline = Date.now() + POSTING_OCR_MS;
  const parts: string[] = [];
  let read = 0;
  for (const url of urls) {
    if (Date.now() >= deadline) break;
    const image = await politeGetImage(url, referer);
    if (!image) continue;
    const text = await ocrImage(image, Math.max(1000, deadline - Date.now()));
    if (text === null) continue;
    read++;
    parts.push(cleanOcrText(text));
  }
  // 한 장도 받아 글자 인식까지 끝내지 못했으면(차단·받기 실패·tesseract 오류) 일시 실패로 던진다. 못 읽음(null)과 나눠 다음 갱신이 다시 읽게 한다.
  if (!read) throw new Error('image_unread');
  const body = parts.filter(Boolean).join('\n');
  return body.length >= 100 ? body : null;
}
