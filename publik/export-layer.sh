#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
#
# Brings the layer in from the private dev checkout: exports its `publik/layer` branch with the same
# export and audit as fjenn/antichat (tools/antichat/public-export.sh), copies it over this repository
# (keeping publik/, .github/, .assets/, README.md and AGENTS.md, which only live here), then checks that only
# layer files differ from fjenn/antichat. Review `git status`, commit, push.
#   publik/export-layer.sh [DEV_CHECKOUT]   (default ~/antichat-mobile, on branch publik/layer)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
DEV="${1:-$HOME/antichat-mobile}"
[[ "$(git -C "$DEV" branch --show-current)" == publik/layer ]] || { echo "export-layer: $DEV is not on publik/layer" >&2; exit 1; }
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
(cd "$DEV" && tools/antichat/public-export.sh "$T") | tail -1
rsync -a --delete --exclude .git --exclude /publik/ --exclude /.github/ --exclude /README.md --exclude /AGENTS.md --exclude /.assets/ "$T/" ./
git fetch -q --no-tags https://github.com/fjenn/antichat.git main
extra="$({ git diff --name-only FETCH_HEAD; git ls-files --others --exclude-standard; } | sort -u | grep -vxF -f publik/layer-files.txt || true)"
[[ -z "$extra" ]] || { echo "export-layer: files outside the layer (add them to publik/layer-files.txt if they belong to it):" >&2; echo "$extra" >&2; exit 1; }
echo "export-layer: ok"
