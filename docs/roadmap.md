# Roadmap

Generata il 2026-11-13 da [project-context.md](project-context.md). Le checkbox le aggiorna `/log`.

Legenda: `[ ]` da fare · `[~]` in corso · `[X]` fatto

## To-do standard

- [ ] Collegamento tools: GitHub repo, Supabase, Vercel. Resend non serve
- Non servono, perché è uno strumento interno: Analytics, terms/privacy/cookie, Stripe. Il dominio custom si valuta per l'open source

## V0, sola lettura

Finita quando Project A si indicizza da sola a ogni push in meno di 2 minuti, e la Plancia si usa davvero per 2 settimane.

- [X] Repo, monorepo (npm workspaces), CLAUDE.md, roadmap, skill `/log` e `/today`
- [X] `packages/core`: schema, lettura di Markdown, formati `righe`, `tabella`, `file-per-record`, `documento`
- [X] `packages/core`: indice con legami `link`, `cita`, `campo`, `contiene`, `sostituisce` e diagnostica
- [X] Workspace di esempio inventato (`examples/demo/`) e test
- [X] Prova in sola lettura sul repo di Project A: 61/61 task, 173/173 righe di fase, 66 documenti, 715/826 citazioni risolte, sotto il secondo
- [X] ID ripetuto nello stesso tipo e file: la riga corrente sostituisce le superate (deciso il 13/11). Project A: 748/826 citazioni risolte
- [X] Supabase: progetto `<supabase-project-ref>` (Francoforte) su un account dedicato, accesso da CLI con token in `.env.supabase.local`, registrazione disattivata
- [X] Tabelle dell'indice con RLS per workspace: 3 migrazioni applicate, provate con PGlite e sul progetto vero, advisor di Supabase puliti
- [X] API della web app che riceve l'indice dall'Action (`POST /api/indice`), con token del workspace, e lo sostituisce da capo
- [X] Script di amministrazione: workspace, utenti, accessi, token
- [~] Creare gli utenti e il workspace di Project A con lo script: Lorenzo fatto (amministratore); mancano Bruno e il workspace
- [X] `actions/indicizza`: GitHub Action che fa checkout dei soli percorsi dello schema, chiama `core` e invia l'indice (provata in locale contro un server di prova)
- [X] Prima indicizzazione vera da GitHub Actions: 15 s in tutto (indice 857 ms, 287 KB compressi), su una copia di prova
- [X] Web app Next.js: login email e password, proxy che protegge le pagine, scelta del workspace, stato del workspace, cambio password
- [X] Schermata Oggi: scadenze, cosa è cambiato da ieri (commit con i documenti toccati e il conteggio per area), le tue task, blocchi, decisioni da prendere, avanzamento per file
- [X] Schermata Documenti: elenco per area con peso e citazioni, lettore Markdown con indice, oggetti, cita e citato da
- [X] Schermata Decisioni (aperte, prese, superate) e scheda Oggetto con il raggio e il legame "sostituisce"
- [X] Schermata Grafo, filtrabile per tipo, area e tipo di legame
- [X] Kanban in sola lettura (Lavoro), con filtri per tipo, owner e area, e le viste dichiarate nello schema (`di`, `dove`, `colonne`) come schede
- [X] Cerca: ID, titoli degli oggetti, testo dei documenti con estratto; ID citati ma non risolti
- [~] Indice: stato dell'ultima indicizzazione e avvisi da sistemare nel repo. Utenti e token restano nello script di amministrazione
- [X] Layout responsive, provato a 390 px
- [X] Deploy su Vercel Hobby: https://plancia-three.vercel.app, deploy a ogni push su main
- [X] Interfaccia su shadcn/ui (Base UI, Tailwind 4): accesso, workspace, profilo
- [~] Collegare Project A: collegata una copia di prova privata (`project-a-test`, commit df7096e) con workspace "Project A (test)". Il repo vero resta intatto; per collegarlo bastano schema, workflow e segreti, quando Lorenzo lo decide
- [ ] 2 settimane di uso reale

## Registri e storico

Deciso il 14/11: persone e aziende in pagine proprie, interconnesse con tutto; lo storico come il calendario dei contributi di GitHub.

- [X] Registri in sola lettura: tipo `registro` (ID dal nome, righe unite tra file, citazioni per nome), viste `registro` con ricerca, filtri e collegati
- [ ] Calendario dei contributi: un quadretto per giorno, attività chiuse ricostruite da git

## Più progetti

- [x] Panoramica di tutti i progetti in `/`: stato delle task, blocchi, scadenze, decisioni, progetti fermi, "da guardare" tutti insieme
- [x] Categoria del progetto nello schema (`categoria:`) e filtro per categoria
- [x] Ruolo dei tipi nello schema (`ruolo: task | decisione | bloccante`), usato da Oggi, Lavoro, Decisioni e panoramica
- [x] Sintesi calcolata con l'indice (`indicizzazione.sintesi`): la panoramica non legge gli oggetti
- [x] Selettore del progetto nella barra laterale, che resta nella stessa sezione
- [ ] Script `collega` che crea workspace, accesso e token in un colpo e stampa i segreti
- [ ] "Le tue task" di tutti i progetti nella panoramica

## V1, si modifica

- [ ] Tutto ha un ID (deciso il 14/11): ID scritti nel repo per gli oggetti che non ce l'hanno, con un commit mostrato prima, e la regola nel CLAUDE.md del progetto
- [ ] Registri di Project A a un file per record
- [ ] GitHub App con solo i contenuti in lettura e scrittura, installata repo per repo
- [ ] Modifica di un campo (`core`) e commit con l'autore di chi modifica
- [ ] Conflitti a livello di campo
- [ ] Note per l'agente in `.plancia/inbox/`
- [ ] Delega delle task, stato "da approvare", coda Da approvare con le proposte in `.plancia/proposte/`

- [ ] Integrazioni nella web app (deciso il 14/11): mail e registrazioni delle call (Gmail, Granola…) riconciliate con persone, aziende e documenti; ogni cosa che ne esce è un commit nel repo. La Plancia può diventare anche CRM e pipeline

## V2, cruscotto e agente

- [ ] Obiettivi e KPI con storico da git
- [ ] Peso (commit degli ultimi 30 giorni, ultimo commit, dipendenze)
- [ ] Deriva in Oggi
- [ ] `packages/cli`: `plancia oggi`, `trova`, `raggio` sui file locali
- [ ] `/apri` che legge da `plancia oggi`, con i token misurati prima e dopo

## V3, agnostica fino in fondo

- [ ] `METODO.md`, il manuale per l'agente
- [ ] `plancia init` e `/collega-plancia`
- [ ] Kit del metodo (CLAUDE.md di base, skill di apertura, log e chiusura generiche)
- [ ] Un secondo progetto collegato con la sola configurazione, in meno di 15 minuti

---

## Kill criteria

- Se dopo le 2 settimane di prova della V0 la Plancia non si apre almeno qualche volta a settimana, ci si ferma: il valore era nel metodo, non nell'interfaccia.
- Se lo sviluppo toglie tempo alle priorità di Project A, si mette in pausa.
- Se la scrittura via git produce conflitti frequenti nell'uso reale, si rivaluta dove sta la verità per i dati strutturati.
