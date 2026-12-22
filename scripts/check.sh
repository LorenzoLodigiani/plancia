#!/bin/bash
# What has to pass before a pull request: CI, cloud sessions (the Stop hook) and people run this same script.
# It works from a fresh clone, with no keys. Exits with 1 if anything failed, and lists it at the end.
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PIDS=(); NAMES=(); N=0; DONE=0; FAILED=()
run() { # run <name> <folder> <command…>: in parallel; the output shows only when it fails
  local name=$1 dir=$2; shift 2
  N=$((N + 1)); ( cd "$dir" && "$@" ) > "$T/$N" 2>&1 < /dev/null & PIDS+=($!); NAMES+=("$name")
}
collect() {
  local i
  for i in "${!PIDS[@]}"; do
    if wait "${PIDS[$i]}"; then echo "ok  ${NAMES[$i]}"; else echo "NO  ${NAMES[$i]}"; FAILED+=("${NAMES[$i]}"); echo "---- ${NAMES[$i]}"; tail -n 40 "$T/$((i + 1 + DONE))"; echo "----"; fi
  done
  DONE=$N; PIDS=(); NAMES=()
}
same_review() { diff <(grep -vE "^(DOCUMENTS|RISKY|RISKY_FOCUS)=" scripts/review.sh) <(grep -vE "^(DOCUMENTS|RISKY|RISKY_FOCUS)=" template/scripts/review.sh); }
same_guard() { for f in guard.mjs guard.test.mjs on-stop.sh; do cmp ".claude/hooks/$f" "template/.claude/hooks/$f" || return 1; done; }
# The plugin ships the bundle: it must be the one the source builds.
bundle() { npm run build:cli && git diff --exit-code -- plugin/bin plugin/THIRD-PARTY-NOTICES.md; }

[ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
run "guard" . node --test .claude/hooks/guard.test.mjs template/.claude/hooks/guard.test.mjs
run "guard: the template has the same one" . same_guard
run "plancia-cli: the template runs this version" . grep -q "plancia-cli@$(node -p "require('./packages/cli/package.json').version") " template/scripts/check.sh
run "review: the template has the same one" . same_review
run "types" . npm run typecheck
run "tests" . npm test
# The plugin is installed alone, without the root of the repo: it carries the licence.
run "licence of the plugin" . cmp LICENSE plugin/LICENSE
# Plancia reads its own repo: a broken link or a duplicated ID in the documents fails here.
run "plancia check" . npm run plancia -- check
collect
run "bundle of the plugin" . bundle
run "web build" apps/web env NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_example npx next build
collect

if [ ${#FAILED[@]} -gt 0 ]; then echo; echo "Failed: $(printf '%s; ' "${FAILED[@]}")"; exit 1; fi
echo; echo "All good."
