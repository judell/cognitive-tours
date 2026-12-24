#!/bin/bash
# Run the viewer's verify scripts, four at a time, one result line each, as each finishes.
#
#   declare/tests/run-verify.sh            every script
#   declare/tests/run-verify.sh doors fit  only these
#   JOBS=1 declare/tests/run-verify.sh     one at a time
#
# While a change is being tried out, run only the scripts for what changed; run them all before
# the commit (CLAUDE.md). The scripts share one Chrome, which verify keeps and ends itself after
# 15 minutes idle, so there is nothing to stop here: another run may be using it.
#
# verify mounts a program outside its own tree at /__app__/, where the viewer's ../maps/<map>/
# finds nothing. So this links the repo into the Declare checkout's tree (my-apps/ct-repo-<pid>,
# a name of its own, so two copies of the repo can run at once), runs the viewer through the
# link, and takes the link away. DECLARE_HOME names the checkout
# (default: ../declarelang beside this repo, as declare/build.mjs has it).
#
# Not run here: readonly.mjs (needs the network and maps/fixture/ pushed), and
# accessibility.mjs, card-link-viewer.mjs and startup.mjs (Playwright, see declare/README.md).
set -u
repo="$(cd "$(dirname "$0")/../.." && pwd)"
home="${DECLARE_HOME:-$repo/../declarelang}"
tests="$repo/declare/tests"
plain="doors tour menus"
stubbed="write edit live diagrams tour-edit links appear fit log door view commit commit-state tour-width rename link-curves cross-out show-description select undo groups"
[ -f "$home/tools/verify.mjs" ] || { echo "No Declare checkout at $home (set DECLARE_HOME)"; exit 2; }
mkdir -p "$home/my-apps"
name="ct-repo-$$"
link="$home/my-apps/$name"
ln -sfn "$repo" "$link"
trap 'rm -f "$link"' EXIT
cd "$home" || exit 2
one() {
  local t="$1" fixtures line from=$SECONDS
  case " $plain " in *" $t "*) fixtures=() ;; *) fixtures=(--fixtures "$tests/stub") ;; esac
  line="$(node tools/verify.mjs "my-apps/$name/declare/app.declare" --assert "$tests/$t.mjs" ${fixtures[@]+"${fixtures[@]}"} 2>&1 | tail -1 | sed 's/.*app\.declare — //')"
  case "$line" in clean*) echo "ok    $t ($((SECONDS - from)) s)" ;; *) echo "FAIL  $t: $line"; return 1 ;; esac
}
export -f one
export plain tests name
# xargs exits 0 only when every script passed.
failed=0
results="$(printf '%s\n' ${*:-$plain $stubbed} | xargs -P "${JOBS:-4}" -n 1 /bin/bash -uc 'one "$1"' _ | tee /dev/stderr; exit "${PIPESTATUS[1]}")" || failed=1
echo "$(grep -c '^FAIL' <<< "$results") failed, $(grep -c '^ok' <<< "$results") ok, in $SECONDS s"
# A note only: the toolkit copies against the checkout's (quiet when it has none).
[ -d "$home/apps/explainers/toolkit" ] && ! diff -rq "$repo/declare/toolkit" "$home/apps/explainers/toolkit" >/dev/null 2>&1 &&
  echo "note: declare/toolkit differs from $home/apps/explainers/toolkit (see declare/README.md)"
[ "$failed" -eq 0 ]
