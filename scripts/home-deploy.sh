#!/bin/sh
# 원격 저장소에 올린 코드를 홈서버(doran-server)에 배포한다: 받기 → 설치 → 서버·웹 빌드 → 서비스 재시작.
# 사용(Mac): sh scripts/home-deploy.sh   (먼저 git push. 서버 서비스·경로는 기술 설계 A절)
set -eu
ssh doran-server 'set -eu
cd /srv/nextstep/app
git pull --ff-only
export ELECTRON_SKIP_BINARY_DOWNLOAD=1
~/.local/bin/mise exec -- pnpm install --frozen-lockfile
# 설정 화면의 웹 버전: turbo 캐시 키에 커밋을 넣어 서버만 바뀐 커밋에서도 새 값으로 빌드한다.
export NEXTSTEP_BUILD=$(git rev-parse --short HEAD)
~/.local/bin/mise exec -- pnpm turbo run build --filter=@nextstep/server --filter=@nextstep/web
# 서비스 전용 계정(nextstep)은 배포 계정 홈의 mise를 읽지 못하므로 이 저장소가 정한 node를 /srv/nextstep/bin에 둔다(실행 중 파일은 mv로 바꾼다).
# 폴더는 전환 절차 0단계가 만든다. 아직 없으면 건너뛴다(빌드 뒤 여기서 멈추면 새 빌드에 옛 서비스가 남는다).
if [ -w /srv/nextstep/bin ]; then
  install -m 755 "$(~/.local/bin/mise which node)" /srv/nextstep/bin/node.new
  mv -f /srv/nextstep/bin/node.new /srv/nextstep/bin/node
fi
sudo -n /usr/bin/systemctl restart nextstep-api
sudo -n /usr/bin/systemctl restart nextstep-web
git log --oneline -1'
echo '배포 완료: https://doran-server.tail70f0b3.ts.net'
