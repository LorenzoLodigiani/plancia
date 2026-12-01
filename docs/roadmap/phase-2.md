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

### Launch

- 🟡 2.23 Launch video: a 57-second cut in 4:5 and 16:9, English and Italian, rendered from HTML; the music, and the benchmark numbers checked against `bench/` (D17), before release
- ⬜ 2.24 Launch: the date, the channels (LinkedIn, Hacker News, Claude Code community) and the posts (B4); the day goes in `config.changelogSince` of the root `package.json`, where the public changelog starts (D46)
- 🟡 2.26 A GitHub button with the stars in the nav of the site, in its style (no GitHub widget): the count read from the GitHub API in the browser and hidden while it is small; built in `site/` with the links to the repo in the hero, the benchmark, the setup and the footer, pointing to `LorenzoLodigiani/plancia` (D30); the repo is public (2.7): the count shows from 20 stars

## Status

- The method is in this repo: `plugin/` (Node 20 or later, tried in CI, D26) and `template/` (D25). The linked projects still run `os-plugin` until 2.25.
- Every linked repo is indexed by the GitHub App at each push (D24); the web app runs on Vercel (2.17) or from a Docker image (2.31, D41). Self-hosted only (D32).
- The pre-launch review is fixed (2.32–2.35, 2.37, 2.38), and the pages say what Plancia gives in plain words: only what the code does and what the benchmark measures (2.39, D44). Mirrors of Linear and Notion are experimental (D45); the public changelog starts at the launch (2.40, D46).
- Next: release 0.5.0 on npm (2.36), then the launch (2.24, B4). `plancia-cli` 0.4.0 is the version on npm today (2.8).
