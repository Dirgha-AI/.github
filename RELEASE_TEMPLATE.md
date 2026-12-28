# Dirgha vX.Y.Z

Released YYYY-MM-DD.

## Summary of user-facing changes

<!-- Two to six lines a user can act on. No internal jargon, no benchmark figures. -->

## Breaking changes and migration steps

<!-- Required when a flag, format, default or API changed. "No breaking changes." otherwise. -->

## Verified SHA-256 digests

| File | SHA-256 |
|---|---|
| `artifact` | `hex` |

## Reproducible build manifest

- product_version: `X.Y.Z`
- policy_hash: `sha256:...`
- dataset_version: `...`
- commit_sha: `40-hex`
- tag: `vX.Y.Z`
- built_at: `ISO-8601`

## SBOM

- CycloneDX: `CycloneDX` 1.6, N components
- SPDX: attached beside the CycloneDX document in the release assets.

## Verification

- Release gate: full heavy suite, Dirgha-Bench invariants, SBOM, offline receipt-chain verification, WASM pin check and the docs truth and freeze gate on the exact commit.
- Signatures: keyless Sigstore (`cosign verify-blob --certificate-identity-regexp ... --certificate-oidc-issuer https://token.actions.githubusercontent.com`).
- Receipts: verify offline with `dirgha evidence verify --in <file> --key <public.pem>`.

## Full changelog

[CHANGELOG.md](https://github.com/Dirgha-AI/dirgha/blob/main/CHANGELOG.md)
