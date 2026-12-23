#!/bin/bash
# Serve one interface build against a copy of the seeded review database.
#   REVIEW_DIR=/path docs/design-review/tools/serve.sh PORT WEB_ROOT NAME [SOURCE_ROOT]
# Use a new NAME for every run; an existing database is never replaced.
# SOURCE_ROOT is the checkout whose server code runs (public pages are rendered
# there), so an old version is photographed with its own server.
set -euo pipefail
port=$1 web=$2 name=$3
here="$(cd "$(dirname "$0")" && pwd)"
source_root=${4:-$(cd "$here/../../.." && pwd)}
data=${REVIEW_DIR:?set REVIEW_DIR to a folder on disk}/data
if [ -e "$data/$name.sqlite" ]; then
  echo "$data/$name.sqlite already exists; pick another NAME" >&2
  exit 1
fi
[ "$name" = seed ] || cp "$data/seed.sqlite" "$data/$name.sqlite"
cd "$source_root"
MYZILLA_DB="$data/$name.sqlite" MYZILLA_TOKEN=design-review-master-token-0123456789abcdef \
  MYZILLA_WEB_ROOT="$web" PORT="$port" HOST=127.0.0.1 \
  nohup nice -n 10 node --import tsx --import "$here/clock.mjs" src/index.ts >"$data/$name.log" 2>&1 &
echo $! >"$data/$name.pid"
for _ in $(seq 100); do
  curl -sf "http://127.0.0.1:$port/health" >/dev/null && exit 0
  sleep 0.2
done
echo "server $name did not start" >&2
exit 1
