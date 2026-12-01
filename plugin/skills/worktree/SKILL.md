---
name: worktree
description: Creates, lists or removes a second folder of the repo on its own branch (a git worktree), to work on two areas in two agent sessions at once without touching each other's files, for example the work on main and the product on the branch product. Use it when the user writes /worktree, asks for "a folder for the product", "a second folder", to "work in parallel", "lavorare in parallelo", or to remove a parallel folder.
allowed-tools:
  - Bash(git worktree list)
  - Bash(git worktree list *)
---

# Worktree

A worktree is a second folder of the same repo on another branch. Two agent sessions, one per folder, work at the same time without touching each other's files: the main folder stays on `main` (the work, the merges, the pushes), the second one on its branch (usually `product`: the roadmap and the code). If `CLAUDE.md` has a section on the two folders, it says which files belong to which; otherwise propose to add one, after a yes, in the words of the template's ("Two folders: work and product in parallel", https://github.com/LorenzoLodigiani/plancia/blob/main/template/CLAUDE.md).

Without arguments: `list`. `new` without a branch: propose `product`. Every command runs from the main folder: `main="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"`.

## new <branch> [folder]

The folder goes next to the main one, named `<main folder> <branch>` unless the user gives another name. If it exists already, stop and say so.

```bash
dir="$(dirname "$main")/$(basename "$main") <branch>"
git -C "$main" show-ref --verify --quiet refs/heads/<branch> \
  && git -C "$main" worktree add "$dir" <branch> \
  || git -C "$main" worktree add -b <branch> "$dir" main
for f in .env .env.local .venv; do [ -e "$main/$f" ] && ln -s "$main/$f" "$dir/$f"; done
```

The links keep one copy of the secrets and of the local environment. Other local folders not in git (data downloaded by hand) are linked the same way, if the user names them.

Then tell the user, in a few lines:
- open the folder in a new window (in VS Code: File → New Window, then Open Folder), one agent session per folder;
- **the files of an area are changed only from its folder**, reformatting included: the same file changed on both sides is a conflict at the merge. `log/` is the exception: it merges by itself;
- in the second folder, items are closed with `plancia close <ID> --note "…"`, not by changing their status: Plancia sees a parallel worktree, and `plancia closing --write` applies them in the main folder after the merge;
- in the evening `/close` in the second folder first (commit, merge into `main`), then `/close` in the main one (closings applied, push).

## list

`git worktree list`, and for each branch other than `main` its commits not yet in `main`: `git -C "$main" log --oneline main..<branch>`.

## remove <branch>

1. Find its folder in `git worktree list --porcelain`. `git -C <folder> status --short` must be empty; otherwise show what is left and ask.
2. Commits not yet in `main` (`git -C "$main" log --oneline main..<branch>`): say so, and propose to merge first.
3. After a yes: remove the links made by `new` (`find <folder> -maxdepth 1 -type l -delete`), then `git -C "$main" worktree remove <folder>`. The branch is deleted with `git -C "$main" branch -d <branch>` only when it is merged into `main`; otherwise it stays, and say so.
