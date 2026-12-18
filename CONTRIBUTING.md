# Contributing Guide

Members of all five wings work in this repository together. Following these rules keeps everyone's work from colliding.

## 1. Before starting any task

```bash
git checkout main
git pull origin main
git checkout -b feature/short-name
```

Branch names are in English and lowercase:

| Type | Example |
|---|---|
| New feature | `feature/map-screen`, `feature/ai-brief` |
| Bug fix | `fix/login-error` |
| Writing, slides, report | `docs/research-sources` |

## 2. Saving and sending your work

```bash
git add .
git commit -m "feat: add map screen"
git push -u origin feature/map-screen
```

Start every commit message with a type:

- `feat:` something new
- `fix:` a bug fix
- `docs:` writing or documentation
- `test:` tests
- `chore:` setup or configuration

## 3. Pull Requests (PR)

1. After pushing, click **Compare & pull request** on GitHub.
2. Fill in the checklist in the template.
3. Add your wing lead or the Team Lead as **Reviewer**.
4. Once the review is approved, use **Squash and merge**.
5. After the merge, delete the branch and start again from step 1 for the next task.

Keep PRs small. A 300-line PR is easy to review; a 3,000-line PR is not. Aim to merge at least once every 2–3 hours.

## 4. If you hit a merge conflict

```bash
git checkout feature/your-branch
git pull origin main
# Open the conflicted files in VS Code, choose which part to keep, then save
git add .
git commit -m "fix: resolve merge conflict"
git push
```

If you are stuck for more than 30 minutes, post a screenshot in the team group.

## 5. Never commit

- `.env` files or any API key, password or Supabase secret / service_role key
- `node_modules/`, `dist/`
- Personal information (phone numbers, addresses)

If a key is pushed by mistake: **tell the Team Lead immediately.** The key must be revoked and replaced with a new one. Deleting the file is not enough, because the key stays in the Git history.

## 6. Issues (tasks and bugs)

- Every task is an Issue: what needs to be done, who does it, and by when.
- Report bugs like this: steps to reproduce, expected result, actual result, screenshot, severity (major / minor).
- Writing `Closes #12` in the PR description closes the Issue automatically when the PR is merged.
