# Notes for Claude sessions

`README.md` explains the site: where things live, how to add a project, images, apps and deploying. Read it first. This file holds what is easy to get wrong.

## Working here

- Several sessions may use this folder at once. `git fetch` before editing, commit only the files you changed, never force push.
- Every push to `main` deploys yuhanwang.net and cancels a deploy that is still running. Check the live page after a deploy.
- `git push` of many images can end with "Everything up-to-date" without having sent them. Compare `git rev-parse HEAD origin/main` afterwards; if they differ, use `git -c http.postBuffer=52428800 push origin main`.
- This repository is public. Keep personal details and secrets out of it.

## Apps under `/play/`

- They live in their own repositories. Change an app there, not in `.apps/` (a copy, rebuilt every time).
- The deploy clones every app. If one repository or branch in `apps.json` is missing, the whole site fails to deploy.
- `"drop"` in `apps.json` removes files the site does not need. When an app starts to use a new library file, check that it is not dropped. `node scripts/fetch_apps.mjs` makes the same copy as the deploy.

## Temporary: Virtual Orchestra comes from a branch

Its `"ref"` in `apps.json` is `claude/project-thread-hpah3r`, not `main`, because the site shows work (the musicians' entrance, the loading screen, the English interface) that is still in [an open pull request](https://github.com/Rabourackee/virtual-orchestra/pull/1).

- Whatever is pushed to that branch goes live at the next deploy, even one started for another page.
- Once the pull request is merged: set `"ref"` to `main`, deploy, and only then delete the branch. Remove this section too.
