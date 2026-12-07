#!/bin/bash
set -euo pipefail

IMAGE=$1
ARCH=$2
SECCOMP=$(cd "$(dirname "$0")/../.." && pwd)/remote-browser/seccomp.json
MARKER=nbc-smoke-$(openssl rand -hex 8)

ACTUAL_ARCH=$(docker image inspect "$IMAGE" --format '{{.Architecture}}')
if [ "$ACTUAL_ARCH" != "$ARCH" ]; then
  echo "::error::$IMAGE is built for $ACTUAL_ARCH, expected $ARCH"
  exit 1
fi

docker run --rm "$IMAGE" sh -c 'uname -m; node --version; chromium --version'

WITHOUT_DEVTOOLS_BLOCKING_POLICIES=(--tmpfs /etc/chromium/policies/managed:mode=0755)
DOM=$(docker run --rm --init --user 62000:62000 \
  --cap-drop ALL --security-opt no-new-privileges:true --security-opt "seccomp=$SECCOMP" \
  --tmpfs /tmp:mode=1777 --shm-size 256m -e HOME=/tmp -e TMPDIR=/tmp \
  "${WITHOUT_DEVTOOLS_BLOCKING_POLICIES[@]}" \
  "$IMAGE" timeout 60 chromium --headless --disable-gpu --dump-dom "data:text/html,<p>$MARKER</p>")
if ! grep -q "$MARKER" <<< "$DOM"; then
  printf '%s\n' "$DOM"
  echo "::error::Chromium did not render the test page"
  exit 1
fi
echo "Chromium rendered the test page with its sandbox under remote-browser/seccomp.json."

docker run --rm \
  --cap-drop ALL --cap-add NET_ADMIN --cap-add CHOWN --cap-add DAC_OVERRIDE \
  --security-opt no-new-privileges:true --tmpfs /run/nbc-connections \
  "$IMAGE" sh -c '
    node -e "require(\"net\").createServer((s) => s.resume()).listen(\"/run/nbc-connections/connections.sock\")" &
    until [ -S /run/nbc-connections/connections.sock ]; do sleep 0.2; done
    set +e
    timeout 5 ulogd -c /etc/ulogd.conf
    rc=$?
    if [ "$rc" -ne 124 ]; then
      echo "::error::ulogd exited with $rc instead of running its stack"
      exit 1
    fi
    echo "ulogd loaded its plugins and ran its stack."
  '
