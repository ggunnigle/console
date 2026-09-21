#!/usr/bin/env bash
# Moves buf.gen.yaml's two git_repo refs to each upstream's current
# default-branch head, regenerates web/src/gen, and reports what the move
# changed on the wire (messages, fields, RPCs added or removed).
#
# MILL_GIT_REPO / DAGGER_GIT_REPO override the upstream location. This
# environment has no GitHub read credential for steading-ai/{mill,dagger}
# (see docs/adrs/003), so proving this script works means pointing it at a
# reachable git remote instead — a local mirror or scratch clone — via
# these two variables; the defaults are the real upstreams.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

MILL_GIT_REPO="${MILL_GIT_REPO:-https://github.com/steading-ai/mill}"
DAGGER_GIT_REPO="${DAGGER_GIT_REPO:-https://github.com/steading-ai/dagger}"
BUF_GEN=buf.gen.yaml

old_mill_ref=$(awk '/git_repo: .*\/mill$/{f=1} f && /ref:/{print $2; exit}' "$BUF_GEN")
old_dagger_ref=$(awk '/git_repo: .*\/dagger$/{f=1} f && /ref:/{print $2; exit}' "$BUF_GEN")

# `ls-remote <repo> HEAD` matches any ref ending in "HEAD" (so a mirror's
# refs/remotes/origin/HEAD also matches) — keep only the exact ref.
new_mill_ref=$(git ls-remote "$MILL_GIT_REPO" HEAD | awk '$2 == "HEAD" { print $1 }')
new_dagger_ref=$(git ls-remote "$DAGGER_GIT_REPO" HEAD | awk '$2 == "HEAD" { print $1 }')

echo "mill:   $old_mill_ref -> $new_mill_ref"
echo "dagger: $old_dagger_ref -> $new_dagger_ref"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

buf build "$MILL_GIT_REPO#format=git,ref=$old_mill_ref,subdir=proto" --type 'mill.v1.**' --type 'harness.v1.**' -o "$tmp/mill-old.json#format=json"
buf build "$MILL_GIT_REPO#format=git,ref=$new_mill_ref,subdir=proto" --type 'mill.v1.**' --type 'harness.v1.**' -o "$tmp/mill-new.json#format=json"
buf build "$DAGGER_GIT_REPO#format=git,ref=$old_dagger_ref,subdir=proto" --type 'dagger.v1.**' -o "$tmp/dagger-old.json#format=json"
buf build "$DAGGER_GIT_REPO#format=git,ref=$new_dagger_ref,subdir=proto" --type 'dagger.v1.**' -o "$tmp/dagger-new.json#format=json"

echo
echo "-- mill.v1 / harness.v1 --"
python3 hack/diff-protos.py "$tmp/mill-old.json" "$tmp/mill-new.json"
echo
echo "-- dagger.v1 --"
python3 hack/diff-protos.py "$tmp/dagger-old.json" "$tmp/dagger-new.json"

sed -i "s|ref: $old_mill_ref|ref: $new_mill_ref|" "$BUF_GEN"
sed -i "s|ref: $old_dagger_ref|ref: $new_dagger_ref|" "$BUF_GEN"

echo
echo "buf.gen.yaml pins moved; regenerating..."
buf generate
