#!/usr/bin/env bash
set -euo pipefail
unset GIT_DIR GIT_WORK_TREE GIT_COMMON_DIR GIT_INDEX_FILE
unset GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
unset GIT_CONFIG GIT_CONFIG_PARAMETERS GIT_CONFIG_COUNT
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null LC_ALL=C
export GIT_ATTR_NOSYSTEM=1

scratch=$(mktemp -d /tmp/tehatlas-worktree.XXXXXX)
trap 'rm -rf -- "$scratch"' EXIT

reason_for() {
    awk -v path="$1" '
        $0 == "worktree " path { found = 1; next }
        /^worktree / { found = 0 }
        found && /^prunable/ { print; exit }
    ' "$2"
}

exercise() {
    local main="$scratch/main" old="$scratch/live-old" moved="$scratch/live-new"
    local missing="$scratch/missing" index_path before_live before_missing
    git --version
    git init --quiet --template= -b main "$main"
    git -C "$main" config user.name 'Worktree fixture'
    git -C "$main" config user.email 'fixture@example.invalid'
    git -C "$main" config core.hooksPath /dev/null
    git -C "$main" config core.attributesFile /dev/null
    printf 'alpha=base\nbeta=base\n' > "$main/example.txt"
    git -C "$main" add example.txt
    git -C "$main" commit -qm base
    git -C "$main" worktree add --quiet -b live "$old"
    git -C "$main" worktree add --quiet -b gone "$missing"
    git -C "$old" commit --allow-empty -qm live
    git -C "$missing" commit --allow-empty -qm gone

    printf 'alpha=staged\nbeta=base\n' > "$old/example.txt"
    git -C "$old" add example.txt
    printf 'alpha=staged\nbeta=unstaged\n' > "$old/example.txt"
    git -C "$old" status --porcelain=v1 > "$scratch/status.before"
    test "$(cat "$scratch/status.before")" = 'MM example.txt'
    git -C "$old" diff --cached -- example.txt > "$scratch/staged.before"
    git -C "$old" diff -- example.txt > "$scratch/unstaged.before"
    git -C "$old" show :example.txt > "$scratch/index-content.before"
    cp -- "$old/example.txt" "$scratch/workfile.before"
    index_path=$(git -C "$old" rev-parse --path-format=absolute --git-path index)
    cp -- "$index_path" "$scratch/index.before"
    git -C "$old" rev-parse HEAD > "$scratch/live-head.before"
    git -C "$old" symbolic-ref HEAD > "$scratch/live-branch.before"
    git -C "$main" rev-parse HEAD > "$scratch/main-head.before"
    git -C "$main" symbolic-ref HEAD > "$scratch/main-branch.before"
    git -C "$main" show-ref --heads > "$scratch/refs.before"

    test -z "$(git -C "$missing" status --porcelain=v1)"
    mv -- "$old" "$moved"
    rm -r -- "$missing"
    test -f "$moved/.git"
    test ! -e "$old"
    test ! -e "$missing"

    printf '\nBefore repair\n'
    git -C "$main" worktree list --porcelain > "$scratch/list.before"
    cat "$scratch/list.before"
    before_live=$(reason_for "$old" "$scratch/list.before")
    before_missing=$(reason_for "$missing" "$scratch/list.before")
    test -n "$before_live"
    test "$before_live" = "$before_missing"
    printf '\nPrune dry run only, expire now\n'
    git -C "$main" worktree prune --dry-run --verbose --expire now > "$scratch/prune.before" 2>&1
    cat "$scratch/prune.before"
    rg -q 'Removing worktrees/live-old:' "$scratch/prune.before"
    rg -q 'Removing worktrees/missing:' "$scratch/prune.before"

    printf '\nRepair the known new path from main\n'
    git -C "$main" worktree repair "$moved"
    cmp -- "$scratch/index.before" "$index_path"
    git -C "$main" worktree list --porcelain > "$scratch/list.after"
    cat "$scratch/list.after"
    rg -Fxq "worktree $moved" "$scratch/list.after"
    if rg -Fxq "worktree $old" "$scratch/list.after"; then
        printf 'Unexpected old registration: %s\n' "$old" >&2
        return 1
    fi
    test -z "$(reason_for "$moved" "$scratch/list.after")"
    test "$(reason_for "$missing" "$scratch/list.after")" = "$before_missing"
    test ! -e "$missing"

    git -C "$moved" status --porcelain=v1 > "$scratch/status.after"
    git -C "$moved" diff --cached -- example.txt > "$scratch/staged.after"
    git -C "$moved" diff -- example.txt > "$scratch/unstaged.after"
    git -C "$moved" show :example.txt > "$scratch/index-content.after"
    git -C "$moved" rev-parse HEAD > "$scratch/live-head.after"
    git -C "$moved" symbolic-ref HEAD > "$scratch/live-branch.after"
    git -C "$main" rev-parse HEAD > "$scratch/main-head.after"
    git -C "$main" symbolic-ref HEAD > "$scratch/main-branch.after"
    git -C "$main" show-ref --heads > "$scratch/refs.after"
    for item in status staged unstaged index-content live-head live-branch main-head main-branch refs; do
        cmp -- "$scratch/$item.before" "$scratch/$item.after"
    done
    cmp -- "$scratch/workfile.before" "$moved/example.txt"
    printf '\nStatus after repair\n'
    cat "$scratch/status.after"
    printf '\nIndex content before and after (identical)\n'
    cat "$scratch/index-content.after"
    printf '\nWorking file before and after (identical)\n'
    cat "$moved/example.txt"
    printf '\nPASS: index bytes, staged and unstaged diffs, working file, HEAD and all branch refs unchanged\n'
}

# Only the name of the temporary directory is normalized in the log.
exercise 2>&1 | sed "s|$scratch|<tmp>|g"
