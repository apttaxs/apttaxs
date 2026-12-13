#!/usr/bin/env bash
# apttaxs.com 운영 배포: GitHub main 최신 코드 받기 → 백엔드 갱신 → 프론트 빌드 → 재시작
# 사용법: /var/www/apttaxs/scripts/deploy.sh          (git pull 포함)
#         SKIP_PULL=1 /var/www/apttaxs/scripts/deploy.sh (현재 작업 트리 그대로 배포)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }

if [[ "${SKIP_PULL:-0}" != "1" ]]; then
  step "git pull (origin/main)"
  git pull --ff-only
fi

step "백엔드: 패키지 · 마이그레이션 · 시드"
cd "$ROOT/backend"
[[ -x .venv/bin/python ]] || python3.11 -m venv .venv
.venv/bin/pip install -q -r requirements.txt gunicorn
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed.run

step "프론트: 패키지 · 빌드"
cd "$ROOT/frontend"
npm ci --no-audit --no-fund --loglevel=error
npm run build

step "서비스 재시작"
sudo systemctl restart apttaxs-backend
sudo nginx -t && sudo systemctl reload nginx

step "상태 확인"
sleep 2
curl -fsS http://127.0.0.1:8000/api/v1/health && echo
curl -fsS -o /dev/null -w "https://apttaxs.com → %{http_code}\n" https://apttaxs.com/
echo "배포 완료"
