// NextStep 전용 Figma 부품(분류 태그·공고 목록 줄·앱 틀). 모듈이 아니라 공통 디자인 시스템 Figma 플러그인 안에 붙어
// 실행되는 조각이다: 공통 플러그인 도우미(comp·frame·fill·text·variants·tag·inst 등)를 그대로 쓰고 figmaParts(ctx, prefix)를 선언한다.
// 공통 저장소에서 `node ds.mjs build <이 패키지>/src`가 src/ds.json의 figmaParts로 이 파일을 읽는다.
// 도우미 이름·인자가 바뀌면 공통 플러그인(figma-plugin/plugin.js)을 기준으로 여기를 고친다.
const CLASSES = [['basic', '기본'], ['challenge', '도전'], ['unknown', '미확인'], ['exclude', '제외']];
async function row(ctx, k, label) {
  const r = comp(`Class=${k}`, { w: 600, pl: 0, px: 20, py: 14, gap: 16, justify: 'SPACE_BETWEEN' });
  fill(ctx, r, 'card'); sideStroke(ctx, r, 'border', { bottom: 1 });
  const bar = rect('Bar', 4, 40); fill(ctx, bar, k === 'none' ? 'border-strong' : `class-${k}`); bar.topRightRadius = 2; bar.bottomRightRadius = 2;
  const lead = frame('Lead', { dir: 'HORIZONTAL', gap: 20 });
  add(lead, bar, add(frame('Text', { gap: 2 }), await text(ctx, '프론트엔드 개발자', 'body-sm', 'foreground', { weight: 700 }), await text(ctx, `회사 이름 · ${label}`, 'caption', 'muted-foreground')));
  const due = add(frame('DueDate', { align: 'MAX' }), await text(ctx, k === 'basic' ? 'D-2' : 'D-12', 'body-lg', k === 'basic' ? 'destructive' : 'foreground', { weight: 800 }), await text(ctx, '12월 4일', 'micro', 'muted-foreground', { weight: 400 }));
  return add(r, lead, due);
}
async function figmaParts(ctx, prefix) {
  const out = [];
  if (ctx.color['class-basic']) {
    const classTag = variants(ctx, `${prefix}/ClassTag`, await seq(CLASSES, ([k, label]) => tag(ctx, `Class=${k}`, [`class-${k}-muted`, `class-${k}`], label)));
    const rows = variants(ctx, `${prefix}/Row`, await seq([...CLASSES, ['none', '없음']], ([k, label]) => row(ctx, k, label)), 1);
    const lane = comp('Expanded=true', { w: 600, gap: 10 });
    const line = rect('Line', 10, 1); fill(ctx, line, 'border');
    add(lane, chevron(ctx, 'foreground'), await text(ctx, '이번 주 마감', 'body-sm', 'foreground', { weight: 800 }), line, await text(ctx, '12', 'caption', 'muted-foreground', { weight: 600 }));
    line.layoutGrow = 1;
    out.push({
      title: `🏷 ${ctx.p.name} · 분류와 목록`, desc: '공통 Tag·ListItem 위에 만든 이 서비스 전용 부품',
      items: [
        { title: 'ClassTag', spec: 'Class 4 (기본 / 도전 / 미확인 / 제외) · class-* 별칭 = success·warning·muted-foreground·destructive', use: '추천 분류에만 씁니다. 상태 표시는 공통 Tag.', a11y: '색과 글자를 함께 — 색만으로 분류를 전하지 않음', set: classTag },
        { title: 'Row · DueDate', spec: 'Class 5 · 왼쪽 4px 막대 = 분류 · 오른쪽 DueDate(3일 이하 destructive)', use: '공고 목록 한 줄. 줄 전체가 눌림 영역(RowTrigger).', a11y: '마감일은 "D-2" 옆에 날짜 글자를 같이 둠', set: rows },
        { title: 'Lane', spec: '접는 묶음 머리 · 제목(Body Sm ExtraBold) + 선 + 개수', use: '마감 주간별 묶음. Accordion과 같은 동작.', a11y: 'aria-expanded로 펼침 상태 전달', set: variants(ctx, `${prefix}/Lane`, [lane]) },
      ],
    });
  }
  if (ctx.number['header-height'] || ctx.number['rail-width']) {
    const headerW = 880;
    const pageHeader = comp('Type=default', { w: headerW, h: num(ctx, 'header-height', 64), px: 28, gap: 14 });
    height(ctx, pageHeader, 'header-height');
    fill(ctx, pageHeader, 'card'); sideStroke(ctx, pageHeader, 'border', { bottom: 1 });
    const divider = rect('Divider', 1, 16); fill(ctx, divider, 'border-strong');
    add(pageHeader, await text(ctx, '추천', 'body-lg', 'foreground', { weight: 800 }), divider, await text(ctx, '한 줄 설명', 'body-sm', 'muted-foreground'), grow(spacer()),
      inst(ctx, `${prefix}/Button`, 'Variant=primary, Size=md, State=default'));
    const nav = await seq([true, false], async current => {
      const item = comp(`Current=${current}`, { dir: 'VERTICAL', w: 64, py: 8, gap: 4, align: 'CENTER' });
      fill(ctx, item, current ? 'secondary' : null); radius(ctx, item, 'radius-xl', 12);
      return add(item, icon(ctx, 'star', 20, current ? 'secondary-foreground' : 'muted-foreground'), await text(ctx, '추천', 'micro', current ? 'secondary-foreground' : 'muted-foreground', { weight: current ? 700 : 400 }));
    });
    const status = comp('Type=default', { w: headerW, h: num(ctx, 'statusbar-height', 30), px: 20, gap: 10 });
    height(ctx, status, 'statusbar-height');
    fill(ctx, status, 'card'); sideStroke(ctx, status, 'border', { top: 1 });
    add(status, await text(ctx, '메일 확인 3분 전', 'caption', 'muted-foreground'), grow(spacer()), await text(ctx, '공고 갱신 완료 · 12건', 'caption', 'muted-foreground'));
    out.push({
      title: `🧭 ${ctx.p.name} · 앱 틀`, desc: '공통 TopBar·SideNavItem 대신 이 서비스가 쓰는 데스크톱 앱 틀',
      items: [
        { title: 'PageHeader', spec: `높이 ${num(ctx, 'header-height', 64)}px · 제목(Body Lg ExtraBold) | 한 줄 설명 · 오른쪽 주 버튼`, use: '화면마다 하나. 주 버튼은 primary 하나만.', a11y: '제목은 h1', set: variants(ctx, `${prefix}/PageHeader`, [pageHeader]) },
        { title: 'NavItem', spec: `Current 2 · 폭 64 · 아이콘 20 + Micro 라벨 · 메뉴 폭 ${num(ctx, 'rail-width', 76)}px`, use: '왼쪽 아이콘 메뉴(rail). 5~7개.', a11y: '현재 항목 aria-current="page" · 라벨 항상 표시', set: variants(ctx, `${prefix}/NavItem`, nav) },
        { title: 'StatusBar', spec: `높이 ${num(ctx, 'statusbar-height', 30)}px · Caption muted`, use: '백그라운드 작업 결과만. 오류는 Banner로.', a11y: 'role="status"로 바뀐 내용을 조용히 알림', set: variants(ctx, `${prefix}/StatusBar`, [status]) },
      ],
    });
  }
  return out;
}
