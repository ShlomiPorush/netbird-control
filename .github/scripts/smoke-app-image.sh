#!/bin/bash
set -euo pipefail

IMAGE=$1
ARCH=$2
POSTGRES_IMAGE=postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73
RUN=smoke-$(openssl rand -hex 4)
NETWORK=$RUN
DB=$RUN-db
APP=$RUN-app

cleanup() {
  docker rm -f "$APP" "$DB" > /dev/null 2>&1 || true
  docker network rm "$NETWORK" > /dev/null 2>&1 || true
}
trap cleanup EXIT

ACTUAL_ARCH=$(docker image inspect "$IMAGE" --format '{{.Architecture}}')
if [ "$ACTUAL_ARCH" != "$ARCH" ]; then
  echo "::error::$IMAGE is built for $ACTUAL_ARCH, expected $ARCH"
  exit 1
fi

DB_PASSWORD=$(openssl rand -hex 32)
export DB_PASSWORD
export POSTGRES_PASSWORD=$DB_PASSWORD

docker network create --internal "$NETWORK" > /dev/null
docker run -d --name "$DB" --network "$NETWORK" \
  -e POSTGRES_DB=netbird_logs -e POSTGRES_USER=netbird -e POSTGRES_PASSWORD \
  "$POSTGRES_IMAGE" > /dev/null
docker run -d --name "$APP" --network "$NETWORK" \
  -e DB_HOST="$DB" -e DB_PORT=5432 -e DB_NAME=netbird_logs -e DB_USER=netbird -e DB_PASSWORD \
  -e PORT=3000 \
  "$IMAGE" > /dev/null

DEADLINE=$((SECONDS + 300))
while :; do
  STATUS=$(docker inspect "$APP" --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}')
  case "$STATUS" in
    "running healthy") break ;;
    "running starting") ;;
    *)
      docker logs "$APP" || true
      echo "::error::The app container is $STATUS"
      exit 1
      ;;
  esac
  if [ "$SECONDS" -ge "$DEADLINE" ]; then
    docker logs "$APP" || true
    echo "::error::The app did not become healthy within 300 s"
    exit 1
  fi
  sleep 2
done

MACHINE=$(docker exec "$APP" uname -m)
echo "The app is healthy on $MACHINE ($ACTUAL_ARCH)."
