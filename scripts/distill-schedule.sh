#!/bin/sh
# 로컬 공고 모델 학습을 이 Mac에서 자동으로 돌리는 launchd 예약 두 개. 사용자가 작업하지 않는 새벽에 돈다(사용자 결정 2026-12-01).
# Mac은 01:55에 스스로 깨운다(`sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00`, 전원 연결 필요). 작업 중에는 caffeinate로 잠들지 않게 한다.
# - com.nextstep.distill-corpus: 매일 02:00(21:00 갱신에 쓴 Codex·Claude 5시간 구간이 지난 뒤) 학습용 공고를 모으고 분석한다
#   (pnpm distill:corpus daily). 놓치면 깨어날 때·로그인할 때 돌고(GPU를 안 써 가벼움), 하루 한 번만 돈다.
# - com.nextstep.distill: 매일 03:00에 확인하고, 지난 실행에서 6일이 지났을 때만 학습(pnpm distill)한다. GPU를 1~4시간 쓰므로
#   08시 이후(새벽에 못 깨어 아침에 뒤늦게 불린 경우)에는 건너뛰고 다음 날 03:00에 돈다. 언제든 `pnpm distill`로 직접 실행할 수 있다.
# 사용: sh scripts/distill-schedule.sh install | uninstall | status
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
DIR="$REPO/apps/server/.data/distill"
AGENTS="$HOME/Library/LaunchAgents"

# plist 하나를 쓰고 등록한다: 이름, 시, pnpm 명령, 기록 파일, 로그인할 때도 실행(true|false)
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
  <array><string>/bin/zsh</string><string>-lc</string><string>cd '$REPO' &amp;&amp; $3 &gt;&gt; '$4' 2&gt;&amp;1</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>$2</integer><key>Minute</key><integer>0</integer></dict>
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
    install_one com.nextstep.distill 3 '[ $(date +%H) -lt 8 ] &amp;&amp; caffeinate -i pnpm distill --scheduled' "$DIR/distill.log" false
    install_one com.nextstep.distill-corpus 2 'caffeinate -i pnpm distill:corpus daily' "$DIR/corpus.log" true
    echo "예약함: 공고 모으기·분석 매일 02:00, 학습 매일 03:00 확인(6일마다, 08시 이후 건너뜀). Mac 깨우기: sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00. 기록 $DIR/distill.log, corpus.log" ;;
  uninstall)
    for label in com.nextstep.distill com.nextstep.distill-corpus; do
      launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
      rm -f "$AGENTS/$label.plist"
    done
    echo "예약을 지웠습니다." ;;
  status)
    for label in com.nextstep.distill com.nextstep.distill-corpus; do
      if launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1; then echo "예약됨: $label"; else echo "예약 없음: $label"; fi
    done
    [ -f "$DIR/state.json" ] && cat "$DIR/state.json" || true ;;
  *) echo "사용: sh scripts/distill-schedule.sh install | uninstall | status"; exit 1 ;;
esac
