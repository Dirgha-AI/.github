/**
 * Tests for scripts/render-release-notes.mjs — run with:
 *   node --test tests/
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadDenylist, parseSha256Sums, renderReleaseNotes, scanCopy, validateInputs } from "../scripts/render-release-notes.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "..", "scripts", "render-release-notes.mjs");
const DENYLIST = path.join(HERE, "..", "config", "release-denylist.json");

function manifest() {
  return {
    product_version: "2.2.9",
    policy_hash: "sha256:abc",
    dataset_version: "2026-12-28",
    commit_sha: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
    tag: "v2.2.9",
    built_at: "2026-12-28T00:00:00Z",
  };
}

const SUMS = `${"a".repeat(64)}  release-manifest.json\n${"b".repeat(64)}  sbom.cdx.json\n`;
const SBOM = { bomFormat: "CycloneDX", specVersion: "1.6", components: [{ name: "a" }, { name: "b" }] };

test("parseSha256Sums reads sha256sum output", () => {
  const rows = parseSha256Sums(SUMS);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].file, "release-manifest.json");
  assert.equal(rows[1].sha256, "b".repeat(64));
});

test("validateInputs requires the manifest fields, a stable tag, sums and an SBOM", () => {
  assert.deepEqual(validateInputs({ version: "v2.2.9", manifest: manifest(), sums: parseSha256Sums(SUMS), sbom: SBOM }), []);
  assert.match(validateInputs({ version: "v2.2.9-rc.1", manifest: manifest(), sums: parseSha256Sums(SUMS), sbom: SBOM }).join("\n"), /not a stable semver tag/);
  const missing = manifest();
  delete missing.policy_hash;
  assert.match(validateInputs({ version: "v2.2.9", manifest: missing, sums: parseSha256Sums(SUMS), sbom: SBOM }).join("\n"), /missing "policy_hash"/);
  assert.match(validateInputs({ version: "v2.2.9", manifest: manifest(), sums: [], sbom: SBOM }).join("\n"), /SHA256SUMS has no entries/);
  assert.match(validateInputs({ version: "v2.2.9", manifest: { ...manifest(), tag: "v2.2.8" }, sums: parseSha256Sums(SUMS), sbom: SBOM }).join("\n"), /does not match/);
});

test("renderReleaseNotes carries every template section", () => {
  const body = renderReleaseNotes({ version: "v2.2.9", date: "2026-12-28", manifest: manifest(), sums: parseSha256Sums(SUMS), sbom: SBOM, summary: "Faster startup.", migration: "", changelogUrl: "https://github.com/Dirgha-AI/dirgha/blob/main/CHANGELOG.md" });
  for (const heading of ["## Summary of user-facing changes", "## Breaking changes and migration steps", "## Verified SHA-256 digests", "## Reproducible build manifest", "## SBOM", "## Verification", "## Full changelog"]) {
    assert.ok(body.includes(heading), `missing ${heading}`);
  }
  assert.ok(body.includes("Faster startup."));
  assert.ok(body.includes("No breaking changes."));
  assert.ok(body.includes("`deadbeefdeadbeefdeadbeefdeadbeefdeadbeef`"));
});

test("scanCopy rejects retracted figures and competitor names", () => {
  const denylist = loadDenylist(DENYLIST);
  assert.deepEqual(scanCopy("Faster startup, no breaking changes.", denylist), []);
  assert.match(scanCopy("Precision 93.8% on the corpus.", denylist).join("\n"), /retracted figure/);
  assert.match(scanCopy("Works alongside Semgrep.", denylist).join("\n"), /competitor name/);
  assert.deepEqual(scanCopy("Pinned semgrep-rules pack.", denylist), []);
});

test("CLI renders to --out and fails closed on bad inputs", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "release-notes-"));
  const manifestFile = path.join(dir, "manifest.json");
  const sumsFile = path.join(dir, "SHA256SUMS");
  const sbomFile = path.join(dir, "sbom.cdx.json");
  const summaryFile = path.join(dir, "summary.md");
  const outFile = path.join(dir, "notes.md");
  fs.writeFileSync(manifestFile, JSON.stringify(manifest()));
  fs.writeFileSync(sumsFile, SUMS);
  fs.writeFileSync(sbomFile, JSON.stringify(SBOM));
  fs.writeFileSync(summaryFile, "Faster startup.\n");
  const run = (extra) =>
    spawnSync(process.execPath, [SCRIPT, "--version", "v2.2.9", "--manifest", manifestFile, "--sha256sums", sumsFile, "--sbom", sbomFile, "--summary", summaryFile, "--date", "2026-12-28", ...extra], { encoding: "utf8" });

  const ok = run(["--out", outFile]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(fs.readFileSync(outFile, "utf8"), /# Dirgha v2\.2\.9/);

  fs.writeFileSync(summaryFile, "Precision 93.8% on the corpus.\n");
  const retracted = run(["--out", outFile]);
  assert.equal(retracted.status, 1);
  assert.match(retracted.stderr, /retracted figure/);
  fs.writeFileSync(summaryFile, "Faster startup.\n");

  const badTag = spawnSync(process.execPath, [SCRIPT, "--version", "v2.2.9-rc.1", "--manifest", manifestFile, "--sha256sums", sumsFile, "--sbom", sbomFile], { encoding: "utf8" });
  assert.equal(badTag.status, 1);
  assert.match(badTag.stderr, /not a stable semver tag/);
});
