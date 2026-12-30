#!/bin/sh
# Report to the studio from a shell.   sh client.sh <id> '<json>'
set -e
folder="${STATIONSIDE_HOME:-$HOME/.stationside}/reports"
id="${1:-example-shell}"
json="${2:-{\"name\": \"Example in shell\", \"activity\": \"Says hello\"\}}"
mkdir -p "$folder"
printf '%s\n' "$json" > "$folder/$id.$$.tmp"
mv -f "$folder/$id.$$.tmp" "$folder/$id.json"
