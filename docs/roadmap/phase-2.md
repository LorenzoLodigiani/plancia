# Phase 2 · Open source release

> Goal: someone else can install Plancia from the README and trust what it says about tokens.

## Steps

### The public repo

- 🟡 2.9 README: what it is in one line, the video, the quickstart with the prompt for the agent, the manual install, how it works, the benchmark numbers, the links to the docs; the Apache 2.0 licence and NOTICE (D13). Written, with LICENSE and NOTICE; the video goes in with 2.23
- ⬜ 2.10 The benchmark on real repos, before and after adopting the method
- 🟡 2.12 Screens, CLI and hook in English and Italian (D22): done and tried on the local preview; it reaches production with the push of `main`
- ⬜ 2.20 A public read-only demo instance on the invented workspace of `examples/demo`

- ⬜ 2.25 The linked projects move from `os-plugin` to the `plancia` plugin, with their schema declaring the conventions (D25, D26), each with its owner's ok (D11)

### Before the posts

- 🟡 2.36 Release 0.5.0: the fixes of the pre-launch review on npm and in the plugin, which only updates when its version changes; the licence files with the plugin and the package
- ⬜ 2.37 The pages after the review run again: who it is for first, what each part is worth today and how tried it is, the cost of hosting it for a company, the changelog without the operations diary
- ⬜ 2.38 The benchmark's headline from the clean runs, with the dispersion of the sessions and the tool calls of every run published

### Launch

- 🟡 2.23 Launch video: a 57-second cut in 4:5 and 16:9, English and Italian, rendered from HTML; the music, and the benchmark numbers checked against `bench/` (D17), before release
- ⬜ 2.24 Launch: the date, the channels (LinkedIn, Hacker News, Claude Code community) and the posts (B4)
- 🟡 2.26 A GitHub button with the stars in the nav of the site, in its style (no GitHub widget): the count read from the GitHub API in the browser and hidden while it is small; built in `site/` with the links to the repo in the hero, the benchmark, the setup and the footer, pointing to `LorenzoLodigiani/plancia` (D30); the repo is public (2.7): the count shows from 20 stars

## Status

- The method is in this repo: `plugin/` (Node 20 or later, tried in CI; hooks in the CLI, D26; the licences of what its bundle contains, 2.32) and `template/` (English, the demo's layout, conventions declared in its schema, D25). The linked projects still run `os-plugin` until 2.25.
- Every linked repo is indexed by the GitHub App at each push (D24), with nothing of Plancia's in it but the schema; a repo not on GitHub will use `plancia publish` (1.13). The web app runs on Vercel, tried from zero with the Deploy button (2.17), or from a Docker image on any Node host (2.31, D41).
- The documents promise only what exists (2.33): what is not built or not tried says so, and a contributor needs nothing from `private/`. README and landing say what the benchmark measures (the layout, not the command), who Plancia is for, that the web reads only, and what is left if it stops; the real screens and every run's measurements are in the repo (2.34). The low findings of the pre-launch review are fixed (2.35).
- The site is Astro and Starlight: the landing as it was, the docs from `guide/` (2.17) with where Plancia runs (2.30), the changelog derived at every deploy, analytics (D28); the repo is public (2.7, D30).
- What the site shows gets built, not removed (D33): Linear and Notion are mirrors (2.21, D36); editing from the web (phase 3) is left. Plancia is self-hosted only (D32), and the site and the docs say so (2.29); `plancia-cli` 0.4.0 is on npm and released as `v0.4.0` (2.8); the plugin installs from GitHub (2.19).
