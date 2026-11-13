---
name: log
description: Registra i progressi della giornata di lavoro corrente in un file di log giornaliero dentro la cartella docs/logs/ del progetto, e aggiorna automaticamente le checkbox di docs/roadmap.md in base al lavoro fatto. Usa questa skill quando l'utente scrive /log, chiede di "loggare" o "salvare i progressi", vuole annotare cosa ha fatto oggi, o chiede un riepilogo della sessione da salvare su file. Se il file di log del giorno esiste già, la skill appende invece di sovrascrivere.
---

# Log

Registra i progressi della sessione corrente in `./docs/logs/DD-MM-YYYY.md`, relativo alla working directory del progetto attivo, e sincronizza lo stato di `./docs/roadmap.md` di conseguenza. Il log è append-only; la roadmap viene aggiornata sul posto (le sue checkbox riflettono lo stato attuale, non uno storico).

## Procedura

1. **Determina la data odierna** con il comando shell (non fidarti della data nel tuo contesto):
   ```bash
   date +%d-%m-%Y
   ```

2. **Determina il contenuto da loggare.**
   Guarda cosa è stato fatto nella sessione corrente: file creati o modificati, comandi eseguiti, decisioni prese, problemi risolti, task completati. Non chiedere all'utente di riassumere lui stesso: ricostruisci tu dal contesto della conversazione.

   Se la sessione non ha prodotto lavoro concreto (solo domande, nessuna azione), chiedi brevemente cosa loggare invece di inventare contenuto.

3. **Verifica se `./docs/logs/` esiste.** Se non esiste, creala.

4. **Verifica se `./docs/logs/DD-MM-YYYY.md` esiste già.**
   - Se non esiste: crealo con l'intestazione e la prima voce.
   - Se esiste: leggilo, poi appendi una nuova voce in fondo, separata da un separatore `---`. Non toccare il contenuto già presente.

5. **Formato della voce.** Ogni voce ha un timestamp orario (non solo la data, perché nello stesso giorno possono esserci più sessioni), un elenco puntato dei progressi, e opzionalmente una sezione "Prossimi passi" se emersa dalla sessione.

   ```markdown
   # Log DD-MM-YYYY

   ## HH:MM

   - Progresso concreto 1
   - Progresso concreto 2

   ### Prossimi passi
   - (solo se rilevante)
   ```

   Per l'orario usa:
   ```bash
   date +%H:%M
   ```

   Se è la seconda (o successiva) voce del giorno, non ripetere l'intestazione `# Log DD-MM-YYYY`, solo la nuova sezione `## HH:MM` preceduta da `---`.

6. **Sincronizza `./docs/roadmap.md`.**
   Leggi `roadmap.md`. Per ogni to-do (standard, GTM, o specifico) ancora non `[X]`, confronta con quanto appena loggato:
   - Se il lavoro di questa sessione lo completa, segnalo `[X]`.
   - Se lo ha avviato ma non concluso, segnalo `[~]`.
   - Se non è stato toccato, lascialo invariato.
   Non retrocedere mai un to-do già `[X]` a `[~]` o `[ ]`.
   Se il lavoro loggato riguarda qualcosa che non compare in nessun to-do esistente (una feature nuova non prevista), aggiungi una voce sotto "To-do specifici del progetto" con lo stato corretto (`[X]` o `[~]`), invece di lasciare la roadmap incompleta rispetto alla realtà.
   Se "Prossimi passi" nella voce di log appena scritta indica lavoro concreto non ancora in roadmap, aggiungilo come `[ ]`.

7. **Conferma all'utente** con due righe secche: percorso del file di log (creato o appeso), ed eventuali to-do di `roadmap.md` aggiornati (elenco breve, o "nessuna modifica alla roadmap" se non applicabile). Non riassumere il contenuto del log, l'utente lo sa già.

## Principi

- Contenuto specifico, non generico. "Implementata autenticazione JWT su /api/login" non "Lavorato sul backend".
- Niente valutazioni di merito o tono motivazionale nel log. È un registro fattuale, non un diario.
- La roadmap deve restare uno specchio fedele dello stato reale: se non sei sicuro che un to-do sia completo, segnalo `[~]` invece di `[X]` — è meglio sottostimare che dichiarare fatto qualcosa di incerto.
- Se il progetto non ha una working directory chiara (percorso ambiguo), chiedi dove si trova prima di creare file.
