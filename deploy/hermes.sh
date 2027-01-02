#!/usr/bin/env bash
# Publish a tested local preview image to the private game host.
set -euo pipefail
tag=${1:?Usage: deploy/hermes.sh RELEASE [ASSET_DIRECTORY]}
assets=${2:-}
[[ $tag =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$ ]] || exit 2
[[ -z $assets || $assets =~ ^assets-[a-zA-Z0-9_-]+$ ]] || exit 2
image=dawn-to-orbit:$tag
id=$(docker image inspect "$image" --format '{{.Id}}')
remote=(ssh -o BatchMode=yes -o ConnectTimeout=10 hermes-srv)
if ! "${remote[@]}" "docker image inspect $image --format '{{.Id}}' 2>/dev/null" | grep -Fxq "$id"; then
  docker save "$image" | gzip -1 | "${remote[@]}" docker load
fi
"${remote[@]}" bash -s -- "$image" "$id" "$assets" <<'REMOTE'
set -euo pipefail
[[ $(hostname -s) == hermes-srv ]]
umask 077
# Folder, Compose project and volume keep the former project name. Renaming
# them would start the service without its saved matches and backups.
mkdir -p ~/earth-empire
cd ~/earth-empire
exec 9>.deploy.lock
flock -n 9
[[ $(docker image inspect "$1" --format '{{.Id}}') == "$2" ]]
ip=$(tailscale ip -4)
[[ $ip =~ ^100\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
assets=${3:-}
if [[ -z $assets && -f current.env ]]; then
  assets=$(sed -n 's/^ASSETS=//p' current.env)
fi
[[ $assets =~ ^assets-[a-zA-Z0-9_-]+$ ]]
for folder in actor-preview model-preview; do test -s "$assets/$folder/index.json"; done
cat >next.yaml <<'YAML'
services:
  earth:
    image: ${IMAGE:?}
    ports:
      - "${BIND:?}:32944:8080"
    environment:
      EARTH_PACE: reference
    restart: unless-stopped
    volumes:
      - matches:/data
      - ./${ASSETS:?}/model-preview:/app/web/model-preview:ro
      - ./${ASSETS:?}/actor-preview:/app/web/actor-preview:ro
    logging:
      options:
        max-size: "10m"
        max-file: "3"
volumes:
  matches:
YAML
printf 'IMAGE=%s\nBIND=%s\nASSETS=%s\n' "$1" "$ip" "$assets" >next.env
compose(){ docker compose -p earth-empire --env-file "$1.env" -f "$1.yaml" "${@:2}"; }
compose next config -q
old=$(compose next ps -q earth)
if [[ -n $old ]]; then
  if [[ $(docker inspect "$old" --format '{{.Image}} {{.State.Health.Status}}') == "$2 healthy" ]] &&
     cmp -s current.env next.env && cmp -s current.yaml next.yaml; then
    echo 'Already running'; exit 0
  fi
  active=$(docker exec "$old" cat /proc/net/tcp /proc/net/tcp6 | awk '$2 ~ /:1F90$/ && $4=="01"{n++}END{print n+0}')
  if ((active)); then
    echo "Update deferred: $active active connection(s)" >&2; exit 75
  fi
  mkdir -p backups
  docker exec "$old" tar -C /data -czf - . >"backups/$(date -u +%Y%m%dT%H%M%SZ).tgz"
fi
if ! compose next up -d --wait --wait-timeout 90 --pull never ||
   ! curl --max-time 8 -fsS "http://$ip:32944/health" >/dev/null; then
  if [[ -f current.env ]]; then compose current up -d --wait --pull never; fi
  exit 1
fi
for suffix in env yaml; do
  if [[ -f current.$suffix ]]; then cp current.$suffix previous.$suffix; fi
  mv next.$suffix current.$suffix
done
echo "$1 running on http://$ip:32944/"
REMOTE
