#!/usr/bin/env node
/**
 * contracts.mjs — cross-repo contract parity.
 *
 * Some contracts are owned by one repository and vendored byte-for-byte by
 * another (so no repository can drift silently). Each entry names the owner
 * file and every vendored copy; the check fails when any copy differs from the
 * owner at the default branch.
 *
 * Usage:
 *   node scripts/contracts.mjs            check every contract
 *   node scripts/contracts.mjs --json     print the comparison result
 *
 * No dependencies: Node 22+ with global fetch.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CONTRACTS = [
  {
    name: "dirgha.spend-envelope/v1",
    owner: { repo: "Dirgha-AI/dirgha", ref: "main", file: "src/spend/spend-envelope.schema.json" },
    copies: [{ repo: "Dirgha-AI/abundance", ref: "main", file: "src/wallet/spend-envelope.schema.json" }],
  },
  {
    name: "dirgha.approval-record/v1",
    owner: { repo: "Dirgha-AI/dirgha", ref: "main", file: "src/approvals/approval-record.schema.json" },
    copies: [{ repo: "Dirgha-AI/savvy", ref: "main", file: "src/savvy/approval-record.schema.json" }],
  },
  {
    name: "dirgha.export-envelope/v1",
    owner: { repo: "Dirgha-AI/dirgha", ref: "main", file: "src/observability/export-envelope.schema.json" },
    copies: [{ repo: "Dirgha-AI/savvy", ref: "main", file: "src/savvy/export_envelope.schema.json" }],
  },
  {
    name: "dirgha.redaction-patterns/v1",
    owner: { repo: "Dirgha-AI/dirgha", ref: "main", file: "src/observability/redaction-patterns.json" },
    copies: [{ repo: "Dirgha-AI/savvy", ref: "main", file: "src/savvy/redaction-patterns.json" }],
  },
];

export function rawUrl(repo, ref, file) {
  return `https://raw.githubusercontent.com/${repo}/${ref}/${file}`;
}

function normalize(text) {
  return String(text).replace(/\r\n/g, "\n").trimEnd();
}

async function fetchText(loc, fetchImpl) {
  const url = rawUrl(loc.repo, loc.ref, loc.file);
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`${loc.repo}/${loc.file}: HTTP ${response.status}`);
  return response.text();
}

/** Compare every copy against its owner. Returns one row per contract. */
export async function checkContracts(contracts = CONTRACTS, fetchImpl = fetch) {
  const rows = [];
  for (const contract of contracts) {
    const ownerText = normalize(await fetchText(contract.owner, fetchImpl));
    const copies = [];
    for (const copy of contract.copies) {
      const copyText = normalize(await fetchText(copy, fetchImpl));
      copies.push({ repo: copy.repo, file: copy.file, matches: copyText === ownerText });
    }
    rows.push({ name: contract.name, owner: `${contract.owner.repo}/${contract.owner.file}`, copies });
  }
  return rows;
}

export function driftRows(rows) {
  const drift = [];
  for (const row of rows) {
    for (const copy of row.copies) {
      if (!copy.matches) drift.push({ contract: row.name, owner: row.owner, copy: `${copy.repo}/${copy.file}` });
    }
  }
  return drift;
}

async function main(argv) {
  const rows = await checkContracts();
  if (argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
    return 0;
  }
  const drift = driftRows(rows);
  if (drift.length === 0) {
    const count = rows.reduce((sum, row) => sum + row.copies.length, 0);
    process.stdout.write(`contracts: ${count} vendored copies match their owner\n`);
    return 0;
  }
  process.stdout.write("contracts: vendored copies drifted from their owner\n");
  for (const row of drift) process.stdout.write(`  ${row.contract}: ${row.copy} != ${row.owner}\n`);
  process.stdout.write("re-vendor the copy from the owner file\n");
  return 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
