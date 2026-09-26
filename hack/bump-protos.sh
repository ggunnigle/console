#!/usr/bin/env bash
# Moves both upstream pins to each repository's current default-branch head,
# regenerates web/src/gen, and reports what the move changed on the wire
# (messages, fields, RPCs added or removed).
#
# mill is pinned as a git_repo ref in buf.gen.yaml; skift is pinned in go.mod
# (see buf.gen.yaml's header), so its half of this is `go get` and the diff
# is taken between the old and new module-cache directories.
#
# MILL_GIT_REPO overrides mill's upstream location, for proving this script
# against a reachable mirror when there is no GitHub read credential. skift
# comes through the Go module system, which needs `git` access to
# github.com/steading-ai/skift and GOPRIVATE set so the public checksum
# database is not consulted for a private module.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

MILL_GIT_REPO="${MILL_GIT_REPO:-https://github.com/steading-ai/mill}"
SKIFT_MODULE=github.com/steading-ai/skift
BUF_GEN=buf.gen.yaml
export GOPRIVATE="${GOPRIVATE:-github.com/steading-ai}"

old_mill_ref=$(awk '/git_repo: .*\/mill$/{f=1} f && /ref:/{print $2; exit}' "$BUF_GEN")
old_skift_version=$(go list -m -f '{{.Version}}' "$SKIFT_MODULE")
old_skift_dir=$(go list -m -f '{{.Dir}}' "$SKIFT_MODULE")

# `ls-remote <repo> HEAD` matches any ref ending in "HEAD" (so a mirror's
# refs/remotes/origin/HEAD also matches) — keep only the exact ref.
new_mill_ref=$(git ls-remote "$MILL_GIT_REPO" HEAD | awk '$2 == "HEAD" { print $1 }')

go get "$SKIFT_MODULE@main"
go mod tidy
new_skift_version=$(go list -m -f '{{.Version}}' "$SKIFT_MODULE")
new_skift_dir=$(go list -m -f '{{.Dir}}' "$SKIFT_MODULE")

echo "mill:  $old_mill_ref -> $new_mill_ref"
echo "skift: $old_skift_version -> $new_skift_version"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

buf build "$MILL_GIT_REPO#format=git,ref=$old_mill_ref,subdir=proto" --type 'mill.v1.**' --type 'harness.v1.**' -o "$tmp/mill-old.json#format=json"
buf build "$MILL_GIT_REPO#format=git,ref=$new_mill_ref,subdir=proto" --type 'mill.v1.**' --type 'harness.v1.**' -o "$tmp/mill-new.json#format=json"
buf build "$old_skift_dir/proto" --type 'skift.v1.**' -o "$tmp/skift-old.json#format=json"
buf build "$new_skift_dir/proto" --type 'skift.v1.**' -o "$tmp/skift-new.json#format=json"

echo
echo "-- mill.v1 / harness.v1 --"
python3 hack/diff-protos.py "$tmp/mill-old.json" "$tmp/mill-new.json"
echo
echo "-- skift.v1 --"
python3 hack/diff-protos.py "$tmp/skift-old.json" "$tmp/skift-new.json"

sed -i "s|ref: $old_mill_ref|ref: $new_mill_ref|" "$BUF_GEN"

echo
echo "pins moved; regenerating..."
make --no-print-directory gen-protos
