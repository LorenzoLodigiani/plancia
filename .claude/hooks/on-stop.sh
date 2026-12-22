#!/bin/bash
# .claude/hooks/on-stop.sh

# Only do this in a cloud session
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2
# Nothing to check: no change, on a commit that is already in a shared branch or that passed before
if [ -z "$(git status --porcelain)" ]; then
  [ "$(git rev-parse HEAD)" = "$(cat /tmp/check.passed 2>/dev/null)" ] && exit 0
  shared=$(node -p 'JSON.parse(require("fs").readFileSync(".claude/hooks/guard.json", "utf8")).protected.join("|")' 2>/dev/null || echo main)
  git branch -r --contains HEAD 2>/dev/null | grep -qE "^ *origin/(HEAD|product|$shared)( |\$)" && exit 0
fi

# Your checks pass, so Claude can stop
if bash scripts/check.sh > /tmp/check.log 2>&1 < /dev/null; then
  rm -f /tmp/check.tries
  [ -n "$(git status --porcelain)" ] || git rev-parse HEAD > /tmp/check.passed
  exit 0
fi

# No packages from the network, and nothing else failed: nothing Claude can fix
if [ "$(grep -c '^NO ' /tmp/check.log)" -le 1 ] && grep -qE 'ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_SOCKET_TIMEOUT|E403' /tmp/check.log && ! curl -sfm 5 -o /dev/null https://registry.npmjs.org/-/ping; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh could not run: the npm registry cannot be reached from here"}'
  exit 0
fi

# Still failing after three tries, so let Claude stop
echo try >> /tmp/check.tries
if [ "$(wc -l < /tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh is still failing after three tries"}'
  exit 0
fi

# Show Claude what failed, and send it back
echo "scripts/check.sh failed:" >&2
tail -n 80 /tmp/check.log | tail -c 8000 >&2
echo "If a check is wrong or you can't reach something, don't work around it. Say what's blocking you." >&2
echo "Checks failed"
exit 2
