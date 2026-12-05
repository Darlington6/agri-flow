#!/usr/bin/env bash
# Runs what CI runs (ci.yml and audit.yml), in the same order, so a failure
# shows up here before a push instead of on GitHub. From the repo root:
#
#   npm run check
#
# The API steps use apps/api/.venv (CI uses uv; the commands are the same).
# The API tests use a throwaway SQLite database unless CHECK_DATABASE_URL
# is set (CI uses Postgres: CHECK_DATABASE_URL=postgres://… for the same).
#
# An audit can still fail later: advisories are published every day, so a
# clean run today doesn't promise one next week. The weekly Audit workflow
# catches those.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }

step "Install, as CI does (the lockfile must match package.json)"
pnpm install --frozen-lockfile

step "Audit: JavaScript dependencies"
pnpm audit --audit-level moderate

step "Lint"
pnpm run lint

step "Format"
pnpm run format:check

step "Typecheck"
pnpm run typecheck

step "Build (no cache)"
pnpm exec turbo run build --force

step "Tests (no cache; the site's tests read its build)"
pnpm exec turbo run test --force

cd apps/api
if [ ! -x .venv/bin/python ]; then
  echo "apps/api/.venv not found: set up the API's venv first (see apps/api/README.md)." >&2
  exit 1
fi
run() { local tool="$1"; shift; ".venv/bin/$tool" "$@"; }

step "API: lint and format"
run ruff check .
run ruff format --check .

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export DATABASE_URL="${CHECK_DATABASE_URL:-sqlite:///$work/check.sqlite3}"

step "API: Django checks and missing migrations"
run python manage.py check
run python manage.py makemigrations --check --dry-run

step "API: tests"
run pytest -q -p no:cacheprovider

step "Audit: API dependencies"
# The production packages pinned in uv.lock (what CI audits), checked by
# pip-audit from its own small venv, outside the repo, so the API's venv
# stays exactly as uv.lock says. Made on the first run.
tools="${XDG_CACHE_HOME:-$HOME/.cache}/agriflow/audit-venv"
if [ ! -x "$tools/bin/pip-audit" ]; then
  .venv/bin/python -m venv "$tools"
  "$tools/bin/pip" install --quiet pip-audit==2.10.1
fi
.venv/bin/python ../../scripts/api-requirements.py > "$work/requirements.txt"
"$tools/bin/pip-audit" --disable-pip --no-deps -r "$work/requirements.txt"

printf '\n\033[1;32m✔ Everything CI checks passed.\033[0m\n'
