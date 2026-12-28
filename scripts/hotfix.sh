#!/usr/bin/env bash
# hotfix.sh — start a hotfix branch from an immutable release tag and backport
# the hotfix commits onto main through a PR branch.
#
# Usage:
#   bash scripts/hotfix.sh start <tag> <slug>
#       Creates hotfix/vX.Y.(Z+1) branched strictly from the immutable tag.
#   bash scripts/hotfix.sh backport <tag> [--slug <slug>]
#       Cherry-picks the hotfix commits onto fix/hotfix-<tag>-<slug> from main.
#
# The hotfix branch runs the same release gate as a release candidate; the tag
# is created only by release.yml (workflow_dispatch, mode=hotfix) after the
# gate is green on the exact commit. Never move or delete a published tag.
set -euo pipefail

usage() {
  sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
}

next_patch() {
  local tag="$1"
  local major minor patch
  IFS=. read -r major minor patch <<<"${tag#v}"
  echo "v${major}.${minor}.$((patch + 1))"
}

cmd="${1:-}"
shift || true

case "$cmd" in
  start)
    tag="${1:-}"; slug="${2:-}"
    [ -n "$tag" ] && [ -n "$slug" ] || usage
    if ! printf '%s' "$tag" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$'; then
      echo "hotfix: <tag> must be a stable semver tag (vX.Y.Z), got: $tag" >&2
      exit 2
    fi
    next="$(next_patch "$tag")"
    branch="hotfix/${next}"
    git fetch --tags origin
    git rev-parse -q --verify "refs/tags/${tag}" >/dev/null || { echo "hotfix: tag ${tag} not found" >&2; exit 1; }
    git checkout -b "$branch" "$tag"
    echo "hotfix: created ${branch} from ${tag}"
    echo "next: commit the fix, push ${branch}, then dispatch release.yml with mode=hotfix version=${next} ref=${branch}"
    echo "after release: bash scripts/hotfix.sh backport ${tag} --slug ${slug}"
    ;;
  backport)
    tag="${1:-}"; shift || true
    slug="hotfix"
    while [ $# -gt 0 ]; do
      case "$1" in
        --slug) slug="$2"; shift 2 ;;
        *) echo "hotfix: unknown option $1" >&2; exit 2 ;;
      esac
    done
    [ -n "$tag" ] || usage
    next="$(next_patch "$tag")"
    hotfix_branch="hotfix/${next}"
    backport_branch="fix/hotfix-${tag}-${slug}"
    git fetch origin
    git rev-parse -q --verify "origin/${hotfix_branch}" >/dev/null || { echo "hotfix: origin/${hotfix_branch} not found" >&2; exit 1; }
    git checkout -b "$backport_branch" origin/main
    git cherry-pick "${tag}..origin/${hotfix_branch}"
    echo "hotfix: cherry-picked ${tag}..origin/${hotfix_branch} onto ${backport_branch}"
    echo "next: push ${backport_branch} and open a PR to main (independent review + required checks)"
    ;;
  *)
    usage
    ;;
esac
