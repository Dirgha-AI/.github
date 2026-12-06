# Dirgha-AI org defaults

Dirgha AI builds open, local-first security and governance infrastructure for autonomous agents and robots. This repository holds the community-health files that GitHub applies as org-wide defaults across the organization.
See the [org profile](profile/README.md) and [dirgha.ai](https://dirgha.ai).

This directory is the source of truth for files that GitHub applies as **org-wide defaults** to every repository under the `Dirgha-AI` organization.

## How to deploy

Push this directory as the root of a repository literally named `.github`:

```bash
# From this directory
git init
git add .
git commit -m "chore: initial org-level community-health files"
git branch -M main
git remote add origin git@github.com:Dirgha-AI/.github.git
git push -u origin main
```

Once this repo exists:

- `profile/README.md` becomes the **org landing page** at https://github.com/Dirgha-AI.
- `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `CONTRIBUTING.md`, `.github/FUNDING.yml`, `.github/pull_request_template.md`, and `.github/ISSUE_TEMPLATE/*` become **default versions** for every repo in the org that doesn't ship its own copy.
- Individual repos can override any file by adding a repo-level copy. This is desirable for things like `CODEOWNERS` (repo-specific by definition) and `LICENSE` (license varies per repo).

## What goes here vs in each repo

| File | Here (org default) | Per-repo override expected? |
|---|---|---|
| `CODE_OF_CONDUCT.md` | ✅ single version | Rarely |
| `SECURITY.md` | ✅ generic + policy | Yes, if repo has a non-standard scope |
| `SUPPORT.md` | ✅ org-wide "where to ask" | Yes, for repo-specific channels |
| `CONTRIBUTING.md` | ✅ DCO + CLA + commit style | Yes, when per-repo recipes exist |
| `.github/FUNDING.yml` | ✅ org-level sponsor button | No |
| `.github/ISSUE_TEMPLATE/*` | ✅ generic templates | Yes, when a repo needs more specificity |
| `profile/README.md` | ✅ org landing page | N/A (only in `.github` repo) |
| `LICENSE` / `NOTICE.md` | ❌ varies by repo | Always per-repo |
| `CODEOWNERS` | ❌ varies by repo | Always per-repo |
| `pull_request_template.md` | ⚠️ generic ok, most repos will override | Frequently |

## Repos that benefit today

- `Dirgha-AI/dirgha` — local coding agent, loopback gateway, host execution, and desktop sidecar.
- `Dirgha-AI/arniko` — pre-release code, IaC, container, and supply-chain security scanner.
- `Dirgha-AI/lokahi` — deterministic MCP and VLA policy engine.
- `Dirgha-AI/abundance` — non-custodial agent spend and payment rail (preview).
- `Dirgha-AI/Rama-I-Dirgha-AI-OS`, `Dirgha-AI/ahimsa-ai`, `Dirgha-AI/synthetic-humanism`.

## Maintenance

When something in here changes (e.g., security contact moves, CoC revised), it propagates to every repo in the org on the next page view. No per-repo PRs needed for baseline community-health updates.

Questions, or a change to the org-wide contact, go to `hello@dirgha.ai`.

## Not included

This repo **does not** contain source code. Org-level repos should stay small, stable, and obvious. For actual product code, use the product repos.
