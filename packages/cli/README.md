# packages/cli

The `plancia` command for the agent: the repo as the indexer reads it, on the local files, with no network. Commands and options are in [docs/architecture.md](../../docs/architecture.md#the-cli); `plancia help` lists them.

The answers are in English or Italian (D22): `PLANCIA_LANG=en|it`, otherwise the language of the system, otherwise English.

`npm run build:cli` bundles it into `dist/plancia.mjs`, the copy the plugin ships.
