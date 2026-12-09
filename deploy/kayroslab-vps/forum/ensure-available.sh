#!/usr/bin/env bash
# Invoked on the production host before publishing to the existing forum.
set -euo pipefail
host=forum.gtmgrowth.kayroslab.com
name=gtmgrowth-forum
share=/var/discourse/shared/gtmgrowth-forum
socket=$share/nginx.http.sock
fail() { echo "$*" >&2; exit 1; }

exec 9>/run/lock/gtmgrowth-forum.lock
flock -w 20 9 || fail 'Another forum operation holds the lock.'
id=$(docker container inspect -f '{{.Id}}' "$name") || fail 'The existing forum container is missing.'
[[ $(docker inspect -f '{{index .Config.Labels "com.kayroslab.service"}}' "$id") == "$name" ]] ||
    fail 'Unexpected forum container label.'
[[ $(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/shared"}}{{.Source}}{{end}}{{end}}' "$id") == "$share" ]] ||
    fail 'Unexpected forum data mount.'
[[ -f "$share/.gtmgrowth-forum-managed" && -s "$share/postgres_data/PG_VERSION" ]] ||
    fail 'Forum data or its ownership marker is missing.'
command -v curl >/dev/null && command -v python3 >/dev/null || fail 'Missing curl or python3 for forum probes.'

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
docker_root=$(docker info --format '{{.DockerRootDir}}')
available_kib() { df -Pk "$1" | awk 'NR == 2 {print $4}'; }
disk_report() {
    data_free=$(available_kib "$share")
    docker_free=$(available_kib "$docker_root")
    [[ "$data_free" =~ ^[0-9]+$ && "$docker_free" =~ ^[0-9]+$ ]] || fail 'Cannot measure free disk space.'
    echo "Available KiB: forum data=$data_free docker=$docker_free"
}
state() { docker inspect -f '{{.State.Status}}' "$id"; }
started_at() { docker inspect -f '{{.State.StartedAt}}' "$id"; }
state_report() {
    docker inspect -f 'Forum state={{.State.Status}} oom={{.State.OOMKilled}} exit={{.State.ExitCode}} restarts={{.RestartCount}}' "$id"
}

# Both routes are anonymous. Keep response bodies out of CI logs.
probe() {
    local route=$1 base="https://$host" code page
    local -a options=(--noproxy '*' --connect-timeout 2 --max-time 6 --silent)
    if [[ $route == socket ]]; then
        base=http://localhost
        options+=(--unix-socket "$socket" -H "Host: $host" -H 'X-Forwarded-Proto: https')
    else
        options+=(--resolve "$host:443:127.0.0.1")
    fi
    code=$(curl "${options[@]}" -o "$work/status" -w '%{http_code}' "$base/srv/status") || code=000
    page=$(curl "${options[@]}" -o "$work/topics" -w '%{http_code}' "$base/latest.json") || page=000
    probe_result="$route /srv/status=$code /latest.json=$page"
    [[ $code == 200 && $page == 200 && $(<"$work/status") == ok ]] &&
        python3 -c 'import json,sys; sys.exit(not isinstance(json.load(sys.stdin)["topic_list"]["topics"], list))' < "$work/topics" 2>/dev/null
}

wait_for_socket() {
    local deadline=$((SECONDS + $1))
    while ! probe socket; do
        (( SECONDS < deadline )) || return 1
        sleep 5
    done
}

finish() {
    # A broken proxy or certificate must never restart a healthy container.
    echo "$probe_result (payloads verified)"
    if ! probe loopback; then
        fail "$probe_result (health or topic response failed). Inspect the forum HTTPS virtual host."
    fi
    echo "$probe_result (payloads verified)"
}

state_report
disk_report
initial_state=$(state)
initial_start=$(started_at)
if probe socket; then finish; exit 0; fi
echo "$probe_result (health or topic response failed)"

case "$initial_state" in
    created|exited) action=start ;;
    restarting) action=wait ;;
    running)
        # Let recently started processes finish booting, including PostgreSQL recovery.
        start_epoch=$(date -d "$initial_start" +%s) || fail 'Cannot determine container uptime.'
        if (( $(date +%s) - start_epoch < 300 )); then
            action=wait
        elif wait_for_socket 30; then
            finish; exit 0
        else
            action=restart
        fi
        ;;
    *) fail "Container state $initial_state requires operator inspection." ;;
esac

# Docker may already have started recovery during the probes.
if [[ $(state) != "$initial_state" || $(started_at) != "$initial_start" ]]; then action=wait; fi
if [[ $action != wait ]]; then
    disk_report
    # Leave at least 1 GiB for PostgreSQL recovery and logs on both filesystems.
    (( data_free >= 1048576 && docker_free >= 1048576 )) || fail 'Free disk is below 1 GiB. Forum recovery requires operator inspection.'
    if [[ $action == start ]]; then
        echo 'Starting the existing stopped forum container.'
        docker start "$id" >/dev/null
    else
        echo 'Direct forum probes failed repeatedly. Restarting the existing forum container once.'
        docker restart --time 60 "$id" >/dev/null
    fi
else
    echo 'Waiting for the forum container already in recovery.'
fi
if ! wait_for_socket 300; then
    echo "$probe_result (health or topic response failed)"
    if probe loopback; then echo "$probe_result (payloads verified)"; else echo "$probe_result (health or topic response failed)"; fi
    state_report
    disk_report
    fail 'Direct forum health did not recover. Inspect the forum container and its PostgreSQL, Rails and nginx logs.'
fi
finish
