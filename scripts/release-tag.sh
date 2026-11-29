#!/usr/bin/env bash
# Decide the release tag for a commit landing on main (used by .github/workflows/release.yml).
#
#   scripts/release-tag.sh "<commit subject>"   → prints the tag to create, or nothing
#
# Rules (the squash-merge subject is the PR title, e.g. "phase-4: … (#9)"):
#   phase-N: …        → v0.N, or the next patch v0.N.K+1 if v0.N already exists
#   fix: / hotfix: …  → next patch of the newest release (v0.4 → v0.4.1 → v0.4.2)
#   anything else     → no release (docs:, ci:, chore:, …)
#   "[skip release]" anywhere in the subject → no release
# Existing tags are read from the local repo — fetch tags before calling.
set -euo pipefail

subject="${1:-}"
[[ -z "$subject" || "$subject" == *"[skip release]"* ]] && exit 0

# Highest existing patch number for v0.<minor> (0 when only v0.<minor> exists, -1 when none).
highest_patch() {
  local minor="$1" best=-1 t p
  while IFS= read -r t; do
    [[ -z "$t" ]] && continue
    if [[ "$t" == "v0.$minor" ]]; then
      p=0
    elif [[ "$t" =~ ^v0\.$minor\.([0-9]+)$ ]]; then
      p="${BASH_REMATCH[1]}"
    else
      continue
    fi
    ((p > best)) && best=$p
  done < <(git tag --list "v0.$minor" "v0.$minor.*")
  echo "$best"
}

next_for_minor() {
  local minor="$1" best
  best=$(highest_patch "$minor")
  if ((best < 0)); then echo "v0.$minor"; else echo "v0.$minor.$((best + 1))"; fi
}

shopt -s nocasematch
if [[ "$subject" =~ ^phase[-\ ]?([0-9]+)[:\ ] ]]; then
  next_for_minor "$((10#${BASH_REMATCH[1]}))"
elif [[ "$subject" =~ ^(fix|hotfix)(\([^\)]*\))?!?: ]]; then
  # Newest minor that has a release; a fix with no release at all yet does nothing.
  latest=$(git tag --list 'v0.*' | sed -nE 's/^v0\.([0-9]+)(\.[0-9]+)?$/\1/p' | sort -n | tail -1)
  [[ -n "$latest" ]] && next_for_minor "$latest"
fi
exit 0
