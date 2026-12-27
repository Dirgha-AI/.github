/**
 * Tests for scripts/truth-sheet.mjs — run with:
 *   node --test tests/
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkWorkspace } from "../scripts/drift-gate.mjs";
import { diffSheets, gitInfo, renderTruthSheet } from "../scripts/truth-sheet.mjs";
import { arnikoFiles, benchFiles, dirghaFiles, hetuFiles, lokahiFiles, testConfig } from "./fixtures.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "..", "scripts", "truth-sheet.mjs");

function makeWorkspace(t, repos) {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "truth-sheet-ws-"));
  t.after(() => fs.rmSync(workspace, { recursive: true, force: true }));
  for (const [name, files] of Object.entries(repos)) {
    for (const [rel, content] of Object.entries(files)) {
      const target = path.join(workspace, name, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
    }
  }
  return workspace;
}

function cleanRepos() {
  return {
    dirgha: dirghaFiles("2.2.8", "1.3.3", "0.3.0"),
    arniko: arnikoFiles("0.3.0"),
    lokahi: lokahiFiles("1.3.3"),
    Hetu: hetuFiles("0.1.0"),
    "oversight-bench": benchFiles("1.0.0", "2.2.8", "0.3.0"),
  };
}

test("renders a clean Truth Sheet with versions, module map, findings and evidence", (t) => {
  const workspace = makeWorkspace(t, cleanRepos());
  const config = testConfig();
  const result = checkWorkspace({ workspace, config, today: "2026-12-27" });
  assert.equal(result.ok, true, result.errors.map((e) => e.message).join("; "));
  const sheet = renderTruthSheet({ workspaceResult: result, config, generatedAt: "2026-12-27T06:00:00Z" });
  assert.match(sheet, /^# Dirgha Truth Sheet — 2026-12-27 \(06:00 UTC\)/);
  assert.match(sheet, /\*\*Status:\*\* 5\/5 repos pass per-repo gate · no cross-repo drift/);
  assert.match(sheet, /\| dirgha \| Dirgha \(`@dirgha\/code`\) \| 2\.2\.8 \| `package\.json` \|/);
  assert.match(sheet, /\| arniko \| Arniko \(`@dirgha\/arniko`\) \| 0\.3\.0 \|/);
  assert.match(sheet, /\| guard \| bundled \| 1\.3\.3 \| lokahi \| 1\.3\.3 \| yes \|/);
  assert.match(sheet, /\| scan \| separate \| 0\.3\.0 \| arniko \| 0\.3\.0 \| yes \|/);
  assert.match(sheet, /### Baselined \(2\)/);
  assert.doesNotMatch(sheet, /### Cross-repo/);
  assert.doesNotMatch(sheet, /### Per-repo/);
  assert.match(sheet, /## Evidence/);
  assert.match(sheet, /kernel 2\.0\.4/);
});

test("reports cross-repo drift and baselined warnings in the sheet", (t) => {
  const repos = cleanRepos();
  repos["oversight-bench"] = benchFiles("1.0.0", "2.0.3", "0.2.2");
  const workspace = makeWorkspace(t, repos);
  const config = testConfig();
  const result = checkWorkspace({ workspace, config, today: "2026-12-27" });
  assert.equal(result.ok, false);
  const sheet = renderTruthSheet({ workspaceResult: result, config, generatedAt: "2026-12-27T06:00:00Z" });
  assert.match(sheet, /\*\*Status:\*\* 5\/5 repos pass per-repo gate · 2 cross-repo drift findings/);
  assert.match(sheet, /### Cross-repo \(2\)/);
  assert.match(sheet, /products\.dirgha\.version is 2\.0\.3, dirgha is 2\.2\.8/);
  assert.match(sheet, /products\.arniko\.version is 0\.2\.2, arniko is 0\.3\.0/);
  assert.match(sheet, /### Baselined \(2\)/);
});

test("lists a missing (private) repository as skipped", (t) => {
  const repos = cleanRepos();
  delete repos["oversight-bench"];
  const workspace = makeWorkspace(t, repos);
  const config = testConfig();
  const result = checkWorkspace({ workspace, config, today: "2026-12-27" });
  const sheet = renderTruthSheet({ workspaceResult: result, config, generatedAt: "2026-12-27T06:00:00Z" });
  assert.match(sheet, /\| oversight-bench \| OversightBench \| — \| not checked out \| — \| — \| skipped \(private repo\) \|/);
  assert.match(sheet, /4\/5 repos pass per-repo gate/);
});

test("diffSheets reports version, module and finding changes", (t) => {
  const repos = cleanRepos();
  const workspace = makeWorkspace(t, repos);
  const config = testConfig();
  const before = checkWorkspace({ workspace, config, today: "2026-12-26" });
  const previous = renderTruthSheet({ workspaceResult: before, config, generatedAt: "2026-12-26T06:00:00Z" });

  repos.arniko = arnikoFiles("0.3.1");
  repos.dirgha = dirghaFiles("2.2.8", "1.3.3", "0.3.1");
  const afterWorkspace = makeWorkspace(t, repos);
  const after = checkWorkspace({ workspace: afterWorkspace, config, today: "2026-12-27" });
  const changes = diffSheets(previous, after);
  assert.ok(changes.some((c) => c === "arniko: version 0.3.0 → 0.3.1"), changes.join("; "));
  assert.ok(changes.some((c) => c.startsWith("drift findings:")), changes.join("; "));

  const same = diffSheets(previous, before);
  assert.deepEqual(same, []);
});

test("gitInfo reads the head commit and the highest semver tag", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "truth-sheet-git-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const run = (args) => spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  run(["init", "-q"]);
  run(["config", "user.email", "test@example.com"]);
  run(["config", "user.name", "Test"]);
  fs.writeFileSync(path.join(root, "a.txt"), "a\n");
  run(["add", "."]);
  run(["commit", "-q", "-m", "init"]);
  run(["tag", "v0.2.3"]);
  run(["tag", "v0.3.0"]);
  run(["tag", "v0.10.0"]);
  const info = gitInfo(root);
  assert.match(info.head, /^[0-9a-f]{7,}$/);
  assert.equal(info.latestTag, "v0.10.0");
  assert.ok(info.headDate);
});

test("CLI writes --out, prints --summary and honours --fail-on-drift", (t) => {
  const repos = cleanRepos();
  const workspace = makeWorkspace(t, repos);
  const configPath = path.join(workspace, "config.json");
  fs.writeFileSync(configPath, JSON.stringify(testConfig(), null, 2));
  const out = path.join(workspace, "out", "TRUTH-SHEET.md");

  const clean = spawnSync(process.execPath, [SCRIPT, "--workspace", workspace, "--config", configPath, "--out", out, "--now", "2026-12-27T06:00:00Z", "--fail-on-drift"], { encoding: "utf8" });
  assert.equal(clean.status, 0, clean.stderr);
  assert.ok(fs.existsSync(out));
  assert.match(fs.readFileSync(out, "utf8"), /# Dirgha Truth Sheet — 2026-12-27 \(06:00 UTC\)/);

  repos["oversight-bench"] = benchFiles("1.0.0", "2.0.3", "0.2.2");
  const driftedWorkspace = makeWorkspace(t, repos);
  const drifted = spawnSync(process.execPath, [SCRIPT, "--workspace", driftedWorkspace, "--config", configPath, "--now", "2026-12-27T06:00:00Z", "--fail-on-drift", "--summary"], { encoding: "utf8" });
  assert.equal(drifted.status, 1);
  assert.match(drifted.stdout, /### Cross-repo \(2\)/);

  const usage = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(usage.status, 2);
});

test("--git-info supplies head and tag data when the workspace has no git metadata", (t) => {
  const workspace = makeWorkspace(t, cleanRepos());
  const configPath = path.join(workspace, "config.json");
  fs.writeFileSync(configPath, JSON.stringify(testConfig(), null, 2));
  const gitInfoPath = path.join(workspace, "git-info.json");
  fs.writeFileSync(gitInfoPath, JSON.stringify({ arniko: { head: "abc1234", headDate: null, latestTag: "v0.2.3" } }));
  const out = path.join(workspace, "sheet.md");
  const run = spawnSync(process.execPath, [SCRIPT, "--workspace", workspace, "--config", configPath, "--out", out, "--git-info", gitInfoPath, "--now", "2026-12-27T06:00:00Z"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const sheet = fs.readFileSync(out, "utf8");
  assert.match(sheet, /\| arniko \| Arniko \(`@dirgha\/arniko`\) \| 0\.3\.0 \| `package\.json` \| v0\.2\.3 \|/);
});

test("non-baselined warnings get their own section and status count", (t) => {
  const repos = cleanRepos();
  repos.Hetu[".github/workflows/drift-gate.yml"] = "name: Drift gate\n";
  const config = testConfig();
  config.repos.Hetu.naming.find((rule) => rule.id === "legacy-hetu-name").allow.push({ file: "docs/gone.md", reason: "no longer exists" });
  const workspace = makeWorkspace(t, repos);
  const result = checkWorkspace({ workspace, config, today: "2026-12-27" });
  const sheet = renderTruthSheet({ workspaceResult: result, config, generatedAt: "2026-12-27T06:00:00Z" });
  assert.match(sheet, /### Baselined \(2\)/);
  assert.match(sheet, /### Warnings \(1\)/);
  assert.match(sheet, /naming\/allowlist-stale/);
  assert.match(sheet, /2 baselined warnings · 1 warning/);
});
