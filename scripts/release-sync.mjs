#!/usr/bin/env node
/**
 * release-sync.mjs — generate and verify the docs that follow the module manifest.
 *
 * One machine source (`dirgha/modules.manifest.json`) feeds three generated
 * blocks so they cannot drift from the manifest or from each other:
 *
 *   dirgha/README.md            module table between <!-- modules:start --> / <!-- modules:end -->
 *   dirgha/llms.txt             agent index generated from the manifest and release-manifest.json
 *   .github/profile/README.md   module table between <!-- modules:start --> / <!-- modules:end -->
 *
 * `--check` also verifies docs/MODULES.md table parity with the manifest, the
 * release-manifest.json snapshot, benchmark release file hashes, and that the
 * docs-freeze-gate copies are byte-identical across the three repositories.
 *
 * Zero dependencies (Node 22+ builtins only). Exit codes: 0 clean, 1 drift,
 * 2 usage or config error. Apache-2.0.
 *
 * Usage:
 *   node scripts/release-sync.mjs --workspace <dir> --check [--json] [--summary]
 *   node scripts/release-sync.mjs --workspace <dir> --write
 *   node scripts/release-sync.mjs --workspace <dir> --apply --tag <tag> [--dry-run]
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CONFIG = path.resolve(HERE, "..", "config", "docs-freeze.json");

const START = "<!-- modules:start -->";
const END = "<!-- modules:end -->";
const STATUS_LABEL = { "built-in": "Built in", bundled: "Bundled", separate: "Separate" };
const REPO_DISPLAY = { hetu: "Hetu" };

function repoUrl(alias) {
  return `https://github.com/Dirgha-AI/${REPO_DISPLAY[alias] ?? alias}`;
}

export function moduleShortName(displayName) {
  return displayName.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export function statusLabel(status) {
  return STATUS_LABEL[status] ?? status;
}

export function renderReadmeTable(manifest) {
  const lines = [START, "| Module | Job | Ships |", "|---|---|---|"];
  for (const mod of manifest.modules) {
    const name = moduleShortName(mod.displayName);
    const cell =
      mod.repoAlias === "dirgha"
        ? mod.id === "dirgha"
          ? `**${name}** (this repository)`
          : `**${name}**`
        : `**${name}** ([\`${mod.repoAlias}\`](${repoUrl(mod.repoAlias)}))`;
    lines.push(`| ${cell} | ${mod.role} | ${statusLabel(mod.status)} |`);
  }
  lines.push(END);
  return lines.join("\n");
}

export function renderProfileTable(manifest) {
  const lines = [START, "| Module | Source | Job | Ships |", "|---|---|---|---|"];
  for (const mod of manifest.modules) {
    const name = moduleShortName(mod.displayName);
    const source =
      mod.repoAlias === "dirgha"
        ? mod.id === "dirgha"
          ? "[`dirgha`](https://github.com/Dirgha-AI/dirgha)"
          : "in `dirgha`"
        : `[\`${mod.repoAlias}\`](${repoUrl(mod.repoAlias)})`;
    lines.push(`| **${name}** | ${source} | ${mod.role} | ${statusLabel(mod.status)} |`);
  }
  lines.push(END);
  return lines.join("\n");
}

export function renderLlmsTxt(manifest, releaseManifest, config) {
  const lines = [];
  lines.push("# Dirgha");
  lines.push("");
  lines.push(`> ${config.oneLiner}`);
  lines.push("");
  lines.push(config.categoryLine);
  lines.push("");
  lines.push(
    "Dirgha is a local-first coding agent for the terminal and desktop, with a deterministic policy gate, digest-bound approvals, signed receipts that verify offline, and spend caps. Apache-2.0. One product with modules; each module keeps its own repository so it can be installed, audited or replaced on its own.",
  );
  lines.push("");
  lines.push("## Modules");
  lines.push("");
  for (const mod of manifest.modules) {
    const name = moduleShortName(mod.displayName);
    const version = mod.version ? `, ${mod.version}` : "";
    lines.push(`- **${name}** (\`${mod.repoAlias}\`, ${mod.status}${version}): ${mod.role}`);
  }
  lines.push("");
  lines.push("## Start here");
  lines.push("");
  lines.push("- [README](https://github.com/Dirgha-AI/dirgha/blob/main/README.md)");
  lines.push("- [Module map](https://github.com/Dirgha-AI/dirgha/blob/main/docs/MODULES.md)");
  lines.push("- [Release manifest](https://github.com/Dirgha-AI/dirgha/blob/main/release-manifest.json)");
  if (releaseManifest?.benchmark_release?.markdown) {
    lines.push(`- [Benchmark release](${releaseManifest.benchmark_release.url ?? `https://github.com/Dirgha-AI/dirgha/blob/main/${releaseManifest.benchmark_release.markdown}`})`);
  } else {
    lines.push("- [Benchmark releases](https://github.com/Dirgha-AI/dirgha/blob/main/benchmarks/releases/README.md)");
  }
  lines.push("- [Security](https://github.com/Dirgha-AI/dirgha/blob/main/SECURITY.md)");
  lines.push("- [Changelog](https://github.com/Dirgha-AI/dirgha/blob/main/CHANGELOG.md)");
  lines.push("");
  return lines.join("\n");
}

export function replaceBlock(text, block, label) {
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end === -1 || end < start) throw new Error(`${label}: module table markers not found`);
  return `${text.slice(0, start)}${block}${text.slice(end + END.length)}`;
}

export function parseModulesTable(markdown) {
  const rows = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith("| `")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 7) continue;
    rows.push({
      id: cells[0].replace(/`/g, ""),
      displayName: cells[1],
      repoAlias: cells[2].replace(/`/g, ""),
      status: cells[3],
      version: cells[4],
      license: cells[5],
      install: cells[6],
    });
  }
  return rows;
}

export function checkModulesParity(manifest, modulesMarkdown) {
  const findings = [];
  const rows = parseModulesTable(modulesMarkdown);
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const mod of manifest.modules) {
    const row = byId.get(mod.id);
    if (!row) {
      findings.push(`docs/MODULES.md: missing row for module "${mod.id}"`);
      continue;
    }
    const expected = {
      displayName: mod.displayName,
      repoAlias: mod.repoAlias,
      status: mod.status,
      version: String(mod.version),
      license: mod.license,
    };
    for (const [field, value] of Object.entries(expected)) {
      if (row[field] !== value) findings.push(`docs/MODULES.md: ${mod.id}.${field} is "${row[field]}", manifest says "${value}"`);
    }
  }
  for (const row of rows) {
    if (!manifest.modules.some((mod) => mod.id === row.id)) findings.push(`docs/MODULES.md: row "${row.id}" is not in modules.manifest.json`);
  }
  return findings;
}

export function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

export function checkReleaseManifest(releaseManifest, manifest, dirghaRoot) {
  const findings = [];
  if (releaseManifest.schema !== "dirgha.release-manifest/1") findings.push(`release-manifest.json: unexpected schema "${releaseManifest.schema}"`);
  if (!/^v\d+\.\d+\.\d+$/.test(releaseManifest.stable_tag ?? "")) findings.push(`release-manifest.json: stable_tag "${releaseManifest.stable_tag}" is not a stable semver tag`);
  if (releaseManifest.version !== String(releaseManifest.stable_tag ?? "").replace(/^v/, "")) findings.push("release-manifest.json: version does not match stable_tag");
  const snapshot = releaseManifest.modules ?? [];
  if (snapshot.length !== manifest.modules.length) findings.push(`release-manifest.json: modules snapshot has ${snapshot.length} entries, manifest has ${manifest.modules.length}`);
  for (const mod of manifest.modules) {
    const entry = snapshot.find((item) => item.id === mod.id);
    if (!entry) {
      findings.push(`release-manifest.json: modules snapshot is missing "${mod.id}"`);
      continue;
    }
    for (const field of ["displayName", "repoAlias", "status", "version", "license"]) {
      if (entry[field] !== mod[field]) findings.push(`release-manifest.json: modules.${mod.id}.${field} is "${entry[field]}", manifest says "${mod[field]}"`);
    }
  }
  const bench = releaseManifest.benchmark_release;
  if (bench) {
    for (const key of ["json", "markdown"]) {
      const rel = bench[key];
      if (!rel) {
        findings.push(`release-manifest.json: benchmark_release.${key} is missing`);
        continue;
      }
      const full = path.join(dirghaRoot, rel);
      if (!fs.existsSync(full)) findings.push(`release-manifest.json: benchmark_release.${key} "${rel}" does not exist`);
      else if (bench.sha256 && key === "json" && sha256File(full) !== bench.sha256) findings.push(`release-manifest.json: benchmark_release.sha256 does not match ${rel}`);
    }
  }
  return findings;
}

export function resolveWorkspace(workspace) {
  const dirgha = path.join(workspace, "dirgha");
  const github = fs.existsSync(path.join(workspace, ".github")) ? path.join(workspace, ".github") : path.join(workspace, "github");
  const web = path.join(workspace, "dirgha-web");
  return { dirgha, github, web };
}

export function checkWorkspace(workspace, config) {
  const { dirgha, github, web } = resolveWorkspace(workspace);
  const findings = [];
  const manifest = JSON.parse(fs.readFileSync(path.join(dirgha, "modules.manifest.json"), "utf8"));
  const releaseManifest = JSON.parse(fs.readFileSync(path.join(dirgha, "release-manifest.json"), "utf8"));

  const readmePath = path.join(dirgha, "README.md");
  const readme = fs.readFileSync(readmePath, "utf8");
  const expectedReadme = replaceBlock(readme, renderReadmeTable(manifest), "README.md");
  if (expectedReadme !== readme) findings.push("dirgha/README.md: module table is not current (run --write)");

  const llmsPath = path.join(dirgha, "llms.txt");
  const expectedLlms = renderLlmsTxt(manifest, releaseManifest, config);
  if (!fs.existsSync(llmsPath) || fs.readFileSync(llmsPath, "utf8") !== expectedLlms) findings.push("dirgha/llms.txt: not current (run --write)");

  const profilePath = path.join(github, "profile", "README.md");
  const profile = fs.readFileSync(profilePath, "utf8");
  const expectedProfile = replaceBlock(profile, renderProfileTable(manifest), "profile/README.md");
  if (expectedProfile !== profile) findings.push(".github/profile/README.md: module table is not current (run --write)");

  findings.push(...checkModulesParity(manifest, fs.readFileSync(path.join(dirgha, "docs", "MODULES.md"), "utf8")));
  findings.push(...checkReleaseManifest(releaseManifest, manifest, dirgha));

  const gateCopies = [path.join(github, "scripts", "docs-freeze-gate.mjs"), path.join(dirgha, "scripts", "docs-freeze-gate.mjs"), path.join(web, "scripts", "docs-freeze-gate.mjs")];
  const hashes = gateCopies.map((file) => (fs.existsSync(file) ? sha256File(file) : null));
  if (hashes.some((hash) => hash === null)) findings.push("docs-freeze-gate.mjs: missing in one of the three repositories");
  else if (new Set(hashes).size !== 1) findings.push("docs-freeze-gate.mjs: copies are not byte-identical across the three repositories");

  const configCopies = [path.join(github, "config", "docs-freeze.json"), path.join(dirgha, "config", "docs-freeze.json"), path.join(web, "config", "docs-freeze.json")];
  const configHashes = configCopies.map((file) => (fs.existsSync(file) ? sha256File(file) : null));
  if (configHashes.some((hash) => hash === null)) findings.push("config/docs-freeze.json: missing in one of the three repositories");
  else if (new Set(configHashes).size !== 1) findings.push("config/docs-freeze.json: copies are not byte-identical across the three repositories");

  return findings;
}

export function writeWorkspace(workspace, config) {
  const { dirgha, github } = resolveWorkspace(workspace);
  const manifest = JSON.parse(fs.readFileSync(path.join(dirgha, "modules.manifest.json"), "utf8"));
  const releaseManifest = JSON.parse(fs.readFileSync(path.join(dirgha, "release-manifest.json"), "utf8"));
  const changed = [];

  const readmePath = path.join(dirgha, "README.md");
  const readme = fs.readFileSync(readmePath, "utf8");
  const nextReadme = replaceBlock(readme, renderReadmeTable(manifest), "README.md");
  if (nextReadme !== readme) {
    fs.writeFileSync(readmePath, nextReadme);
    changed.push("dirgha/README.md");
  }

  const llmsPath = path.join(dirgha, "llms.txt");
  const nextLlms = renderLlmsTxt(manifest, releaseManifest, config);
  if (!fs.existsSync(llmsPath) || fs.readFileSync(llmsPath, "utf8") !== nextLlms) {
    fs.writeFileSync(llmsPath, nextLlms);
    changed.push("dirgha/llms.txt");
  }

  const profilePath = path.join(github, "profile", "README.md");
  const profile = fs.readFileSync(profilePath, "utf8");
  const nextProfile = replaceBlock(profile, renderProfileTable(manifest), "profile/README.md");
  if (nextProfile !== profile) {
    fs.writeFileSync(profilePath, nextProfile);
    changed.push(".github/profile/README.md");
  }
  return changed;
}

function parseArgs(argv) {
  const args = { workspace: "", check: false, write: false, apply: false, tag: "", dryRun: false, json: false, summary: false, config: DEFAULT_CONFIG };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--workspace") args.workspace = argv[++i];
    else if (arg === "--check") args.check = true;
    else if (arg === "--write") args.write = true;
    else if (arg === "--apply") args.apply = true;
    else if (arg === "--tag") args.tag = argv[++i];
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--summary") args.summary = true;
    else if (arg === "--config") args.config = argv[++i];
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
    console.error(`release-sync: ${error.message}`);
    return 2;
  }
  if (args.help) {
    console.log("usage: node scripts/release-sync.mjs --workspace <dir> --check|--write|--apply --tag <tag> [--dry-run] [--json] [--summary]");
    return 0;
  }
  if (!args.workspace) {
    console.error("release-sync: --workspace <dir> is required");
    return 2;
  }
  const config = JSON.parse(fs.readFileSync(args.config, "utf8"));
  if (args.write) {
    const changed = writeWorkspace(args.workspace, config);
    console.log(changed.length === 0 ? "release-sync: nothing to write" : `release-sync: wrote ${changed.join(", ")}`);
    return 0;
  }
  if (args.apply) {
    if (!args.tag) {
      console.error("release-sync: --apply needs --tag <tag>");
      return 2;
    }
    const findings = checkWorkspace(args.workspace, config);
    if (findings.length > 0) {
      console.error(`release-sync: refusing to apply, workspace has drift:\n  ${findings.join("\n  ")}`);
      return 1;
    }
    console.log(`release-sync: workspace clean for ${args.tag}; run --write, commit on sync/release-${args.tag} and open PRs with gh (operator token)`);
    return 0;
  }
  const findings = checkWorkspace(args.workspace, config);
  if (args.json) console.log(JSON.stringify({ clean: findings.length === 0, findings }, null, 2));
  else if (args.summary) {
    console.log("## Release sync");
    console.log("");
    console.log(findings.length === 0 ? "Clean: generated docs match modules.manifest.json and release-manifest.json." : findings.map((f) => `- ${f}`).join("\n"));
  } else if (findings.length === 0) console.log("release-sync: clean");
  else {
    for (const item of findings) console.log(item);
    console.log(`release-sync: ${findings.length} finding(s)`);
  }
  return findings.length === 0 ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
