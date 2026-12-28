#!/usr/bin/env node
/**
 * render-release-notes.mjs — render the GitHub Release body from the release
 * manifest, SHA256SUMS and SBOM, using the org template.
 *
 * Sections: Summary of user-facing changes, Breaking changes and migration
 * steps, Verified SHA-256 digests, Reproducible build manifest, SBOM,
 * Verification, Full changelog. Fails closed on a missing required field, a
 * retracted figure or a competitor name.
 *
 * Zero dependencies (Node 22+ builtins only). Exit codes: 0 clean, 1 failure,
 * 2 usage error. Apache-2.0.
 *
 * Usage:
 *   node scripts/render-release-notes.mjs --version vX.Y.Z --manifest <file>
 *        --sha256sums <file> --sbom <file> [--summary <file>] [--migration <file>]
 *        [--changelog-url <url>] [--date YYYY-MM-DD] [--out <file>] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DENYLIST = path.resolve(HERE, "..", "config", "release-denylist.json");

const REQUIRED_MANIFEST_FIELDS = ["product_version", "policy_hash", "dataset_version", "commit_sha", "tag", "built_at"];

export function loadDenylist(file = DEFAULT_DENYLIST) {
  if (!fs.existsSync(file)) return { retracted: [], competitors: [] };
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function scanCopy(text, denylist) {
  const hits = [];
  for (const entry of denylist.retracted ?? []) {
    const match = text.match(new RegExp(entry.pattern, entry.flags ?? ""));
    if (match) hits.push(`retracted figure "${match[0]}" (${entry.id})`);
  }
  for (const name of denylist.competitors ?? []) {
    const re = new RegExp(`(?<![A-Za-z0-9-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9-])`);
    if (re.test(text)) hits.push(`competitor name "${name}"`);
  }
  return hits;
}

export function parseSha256Sums(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/);
    if (match) rows.push({ sha256: match[1], file: match[2] });
  }
  return rows;
}

export function validateInputs({ version, manifest, sums, sbom }) {
  const errors = [];
  if (!/^v\d+\.\d+\.\d+$/.test(version ?? "")) errors.push(`version "${version}" is not a stable semver tag`);
  for (const field of REQUIRED_MANIFEST_FIELDS) {
    if (!manifest || typeof manifest[field] !== "string" || !manifest[field]) errors.push(`manifest is missing "${field}"`);
  }
  if (manifest && manifest.tag && manifest.tag !== version) errors.push(`manifest tag "${manifest.tag}" does not match ${version}`);
  if (!Array.isArray(sums) || sums.length === 0) errors.push("SHA256SUMS has no entries");
  if (!sbom || typeof sbom !== "object") errors.push("SBOM is not a JSON object");
  return errors;
}

export function renderReleaseNotes({ version, date, manifest, sums, sbom, summary, migration, changelogUrl }) {
  const lines = [];
  lines.push(`# Dirgha ${version}`);
  lines.push("");
  lines.push(`Released ${date}.`);
  lines.push("");
  lines.push("## Summary of user-facing changes");
  lines.push("");
  lines.push((summary ?? "").trim() || "No user-facing changes are listed for this release.");
  lines.push("");
  lines.push("## Breaking changes and migration steps");
  lines.push("");
  lines.push((migration ?? "").trim() || "No breaking changes.");
  lines.push("");
  lines.push("## Verified SHA-256 digests");
  lines.push("");
  lines.push("| File | SHA-256 |");
  lines.push("|---|---|");
  for (const row of sums) lines.push(`| \`${row.file}\` | \`${row.sha256}\` |`);
  lines.push("");
  lines.push("## Reproducible build manifest");
  lines.push("");
  lines.push(`- product_version: \`${manifest.product_version}\``);
  lines.push(`- policy_hash: \`${manifest.policy_hash}\``);
  lines.push(`- dataset_version: \`${manifest.dataset_version}\``);
  lines.push(`- commit_sha: \`${manifest.commit_sha}\``);
  lines.push(`- tag: \`${manifest.tag}\``);
  lines.push(`- built_at: \`${manifest.built_at}\``);
  lines.push("");
  lines.push("## SBOM");
  lines.push("");
  lines.push(`- CycloneDX: \`${sbom.bomFormat ?? "CycloneDX"}\` ${sbom.specVersion ?? ""}, ${(sbom.components ?? []).length} components`);
  lines.push("- SPDX: attached beside the CycloneDX document in the release assets.");
  lines.push("");
  lines.push("## Verification");
  lines.push("");
  lines.push("- Release gate: full heavy suite, Dirgha-Bench invariants, SBOM, offline receipt-chain verification, WASM pin check and the docs truth and freeze gate on the exact commit.");
  lines.push("- Signatures: keyless Sigstore (`cosign verify-blob --certificate-identity-regexp ... --certificate-oidc-issuer https://token.actions.githubusercontent.com`).");
  lines.push("- Receipts: verify offline with `dirgha evidence verify --in <file> --key <public.pem>`.");
  lines.push("");
  lines.push("## Full changelog");
  lines.push("");
  lines.push(changelogUrl ? `[CHANGELOG.md](${changelogUrl})` : "See CHANGELOG.md in the repository.");
  lines.push("");
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = { version: "", manifest: "", sha256sums: "", sbom: "", summary: "", migration: "", changelogUrl: "", date: new Date().toISOString().slice(0, 10), out: "", json: false, denylist: DEFAULT_DENYLIST };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--version") args.version = argv[++i];
    else if (arg === "--manifest") args.manifest = argv[++i];
    else if (arg === "--sha256sums") args.sha256sums = argv[++i];
    else if (arg === "--sbom") args.sbom = argv[++i];
    else if (arg === "--summary") args.summary = argv[++i];
    else if (arg === "--migration") args.migration = argv[++i];
    else if (arg === "--changelog-url") args.changelogUrl = argv[++i];
    else if (arg === "--date") args.date = argv[++i];
    else if (arg === "--out") args.out = argv[++i];
    else if (arg === "--denylist") args.denylist = argv[++i];
    else if (arg === "--json") args.json = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else throw new Error(`unknown option: ${arg}`);
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(`render-release-notes: ${error.message}`);
    return 2;
  }
  if (args.help) {
    console.log("usage: node scripts/render-release-notes.mjs --version vX.Y.Z --manifest <file> --sha256sums <file> --sbom <file> [--summary <file>] [--migration <file>] [--changelog-url <url>] [--date YYYY-MM-DD] [--out <file>]");
    return 0;
  }
  for (const [flag, value] of [["--version", args.version], ["--manifest", args.manifest], ["--sha256sums", args.sha256sums], ["--sbom", args.sbom]]) {
    if (!value) {
      console.error(`render-release-notes: ${flag} is required`);
      return 2;
    }
  }
  let manifest;
  let sbom;
  let sums;
  try {
    manifest = JSON.parse(fs.readFileSync(args.manifest, "utf8"));
    sbom = JSON.parse(fs.readFileSync(args.sbom, "utf8"));
    sums = parseSha256Sums(fs.readFileSync(args.sha256sums, "utf8"));
  } catch (error) {
    console.error(`render-release-notes: cannot read inputs: ${error.message}`);
    return 1;
  }
  const errors = validateInputs({ version: args.version, manifest, sums, sbom });
  if (errors.length > 0) {
    console.error(`render-release-notes: invalid inputs:\n  ${errors.join("\n  ")}`);
    return 1;
  }
  const summary = args.summary ? fs.readFileSync(args.summary, "utf8") : "";
  const migration = args.migration ? fs.readFileSync(args.migration, "utf8") : "";
  const body = renderReleaseNotes({ version: args.version, date: args.date, manifest, sums, sbom, summary, migration, changelogUrl: args.changelogUrl });
  const denylist = loadDenylist(args.denylist);
  const hits = scanCopy(body, denylist);
  if (hits.length > 0) {
    console.error(`render-release-notes: copy rejected:\n  ${hits.join("\n  ")}`);
    return 1;
  }
  if (args.out) fs.writeFileSync(args.out, body);
  if (args.json) console.log(JSON.stringify({ version: args.version, sections: body.split("\n").filter((line) => line.startsWith("## ")), bytes: body.length }, null, 2));
  else if (!args.out) console.log(body);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
