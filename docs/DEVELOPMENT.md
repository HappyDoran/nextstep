---
title: 개발 가이드
kind: guide
last_verified: 2027-01-02
---

# 개발 가이드

현재 구현 범위, 설치와 실행, 환경과 데이터, 검증 명령을 소유한다. 서비스 소개는 [README](../README.md), 요구·완료 조건은 [서비스 기획서](spec/기획서.md), 데이터·작업·보호 설계는 [기술 설계](spec/기술설계.md), 기술 책임은 [TECH_RULES.md](../TECH_RULES.md), 작업 지원 체계는 [AI_AGENT_HARNESS.md](AI_AGENT_HARNESS.md)가 소유한다.

## 현재 구현 범위

기획 범위와의 차이(2026-11-14 개정 기준): AI는 각 사용자가 연결한 내 AI(데스크톱 앱이 그 기기의 Codex·Claude 계정으로 실행, 2026-11-26·28, 공고는 켠 경로마다 분석해 학습 표본으로 모음)를 먼저 쓰고 없거나 늦으면 서버의 로컬 LLM(Ollama qwen3:1.7b, Codex 결과 참고 문구 사용. 매주 Mac에서 학습한 공고 모델 `nextstep-posting`이 평가를 통과해 올라와 있으면 공고 조건 추출에 그 모델)이 공고·서류·메일 정보 추출을 하며, 추천 분류는 서버 규칙이 한다(메일은 아직 로컬만). 자동 수집 네 곳·직무 여섯 개는 구현했으나 백엔드·QA·점핏은 실제 추천 흐름 검증 전이고, 메일은 네이버(가입 시점부터 조회·매시간 조회·과거 범위 넓히기 구현, 정기 누락 확인은 보류)이고, 추천 고급 필터·좋아요/별로·제외 복구, 지원 건 잠금, 확인 요청 보류·회사별 묶음·연결 제안, 지원 현황 CSV 가져오기를 구현했으며 서버는 홈서버에서 돈다(배포는 아래 '설치와 실행'). 데스크톱 상주 앱(Electron)은 macOS 개발 실행과 설치용 앱(`NextStep.app`) 실행을 확인했고, Windows용 압축 파일은 만들었으나 Windows 실행은 아직 확인하지 않았다. 단계별 상태는 [백로그](spec/gap-analysis.md)가 소유한다.

pnpm/Turborepo 모노레포, 웹 개발 화면, API·SQLite 준비 확인, DB 버전 관리, 공통 계약·UI·토큰과 Storybook을 구성했다. 디자인 기초는 공통 디자인 시스템 코어(`packages/design-system/src/core`, 복사본·해시 검사)의 원시 값·의미 색상·타입·간격·radius·그림자·모션·공통 컴포넌트 위에 NextStep 브랜드(인디고)·분류 색·앱 틀을 더하며 Light/Dark를 카탈로그에서 볼 수 있다. 코어 갱신은 `node <공통 디자인 시스템>/ds.mjs sync packages/design-system/src` 후 이 저장소의 검증을 돌려 커밋한다(명령은 아래 '설치와 실행' 표). 구글 로그인(미등록 계정은 운영자 Discord로 초대 코드 요청 후 코드 입력, 이메일·비밀번호 로그인 없음)·로그아웃·계정 삭제·개인정보처리방침(`/privacy`), 지원 현황(직접 등록·검색·상태 필터·상세·상태/열람 수정과 변경 이력·삭제), 설정(계정·자동 갱신 ON/OFF 저장·연결 확인)이 웹에서 동작한다. 공고 열기는 기본 브라우저로 이동만 하고 지원 상태를 바꾸지 않는다. 서버 하나를 운영자와 초대 사용자가 쓰며, 공고는 갱신한 사용자 자료로만 저장한다.

이력서(필수)·경력기술서·포트폴리오(선택) 등록·버전 기록·삭제(끌어다 놓거나 고르면 바로 올림, 종류마다 최근 10개 버전을 남기고 사용 중 버전만 추천에 쓰며 이전 버전으로 되돌리거나 지움, PDF·MD·Notion ZIP을 모두 MD로 변환, 이미지 쪽은 글자 인식(OCR), 읽어 들인 내용 확인·수정, 추천에는 세 서류의 사용 중 버전을 합쳐 사용)와 프로필·필터(AI 초안은 확인 후 저장)를 다룬다. 추천 화면의 새로 가져오기는 서버 작업자가 네 출처(사람인·잡코리아·원티드 자동 수집, 점핏은 개발 직무만이며 사람인과 같은 공고는 한 번만 저장)에서 그 사용자의 공고를 모으고 로컬 AI로 조건을 추출하고 규칙으로 판정한 결과(기본·도전·미확인·제외와 근거)를 보여 주며, 공고 링크 한 건 판정·관심 없음·지원 현황 저장을 제공한다. 공고 원문은 저장하지 않는다. 실제 흐름은 OpenAI(gpt-5.5) 시기에 검증했고 로컬 AI로는 정답 사례만 쟀다([검증 기록](spec/검증기록.md)). 설정의 네이버 메일 연결은 로그인 검사 후 애플리케이션 비밀번호를 암호화(AES-256-GCM, 키는 DB 옆 `secret.key` 0600 또는 `NEXTSTEP_SECRET_KEY`)해 저장하고, 작업자가 편지함별 위치로 증분 조회해 채용 메일을 규칙으로 판정한다. 공고 링크로 식별되는 지원 건에만 자동 반영하고 최종 결과 충돌·모호는 확인 목록으로 보낸다. 대상을 식별하지 못한 메일은 보관하고, 로컬 AI로 회사·직무를 해석해 지원 건 생성·연결·확인 요청으로 넘긴다(실제 메일 609건으로 qwen3:4b·qwen3:1.7b 정확도 측정). 자동 갱신이 켜진 사용자는 서버가 한국 시간 매일 `NEXTSTEP_SCHEDULE_HOUR`(기본 21시) 이후 한 번 공고 갱신 작업을, 매시간 메일 확인 작업을 만든다. 단계별 진행 상태는 [백로그](spec/gap-analysis.md)가 소유한다. 앱·사용자 컴퓨터 종료 중 별도 서버 자동화와 배포·서명·패키징도 검증 대상에 남아 있다. 브랜드 색상은 디자인 기초 소유 문서를 따른다. 로그인 후 화면은 공통 틀(왼쪽 아이콘 메뉴·화면 머리·하단 상태바: 메일 마지막 확인과 공고 갱신 결과(처리 중에는 출처 진행·확인한 공고 수·남은 시간 어림), 실패 시 설정으로 안내)을 쓰고, 추천 화면은 마감 묶음(7일·2주·그 이후·상시·마감 미확인) 카드 줄과 상세 창으로, 지원 현황은 상태별·회사별 묶음(불합격은 처음에 접힘)·줄 안 상태 변경·상세 창·직접 등록과 CSV 창·등록 후 되돌리기로 바뀌었다. 확인 목록은 왼쪽 회사별 대기열·오른쪽 근거와 처리(처리 후 다음 항목으로 이동, 메일 전체 보기는 열 때만 메일함에서 읽고 저장하지 않음)로 바뀌었다. 설정은 어느 화면에서든 왼쪽 메뉴로 여는 창이고 창 왼쪽 구역 목록(일반·프로필·필터·서류·내 AI 연결·네이버 메일·자동 갱신·연결 상태·계정, `#settings`는 일반)으로 한 구역씩 보인다. 화면에는 AI 모델 이름이나 처리 방식을 적지 않는다. 일반 구역(이 기기 `localStorage`의 `nextstep:prefs`)은 시작 화면·글자 크기(첫 그리기 전 적용)·시간 표기·데스크톱 갱신 알림 조건과 소리(데스크톱 앱이 1분 조회 때 같은 창의 저장소에서 읽음)·이 기기 설정 초기화·웹 버전(빌드 커밋, 배포 스크립트가 `NEXTSTEP_BUILD`로 넘김)과 데스크톱 앱 버전을 다룬다. 보기 조건은 사용자별 키에 두고 로그아웃·계정 삭제 때 지운다. 추천이 없는 첫 화면은 시작 단계(이력서 → 프로필·필터 → 네이버 메일(선택))와 완료 여부를 보여 주고 이력서·프로필이 있어야 공고 가져오기를 누를 수 있다. 추천의 보기 조건(분류·출처·마감 임박·관심 없음·정렬)과 지원 현황의 묶음 방식·접은 묶음은 이 기기(`nextstep:view:*`)에 기억한다. 왼쪽 메뉴 맨 아래 계정 메뉴(이메일·설정·로그아웃), 창 제목의 확인 목록 대기 건수, 오프라인 안내, 없는 주소·화면 오류 안내가 있다. 주소 `#settings-<구역>`으로 바로 열리고(상태바 '연결 확인' → `#settings-status`), `/settings` 주소는 지원 현황 위에 창을 연다. 연결 상태 구역은 홈서버·DB와 공고·메일 분석 기능(정상·사용 불가)을 확인할 때마다 묻고, 네이버 메일과 공고 출처 네 곳은 마지막 실행 결과(받은 공고 수, 일부 실패·실패와 사유별 건수)를 보여 준다. 로그인 전 화면은 왼쪽 인디고 소개 면(로고)과 오른쪽 구글 로그인 버튼(G 마크)·개인정보처리방침으로 나뉜다. 로고(계단 마크)는 디자인 기초의 `LogoMark`·`Logo`로 왼쪽 메뉴·로그인 전 면·웹 아이콘(`app/icon.svg`)·데스크톱 앱과 메뉴 막대 아이콘에 쓴다. macOS 데스크톱 앱은 제목 막대 대신 화면 맨 위에 같은 색의 빈 띠를 남겨 창 단추를 두고, 그 띠를 끌어 창을 옮긴다. 테마는 운영체제의 밝게·어둡게 설정을 따른다.

## 설치와 실행

Node 24.22.1, pnpm 10.34.6을 사용한다. mise 사용 시 저장소 설정을 신뢰하고 실행한다.

```sh
mise trust
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm dev
```

이미 해당 도구가 PATH에 있으면 `mise exec --`를 생략한다. 설치 시 Git hooks가 연결된다. 글로벌 도구 설정은 바꾸지 않는다.

상시 운영은 홈서버(`doran-server`)에서 한다(2026-11-20부터). 접속 주소는 `https://doran-server.tail70f0b3.ts.net`(2026-12-07부터 Tailscale Funnel로 인터넷에 공개, `tailscale funnel`이 127.0.0.1:3100으로 전달. 이용은 구글 로그인과 초대 코드로만)이고, API·웹은 systemd 서비스 `nextstep-api`·`nextstep-web`(재부팅 후 자동 시작, 종료되면 재시작)로 `/srv/nextstep/app`에서 실행된다. 환경 변수는 `/srv/nextstep/nextstep.env`(0600), DB·`files/`·`secret.key`는 `/srv/nextstep/data/`에 있다. 로그는 서버에서 `journalctl -u nextstep-api`. 코드를 원격 저장소에 올린 뒤 Mac에서 배포한다.

```sh
sh scripts/after-push.sh   # 푸시 뒤 한 번에: 이 커밋 CI 통과 확인 → home-deploy → 서버 커밋·서비스·health 확인
sh scripts/home-deploy.sh  # 배포만: 받기·설치·서버/웹 빌드·node 복사·서비스 재시작
```

#### 서비스 전용 실행 계정 (홈서버, 한 번)

API·웹은 sudo·docker 권한이 없는 시스템 계정 `nextstep`으로 돈다. 코드 받기·빌드는 지금처럼 배포 계정(`kirin2211`)이 하고, `nextstep`은 `/srv/nextstep/app`을 읽기만 하며 `/srv/nextstep/data`(DB·`files/`·`secret.key`)만 쓴다. 환경 파일 `/srv/nextstep/nextstep.env`는 systemd가 root로 읽으므로 소유자를 바꾸지 않는다. node는 배포 계정 홈의 mise에 있어 `nextstep`이 읽지 못하므로 `home-deploy.sh`가 저장소가 정한 node를 `/srv/nextstep/bin/node`에 복사한다. 아래는 sudo가 필요하므로 사람이 서버에서 실행한다.

```sh
# 0) 새 node 위치를 만든다: 배포 계정이 쓸 폴더를 준비하고, 이 변경을 push한 뒤 Mac에서 sh scripts/home-deploy.sh 한 번(/srv/nextstep/bin/node 생성)
sudo install -d -o kirin2211 -m 755 /srv/nextstep/bin
# 1) 계정과 데이터 소유자. 환경 파일의 DB 경로는 비어 있거나 절대 경로여야 한다(값이 있으면 drop-in보다 우선)
sudo grep NEXTSTEP_DB_PATH /srv/nextstep/nextstep.env   # 출력 없음 또는 =/srv/nextstep/data/nextstep.sqlite 이어야 함. 상대 경로면 먼저 고친다
sudo useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin nextstep
sudo systemctl stop nextstep-api nextstep-web
sudo chown -R nextstep:nextstep /srv/nextstep/data
sudo chmod 700 /srv/nextstep/data
# 운영자 Mac의 pnpm distill은 배포 계정으로 학습 표본을 읽기 전용으로 받으므로 인자까지 고정한 이 명령만 실행 계정으로 허용한다(질의는 표준 입력. 끝에 *를 붙이면 -init 같은 인자로 -safe 전에 명령을 돌릴 수 있다). 읽기 SQL은 막지 않으므로 배포 계정은 운영 DB를 읽을 수 있다
echo 'kirin2211 ALL=(nextstep) NOPASSWD: /usr/bin/sqlite3 -readonly -json -safe /srv/nextstep/data/nextstep.sqlite' | sudo tee /etc/sudoers.d/nextstep-distill && sudo chmod 440 /etc/sudoers.d/nextstep-distill && sudo visudo -cf /etc/sudoers.d/nextstep-distill
# 2) 실행 계정·명령을 바꾸는 drop-in(기존 격리 drop-in은 그대로 둔다)
sudo mkdir -p /etc/systemd/system/nextstep-api.service.d /etc/systemd/system/nextstep-web.service.d
printf '[Service]\nUser=nextstep\nGroup=nextstep\nEnvironment=NEXTSTEP_DB_PATH=/srv/nextstep/data/nextstep.sqlite\nWorkingDirectory=/srv/nextstep/app/apps/server\nExecStart=\nExecStart=/srv/nextstep/bin/node dist/main.js\n' | sudo tee /etc/systemd/system/nextstep-api.service.d/20-user.conf
printf '[Service]\nUser=nextstep\nGroup=nextstep\nEnvironment=NEXT_TELEMETRY_DISABLED=1\nWorkingDirectory=/srv/nextstep/app/apps/web\nExecStart=\nExecStart=/srv/nextstep/bin/node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3100\n' | sudo tee /etc/systemd/system/nextstep-web.service.d/20-user.conf
sudo systemctl daemon-reload
sudo systemctl start nextstep-api nextstep-web
# 3) 확인: 두 서비스 사용자 nextstep, health 정상, 계정에 sudo·docker 그룹 없음
systemctl show -p User,MainPID nextstep-api nextstep-web   # 둘 다 User=nextstep, MainPID가 0이 아니어야 함
curl -fsS 127.0.0.1:4100/health && id nextstep
journalctl -u nextstep-web -u nextstep-api --since -10min | grep -i EACCES   # 출력이 없어야 함
```

`/srv/nextstep/app`은 다른 사용자가 읽을 수 있어야 한다(기본 umask 022면 그대로 된다. 아니면 `chmod -R o+rX /srv/nextstep/app /srv/nextstep/bin`). 3단계의 `EACCES` 확인에 `.next/cache`가 나오면 소유자를 바꾸지 말고 보고한다(빌드가 배포 계정으로 `.next/cache`에 쓰므로 넘기면 다음 배포가 멈춘다. 지금 화면은 이미지 최적화를 쓰지 않는다). 배포 계정의 재시작 권한(`sudo -n systemctl restart nextstep-api|nextstep-web`)은 바뀌지 않는다. 공통 백업은 root로 돌아 소유자와 상관없지만, 백업에서 되살린 파일은 root 소유가 되므로 복구 뒤 `sudo chown -R nextstep:nextstep /srv/nextstep/data`를 실행한다(기술 설계의 복구 절차). API drop-in은 `node dist/main.js`를 직접 실행해 `apps/server/.env.local`을 읽지 않으므로 서버 설정값은 모두 `/srv/nextstep/nextstep.env`에 둔다. API drop-in의 DB 경로는 환경 파일에 `NEXTSTEP_DB_PATH`가 없을 때만 쓰인다(systemd에서 `EnvironmentFile=` 값이 `Environment=`보다 우선). 환경 파일에 상대 경로가 있으면 작업 폴더 `apps/server` 아래에 빈 새 DB와 새 `secret.key`가 생기므로 1단계 확인을 건너뛰지 않는다. 전환 뒤 배포 계정은 data를 읽지 못하므로 예비 초대 코드 발급처럼 운영 DB를 여는 명령은 실행 계정으로 돌린다: `cd /srv/nextstep/app/apps/server && sudo -u nextstep env NEXTSTEP_DB_PATH=/srv/nextstep/data/nextstep.sqlite /srv/nextstep/bin/node dist/invite.js`.

이미 전환한 서버의 갱신: 이 절의 줄이 바뀌면(예: sqlite3 sudoers 줄, 웹 drop-in에 `NEXT_TELEMETRY_DISABLED=1` 추가) 다시 깔리지 않으므로 사람이 서버에서 바뀐 줄만 다시 실행한다. 운영자 Mac의 예약 `distill`은 병합된 코드로 돌고 `sudo -n`은 명령이 sudoers 줄과 정확히 같아야 통과하므로, 옮기는 동안은 옛 줄과 새 줄을 함께 둔다. 순서: ① sudoers에 새 줄을 더한다(옛 줄 유지): `echo 'kirin2211 ALL=(nextstep) NOPASSWD: /usr/bin/sqlite3 -readonly -json -safe /srv/nextstep/data/nextstep.sqlite' | sudo tee -a /etc/sudoers.d/nextstep-distill && sudo visudo -cf /etc/sudoers.d/nextstep-distill` ② 2단계의 웹 `printf … | sudo tee …/nextstep-web.service.d/20-user.conf` 줄 ③ `sudo systemctl daemon-reload && sudo systemctl restart nextstep-web` ④ 병합·배포(`sh scripts/after-push.sh`) ⑤ 배포가 끝나면 1단계의 sudoers 줄(`sudo tee`, 덮어쓰기)을 다시 실행해 옛 줄을 지운다. 옛 줄이 `… nextstep.sqlite *`로 끝나면 ⑤까지 그 구멍이 남으므로 미루지 않는다.

되돌리기: `sudo systemctl stop nextstep-api nextstep-web && sudo rm /etc/systemd/system/nextstep-api.service.d/20-user.conf /etc/systemd/system/nextstep-web.service.d/20-user.conf && sudo systemctl daemon-reload && sudo chown -R kirin2211:kirin2211 /srv/nextstep/data && sudo rm -f /etc/sudoers.d/nextstep-distill && sudo systemctl start nextstep-api nextstep-web`. 계정은 남겨도 되고 지우려면 `sudo userdel nextstep`.

홈서버를 쓸 수 없을 때만 Mac에서 launchd로 띄운다(`pnpm build` 후 `sh scripts/mac-service.sh install`, `restart`·`uninstall`, 로그 `~/Library/Logs/nextstep/`). 홈서버와 동시에 켜면 예약 처리가 두 곳에서 돌므로 함께 쓰지 않는다.

로컬 AI(Ollama, 폴백)를 쓰려면 `brew install ollama && brew services start ollama && ollama pull qwen3:1.7b`(Ubuntu는 Ollama 설치 스크립트). 서버는 외부 AI를 호출하지 않는다. 내 AI 연결을 쓰려면 사용자 기기에서 `npm install -g @openai/codex && codex login`(Codex) 또는 Claude Code 설치·로그인(Claude, macOS만, `claude auth status`로 확인)을 한 번 하고 데스크톱 앱을 켜 둔다(설정 → 내 AI 연결에서 상태 확인). 실행기는 앱이 1분마다 서버를 볼 때 분석할 일을 받아 처리한다.

서류의 이미지 쪽 글자 인식(OCR)은 시스템 도구를 쓴다. 없으면 OCR 없이 글자 없는 쪽만 경고한다. macOS: `brew install poppler tesseract tesseract-lang`, Ubuntu: `sudo apt install poppler-utils tesseract-ocr tesseract-ocr-kor`.

| 명령 | 동작 |
|---|---|
| `pnpm dev` | API 127.0.0.1:4100, 웹 127.0.0.1:3100 동시 실행 |
| `pnpm dev:desktop` | 데스크톱 상주 앱(Electron) 실행. 웹·API는 먼저 실행. 창은 웹을 그대로 열고, 창을 닫아도 macOS 메뉴 막대·Windows 알림 영역 아이콘으로 남아 1분마다 마지막 공고 갱신을 확인해 끝나면 OS 알림. 종료는 아이콘 메뉴의 'NextStep 종료'. 설치용 패키지는 만들지 않음 |
| `pnpm --filter @nextstep/desktop dist:mac` | 설치용 macOS 앱을 `apps/desktop/release/mac-arm64/NextStep.app`으로 만듦(서명 없음, 응용 프로그램 폴더에 복사해 사용). 처음 열 때 macOS가 확인되지 않은 개발자 경고를 내면 Finder에서 우클릭 → 열기 |
| `pnpm --filter @nextstep/desktop dist:win` | Windows x64용 압축 파일 `apps/desktop/release/NextStep-win-x64.zip`(서명·설치 프로그램 없음, 압축을 풀고 `NextStep.exe` 실행). Mac에서도 빌드됨 |
| `pnpm storybook` | 공통 UI 카탈로그 127.0.0.1:6006 실행 |
| `node <공통 디자인 시스템>/ds.mjs sync packages/design-system/src` | 공통 디자인 시스템 코어를 `src/core`로 받음(공통 디자인 시스템 저장소가 이 기기에 있어야 함). 받은 뒤 아래 검증을 돌려 이 저장소에 커밋 |
| `node <공통 디자인 시스템>/ds.mjs check packages/design-system/src` | 받은 코어 검사와 최신 코어보다 뒤처졌는지 확인 |
| `node <공통 디자인 시스템>/ds.mjs build packages/design-system/src` | 공통 Figma 플러그인에 NextStep 프리셋(`src/ds.json`, `figma/`)을 넣어 생성. Figma 사용은 `packages/design-system/README.md` |
| `pnpm build` | 계약·UI·Storybook·서버·웹·데스크톱 main 컴파일 |
| `pnpm --filter @nextstep/server start` | 빌드된 API 실행 |
| `pnpm --filter @nextstep/web start` | 빌드된 웹 실행 |
| `pnpm --filter @nextstep/server verify:jobkorea` | 잡코리아 여섯 직무 공개 공고 소량 조회(직무당 목록 1회·상세 3건, 요청 간 2.5초). 원문 없이 추출 결과·실패 구분만 출력. 공고 검증 명령은 403·429를 받은 호스트에는 다시 요청하지 않음 |
| `pnpm --filter @nextstep/server invite` | 운영자용 초대 코드 발급(누구나 한 번 쓰는 코드, 14일 유효). 서버와 같은 DB에 코드 해시만 저장하고 코드는 이 출력에서만 보임. 보통은 미등록 계정이 구글 로그인하면 그 계정 전용 코드가 Discord로 오므로 이 명령은 예비용. 홈서버에서 전용 계정으로 전환한 뒤에는 `cd /srv/nextstep/app/apps/server && sudo -u nextstep env NEXTSTEP_DB_PATH=/srv/nextstep/data/nextstep.sqlite /srv/nextstep/bin/node dist/invite.js` |
| `EVAL_PROVIDER=local\|codex\|claude pnpm --filter @nextstep/server eval:extract` | 실제 공고 평가 세트(커밋하지 않는 `apps/server/.data/eval/postings.json`)로 공고 직무 분류 정확도를 경로별(로컬 Ollama / 이 기기 Codex / 이 기기 Claude)로 재고, 제목 보정 전후를 비교. 결과 전체는 `result-<경로>.json`. 정답은 저장된 Codex·Claude 결과가 직무를 같게 본 공고만 쓰므로 codex·claude를 먼저 돌린다 |
| `pnpm distill [--scheduled\|--force\|--no-deploy\|--from-eval]` | 로컬 공고 모델 학습(운영자 Mac 전용): 홈서버 학습 표본을 읽기 전용으로 받아 Codex·Claude가 직무를 같게 본 공고로 Qwen3 1.7B를 학습·평가하고, 지금 모델보다 나으면 홈서버 `nextstep-posting`으로 바꾼 뒤 Discord로 알림. 자료가 모자라면 건너뜀. `--from-eval --force`는 평가 세트로 파이프라인 시험(평가 세트가 학습 최소 100건보다 적어 `--force` 필요)(홈서버에 올리지 않고 state.json·runs/·Discord에 남기지 않음). 준비는 아래 '로컬 모델 학습' |
| `sh scripts/distill-schedule.sh install\|uninstall\|status` | 이 Mac launchd에 예약 하나(`com.nextstep.distill`, 매일 01:55 = Mac 깨우는 시각, 로그인 때는 돌지 않음)를 등록: 08시 전이면 `caffeinate -i`로 `distill --scheduled`(지난 실행 6일 뒤에만 학습, 기록 `apps/server/.data/distill/distill.log`). 학습용 공고 모으기·분석은 홈서버 갱신과 실행기가 한다(`NEXTSTEP_TRAINING_EMAIL`) |
| `pnpm --filter @nextstep/server eval:recommend` | 정답 사례(합성)의 공고 조건·지원자 사실을 로컬 AI로 추출하고 규칙으로 분류해 직무별 일치율·주입 사례·오판 근거를 출력(조정용 74건, `EVAL_SET=holdout`이면 검증용 20건) |
| `pnpm --filter @nextstep/server build && node --env-file-if-exists=apps/server/.env.local apps/server/tests/prompts/mail-eval.mjs` | 메일 해석 지시문을 합성 정답 사례(`tests/prompts/mail-cases.json`)에 로컬 AI로 돌려 공고 제목·회사가 메일에 적힌 그대로(서버 대조와 같은 정규화) 나오는지 건수로 출력. 공고 제목은 서버 공고 대조 기준(공고 쪽만 앞 [팀명]·끝 괄호를 떼고 비교) 건수도 함께 출력 |
| `pnpm --filter @nextstep/server build && node --env-file-if-exists=apps/server/.env.local apps/server/tests/prompts/ocr-eval.mjs [모델]` | 이미지 본문 조건 추출을 합성 정답 사례(`tests/prompts/ocr-cases.json`)에 로컬 AI로 돌려 원문·글자 인식 글(잡음 줄 빼기 전후)의 필수·우대 조건 일치 건수를 비교 |
| `pnpm --filter @nextstep/server verify:saramin` | 사람인 여섯 직무 공개 검색 목록 1회·상세 3건 조회(요청 간 2.5초). 원문 없이 추출 결과·본문 길이·실패 구분만 출력 |
| `pnpm --filter @nextstep/server verify:wanted` | 원티드 여섯 직무 공개 목록·상세 각 3건 조회 |
| `pnpm --filter @nextstep/server verify:jumpit` | 점핏 개발 직무(프론트엔드·앱 개발·백엔드·QA) 공개 목록·상세 각 3건 조회. 원문 없이 추출 결과·본문 길이·실패만 출력 |
| `pnpm --filter @nextstep/server verify:recommend-flow [--all-families] [링크…]` | 임시 DB·합성 이력서로 실제 출처 수집과 로컬 AI 조건·지원자 추출, 규칙 분류를 한 번 실행하고 공개 공고 제목·분류·근거 요약만 출력 후 삭제. `--all-families`는 여섯 직무 전체. 출처 요청 발생 |
| `pnpm --filter @nextstep/server verify:mail-sync [-- --ai]` | 임시 DB·임시 사용자로 실제 네이버 증분 동기화를 3회(`--ai`면 로컬 AI 해석 포함 1회) 실행해 건수·분류 분포·중복 수만 출력하고 임시 DB를 삭제. `NAVER_IMAP_USER`·`NAVER_IMAP_PASSWORD` 필요 |
| `pnpm --filter @nextstep/server verify:naver` | 네이버 IMAP 읽기 전용(EXAMINE) 조회. 제목·주소·본문 없이 편지함별 위치·건수·출처 도메인과 알림 메일의 공고 링크 확보 건수 집계만 출력. 원티드 추적 링크는 최대 5건 리다이렉트 위치만 확인 |


최초 실행 전에 포트가 비어 있는지 확인한다. 다른 서비스의 프로세스를 종료하지 않는다. API·웹 포트를 바꾸는 경우 관련 URL을 함께 맞춘다. Next CLI 포트는 해당 workspace 명령의 `--port`를 수정하거나 CLI로 별도 지정한다.

### 로컬 모델 학습 준비 (운영자 Mac, 한 번)

Apple Silicon Mac에서만 돈다. 모두 커밋하지 않는 `apps/server/.data/distill/` 아래에 둔다.

```sh
cd apps/server
python3 -m venv .data/distill/venv
.data/distill/venv/bin/pip install mlx-lm torch "transformers>=4.50" sentencepiece protobuf
git clone --depth 1 https://github.com/ggml-org/llama.cpp.git .data/distill/llama.cpp
.data/distill/venv/bin/pip install -e .data/distill/llama.cpp/gguf-py
brew install llama.cpp          # llama-quantize
.data/distill/venv/bin/hf download Qwen/Qwen3-1.7B
```

Mac Ollama(`ollama serve`)에 `qwen3:1.7b`가 있어야 하고, `ssh doran-server`가 비밀번호 없이 되어야 한다. 학습한 모델을 되돌리려면 `ssh doran-server ollama rm nextstep-posting`(서버는 10분 안에 기본 모델로 돌아감).

## 환경과 데이터

실제 값은 셸 환경 또는 무시된 환경 파일에 설정한다. 웹은 Next.js 환경 파일을, 서버의 `--env-file-if-exists`가 붙은 스크립트(`dev`·`start`·`invite`·`eval:*`·`verify:mail-sync`·`verify:recommend-flow`)는 `apps/server/.env.local`(Node `--env-file-if-exists`, 셸 값이 우선)을 읽는다. [.env.example](../.env.example)은 키 설명용이며 계정 비밀정보를 담지 않는다.

| 변수 | 소비자 | 기본값 / 의미 |
|---|---|---|
| NEXTSTEP_API_PORT | 서버 | 4100(1~65535). 값이 있는데 빈 값·소수·부호·앞자리 0·16진수·범위 밖이면 서버가 시작하지 않음 |
| NEXTSTEP_DB_PATH | 서버 | 서버 실행 cwd의 `.data/nextstep.sqlite`. 공유하려면 절대 경로 지정 |
| NEXTSTEP_API_URL | 웹 서버 route | http://127.0.0.1:4100. 브라우저로 전달하지 않음 |
| NEXTSTEP_WEB_URL | 구글 로그인 리디렉션 주소(`/api/auth/google/callback`)·데스크톱 앱이 여는 주소 | 개발 기본 http://127.0.0.1:3100. 홈서버에서는 공개 HTTPS 주소(Tailscale Funnel)로 지정. 데스크톱 앱은 원격이면 HTTPS만 허용하고, 환경 변수가 없으면 앱 사용자 데이터 폴더의 `settings.json`의 `webUrl`을 읽음(macOS 설치 앱은 `~/Library/Application Support/NextStep/`, `pnpm dev:desktop`은 `~/Library/Application Support/@nextstep/desktop/`로 서로 다름. 둘 다 없으면 설치 앱은 홈서버 주소 `https://doran-server.tail70f0b3.ts.net`, 개발 실행은 개발 기본 주소를 엶. 연결하지 못하면 인터넷 연결 확인 안내 창을 띄움) |
| NEXTSTEP_GOOGLE_CLIENT_ID·NEXTSTEP_GOOGLE_CLIENT_SECRET | 서버 | 구글 OAuth 웹 클라이언트 ID·비밀값(없으면 로그인 불가 안내). 승인된 리디렉션 URI는 `NEXTSTEP_WEB_URL/api/auth/google/callback`. 비밀값은 홈서버 `nextstep.env`(권한 600)에만 둠 |
| NEXTSTEP_DISCORD_WEBHOOK_URL | 서버 | 미등록 계정의 초대 코드 요청 알림(구글 이메일·그 계정 전용 코드)을 보낼 Discord 웹훅. 없으면 요청을 보내지 못했다고 안내. 홈서버는 `#nextstep` 웹훅을 `nextstep.env`에 둠 |
| NEXTSTEP_AUTH_RATE_LIMIT·NEXTSTEP_AUTH_RATE_WINDOW_SEC | 서버 | 30번·600초. 공개 로그인 경로(`/auth/google/start`·`/auth/google/callback`·`/auth/desktop/exchange`·`/auth/invite`)를 접속 주소별로 합산해 창(초) 안에서 이 횟수를 넘으면 429(`Retry-After`). 브라우저가 여는 GET(구글 로그인 시작·콜백)은 429 대신 로그인 오류 화면(`/?login_error=failed`)으로 보냄. 접속 주소는 웹 route가 넘긴 `X-Forwarded-For`의 오른쪽부터 loopback이 아닌 첫 값, 없으면 직접 접속 주소. 그 결과도 loopback이면 세지 않고 경고를 한 번 남김(모든 사용자가 한 주소로 묶이는 것 방지). 메모리에 세며(주소 10,000개까지, 넘으면 오래된 것부터 지움) 서버를 다시 띄우면 초기화. 테스트·e2e는 크게 둠 |
| NEXTSTEP_INVITE_NOTIFY_LIMIT | 서버 | 10. 초대 코드 요청 Discord 알림을 서버 전체에서 1시간에 보낼 최대 건수(0이면 보내지 않음). 넘으면 요청을 만들지 않아 화면에 요청을 보내지 못했다고 나오고 다음 로그인에서 다시 시도. 보내지 못한 알림은 세지 않음. 서버 전체 한도라 검증된 구글 계정을 여럿 만든 사람이 소진하면 그 시간 동안 새 가입 요청이 막힘(운영자 명령 초대 코드는 그대로 쓸 수 있음) |
| NEXTSTEP_GOOGLE_AUTH_URL·NEXTSTEP_GOOGLE_TOKEN_URL | 서버(테스트용) | 구글 인가·토큰 주소. e2e·서버 테스트만 모의 서버(`apps/server/tests/fake-google.mjs`, Discord 웹훅도 흉내)로 바꿈 |
| NEXTSTEP_SECURE_COOKIE | 서버 | `1`이면 세션 쿠키에 Secure 지정. HTTPS 배포에서 필수, 로컬 HTTP 개발은 미지정 |
| NEXTSTEP_OLLAMA_URL·NEXTSTEP_OLLAMA_MODEL | 서버·평가·검증 명령 | 로컬 Ollama 주소 http://127.0.0.1:11434, 모델 qwen3:1.7b |
| NEXTSTEP_AI_FAKE·NEXTSTEP_AI_CACHE_DIR | 서버(개발용, 운영에서 켜지 않음) | 개발 시간 절감. `NEXTSTEP_AI_FAKE=1`은 로컬 AI 대신 스키마에 맞는 고정 응답(화면·흐름 개발), `NEXTSTEP_AI_CACHE_DIR`(예: `.data/ai-cache`)은 같은 모델·지시·입력의 응답을 파일(0600)로 재사용. 판정은 규칙이라 상한이 없다. 캐시에는 추출 결과(회사명 등)가 남으므로 개발 중에만 쓰고 필요 없으면 폴더를 지운다 |
| NEXTSTEP_SCHEDULE_HOUR | 서버 | 21. 한국 시간 기준 예약 실행 시작 시각(0~23). 값이 있는데 빈 값·소수·부호·앞자리 0·16진수·범위 밖이면 서버가 시작하지 않음 |
| NEXTSTEP_TRAINING_EMAIL | 서버 | 없음. 학습용 공고를 모아 그 계정 실행기에 분석을 맡길 운영자 계정 이메일(하루 한 번, 경로마다 140건). 없으면 모으지 않음 |
| NEXTSTEP_SECRET_KEY | 서버 | 선택. base64 32바이트 연결 비밀정보 암호화 키. 없으면 DB 옆 `secret.key`를 만들어 씀 |
| NAVER_IMAP_USER·NAVER_IMAP_PASSWORD | `verify:naver` | 동의한 계정의 주소·앱 비밀번호. 실행 셸에서만 지정하고 파일·로그에 남기지 않음 |

DB에는 서비스 메타데이터·계정(이메일·구글 sub, 비밀번호 없음)·초대 코드 해시(요청한 구글 계정 전용 여부)·세션 토큰 해시·코드 입력 대기 토큰 해시(14일)·데스크톱 로그인 1회용 코드 해시(2분)·지원 건·이력서 추출 본문·프로필을 저장한다. 이력서 원본은 DB 옆 `files/<사용자 ID>/`(디렉터리 0700, 파일 0600)에 버전마다 두고, 10개를 넘긴 오래된 버전·버전 삭제·서류 삭제·계정 삭제 시 지운다. 파일 DB는 Git에서 제외하며 파일 권한은 0600, 새 디렉터리는 0700으로 생성한다. Node 내장 SQLite 사용 시 실험적 경고가 표시될 수 있다. private 파일·자격정보 보관 체계를 구현하기 전에는 실제 메일이나 이력서를 투입하지 않는다.

## 검증

```sh
pnpm check
pnpm exec playwright install chromium
pnpm test:e2e
```

| 명령 | 검증 범위 |
|---|---|
| `pnpm structure:check` | 의존 그래프·import 경계·symlink·규범 문서·skill·agent frontmatter·문서 상대 링크(기획서 기록본 제외)·기획서 버전과 최신 기록본 일치·금지 파일 추적 |
| `pnpm lint` | 전체 JS·TS·React ESLint, 경고도 실패 |
| `pnpm typecheck` | workspace·Storybook 설정·브라우저 테스트·Next route 타입 |
| `pnpm test:harness` | 구조 검사 자체의 위반 탐지 회귀 |
| `pnpm test` | harness·공통 계약·파일 DB/API·두 계정 격리·이력서 등록/실패 시 기존 유지/버전 기록(최근 10개·사용 중 바꾸기·사용 중 버전 삭제 거부·다른 사용자 차단·DB 버전 19 기존 서류 유지)/삭제/파일 권한/글자 없는 쪽 경고 저장·프로필 검증·로컬 AI(Ollama) 요청 형식·한 번 재질의·모델 미설치/연결 실패 구분·응답 캐시(로컬 모의 서버)·DB 버전 15 OpenAI 키 표 삭제·지원 현황 CSV 가져오기(중복·형식 오류·확인 요청 재연결·사용자 격리)·확인 요청 회사·연결 제안·메일 추천 영역 제외·제목에서 회사 읽기·회사명 오인식 대조·메일 규칙 판정·연결 검사·비밀번호 암호화 저장·증분 위치·중복 방지·상태 역행 방지·최종 결과 충돌·확인 목록 처리·연결 해제·AI 해석 분기(가짜 메일 소스·모의 AI)·예약 실행 조건·하루 한 번·OFF 정리·결과 표시·작업 중 계정 삭제 경합·30일 보관 기한 정리·수집·추천 작업(가짜 출처·AI로 세 출처 수집, 사용자별 공고 저장·비공유, 원문 미저장, 중복 작업 합치기, 같은 기준 재판정 생략, 링크 공고 사용자 전용, 재시작 복구)·초대 1회 사용/만료·세션 만료·로그인 실패 제한·계정 삭제 후 재생성 차단·이력서 추출(합성 텍스트·일부 이미지 쪽·암호화·스캔·손상 PDF와 MD)·잡코리아·사람인 상세 구조 해석(합성 HTML)·메일 알림 공고 링크 추출·추천 정답 사례 구조·DB 버전 10 공용 공고 정리·차단 호스트 재요청 중단·원티드/점핏 상세 해석(합성)·데스크톱 앱 주소·외부 링크 정책과 갱신 알림 판단(한 번만, 끝난 작업만, 실패 구분)·마지막 갱신 조회(`/jobs/latest`, 사용자별)·메일 전체 보기(`/reviews/:id/body`, 본인 것만·저장 안 함·no-store)·연결 상태(`/settings/connections`, 출처별 일부 실패·AI 연결 실패·사용자별)·출처 요청 연결 끊김 한 번 재시도·갱신 진행 기록(끝낸 출처 묶음 수·남은 시간)·토큰 참조/색상 대비 |
| `pnpm build` | 실제 빌드·Storybook 정적 출력 |
| `pnpm test:e2e` | 빌드된 로컬 웹·API 실행, Chromium에서 서버 준비(health)·로그인 전 화면의 구글 버튼만 표시, 모의 구글 로그인·Discord로 미등록 계정 코드 요청·잘못된 코드·다시 열어도 입력 화면·받은 코드로 가입·재로그인·계정 메뉴 로그아웃·삭제 확인 창 취소(취소에 초점, Esc)·삭제 후 다시 미등록·다른 구글 계정 전환·처음으로·운영자 명령 코드 가입·비밀번호 로그인 경로 없음·개인정보처리방침, 교차 출처 변경 요청 거부, 지원 건 등록 창·검색·필터·공고 열기 후 상태 불변·상세 창 수정 이력·줄 안 상태 변경·불합격 묶음 접힘·재접속 유지·펼친 묶음 기억·목록 오류 재시도. 이력서 등록·새 버전 올리기와 이전 버전 되돌리기·암호화 PDF 실패 시 유지·프로필 저장 유지·초안 실패 안내·화면에 모델 이름 없음, 갱신 작업 실패 사유 표시(실제 작업자), 링크 판정 창의 링크 오류, 추천 줄을 눌러 여는 상세 창의 표시 규칙·지원 현황 저장·제외 복구(추천 응답은 모의). 임시 DB와 닿지 않는 Ollama 주소로 서버를 띄워 개발 DB·실제 AI와 분리. 한 번에 하나씩 실행 |

브라우저 테스트는 3100·4100을 독점하며 기존 서버를 재사용하지 않는다. 먼저 `pnpm build`를 완료한다. E2E의 503 응답은 오류 표시 검증을 위한 모의 실패다. DB 영속성 테스트는 임시 파일을 사용하고 종료 후 지운다. 실제 외부 연동을 검증하지 않는다.

CI는 설치·전체 검사·Chromium E2E를 수행한다. CI 성공과 브랜치 보호 설정은 별개다. 의존성 감시(`.github/workflows/audit.yml`)는 매주 월요일과 `pnpm-lock.yaml`이 바뀐 푸시마다 `pnpm audit --prod --audit-level=high`를 돌리고, 실패하면 GitHub가 알린다(예약 실행 실패는 cron 줄을 마지막으로 고친 사람에게 간다, 로컬에서도 같은 명령으로 확인).

## 다음 작업

다음 착수 단계와 막는 결정은 [백로그](spec/gap-analysis.md)를 따른다. 개인 Notion·메일·키체인·기존 Chrome 로그인 세션을 재사용하지 않는다.

기술 책임은 [TECH_RULES.md](../TECH_RULES.md), 작업 규칙은 [AGENTS.md](../AGENTS.md), 지원 체계와 검사 한계는 [AI_AGENT_HARNESS.md](AI_AGENT_HARNESS.md)를 따른다.
