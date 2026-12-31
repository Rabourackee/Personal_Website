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
