#!/usr/bin/env bash
# Tests for scripts/release-tag.sh + scripts/release-plan.sh in a throwaway git repo.
# Run: bash scripts/release-plan.test.sh   (CI runs it in ci.yml)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"

git init -q -b main
git config user.name test
git config user.email test@example.com
git config commit.gpgsign false
git config tag.gpgsign false

fails=0
check() { # check <label> <expected> <actual>
  if [[ "$2" == "$3" ]]; then
    echo "ok   - $1"
  else
    echo "FAIL - $1"
    echo "       expected: [$2]"
    echo "       actual:   [$3]"
    fails=$((fails + 1))
  fi
}
commit() { git commit -q --allow-empty -m "$1" ${2:+-m "$2"}; }
plan() { bash "$here/release-plan.sh" | tr '\n' ' ' | sed 's/ $//'; }
tag_of() { git tag --points-at "$1" | tr '\n' ' ' | sed 's/ $//'; }

# ---- release-tag.sh: subject → tag -------------------------------------------------
commit "init"
git tag -a v0.3 -m "Phase 3" HEAD
t() { bash "$here/release-tag.sh" "$1"; }
check "phase-N → v0.N" "v0.4" "$(t 'phase-4: bookings (#9)')"
check "Phase N capitalised" "v0.3.1" "$(t 'Phase 3: again')"
check "fix → patch of newest" "v0.3.1" "$(t 'fix: crash')"
check "hotfix(scope)" "v0.3.1" "$(t 'hotfix(sync): retry')"
check "docs → none" "" "$(t 'docs: tick')"
check "ci → none" "" "$(t 'ci: x')"
check "skip marker" "" "$(t 'phase-4: x [skip release]')"
check "empty subject" "" "$(t '')"

# ---- release-plan.sh ---------------------------------------------------------------
# 1. Squash merge of a phase PR.
commit "phase-4: bookings, checklist (#9)"
check "squash merge tags v0.4" "v0.4" "$(plan)"
check "tag points at the squash commit" "v0.4" "$(tag_of HEAD)"
check "tag message is the PR title" "phase-4: bookings, checklist (#9)" \
  "$(git tag -l --format='%(contents:subject)' v0.4)"

# 2. Re-running on an already released HEAD does nothing.
check "re-run is a no-op" "" "$(plan)"

# 3. "Create a merge commit" — the subject is generic, the PR title is in the body.
git switch -q -c phase-5
commit "wip 1"
commit "phase-5: should not be read from the branch"
git switch -q main
git merge -q --no-ff phase-5 -m "Merge pull request #10 from someone/phase-5" -m "phase-5: Today v2"
check "merge commit uses the PR title from the body" "v0.5" "$(plan)"
check "branch commits are never tagged" "" "$(tag_of phase-5)"

# 4. Local "git merge" with the old "Merge phase-N: …" subject.
git switch -q -c phase-6
commit "work"
git switch -q main
git merge -q --no-ff phase-6 -m "Merge phase-6: offline maps"
check "local merge subject" "v0.6" "$(plan)"

# 5. Several merges land before a run (a queued run was cancelled): all are caught up,
#    in order, and a fix after a phase release patches THAT phase.
commit "fix: expense crash (#12)"
commit "docs: notes (#13)"
commit "phase-7: reports (#14)"
commit "hotfix: typo in report (#15)"
commit "chore: deps (#16)"
check "catch-up tags every missed release in order" "v0.6.1 v0.7 v0.7.1" "$(plan)"
check "nothing tagged on non-release commits" "" "$(tag_of HEAD)"

# 6. Phase re-merged after its release → next patch, not a duplicate tag.
commit "phase-7: follow-up (#17)"
check "phase already released → patch" "v0.7.2" "$(plan)"

# 6b. Squash merge with the repo title set to "Default commit message": GitHub makes a
#     ONE-parent commit whose subject is STILL "Merge pull request #N …" and the PR title
#     sits in the body — this exact shape silently skipped v0.6 in production (2026-11-29).
commit "Merge pull request #20 from someone/phase-8" "phase-8: smart import"
check "squash with merge-style subject reads the body" "v0.8" "$(plan)"

# 7. Repo without any release yet: only the tip is considered.
cd "$(mktemp -d)"
git init -q -b main
git config user.name test
git config user.email test@example.com
commit "phase-1: first"
commit "phase-2: second"
check "no prior tag → tip only" "v0.2" "$(plan)"

echo
if ((fails > 0)); then
  echo "$fails test(s) failed"
  exit 1
fi
echo "all release script tests passed"
