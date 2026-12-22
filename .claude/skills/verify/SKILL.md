---
name: verify
description: Checks a change to Plancia by really running it - the web app on the invented demo, the command, the hooks. Use it before a commit or a pull request that touches packages/, apps/web/, plugin/, template/ or site/, or when asked to try or verify a change.
---

# Verify

No keys, no network, no real project: everything runs on `examples/demo`.

```bash
scripts/check.sh                                                     # from a fresh clone it installs what it needs
D=$(mktemp -d); cp -R examples/demo "$D/demo"                        # outside this repo: none of its commits in the history
npm run -s inspect -- "$D/demo" --json "$D/index.json"
cd apps/web && PLANCIA_PREVIEW="$D/index.json" npx next dev -H 127.0.0.1 -p 3460     # then http://127.0.0.1:3460/w/preview
```

- **The command:** `npm run -s plancia -- today --root "$D/demo"`, and the command that changed. The demo keeps three problems on purpose.
- **The hooks:** the event on stdin, e.g. `echo '{"session_id":"x","cwd":"'"$D/demo"'"}' | node plugin/bin/plancia.mjs hook session-start`, after `npm run build:cli`.
- **A migration:** the database tests run on PGlite inside `npm test`.
- **The site:** `cd site && npm ci && npm run build`.

For every change: go through the part that changed, in English and in Italian when it has text; try something that should fail (a repo without a schema, a broken row, a user without access); show the real output or a screenshot; say what was not tried. Stop the server you started.
