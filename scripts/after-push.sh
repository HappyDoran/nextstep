#!/bin/sh
# 푸시한 뒤 할 일: 이 커밋의 CI 통과 확인 → 홈서버 배포 → 배포 확인(커밋·서비스·health).
# 사용: sh scripts/after-push.sh   (홈서버에 닿는 Mac에서. Tailscale 연결과 ~/.ssh/config의 doran-server, gh 로그인이 필요)
set -eu
cd "$(dirname "$0")/.."

say() { printf '\n== %s\n' "$1"; }
fail() { printf '중단: %s\n' "$1" >&2; exit 1; }

say '1/4 푸시 상태'
[ -z "$(git status --porcelain)" ] || fail '커밋하지 않은 변경이 있습니다.'
git fetch -q origin main
head=$(git rev-parse HEAD)
[ "$head" = "$(git rev-parse origin/main)" ] || fail 'HEAD가 origin/main과 다릅니다. 먼저 git push 하세요.'
echo "커밋 $(git log --oneline -1)"

say '2/4 CI(검증) 결과'
command -v gh >/dev/null || fail 'gh가 없습니다.'
run=''
for _ in 1 2 3 4 5 6; do # 푸시 직후에는 실행이 아직 안 잡힐 수 있다
  run=$(gh run list --commit "$head" --workflow 검증 --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  [ -n "$run" ] && break
  sleep 10
done
[ -n "$run" ] || fail '이 커밋의 CI 실행을 찾지 못했습니다.'
gh run watch "$run" --exit-status >/dev/null || fail "CI 실패: gh run view $run --log-failed"
echo 'CI 통과'

say '3/4 홈서버 배포'
ssh -o BatchMode=yes -o ConnectTimeout=5 doran-server true 2>/dev/null || fail 'doran-server에 접속하지 못합니다(Tailscale 연결·~/.ssh/config 확인).'
sh scripts/home-deploy.sh

say '4/4 배포 확인'
short=$(git rev-parse --short HEAD)
# 서비스 재시작 직후 API가 뜰 때까지 잠시 기다린다.
ssh doran-server "set -eu
cd /srv/nextstep/app
[ \"\$(git rev-parse --short HEAD)\" = '$short' ] || { echo '서버 커밋이 $short 가 아님'; exit 1; }
systemctl is-active --quiet nextstep-api nextstep-web || { systemctl --no-pager status nextstep-api nextstep-web | tail -20; exit 1; }
for i in 1 2 3 4 5 6 7 8 9 10; do curl -fsS 127.0.0.1:4100/health && exit 0; sleep 3; done
echo 'health 응답 없음: journalctl -u nextstep-api -n 50'; exit 1" || fail '배포 확인 실패'
printf '\n배포 확인 완료: %s (서버 커밋·서비스·health 정상)\n' "$short"
echo '남은 확인(화면): https://doran-server.tail70f0b3.ts.net 에서 설정 > 일반의 웹 버전이 위 커밋인지, 계정 메뉴가 버튼 오른쪽에 붙어 열리는지.'
