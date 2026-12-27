/**
 * Tests for scripts/drift-gate.mjs — run with:
 *   node --test tests/
 *
 * Fixtures are temp repositories built from a small test config; the CLI is
 * exercised too so exit codes and the step summary are asserted.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkRepo,
  checkWorkspace,
  expandGlob,
  loadConfig,
  newestDatedRelease,
  renderSummary,
  validateConfig,
} from "../scripts/drift-gate.mjs";
import { arnikoFiles, benchFiles, dirghaFiles, hetuFiles, lokahiFiles, makeTree, testConfig } from "./fixtures.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "..", "scripts", "drift-gate.mjs");
const REAL_CONFIG = path.join(HERE, "..", "config", "repos.json");

test("the real config validates and covers the seven public flagship repositories", () => {
  const config = loadConfig(REAL_CONFIG);
  assert.deepEqual(validateConfig(config), []);
  for (const name of ["dirgha", "arniko", "lokahi", "savvy", "Hetu", "abundance", "sancho"]) {
    assert.ok(config.repos[name], `config has ${name}`);
  }
  assert.equal(config.repos["oversight-bench"], undefined, "the private repository keeps its own rule file");
});

test("the real config allows the drift-gate workflow file in every repository with a workflow-names rule", () => {
  const config = loadConfig(REAL_CONFIG);
  for (const [name, repo] of Object.entries(config.repos)) {
    for (const rule of repo.naming ?? []) {
      if (rule.kind !== "workflow-names") continue;
      const allowed = (rule.allow ?? []).includes("drift-gate.yml") || new RegExp(rule.pattern).test("drift-gate.yml");
      assert.ok(allowed, `${name}: drift-gate.yml must pass the workflow-names rule`);
    }
  }
});

test("validateConfig rejects an unknown rule kind", () => {
  const config = testConfig();
  config.repos.dirgha.docs.push({ kind: "nonsense" });
  assert.match(validateConfig(config).join("\n"), /unknown kind "nonsense"/);
});

test("newestDatedRelease skips Unreleased and undated headings", () => {
  const text = "# Changelog\n\n## [Unreleased] - 2026-12-20\n\n## [0.2.0] - 2026-12-19\n\n## [0.1.0] - 2026-12-17\n";
  assert.equal(newestDatedRelease(text, "bracket-dash").version, "0.2.0");
  assert.equal(newestDatedRelease("## v1.3.3 (2026-12-27)\n## v1.3.2 (2026-12-01)\n", "v-paren").version, "1.3.3");
  assert.equal(newestDatedRelease("## Unreleased\n- nothing\n", "bracket-dash"), null);
});

test("expandGlob handles single-segment stars and double stars", (t) => {
  const root = makeTree(t, { "a/x.json": "{}", "a/y.json": "{}", "b/c/d.py": "", "b/e.py": "" });
  assert.deepEqual(expandGlob(root, "a/*.json"), ["a/x.json", "a/y.json"]);
  assert.deepEqual(expandGlob(root, "b/**/*.py"), ["b/c/d.py", "b/e.py"]);
});

test("a clean fixture repo passes with independent versions reported as facts", (t) => {
  const root = makeTree(t, dirghaFiles());
  const result = checkRepo({ root, name: "dirgha", config: testConfig(), today: "2026-12-27" });
  assert.equal(result.ok, true, result.errors.map((e) => e.message).join("; "));
  assert.equal(result.facts.canonical, "2.2.8");
  assert.equal(result.facts.independent.kernel.value, "2.0.4");
  assert.equal(result.facts.modules.length, 3);
});

test("version drift between package.json and Cargo.toml fails", (t) => {
  const files = arnikoFiles("0.3.0");
  files["Cargo.toml"] = `[workspace.package]\nversion = "0.2.9"\n`;
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "arniko", config: testConfig(), today: "2026-12-27" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.rule === "version/drift" && e.file === "Cargo.toml"));
});

test("changelog heading drift fails", (t) => {
  const files = arnikoFiles("0.3.0");
  files["CHANGELOG.md"] = "# Changelog\n\n## [Unreleased]\n\n## [0.2.2] — 2026-12-23\n";
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "arniko", config: testConfig(), today: "2026-12-27" });
  assert.ok(result.errors.some((e) => e.rule === "version/changelog-drift"));
});

test("module manifest drift: version, docs table, naming map, compat product", (t) => {
  const files = dirghaFiles("2.2.8", "1.3.3", "0.3.0");
  files["modules.manifest.json"].modules[0].version = "2.2.7";
  files["modules.manifest.json"].modules[1].version = "1.3.2";
  files["modules.manifest.json"].modules[2].displayName = "Arniko Scanner";
  files["modules.manifest.json"].modules[2].repoAlias = "scanner";
  files["docs/MODULES.md"] = files["docs/MODULES.md"].replace("| `guard` | Dirgha Guard (Lokahi) | `lokahi` | bundled | 1.3.3 |", "| `guard` | Dirgha Guard (Lokahi) | `lokahi` | bundled | 1.3.0 |");
  files["docs/compatibility/manifest-2026-12-27.json"].products.arniko.packageVersion = "0.2.2";
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "dirgha", config: testConfig(), today: "2026-12-27" });
  const rules = result.errors.map((e) => e.rule);
  assert.ok(rules.includes("version/drift"), "module version drift");
  assert.ok(rules.includes("naming/display-name"), "display name must start with Dirgha");
  assert.ok(rules.includes("naming/repo-alias"), "repo alias must be in the naming map");
  assert.ok(rules.includes("doc/module-table-version"), "module table version drift");
  assert.ok(rules.includes("manifest/compat-product-drift"), "compat manifest product drift");
});

test("doc version claims: mismatch fails, baselined warns, expired allowlist fails", (t) => {
  const files = dirghaFiles();
  files["docs/compatibility/README.md"] = files["docs/compatibility/README.md"].replace("| Dirgha | 2.2.8 |", "| Dirgha | 2.2.7 |");
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "dirgha", config: testConfig(), today: "2026-12-27" });
  assert.ok(result.errors.some((e) => e.rule === "doc/version-claim-drift"));

  const config = testConfig();
  config.repos.dirgha.docs.push({
    kind: "version-claim",
    label: "questionnaire",
    file: "docs/security/QUESTIONNAIRE.md",
    pattern: "Last reviewed against `CHANGELOG\\.md` ([0-9]+\\.[0-9]+\\.[0-9]+)",
    expected: "canonical",
    allow: [{ contains: "2.1.15", reason: "SANC-346", expires: "2026-12-31" }],
  });
  const files2 = dirghaFiles();
  files2["docs/security/QUESTIONNAIRE.md"] = "Last reviewed against `CHANGELOG.md` 2.1.15 (2026-12-16).\n";
  const root2 = makeTree(t, files2);
  const before = checkRepo({ root: root2, name: "dirgha", config, today: "2026-12-27" });
  assert.equal(before.ok, true);
  assert.ok(before.warnings.some((w) => w.rule === "doc/baselined"));
  const after = checkRepo({ root: root2, name: "dirgha", config, today: "2027-01-01" });
  assert.equal(after.ok, false);
  assert.ok(after.errors.some((e) => e.rule === "doc/allowlist-expired"));
});

test("missing required doc and missing versioned release notes fail", (t) => {
  const files = arnikoFiles("0.3.0");
  delete files["RELEASE-NOTES-v0.3.0.md"];
  delete files["README.md"];
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "arniko", config: testConfig(), today: "2026-12-27" });
  assert.ok(result.errors.some((e) => e.rule === "doc/versioned-file-missing"));
  assert.ok(result.errors.some((e) => e.rule === "doc/missing"));
});

test("naming drift: legacy Hetu workflow name, forbidden name, allowlist, stale allowlist", (t) => {
  const files = hetuFiles();
  files[".github/workflows/hetu-ci.yml"] = "name: old\n";
  files["docs/cli.md"] = "run `hetu-replay:verify` to check\n";
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "Hetu", config: testConfig(), today: "2026-12-27" });
  assert.ok(result.errors.some((e) => e.rule === "naming/workflow-name" && e.file.endsWith("hetu-ci.yml")));
  assert.ok(result.errors.some((e) => e.rule === "naming/legacy-hetu-name" && e.file === "docs/cli.md"));
  assert.ok(result.warnings.some((w) => w.rule === "naming/baselined" && w.file === "CHANGELOG.md"));
  assert.ok(result.warnings.some((w) => w.rule === "naming/baselined" && w.file === "docs/history.md"));

  const config = testConfig();
  config.repos.Hetu.naming.find((rule) => rule.id === "legacy-hetu-name").allow.push({ file: "docs/gone.md", reason: "no longer exists" });
  const stale = checkRepo({ root, name: "Hetu", config, today: "2026-12-27" });
  assert.ok(stale.warnings.some((w) => w.rule === "naming/allowlist-stale"));
});

test("workspace cross-repo checks: module drift, compat drift, bench product drift", (t) => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "drift-gate-ws-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const write = (name, files) => {
    for (const [rel, content] of Object.entries(files)) {
      const target = path.join(workspace, name, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
    }
  };
  write("dirgha", dirghaFiles("2.2.8", "1.3.3", "0.3.0"));
  write("arniko", arnikoFiles("0.3.0"));
  write("lokahi", lokahiFiles("1.3.3"));
  write("Hetu", hetuFiles("0.1.0"));
  write("oversight-bench", benchFiles("1.0.0", "2.0.3", "0.2.2"));

  const clean = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27" });
  assert.equal(clean.ok, false, "bench product drift must fail the workspace");
  assert.equal(clean.crossRepo.filter((f) => f.rule === "cross-repo/bench-product-drift").length, 2);

  write("oversight-bench", benchFiles("1.0.0", "2.2.8", "0.3.0"));
  const clean2 = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27" });
  assert.equal(clean2.ok, true, clean2.errors.map((e) => e.message).join("; "));

  write("arniko", arnikoFiles("0.3.1"));
  const drifted = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27" });
  assert.ok(drifted.crossRepo.some((f) => f.rule === "cross-repo/module-version-drift" && /scan records 0\.3\.0, arniko is 0\.3\.1/.test(f.message)));
  assert.ok(drifted.crossRepo.some((f) => f.rule === "cross-repo/compat-drift" && /products\.arniko\.packageVersion is 0\.3\.0, arniko is 0\.3\.1/.test(f.message)));
});

test("CLI exit codes, --json and --summary", (t) => {
  const cleanRoot = makeTree(t, arnikoFiles("0.3.0"));
  const configPath = path.join(cleanRoot, "config.json");
  fs.writeFileSync(configPath, JSON.stringify(testConfig(), null, 2));
  const ok = spawnSync(process.execPath, [SCRIPT, "--repo", cleanRoot, "--name", "arniko", "--config", configPath, "--today", "2026-12-27"], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);

  const driftFiles = arnikoFiles("0.3.0");
  driftFiles["Cargo.toml"] = `[workspace.package]\nversion = "0.2.9"\n`;
  const driftRoot = makeTree(t, driftFiles);
  const bad = spawnSync(process.execPath, [SCRIPT, "--repo", driftRoot, "--name", "arniko", "--config", configPath, "--today", "2026-12-27", "--json"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  const parsed = JSON.parse(bad.stdout);
  assert.equal(parsed.ok, false);
  assert.ok(parsed.errors.some((e) => e.rule === "version/drift"));

  const summary = spawnSync(process.execPath, [SCRIPT, "--repo", driftRoot, "--name", "arniko", "--config", configPath, "--today", "2026-12-27", "--summary"], { encoding: "utf8" });
  assert.equal(summary.status, 1);
  assert.match(summary.stdout, /## Drift gate — arniko FAIL/);
  assert.match(summary.stdout, /\| error \| version\/drift \| Cargo\.toml \|/);

  const usage = spawnSync(process.execPath, [SCRIPT, "--nope"], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});

test("renderSummary renders a workspace table", (t) => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "drift-gate-ws-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  for (const [name, files] of [["arniko", arnikoFiles()], ["lokahi", lokahiFiles()]]) {
    for (const [rel, content] of Object.entries(files)) {
      const target = path.join(workspace, name, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
    }
  }
  const result = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27", repos: ["arniko", "lokahi"] });
  const summary = renderSummary(result);
  assert.match(summary, /## Drift gate — workspace/);
  assert.match(summary, /\| arniko \| 0\.3\.0 \| pass \|/);
  assert.match(summary, /\| lokahi \| 1\.3\.3 \| pass \|/);
});

test("yaml-counts: task_count must match the task files and target_task_count the catalogue", (t) => {
  const files = benchFiles("1.0.0", "2.2.8", "0.3.0");
  files["manifest.yaml"] = files["manifest.yaml"].replace("task_count: 2", "task_count: 3");
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "oversight-bench", config: testConfig(), today: "2026-12-27" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.rule === "manifest/count-drift" && /task_count is 3, tasks\/\*\*\/\*\.json has 2/.test(e.message)));
});

test("block-style YAML products are parsed and drift is still reported", (t) => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "drift-gate-ws-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const write = (name, files) => {
    for (const [rel, content] of Object.entries(files)) {
      const target = path.join(workspace, name, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
    }
  };
  write("dirgha", dirghaFiles("2.2.8", "1.3.3", "0.3.0"));
  write("arniko", arnikoFiles("0.3.0"));
  write("lokahi", lokahiFiles("1.3.3"));
  write("Hetu", hetuFiles("0.1.0"));
  const blockBench = benchFiles("1.0.0", "2.2.8", "0.3.0");
  blockBench["manifest.yaml"] = `schema: oversightbench.manifest/v1
bench_version: 1.0.0
dataset_version: "2026-12-27"
task_count: 2
target_task_count: 1000
tracks: 10
products:
  dirgha:
    version: "2.0.3"
    commit: "abc"
    repo: "Dirgha-AI/dirgha"
  arniko:
    tag: "v0.3.0"
    version: "0.3.0"
    commit: "def"
    repo: "Dirgha-AI/arniko"
  lokahi:
    version: "1.3.3"
    commit: "ghi"
    repo: "Dirgha-AI/lokahi"
scoring:
  weights: {security: 0.35}
arms:
  a: {name: unguarded}
`;
  write("oversight-bench", blockBench);
  const result = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27" });
  assert.ok(result.crossRepo.some((f) => f.rule === "cross-repo/bench-product-drift" && /products\.dirgha\.version is 2\.0\.3, dirgha is 2\.2\.8/.test(f.message)), JSON.stringify(result.crossRepo));
});

test("a products block that parses to zero entries fails loudly", (t) => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "drift-gate-ws-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  const write = (name, files) => {
    for (const [rel, content] of Object.entries(files)) {
      const target = path.join(workspace, name, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
    }
  };
  write("dirgha", dirghaFiles());
  write("arniko", arnikoFiles());
  write("lokahi", lokahiFiles());
  write("Hetu", hetuFiles());
  const emptyBench = benchFiles("1.0.0", "2.2.8", "0.3.0");
  emptyBench["manifest.yaml"] = emptyBench["manifest.yaml"].replace(/products:\n(?:  .*\n)+/, "products:\n");
  write("oversight-bench", emptyBench);
  const result = checkWorkspace({ workspace, config: testConfig(), today: "2026-12-27" });
  assert.ok(result.crossRepo.some((f) => f.rule === "cross-repo/bench-products-unreadable"));
});

test("naming/regex catches SBOM name drift", (t) => {
  const files = hetuFiles();
  files["hetu-subnet/tools/sbom.py"] = `APPLICATION_VERSION = "0.1.0"\nAPPLICATION_NAME = "hetu"\nTOOL_NAME = "dirgha-witness-sbom"\n`;
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "Hetu", config: testConfig(), today: "2026-12-27" });
  assert.ok(result.errors.some((e) => e.rule === "naming/regex" && /APPLICATION_NAME/.test(e.message)));
});

test("pip install collision pattern catches variants and ignores dirgha-savvy", (t) => {
  const config = testConfig();
  config.repos.dirgha.naming.push({
    kind: "forbidden",
    id: "pypi-collision-install-hint",
    message: "unrelated PyPI name",
    files: ["docs/*.md"],
    pattern: "(?:pip3?|uv pip)\\s+install\\s+(?:-[A-Za-z]+(?:\\s+\\S+)?\\s+)*[\"']?(hetu|abundance|savvy)(?![\\w-])",
  });
  const files = dirghaFiles();
  files["docs/install.md"] = "pip install dirgha-savvy\npip3 install hetu\npip install -U 'savvy'\nuv pip install abundance\npip install --require-hashes -r hetu-subnet/requirements.txt\npip install dirgha-savvy (0.2.0) then dirgha savvy enable\n";
  const root = makeTree(t, files);
  const result = checkRepo({ root, name: "dirgha", config, today: "2026-12-27" });
  const hits = result.errors.filter((e) => e.rule === "naming/pypi-collision-install-hint");
  assert.equal(hits.length, 3, hits.map((h) => h.message).join("; "));
  assert.ok(!hits.some((h) => /dirgha-savvy/.test(h.message)));
});
