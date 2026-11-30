# Phase 2 · Open source release

> Goal: someone else can install Plancia from the README and trust what it says about tokens.

## Steps

### Linking a repo (D24)

- ⬜ 2.14 Linking a GitHub repo is installing the GitHub App: the web app indexes every push to the workspace's branch by itself, with no workflow and no secret in the repo; it goes live with B1
- ⬜ 2.15 The web app creates its own GitHub App in a few clicks (manifest flow), for whoever hosts Plancia; B1 becomes one click
- ⬜ 2.16 The linked repos move from the Action to the App, their workflow and secrets removed with their owners' ok (D11); then the Action is retired, which closes D21

### The public repo

- 🟡 2.4 Documentation in English: `project-context.md` and the review are still in Italian
- 🟡 2.6 Plugin and template inside this repo (`plugin/`, `template/`), in English (D14), the plugin's own rules replaced by `plancia archive` and the schema's keys (D25)
- ⬜ 2.7 Real projects and people out of code, documents and history; a new git history on the public account (B3)
- ⬜ 2.8 A tagged release: `@plancia/cli` on npm with the `plancia` command, the plugin, a CHANGELOG
- ⬜ 2.9 README: what it is in one line, the video, the quickstart with the prompt for the agent, the manual install, how it works, the benchmark numbers, the links to the docs; the Apache 2.0 licence and NOTICE (D13)
- ⬜ 2.10 The benchmark on real repos, before and after adopting the method
- 🟡 2.12 Screens, CLI and hook in English and Italian (D22): done and tried on the local preview; it reaches production with the push of `main`
- ⬜ 2.17 Documentation for users: getting started, the schema reference, self-hosting (Supabase project, migrations, Vercel, environment, admin script) with a deploy button; who installs what: the agent side needs nothing, the GitHub App only the web app (created once by whoever hosts it, installed once per repo, nothing for the team)
- ⬜ 2.18 Community files: CI on pull requests, issue and PR templates, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY
- ⬜ 2.19 `/plugin install plancia`: the plugin listed with a Claude Code marketplace manifest (after 2.6)
- ⬜ 2.20 A public read-only demo instance on the invented workspace of `examples/demo`

- ⬜ 2.25 The linked projects move from `os-plugin` to the `plancia` plugin, with their schema declaring the conventions (D25, D26), each with its owner's ok (D11)

### Launch

- 🟡 2.13 Landing page of the release: a draft in English and Italian, light and dark, with faster motion, the new mark and `setup.md` and `llms.txt` for agents, exists as an artifact; it moves into `site/` and is served from the project's domain (B2)
- ⬜ 2.21 What the landing promises and does not exist yet: the copy from Linear and Notion through MCP is built, or the landing stops promising it
- 🟡 2.23 Launch video: a 57-second cut in 4:5 and 16:9, English and Italian, rendered from HTML; the music, and the benchmark numbers checked against `bench/` (D17), before release
- ⬜ 2.24 Launch: the date, the channels (LinkedIn, Hacker News, Claude Code community) and the posts (B4)

## Status

- The English version is in production since 2026-11-27, and Italian schema keys stay accepted: linked repos did not have to change. What people read can be Italian again (D22).
- Linked repos are indexed by the Action at `@main`. D24 replaces it with the GitHub App (2.14–2.16), so the public release has no Action to tag.
- The landing page promises things that do not exist yet: `npx @plancia/cli init` (1.9), `/plugin install plancia` (2.19), editing from the web (phase 3), the copy from Linear and Notion (2.21).
