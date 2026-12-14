#!/usr/bin/env bash
# dispatch verify, shared-checkout mode: workers edit the main checkout and never commit.
# Usage: verify-shared.sh <base-sha> [boundary ...]
# Pass the union of all units' boundaries. A boundary is a file path, or a directory prefix ending in "/".
# Exit 0 = pass, 1 = fail. Reading the diff and running checks stay with the caller.

set -u
base=${1:?usage: verify-shared.sh <base-sha> [boundary ...]}
shift
fail=0
bad() { echo "FAIL: $*"; fail=1; }

head=$(git rev-parse HEAD)
[[ $head == $(git rev-parse "$base") ]] || bad "HEAD moved from $base to $head (workers must not commit)"
(($# > 0)) || bad "no boundary given; shared mode requires one"

echo "changed:"
while IFS= read -r -d '' entry; do
    path=${entry:3}
    # Untracked char devices are sandbox dotfile stubs, not worker output.
    [[ $entry == '?? '* && -c $path ]] && continue
    echo "  $entry"
    ok=0
    for b in "$@"; do
        if [[ $b == */ ]]; then [[ $path == "$b"* ]] && ok=1; else [[ $path == "$b" ]] && ok=1; fi
    done
    ((ok)) || bad "outside boundary: $path"
done < <(git status --porcelain=v1 -z -uall)

((fail)) && exit 1
echo "PASS"
