#!/bin/sh
# 로컬 공고 모델 학습을 이 Mac에서 자동으로 돌리는 launchd 예약 두 개. 홈서버 21:00 갱신(Mac 앱 실행기가 함께 일함) 바로 뒤로
# 저녁 시간에 몰아 둔다(사용자 결정 2026-12-01): 21:00 갱신 → 22:00 공고 모으기·분석 → 23:00 학습 확인 → 서버 00:00 재확인.
# - com.nextstep.distill(사용자 결정 2026-11-28): 매일 23:00에 깨어 확인하고, 지난 실행에서 6일이 지났을 때만 학습(pnpm distill)한다.
#   그 시각에 Mac이 잠자고 있으면 깨어날 때 돌고, 꺼져 있었으면 다음 날 23:00에 돈다. 언제든 `pnpm distill`로 직접 실행할 수 있다.
# - com.nextstep.distill-corpus(사용자 결정 2026-12-01): 매일 22:00에 학습용 공고를 모으고 Codex·Claude로 분석한다(pnpm distill:corpus daily).
#   잠자고 있으면 깨어날 때, 꺼져 있었으면 로그인할 때 돌고, 하루 한 번만 돈다. Mac을 계속 켜 둘 필요는 없다.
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
    install_one com.nextstep.distill 23 'pnpm distill --scheduled' "$DIR/distill.log" false
    install_one com.nextstep.distill-corpus 22 'pnpm distill:corpus daily' "$DIR/corpus.log" true
    echo "예약함: 공고 모으기·분석 매일 22:00, 학습 매일 23:00 확인(6일마다). 기록 $DIR/distill.log, corpus.log" ;;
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
