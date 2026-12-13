#!/usr/bin/env bash
# SSH 배포 키 진입점 — 서버 ~/.ssh/authorized_keys 의 command="/var/www/apttaxs/scripts/deploy.sh" 가 이 파일을 실행합니다.
# 배포 키로는 이 스크립트만 실행할 수 있습니다(셸 접속 불가). 실제 배포 내용은 저장소 루트의 deploy.sh 에 있습니다.
#
# 첫 배포처럼 루트 deploy.sh 가 아직 없으면 git pull 로 받아 온 뒤 실행합니다.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/apttaxs}"
cd "$APP_DIR"

if [ ! -f deploy.sh ]; then
  echo "deploy.sh 가 없어 저장소에서 받아 옵니다 (첫 배포)"
  git pull --ff-only origin main
fi

exec bash "$APP_DIR/deploy.sh"
