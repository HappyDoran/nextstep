#!/bin/sh
# 로컬 공고 모델 학습을 이 Mac에서 자동으로 돌리는 launchd 예약. 사용자가 작업하지 않는 새벽에 돈다(사용자 결정 2026-12-01).
# Mac은 01:55에 스스로 깨운다(`sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00`, 전원 연결·덮개 열림 필요). 예약도 깨우는 시각과 같은
# 01:55에 두어 깨자마자 시작하고 caffeinate -i로 끝까지 깨워 둔다(12-02에 02:00으로 두었더니 깬 Mac이 1분 만에 다시 잠들었다).
# - com.nextstep.distill: 매일 01:55 확인, 지난 실행에서 6일이 지났을 때만 학습(pnpm distill --scheduled, 기록 distill.log).
#   놓치면 깨어날 때 불리지만 08시 이후면 학습(GPU 1~2시간)은 건너뛰고 다음 새벽에 돈다. 언제든 `pnpm distill`로 직접 실행할 수 있다.
# 학습용 공고 모으기·분석은 2026-12-04부터 홈서버가 한다.
# 사용: sh scripts/distill-schedule.sh install | uninstall | status
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd)
DIR="$REPO/apps/server/.data/distill"
LABEL=com.nextstep.distill
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

case "${1:-status}" in
  install)
    mkdir -p "$(dirname "$PLIST")" "$DIR"
    # 시각 확인과 학습을 { }로 묶어 건너뜀·오류도 기록에 남긴다. \$는 plist 안에서 $로 남아 실행 때 시각을 읽는다.
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/zsh</string><string>-lc</string><string>cd '$REPO' &amp;&amp; { [ \$(date +%H) -lt 8 ] &amp;&amp; caffeinate -i pnpm distill --scheduled; } &gt;&gt; '$DIR/distill.log' 2&gt;&amp;1</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>1</integer><key>Minute</key><integer>55</integer></dict>
  <key>ProcessType</key><string>Background</string>
</dict>
</plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "예약함: 매일 01:55 학습 확인(6일마다, 08시 이후 건너뜀). Mac 깨우기: sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00. 기록 $DIR/distill.log" ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "${PLIST:?}"
    echo "예약을 지웠습니다." ;;
  status)
    if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then echo "예약됨: $LABEL"; else echo "예약 없음: $LABEL"; fi
    [ -f "$DIR/state.json" ] && cat "$DIR/state.json" || true ;;
  *) echo "사용: sh scripts/distill-schedule.sh install | uninstall | status"; exit 1 ;;
esac
