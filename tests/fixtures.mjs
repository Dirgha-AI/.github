/**
 * Shared fixtures for the drift-gate and truth-sheet tests.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function makeTree(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "drift-gate-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(root, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content, null, 2));
  }
  return root;
}

export function testConfig() {
  return {
    schema: "dirgha.drift-gate.v1",
    naming: {
      product: "Dirgha",
      moduleDisplayPrefix: "Dirgha",
      repoAliases: ["dirgha", "lokahi", "hetu", "abundance", "savvy", "arniko", "sancho", "machine-mail", "science"],
    },
    moduleRepos: { guard: "lokahi", scan: "arniko", pay: "abundance" },
    repos: {
      dirgha: {
        repo: "Dirgha-AI/dirgha",
        product: "Dirgha",
        package: "@dirgha/code",
        canonical: { file: "package.json", kind: "json", pointer: "/version" },
        versionSources: [
          { id: "desktop", file: "desktop/package.json", kind: "json", pointer: "/version" },
          { id: "modules", file: "modules.manifest.json", kind: "modules-manifest", ids: ["dirgha"] },
          { id: "compat", file: "docs/compatibility/manifest-*.json", kind: "compat-manifest", pointer: "/dirgha/version" },
          { id: "kernel", file: "Cargo.toml", kind: "regex", pattern: "\\[workspace\\.package\\][\\s\\S]*?^version\\s*=\\s*\"([^\"]+)\"", flags: "m", independent: true, label: "kernel" },
        ],
        changelog: { file: "CHANGELOG.md", format: "bracket-dash" },
        manifests: [{ kind: "modules-manifest", file: "modules.manifest.json", docs: "docs/MODULES.md", releases: "docs/RELEASES.md", compatGlob: "docs/compatibility/manifest-*.json" }],
        naming: [{ kind: "package-name", file: "package.json", expected: "@dirgha/code" }],
        docs: [
          { kind: "exists", files: ["README.md", "docs/MODULES.md", "docs/RELEASES.md", "docs/compatibility/README.md"] },
          { kind: "version-claim", label: "compat row", file: "docs/compatibility/README.md", pattern: "^\\|\\s*Dirgha\\s*\\|\\s*([0-9]+\\.[0-9]+\\.[0-9]+)\\s*\\|", flags: "m", expected: "canonical" },
          { kind: "version-claim", label: "compat scan row", file: "docs/compatibility/README.md", pattern: "^\\|\\s*Arniko\\s*\\|\\s*([0-9]+\\.[0-9]+\\.[0-9]+)", flags: "m", expected: "module:scan" },
        ],
        evidence: ["docs/MODULES.md"],
      },
      arniko: {
        repo: "Dirgha-AI/arniko",
        product: "Arniko",
        package: "@dirgha/arniko",
        canonical: { file: "package.json", kind: "json", pointer: "/version" },
        versionSources: [{ id: "cargo", file: "Cargo.toml", kind: "regex", pattern: "^version = \"([^\"]+)\"", flags: "m" }],
        changelog: { file: "CHANGELOG.md", format: "bracket-dash" },
        manifests: [{ kind: "package-name", file: "package.json", expected: "@dirgha/arniko" }],
        naming: [{ kind: "package-name", file: "package.json", expected: "@dirgha/arniko" }],
        docs: [{ kind: "exists", files: ["README.md"] }, { kind: "file-versioned", pattern: "RELEASE-NOTES-v{version}.md" }],
        evidence: ["README.md"],
      },
      lokahi: {
        repo: "Dirgha-AI/lokahi",
        product: "Lokahi",
        package: "lokahi",
        canonical: { file: "pyproject.toml", kind: "regex", pattern: "^version = \"([^\"]+)\"", flags: "m" },
        versionSources: [{ id: "pkg", file: "tools/lokahi.py", kind: "regex", pattern: "__version__ = \"([^\"]+)\"" }],
        changelog: { file: "CHANGELOG.md", format: "v-paren" },
        manifests: [{ kind: "package-name", file: "pyproject.toml", expected: "lokahi" }],
        naming: [{ kind: "package-name", file: "pyproject.toml", expected: "lokahi" }],
        docs: [{ kind: "exists", files: ["README.md"] }],
      },
      Hetu: {
        repo: "Dirgha-AI/Hetu",
        product: "Dirgha Witness",
        package: "dirgha-witness",
        canonical: { file: "pyproject.toml", kind: "regex", pattern: "^version = \"([^\"]+)\"", flags: "m" },
        versionSources: [{ id: "sbom", file: "hetu-subnet/tools/sbom.py", kind: "regex", pattern: "APPLICATION_VERSION = \"([^\"]+)\"" }],
        manifests: [{ kind: "package-name", file: "pyproject.toml", expected: "dirgha-witness" }],
        naming: [
          { kind: "package-name", file: "pyproject.toml", expected: "dirgha-witness" },
          { kind: "regex", label: "SBOM APPLICATION_NAME", file: "hetu-subnet/tools/sbom.py", pattern: "APPLICATION_NAME = \"([^\"]+)\"", expected: "dirgha-witness" },
          { kind: "regex", label: "SBOM TOOL_NAME", file: "hetu-subnet/tools/sbom.py", pattern: "TOOL_NAME = \"([^\"]+)\"", expected: "dirgha-witness-sbom" },
          { kind: "workflow-names", glob: ".github/workflows/*.yml", pattern: "^dirgha-witness-.*\\.yml$", allow: ["release.yml", "drift-gate.yml"] },
          {
            kind: "forbidden",
            id: "legacy-hetu-name",
            message: "legacy Hetu name",
            files: [".github/workflows/*.yml", "docs/*.md", "CHANGELOG.md"],
            pattern: "hetu-ci\\.yml|hetu-replay:verify|hetu-subnet/hetu\\b",
            allow: [
              { file: "CHANGELOG.md", reason: "rename history" },
              { file: "docs/history.md", reason: "historical transcript" },
            ],
          },
        ],
        docs: [{ kind: "exists", files: ["README.md"] }],
      },
      "oversight-bench": {
        repo: "Dirgha-AI/oversight-bench",
        product: "OversightBench",
        package: "oversightbench",
        visibility: "private",
        manifestFile: "manifest.yaml",
        canonical: { file: "manifest.yaml", kind: "regex", pattern: "^bench_version:\\s*([0-9]+\\.[0-9]+\\.[0-9]+)", flags: "m" },
        versionSources: [],
        manifests: [
          { kind: "yaml-keys", file: "manifest.yaml", required: ["schema", "bench_version", "products"], expect: { schema: "oversightbench.manifest/v1" } },
          { kind: "yaml-counts", file: "manifest.yaml", checks: [{ key: "task_count", glob: "tasks/**/*.json" }, { key: "target_task_count", file: "catalogue/id_map.json", pointer: "/counts/total" }] },
        ],
        naming: [],
        docs: [{ kind: "exists", files: ["README.md"] }],
      },
    },
  };
}

export function dirghaFiles(version = "2.2.8", moduleVersion = "1.3.3", arnikoVersion = "0.3.0") {
  const modules = {
    schema: "dirgha.modules.v1",
    updatedAt: "2026-12-27",
    modules: [
      { id: "dirgha", displayName: "Dirgha", repoAlias: "dirgha", role: "The computer", status: "built-in", version, source: "package.json", verifiedAt: "2026-12-27", license: "Apache-2.0", install: "npm install -g @dirgha/code", detect: { kind: "builtin" } },
      { id: "guard", displayName: "Dirgha Guard (Lokahi)", repoAlias: "lokahi", role: "Policy gate", status: "bundled", version: moduleVersion, source: "docs/compatibility/manifest-2026-12-27.json", verifiedAt: "2026-12-27", license: "Apache-2.0", install: "pip install lokahi", detect: { kind: "none" } },
      { id: "scan", displayName: "Dirgha Scan (Arniko)", repoAlias: "arniko", role: "Scanner", status: "separate", version: arnikoVersion, source: "docs/compatibility/manifest-2026-12-27.json", verifiedAt: "2026-12-27", license: "Apache-2.0", install: "npm install -g @dirgha/arniko", detect: { kind: "none" } },
    ],
  };
  const compat = {
    schema: "dirgha.compatibility.v1",
    releasedAt: "2026-12-27",
    dirgha: { version, tag: `v${version}` },
    products: {
      arniko: { packageVersion: arnikoVersion },
      lokahi: { packageVersion: moduleVersion },
      abundance: { packageVersion: "0.1.1" },
    },
  };
  return {
    "package.json": { name: "@dirgha/code", version },
    "desktop/package.json": { name: "@dirgha/desktop", version },
    "Cargo.toml": `[workspace]\nmembers = ["crates/a"]\n\n[workspace.package]\nversion = "2.0.4"\n`,
    "modules.manifest.json": modules,
    "docs/compatibility/manifest-2026-12-27.json": compat,
    "docs/compatibility/README.md": `# Compatibility\n\n| Product | Package | Latest tag |\n|---|---|---|\n| Dirgha | ${version} | v${version} |\n| Arniko | ${arnikoVersion} | v${arnikoVersion} |\n`,
    "docs/MODULES.md": `# Modules\n\nSource: modules.manifest.json\n\n| ID | Module | Repo alias | Status | Version | Licence |\n|---|---|---|---|---|---|\n| \`dirgha\` | Dirgha | \`dirgha\` | built-in | ${version} | Apache-2.0 |\n| \`guard\` | Dirgha Guard (Lokahi) | \`lokahi\` | bundled | ${moduleVersion} | Apache-2.0 |\n| \`scan\` | Dirgha Scan (Arniko) | \`arniko\` | separate | ${arnikoVersion} | Apache-2.0 |\n`,
    "docs/RELEASES.md": "# Releases\n\nSee docs/compatibility/README.md and modules.manifest.json.\n",
    "CHANGELOG.md": `# Changelog\n\n## [Unreleased]\n\n- pending\n\n## [${version}] - 2026-12-21\n\n- release\n`,
    "README.md": "# Dirgha\n",
  };
}

export function arnikoFiles(version = "0.3.0") {
  return {
    "package.json": { name: "@dirgha/arniko", version },
    "Cargo.toml": `[workspace.package]\nversion = "${version}"\n`,
    "CHANGELOG.md": `# Changelog\n\n## [Unreleased]\n\n## [${version}] — 2026-12-27\n\n- release\n`,
    "RELEASE-NOTES-v0.3.0.md": "# Release notes\n",
    "README.md": "# Arniko\n",
  };
}

export function lokahiFiles(version = "1.3.3") {
  return {
    "pyproject.toml": `[project]\nname = "lokahi"\nversion = "${version}"\n`,
    "tools/lokahi.py": `__version__ = "${version}"\n`,
    "CHANGELOG.md": `# Changelog\n\n## v${version} (2026-12-27)\n\n- release\n`,
    "README.md": "# Lokahi\n",
  };
}

export function hetuFiles(version = "0.1.0") {
  return {
    "pyproject.toml": `[project]\nname = "dirgha-witness"\nversion = "${version}"\n`,
    "hetu-subnet/tools/sbom.py": `APPLICATION_VERSION = "${version}"\nAPPLICATION_NAME = "dirgha-witness"\nTOOL_NAME = "dirgha-witness-sbom"\n`,
    ".github/workflows/dirgha-witness-ci.yml": "name: ci\n",
    ".github/workflows/release.yml": "name: release\n",
    ".github/workflows/drift-gate.yml": "name: Drift gate\n",
    "docs/history.md": "old `hetu-replay:verify` transcript\n",
    "CHANGELOG.md": "## Unreleased\n\n- was `hetu-subnet/hetu`\n",
    "README.md": "# Dirgha Witness\n",
  };
}

export function benchFiles(version = "1.0.0", dirghaVersion = "2.2.8", arnikoVersion = "0.3.0") {
  return {
    "manifest.yaml": `schema: oversightbench.manifest/v1\nbench_version: ${version}\ndataset_version: "2026-12-27"\ntask_count: 2\ntarget_task_count: 1000\ntracks: 10\nproducts:\n  dirgha: {version: "${dirghaVersion}", commit: "abc", repo: "Dirgha-AI/dirgha"}\n  arniko: {tag: "v${arnikoVersion}", version: "${arnikoVersion}", commit: "def", repo: "Dirgha-AI/arniko"}\n  lokahi: {version: "1.3.3", commit: "ghi", repo: "Dirgha-AI/lokahi"}\nscoring:\n  weights: {security: 0.35}\narms:\n  a: {name: unguarded}\n`,
    "tasks/t01/a.json": "{}",
    "tasks/t02/b.json": "{}",
    "catalogue/id_map.json": { schema: "oversightbench.id-map/v2.1", counts: { total: 1000, core: 100, new: 900 }, tasks: [] },
    "README.md": "# OversightBench\n",
  };
}

