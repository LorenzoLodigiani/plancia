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
6. **Un solo stack:** Next.js su Vercel (piano Hobby), Supabase (UE, Francoforte), GitHub e GitHub Actions. Librerie open source sì, servizi esterni no.

## Stack e struttura

npm workspaces, TypeScript ESM, Node ≥ 22.

```
packages/core/      lettura di schema e formati, costruzione dell'indice (fatto: V0, sola lettura)
apps/web/           Next.js, l'interfaccia (da fare)
packages/cli/       il comando `plancia` per l'agente (V2)
actions/indicizza/  la GitHub Action che indicizza a ogni push (da fare)
examples/demo/      workspace inventato: fixture dei test ed esempio di configurazione
docs/               contesto, roadmap, log
```

## Convenzioni

- **Lingua.** Il vocabolario del dominio è in italiano, come lo schema e la CLI: `Documento`, `Oggetto`, `Legame`, `tipo`, `stato`, `campi`. Messaggi e diagnostica in italiano. Nomi tecnici generici possono restare in inglese.
- **Import** con estensione `.js` (NodeNext); `core` si consuma come sorgente TypeScript, senza build, finché non serve per l'Action.
- **Test** con vitest accanto a ogni regola nuova di `core`. Un formato o un legame nuovo entra anche in `examples/demo/`.
- **Prova su un repo vero** senza scriverci dentro: `npm run prova -- <cartella> --schema <file>`. Lo schema di prova di un progetto reale non si committa qui.

## Comandi

```bash
npm test                     # test di tutti i pacchetti
npm run typecheck
npm run prova -- examples/demo [--schema <file>] [--json <file>]
```

## Architettura di `packages/core`

- `schema.ts`: valida `.plancia/schema.yaml` (zod) e compila le regex (flag `u` quando possibile, così `.` prende un'emoji intera).
- `markdown.ts`: mdast + GFM. Restituisce intestazione YAML, titolo, intestazioni, link, tabelle (con la sezione sopra), e le righe del file con i blocchi di codice svuotati, mantenendo i numeri di riga.
- `formati.ts`: `righe` (regex con gruppi nominati, sotto-voci per rientro), `tabella` (sezioni → stato, ID nella prima cella o all'inizio di una cella), `file-per-record` (intestazione YAML). `documento` dà solo il tipo al file.
- `indice.ts`: `costruisciIndice(sorgente, schema)` → documenti, oggetti, legami (`link`, `cita`, `campo`, `contiene`, `sostituisce`) e diagnostica. Una citazione parte dall'oggetto più interno che contiene la riga, altrimenti dal documento. Un ID che non corrisponde a un solo oggetto resta `id:<ID>` con `risolto: false`.
- `sorgente.ts` / `sorgente-locale.ts`: da dove vengono i file; la sorgente locale salta per intero le cartelle escluse.

## Flusso di lavoro

Inizio sessione `/today`, fine sessione `/log` (scrive `docs/logs/GG-MM-AAAA.md` e aggiorna le checkbox di `docs/roadmap.md`). Le skill stanno in `.claude/skills/`.
