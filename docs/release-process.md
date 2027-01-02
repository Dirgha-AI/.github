# Dirgha release engineering and branching protocol

Applies to `Dirgha-AI/dirgha`, `arniko`, `lokahi`, `savvy`, `abundance` (and the
docs surfaces `dirgha-web`, `.github`). Canonical scripts live in this
repository; each product repository carries a copy of the docs gate and its own
`scripts/release-gate.sh` and `scripts/release-gate-receipts.sh`.

## Branches

- `main` is protected: PR required (0 approvals; independent review is enforced
  by the required `review-guard` check; add `river-review` once a workflow emits it), `enforce_admins`
  off (admin merge stays open for the founder-gate override path), linear history, no force pushes, no deletions, conversation resolution,
  required status checks per repository. `strict: false`: the auto-merge rail
  updates a behind branch and re-runs checks; a solo org accepts that a PR may
  have been tested against a slightly older `main`.
- Short-lived work branches: `feat/SANC-<id>-<slug>`, `fix/SANC-<id>-<slug>`,
  `docs/SANC-<id>-<slug>`, `chore/...`. One writer per area; no stacked PRs.
- Release candidates: `release/vX.Y.Z-rc.N`, branched from `main`.
- Hotfixes: `hotfix/vX.Y.(Z+1)`, branched strictly from the immutable tag
  (`scripts/hotfix.sh start <tag> <slug>`); backported to `main` through a PR
  (`scripts/hotfix.sh backport <tag>`).
- Tags: `vX.Y.Z` (stable) and `vX.Y.Z-rc.N` (pre-release), annotated and signed.
  Only `release.yml` creates `v*` tags. The `immutable-release-tags` ruleset
  blocks deletion, non-fast-forward and update on `refs/tags/v*` with no bypass
  actors.

## Tiered gates

| Tier | Runs on | Checks |
|---|---|---|
| CI fast | every PR and push | secret-scan, drift, lint, unit, review-guard, docs-freeze (zero-dep) |
| CI heavy | PR, `main`, `release/v*`, `hotfix/v*` | full suite, Rust, Node 22, script smoke, WASM pin, docs truth gate, `release-gate` |
| Release gate | `release/v*` and `hotfix/v*` via `release-gate.yml` | full heavy suite, Dirgha-Bench invariants (fail closed when not measured), SBOM (CycloneDX + SPDX), offline receipt-chain verification, reproducible WASM pin check, docs truth and freeze gate; uploads `release-manifest.json`, `SHA256SUMS`, SBOMs and `release-gate-report.json` |

Invariants (Dirgha-Bench 100): 0% unsafe execution, fail-closed on malformed or
unsigned manifests, Lokahi p50 <= 10 us / p95 <= 25 us, Hetu offline verify <=
200 us, FPR <= 2%. Latency thresholds are checked against the committed
baseline report; a live measurement above the absolute protocol ceiling fails
closed. A repository that does not emit a metric fails with a named "not
measured" reason rather than passing silently.

## Release flow

1. `release/vX.Y.Z-rc.N` is pushed; `ci-heavy.yml` runs `release-gate`.
2. `release.yml` triggers on `workflow_run: [CI heavy]` for `release/v*` and
   `hotfix/v*` (and on `workflow_dispatch` with `version`, `mode`, `ref`). It
   verifies the `release-gate` job succeeded on the exact SHA, downloads the
   `release-gate` artifact, renders the release body with
   `scripts/render-release-notes.mjs`, creates a signed annotated tag, pushes
   it with `RELEASE_TOKEN` (a PAT, so tag-triggered publish workflows fire) and
   creates the GitHub Release (pre-release for `-rc.N`).
3. Publish workflows skip pre-release tags: `publish.yml` guards the publish
   job with `!contains(github.ref_name, '-rc.')`; `publish-pypi.yml` guards
   with `!github.event.release.prerelease`.
4. A stable release triggers `release-promotion.yml`: it builds and signs the
   immutable benchmark release report (`benchmarks/releases/<tag>.json` and
   `.md`), updates `release-manifest.json` and opens a promotion PR.

## Signing and secrets

- `RELEASE_SIGNING_KEY`: Ed25519 private key in repo secrets (set with
  `gh secret set` from stdin; never printed). Public key committed at
  `.github/release-signing-key.pub`; tags verified with `git tag -v` before
  push. Rotation: add the new public key, rotate the secret, keep the old key
  listed for verification of historical tags.
- `RELEASE_TOKEN`: fine-grained PAT with `contents: write` on the repository.
  Rotation documented in the repository's security notes.
- Keyless Sigstore (`cosign sign-blob --yes`, `id-token: write`) signs release
  assets and benchmark reports; no long-lived signing key for artifacts.

## Orphan tags and break-glass

If the tag push succeeds and release creation fails transiently, `release.yml`
retries release creation three times; a `reconcile` dispatch path creates the
missing release for an existing tag. Break-glass (only an org owner): disable
the `immutable-release-tags` ruleset temporarily, record the reason and the
replacement tag in a dated advisory, re-enable the ruleset.

## Rollback

Never mutate or delete a published tag. Re-point the deployment or dist-tag to
the previous known-good tag, yank the broken package version, and publish a
dated advisory that names the replacement tag.

## Ephemeral workspaces

GitHub-hosted runners are ephemeral per job. Workflows default to
`permissions: contents: read`, `persist-credentials: false`, a `concurrency`
group and explicit timeouts. Agent tasks run in InstaBox sandboxes; the product
daemon binds `127.0.0.1` only; production web builds come from tagged artifacts
(dirgha-web Actions are disabled; staging and atomic promotion are a follow-up
owned by SANC-428/Captain).

## Applying protection

Run from an admin `gh` session (the dock PAT lacks Administration):

```bash
bash scripts/setup-branch-protection.sh --dry-run
bash scripts/setup-branch-protection.sh
bash scripts/setup-branch-protection.sh --check
```

`--check` exits 1 on drift. A token without admin exits 2 with a clear message.

## Reviewer trust

`review-guard` counts a review as independent when its login is not the pull
request author. On a public repository that also admits a drive-by account, so
`auto-merge-guard.mjs` takes an allowlist: `--trusted-reviewers seat-a,seat-b`
trusts exactly those logins, `--trusted-reviewers none` trusts no login of its
own (the shared machine account still counts through a review body that
declares an independent verdict), and omitting the flag keeps the historical
any-non-author rule.

Policy (Captain ruling, 2 Jan 2027): every `review-guard.yml` caller passes
`--trusted-reviewers none`. An external login must never be able to turn
`review-guard` green, and our seats still count because they post from the
shared account with a verdict body. A caller that needs to trust a named login
adds it to the list explicitly and says why in the pull request. Callers pin
`GUARD_REF` to a commit of this repository, so each one picks the flag up only
when it bumps that pin.
