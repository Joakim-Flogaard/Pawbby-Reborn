#!/bin/bash
# Start a Docker image of the app and check that it serves the login page.
# Usage: test-image.sh <image>
set -euo pipefail

container=$(docker run -d -p 127.0.0.1:3333:3333 "$1")
trap 'docker rm -f -v "$container" >/dev/null' EXIT

for _ in $(seq 60); do
  if curl -sf -o /dev/null http://127.0.0.1:3333/login; then
    echo "The app works on $(docker exec "$container" uname -m)"
    exit 0
  fi
  sleep 1
done

echo "The app did not start:"
docker logs "$container"
exit 1
