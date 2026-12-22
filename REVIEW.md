# Review instructions

Plancia indexes private repos and runs inside people's agent sessions. Failure here means someone reads a project they have no access to, a linked repo is changed without being asked, or a hook breaks a session. One maintainer decides the merge, and a merge to `main` deploys: the review is the second pair of eyes.

## Always Important

- **Access.** A row level security policy, a `grant` or a `security definer` function wider than it needs; a page or route that uses the secret key without checking who asks and for which workspace; a token, key or webhook secret in a log, a page or an error.
- **Writing where Plancia only reads.** The web app writing to a repo; a GitHub App permission beyond reading; a hook or command that changes a file of a linked repo that its schema does not declare.
- **A hook that breaks a session**: an exception that is not caught, output an agent cannot parse, a wait on the network.
- **Data lost by the archive, the rollups or `closing`**: an item that disappears or lands twice.
- **A second implementation** of a rule that lives in `packages/core`.
- **Something of a real project** in code, tests, examples or messages: names, IDs, addresses. This repo is public.
- **Weaker checks**: a test removed or loosened to let the change pass; `scripts/check.sh`, `scripts/review.sh`, `.claude/hooks/`, the workflows or this file made less strict.

## How

- Every finding has a file, a line and the concrete case: what goes in, what comes out wrong.
- If a bug is part of a pattern, say so and list the other cases.
- **Medium** is a real bug outside the list above. **Nit** is everything else: five at most, and they do not have to be fixed.
- Skip lockfiles, `plugin/bin/`, `bench/results/`, style, and anything CI already checks.
- From the second round on, look only at what changed and at whether the Important ones are closed. No new nits.
