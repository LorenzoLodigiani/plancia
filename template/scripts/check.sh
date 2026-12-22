#!/bin/bash
# What has to pass before a pull request: CI, cloud sessions (the Stop hook) and people run this same script.
# It must work from a fresh clone, with no keys. Add here every check the project gains.
cd "$(dirname "$0")/.." || exit 1
FAILED=()
run() { # run <name> <command…>: the output shows only when it fails
  local name=$1 out; shift
  if out=$("$@" 2>&1 < /dev/null); then echo "ok  $name"; else echo "NO  $name"; FAILED+=("$name"); echo "$out" | tail -n 40; fi
}

run "guard" node --test .claude/hooks/guard.test.mjs
run "plancia check" npx -y plancia-cli@0.9.1 check
if [ -f package.json ]; then
  [ -d node_modules ] || npm ci --no-audit --no-fund || exit 1
  run "types" npm run typecheck --if-present
  run "tests" npm test --if-present
  run "build" npm run build --if-present
fi

if [ ${#FAILED[@]} -gt 0 ]; then echo; echo "Failed: $(printf '%s; ' "${FAILED[@]}")"; exit 1; fi
echo; echo "All good."
