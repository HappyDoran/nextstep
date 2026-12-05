# 디자인 기초

NextStep의 브랜드 색상은 인디고이며 기본색은 #4F46E5로 선택했다. Light/Dark의 액션·포커스·보조 면에 같은 계열을 사용하고 성공·경고 등 상태색은 별도 의미를 유지한다. 제품 화면은 2026-11-19 화면 개편(P1-16)으로 이 토큰·공통 컴포넌트를 쓴다. 실제 계정·공고·메일 데이터는 사용하지 않는다.

디자인 기초는 공통 디자인 시스템의 **코어**를 받아 쓰고, NextStep 디자인 시스템(전용 값·부품·로고·Figma 전용 부품·코어 받기 절차)은 이 패키지가 소유한다(2026-12-02부터, 2026-12-05에 공통 저장소에 남아 있던 NextStep 설정과 Figma 부품까지 옮김. 받은 버전은 `src/core/manifest.json`). 공통 저장소는 NextStep을 기억하지 않는다. 토큰·Tailwind preset·공통 컴포넌트·검사기는 코어를 `src/core/`에 복사본으로 받는다. `src/core/`는 직접 고치지 않는다. `core/manifest.json` 해시와 다르면 테스트가 실패하니 공통 저장소에서 고치고 받는다. 코어 받기(`sync`)·검사(`check`)·Figma 플러그인 코드(`build`) 명령은 개발 가이드가 소유하고, 프로젝트 설정은 `src/ds.json`이다.

코드 토큰이 값의 정본이고 Storybook과 Figma는 같은 이름으로 따라간다. 값 교체·검수·Figma 위임 절차는 `nextstep-design-system` skill이 소유한다.

## 계층과 이름

1. 원시(`src/core/primitives.css`): `--ds-palette-<색>-<단계>`, `space`, `font-size`, `radius`, `shadow`, `duration`, `ease`. 제품 코드가 직접 쓰지 않는다.
2. 의미(`src/core/tokens.css`): `--ds-color-<역할>`, `--ds-type-<역할>-{size,weight,line-height,tracking}`, `radius-{control,surface,dialog}`, `icon-size-*`, `focus-*`, `z-*`, `opacity-*`. Light가 기본이며 `data-ds-theme="dark"` 범위에서 값을 바꾼다.
3. 사용(`src/core/tailwind-preset.ts`를 받는 `src/tailwind-preset.ts`): CSS 값을 복제하지 않고 Tailwind 이름에 연결한다(`bg-primary`, `text-body`, `rounded-control`, `size-icon-md`, `duration-fast ease-out`).
4. 프로젝트(`src/tokens.css`, `src/tailwind-preset.ts`의 `extend`, `src/*.tsx`): brand 단계 덮기와 NextStep 전용 역할·부품만 둔다. 공통 토큰을 덮어쓰면 검사가 실패한다. 지금 프로젝트 부품은 아래 "공통 컴포넌트"의 NextStep 전용 부품(`src/display.tsx`·`src/overlay.tsx`·`src/shell.tsx`)이다.

색상 역할은 shadcn 규약을 따른다(코어가 소유하며 `foreground-subtle`, `surface-*`, `link`, 상태 `*-border` 등이 더 있다): background·foreground, card·popover(+foreground), primary(+foreground, action-hover, action-active), secondary, muted, accent, destructive(+foreground, muted), border·input·ring, success·warning(+foreground, muted), info·highlight(+muted). 타입 역할은 display·title-lg·title·body-lg·body·body-sm·caption·micro·mono 9종이다. Figma 변수는 CSS 이름의 `-` 계층을 `/`로 바꾼 같은 이름을 쓴다(`--ds-color-primary` ↔ `color/primary`).

파일별 소유:

- `src/core/`: 공통 코어 복사본(원시·의미 토큰, 터치 밀도, Tailwind preset, 공통 컴포넌트, 검사기 `check.mjs`, 버전·해시 `manifest.json`). **이 폴더는 고치지 않는다.** 공통 저장소에서 고치고 개발 가이드의 코어 받기 명령으로 받는다. 직접 고치면 코어 테스트가 실패한다. 버전별 변경과 반영 시 할 일은 공통 저장소 CHANGELOG.md가 소유한다.
- `src/tokens.css`: NextStep 값. 브랜드(인디고) `--ds-palette-brand-*` 단계, 앱 틀 치수(`rail-width`·`header-height`·`statusbar-height`), 추천 분류 색 별칭. 공통 토큰은 brand 단계 외에는 덮어쓰지 않고, 새 역할은 새 이름으로 더한다.
- 테마: Light가 기본이며 `data-ds-theme="dark"` 범위에서 값을 바꾼다. 웹은 첫 그리기 전에 운영체제 설정(prefers-color-scheme)을 읽어 `<html data-ds-theme>`를 정하고 설정이 바뀌면 따라간다(2026-11-19). 앱 안 테마 전환은 없다. Dark에서만 다른 색이 필요하면 `[[data-ds-theme=dark]_&]:` 변형을 쓴다.
- `src/styles.css`: 로컬 Pretendard Variable → 코어 토큰 → NextStep 토큰을 불러오는 전역 진입점. 컴포넌트·타입·아이콘 CSS 클래스는 정의하지 않는다.
- `src/tailwind-preset.ts`: 코어 preset(`presets: [core]`) 위에 분류 색·앱 틀 간격만 더한다.
- `src/Foundations.stories.tsx`: 기초 항목의 시각 확인.
- `src/ds.json`: 공통 도구가 읽는 NextStep 설정(이름, Figma 로고, 아이콘을 찾을 소스 폴더, Figma 전용 부품 파일, Figma 이름→코드 이름 별칭 `ClassTag`→`ClassLabel`).
- `figma/logo.svg`: Figma Cover 로고. `figma/parts.js`: NextStep 전용 Figma 부품(ClassTag·Row·Lane·PageHeader·NavItem·StatusBar). 모듈이 아니라 공통 Figma 플러그인 안에 붙어 실행되는 조각이라 ESLint 대상에서 뺐다. 공통 플러그인 도우미가 바뀌면 이 파일을 고친다.

## 불변 규칙

- 컴포넌트·화면은 의미 토큰만 소비한다. 원시 팔레트·임의 hex·px 값을 쓰지 않는다.
- 다크 모드는 테마 범위의 토큰 값 전환만으로 동작한다. 다크 전용 컴포넌트·클래스를 만들지 않는다.
- 역할 이름·타입 역할 단계는 코드와 Figma가 1:1이다. 이름을 바꾸면 양쪽과 테스트를 함께 바꾼다. 역할이 부족하면 새 역할을 추가한다.
- 값의 정본은 코드다. Figma에서 바꾼 값은 코드에 반영한 뒤에만 확정한다.
- 진입은 ease-out, 위치 전환은 ease-in-out, hover는 ease를 기본으로 한다. 이동은 transform·opacity로만 처리하고 `prefers-reduced-motion`에서 이동·회전을 없앤다. 반복 키보드 작업에는 진입 애니메이션을 두지 않는다.
- 프로젝트 전용 부품은 실제 화면이 필요로 할 때 이 패키지에 추가한다. 여러 서비스에 필요하면 공통 디자인 시스템 코어에 올린다(이 프로젝트에서 검증한 뒤).
- `src/core/`를 고치지 않는다. 코어 테스트가 해시로 막는다.

## 사용

웹에서 `@nextstep/design-system/styles.css`를 한 번 불러온다. Tailwind에는 `@nextstep/design-system/tailwind-preset`을 연결한다. 제품 색상은 원시 팔레트가 아니라 의미 토큰으로 소비한다. 서버 상태·API·도메인 판정은 이 패키지에 넣지 않는다. 앱 Tailwind content에 이 패키지 소스도 등록한다. 공통 컴포넌트(`Button`, `Field`, `ConfirmDialog`, `Sheet` 등)는 `@nextstep/design-system`에서 import한다.

본문을 읽기 위한 타이포와 제목·보조·mono 역할을 분리한다. micro 크기는 장식적인 보조 레이블용이며 공고·근거·필수 안내 본문에 쓰지 않는다. 시스템 글꼴을 fallback으로 유지하며 웹 폰트는 외부 CDN에 요청하지 않는다.

### 아이콘

Lucide React에서 필요한 아이콘을 정적으로 직접 import한다. 전체 아이콘 레지스트리·이름 매핑·별도 래퍼를 만들지 않는다. 크기는 `size-icon-xs/sm/base/md/lg`, 기본 선은 `stroke-icon`, 강조와 작은 크기는 `stroke-emphasis`를 사용한다. 아이콘은 `shrink-0`으로 축소를 막고 현재 글자색을 상속한다. 회전은 `animate-spin motion-reduce:animate-none`으로 처리한다. 실제 크기와 선 두께의 정답은 tokens.css가 소유한다.

텍스트 옆의 장식 아이콘은 `aria-hidden="true" focusable="false"`로 표시한다. 아이콘만 있는 버튼은 버튼에 행동을 설명하는 `aria-label`을 둔다. 의미를 아이콘·색상 하나로만 전달하지 않는다. 회전은 처리중 표시에서만 사용하고 동작 감소 설정에서는 멈춘다.

### Tailwind 사용 계약

화면·공통 컴포넌트·Storybook은 같은 Tailwind preset을 사용한다. styled-components나 다른 CSS-in-JS 런타임은 사용하지 않는다. CSS 변수로 값을 보관하는 것은 별도 스타일링 프레임워크 도입이 아니다. 테마 값을 바꾸면 같은 유틸리티를 사용하는 화면에 적용된다.

```tsx
<p className="text-body text-foreground">추천 근거를 확인하세요.</p>
<Search className="size-icon-md shrink-0 stroke-icon" aria-hidden="true" focusable="false" />
```

타입은 `text-display`, `text-title-lg`, `text-title`, `text-body-lg`, `text-body`, `text-body-sm`, `text-caption`, `text-micro`, `font-mono text-mono`로 사용한다. 각 text 역할은 크기·줄간격·굵기·자간을 함께 적용한다. 기본 굵기를 유지할 때 불필요한 font-normal 등을 덧붙이지 않는다.

앱의 Tailwind content에는 앱 소스와 공통 UI 패키지 소스를 모두 등록한다. Storybook은 자체 PostCSS/Tailwind 설정으로 같은 preset을 컴파일한다. 런타임 문자열 조합으로 유틸리티 이름을 만들지 말고, 여러 크기·역할이 필요하면 완전한 클래스 문자열을 정적으로 매핑한다.

CSS는 토큰·폰트·전역 base에 사용한다. 카탈로그의 배치 규칙도 @apply로 같은 Tailwind 유틸리티를 소비한다. 색상표 등 런타임 토큰 값을 시각화하는 샘플의 inline style은 카탈로그 용도이며 제품 스타일의 기본 작성 방식으로 사용하지 않는다.

## 확인

실행·검증 명령은 [개발 가이드](../../docs/DEVELOPMENT.md)가 소유한다. `tests/core.test.mjs`가 코어 검사기(`src/core/check.mjs`)로 코어 무변경(해시), 공통 토큰 덮어쓰기, 모든 `var(--ds-*)` 참조의 누락·순환, Light/Dark 대비(본문·피드백 4.5:1, 포커스·입력 경계 3:1)와 분류 글자 대비(`check({ extraPairs })`)를 확인하고, `tests/tailwind.test.mjs`가 유틸리티의 토큰 소비를 확인한다. 자동 계산이 전체 UI의 WCAG 준수나 브라우저 시각 검토를 대신하지 않는다. 색상·타이포·간격·radius·그림자·모션·아이콘은 Storybook에서 실제 렌더링해 확인한다.

## 공통 코어 받기·Figma

코어 받기·검사·Figma 플러그인 생성 명령은 [개발 가이드](../../docs/DEVELOPMENT.md)의 '설치와 실행' 표가 소유한다. Figma는 "NextStep Design System" 파일에서 공통 플러그인(Plugins → Development → Common Design System)을 열고 `NextStep` 프리셋으로 생성한다. 플러그인 설치·생성 결과는 공통 저장소 README "Figma"를 따른다.

## 현재 적용 기준

Light/Dark 모두 background·foreground, card·popover, primary·secondary·muted·accent, destructive, border·border-strong·input·ring, success·warning·info·highlight 역할을 제공한다. 공통 디자인 시스템 기준에 맞춰 2026-12-02에 foreground-subtle(placeholder·3:1)·surface-sunken·surface-hover·surface-pressed(면 위 마우스 올림·누름)·overlay(가림막, `opacity-scrim`과 함께)·link·destructive-hover·info-foreground와 상태별 `*-border`(success·warning·destructive·info)를 더했다. 비활성은 색 토큰 없이 `opacity-disabled` 하나로 표시한다. Dark에서는 그림자 농도를 40~56%로 올린다. CSS 변수 이름은 `--ds-color-<역할>`이다(공통 코어와 같은 접두사). 회색은 따뜻한 계열(Light 배경 #f7f6f3, Dark 배경 #161513)이다.

추천 분류는 `class-basic`·`class-challenge`·`class-unknown`·`class-exclude`(각각 `-muted` 배경)로 쓴다. 값은 success·warning·muted-foreground·destructive를 그대로 가리키므로 분류 색을 바꾸려면 이 별칭만 고친다. 분류는 색만으로 구분하지 않고 글자와 함께 표시한다.

밀도와 앱 틀(2026-11-18 와이어프레임 확정): 컨트롤 높이 40px(`h-control`), 작은 컨트롤 32px(`h-control-sm`), 큰 컨트롤 48px(`h-control-lg`), 누름 영역 40px(`size-touch`)·최소 24px(`size-touch-min`, WCAG 2.5.8), 컨트롤 모서리 10px, 카드 16px(`rounded-surface`), 대화 창 20px(`rounded-dialog`), 왼쪽 아이콘 메뉴 폭 `w-rail`, 화면 머리 `h-header`, 하단 상태바 `h-statusbar`, 본문 최대 폭 `max-w-content`. 쌓임 순서는 `z-dropdown`·`z-sticky`·`z-overlay`·`z-modal`·`z-popover`·`z-toast`·`z-tooltip` 이름으로만 쓰고, 불투명도는 `opacity-disabled`·`opacity-scrim`을 쓴다. 브랜드 강조와 success·info는 별도 역할이며 상태 색상은 지원 결과를 자동 판정하지 않는다.

타입 역할은 Display·Title Lg·Title·Body Lg·Body·Body Sm·Caption·Micro·Mono다. 긴 공고·근거를 읽는 제품 특성에 맞춰 기본 본문 크기와 줄간격을 확보한다. 상세 수치의 정답은 코어 tokens.css에 있다. 브랜드 색상 선택은 완료했으며 제품 화면·전체 브랜드 가이드 완성을 의미하지 않는다.

로고(2026-11-22): `LogoMark`는 인디고 면 위에 올라가는 계단과 다음 한 칸(점)이며 테마 역할 색(`primary`·`primary-foreground`)을 따른다. 인디고 면 위에 올릴 때는 `inverse`, 이름을 함께 보일 때는 `Logo`를 쓴다. 웹 아이콘·데스크톱 아이콘은 같은 도형을 #4F46E5 리터럴로 그린 파일이다. `GoogleMark`는 구글 로그인 버튼 전용 브랜드 마크(18px, 구글 4색 리터럴)라 테마 토큰을 쓰지 않는다. Storybook `공통/화면 부품 > Brand`에서 본다.

spring 설계값과 애니메이션 라이브러리는 제스처 동작을 구현할 때 추가하며 단위·질량·초기 속도·중단/역전·최종 정지 상태를 함께 검증한다. CSS 일반 전환과 spring은 같은 실행 방식이 아니다.

진입은 ease-out, 위치 전환은 ease-in-out, hover는 ease를 기본으로 한다. ease-in으로 진입을 늦추지 않는다. 반복 키보드 작업은 진입 애니메이션을 생략한다. 이동은 transform·opacity로 처리하고 레이아웃 크기를 애니메이션하지 않는다. 동작 감소 설정에서는 이동·spring·회전을 없애고, 필요한 시각 전환만 base 길이의 opacity로 처리한다. 움직임(2026-11-22)은 라이브러리 없이 preset의 keyframes·animation만 쓴다: `animate-shimmer`(Skeleton 빛 지나감 1.5초), `animate-fade-up`(Toast·StatePanel 8px 올라오며 나타남), `animate-pop`(Sheet·팝오버 0.96배에서 커지며 나타남, 바탕은 `animate-fade`), `animate-rise`(화면 본문 4px, 투명도 변화 없음 — 깜빡임 방지), `animate-sweep`+`animate-fade-late`(맨 위 진행 막대, 160ms 안에 끝나는 조회에는 보이지 않음), 버튼 누름 `scale(0.97)`. 닫힘 애니메이션은 두지 않는다(네이티브 dialog·popover가 바로 닫힘). 동작 감소에서는 이동을 끄고 나타남만 `animate-fade`로 바꾼다. 드래그·목록 순서 바뀜·숫자 올라감은 해당 화면이 생길 때 이 기준으로 추가한다.

로딩(2026-11-22): 글자만 있는 "불러오고 있습니다" 대신 완성 화면과 같은 자리·크기의 스켈레톤을 둔다. 목록은 `Row`+`Skeleton`, 글 덩어리는 `Loading`(줄 수·화면 낭독용 label), 로그인 확인 중 화면은 웹의 `LoadingScreen`이 지난 로그인 힌트(`data-ns-signed-in`, 첫 그리기 전 스크립트)로 앱 틀 모양 또는 로그인 양식 모양을 CSS로 고른다(hydration 일치). 아직 모르는 숫자는 0 대신 –로 둔다.

## 공통 컴포넌트

`@nextstep/design-system`에서 가져온다. 공통 컴포넌트는 코어에서 다시 내보내고(아래 입력·표시의 Tag 외 공통 부품, 창), NextStep 전용 부품(분류 `Tag`·`ClassLabel`, `Lane`, `Row*`, `DueDate`, 로고, 틀, 분류 띠가 있는 `Sheet`)은 이 패키지가 소유한다. 상태·API·분류 판정은 넣지 않고 화면이 값을 넘긴다. Storybook `공통/화면 부품`(버튼은 `공통 코어/컴포넌트`)에서 기본·비활성·오류·빈 상태·Light/Dark를 확인한다.

- 입력: `Button`(primary·secondary·quiet·danger·destructive, md·sm, `loading`은 누를 수 없게 하고 회전 아이콘을 붙이며 흐리게 하지 않음. danger는 목록 안 글자형 삭제, destructive는 확인 창의 되돌릴 수 없는 동작), `Field`(라벨·도움말·오류)와 `Input`·`Select`·`Textarea`, `Toggle`(스위치), `Checkbox`·`Radio`(네이티브 입력+라벨, 오류는 `aria-invalid`), `OptionChip`(여러 개 고르기, 버튼)·`CheckChip`(같은 모양의 체크박스 칩, 폼 안), `Segmented`(하나 고르기, 같은 내용의 보기 전환), `Tabs`·`TabPanel`(한 번에 한 구역만 보이는 전환, 가로 밑줄형·세로형, 화살표·Home·End), `FileInput`(끌어다 놓기·눌러 고르기, 처리 중·비활성·오류), `Combobox`(입력하며 목록에서 고르기, datalist)·`DateInput`(date 입력)·`Slider`(range 입력) — 코어 1.0.0에서 추가, NextStep 화면에서는 아직 쓰지 않음. 화면에서 `<input type="checkbox|radio|file">`를 직접 꾸미지 않는다.
- 표시: `Tag`·`ClassLabel`(분류는 색과 글자를 함께), `Lane`(마감·상태 묶음, 접기), `RowList`·`Row`·`RowTrigger`(카드 줄), `DueDate`(D-day, 3일 이하 강조), `StatePanel`(빈 상태·오류, 조건에 맞는 결과가 없을 때 포함), `Loading`·`Skeleton`, `Toast`(잠깐 알리고 사라짐), `Banner`(info·success·warning·destructive, 구역 단위로 남아 있는 알림. 구역을 불러오지 못한 오류는 Banner, 입력·동작 바로 옆 짧은 오류는 글자).
- 창: `Sheet`. 네이티브 `<dialog>`의 `showModal`로 포커스 가두기·Esc·바깥 비활성을 처리하며 주된 행동은 `footer`에 둔다. `ConfirmDialog`·`useConfirm`(되돌릴 수 없거나 큰 변경의 확인, `window.confirm` 대신. alertdialog, 취소에 먼저 초점, Esc로 취소, 바깥을 눌러도 닫히지 않음). `Menu`·`MenuItem`·`MenuSeparator`(버튼으로 여는 동작 목록, 네이티브 popover, 바깥 클릭·Esc로 닫힘, 위아래 화살표. 여는 버튼 아래에 붙고 `side="beside"`는 오른쪽에서 위로 펼침(계정 메뉴). 링크 항목은 `menuItemClass`). 공통 부품의 Storybook 예시는 `공통 코어/컴포넌트`(코어가 함께 줌).
- 틀: `AppShell`, `Rail`·`NavItem`(Next.js `Link`를 `link`로 넘김), `PageHeader`, `StatusBar`.

줄 전체를 누르게 할 때 버튼 안에 다른 조작을 넣지 않는다. `RowTrigger`가 줄을 덮고, 줄 안의 선택칸 등은 `relative z-10`으로 그 위에 둔다.
