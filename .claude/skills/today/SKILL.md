---
name: today
description: Legge i log dei giorni precedenti nella cartella docs/logs/ e il file docs/roadmap.md del progetto per determinare cosa fare oggi. Usa questa skill quando l'utente scrive /today, chiede "cosa devo fare oggi", "cosa c'è in programma", vuole riprendere il lavoro da dove l'ha lasciato, o chiede un piano per la sessione corrente basato sui progressi passati e sulla roadmap.
---

# Today

Ricostruisce lo stato del progetto leggendo i log recenti e la roadmap, poi propone cosa affrontare oggi. Solo lettura: non modifica né docs/logs/ né roadmap.md.

## Procedura

1. **Determina la data odierna**:
   ```bash
   date +%d-%m-%Y
   ```

2. **Leggi i log degli ultimi 3-5 giorni** in `./docs/logs/`.
   ```bash
   ls -1 ./docs/logs/ 2>/dev/null | sort -r | head -5
   ```
   Leggi i file trovati, dal più recente al meno recente. Se `./docs/logs/` non esiste o è vuota, procedi comunque alla roadmap e segnalalo nell'output (non è un errore bloccante).

3. **Leggi `./docs/roadmap.md`.**
   Se non esiste, segnalalo esplicitamente all'utente: non puoi dedurre priorità di progetto senza roadmap, quindi il tuo output si limiterà a un riepilogo dei log.

4. **Incrocia le due fonti:**
   - Cosa la roadmap definisce come step, milestone o task, in ordine.
   - Cosa i log recenti mostrano come già completato o iniziato.
   - Cosa risulta come "Prossimi passi" nell'ultima voce di log, se presente: ha priorità perché è l'ultima intenzione esplicita lasciata dall'utente.

5. **Produci l'output**, in quest'ordine:
   - **Stato**: dove si trova il progetto in 2-3 frasi, basate sui fatti letti (non impressioni).
   - **Oggi**: 2-4 azioni concrete, in ordine di priorità. Ogni azione deve derivare da un nesso esplicito con roadmap o log, non da assunzioni generiche su "cosa avrebbe senso fare".
   - **Attenzione**: solo se rilevante — task bloccati, dipendenze non risolte, discrepanze tra roadmap e log (es. la roadmap segna come "da fare" qualcosa che i log indicano già completato).

## Principi

- Non riscrivere la roadmap né i log. Skill di sola lettura.
- Se roadmap e log si contraddicono, segnala la contraddizione invece di sceglierne uno arbitrariamente.
- Non generare task che non hanno riscontro né in roadmap né in log: se manca informazione per capire le priorità, dillo invece di inventare un piano plausibile.
- Se ci sono più giorni di log senza voci "Prossimi passi" e la roadmap è generica, l'output può essere più breve: meglio ammettere ambiguità che forzare 4 azioni quando ne emergono 2 con fondamento.
