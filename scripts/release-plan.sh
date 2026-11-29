#!/usr/bin/env bash
# Tag every release commit on main that is not tagged yet (used by release.yml).
#
#   scripts/release-plan.sh   → creates annotated tags locally (does NOT push) and prints
#                               them oldest → newest, one per line; nothing when no release
#
# Why not just HEAD: GitHub keeps only ONE pending run per concurrency group, so with
# merges landing close together a queued run can be cancelled and its commit would never
# be released. Scanning everything since the newest release tag makes the next run catch
# up on whatever a cancelled run missed.
#
# Scope: main's first-parent history after the newest reachable v* tag (the phase-branch
# commits brought in by a merge commit are never looked at). The tag for each commit
# comes from scripts/release-tag.sh, applied in order so a fix after a phase release gets
# that phase's next patch. Requires git user.name/email to be configured (annotated tags).
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The release subject of a commit: the PR title, however it was merged.
#   squash / rebase      → the commit subject ("phase-4: … (#9)")
#   "Create merge commit" → subject is "Merge pull request #9 from user/phase-4" and the
#                          PR title is the first non-empty line of the body
#   squash with the repo → SAME "Merge pull request #9 …" subject (the PR title again in
#   title set to "Default    the body) but only ONE parent — so the subject pattern must be
#   commit message"          checked BEFORE the parent count, or the release is silently
#                          skipped (happened for real: v0.6 missed, 2026-11-29)
#   local "git merge"    → "Merge phase-2: …" → strip the "Merge " prefix
release_subject() {
  local c="$1" subject parents
  subject="$(git log -1 --format=%s "$c")"
  if [[ "$subject" =~ ^Merge\ pull\ request\ \#[0-9]+\ from\  ]]; then
    git log -1 --format=%b "$c" | sed -n '/[^[:space:]]/{p;q;}'
    return
  fi
  parents="$(git rev-list --parents -n 1 "$c" | wc -w)"
  if ((parents > 2)); then
    if [[ "$subject" =~ ^Merge\ (.+)$ ]]; then
      echo "${BASH_REMATCH[1]}"
      return
    fi
  fi
  echo "$subject"
}

base="$(git describe --tags --abbrev=0 --match 'v[0-9]*' HEAD 2>/dev/null || true)"
if [[ -n "$base" ]]; then
  commits="$(git rev-list --first-parent --reverse "$base..HEAD")"
else
  commits="$(git rev-parse HEAD)" # no release yet: only consider the tip
fi

for c in $commits; do
  if git tag --points-at "$c" | grep -qE '^v[0-9]'; then continue; fi
  subject="$(release_subject "$c")"
  tag="$(bash "$here/release-tag.sh" "$subject")"
  [[ -z "$tag" ]] && continue
  git tag -a "$tag" -m "$subject" "$c"
  echo "$tag"
done
