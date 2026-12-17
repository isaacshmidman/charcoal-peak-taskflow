#!/bin/sh
# Install (or remove) the systemd service that starts Zephyrly at every
# boot: scripts/boot-start.sh, run once Docker is up and the project folder's
# drive is mounted. See boot-start.sh for why it's needed on ZimaOS.
#
# On the box, from the project folder:
#   sudo sh scripts/install-boot-start.sh            install, and run it once now
#   sudo sh scripts/install-boot-start.sh remove     take it away again
# Safe to run again. Running it now changes nothing that's already running:
# `docker compose up -d` leaves running containers alone.
#
# If `docker compose` needs its own HOME on this machine (it does on the
# ZimaBlade), pass it: sudo COMPOSE_HOME=/media/Isaac_Zima_Storage sh ...

set -eu

UNIT=zephyrly-boot.service
UNIT_FILE=/etc/systemd/system/$UNIT
PROJECT_DIR=$(cd "$(dirname "$0")/.." && pwd)

say() { printf '%s\n' "$*"; }
stop() { say ""; say "STOPPED: $*"; exit 1; }

[ "$(id -u)" = 0 ] || stop "run it with sudo."
command -v systemctl >/dev/null 2>&1 || stop "this machine has no systemd."

if [ "${1:-}" = remove ]; then
  systemctl disable "$UNIT" 2>/dev/null || true
  rm -f "$UNIT_FILE"
  systemctl daemon-reload
  say "Removed. The containers keep running; they just won't be started at boot by this any more."
  exit 0
fi

[ -f "$PROJECT_DIR/docker-compose.yml" ] || stop "can't find docker-compose.yml in $PROJECT_DIR."
[ -f "$PROJECT_DIR/scripts/boot-start.sh" ] || stop "can't find scripts/boot-start.sh."
[ -f "$PROJECT_DIR/.env" ] || stop "there is no .env in $PROJECT_DIR."

home_line=""
if [ -n "${COMPOSE_HOME:-}" ]; then
  [ -d "$COMPOSE_HOME" ] || stop "COMPOSE_HOME=$COMPOSE_HOME isn't a folder."
  home_line="Environment=HOME=$COMPOSE_HOME"
fi

cat >"$UNIT_FILE" <<EOF
# Installed by $PROJECT_DIR/scripts/install-boot-start.sh. Remove with:
#   sudo sh $PROJECT_DIR/scripts/install-boot-start.sh remove
[Unit]
Description=Start Zephyrly (app, tunnel, watchdog) at boot
Wants=docker.service network-online.target
After=docker.service network-online.target
# Don't run before the drive holding the project (and its data) is mounted.
RequiresMountsFor=$PROJECT_DIR

[Service]
Type=oneshot
RemainAfterExit=yes
$home_line
ExecStart=/bin/sh $PROJECT_DIR/scripts/boot-start.sh
TimeoutStartSec=20min

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "$UNIT" >/dev/null 2>&1 || stop "systemctl couldn't enable $UNIT."

say "Installed $UNIT_FILE and turned it on for every boot."
say "Running it once now (it only starts what isn't running)..."
say ""
if systemctl restart "$UNIT"; then
  journalctl -u "$UNIT" -n 15 --no-pager -o cat 2>/dev/null || true
  say ""
  say "DONE. After the next reboot, check /DATA/AppData/taskflow/boot-start.log."
else
  journalctl -u "$UNIT" -n 30 --no-pager -o cat 2>/dev/null || true
  stop "the service ran but reported a failure (lines above). It stays installed; fix the cause and run this again."
fi
