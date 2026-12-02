#!/bin/sh
# 로컬 공고 모델 학습을 이 Mac에서 자동으로 돌리는 launchd 예약. 사용자가 작업하지 않는 새벽에 돈다(사용자 결정 2026-12-01).
# Mac은 01:55에 스스로 깨운다(`sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00`, 전원 연결·덮개 열림 필요).
# 예약은 깨우는 시각과 같은 01:55 하나다. 12-02에 02:00·03:00으로 따로 두었더니 01:55에 깬 Mac이 1분 만에 다시 잠들어
# 작업이 잠깐씩 깨는 틈(DarkWake)에만 조금씩 돌았다(공고 모으기 02:15→08:05). 깨자마자 시작해 caffeinate -i로 끝까지 깨워 둔다.
# - com.nextstep.distill-corpus: 학습용 공고를 모으고 분석한 뒤(pnpm distill:corpus daily, 하루 한 번, 기록 corpus.log)
#   이어서 학습 확인(pnpm distill --scheduled, 지난 실행에서 6일 지났을 때만, 기록 distill.log)을 한다.
#   놓치면 깨어날 때·로그인할 때 돌고, 08시 이후면 학습(GPU 1~4시간)은 건너뛴다. 언제든 `pnpm distill`로 직접 실행할 수 있다.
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
  <array><string>/bin/zsh</string><string>-lc</string><string>cd '$REPO' &amp;&amp; $3 &gt;&gt; '$4' 2&gt;&amp;1</string></array>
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
    # 예전 03:00 학습 예약은 아래 하나로 합쳤다.
    launchctl bootout "gui/$(id -u)/com.nextstep.distill" 2>/dev/null || true
    rm -f "$AGENTS/com.nextstep.distill.plist"
    install_one com.nextstep.distill-corpus "<key>Hour</key><integer>1</integer><key>Minute</key><integer>55</integer>" \
      "caffeinate -i sh -c &quot;pnpm distill:corpus daily; [ \\\$(date +%H) -lt 8 ] &amp;&amp; pnpm distill --scheduled &gt;&gt; '$DIR/distill.log' 2&gt;&amp;1&quot;" "$DIR/corpus.log" true
    echo "예약함: 매일 01:55 공고 모으기·분석 뒤 학습 확인(6일마다, 08시 이후 건너뜀). Mac 깨우기: sudo pmset repeat wakeorpoweron MTWRFSU 01:55:00. 기록 $DIR/corpus.log, distill.log" ;;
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
