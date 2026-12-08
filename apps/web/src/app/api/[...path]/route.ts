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
  // 본문은 메모리에 모은 뒤 넘기므로 받기 전에 크기를 정한다. 길이 없이 흘려보내는 본문은 411, 상한을 넘으면 413.
  // 서류 업로드는 유효한 세션이 없으면 받지 않는다.
  // 로그인 없이 큰 본문을 보내 웹 서버 메모리를 채우는 것을 막는다(2026-12-08 앱 코드 보안 점검).
  const body = request.method !== 'GET' && request.method !== 'DELETE';
  if (body) {
    const upload = request.method === 'PUT' && /^documents\/[a-z]+$/.test(path);
    const size = request.headers.get('content-length');
    // 본문 없는 POST(로그아웃 등)는 길이 헤더가 없어도 된다(HTTP/1.1: 길이·transfer-encoding 둘 다 없으면 본문 없음).
    // 길이 없이 흘려보내는(chunked) 본문만 거절한다. Next는 본문이 없어도 request.body를 채우므로 헤더로 판단한다.
    if (size === null ? request.headers.has('transfer-encoding') : !/^\d+$/.test(size)) return Response.json({ message: '요청을 확인하세요.' }, { status: 411 });
    // API 본문 상한과 같은 값(서류 업로드 50MB, 지원 건 가져오기 3MB, 나머지 1MB). API가 본문을 받다가 끊으면 413 대신 503이 되므로 여기서 먼저 거른다.
    const limit = upload ? UPLOAD_MAX_BYTES + 1 : path === 'applications/import' ? 3 * 1024 * 1024 : 1024 * 1024;
    if (Number(size ?? 0) > limit) return Response.json({ message: '요청 본문이 너무 큽니다.' }, { status: 413 });
    // 쿠키가 있는지만 보면 아무 값이나 붙여 50MB를 읽게 할 수 있으므로 세션이 유효한지 API에 먼저 묻는다.
    if (upload) {
      const me = await fetch(new URL('/auth/me', ORIGIN), { headers: { cookie: request.headers.get('cookie') ?? '' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) }).catch(() => null);
      await me?.body?.cancel(); // 응답 본문을 버려 연결을 바로 돌려준다
      if (me?.status !== 200) return Response.json({ message: '로그인이 필요합니다.' }, { status: me ? 401 : 503 });
    }
  }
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
      // 이력서 파일처럼 이진 본문도 그대로 전달한다(위에서 정한 크기 안에서만 읽는다).
      body: body ? await request.arrayBuffer() : null,
      cache: 'no-store',
      redirect: 'manual',
      // 서류 변환(이미지 쪽 글자 인식 최대 40초)·AI 처리는 오래 걸릴 수 있다(본문을 다 받은 뒤부터 잰다).
      signal: AbortSignal.timeout(120_000),
    });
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
