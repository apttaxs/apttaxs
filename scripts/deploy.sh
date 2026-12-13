#!/usr/bin/env bash
# apttaxs.com 운영 배포: GitHub main 최신 코드 받기 → 백엔드 갱신 → 프론트 빌드 → 재시작
# 사용법: /var/www/apttaxs/scripts/deploy.sh          (git pull 포함)
#         SKIP_PULL=1 /var/www/apttaxs/scripts/deploy.sh (현재 작업 트리 그대로 배포)
# 자동 배포: GitHub Actions(.github/workflows/deploy.yml)가 배포 전용 SSH 키로 이 스크립트를 실행합니다.
#
# git pull이 이 파일 자체를 바꿀 수 있으므로, 전체를 main()으로 감싸 미리 다 읽은 뒤 실행합니다.
set -euo pipefail

main() {
  local ROOT
  ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  cd "$ROOT"

  step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }

  # 동시에 두 번 배포되지 않도록 잠금 (최대 10분 대기)
  exec 9>"/tmp/apttaxs-deploy.lock"
  flock -w 600 9 || { echo "다른 배포가 진행 중입니다"; exit 1; }

  if [[ "${SKIP_PULL:-0}" != "1" ]]; then
    step "git pull (origin/main)"
    git pull --ff-only origin main
  fi
  echo "배포 커밋: $(git log -1 --format='%h %s')"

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
  local ok=0
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if curl -fsS http://127.0.0.1:8000/api/v1/health; then ok=1; echo; break; fi
    sleep 2
  done
  [[ $ok == 1 ]] || { echo "백엔드 health 확인 실패"; sudo journalctl -u apttaxs-backend -n 30 --no-pager; exit 1; }
  curl -fsS -o /dev/null -w "https://apttaxs.com → %{http_code}\n" https://apttaxs.com/
  echo "배포 완료"
}

main "$@"
exit
