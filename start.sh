#!/usr/bin/env bash
# RealTax 원클릭 실행 (macOS / Linux / WSL): ./start.sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 18 이상이 필요합니다: https://nodejs.org"
  exit 1
fi
exec node scripts/dev.mjs "$@"
