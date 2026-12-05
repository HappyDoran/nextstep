---
title: 저장소 작업 규범
kind: rule
last_verified: 2026-12-06
---

# NextStep

취업·이직 준비자의 공고 추천·지원 관리 독립 서비스다. 운영자와 초대 사용자만 홈서버에서 비공개로 쓰며, 현재는 통합 범위 구현 단계다(2026-11-14).

이 문서는 저장소 규칙의 도구 중립 진입점이며 규칙 본문은 아래 소유 문서가 가진다. `CLAUDE.md`는 이 파일의 symlink이고 Claude skill·agent도 `.codex/` canonical 파일의 symlink다. 본문을 복사하지 않는다.

## 권위 순서 (충돌 시 위가 이긴다)

1. 실행 가능한 계약: 소스 코드, 스키마, 설정, 구조 검사, 테스트. 문서가 코드와 다르면 코드가 현재 사실이고 문서를 고친다.
2. `TECH_RULES.md`: 기술 선택, workspace 책임, 의존 경계, 신뢰 경계, 구현 금지.
3. 아래 문서 맵의 소유 문서.
4. 이 문서의 절대 금지와 작업 흐름.

요구는 기획 문서가 정하며 코드가 요구와 다르면 요구를 낮추지 않고 구현 차이로 보고한다. 계약을 바꾸면 코드와 소유 문서를 같은 변경에서 함께 바꾼다.

## 문서 맵 (사실 하나당 소유 문서 하나)

| 사실 | 소유 문서 | 갱신을 유발하는 변경 |
|---|---|---|
| 문제·단계 범위·요구사항 번호·완료 조건·남은 결정 | [기획서](docs/spec/기획서.md) | 범위·요구·완료 조건 변경, 결정 확정 |
| 기획서 버전별 기록 | [기획서 버전 기록](docs/spec/history/README.md) | 기획서를 고칠 때 버전을 올리고 같은 본문을 새 번호로 추가. 기록본은 고치지 않음 |
| 데이터 모델·작업·보호·로컬 LLM·확장 설계 | [기술 설계](docs/spec/기술설계.md) | 데이터 구조·작업 처리·보호 정책·마이그레이션 원칙 변경 |
| 요구사항 대비 현재 상태·백로그(P1 단계)·미결 결정 | [gap-analysis.md](docs/spec/gap-analysis.md) | 단계 착수·완료, 결정 확정 |
| 검증 결과·출처 조사 기록 | [검증 기록](docs/spec/검증기록.md) | 출처·모델·실제 흐름 검증 실행, 출처 조사 |
| 디자인 기초의 계층·이름·불변 규칙·사용법·브랜드 결정 | [디자인 기초](packages/design-system/README.md) | 토큰·컴포넌트·브랜드 변경 |
| 기술 선택·workspace 책임·의존 경계·신뢰 경계 | [TECH_RULES.md](TECH_RULES.md) | 의존성 추가·교체, workspace 추가, 금지 패턴 |
| 서비스 소개(사람이 먼저 읽는 개요·주요 기능·기술 스택) | [README.md](README.md) | 사용자에게 보이는 기능·기술 스택 변경 |
| 실행·검증 명령·환경 변수·현재 구현 범위 | [개발 가이드](docs/DEVELOPMENT.md) | script·명령·환경 변수·구현 범위 변경 |
| 다음 세션에 이어서 할 순서(상태는 상태 소유 문서) | [NEXT_SESSION.md](NEXT_SESSION.md) | 세션 종료 시 다음 할 일 변경 |
| 작업 지원 체계·검사 범위와 한계 | [AI_AGENT_HARNESS.md](docs/AI_AGENT_HARNESS.md) | 진입점·skill·역할·검사 흐름 변경 |
| 웹·서버·데스크톱·공통 패키지 지역 규칙 | 각 workspace의 AGENTS.md | 해당 workspace의 경계·함정 변경 |
| 구조적 결정의 이유와 검증 결과 | Git 커밋 본문 | 구조 규칙 도입, 예외 승인, 동작 변경 |

새 문서는 `nextstep-doc-policy`를 통과한 뒤에만 만들고 이 표에 한 줄 추가한다.

## 작업 유형별 필독

| 작업 | 시작 전 읽는 것 |
|---|---|
| 모든 코드 변경 | 기획서의 해당 범위·완료 조건, TECH_RULES.md, 변경 workspace의 AGENTS.md, `nextstep-testing` |
| 파일·workspace 배치, 의존 변경 | `nextstep-structure` |
| 문서·skill·agent 변경 | docs/AI_AGENT_HARNESS.md, `nextstep-doc-policy` |
| 범위 정리·변경, 아이디어를 요구로 옮기기 | docs/spec/기획서.md, docs/spec/기술설계.md, `nextstep-spec-discovery` |
| 기능 착수·완료, 다음 작업 선택 | docs/spec/gap-analysis.md, `nextstep-backlog` |
| 화면·공통 UI·토큰·Figma 라이브러리 변경 | packages/design-system/README.md, `nextstep-design-system` |
| 역할을 지정받은 작업 | `.codex/agents/nextstep-<역할>.md`, docs/AI_AGENT_HARNESS.md 역할 표 |
| 여러 역할로 나누는 작업 | `nextstep-parallel` |
| 완료 전 / 커밋·푸시 | `nextstep-review` / `nextstep-commit` |

## 절대 금지

- 검증하지 않은 결과를 통과로, 모의 데이터를 실제 연동으로 보고하지 않는다. 실행하지 못한 검증은 못 했다고 적는다.
- 비밀정보·원문·이력서·자격정보·개인 자료·로컬 DB를 커밋하거나 클라이언트 번들·로그·URL에 노출하지 않는다.
- 파일·브랜치 삭제, 이력 재작성(`push --force`, `reset --hard`), 원격 리소스 변경은 사용자 승인 없이 하지 않는다.
- 사실 하나당 소유 문서 하나를 유지한다. 빈 문서·TBD 자리 문서·과제용 프롬프트 기록·LLM_REPORT·LLM 활용 보고서를 만들지 않는다.
- 문서와 사용자 문구는 한국어로 쓴다. 코드 식별자·프레임워크 용어는 원문을 유지한다.
- 실제 지원·취소·메일 발송을 하지 않는다. 외부 지원은 사용자가 기본 브라우저에서 한다.
- 기존 개인 Notion·메일·키체인·개인별 예외를 복제하거나 무단 연결하지 않는다. 실제 계정은 동의한 시험 계정만 사용한다.
- 개인 상태·열람·공고 상태는 별도다. 사용자 격리·최소 근거·정정 재적용 방지·삭제 경합·멱등성을 처음부터 유지한다.
- 요구를 임의 축소하지 않는다.

## 작업 흐름

1. 작업 범위와 완료 조건을 확인한다.
   기능 작업은 docs/spec/gap-analysis.md의 가장 앞선 미완료 단계에서 시작하고 끝나면 상태를 갱신한다.
2. 변경 범위의 소유 문서만 읽고 실제 코드·스키마·설정·테스트로 현재 상태를 확인한다. 기획과 다르면 구현 차이로 보고한다.
3. 코드와 소유 문서를 함께 바꾸고 frontmatter의 `last_verified`를 갱신한다.
4. docs/DEVELOPMENT.md의 검증을 실행하고 `nextstep-review`를 적용한다.
5. 완료 보고와 커밋 본문에 실행한 검증과 실행하지 못한 검증을 구분해 적는다.
6. 세션을 끝낼 때 NEXT_SESSION.md에 다음 순서만 남기고 끝낸 항목은 지운다.
