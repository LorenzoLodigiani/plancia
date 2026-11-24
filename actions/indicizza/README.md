# actions/indicizza

The GitHub Action that, on every push, indexes the linked repo with `@plancia/core` and sends the result to the web app (`POST /api/index`). The workflow to copy is [workflow-example.yml](workflow-example.yml).

- Downloads only `.plancia/`, then the schema's paths (sparse-checkout), with the history but no blobs.
- If the `PLANCIA_URL` or `PLANCIA_TOKEN` secret is missing it skips with a warning, without failing the workflow; in a template repo it does not run.
- `dist/index.mjs` is the bundle: rebuild it with `npm run build:action` and commit it.

The folder keeps its old name until the first tagged release, because linked repos call it by this path.
