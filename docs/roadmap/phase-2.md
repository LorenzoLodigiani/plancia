# Phase 2 · Open source release

> Goal: someone else can install Plancia from the README and trust what it says about tokens.

## Steps

- 🟡 2.4 Documentation in English: `project-context.md` and the review are still in Italian
- ⬜ 2.6 Plugin and template inside this repo (`plugin/`, `template/`), in English (D14)
- ⬜ 2.7 Real projects and people out of code, documents and history; a new git history
- ⬜ 2.8 A tagged release, and the Action at `actions/index@v1` instead of `actions/indicizza@main`
- ⬜ 2.9 Apache 2.0 licence file (D13) and a README with the numbers of the benchmark
- ⬜ 2.10 The benchmark on real repos, before and after adopting the method
- ⬜ 2.11 The final name (D18)
- 🟡 2.12 Screens, CLI and hook in English and Italian (D22): done and tried on the local preview; it reaches production with the push of `main`
- 🟡 2.13 Landing page of the release: a draft in English and Italian, light and dark, with `setup.md` and `llms.txt` for agents, exists as an artifact; it moves into this repo with the release

## Status

- The English version is in production since 2026-11-27: database, web app and Action changed together, and every linked project was indexed again.
- Italian schema keys stay accepted as aliases: linked repos did not have to change. What people read can be Italian again (D22), by browser for the web app and by system for the CLI.
- The Action is still called by its old path and at `@main` by every linked repo: a change of the index format is caught by the version check (`format`), not prevented. 2.8 fixes it.
