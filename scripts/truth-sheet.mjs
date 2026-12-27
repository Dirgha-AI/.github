#!/usr/bin/env node
/**
 * truth-sheet.mjs — generate the single daily Dirgha Truth Sheet.
 *
 * Reads the eight flagship repositories side by side (the same workspace the
 * cross-repo drift gate checks), reconciles their manifests, versions, tags
 * and evidence pointers, and writes one Markdown sheet:
 *
 *   - Versions: canonical version, source of truth, latest tag, independent
 *     versions (Rust kernel, paper citation, workspace packages) and gate
 *     status per repository;
 *   - Module map: dirgha modules.manifest.json against the sibling
 *     repositories' canonical versions;
 *   - Drift findings: cross-repo drift, per-repo errors, baselined warnings;
 *   - Evidence: the evidence files each repository points at, with the
 *     numbers that can be read mechanically (evidence index, test run,
 *     conformance vectors, benchmark task counts);
 *   - Changes since the previous sheet, when --previous is given.
 *
 * Zero dependencies (Node 22+ builtins only). Apache-2.0.
 *
 * Usage:
 *   node scripts/truth-sheet.mjs --workspace <dir> [--config <path>]
 *                                [--out <file>] [--previous <file>]
 *                                [--now <ISO-8601>] [--git-info <file>]
 *                                [--summary] [--fail-on-drift]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkWorkspace, loadConfig, DEFAULT_CONFIG } from "./drift-gate.mjs";

const SEMVER_TAG = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

function compareSemver(a, b) {
  const ma = SEMVER_TAG.exec(a);
  const mb = SEMVER_TAG.exec(b);
  if (!ma || !mb) return a.localeCompare(b);
  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(ma[i]) - Number(mb[i]);
    if (diff !== 0) return diff;
  }
  if (ma[4] && !mb[4]) return -1;
  if (!ma[4] && mb[4]) return 1;
  return (ma[4] ?? "").localeCompare(mb[4] ?? "");
}

function git(root, args, timeout = 15000) {
  try {
    return execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      timeout,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

export function gitInfo(root) {
  const head = git(root, ["rev-parse", "--short", "HEAD"]);
  const headDate = git(root, ["log", "-1", "--format=%cI"]);
  let tags = [];
  const remote = git(root, ["ls-remote", "--tags", "--refs", "origin"]);
  if (remote) {
    tags = remote
      .split("\n")
      .map((line) => line.split("\t")[1] ?? "")
      .filter((ref) => ref.startsWith("refs/tags/"))
      .map((ref) => ref.slice("refs/tags/".length));
  } else {
    const local = git(root, ["tag", "--list"]);
    if (local) tags = local.split("\n").filter(Boolean);
  }
  const semverTags = tags.filter((t) => SEMVER_TAG.test(t));
  semverTags.sort(compareSemver);
  return { head, headDate, latestTag: semverTags.length ? semverTags[semverTags.length - 1] : null, tagCount: tags.length };
}

function readText(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return null;
  }
}

function parseEvidenceFacts(name, root) {
  const facts = [];
  if (name === "dirgha") {
    const text = readText(root, "docs/EVIDENCE-INDEX.md");
    if (text) {
      const pick = (label) => {
        const m = new RegExp(`^- ${label}:\\s*(.+)$`, "m").exec(text);
        return m ? m[1].trim() : null;
      };
      const docs = pick("Docs indexed");
      const tests = pick("Test files scanned");
      const withTest = pick("Docs with at least one test");
      const orphans = pick("Orphans \\(no test found\\)");
      const broken = pick("Broken evidence pointers");
      if (docs) facts.push(`${docs} docs indexed`);
      if (tests) facts.push(`${tests} test files scanned`);
      if (withTest) facts.push(`${withTest} docs with a test`);
      if (orphans) facts.push(`${orphans} orphans`);
      if (broken) facts.push(`${broken} broken evidence pointers`);
    }
  }
  if (name === "oversight-bench") {
    const text = readText(root, "manifest.yaml");
    if (text) {
      const pick = (key) => {
        const m = new RegExp(`^${key}:\\s*"?([^"\\n#]+)"?`, "m").exec(text);
        return m ? m[1].trim() : null;
      };
      const count = pick("task_count");
      const target = pick("target_task_count");
      const tracks = pick("tracks");
      const dataset = pick("dataset_version");
      if (count) facts.push(`${count} tasks indexed${target ? ` of ${target} target` : ""}`);
      if (tracks) facts.push(`${tracks} tracks`);
      if (dataset) facts.push(`dataset ${dataset}`);
    }
  }
  if (name === "lokahi") {
    const text = readText(root, "STATUS.md");
    if (text) {
      const generated = /- \*\*Generated:\*\*\s*(.+)/.exec(text);
      const reconciliation = /Reconciliation:\s*(.+)/.exec(text);
      if (generated) facts.push(`status generated ${generated[1].trim()}`);
      if (reconciliation) facts.push(reconciliation[1].trim());
    }
  }
  if (name === "Hetu") {
    const vectors = countDir(root, "hetu-subnet/conformance/vectors");
    const attestations = countDir(root, "hetu-subnet/conformance/attestation_vectors");
    if (vectors !== null) facts.push(`${vectors} conformance vectors`);
    if (attestations !== null) facts.push(`${attestations} attestation vectors`);
  }
  if (name === "arniko") {
    const text = readText(root, "docs/regulatory-mapping.md");
    if (text) {
      const rows = text.split("\n");
      const cra = rows.filter((line) => /^\|\s*(Art\.|Annex I)/.test(line)).length;
      const iec = rows.filter((line) => /^\|\s*62443-/.test(line)).length;
      if (cra) facts.push(`${cra} CRA clauses mapped`);
      if (iec) facts.push(`${iec} IEC 62443 requirements mapped`);
    }
  }
  if (name === "sancho") {
    const text = readText(root, "evidence/manifest.json");
    if (text) {
      try {
        const data = JSON.parse(text);
        const keys = Object.keys(data ?? {});
        if (keys.length) facts.push(`evidence manifest keys: ${keys.slice(0, 6).join(", ")}`);
      } catch {
        /* not JSON: leave the file pointer only */
      }
    }
  }
  return facts;
}

function countDir(root, rel) {
  try {
    return fs.readdirSync(path.join(root, rel)).filter((n) => !n.startsWith(".")).length;
  } catch {
    return null;
  }
}

function cell(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function formatIndependent(facts) {
  const entries = Object.values(facts.independent ?? {});
  if (!entries.length) return "—";
  return entries.map((e) => `${e.label} ${e.value}`).join("; ");
}

export function renderTruthSheet({ workspaceResult, config, generatedAt, previous, gitInfoByRepo = {} }) {
  const date = generatedAt.slice(0, 10);
  const time = generatedAt.slice(11, 16);
  const lines = [];
  lines.push(`# Dirgha Truth Sheet — ${date} (${time} UTC)`);
  lines.push("");
  lines.push("Generated by `scripts/truth-sheet.mjs` from the manifests, changelogs and evidence files of the flagship repositories. One sheet per day; do not edit by hand.");
  lines.push("");

  const repoErrors = workspaceResult.repos.reduce((n, r) => n + r.errors.length, 0);
  const crossErrors = workspaceResult.crossRepo.filter((f) => f.severity === "error").length;
  const baselinedWarnings = workspaceResult.warnings.filter((f) => f.rule.endsWith("/baselined"));
  const otherWarnings = workspaceResult.warnings.filter((f) => !f.rule.endsWith("/baselined"));
  const clean = workspaceResult.repos.filter((r) => r.ok).length;
  const total = workspaceResult.repos.length + workspaceResult.missing.length;
  const statusBits = [`${clean}/${total} repos pass per-repo gate`];
  statusBits.push(crossErrors ? `${crossErrors} cross-repo drift finding${crossErrors === 1 ? "" : "s"}` : "no cross-repo drift");
  if (repoErrors) statusBits.push(`${repoErrors} per-repo error${repoErrors === 1 ? "" : "s"}`);
  if (baselinedWarnings.length) statusBits.push(`${baselinedWarnings.length} baselined warning${baselinedWarnings.length === 1 ? "" : "s"}`);
  if (otherWarnings.length) statusBits.push(`${otherWarnings.length} warning${otherWarnings.length === 1 ? "" : "s"}`);
  lines.push(`**Status:** ${statusBits.join(" · ")}`);
  lines.push("");

  lines.push("## Versions");
  lines.push("");
  lines.push("| Repo | Product | Version | Source of truth | Latest tag | Independent versions | Gate |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const r of workspaceResult.repos) {
    const f = r.facts ?? {};
    const g = gitInfoByRepo[r.repo] ?? {};
    lines.push(`| ${cell(r.repo)} | ${cell(f.product)}${f.package ? ` (\`${cell(f.package)}\`)` : ""} | ${cell(f.canonical)} | \`${cell(f.canonicalFile)}\` | ${cell(g.latestTag ?? "—")} | ${cell(formatIndependent(f))} | ${r.ok ? "pass" : "FAIL"} |`);
  }
  for (const name of workspaceResult.missing ?? []) {
    const repoConfig = config.repos?.[name] ?? {};
    lines.push(`| ${cell(name)} | ${cell(repoConfig.product ?? name)} | — | not checked out | — | — | skipped (${cell(repoConfig.visibility ?? "unknown")} repo) |`);
  }
  lines.push("");

  const dirgha = workspaceResult.repos.find((r) => r.repo === "dirgha");
  if (dirgha?.facts?.modules?.length) {
    lines.push("## Module map");
    lines.push("");
    lines.push("From `dirgha/modules.manifest.json` against each sibling repository's canonical version.");
    lines.push("");
    lines.push("| Module | Status | Manifest version | Source repo | Source version | Agree |");
    lines.push("|---|---|---|---|---|---|");
    const moduleRepos = config.moduleRepos ?? {};
    for (const mod of dirgha.facts.modules) {
      const sibling = moduleRepos[mod.id];
      const siblingResult = sibling ? workspaceResult.repos.find((r) => r.repo === sibling) : null;
      const siblingVersion = siblingResult?.facts?.canonical ?? null;
      let agree = "—";
      if (siblingVersion) agree = mod.version === siblingVersion ? "yes" : "NO";
      lines.push(`| ${cell(mod.id)} | ${cell(mod.status)} | ${cell(mod.version ?? "unknown")} | ${cell(sibling ?? "in-repo")} | ${cell(siblingVersion ?? "—")} | ${agree} |`);
    }
    lines.push("");
  }

  lines.push("## Drift findings");
  lines.push("");
  const crossErrorsList = workspaceResult.crossRepo.filter((f) => f.severity === "error");
  if (crossErrorsList.length) {
    lines.push(`### Cross-repo (${crossErrorsList.length})`);
    lines.push("");
    for (const f of crossErrorsList) lines.push(`- \`${f.file}\` — ${f.message}`);
    lines.push("");
  }
  const repoErrorsList = workspaceResult.repos.flatMap((r) => r.errors);
  if (repoErrorsList.length) {
    lines.push(`### Per-repo (${repoErrorsList.length})`);
    lines.push("");
    for (const f of repoErrorsList) lines.push(`- **${f.repo}** \`${f.rule}\` \`${f.file}\` — ${f.message}`);
    lines.push("");
  }
  if (baselinedWarnings.length) {
    lines.push(`### Baselined (${baselinedWarnings.length})`);
    lines.push("");
    for (const f of baselinedWarnings) lines.push(`- **${f.repo}** \`${f.file}\` — ${f.message}`);
    lines.push("");
  }
  if (otherWarnings.length) {
    lines.push(`### Warnings (${otherWarnings.length})`);
    lines.push("");
    for (const f of otherWarnings) lines.push(`- **${f.repo}** \`${f.rule}\` \`${f.file}\` — ${f.message}`);
    lines.push("");
  }
  if (!crossErrorsList.length && !repoErrorsList.length && !baselinedWarnings.length && !otherWarnings.length) {
    lines.push("No drift findings.");
    lines.push("");
  }

  lines.push("## Evidence");
  lines.push("");
  lines.push("| Repo | Evidence pointers | Readable facts |");
  lines.push("|---|---|---|");
  for (const r of workspaceResult.repos) {
    const f = r.facts ?? {};
    const pointers = (f.evidence ?? []).map((e) => (e.dir ? `\`${e.file}/\` (${e.entries} entries)` : `\`${e.file}\``)).join(", ") || "—";
    const facts = parseEvidenceFacts(r.repo, r.facts?.root ?? path.join(workspaceResult.workspace ?? "", r.repo));
    lines.push(`| ${cell(r.repo)} | ${cell(pointers)} | ${cell(facts.join("; ") || "—")} |`);
  }
  lines.push("");

  if (previous) {
    lines.push("## Changes since the previous sheet");
    lines.push("");
    const changes = diffSheets(previous, workspaceResult);
    if (changes.length) for (const change of changes) lines.push(`- ${change}`);
    else lines.push("No version, tag or drift changes since the previous sheet.");
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("The per-repo gate blocks merges on version, manifest, naming and doc drift inside each repository; cross-repo drift is reconciled here and in the `.github` workspace run.");
  lines.push("");
  return `${lines.join("\n")}`;
}

function parseTableRows(text, heading) {
  const start = text.indexOf(`## ${heading}`);
  if (start === -1) return [];
  const rest = text.slice(start + heading.length + 3);
  const end = rest.indexOf("\n## ");
  const block = end === -1 ? rest : rest.slice(0, end);
  const rows = [];
  for (const line of block.split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 2 || /^-+$/.test(cells[0].replace(/:/g, ""))) continue;
    rows.push(cells);
  }
  return rows.slice(1);
}

export function diffSheets(previousText, workspaceResult) {
  const changes = [];
  const prevVersions = new Map();
  for (const row of parseTableRows(previousText, "Versions")) {
    prevVersions.set(row[0].replace(/`/g, ""), { version: row[2], tag: row[4] });
  }
  for (const r of workspaceResult.repos) {
    const prev = prevVersions.get(r.repo);
    if (!prev) {
      changes.push(`${r.repo}: new in this sheet at ${r.facts?.canonical}`);
      continue;
    }
    if (prev.version !== r.facts?.canonical) changes.push(`${r.repo}: version ${prev.version} → ${r.facts?.canonical}`);
  }
  const prevModules = new Map();
  for (const row of parseTableRows(previousText, "Module map")) {
    prevModules.set(row[0].replace(/`/g, ""), row[2]);
  }
  const dirgha = workspaceResult.repos.find((r) => r.repo === "dirgha");
  for (const mod of dirgha?.facts?.modules ?? []) {
    const before = prevModules.get(mod.id);
    if (before && before !== String(mod.version ?? "unknown")) changes.push(`module ${mod.id}: ${before} → ${mod.version ?? "unknown"}`);
  }
  const prevStatus = /\*\*Status:\*\*\s*(.+)/.exec(previousText);
  const prevErrors = prevStatus ? Number(/(\d+) cross-repo drift/.exec(prevStatus[1])?.[1] ?? 0) + Number(/(\d+) per-repo error/.exec(prevStatus[1])?.[1] ?? 0) : null;
  const nowErrors = workspaceResult.crossRepo.filter((f) => f.severity === "error").length + workspaceResult.repos.reduce((n, r) => n + r.errors.length, 0);
  if (prevErrors !== null && prevErrors !== nowErrors) changes.push(`drift findings: ${prevErrors} → ${nowErrors}`);
  return changes;
}

function parseArgs(argv) {
  const opts = { workspace: null, config: DEFAULT_CONFIG, out: null, previous: null, now: null, gitInfo: null, summary: false, failOnDrift: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--workspace") opts.workspace = path.resolve(argv[++i] ?? "");
    else if (arg === "--config") opts.config = path.resolve(argv[++i] ?? "");
    else if (arg === "--out") opts.out = path.resolve(argv[++i] ?? "");
    else if (arg === "--previous") opts.previous = path.resolve(argv[++i] ?? "");
    else if (arg === "--now") opts.now = argv[++i] ?? null;
    else if (arg === "--git-info") opts.gitInfo = path.resolve(argv[++i] ?? "");
    else if (arg === "--summary") opts.summary = true;
    else if (arg === "--fail-on-drift") opts.failOnDrift = true;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else {
      console.error(`unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || !opts.workspace) {
    console.log("usage: node scripts/truth-sheet.mjs --workspace <dir> [--config <path>] [--out <file>] [--previous <file>] [--now <ISO-8601>] [--git-info <file>] [--summary] [--fail-on-drift]");
    process.exit(opts.help ? 0 : 2);
  }
  let config;
  try {
    config = loadConfig(opts.config);
  } catch (err) {
    console.error(`truth-sheet: ${err.message}`);
    process.exit(2);
  }
  const generatedAt = opts.now ?? new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const today = generatedAt.slice(0, 10);
  const workspaceResult = checkWorkspace({ workspace: opts.workspace, config, today });
  workspaceResult.workspace = opts.workspace;
  const suppliedGitInfo = opts.gitInfo && fs.existsSync(opts.gitInfo) ? JSON.parse(fs.readFileSync(opts.gitInfo, "utf8")) : {};
  const gitInfoByRepo = {};
  for (const r of workspaceResult.repos) {
    gitInfoByRepo[r.repo] = suppliedGitInfo[r.repo] ?? gitInfo(path.join(opts.workspace, r.repo));
  }
  const previous = opts.previous && fs.existsSync(opts.previous) ? fs.readFileSync(opts.previous, "utf8") : null;
  const sheet = renderTruthSheet({ workspaceResult, config, generatedAt, previous, gitInfoByRepo });
  if (opts.out) {
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, sheet);
  }
  if (opts.summary || !opts.out) process.stdout.write(sheet);
  else console.log(`truth-sheet: wrote ${opts.out} (${workspaceResult.repos.length} repos, ${workspaceResult.errors.length} error(s), ${workspaceResult.warnings.length} warning(s))`);
  if (opts.failOnDrift && !workspaceResult.ok) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
