---
name: nextstep-design-system
description: 브랜드 색·프로젝트 전용 토큰·부품을 바꾸거나, 디자인 기초를 검수하거나, Figma 라이브러리를 만들거나 동기화할 때 적용한다.
---

# nextstep-design-system

규칙과 이름은 packages/design-system/README.md를 따른다.

## 값 교체

- 공통 코어(`src/core/`)는 고치지 않는다. 코어에 없는 것이 필요하면 공통 디자인 시스템 저장소(위치는 에이전트 전역 설정이 알려 준다)에서 고친 뒤 `node <공통 디자인 시스템>/ds.mjs sync packages/design-system/src`로 받는다.
- 브랜드: primary 기준색 하나를 정하고 `node <공통 디자인 시스템>/ds.mjs brand <#hex>` 출력 8줄을 `src/tokens.css`의 `:root`에 붙인다. 검사가 Light/Dark 대비를 확인한다.
- 프로젝트 전용 역할·부품은 새 이름으로 `src/tokens.css`·`src/*.tsx`에 더하고, 대비가 필요하면 `tests/tokens.test.mjs`의 `check({ extraPairs })`에 더한다.
- 글꼴: 한글 서비스는 로컬 Pretendard Variable을 유지한다. 외부 CDN 요청을 만들지 않는다.
- 결정과 이유는 packages/design-system/README.md 첫 문단에 적는다.

## 검수

- [ ] 디자인 시스템 테스트 통과(코어 해시·덮어쓰기·참조·대비, 유틸리티 토큰 소비).
- [ ] 앱·컴포넌트 소스에 임의 hex·`palette` 변수 직접 사용이 없다.
- [ ] Storybook에서 Light/Dark 색상, 타입, 간격, radius·포커스, 아이콘, 그림자·모션을 실제 렌더링으로 확인했다.
- [ ] Tab 포커스가 보이고 `prefers-reduced-motion`에서 회전·전환이 멈춘다.

## Figma 라이브러리

Figma 파일은 공통 디자인 시스템 저장소의 개발용 플러그인이 코드 토큰에서 만든다. 값은 CSS에서만 바꾸고 Figma에서 고치지 않는다.

1. 코드 토큰을 적용하고 디자인 시스템 테스트를 통과시킨다.
2. 저장소 루트에서 `node <공통 디자인 시스템>/ds.mjs build packages/design-system/src`로 프로젝트 프리셋이 든 플러그인 코드를 만든다. 전용 부품·로고·아이콘 폴더는 `src/ds.json`에 적는다(공통 README 「프로젝트 설정」).
3. 공통 README 「Figma」 절대로 Figma 데스크톱에서 플러그인을 실행한다.

Figma 검수:

- [ ] 변수 이름·값이 tokens.css의 역할 이름·값과 1:1이다.
- [ ] Components 페이지에서 컴포넌트 3개를 골라 raw 색이 없는지(선택 시 변수 이름이 보이는지) 본다.
- [ ] Components 프레임을 Dark 모드로 바꿔도 깨지지 않는다.
- [ ] Figma가 코드와 다르면 Figma를 고치지 않고 플러그인을 다시 실행한다.
