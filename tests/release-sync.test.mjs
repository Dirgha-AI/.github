/**
 * Tests for scripts/release-sync.mjs — run with:
 *   node --test tests/
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkModulesParity,
  checkReleaseManifest,
  checkWorkspace,
  moduleShortName,
  renderLlmsTxt,
  renderProfileTable,
  renderReadmeTable,
  replaceBlock,
  writeWorkspace,
} from "../scripts/release-sync.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REAL_CONFIG = path.join(HERE, "..", "config", "docs-freeze.json");
const CATEGORY = "security, control and payment infrastructure for enterprise agents and robots.";
const ONE_LINER = "Every agent action gets a rule, an owner, and a receipt.";

function fixtureManifest() {
  return {
    schema: "dirgha.modules.v1",
    updatedAt: "2026-12-28",
    modules: [
      { id: "dirgha", displayName: "Dirgha", repoAlias: "dirgha", role: "The computer", status: "built-in", version: "2.2.9", license: "Apache-2.0", install: "npm install -g @dirgha/code" },
      { id: "guard", displayName: "Dirgha Guard (Lokahi)", repoAlias: "lokahi", role: "Deterministic policy gate", status: "bundled", version: "1.3.3", license: "Apache-2.0", install: "Bundled in @dirgha/code" },
      { id: "witness", displayName: "Dirgha Witness (Hetu)", repoAlias: "hetu", role: "Witness and attestation verifier", status: "separate", version: "0.1.0", license: "Apache-2.0", install: "Source install" },
    ],
  };
}

function fixtureModulesMd(manifest) {
  const rows = manifest.modules.map((mod) => `| \`${mod.id}\` | ${mod.displayName} | \`${mod.repoAlias}\` | ${mod.status} | ${mod.version} | ${mod.license} | ${mod.install} |`);
  return ["# Dirgha modules", "", "| ID | Module | Repo alias | Status | Version | Licence | Install hint |", "|---|---|---|---|---|---|---|", ...rows, ""].join("\n");
}

function fixtureReleaseManifest(manifest) {
  return {
    schema: "dirgha.release-manifest/1",
    stable_tag: "v2.2.8",
    version: "2.2.8",
    released_at: "2026-12-21T03:51:31Z",
    modules: manifest.modules.map((mod) => ({ id: mod.id, displayName: mod.displayName, repoAlias: mod.repoAlias, status: mod.status, version: mod.version, license: mod.license })),
    benchmark_release: null,
    surfaces: { readme: "README.md", modules: "docs/MODULES.md", llms: "llms.txt" },
    updated_at: "2026-12-28T12:00:00Z",
  };
}

function makeWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-sync-"));
  const manifest = fixtureManifest();
  const dirs = ["dirgha", "dirgha/docs", ".github/profile", ".github/scripts", ".github/config", "dirgha/scripts", "dirgha/config", "dirgha-web/scripts", "dirgha-web/config"];
  for (const dir of dirs) fs.mkdirSync(path.join(root, dir), { recursive: true });
  fs.writeFileSync(path.join(root, "dirgha/modules.manifest.json"), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(root, "dirgha/release-manifest.json"), JSON.stringify(fixtureReleaseManifest(manifest), null, 2));
  fs.writeFileSync(path.join(root, "dirgha/docs/MODULES.md"), fixtureModulesMd(manifest));
  fs.writeFileSync(path.join(root, "dirgha/README.md"), `# Dirgha\n\n> ${ONE_LINER}\n\nDirgha is ${CATEGORY}\n\n## Modules\n\n<!-- modules:start -->\nstale\n<!-- modules:end -->\n`);
  fs.writeFileSync(path.join(root, ".github/profile/README.md"), `# Dirgha\n\n> ${ONE_LINER}\n\nDirgha is ${CATEGORY}\n\n<!-- modules:start -->\nstale\n<!-- modules:end -->\n`);
  const gate = "// gate\n";
  const config = fs.readFileSync(REAL_CONFIG, "utf8");
  for (const repo of [".github", "dirgha", "dirgha-web"]) {
    fs.writeFileSync(path.join(root, repo, "scripts/docs-freeze-gate.mjs"), gate);
    fs.writeFileSync(path.join(root, repo, "config/docs-freeze.json"), config);
  }
  return { root, manifest };
}

test("module short names strip the alias parenthetical", () => {
  assert.equal(moduleShortName("Dirgha Guard (Lokahi)"), "Dirgha Guard");
  assert.equal(moduleShortName("Dirgha Mail (Machine Mail / MIMP)"), "Dirgha Mail");
  assert.equal(moduleShortName("Dirgha"), "Dirgha");
});

test("generated tables and llms.txt carry the manifest and the verbatim lines", () => {
  const manifest = fixtureManifest();
  const config = JSON.parse(fs.readFileSync(REAL_CONFIG, "utf8"));
  const readme = renderReadmeTable(manifest);
  assert.match(readme, /\| \*\*Dirgha Guard\*\* \(\[`lokahi`\]\(https:\/\/github\.com\/Dirgha-AI\/lokahi\)\) \| Deterministic policy gate \| Bundled \|/);
  assert.match(readme, /Dirgha-AI\/Hetu/);
  const profile = renderProfileTable(manifest);
  assert.match(profile, /\| \*\*Dirgha\*\* \| \[`dirgha`\]\(https:\/\/github\.com\/Dirgha-AI\/dirgha\) \| The computer \| Built in \|/);
  const llms = renderLlmsTxt(manifest, fixtureReleaseManifest(manifest), config);
  assert.ok(llms.includes(`> ${ONE_LINER}`));
  assert.ok(llms.includes(CATEGORY));
  assert.ok(llms.includes("- **Dirgha Witness** (`hetu`, separate, 0.1.0): Witness and attestation verifier"));
  assert.ok(!llms.includes("\u2014"));
});

test("writeWorkspace makes the workspace clean and is idempotent", () => {
  const { root } = makeWorkspace();
  const config = JSON.parse(fs.readFileSync(REAL_CONFIG, "utf8"));
  const changed = writeWorkspace(root, config);
  assert.deepEqual(changed.sort(), [".github/profile/README.md", "dirgha/README.md", "dirgha/llms.txt"].sort());
  assert.deepEqual(checkWorkspace(root, config), []);
  assert.deepEqual(writeWorkspace(root, config), []);
});

test("planted drift in README, profile README or llms.txt fails the check", () => {
  const { root } = makeWorkspace();
  const config = JSON.parse(fs.readFileSync(REAL_CONFIG, "utf8"));
  writeWorkspace(root, config);
  const readme = path.join(root, "dirgha/README.md");
  fs.writeFileSync(readme, fs.readFileSync(readme, "utf8").replace("Deterministic policy gate", "Hand edited"));
  assert.ok(checkWorkspace(root, config).some((f) => f.includes("dirgha/README.md")));
  writeWorkspace(root, config);
  const profile = path.join(root, ".github/profile/README.md");
  fs.writeFileSync(profile, fs.readFileSync(profile, "utf8").replace("The computer", "Hand edited"));
  assert.ok(checkWorkspace(root, config).some((f) => f.includes("profile/README.md")));
  writeWorkspace(root, config);
  const llms = path.join(root, "dirgha/llms.txt");
  fs.appendFileSync(llms, "\nstale line\n");
  assert.ok(checkWorkspace(root, config).some((f) => f.includes("llms.txt")));
});

test("docs/MODULES.md table parity catches a version or status mismatch", () => {
  const manifest = fixtureManifest();
  const md = fixtureModulesMd(manifest);
  assert.deepEqual(checkModulesParity(manifest, md), []);
  const drifted = md.replace("| 1.3.3 |", "| 1.3.2 |");
  assert.match(checkModulesParity(manifest, drifted).join("\n"), /guard\.version/);
  const missing = md.replace(/^\| `witness`.*$/m, "");
  assert.match(checkModulesParity(manifest, missing).join("\n"), /missing row for module "witness"/);
});

test("release-manifest.json must match the manifest snapshot and stable tag", () => {
  const manifest = fixtureManifest();
  const releaseManifest = fixtureReleaseManifest(manifest);
  assert.deepEqual(checkReleaseManifest(releaseManifest, manifest, "/tmp"), []);
  const wrongVersion = { ...releaseManifest, stable_tag: "v2.2.9-rc.1" };
  assert.match(checkReleaseManifest(wrongVersion, manifest, "/tmp").join("\n"), /not a stable semver tag/);
  const wrongModule = structuredClone(releaseManifest);
  wrongModule.modules[1].version = "1.3.2";
  assert.match(checkReleaseManifest(wrongModule, manifest, "/tmp").join("\n"), /modules\.guard\.version/);
});

test("a drifted docs-freeze-gate copy fails the workspace check", () => {
  const { root } = makeWorkspace();
  const config = JSON.parse(fs.readFileSync(REAL_CONFIG, "utf8"));
  writeWorkspace(root, config);
  fs.appendFileSync(path.join(root, "dirgha-web/scripts/docs-freeze-gate.mjs"), "// drift\n");
  assert.ok(checkWorkspace(root, config).some((f) => f.includes("docs-freeze-gate.mjs")));
});

test("replaceBlock refuses a file without markers", () => {
  assert.throws(() => replaceBlock("# no markers\n", "x", "README.md"), /markers not found/);
});
