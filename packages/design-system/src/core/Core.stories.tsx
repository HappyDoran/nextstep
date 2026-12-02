// 코어 컴포넌트 카탈로그. 프로젝트 Storybook(stories: src/**/*.stories.tsx)에 그대로 나온다.
// Storybook 타입에 기대지 않는 일반 CSF 객체라 이 저장소는 Storybook을 설치하지 않는다. 예시 문구는 중립적으로 둔다.
import { useState } from 'react';
import { Check, Pencil, RefreshCw, Trash2, Archive } from 'lucide-react';
import { Banner, Button, Checkbox, CheckChip, Combobox, DateInput, Field, FileInput, Input, Loading, Menu, MenuItem, MenuSeparator, OptionChip, Radio, Segmented, Select, Sheet, Skeleton, Slider, StatePanel, TabPanel, Tabs, Tag, Textarea, Toast, Toggle, useConfirm } from './index.js';

export default { title: '공통 코어/컴포넌트', parameters: { layout: 'fullscreen' } };
const icon = 'size-icon-base shrink-0 stroke-emphasis';

export const Buttons = {
  render: () => <div className="grid gap-4 p-6">
    {(['md', 'sm'] as const).map(size => <div key={size} className="flex flex-wrap items-center gap-2">
      <Button size={size}><RefreshCw className={icon} aria-hidden="true" focusable="false" />새로 고침</Button>
      <Button size={size} variant="secondary">보조</Button>
      <Button size={size} variant="quiet">조용히</Button>
      <Button size={size} variant="danger">삭제</Button>
      <Button size={size} variant="destructive">영구 삭제</Button>
      <Button size={size} loading>저장</Button>
      <Button size={size} disabled>비활성</Button>
    </div>)}
  </div>,
};

export const Inputs = {
  render: function Render() {
    const [view, setView] = useState<'목록' | '보드'>('목록');
    const [level, setLevel] = useState(60);
    const [tags, setTags] = useState(['디자인']);
    return <div className="grid max-w-xl gap-5 p-6">
      <Field label="이름"><Input placeholder="예: 홍길동" /></Field>
      <Field label="이메일" error="이메일 형식이 아니에요"><Input aria-invalid="true" defaultValue="example@" /></Field>
      <Field label="분류" help="목록에 없으면 직접 입력"><Combobox id="story-combobox" options={['디자인', '개발', '기획', '운영']} placeholder="입력하며 고르기" /></Field>
      <Field label="기한"><DateInput defaultValue="2026-12-24" /></Field>
      <Field label={`밝기 ${level}`}><Slider min={0} max={100} value={level} onChange={event => setLevel(Number(event.target.value))} /></Field>
      <Field label="상태"><Select><option>진행 중</option><option>완료</option></Select></Field>
      <Field label="메모"><Textarea placeholder="여러 줄 입력" /></Field>
      <Field label="비활성"><Input disabled defaultValue="바꿀 수 없음" /></Field>
      <Toggle defaultChecked>자동으로 가져오기</Toggle>
      <div className="flex flex-wrap gap-4"><Checkbox defaultChecked>동의</Checkbox><Radio name="story-radio" defaultChecked>하나</Radio><Radio name="story-radio">둘</Radio></div>
      <div className="flex flex-wrap gap-1.5">{['디자인', '개발', '기획'].map(t => <OptionChip key={t} selected={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t])}>{tags.includes(t) ? <Check className="size-icon-xs shrink-0 stroke-emphasis" aria-hidden="true" focusable="false" /> : null}{t}</OptionChip>)}</div>
      <div className="flex flex-wrap gap-1.5"><CheckChip defaultChecked>알림</CheckChip><CheckChip>소리</CheckChip></div>
      <Segmented label="보기" value={view} onChange={setView} options={[{ value: '목록', label: '목록' }, { value: '보드', label: '보드' }]} />
      <FileInput title="파일을 끌어다 놓거나 눌러 고르기" hint="PDF · 10MB 이하" onFile={() => undefined} />
    </div>;
  },
};

export const Feedback = {
  render: () => <div className="grid max-w-xl gap-3 p-6">
    <Banner title="새 항목 12건을 가져왔어요">다음 갱신은 오늘 밤이에요.</Banner>
    <Banner tone="success">연결을 확인했어요.</Banner>
    <Banner tone="warning" title="설정이 비어 있어요" action={<Button size="sm" variant="secondary">설정</Button>}>설정하면 결과가 정확해져요.</Banner>
    <Banner tone="destructive" title="불러오지 못했어요" onDismiss={() => undefined}>잠시 뒤 다시 시도해 주세요.</Banner>
    <div className="flex gap-2"><Tag>기본</Tag><Tag tone="bg-success-muted text-success">완료</Tag><Tag tone="bg-warning-muted text-warning">확인 필요</Tag></div>
    <StatePanel title="아직 항목이 없어요" description="새 항목을 추가하면 여기에 보여요." actions={<Button>추가</Button>} />
    <StatePanel tone="error" title="목록을 불러오지 못했어요" description="연결을 확인한 뒤 다시 시도해 주세요." actions={<Button variant="secondary">다시 시도</Button>} />
    <Loading label="불러오고 있어요" lines={3} /><Skeleton className="w-40" />
    <div className="flex justify-center"><Toast action={<Button size="sm" variant="quiet" className="!text-background">되돌리기</Button>}>저장했어요</Toast></div>
  </div>,
};

export const Navigation = {
  render: function Render() {
    const [h, setH] = useState<'전체' | '진행' | '완료'>('전체');
    const [v, setV] = useState<'일반' | '알림' | '계정'>('일반');
    return <div className="grid gap-8 p-6">
      <div><Tabs id="story-h" label="가로 탭" options={[{ value: '전체', label: '전체' }, { value: '진행', label: '진행' }, { value: '완료', label: '완료' }]} value={h} onChange={setH} /><TabPanel id="story-h" value={h} className="p-4 text-body-sm">{h} 내용</TabPanel></div>
      <div className="grid grid-cols-[12rem_1fr] gap-6"><Tabs id="story-v" label="세로 탭" orientation="vertical" options={[{ value: '일반', label: '일반' }, { value: '알림', label: '알림' }, { value: '계정', label: '계정' }]} value={v} onChange={setV} /><TabPanel id="story-v" value={v} className="text-body-sm">{v} 구역</TabPanel></div>
    </div>;
  },
};

export const Overlays = {
  render: function Render() {
    const [confirm, dialog] = useConfirm();
    const [sheet, setSheet] = useState(false);
    const [last, setLast] = useState('');
    return <div className="flex flex-wrap items-center gap-3 p-6">
      <Button variant="secondary" onClick={() => setSheet(true)}>상세 창 열기</Button>
      <Button variant="danger" onClick={async () => setLast(await confirm({ title: '이 항목을 삭제할까요?', description: '되돌릴 수 없어요.', confirmLabel: '삭제', tone: 'destructive' }) ? '삭제함' : '취소함')}>삭제 확인</Button>
      <Button variant="secondary" popoverTarget="story-menu" aria-haspopup="menu">더 보기</Button>
      <Menu id="story-menu" label="항목 동작">
        <MenuItem icon={Pencil}>수정</MenuItem>
        <MenuItem icon={Archive}>보관</MenuItem>
        <MenuSeparator />
        <MenuItem icon={Trash2} danger>삭제</MenuItem>
      </Menu>
      <span role="status" className="text-body-sm text-muted-foreground">{last}</span>
      {dialog}
      <Sheet open={sheet} onClose={() => setSheet(false)} title="상세" meta="보조 설명" footer={<Button onClick={() => setSheet(false)}>확인</Button>}>
        <p className="text-body">창 본문. Esc·닫기·바깥 누르기로 닫힌다.</p>
      </Sheet>
    </div>;
  },
};
