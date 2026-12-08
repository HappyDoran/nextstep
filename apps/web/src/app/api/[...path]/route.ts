// 브라우저 → 웹 서버 → API 동일 출처 경유. 세션 쿠키를 그대로 전달하고 API 응답 상태·쿠키를 돌려준다.
// 인가는 API가 세션으로 판단한다. 여기서는 허용 경로와 교차 출처 변경 요청만 거른다.
import { UPLOAD_MAX_BYTES } from '@nextstep/contracts';

export const dynamic = 'force-dynamic';
const ALLOWED = /^(health|auth\/(google\/(start|callback)|desktop\/exchange|pending|invite|logout|me)|account|applications(\/[\w-]+)?|settings\/(automation|connections)|documents\/(resume|portfolio|career)(\/text|\/versions(\/[\w-]+(\/active)?)?)?|profile(\/suggest|\/draft)?|postings\/(refresh|link)|recommendations(\/[\w-]+(\/(hide|feedback|closed))?)?|jobs\/[\w-]+|mail\/(connection|sync|backfill)|reviews(\/[\w-]+(\/body)?)?|ai\/(status|settings|runner|tasks\/(claim|submit)))$/;
const ORIGIN = process.env.NEXTSTEP_API_URL ?? 'http://127.0.0.1:4100';

async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  if (!ALLOWED.test(path)) return Response.json({ message: '찾을 수 없습니다.' }, { status: 404 });
  if (request.method !== 'GET') {
    const from = request.headers.get('origin');
    // Origin: null 같은 값은 URL이 아니라 403으로 거절한다.
    if (!from || !URL.canParse(from) || new URL(from).host !== request.headers.get('host')) return Response.json({ message: '요청을 확인하세요.' }, { status: 403 });
  }
  // 큰 본문은 받기 전에 거절한다(API 본문 상한 = 서류 업로드 상한 + 1, 서류 화면은 413을 크기 초과로 안내한다).
  if (Number(request.headers.get('content-length')) > UPLOAD_MAX_BYTES + 1) return Response.json({ message: '파일이 너무 큽니다.' }, { status: 413 });
  const headers: Record<string, string> = {};
  // x-forwarded-for: API가 로그인 경로 횟수 제한에 접속 주소를 쓴다(Tailscale Funnel이 붙인 값).
  for (const name of ['cookie', 'content-type', 'x-filename', 'x-forwarded-for']) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  try {
    // 쿼리 문자열(예: 연결 해제 시 지원 건 유지 여부)도 함께 전달한다.
    const response = await fetch(new URL(`/${path}${new URL(request.url).search}`, ORIGIN), {
      method: request.method,
      headers,
      // 이력서 파일처럼 이진 본문도 그대로 전달한다. 웹 서버 메모리에 모으지 않고 흘려보내 API의 본문 상한(로그인 경로 1MB)이
      // 크기를 판정하게 한다(로그인 없이 수 GB 본문을 보내 웹 서버 메모리를 채우는 것을 막는다).
      body: request.method === 'GET' || request.method === 'DELETE' ? null : request.body,
      duplex: 'half',
      cache: 'no-store',
      redirect: 'manual',
      // 서류 변환(이미지 쪽 글자 인식 최대 40초)·AI 처리는 오래 걸릴 수 있다. 본문을 흘려보내므로 이 시간에 브라우저 업로드도
      // 들어가 서류 업로드는 10분으로 둔다(화면의 UPLOAD와 같다).
      signal: AbortSignal.timeout(request.method === 'PUT' && /^documents\/[a-z]+$/.test(path) ? 600_000 : 120_000),
    } as RequestInit); // duplex(본문 스트림 전송에 필요)가 DOM 타입에 없다.
    // 개인 자료 응답은 브라우저에 남기지 않는다(서버가 정한 cache-control을 그대로, 없으면 no-store).
    const out = new Headers({ 'content-type': response.headers.get('content-type') ?? 'application/json', 'cache-control': response.headers.get('cache-control') ?? 'no-store' });
    // 구글 로그인 콜백은 진행 상태 쿠키 삭제와 세션 쿠키를 함께 보내므로 쿠키를 하나씩 옮긴다.
    for (const cookie of response.headers.getSetCookie()) out.append('set-cookie', cookie);
    // 구글 로그인 시작·콜백은 이동 응답이다(구글 인가 화면, 첫 화면, 데스크톱 앱 주소).
    const location = response.headers.get('location');
    if (location) out.set('location', location);
    return new Response(response.status === 204 ? null : await response.text(), { status: response.status, headers: out });
  } catch {
    return Response.json({ message: '서버 연결을 확인하세요.' }, { status: 503 });
  }
}
export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
