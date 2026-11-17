# Plancia

Istruzioni per Claude Code su questo repo. Il contesto completo, con il perché di ogni scelta, sta in [docs/project-context.md](docs/project-context.md); lo stato del lavoro in [docs/roadmap.md](docs/roadmap.md).

## Cos'è

Un sistema operativo per lavorare insieme a un agente AI. Il repo git di un progetto è la memoria, Claude Code ci lavora sopra, e una web app mostra tutto alle persone: i documenti si leggono, i dati di lavoro (task, persone, stadi, scadenze, KPI) si modificano campo per campo. Uso interno (Lorenzo e Bruno, primo progetto collegato: Project A), non un prodotto da lanciare; forse open source più avanti.

## Regole che non cambiano

1. **Il repo collegato è la verità, Supabase è solo un indice** ricostruibile da capo in qualsiasi momento.
2. **Agnostica.** Niente di Project A (né di altri progetti reali) nel codice, nei test, negli esempi o nei default. Tutto ciò che è specifico di un progetto sta nel suo `.plancia/schema.yaml`. Le fixture sono inventate e stanno in [examples/demo/](examples/demo/).
3. **Una sola implementazione.** Lettura dei formati, indicizzazione e modifiche stanno solo in `packages/core`. Web app, Action e CLI lo importano; mai una seconda versione della stessa regola. `core` non legge il disco direttamente: passa da una `Sorgente` (disco locale, memoria, API di GitHub).
4. **Documenti in sola lettura** dall'interfaccia; si modificano solo campi strutturati.
5. **Leggera per l'agente:** risposte compatte, il lavoro meccanico negli script.
6. **Un solo stack:** Next.js su Vercel (piano Hobby), Supabase (UE, Francoforte), GitHub e GitHub Actions. Librerie open source sì; servizi esterni solo come integrazioni (mail, call: decise il 14/11), e quello che ne esce diventa un commit nel repo.

## Stack e struttura

npm workspaces, TypeScript ESM, Node ≥ 22.

```
packages/core/      lettura di schema e formati, costruzione dell'indice
apps/web/           Next.js 16: login (Supabase Auth + proxy.ts), workspace, API che riceve l'indice, script di amministrazione
packages/cli/       il comando `plancia` per l'agente (V2)
actions/indicizza/  GitHub Action composita; `dist/indicizza.mjs` è il bundle esbuild, si committa
supabase/           config.toml (registrazione disattivata) e migrations/, l'unica fonte dello schema del DB
examples/demo/      workspace inventato: fixture dei test ed esempio di configurazione
docs/               contesto, roadmap, log
```

## Convenzioni

- **Panoramica** in `apps/web/app/(app)/page.tsx` (`/`): tutti i progetti dell'utente, raggruppati per `categoria` dello schema, con i numeri dalla `sintesi` dell'ultima indicizzazione e i commit recenti (calcoli in `lib/panoramica.ts`); mai gli oggetti. Il selettore del progetto sta in testa alla barra laterale (`components/plancia/scelta-progetto.tsx`).
- **Schermate** in `apps/web/app/(app)/w/[id]/`: Oggi, Lavoro (kanban), Roadmap (vista `roadmap` dello schema: fasi, gruppi, dettaglio con il raggio), Decisioni, Registri (`registri/<nome>`: una pagina per ogni vista `registro` dello schema, con ricerca, filtri e collegati), Documenti (elenco e lettore), Grafo, Cerca, Indice, Oggetto (`?k=<chiave>`, con il raggio e le righe `altrove`). I dati passano solo da `fonte()` (`lib/dati.ts`); i calcoli puri stanno in `lib/vista.ts`, `lib/lavoro.ts`, `lib/documenti.ts`, `lib/grafo.ts`, `lib/oggi.ts`, `lib/roadmap.ts`, `lib/registro.ts` (con test; i grafici sono HTML e CSS in `components/plancia/oggi.tsx`; i quadretti con la scheda al passaggio in `quadretti.tsx`, un solo tooltip condiviso); il ruolo dei tipi (`task`, `decisione`, `bloccante`, con `ruoloDi(tipo, ruoli)`: un tipo può chiamarsi come vuole e dichiarare `ruolo:` nello schema) e gli stati vengono da `@plancia/core/convenzioni`, reesportati da `lib/convenzioni.ts`; gli indirizzi in `lib/percorsi.ts`. I titoli degli oggetti arrivano già senza sintassi Markdown.
- **Design:** tecnico e minimale, solo tema chiaro. Raggi piccoli (`--radius: 0.3rem`), neutri freddi, accento nero (`--primary`), **niente viola**. Stati in quattro colori ovunque (`COLORE_CATEGORIA` in `lib/oggi.ts`, badge compresi): fatto verde, in corso e aperto giallo, bloccato rosso, da fare grigio. Etichette in Geist Mono maiuscolo piccolo; icone del tipo su riquadro neutro con bordo, colore solo nel tratto (`components/plancia/tipo.tsx`); badge squadrati, niente pillole né fondi pastello; filtri attivi in nero. Liste e griglie con contenuto troncato vanno con `grid grid-cols-1`, mai `grid` da solo: altrimenti la colonna si allarga sul testo ed esce dalla card su mobile.
- **Interfaccia** con shadcn/ui (stile `base-nova`, su Base UI), Tailwind 4, icone lucide, font Geist dal pacchetto `geist`. I componenti stanno in `apps/web/components/ui/` e si aggiungono con `npx shadcn@latest add <nome>` da `apps/web`: sono codice nostro, si possono modificare. Niente tema scuro. Componenti Base UI: per rendere un link come bottone si usa `buttonVariants()`, non `asChild`.

- **Lingua.** Il vocabolario del dominio è in italiano, come lo schema e la CLI: `Documento`, `Oggetto`, `Legame`, `tipo`, `stato`, `campi`. Messaggi e diagnostica in italiano. Nomi tecnici generici possono restare in inglese.
- **Import** relativi con estensione `.ts` (`allowImportingTsExtensions`): Turbopack non traduce `.js` → `.ts` nei pacchetti del monorepo. `core` si consuma come sorgente TypeScript, senza build; l'Action lo impacchetta con esbuild.
- **Test** con vitest accanto a ogni regola nuova di `core`. Un formato o un legame nuovo entra anche in `examples/demo/`.
- **Prova su un repo vero** senza scriverci dentro: `npm run prova -- <cartella> --schema <file>`. Lo schema di prova di un progetto reale non si committa qui.

## Anteprima locale (senza rete e senza login)

```bash
npm run prova -- examples/demo --json /tmp/indice.json        # oppure un repo vero con --schema
cd apps/web && PLANCIA_ANTEPRIMA=/tmp/indice.json npx next dev  # poi /w/anteprima
```

Le pagine leggono l'indice dal file invece che da Supabase (`lib/dati.ts`, `Fonte`). Più indici separati da virgola diventano più progetti (`/w/anteprima`, `/w/anteprima-2`…), per provare la panoramica. Mai attiva in produzione né su Vercel.

## Comandi

```bash
npm test                     # test di tutti i pacchetti (il DB si prova con PGlite, senza Docker)
npm run typecheck
npm run prova -- examples/demo [--schema <file>] [--json <file>]
npm run build:action         # rifà actions/indicizza/dist/indicizza.mjs: da lanciare e committare dopo ogni modifica a core o all'Action
npm run admin -w @plancia/web -- <comando>   # crea-workspace, crea-utente, dai-accesso, crea-token, revoca-token, elenco
```

## Architettura di `packages/core`

- `convenzioni.ts`: ruoli dei tipi, stati (chiuso, bloccato, in corso, aperto), le quattro categorie di colore, `dataScadenza`. Senza import di Node: i componenti client lo importano da `@plancia/core/convenzioni` (mai da `@plancia/core`, che porta dentro `node:path`).
- `sintesi.ts`: la sintesi di un progetto per la panoramica (stati per tipo, blocchi, scadenze con data, decisioni aperte), calcolata da `costruisciIndice` insieme a `categoria` e `ruoli`.
- `schema.ts`: valida `.plancia/schema.yaml` (zod) e compila le regex (flag `u` quando possibile, così `.` prende un'emoji intera). Ogni tipo può avere `etichetta` (e `plurale`) per il nome a schermo; le viste sono `kanban`, `roadmap` o `registro` (con `campi` e `filtri`). In `tabella` anche `tabelle` (solo le tabelle sotto quelle intestazioni) e `stato_da` (la colonna dello stato). Le etichette arrivano nell'indice (`etichette`) e le pagine le leggono con `etichetteDi()`.
- `markdown.ts`: mdast + GFM. Restituisce intestazione YAML, titolo, intestazioni, link, tabelle (con la sezione sopra), e le righe del file con i blocchi di codice svuotati, mantenendo i numeri di riga.
- `markdown.ts` dà anche i `gruppi` (intestazioni e paragrafi che cominciano in grassetto): la `sezione` di ogni oggetto è il gruppo più vicino sopra.
- `formati.ts`: `righe` (regex con gruppi nominati, sotto-voci per rientro), `tabella` (sezioni → stato, ID nella prima cella o all'inizio di una cella), `file-per-record` (intestazione YAML). `documento` dà solo il tipo al file.
- `indice.ts`: `costruisciIndice(sorgente, schema)` → documenti, oggetti, legami (`link`, `cita`, `campo`, `contiene`, `sostituisce`) e diagnostica. Una citazione parte dall'oggetto più interno che contiene la riga, altrimenti dal documento. Un ID che non corrisponde a un solo oggetto resta `id:<ID>` con `risolto: false`.
- Stesso ID ripetuto nello stesso tipo e file (decisione presa e poi riaperta): vale la riga con la data più recente se tutte hanno `data`, altrimenti l'ultima; le altre hanno chiave `<tipo>:<id>@<percorso>#<riga>` e un legame `sostituisce` derivato. Tra file diversi resta ambiguo.
- **Registri** (`registro: true` su un tipo): l'ID, se manca, viene dal titolo (`ana-ferri`), ma non per due righe con lo stesso titolo nello stesso file; le righe con lo stesso ID in file diversi diventano un oggetto solo (vale la prima `fonte`, le altre stanno in `altrove` con i loro campi); i titoli si citano per nome nel testo (anche senza la parentesi finale), e un nome di due oggetti non vale.
- `sorgente.ts` / `sorgente-locale.ts`: da dove vengono i file; la sorgente locale salta per intero le cartelle escluse.
- `riepilogo.ts`: il testo stampato da `prova` e dall'Action.

## Indice nel database e Action

- Tabelle in `supabase/migrations/`: `workspace`, `profilo`, `accesso`, `token_indicizzazione`, `indicizzazione`, `documento`, `oggetto`, `legame`. Gli utenti leggono solo i workspace in `accesso` (RLS con `privato.ha_accesso()`); nessuna policy di scrittura: scrive solo il server con la chiave segreta.
- **I grant si scrivono nelle migrazioni.** Nei progetti Supabase nuovi le tabelle di `public` non hanno privilegi di default per `authenticated` e `service_role`: ogni tabella nuova ha bisogno del suo `grant`, e il test PGlite parte senza privilegi apposta. Le funzioni `security definer` vanno nello schema `privato`, non esposto dall'API.
- Progetto Supabase: `<supabase-project-ref>` (Francoforte), su un account dedicato. La CLI usa il token di quell'account solo se lo si carica: `set -a && source .env.supabase.local && set +a && supabase db push` (il login globale della CLI resta su un altro account). Dopo una migrazione: `supabase db advisors --linked` deve dire "No issues found".
- Categoria, ruoli e sintesi (`indicizzazione.categoria`, `.ruoli`, `.sintesi`) arrivano con l'indice; un indice mandato da un'Action vecchia ha `sintesi` nulla e la panoramica lo dice.
- Commit (tabella `commit`, 90 giorni) e viste (`indicizzazione.viste`) arrivano con l'indice: l'Action li legge con `commitRecenti()` di `@plancia/core/git` da un checkout con tutta la storia ma senza blob. Le viste kanban dello schema diventano schede in Lavoro.
- `sostituisci_indice()` cancella e reinserisce l'indice di un workspace in una transazione (i commit si aggiungono); `verifica_token()` dà il workspace di un token (salvato come SHA-256).
- Web app: `proxy.ts` rinnova la sessione e manda a `/accedi` chi non è collegato (fuori: `/api/indice`). `lib/supabase.ts` dà il client con la sessione (`clientUtente`, RLS attiva) e `richiediSessione()`; le pagine collegate stanno nel gruppo `app/(app)/`. La chiave segreta si usa solo in `lib/supabase-servizio.ts`.
- `apps/web/lib/ricezione.ts`: `POST /api/indice` con `Authorization: Bearer <token>`, corpo `{ indice, commit, durataMs }` in JSON gzip. Il database sta dietro l'interfaccia `Archivio` (Supabase in produzione, PGlite nei test).
- L'Action scarica prima solo `.plancia/`, poi traduce `indicizza`/`escludi` in sparse-checkout; l'elenco dei file viene da `git ls-files` (così i link verso file non scaricati non risultano rotti). Gli avvisi diventano annotazioni sul commit.
- Per collegare un repo: `.plancia/schema.yaml`, il workflow di [actions/indicizza/workflow-esempio.yml](actions/indicizza/workflow-esempio.yml), i segreti `PLANCIA_URL` e `PLANCIA_TOKEN`, workspace e token creati con lo script di amministrazione.
- Produzione: https://plancia-three.vercel.app (Vercel Hobby, progetto `plancia`, cartella `apps/web`, funzioni a Francoforte). Ogni push su main fa il deploy.
- Plancia è un repo privato: perché un altro repo dello stesso utente usi l'Action, in Settings → Actions → General → Access serve "Accessible from repositories owned by the user".

## Flusso di lavoro

Inizio sessione `/today`, fine sessione `/log` (scrive `docs/logs/GG-MM-AAAA.md` e aggiorna le checkbox di `docs/roadmap.md`). Le skill stanno in `.claude/skills/`.
