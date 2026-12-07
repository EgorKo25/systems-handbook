#!/bin/sh
set -eu
printf 'boot config=%s\n' "$(cat /app/settings.txt)"
trap 'exit 0' TERM INT
while :; do sleep 1; done
