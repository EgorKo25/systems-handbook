#!/usr/bin/env bash
set -euo pipefail

fixture=$(cd -- "$(dirname -- "$0")" && pwd)
context=$(docker context show)
endpoint=$(docker context inspect "$context" --format '{{.Endpoints.docker.Host}}')
[[ "$endpoint" == unix://* ]] || { echo 'Use a local UNIX Docker daemon.' >&2; exit 1; }
scratch=$(mktemp -d /tmp/tehatlas-compose-watch.XXXXXXXX)
suffix=${scratch##*.}
project="tehatlas-watch-${suffix,,}"
engine=(docker --context "$context")
compose=("${engine[@]}" compose --ansi never --progress plain --project-name "$project"
         --project-directory "$scratch" --file "$scratch/compose.yaml")
export COMPOSE_PROJECT_NAME="$project" BASE_IMAGE="${BASE_IMAGE:-alpine:latest}"
image_tag="$project-configdemo:watchlab"
before_tag="$project-configdemo:watch-before"
watch_pid=
setup_started=0

stop_watch() {
    if [[ -n "$watch_pid" ]]; then
        kill -TERM "$watch_pid" 2>/dev/null || true
        wait "$watch_pid" 2>/dev/null || true
        watch_pid=
    fi
}

cleanup() {
    local rc=$? tag
    trap - EXIT
    set +e
    stop_watch
    if (( rc != 0 )) && [[ -s "$scratch/watch.log" ]]; then
        cat "$scratch/watch.log" >&2
    fi
    if (( setup_started )); then
        if ! timeout 15s "${compose[@]}" down --timeout 3; then rc=1; fi
        for tag in "$image_tag" "$before_tag"; do
            if "${engine[@]}" image inspect "$tag" >/dev/null 2>&1; then
                if ! "${engine[@]}" image rm "$tag"; then rc=1; fi
            fi
        done
        if [[ -n "$("${engine[@]}" ps -aq --filter "label=com.docker.compose.project=$project")" ]] ||
            "${engine[@]}" image inspect "$image_tag" >/dev/null 2>&1 ||
            "${engine[@]}" image inspect "$before_tag" >/dev/null 2>&1; then
            printf 'cleanup incomplete for %s\n' "$project" >&2
            rc=1
        else
            printf 'cleanup project=%s containers=0 image_tags=removed\n' "$project"
        fi
    fi
    rm -rf -- "$scratch"
    exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

cp "$fixture"/{compose.yaml,Dockerfile,settings.txt,start.sh} "$scratch/"
if "${engine[@]}" image inspect "$image_tag" >/dev/null 2>&1 ||
    "${engine[@]}" image inspect "$before_tag" >/dev/null 2>&1 ||
    [[ -n "$("${engine[@]}" ps -aq --filter "label=com.docker.compose.project=$project")" ]]; then
    echo "Project name collision: $project" >&2
    exit 1
fi

printf 'date_msk='
TZ=Europe/Moscow date -Iseconds
"${compose[@]}" version
"${engine[@]}" version --format 'engine={{.Server.Version}} platform={{.Server.Os}}/{{.Server.Arch}}'
printf 'project=%s base=%s\n' "$project" "$BASE_IMAGE"
"${engine[@]}" image inspect "$BASE_IMAGE" --format 'base_id={{.Id}} base_digests={{json .RepoDigests}}'

setup_started=1
timeout 45s "${compose[@]}" build --pull=false configdemo
timeout 30s "${compose[@]}" up -d --no-build --pull never configdemo

inspect() {
    "${engine[@]}" inspect --type container "$1" --format \
        '{{.Id}}|{{.Image}}|{{.State.StartedAt}}|{{len .Mounts}}|{{.HostConfig.NetworkMode}}|{{len .HostConfig.PortBindings}}'
}
cid=$("${compose[@]}" ps -q configdemo)
IFS='|' read -r before_id before_image before_started before_mounts before_network before_ports \
    <<<"$(inspect "$cid")"
before_file=$("${engine[@]}" exec "$cid" cat /app/settings.txt)
before_log=$("${compose[@]}" logs --no-color --no-log-prefix configdemo)
[[ "$before_file" == alpha && "$before_log" == 'boot config=alpha' ]]
[[ "$before_mounts" == 0 && "$before_network" == none && "$before_ports" == 0 ]]
printf 'before container_id=%s image_id=%s StartedAt=%s mounts=%s network=%s port_bindings=%s\n' \
    "$before_id" "$before_image" "$before_started" "$before_mounts" "$before_network" "$before_ports"
printf 'before file=%s startup=%s\n' "$before_file" "$before_log"

timeout --kill-after=3s 50s "${compose[@]}" watch --no-up configdemo >"$scratch/watch.log" 2>&1 &
watch_pid=$!
end=$((SECONDS + 15))
while ! grep -Fq 'Watch enabled' "$scratch/watch.log"; do
    if (( SECONDS >= end )) || ! kill -0 "$watch_pid" 2>/dev/null; then
        echo 'Watch did not report readiness within 15s.' >&2
        exit 1
    fi
    sleep .2
done
grep -F 'Watch enabled' "$scratch/watch.log"
printf 'beta\n' > "$scratch/settings.txt"
printf 'host file changed: alpha -> beta\n'

end=$((SECONDS + 20))
while (( SECONDS < end )); do
    after_cid=$("${compose[@]}" ps -q configdemo)
    if [[ -n "$after_cid" ]] && after_state=$(inspect "$after_cid") &&
        after_file=$("${engine[@]}" exec "$after_cid" cat /app/settings.txt 2>/dev/null) &&
        after_log=$("${compose[@]}" logs --no-color --no-log-prefix configdemo); then
        IFS='|' read -r after_id after_image after_started after_mounts after_network after_ports <<<"$after_state"
        if [[ "$after_started" != "$before_started" && "$after_file" == beta &&
            "$after_log" == *'boot config=beta'* ]]; then
            break
        fi
    fi
    sleep .2
done
[[ "${after_file:-}" == beta && "${after_log:-}" == *'boot config=beta'* ]]
[[ "$after_id" == "$before_id" && "$after_image" == "$before_image" && "$after_started" != "$before_started" ]]
[[ "$after_mounts" == 0 && "$after_network" == none && "$after_ports" == 0 ]]
printf 'after container_id=%s image_id=%s StartedAt=%s mounts=%s network=%s port_bindings=%s\n' \
    "$after_id" "$after_image" "$after_started" "$after_mounts" "$after_network" "$after_ports"
printf 'after file=%s\nstartup log:\n%s\n' "$after_file" "$after_log"
grep -Ei 'sync|restart' "$scratch/watch.log"

image_file=$(timeout 10s "${engine[@]}" run --rm --network none --pull never --entrypoint /bin/cat \
    "$image_tag" /app/settings.txt)
[[ "$image_file" == alpha ]]
printf 'file in a fresh container from the same image=%s\n' "$image_file"
printf 'PASS file synchronized, same container restarted, same image retained\n'

stop_watch
printf 'watcher stopped before build control\n'
"${engine[@]}" image tag "$before_image" "$before_tag"
timeout 45s "${compose[@]}" up --build -d --pull never configdemo
control_cid=$("${compose[@]}" ps -q configdemo)
IFS='|' read -r control_id control_image control_started control_mounts control_network control_ports \
    <<<"$(inspect "$control_cid")"
control_file=$("${engine[@]}" exec "$control_cid" cat /app/settings.txt)
control_log=$("${compose[@]}" logs --no-color --no-log-prefix configdemo)
[[ "$control_id" != "$before_id" && "$control_image" != "$before_image" ]]
[[ "$control_file" == beta && "$control_log" == 'boot config=beta' ]]
[[ "$control_mounts" == 0 && "$control_network" == none && "$control_ports" == 0 ]]
printf 'build_control container_id=%s image_id=%s StartedAt=%s mounts=%s network=%s port_bindings=%s\n' \
    "$control_id" "$control_image" "$control_started" "$control_mounts" "$control_network" "$control_ports"
printf 'build_control file=%s startup=%s\n' "$control_file" "$control_log"
printf 'PASS control rebuilt the image and recreated the container\n'
