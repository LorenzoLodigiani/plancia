# Phase 2 · Open source release

> Goal: someone else can install Plancia from the README and trust what it says about tokens.

## Steps

- ⛔ 2.5 Coordinated deploy of the English version: migration, merge to main, time zone, every project indexed again (B4)
- 🟡 2.4 Documentation in English: `project-context.md` and the review are still in Italian
- ⬜ 2.6 Plugin and template inside this repo (`plugin/`, `template/`), in English (D14)
- ⬜ 2.7 Real projects and people out of code, documents and history; a new git history
- ⬜ 2.8 A tagged release, and the Action at `actions/index@v1` instead of `actions/indicizza@main`
- ⬜ 2.9 Apache 2.0 licence file (D13) and a README with the numbers of the benchmark
- ⬜ 2.10 The benchmark on real repos, before and after adopting the method
- ⬜ 2.11 The final name (D18)

## Status

- The English version is complete and green on the `english` branch (CI included), and the two pending migrations were rehearsed on the real database inside a transaction that was rolled back: workspaces, access and tokens survive. Production still runs the Italian version: 2.5 waits for B4.
- Italian schema keys stay accepted as aliases: linked repos did not have to change.
- The Action is still called by its old path and at `@main` by every linked repo: a change of the index format is caught by the version check (`format`), not prevented. 2.8 fixes it.
