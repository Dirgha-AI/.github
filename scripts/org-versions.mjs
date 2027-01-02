#!/usr/bin/env node
/**
 * org-versions.mjs — one generated snapshot of the released version of every
 * Dirgha-AI product, so no repository hand-maintains its own copy.
 *
 * The version source for each repository is its canonical version file from
 * config/repos.json (package.json /version, pyproject.toml `version = "..."`),
 * read from the default branch. Repositories outside config/repos.json
 * (machine-mail, oversight-bench) are listed in EXTRA_REPOS below.
 *
 * Usage:
 *   node scripts/org-versions.mjs --write              regenerate config/org-versions.json
 *   node scripts/org-versions.mjs --check              exit 1 when the committed file is stale
 *   node scripts/org-versions.mjs --check --consumers  also check dirgha and oversight-bench manifests
 *   node scripts/org-versions.mjs --json               print the snapshot
 *
 * No dependencies: Node 22+ with global fetch.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const SNAPSHOT_PATH = path.join(ROOT, "config", "org-versions.json");
export const REPOS_PATH = path.join(ROOT, "config", "repos.json");
export const SCHEMA = "dirgha.org-versions.v1";

/** Repositories that are not in config/repos.json. */
export const EXTRA_REPOS = {
  "machine-mail": {
    repo: "Dirgha-AI/machine-mail",
    ref: "main",
    canonical: { file: "pyproject.toml", kind: "regex", pattern: '^version = "([^"]+)"', flags: "m" },
  },
  "oversight-bench": {
    repo: "Dirgha-AI/oversight-bench",
    ref: "main",
    canonical: { file: "manifest.yaml", kind: "regex", pattern: "^bench_version:\\s*[\"']?([0-9][^\\s#\"']*)", flags: "m" },
  },
};

function pointerLookup(value, pointer) {
  let node = value;
  for (const raw of String(pointer).split("/").filter(Boolean)) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (node === null || typeof node !== "object" || !(key in node)) return undefined;
    node = node[key];
  }
  return node;
}

/** Extract a version from a canonical file's text using the repos.json rule. */
export function extractVersion(text, canonical) {
  if (typeof text !== "string") throw new Error("canonical file text is not a string");
  if (canonical.kind === "json") {
    const pointer = canonical.pointer ?? "/version";
    const value = pointerLookup(JSON.parse(text), pointer);
    if (typeof value !== "string" || value.length === 0) throw new Error(`no string at ${pointer}`);
    return value;
  }
  if (canonical.kind === "regex") {
    const match = new RegExp(canonical.pattern, canonical.flags ?? "").exec(text);
    if (!match || !match[1]) throw new Error(`pattern ${canonical.pattern} did not match`);
    return match[1];
  }
  throw new Error(`unsupported canonical kind: ${canonical.kind}`);
}

/** The repo table: config/repos.json entries plus EXTRA_REPOS. */
export function loadRepoTable(reposPath = REPOS_PATH) {
  const config = JSON.parse(fs.readFileSync(reposPath, "utf8"));
  const table = {};
  for (const [name, entry] of Object.entries(config.repos ?? {})) {
    table[name] = { repo: entry.repo, ref: "main", canonical: entry.canonical };
  }
  for (const [name, entry] of Object.entries(EXTRA_REPOS)) {
    if (!table[name]) table[name] = entry;
  }
  return table;
}

export function rawUrl(repo, ref, file) {
  return `https://raw.githubusercontent.com/${repo}/${ref}/${file}`;
}

/** Fetch the version of one repository from its canonical file. */
export async function fetchVersion(name, entry, fetchImpl = fetch) {
  const url = rawUrl(entry.repo, entry.ref ?? "main", entry.canonical.file);
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`${name}: ${url} returned HTTP ${response.status}`);
  const version = extractVersion(await response.text(), entry.canonical);
  return { repo: entry.repo, ref: entry.ref ?? "main", version };
}

/** Build the full snapshot. Throws when any repository cannot be read. */
export async function collectVersions({ table = loadRepoTable(), fetchImpl = fetch } = {}) {
  const repos = {};
  for (const name of Object.keys(table).sort()) {
    repos[name] = await fetchVersion(name, table[name], fetchImpl);
  }
  return { schema: SCHEMA, repos };
}

/** Differences between the committed snapshot and the live one. */
export function diffSnapshots(committed, live) {
  const drift = [];
  const names = new Set([...Object.keys(committed?.repos ?? {}), ...Object.keys(live?.repos ?? {})]);
  for (const name of [...names].sort()) {
    const a = committed?.repos?.[name] ?? null;
    const b = live?.repos?.[name] ?? null;
    if (a?.version !== b?.version || a?.repo !== b?.repo || a?.ref !== b?.ref) {
      drift.push({ repo: name, committed: a?.version ?? null, live: b?.version ?? null });
    }
  }
  return drift;
}

/** In-repo dirgha modules whose version tracks dirgha (config/repos.json modules-manifest ids). */
export const IN_REPO_MODULE_IDS = ["dirgha", "avatars", "receipts", "jobs"];

const ALIAS_TO_REPO = {
  dirgha: "dirgha",
  guard: "lokahi",
  lokahi: "lokahi",
  scan: "arniko",
  arniko: "arniko",
  "computer-use": "savvy",
  savvy: "savvy",
  pay: "abundance",
  abundance: "abundance",
  mail: "machine-mail",
  machine_mail: "machine-mail",
  "machine-mail": "machine-mail",
  health: "sancho",
  sancho: "sancho",
  witness: "Hetu",
  hetu: "Hetu",
  Hetu: "Hetu",
};

function repoFor(id, repoAlias) {
  if (repoAlias && ALIAS_TO_REPO[repoAlias]) return ALIAS_TO_REPO[repoAlias];
  return ALIAS_TO_REPO[id] ?? null;
}

/** Compare the hand-maintained consumer manifests against the snapshot. */
export function consumerDrift(live, { dirghaManifest, obManifest }, inRepoIds = IN_REPO_MODULE_IDS) {
  const drift = [];
  const unmapped = [];
  const versions = Object.fromEntries(Object.entries(live.repos).map(([k, v]) => [k, v.version]));
  for (const mod of dirghaManifest?.modules ?? []) {
    const repo = repoFor(mod.id, mod.repoAlias);
    if (!repo || !versions[repo]) {
      unmapped.push(`dirgha/modules.manifest.json#${mod.id}`);
      continue;
    }
    if (repo === "dirgha" && !inRepoIds.includes(mod.id)) {
      unmapped.push(`dirgha/modules.manifest.json#${mod.id}`);
      continue;
    }
    if (mod.version !== versions[repo]) {
      drift.push({ manifest: "dirgha/modules.manifest.json", id: mod.id, recorded: mod.version ?? null, live: versions[repo] });
    }
  }
  for (const [id, entry] of Object.entries(obManifest?.products ?? {})) {
    const repo = repoFor(id);
    if (!repo || !versions[repo]) {
      unmapped.push(`oversight-bench/manifest.yaml#${id}`);
      continue;
    }
    if (entry?.version !== versions[repo]) {
      drift.push({ manifest: "oversight-bench/manifest.yaml", id, recorded: entry?.version ?? null, live: versions[repo] });
    }
  }
  return { drift, unmapped };
}

/** Parse the `products:` block of oversight-bench manifest.yaml (flow or block style). */
export function parseObProducts(text) {
  const products = {};
  let inProducts = false;
  let current = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^products:\s*$/.test(line)) {
      inProducts = true;
      continue;
    }
    if (inProducts && /^\S/.test(line)) break;
    if (!inProducts) continue;
    const flow = /^  ([a-z_]+):\s*\{\s*version:\s*"([^"]+)"/.exec(line);
    if (flow) {
      products[flow[1]] = { version: flow[2] };
      current = null;
      continue;
    }
    const block = /^  ([a-z_]+):\s*$/.exec(line);
    if (block) {
      current = block[1];
      products[current] = {};
      continue;
    }
    const field = /^    version:\s*"([^"]+)"/.exec(line);
    if (field && current) products[current].version = field[1];
  }
  if (Object.keys(products).length === 0) throw new Error("oversight-bench/manifest.yaml: no products block parsed");
  for (const [id, entry] of Object.entries(products)) {
    if (!entry.version) throw new Error(`oversight-bench/manifest.yaml: product ${id} has no version`);
  }
  return products;
}

export async function fetchConsumerManifests(fetchImpl = fetch) {
  const get = async (repo, file) => {
    const res = await fetchImpl(rawUrl(repo, "main", file));
    if (!res.ok) throw new Error(`${repo}/${file}: HTTP ${res.status}`);
    return res.text();
  };
  const dirghaManifest = JSON.parse(await get("Dirgha-AI/dirgha", "modules.manifest.json"));
  const obText = await get("Dirgha-AI/oversight-bench", "manifest.yaml");
  return { dirghaManifest, obManifest: { products: parseObProducts(obText) } };
}

async function main(argv) {
  const mode = argv.includes("--write") ? "write" : argv.includes("--json") ? "json" : "check";
  const live = await collectVersions();
  if (mode === "json") {
    process.stdout.write(`${JSON.stringify(live, null, 2)}\n`);
    return 0;
  }
  if (mode === "write") {
    const out = { schema: live.schema, repos: live.repos };
    fs.writeFileSync(SNAPSHOT_PATH, `${JSON.stringify(out, null, 2)}\n`);
    process.stdout.write(`wrote ${path.relative(ROOT, SNAPSHOT_PATH)} (${Object.keys(out.repos).length} repos)\n`);
    return 0;
  }
  const committed = fs.existsSync(SNAPSHOT_PATH) ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")) : { repos: {} };
  const drift = diffSnapshots(committed, live);
  if (argv.includes("--consumers")) {
    const consumers = await fetchConsumerManifests();
    const { drift: consumer, unmapped } = consumerDrift(live, consumers);
    for (const row of consumer) {
      drift.push({ repo: `${row.manifest}#${row.id}`, committed: row.recorded, live: row.live });
    }
    for (const id of unmapped) process.stdout.write(`  note: ${id} is not in the snapshot (not checked)\n`);
  }
  if (drift.length === 0) {
    process.stdout.write(`org-versions: ${Object.keys(live.repos).length} repos match config/org-versions.json\n`);
    return 0;
  }
  process.stdout.write("org-versions: drift against config/org-versions.json\n");
  for (const row of drift) process.stdout.write(`  ${row.repo}: committed ${row.committed ?? "(missing)"} vs live ${row.live ?? "(missing)"}\n`);
  process.stdout.write("snapshot drift: run node scripts/org-versions.mjs --write; manifest drift: edit the consumer manifest\n");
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
