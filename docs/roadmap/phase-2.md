# Phase 2 · Open source release

> Goal: someone else can install Plancia from the README and trust what it says about tokens.

## Steps

### The public repo

- 🟡 2.9 README: what it is in one line, the video, the quickstart with the prompt for the agent, the manual install, how it works, the benchmark numbers, the links to the docs; the Apache 2.0 licence and NOTICE (D13). Written, with LICENSE and NOTICE; the video goes in with 2.23
- ⬜ 2.10 The benchmark on real repos, before and after adopting the method
- 🟡 2.12 Screens, CLI and hook in English and Italian (D22): done and tried on the local preview; it reaches production with the push of `main`
- 🟡 2.17 Documentation for users: getting started, the schema reference, self-hosting (Supabase project, migrations, Vercel, environment, admin script) with a deploy button; who installs what: the agent side needs nothing, the GitHub App only the web app (created once by whoever hosts it, installed once per repo, nothing for the team); where they live and how they are served is D29. Written in `guide/` and served at https://plancia.xyz/docs, raw at `/docs/<page>.md`; the repo is public (2.7) and the package on npm (2.8): the deploy button is left to try from a fresh account
- 🟡 2.31 The web app on hosts other than Vercel (D41): `apps/web/Dockerfile` and "Other hosts" in `guide/self-hosting.md`, which says what is tried and what is not; the image tried in a local container against a local Supabase: sign-in, the pages, `POST /api/index` and the webhook's work after its answer
- ⬜ 2.20 A public read-only demo instance on the invented workspace of `examples/demo`

- ⬜ 2.25 The linked projects move from `os-plugin` to the `plancia` plugin, with their schema declaring the conventions (D25, D26), each with its owner's ok (D11)

### Launch

- 🟡 2.23 Launch video: a 57-second cut in 4:5 and 16:9, English and Italian, rendered from HTML; the music, and the benchmark numbers checked against `bench/` (D17), before release
- ⬜ 2.24 Launch: the date, the channels (LinkedIn, Hacker News, Claude Code community) and the posts (B4)
- 🟡 2.26 A GitHub button with the stars in the nav of the site, in its style (no GitHub widget): the count read from the GitHub API in the browser and hidden while it is small; built in `site/` with the links to the repo in the hero, the benchmark, the setup and the footer, pointing to `LorenzoLodigiani/plancia` (D30); the repo is public (2.7): the count shows from 20 stars

## Status

- The method is in this repo: `plugin/` (Node only, hooks in the CLI, D26) and `template/` (English, the demo's layout, conventions declared in its schema, D25). The linked projects still run `os-plugin` until 2.25.
- Every linked repo is indexed by the GitHub App at each push (D24), with nothing of Plancia's in it but the schema; a repo not on GitHub will use `plancia publish` (1.13). The web app runs on Vercel, or from a Docker image on any Node host (2.31, D41).
- The site is Astro and Starlight: the landing as it was, the docs from `guide/` (2.17) with where Plancia runs (2.30), the changelog derived at every deploy, analytics (D28); the repo is public (2.7, D30).
- What the site shows gets built, not removed (D33): Linear and Notion are mirrors (2.21, D36); editing from the web (phase 3) is left. Plancia is self-hosted only (D32), and the site and the docs say so (2.29); `plancia-cli` 0.3.2 is on npm and released as `v0.3.2` (2.8); the plugin installs from GitHub (2.19).
