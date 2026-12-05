---
name: nextstep-structure
description: 파일·workspace·패키지를 추가하거나 옮기고 import·의존 경계를 바꿀 때 적용한다.
---

# nextstep-structure

1. TECH_RULES.md의 책임 표와 변경 workspace의 AGENTS.md를 읽고 기존 책임에 배치할 수 있는지 먼저 판단한다.
2. 앱 간 참조, workspace 밖 상대경로, 다른 패키지 src 직접 참조를 만들지 않는다. package exports로만 소비한다.
3. 새 workspace는 `structure.config.mjs`의 그래프, TECH_RULES.md 책임 표, 해당 AGENTS.md를 같은 변경에서 함께 추가한다. docs/AI_AGENT_HARNESS.md에 역할·소유 범위 표가 있으면 그 표에도 등록한다.
4. 구조 검사와 영향받는 타입 검사를 실행한다. 검사가 잡지 못하는 의미 위반(간접 참조, 책임 혼합)은 리뷰에서 본다.
5. 실행 명령은 docs/DEVELOPMENT.md, 절차 설명은 docs/AI_AGENT_HARNESS.md가 소유하므로 새 workspace 안내를 다른 문서에 복사하지 않는다.
