#!/usr/bin/env bash
# Run the checks the way CI runs them (.github/workflows/verify.yml), so a
# failure shows up here before it shows up there.
#
# Two differences between a Mac and CI made CI fail on things that passed
# here, and this script takes both away for the length of the run:
#
# - Settings files CI doesn't have. Every git-ignored `.env*` file at the
#   top of the repo (`.env.local`, `.env.e2e`, …: they name an app id) is
#   moved aside, and VITE_APP_ID is set empty as well.
# - Speed and leftovers. Playwright runs with CI=1 (so: port 4173, a fresh
#   dev server, the CI reporter) and two workers, as on CI's runner, with
#   Vite's dependency cache (node_modules/.vite) moved aside so it is
#   built from nothing, as it is there.
#
# Everything moved aside is put back when the run ends, passed or failed.
# If the script is killed before it can do that, the next run stops and
# says where the files are.
#
# Bash 3.2 (the one macOS ships) compatible.
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

if [[ ! -d node_modules ]]; then
  "$SCRIPT_DIR/setup.sh"
fi

# Inside node_modules: on the same disk (so moving is instant) and ignored
# by git, lint and Vite.
ASIDE="node_modules/.verify-as-ci"
if [[ -e "$ASIDE" ]]; then
  cat >&2 <<EOF
$ASIDE is still there from a run that was stopped before it finished.
It holds files that run moved aside:
  $ASIDE/env/*  belong at the top of the repo
  $ASIDE/vite   is node_modules/.vite
Move them back (or delete $ASIDE/vite: it is only a cache), remove
$ASIDE, and run this again.
EOF
  exit 1
fi
mkdir -p "$ASIDE/env"

restore() {
  local status=$?
  local file
  for file in "$ASIDE"/env/.env*; do
    [[ -e "$file" ]] || continue
    mv "$file" "./$(basename "$file")"
  done
  if [[ -e "$ASIDE/vite" ]]; then
    rm -rf node_modules/.vite
    mv "$ASIDE/vite" node_modules/.vite
  fi
  rmdir "$ASIDE/env" "$ASIDE" 2>/dev/null || true
  if [[ -e "$ASIDE" ]]; then
    echo "Could not put everything back; see $ASIDE." >&2
  fi
  exit "$status"
}
trap restore EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Only files git ignores: a tracked .env.example is on CI too, and stays.
moved=""
while IFS= read -r file; do
  [[ -n "$file" && "$file" != */* ]] || continue
  mv "./$file" "$ASIDE/env/$file"
  moved="$moved $file"
done < <(git ls-files --others --ignored --exclude-standard -- '.env*')
if [[ -n "$moved" ]]; then
  echo "[verify-as-ci] moved aside for this run:$moved"
fi

if [[ -e node_modules/.vite ]]; then
  mv node_modules/.vite "$ASIDE/vite"
fi

export VITE_APP_ID=

echo "[verify-as-ci] npm run verify (CI's verify job)"
"$SCRIPT_DIR/npmw" run verify

echo "[verify-as-ci] Playwright, as CI's e2e job runs it"
CI=1 "$SCRIPT_DIR/npmw" exec -- playwright test --project=chromium --workers=2

echo "[verify-as-ci] passed"
