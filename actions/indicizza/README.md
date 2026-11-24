# actions/indicizza

La GitHub Action che a ogni push indicizza il repo collegato con `@plancia/core` e manda il risultato alla web app (`POST /api/indice`). Il workflow da copiare è [workflow-esempio.yml](workflow-esempio.yml).

- Scarica solo `.plancia/`, poi i percorsi dello schema (sparse-checkout), con la storia ma senza blob.
- Se mancano i segreti `PLANCIA_URL` o `PLANCIA_TOKEN` si salta con un avviso, senza far fallire il workflow; in un repo template non parte.
- `dist/indicizza.mjs` è il bundle: si rifà con `npm run build:action` e si committa.
