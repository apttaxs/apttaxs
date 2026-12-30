#!/usr/bin/env bash
# apttaxs.com 배포 스크립트 — GitHub Actions(.github/workflows/deploy.yml)가 SSH로 실행합니다.
# 서버에서 직접 실행해도 됩니다:  bash /var/www/apttaxs/deploy.sh
#
# 순서: git pull → pip install → alembic upgrade head → (시드) → 프론트 빌드 → 백엔드 재시작 → 상태 확인
# 어느 단계든 실패하면 즉시 멈추고 exit 1 → Actions 에서 실패로 표시됩니다.
#
# git pull 이 이 파일 자체를 바꿀 수 있으므로 전체를 main()으로 감싸 끝까지 읽은 뒤 실행합니다.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/apttaxs}"
BRANCH="${BRANCH:-main}"
SYSTEMD_SERVICE="${SYSTEMD_SERVICE:-apttaxs-backend}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8000/api/v1/health}"

# 없는 주소를 홈(200)이 아니라 404.html(404)로 응답하도록 nginx 설정을 한 번만 바꿉니다.
# 화면 주소는 모두 dist/<경로>/index.html로 있으므로 홈으로 돌려보낼 필요가 없습니다.
# 예상한 모양이 아니거나 권한이 없으면 건드리지 않고, nginx -t가 실패하면 되돌립니다. 배포는 계속됩니다.
setup_404() {
  [[ -f "$APP_DIR/frontend/dist/404.html" ]] || return 0
  local old='try_files $uri $uri/ /index.html;' new='error_page 404 /404.html; try_files $uri $uri/ =404;'
  local files conf backup
  files="$(sudo -n grep -rlF "$old" /etc/nginx/conf.d /etc/nginx/sites-enabled /etc/nginx/nginx.conf 2>/dev/null | xargs -r grep -lF apttaxs.com 2>/dev/null || true)"
  [[ -n "$files" ]] || { echo "404 설정: 바꿀 곳 없음(이미 적용됐거나 다른 모양)"; return 0; }
  if [[ "$(wc -l <<<"$files")" != 1 ]]; then echo "::warning::404 설정: nginx 파일이 여러 개라 건너뜀"; return 0; fi
  conf="$(readlink -f "$files")"
  if [[ "$(grep -cF "$old" "$conf" || true)" != 1 ]]; then echo "::warning::404 설정: try_files가 여러 개라 건너뜀"; return 0; fi
  backup="$(mktemp /tmp/nginx-apttaxs.XXXXXX)"
  cp "$conf" "$backup" || return 0
  if sed "s|try_files \$uri \$uri/ /index.html;|$new|" "$backup" | sudo -n tee "$conf" >/dev/null && sudo -n nginx -t -q; then
    echo "404 설정: $conf 적용 (이전 설정: $backup)"
  else
    sudo -n cp "$backup" "$conf" || true
    echo "::warning::404 설정: 실패해서 되돌림"
  fi
}

main() {
  step() { printf '\n▶ %s\n' "$*"; }
  fail() { echo "::error::$*"; exit 1; }

  cd "$APP_DIR" || fail "$APP_DIR 가 없습니다"

  # 동시에 두 번 배포되지 않도록 잠금 (최대 10분 대기)
  exec 9>/tmp/apttaxs-deploy.lock
  flock -w 600 9 || fail "다른 배포가 진행 중입니다"

  step "1/6 git pull origin $BRANCH"
  git pull --ff-only origin "$BRANCH"
  echo "배포 커밋: $(git log -1 --format='%h %s')"

  step "2/6 pip install -r backend/requirements.txt"
  cd "$APP_DIR/backend"
  [[ -x .venv/bin/python ]] || python3.11 -m venv .venv
  .venv/bin/pip install -q --upgrade pip
  .venv/bin/pip install -q -r requirements.txt gunicorn

  step "3/6 alembic upgrade head"
  .venv/bin/alembic upgrade head
  .venv/bin/alembic current
  .venv/bin/python -m app.seed.run   # 세율 기준 데이터(멱등)

  step "4/6 프론트 빌드 (React)"
  cd "$APP_DIR/frontend"
  npm ci --no-audit --no-fund --loglevel=error
  npm run build

  setup_404

  step "5/6 백엔드 재시작"
  if command -v pm2 >/dev/null 2>&1 && [[ "$(pm2 jlist 2>/dev/null)" != "[]" ]]; then
    pm2 restart all --update-env
    pm2 save >/dev/null
  else
    sudo systemctl restart "$SYSTEMD_SERVICE"
  fi
  sudo nginx -t -q && sudo systemctl reload nginx

  step "6/6 상태 확인"
  for _ in $(seq 1 15); do
    if curl -fsS "$HEALTH_URL"; then
      echo
      echo "✅ 배포 성공: $(cd "$APP_DIR" && git log -1 --format='%h %s')"
      return 0
    fi
    sleep 2
  done
  sudo journalctl -u "$SYSTEMD_SERVICE" -n 30 --no-pager 2>/dev/null || pm2 logs --lines 30 --nostream 2>/dev/null || true
  fail "health check 실패: $HEALTH_URL"
}

main "$@"
exit
