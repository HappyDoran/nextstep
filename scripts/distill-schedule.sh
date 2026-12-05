#!/bin/sh
# 로컬 공고 모델 학습을 이 Mac에서 자동으로 돌리는 launchd 예약. 사용자가 작업하지 않는 새벽에 돈다(사용자 결정 2026-12-01).
# Mac은 01:55에 스스로 깨운다(`sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00`, 전원 연결·덮개 열림 필요). 예약도 깨우는 시각과 같은
# 01:55에 두어 깨자마자 시작하고 caffeinate -i로 끝까지 깨워 둔다(12-02에 02:00으로 두었더니 깬 Mac이 1분 만에 다시 잠들었다).
# - com.nextstep.distill: 매일 01:55 확인, 지난 실행에서 6일이 지났을 때만 학습(pnpm distill --scheduled, 기록 distill.log).
#   놓치면 깨어날 때 불리지만 08시 이후면 학습(GPU 1~2시간)은 건너뛰고 다음 새벽에 돈다. 언제든 `pnpm distill`로 직접 실행할 수 있다.
# 학습용 공고 모으기·분석(예전 com.nextstep.distill-corpus)은 2026-12-04부터 홈서버가 한다. install이 예전 예약을 지운다.
# 사용: sh scripts/distill-schedule.sh install | uninstall | status
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
DIR="$REPO/apps/server/.data/distill"
AGENTS="$HOME/Library/LaunchAgents"

# plist 하나를 쓰고 등록한다: 이름, 시각(plist dict 내용), 명령(XML 이스케이프됨), 기록 파일, 로그인할 때도 실행(true|false)
install_one() {
  plist="$AGENTS/$1.plist"
  load=""; [ "$5" = true ] && load="<key>RunAtLoad</key><true/>"
  cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key>
  <array><string>/bin/zsh</string><string>-lc</string><string>cd '$REPO' &amp;&amp; { $3; } &gt;&gt; '$4' 2&gt;&amp;1</string></array>
  <key>StartCalendarInterval</key><dict>$2</dict>
  $load
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
EOF
  launchctl bootout "gui/$(id -u)/$1" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$plist"
}

case "${1:-status}" in
  install)
    mkdir -p "$AGENTS" "$DIR"
    for old in com.nextstep.distill-corpus; do
      launchctl bootout "gui/$(id -u)/$old" 2>/dev/null || true
      rm -f "$AGENTS/$old.plist"
    done
    install_one com.nextstep.distill "<key>Hour</key><integer>1</integer><key>Minute</key><integer>55</integer>" \
      "[ \$(date +%H) -lt 8 ] &amp;&amp; caffeinate -i pnpm distill --scheduled" "$DIR/distill.log" false
    echo "예약함: 매일 01:55 학습 확인(6일마다, 08시 이후 건너뜀). Mac 깨우기: sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00. 기록 $DIR/distill.log" ;;
  uninstall)
    for label in com.nextstep.distill com.nextstep.distill-corpus; do
      launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
      rm -f "$AGENTS/$label.plist"
    done
    echo "예약을 지웠습니다." ;;
  status)
    if launchctl print "gui/$(id -u)/com.nextstep.distill" >/dev/null 2>&1; then echo "예약됨: com.nextstep.distill"; else echo "예약 없음: com.nextstep.distill"; fi
    [ -f "$AGENTS/com.nextstep.distill-corpus.plist" ] && echo "예전 예약 com.nextstep.distill-corpus가 남아 있음: install로 지우기"
    [ -f "$DIR/state.json" ] && cat "$DIR/state.json" || true ;;
  *) echo "사용: sh scripts/distill-schedule.sh install | uninstall | status"; exit 1 ;;
esac
