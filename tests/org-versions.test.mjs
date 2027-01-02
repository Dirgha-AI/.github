import assert from "node:assert/strict";
import test from "node:test";
import { consumerDrift, diffSnapshots, extractVersion, fetchVersion, loadRepoTable, parseObProducts, rawUrl } from "../scripts/org-versions.mjs";

test("extracts a json pointer version", () => {
  assert.equal(extractVersion('{"version":"1.2.3"}', { kind: "json", pointer: "/version" }), "1.2.3");
  assert.equal(extractVersion('{"a":{"version":"9.9.9"}}', { kind: "json", pointer: "/a/version" }), "9.9.9");
});

test("extracts a regex version", () => {
  const py = '[project]\nname = "dirgha-savvy"\nversion = "0.2.1"\n';
  assert.equal(extractVersion(py, { kind: "regex", pattern: '^version = "([^"]+)"', flags: "m" }), "0.2.1");
});

test("throws when the canonical file has no version", () => {
  assert.throws(() => extractVersion("{}", { kind: "json", pointer: "/version" }), /no string at/);
  assert.throws(() => extractVersion("nothing here", { kind: "regex", pattern: '^version = "([^"]+)"', flags: "m" }), /did not match/);
});

test("repo table carries the config/repos.json sources plus the two extras", () => {
  const table = loadRepoTable();
  for (const name of ["dirgha", "arniko", "lokahi", "savvy", "abundance", "sancho", "Hetu", "machine-mail", "oversight-bench"]) {
    assert.ok(table[name], `missing ${name}`);
  }
  assert.equal(table.arniko.canonical.file, "package.json");
  assert.equal(table.lokahi.canonical.file, "pyproject.toml");
});

test("fetchVersion reads the canonical file from the raw URL", async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return { ok: true, status: 200, text: async () => '{"version":"3.0.0"}' };
  };
  const out = await fetchVersion("dirgha", { repo: "Dirgha-AI/dirgha", ref: "main", canonical: { file: "package.json", kind: "json", pointer: "/version" } }, fetchImpl);
  assert.equal(out.version, "3.0.0");
  assert.equal(seen[0], rawUrl("Dirgha-AI/dirgha", "main", "package.json"));
});

test("diffSnapshots reports only changed or missing repos", () => {
  const committed = { repos: { dirgha: { version: "2.2.10" }, arniko: { version: "0.4.0" } } };
  const live = { repos: { dirgha: { version: "2.2.10" }, arniko: { version: "0.4.1" }, lokahi: { version: "1.3.4" } } };
  assert.deepEqual(diffSnapshots(committed, live), [
    { repo: "arniko", committed: "0.4.0", live: "0.4.1" },
    { repo: "lokahi", committed: null, live: "1.3.4" },
  ]);
});

test("consumerDrift flags a stale modules manifest and a stale products block", () => {
  const live = { repos: { dirgha: { version: "2.2.10" }, lokahi: { version: "1.3.4" }, arniko: { version: "0.4.1" }, "machine-mail": { version: "0.1.1" }, Hetu: { version: "0.2.0" } } };
  const dirghaManifest = {
    modules: [
      { id: "dirgha", repoAlias: "dirgha", version: "2.2.10" },
      { id: "guard", repoAlias: "lokahi", version: "1.3.3" },
      { id: "lab", repoAlias: "dirgha", version: "0.1.0" },
    ],
  };
  const obManifest = { products: { arniko: { version: "0.4.1" }, machine_mail: { version: "0.1.0" }, hetu: { version: "0.1.0" } } };
  const { drift, unmapped } = consumerDrift(live, { dirghaManifest, obManifest });
  assert.deepEqual(drift.map((row) => `${row.manifest}#${row.id}`), [
    "dirgha/modules.manifest.json#guard",
    "oversight-bench/manifest.yaml#machine_mail",
    "oversight-bench/manifest.yaml#hetu",
  ]);
  assert.deepEqual(unmapped, ["dirgha/modules.manifest.json#lab"]);
});

test("an unknown module with a known repoAlias is checked", () => {
  const live = { repos: { lokahi: { version: "1.3.4" } } };
  const dirghaManifest = { modules: [{ id: "newmod", repoAlias: "lokahi", version: "0.0.1" }] };
  const { drift } = consumerDrift(live, { dirghaManifest, obManifest: { products: {} } });
  assert.deepEqual(drift.map((row) => row.id), ["newmod"]);
});

test("parseObProducts reads flow and block style and fails on an empty block", () => {
  const flow = "products:\n  arniko: {version: \"0.4.1\", tag: \"v0.4.1\"}\n  lokahi: {version: \"1.3.4\"}\nlatest: 1\n";
  assert.deepEqual(parseObProducts(flow), { arniko: { version: "0.4.1" }, lokahi: { version: "1.3.4" } });
  const block = "products:\n  arniko:\n    version: \"0.4.1\"\n    tag: v0.4.1\n";
  assert.deepEqual(parseObProducts(block), { arniko: { version: "0.4.1" } });
  assert.throws(() => parseObProducts("nothing: here\n"), /no products block parsed/);
});

test("diffSnapshots catches repo metadata drift too", () => {
  const committed = { repos: { dirgha: { repo: "Dirgha-AI/dirgha", ref: "main", version: "2.2.10" } } };
  const live = { repos: { dirgha: { repo: "Dirgha-AI/dirgha", ref: "trunk", version: "2.2.10" } } };
  assert.equal(diffSnapshots(committed, live).length, 1);
});
