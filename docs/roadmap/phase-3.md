# Phase 3 · Editing from the web

> Goal: a status or a due date changes from the web without opening a session, as a commit with the author of who changed it; the next pull brings it to the agent.

## Steps

- ⬜ 3.2 The GitHub App asks for contents write, approved by the owner of each repo (it reads only, since D24)
- ⬜ 3.1 An ID for every item in the linked repos (D8): the decisions and the people that still lack one
- ⬜ 3.3 Edit one field in core: status, owner and due of a `lines` item, with the project's conventions applied (the archive of done steps)
- ⬜ 3.4 Commit from the web with the author of who edits; conflicts at field level
- ⬜ 3.5 Notes for the agent written from the web into `.plancia/inbox/`
- ⬜ 3.6 Delegation, the "to approve" status and the agent's proposals in `.plancia/proposals/`
- ⬜ 3.7 Registries as one file per record

## Status

- Not started. The GitHub App exists and is installed on every linked repo (D24); it needs write access (3.2). The other prerequisite is met: on the first linked project every product step has an ID (it was 5 out of about 187 on 2026-11-13).
- The rules a write must respect (archive, checks) live in the plugin's hooks, which a write from the web would skip: 1.11 comes first.
