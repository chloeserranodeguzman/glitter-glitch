#!/bin/sh
# Keeps mac/install.sh, and this file, the same as in Cratebender, where they are changed.
#   sh mac/shared.sh        fails when the copies here are behind. Part of the check before a push
#   sh mac/shared.sh copy   gets the newest ones. Then try the app, and commit them
cd "$(dirname "$0")/.." || exit 1
unset $(git rev-parse --local-env-vars)
from=$(git remote get-url origin 2>/dev/null | sed -E 's#[^/:]+$#crate-bender#')
case "$(git remote get-url origin 2>/dev/null)" in *crate-bender | *crate-bender.git) exit 0 ;; esac # this is where they are changed

new=$(mktemp -d) || exit 1
trap 'rm -rf "$new"' EXIT
git init -q "$new" && GIT_TERMINAL_PROMPT=0 git -C "$new" fetch -q --depth=1 "$from" main 2>/dev/null \
  && git -C "$new" checkout -q FETCH_HEAD -- mac/install.sh mac/shared.sh 2>/dev/null \
  || { echo "Whether mac/install.sh is up to date could not be checked: Cratebender's could not be read from GitHub."; [ "${1:-}" != copy ]; exit; }

behind=
for file in mac/install.sh mac/shared.sh; do
  cmp -s "$new/$file" "$file" && continue
  behind="$behind $file"
  [ "${1:-}" != copy ] || cp "$new/$file" "$file"
done
[ -n "$behind" ] || { echo "The Mac installer is the same as Cratebender's."; exit 0; }
[ "${1:-}" = copy ] && { echo "Copied from Cratebender:$behind"; exit 0; }
echo "Not the same as Cratebender's:$behind. Run: sh mac/shared.sh copy"
echo "A change made here belongs in Cratebender first, so make it there."
exit 1
