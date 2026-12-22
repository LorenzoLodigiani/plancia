# Review instructions

Read by whoever reviews a pull request, Claude first ([.github/workflows/review.yml](.github/workflows/review.yml)). {{REVIEW: one or two lines on what failure means in this project: who is hurt, what is lost}}

## Always Important

- **Access**: someone reads or changes what is not theirs; a key, token or personal datum in a log, a page or an error.
- **Data**: lost, overwritten, or changed in a way that cannot be undone.
- **Weaker checks**: a test removed or loosened to let the change pass; `scripts/check.sh`, `.claude/hooks/`, the workflows or this file made less strict.
- {{REVIEW_IMPORTANT: 2-4 mistakes that must never go through in this project}}

## How

- Every finding has a file, a line and the concrete case: what goes in, what comes out wrong.
- **Medium** is a real bug outside the list above. **Nit** is everything else: five at most, and they do not have to be fixed.
- Skip lockfiles, generated files, style, and anything the checks already say.
- From the second round on, look only at what changed and at whether the Important ones are closed. No new nits.
