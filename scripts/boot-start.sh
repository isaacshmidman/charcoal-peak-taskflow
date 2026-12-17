#!/bin/sh
# Start Zephyrly's containers when the box boots: the app, the tunnel and
# the watchdog. Run by the zephyrly-boot systemd service that
# scripts/install-boot-start.sh installs, never by hand (though running it
# by hand is harmless: it only starts what isn't running).
#
# Why this exists: on ZimaOS, Docker creates this project's containers with
# restart policy "no", whatever `restart: always` in docker-compose.yml says
# (seen 2026-12-16 on all three, right after `docker compose up -d`). So
# after any reboot nothing came back: not the tunnel, not the app, not the
# watchdog that was meant to notice. Two outages in December 2026 were this.
#
# What it does, in order:
#   1. waits for Docker to answer (up to 5 minutes)
#   2. checks the data folder from .env holds the database — if it doesn't
#      (the storage drive isn't mounted, say), it starts NOTHING: an app on
#      an empty folder looks exactly like losing everything
#   3. `docker compose up -d`, which starts stopped containers and leaves
#      running ones alone (tried 3 times, a minute apart)
#   4. sets restart policy "always" on the project's containers, so a
#      crash restarts them even if ZimaOS created them with "no"
# Everything it does goes to /DATA/AppData/taskflow/boot-start.log.

set -u

PROJECT_DIR=$(cd "$(dirname "$0")/.." && pwd)
LOG_DIR=${BOOT_START_LOG_DIR:-/DATA/AppData/taskflow}
LOG="$LOG_DIR/boot-start.log"
DB_NAME=taskflow.sqlite

mkdir -p "$LOG_DIR" 2>/dev/null || true
log() {
  line="$(date -u +%Y-%m-%dT%H:%M:%SZ) $*"
  printf '%s\n' "$line"
  printf '%s\n' "$line" >>"$LOG" 2>/dev/null || true
}

cd "$PROJECT_DIR" || { log "Can't open $PROJECT_DIR. Nothing started."; exit 1; }

# ── 1. Docker ────────────────────────────────────────────────────────────────
tries=0
until docker info >/dev/null 2>&1; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    log "Docker didn't answer within 5 minutes. Nothing started."
    exit 1
  fi
  sleep 5
done

# ── 2. The data folder ───────────────────────────────────────────────────────
# Read the one setting, never the whole .env (it holds secrets).
data_dir=$(sed -n 's/^[[:space:]]*TASKFLOW_DATA_DIR[[:space:]]*=[[:space:]]*//p' .env 2>/dev/null | tail -n 1 | tr -d '"'"'"'\r')
if [ -z "$data_dir" ]; then
  log "TASKFLOW_DATA_DIR isn't set in $PROJECT_DIR/.env. Nothing started."
  exit 1
fi
tries=0
until [ -s "$data_dir/$DB_NAME" ]; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ]; then
    log "No database at $data_dir/$DB_NAME after 5 minutes (is the storage drive mounted?). Nothing started, so the app can't come up on an empty folder."
    exit 1
  fi
  sleep 5
done

# ── 3. Start ─────────────────────────────────────────────────────────────────
attempt=1
while :; do
  if out=$(docker compose up -d 2>&1 </dev/null); then
    log "docker compose up -d: done (attempt $attempt)."
    break
  fi
  log "docker compose up -d failed (attempt $attempt): $(printf '%s' "$out" | tail -n 3 | tr '\n' ' ')"
  if [ "$attempt" -ge 3 ]; then
    log "Gave up after 3 attempts."
    exit 1
  fi
  attempt=$((attempt + 1))
  sleep 60
done

# ── 4. Restart policy ────────────────────────────────────────────────────────
ids=$(docker compose ps -aq 2>/dev/null </dev/null)
if [ -n "$ids" ]; then
  # shellcheck disable=SC2086 # one id per word, on purpose
  if docker update --restart=always $ids >/dev/null 2>&1; then
    log "Restart policy set to always on $(printf '%s\n' $ids | wc -l | tr -d ' ') containers."
  else
    log "Couldn't set the restart policy (the containers are running anyway)."
  fi
fi

docker compose ps --format '{{.Service}}: {{.State}}' 2>/dev/null </dev/null | while read -r row; do log "  $row"; done
exit 0
