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

## Drift gate and daily Truth Sheet

This repository also holds the org-wide drift gate: one zero-dependency Node checker (`scripts/drift-gate.mjs`), one rule file (`config/repos.json`), the Truth Sheet generator (`scripts/truth-sheet.mjs`), and their tests (`tests/`). It is CI infrastructure, not product code.

### What the gate blocks

Each flagship repository calls the reusable workflow `.github/workflows/drift-gate.yml` on every pull request and push to `main`:

```yaml
name: Drift gate

on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  drift-gate:
    uses: Dirgha-AI/.github/.github/workflows/drift-gate.yml@<40-hex-commit-sha>
    with:
      repo-name: arniko
```

Pin the reusable workflow to a full commit SHA of this repository (the merge commit of the gate change) and bump the pin in the callers when the gate changes. A private repository passes its own rule file with `config-path` (relative to its checkout) instead of `config/repos.json`.

The gate fails the check on four drift classes, driven by `config/repos.json` (the seven public flagship repositories: dirgha, arniko, lokahi, savvy, Hetu, abundance, sancho):

| Class | What it checks |
|---|---|
| **version** | Every configured version source equals the repository's canonical manifest (`package.json`, `pyproject.toml`, `manifest.yaml`), and the newest dated `CHANGELOG.md` heading names that version. Independent versions (the Rust kernel, a paper citation, private workspace packages) are recorded as facts, not errors. |
| **manifest** | Manifests hold their contract: `modules.manifest.json` schema, unique ids, version/source honesty, licence tokens; the latest `docs/compatibility/manifest-*.json` agrees with `package.json` and the module manifest; package names match the naming map; a benchmark manifest's required keys and task counts match its task files and catalogue. |
| **naming** | `Dirgha` is the single product name: module display names start with `Dirgha`, repo aliases stay in the naming map, package names match (`@dirgha/code`, `@dirgha/arniko`, `@dirgha/abundance`, `dirgha-savvy`, `dirgha-witness`, `lokahi`, `sancho`), legacy Hetu CLI/image/workflow names are refused (wire-format `hetu-*` schema ids stay), and docs never suggest the unrelated PyPI names. |
| **doc** | Required doc pointers exist, version claims in docs equal the canonical version or the module version they describe (`docs/compatibility/README.md` matrix, `docs/MODULES.md` table, security-pack release pointers, `docs/FREEZE.md`, release notes for the current version), and versioned files exist. |

Known drift can be baselined with an allowlist entry that carries a `reason` and an `expires` date. An expired entry fails the gate; an entry that no longer matches anything warns so it gets removed.

Run it locally against a checkout:

```bash
node scripts/drift-gate.mjs --repo ../arniko --name arniko
node scripts/drift-gate.mjs --workspace ..            # all repositories side by side
node --test tests/*.test.mjs
```

### The daily Truth Sheet

`scripts/truth-sheet.mjs` reconciles the repositories side by side and writes one Markdown sheet: the version table (canonical version, source of truth, latest tag, independent versions, gate status), the `dirgha` module map against each sibling repository, drift findings (cross-repo, per-repo, baselined), evidence pointers with the numbers that can be read mechanically, and the changes since the previous sheet.

- `.github/workflows/truth-sheet.yml` runs daily at 06:00 UTC (and on `workflow_dispatch`) over the public flagship repositories, writes the sheet to the run summary, and uploads it as the `truth-sheet` artifact.
- The internal copy adds the private repository and is published to the internal dashboard.

Cross-repo drift (a module version in `dirgha/modules.manifest.json`, the compatibility manifest, or a benchmark manifest's product versions disagreeing with the sibling repository) is reported in the Truth Sheet and fails the workspace run; per-repo drift fails the pull request check in the repository that owns it.

## Not included

This repo **does not** contain product source code. Org-level repos should stay small, stable, and obvious. The drift gate scripts and config are the one exception: CI infrastructure with no dependencies. For actual product code, use the product repos.
