# Security

## Reporting a vulnerability

Please do not open a public issue. Report it privately:

- on GitHub, from the [Security tab](https://github.com/LorenzoLodigiani/plancia/security/advisories/new) ("Report a vulnerability"), or
- by email to [hello@plancia.xyz](mailto:hello@plancia.xyz).

Say what is affected, how to reproduce it and what an attacker could do with it. You will get an answer within a few days, and a fix or a plan within two weeks for anything serious. You will be credited in the advisory unless you prefer not to be.

## What is supported

The latest release of `plancia-cli` and of the plugin, and the web app on `main`. There are no maintained older versions yet.

## Where to look

Plancia is self-hosted: there is no instance run by the project. The parts that handle trust are:

- **The web app** (`apps/web`): sign-in, access to workspaces, and the copy of indexed documents it keeps in the team's own Supabase project (row level security, no write policy for users: only the server writes).
- **Its GitHub App**: the private key and webhook secret it stores, the verification of every push it receives, and the tarballs it downloads and reads.
- **The `plancia` command and the plugin's hooks**: they run in the agent's session and read the repo. They keep their state under `.git/plancia/`, and write files of the repo only when the schema declares it (done items moved to their archive) or the user asks (`init`, `hooks`, `mirror` with `--write`). Every write stays inside the repo: a path with `..`, an absolute path, a path into `.git/` or through a symbolic link is refused, and a plan with one refused path writes nothing.
- **The hooks for Codex and Cursor** (`plancia hooks codex|cursor --write`): they run the installed `plancia`, or else `npx -y plancia-cli@<version>`, pinned to the version that wrote the file; write the file again to move to a newer one. The plugin for Claude Code runs the copy it ships.

The command itself makes no network requests; `npx` fetches the package from npm the first time a hook needs it. Reading a repo should never run code from it or write outside it: a report that shows otherwise is a vulnerability.
