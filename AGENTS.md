# AGENTS.md — shared rules for every Dirgha-AI repository

This file is the org-wide rule set. Each repository's own `AGENTS.md` adds
repository-specific commands and boundaries; where they conflict, the stricter
rule wins. Canonical tooling lives in this repository (`scripts/`,
`config/`, `.github/workflows/`).

## What we are building

- Dirgha is one product. Modules (Dirgha Guard, Scan, Witness, Pay, Computer
  Use, Mail, Health, Science, Lab, Receipts, Avatars, Jobs) keep their own
  repositories so they can be installed, audited or replaced on their own; that
  is an installation detail, not a separate product.
- Category line, verbatim: `security, control and payment infrastructure for enterprise agents and robots.`
- One-liner, verbatim: `Every agent action gets a rule, an owner, and a receipt.`
- Positioning is roadmap-forward: today / next / target. Never describe planned
  work as shipped.
- No competitor names in external copy. No retracted figures (59.3, 15.8, 42.9,
  30.2, 68.3, 18.4, 19.2, 93.9, 93.8, 23.2, 80.9, 40.1, 32.3, 23.4, 93.4, 17.7,
  56.6, 12.2, 40.0 percent; retired latency 7.57, 7.61, 4.43, 149.78, 5.52 us,
  102.1, 101.1 ms; comparator 100 TPR). Citable figures only, each with corpus,
  configuration, command, date and engine.
- No secrets in a message, a repo or a report. Never make a repository public
  without Salik's explicit say-so.

## Branches and releases

- `main` is protected: PR required, linear history, no force pushes, no
  deletions, required checks. Work on short-lived
  `feat|fix|docs|chore/SANC-<id>-<slug>` branches; one writer per area; no
  stacked PRs.
- Release candidates: `release/vX.Y.Z-rc.N`; hotfixes: `hotfix/vX.Y.(Z+1)` from
  the immutable tag (`scripts/hotfix.sh`).
- Tags `vX.Y.Z` are annotated, signed and immutable (`immutable-release-tags`
  ruleset). Only `release.yml` creates them.
- Versioning: stay in `0.x.y` until every gate passes; `lokahi` and
  `@dirgha/code` are past 1.0 and increment honestly.
- Rollback never mutates a tag: re-point the deployment or dist-tag, yank the
  version, publish a dated advisory.

## Gates

- CI fast (every PR): secret-scan, drift, lint, unit, review-guard, docs-freeze.
- CI heavy: full suite, Rust, Node 22, script smoke, WASM pin, docs truth gate,
  release-gate.
- Release gate: full heavy suite, Dirgha-Bench invariants (fail closed when not
  measured), SBOM, offline receipt-chain verification, reproducible WASM pin,
  docs truth and freeze gate.
- Independent review by another model (never the author) before merge; CI green
  at the exact head; changelog entry; merge with `--match-head-commit <sha>`.
- Docs truth and freeze gate: `node scripts/docs-freeze-gate.mjs --repo . --name <repo>`
  (banned words, em dash, category line, one-liner, one-product, retracted
  figures, competitor names, inline metrics). `docs/MODULES.md`, `sitemap.xml`
  and `release-manifest.json` are SSOT; benchmark numbers live in
  `benchmarks/releases/<tag>.json` / `.md`, never inline in README or llms.txt.
- Generated docs follow `modules.manifest.json`: `release-sync.mjs --check`
  must pass.

## Founder gates (ask Salik)

- External sends, spend outside the approved envelope, hiring, legal/corporate,
  irreversible public acts (new public repos, making a repo public, website
  deploy, publishing packages, arXiv submission, payments).
- Content and copy claims go through the content pipeline; routine engineering
  decisions are made and logged.

## Agent hygiene

- Heavy work (builds, suites, installs, cargo, clones, big scans, renders,
  benchmarks) runs on InstaBox sandboxes, never the laptop.
- One writer per area; check open PRs before touching files another active
  thread is changing.
- Leave evidence: report with Outcome, PR, Needs, Cost, Lesson; no secrets, no
  competitor names, no retracted figures, no private paths in public files.
- Never run destructive git commands (`reset --hard`, `checkout --`, `clean`)
  without the owner's explicit request.
