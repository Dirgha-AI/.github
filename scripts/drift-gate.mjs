#!/usr/bin/env node
/**
 * drift-gate.mjs — cross-repo drift gate for the Dirgha-AI flagship repositories.
 *
 * One checker, one config (`config/repos.json`), four drift classes:
 *
 *   version   every version source in a repository agrees with its canonical
 *             manifest (package.json, pyproject.toml, manifest.yaml) and the
 *             newest dated CHANGELOG heading names that version;
 *   manifest  manifests parse and hold their contract: schema ids, module
 *             naming map, version/source honesty, compatibility manifest
 *             agreement, package names;
 *   naming    product and package names follow the naming map (Dirgha is the
 *             single product name; modules are "Dirgha <Module>"; legacy
 *             names such as the old Hetu CLI/workflow names are refused);
 *   doc       required doc pointers exist and version claims in docs equal the
 *             canonical version or the module version they describe.
 *
 * Two scopes:
 *
 *   --repo <dir> --name <repo>     per-repository gate (runs in each repo's CI
 *                                  on pull_request and push; blocks merges);
 *   --workspace <dir>              all repositories side by side: runs every
 *                                  per-repo check plus the cross-repo checks
 *                                  (dirgha modules.manifest.json and the
 *                                  compatibility manifest against the sibling
 *                                  repositories, oversight-bench manifest
 *                                  products against the sibling repositories).
 *
 * Zero dependencies (Node 22+ builtins only). Exit codes: 0 clean, 1 drift,
 * 2 usage or config error. Apache-2.0.
 *
 * Usage:
 *   node scripts/drift-gate.mjs --repo <dir> --name <repo> [--config <path>]
 *                               [--json] [--summary] [--today YYYY-MM-DD]
 *   node scripts/drift-gate.mjs --workspace <dir> [--config <path>]
 *                               [--json] [--summary] [--today YYYY-MM-DD]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CONFIG = path.resolve(HERE, "..", "config", "repos.json");

export const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SLUG = /^[a-z][a-z0-9-]*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_STATUSES = ["built-in", "bundled", "separate"];
const ALLOWED_LICENCE_TOKENS = new Set(["Apache-2.0", "MIT", "MPL-2.0"]);

export const SOURCE_KINDS = new Set([
  "json",
  "regex",
  "modules-manifest",
  "compat-manifest",
  "glob-json",
]);
export const MANIFEST_KINDS = new Set(["modules-manifest", "package-name", "yaml-keys", "yaml-counts"]);
export const NAMING_KINDS = new Set(["package-name", "workflow-names", "forbidden", "regex"]);
export const DOC_KINDS = new Set(["exists", "version-claim", "file-versioned", "forbidden"]);

function finding(repo, rule, severity, file, message) {
  return { repo, rule, severity, file, message };
}

function isValidDate(value) {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function readText(root, rel) {
  try {
    return fs.readFileSync(path.join(root, rel), "utf8");
  } catch {
    return null;
  }
}

function readJson(root, rel) {
  const text = readText(root, rel);
  if (text === null) return { ok: false, missing: true, error: "file not found" };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function getPointer(value, pointer) {
  if (!pointer || pointer === "/") return value;
  let current = value;
  for (const raw of pointer.split("/").slice(1)) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (current === null || typeof current !== "object" || !(key in current)) return undefined;
    current = current[key];
  }
  return current;
}

/** Expand a glob with `*` (one segment) and `**` (any depth), sorted, repo-relative. */
export function expandGlob(root, pattern) {
  const segments = pattern.split("/");
  let current = [""];
  for (const segment of segments) {
    const next = [];
    if (segment === "**") {
      const seen = new Set();
      const walk = (base) => {
        if (seen.has(base)) return;
        seen.add(base);
        next.push(base);
        let entries;
        try {
          entries = fs.readdirSync(path.join(root, base), { withFileTypes: true });
        } catch {
          return;
        }
        for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
          if (entry.isDirectory() && entry.name !== ".git" && entry.name !== "node_modules") {
            walk(base ? `${base}/${entry.name}` : entry.name);
          }
        }
      };
      for (const base of current) walk(base);
    } else if (segment.includes("*")) {
      const re = new RegExp(`^${segment.split("*").map(escapeRegExp).join("[^/]*")}$`);
      for (const base of current) {
        const dir = path.join(root, base);
        let entries;
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          continue;
        }
        for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
          if (re.test(entry.name)) next.push(base ? `${base}/${entry.name}` : entry.name);
        }
      }
    } else {
      for (const base of current) {
        const rel = base ? `${base}/${segment}` : segment;
        if (fs.existsSync(path.join(root, rel))) next.push(rel);
      }
    }
    current = [...new Set(next)];
  }
  return current.sort();
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Newest dated release heading in a CHANGELOG. Unreleased/undated headings are skipped. */
export function newestDatedRelease(text, format = "bracket-dash") {
  for (const line of text.split("\n")) {
    if (format === "bracket-dash") {
      const m = /^##\s+\[(\d+\.\d+\.\d+[^\]]*)\]\s*[-—–]\s*(\d{4}-\d{2}-\d{2})/.exec(line);
      if (m) return { version: m[1], date: m[2], heading: line.trim() };
    } else if (format === "v-paren") {
      const m = /^##\s+v(\d+\.\d+\.\d+)\s+\((\d{4}-\d{2}-\d{2})\)/.exec(line);
      if (m) return { version: m[1], date: m[2], heading: line.trim() };
    }
  }
  return null;
}

function matchPattern(text, pattern, flags = "") {
  const re = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
  const m = re.exec(text);
  return m ? (m[1] ?? m[0]) : null;
}

function firstMatchLine(text, pattern, flags = "") {
  const re = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`);
  const m = re.exec(text);
  if (!m) return null;
  const start = text.lastIndexOf("\n", m.index) + 1;
  const end = text.indexOf("\n", m.index);
  return text.slice(start, end === -1 ? text.length : end);
}

function latestGlobFile(root, pattern) {
  const files = expandGlob(root, pattern);
  return files.length ? files[files.length - 1] : null;
}

function extractCanonical(root, canonical) {
  if (!canonical) return { ok: false, error: "no canonical manifest configured" };
  if (canonical.kind === "json") {
    const parsed = readJson(root, canonical.file);
    if (!parsed.ok) return { ok: false, error: `${canonical.file}: ${parsed.error}` };
    const value = getPointer(parsed.value, canonical.pointer);
    if (!nonEmptyString(value)) return { ok: false, error: `${canonical.file}: ${canonical.pointer} is missing` };
    return { ok: true, value, file: canonical.file };
  }
  if (canonical.kind === "regex") {
    const text = readText(root, canonical.file);
    if (text === null) return { ok: false, error: `${canonical.file}: file not found` };
    const value = matchPattern(text, canonical.pattern, canonical.flags);
    if (!value) return { ok: false, error: `${canonical.file}: pattern did not match` };
    return { ok: true, value, file: canonical.file };
  }
  return { ok: false, error: `unsupported canonical kind "${canonical.kind}"` };
}

function extractSource(root, source) {
  if (source.kind === "json") {
    const parsed = readJson(root, source.file);
    if (!parsed.ok) return { ok: false, error: `${source.file}: ${parsed.error}` };
    const value = getPointer(parsed.value, source.pointer);
    if (!nonEmptyString(value)) return { ok: false, error: `${source.file}: ${source.pointer} is missing` };
    return { ok: true, value };
  }
  if (source.kind === "regex") {
    const text = readText(root, source.file);
    if (text === null) return { ok: false, error: `${source.file}: file not found` };
    const value = matchPattern(text, source.pattern, source.flags);
    if (!value) return { ok: false, error: `${source.file}: pattern did not match` };
    return { ok: true, value };
  }
  if (source.kind === "modules-manifest") {
    const parsed = readJson(root, source.file);
    if (!parsed.ok) return { ok: false, error: `${source.file}: ${parsed.error}` };
    const modules = Array.isArray(parsed.value?.modules) ? parsed.value.modules : null;
    if (!modules) return { ok: false, error: `${source.file}: modules array is missing` };
    const values = [];
    for (const id of source.ids ?? []) {
      const mod = modules.find((m) => m && m.id === id);
      if (!mod) return { ok: false, error: `${source.file}: module "${id}" is missing` };
      values.push({ key: id, value: mod.version, file: source.file });
    }
    return { ok: true, values };
  }
  if (source.kind === "compat-manifest") {
    const file = latestGlobFile(root, source.file);
    if (!file) return { ok: false, error: `${source.file}: no compatibility manifest found` };
    const parsed = readJson(root, file);
    if (!parsed.ok) return { ok: false, error: `${file}: ${parsed.error}` };
    const value = getPointer(parsed.value, source.pointer);
    if (!nonEmptyString(value)) return { ok: false, error: `${file}: ${source.pointer} is missing` };
    return { ok: true, value, file };
  }
  if (source.kind === "glob-json") {
    const files = expandGlob(root, source.file);
    if (files.length === 0) return { ok: false, error: `${source.file}: no files matched` };
    const values = [];
    for (const file of files) {
      const parsed = readJson(root, file);
      if (!parsed.ok) return { ok: false, error: `${file}: ${parsed.error}` };
      const value = getPointer(parsed.value, source.pointer);
      if (!nonEmptyString(value)) return { ok: false, error: `${file}: ${source.pointer} is missing` };
      values.push({ key: file, value, file });
    }
    return { ok: true, values };
  }
  return { ok: false, error: `unsupported source kind "${source.kind}"` };
}

function checkVersionSources(root, repo, repoConfig, canonical, errors, warnings, facts) {
  facts.independent = {};
  for (const source of repoConfig.versionSources ?? []) {
    const result = extractSource(root, source);
    if (!result.ok) {
      if (source.optional) {
        warnings.push(finding(repo, "version/optional-source-missing", "warning", source.file, `${source.id}: ${result.error}`));
      } else {
        errors.push(finding(repo, "version/source-unreadable", "error", source.file, `${source.id}: ${result.error}`));
      }
      continue;
    }
    if (source.independent) {
      const value = result.values ? result.values.map((v) => v.value).join(", ") : result.value;
      facts.independent[source.id] = { value, label: source.label ?? source.id, file: source.file, note: source.note ?? "" };
      continue;
    }
    if (source.kind === "glob-json") {
      const canonicalFile = source.canonicalFile;
      const anchor = result.values.find((v) => v.key === canonicalFile);
      if (!anchor) {
        errors.push(finding(repo, "version/source-unreadable", "error", canonicalFile, `${source.id}: canonical file ${canonicalFile} is not in the glob`));
        continue;
      }
      for (const item of result.values) {
        if (item.value !== anchor.value) {
          errors.push(finding(repo, "version/drift", "error", item.file, `${source.id}: ${item.file} is ${item.value}, ${canonicalFile} is ${anchor.value}`));
        }
      }
      continue;
    }
    if (result.values) {
      for (const item of result.values) {
        if (item.value !== canonical) {
          errors.push(finding(repo, "version/drift", "error", item.file, `${source.id}: ${item.key} is ${item.value ?? "null"}, canonical ${canonical} (${canonicalFileOf(repoConfig)})`));
        }
      }
    } else if (result.value !== canonical) {
      errors.push(finding(repo, "version/drift", "error", result.file ?? source.file, `${source.id}: ${result.value}, canonical ${canonical} (${canonicalFileOf(repoConfig)})`));
    }
  }
}

function canonicalFileOf(repoConfig) {
  return repoConfig.canonical?.file ?? "canonical manifest";
}

function checkChangelog(root, repo, repoConfig, canonical, errors, warnings, facts) {
  const rule = repoConfig.changelog;
  if (!rule) return;
  const text = readText(root, rule.file);
  if (text === null) {
    errors.push(finding(repo, "doc/changelog-missing", "error", rule.file, "CHANGELOG is missing"));
    return;
  }
  const newest = newestDatedRelease(text, rule.format ?? "bracket-dash");
  if (!newest) {
    errors.push(finding(repo, "doc/changelog-no-release", "error", rule.file, "no dated release heading found"));
    return;
  }
  facts.changelog = newest;
  if (newest.version !== canonical) {
    errors.push(finding(repo, "version/changelog-drift", "error", rule.file, `newest dated release heading is ${newest.version} (${newest.date}), canonical is ${canonical}`));
  }
}

function licenceTokens(expression) {
  if (typeof expression !== "string") return [];
  return expression
    .replace(/[()]/g, " ")
    .split(/\s+(?:OR|AND)\s+|\s+/i)
    .map((token) => token.trim())
    .filter(Boolean);
}

function parseModuleTable(text) {
  const rows = new Map();
  for (const line of text.split("\n")) {
    const m = /^\|\s*`([a-z0-9-]+)`\s*\|\s*([^|]+?)\s*\|\s*`([a-z0-9-]+)`\s*\|\s*([a-z-]+)\s*\|\s*([^|]+?)\s*\|/.exec(line);
    if (m) rows.set(m[1], { id: m[1], displayName: m[2], repoAlias: m[3], status: m[4], version: m[5] });
  }
  return rows;
}

function checkModulesManifest(root, repo, rule, config, canonical, errors, warnings, facts) {
  const parsed = readJson(root, rule.file);
  if (!parsed.ok) {
    errors.push(finding(repo, "manifest/unreadable", "error", rule.file, parsed.error));
    return;
  }
  const manifest = parsed.value;
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    errors.push(finding(repo, "manifest/invalid", "error", rule.file, "manifest must be a JSON object"));
    return;
  }
  if (manifest.schema !== "dirgha.modules.v1") {
    errors.push(finding(repo, "manifest/schema", "error", rule.file, `schema must be "dirgha.modules.v1", got ${JSON.stringify(manifest.schema)}`));
  }
  if (!isValidDate(manifest.updatedAt)) {
    errors.push(finding(repo, "manifest/updated-at", "error", rule.file, "updatedAt must be a YYYY-MM-DD date"));
  }
  if (!Array.isArray(manifest.modules) || manifest.modules.length === 0) {
    errors.push(finding(repo, "manifest/modules", "error", rule.file, "modules must be a non-empty array"));
    return;
  }
  const naming = config.naming ?? {};
  const aliases = new Set(naming.repoAliases ?? []);
  const prefix = naming.moduleDisplayPrefix ?? "Dirgha";
  const ids = new Set();
  const names = new Set();
  const byId = new Map();
  manifest.modules.forEach((mod, index) => {
    const where = mod && nonEmptyString(mod.id) ? `module ${mod.id}` : `module[${index}]`;
    if (!mod || typeof mod !== "object" || Array.isArray(mod)) {
      errors.push(finding(repo, "manifest/module", "error", rule.file, `${where}: must be an object`));
      return;
    }
    if (!nonEmptyString(mod.id) || !SLUG.test(mod.id)) {
      errors.push(finding(repo, "manifest/module-id", "error", rule.file, `${where}: id must be a lowercase slug`));
    }
    if (!nonEmptyString(mod.displayName)) {
      errors.push(finding(repo, "naming/display-name", "error", rule.file, `${where}: displayName is required`));
    } else if (!new RegExp(`^${escapeRegExp(prefix)}( |$)`).test(mod.displayName)) {
      errors.push(finding(repo, "naming/display-name", "error", rule.file, `${where}: displayName "${mod.displayName}" must start with "${prefix}" (no new brands)`));
    }
    if (!nonEmptyString(mod.repoAlias) || !aliases.has(mod.repoAlias)) {
      errors.push(finding(repo, "naming/repo-alias", "error", rule.file, `${where}: repoAlias ${JSON.stringify(mod.repoAlias)} is not in the naming map`));
    }
    if (!ALLOWED_STATUSES.includes(mod.status)) {
      errors.push(finding(repo, "manifest/status", "error", rule.file, `${where}: status must be built-in | bundled | separate`));
    }
    if (mod.version !== null && (typeof mod.version !== "string" || !SEMVER.test(mod.version))) {
      errors.push(finding(repo, "manifest/version", "error", rule.file, `${where}: version must be semver or null`));
    }
    if (mod.version !== null && !nonEmptyString(mod.source)) {
      errors.push(finding(repo, "manifest/source", "error", rule.file, `${where}: a recorded version requires a non-empty source`));
    }
    if (mod.version === null && mod.source !== null) {
      errors.push(finding(repo, "manifest/source", "error", rule.file, `${where}: an unknown version (null) must have source null`));
    }
    if (!isValidDate(mod.verifiedAt)) {
      errors.push(finding(repo, "manifest/verified-at", "error", rule.file, `${where}: verifiedAt must be a YYYY-MM-DD date`));
    }
    if (!nonEmptyString(mod.license)) {
      errors.push(finding(repo, "manifest/license", "error", rule.file, `${where}: license is required`));
    } else {
      const tokens = licenceTokens(mod.license);
      if (tokens.length === 0) {
        errors.push(finding(repo, "manifest/license", "error", rule.file, `${where}: license "${mod.license}" is not a recognised SPDX expression`));
      }
      for (const token of tokens) {
        if (!ALLOWED_LICENCE_TOKENS.has(token)) {
          errors.push(finding(repo, "manifest/license", "error", rule.file, `${where}: license token "${token}" is not an allowed permissive licence`));
        }
      }
    }
    if (!nonEmptyString(mod.install)) {
      errors.push(finding(repo, "manifest/install", "error", rule.file, `${where}: install hint is required`));
    }
    if (nonEmptyString(mod.id)) {
      if (ids.has(mod.id)) errors.push(finding(repo, "manifest/duplicate-id", "error", rule.file, `${where}: duplicate id`));
      ids.add(mod.id);
      byId.set(mod.id, mod);
    }
    if (nonEmptyString(mod.displayName)) {
      if (names.has(mod.displayName)) errors.push(finding(repo, "manifest/duplicate-name", "error", rule.file, `${where}: duplicate displayName`));
      names.add(mod.displayName);
    }
  });

  const modules = manifest.modules.filter((m) => m && typeof m === "object");
  facts.modules = modules.map((m) => ({ id: m.id, displayName: m.displayName, repoAlias: m.repoAlias, status: m.status, version: m.version, source: m.source, verifiedAt: m.verifiedAt }));

  if (rule.docs) {
    const docText = readText(root, rule.docs);
    if (docText === null) {
      errors.push(finding(repo, "doc/module-map-missing", "error", rule.docs, "module map doc is missing"));
    } else {
      if (!docText.includes("modules.manifest.json")) {
        errors.push(finding(repo, "doc/module-map-pointer", "error", rule.docs, "module map must point to modules.manifest.json as the source of truth"));
      }
      for (const mod of modules) {
        if (nonEmptyString(mod.id) && !docText.includes(mod.id)) {
          errors.push(finding(repo, "doc/module-map-missing-module", "error", rule.docs, `missing module id "${mod.id}"`));
        }
        if (nonEmptyString(mod.displayName) && !docText.includes(mod.displayName)) {
          errors.push(finding(repo, "doc/module-map-missing-module", "error", rule.docs, `missing module name "${mod.displayName}"`));
        }
      }
      const rows = parseModuleTable(docText);
      for (const mod of modules) {
        const row = rows.get(mod.id);
        if (!row) {
          errors.push(finding(repo, "doc/module-table-missing-row", "error", rule.docs, `module table has no row for "${mod.id}"`));
          continue;
        }
        const expectedVersion = mod.version === null ? "unknown" : String(mod.version);
        if (row.version !== expectedVersion) {
          errors.push(finding(repo, "doc/module-table-version", "error", rule.docs, `module table row "${mod.id}" says ${row.version}, manifest says ${expectedVersion}`));
        }
        if (row.status !== mod.status) {
          errors.push(finding(repo, "doc/module-table-status", "error", rule.docs, `module table row "${mod.id}" says status ${row.status}, manifest says ${mod.status}`));
        }
        if (row.repoAlias !== mod.repoAlias) {
          errors.push(finding(repo, "doc/module-table-alias", "error", rule.docs, `module table row "${mod.id}" says alias ${row.repoAlias}, manifest says ${mod.repoAlias}`));
        }
      }
    }
  }

  if (rule.releases) {
    const releasesText = readText(root, rule.releases);
    if (releasesText === null) {
      errors.push(finding(repo, "doc/releases-missing", "error", rule.releases, "release-train doc is missing"));
    } else {
      if (!releasesText.includes("docs/compatibility/README.md")) {
        errors.push(finding(repo, "doc/releases-pointer", "error", rule.releases, "release-train doc must point to docs/compatibility/README.md"));
      }
      if (!releasesText.includes("modules.manifest.json")) {
        errors.push(finding(repo, "doc/releases-pointer", "error", rule.releases, "release-train doc must explain how module versions are recorded in modules.manifest.json"));
      }
    }
  }

  if (rule.compatGlob) {
    const compatFile = latestGlobFile(root, rule.compatGlob);
    if (!compatFile) {
      errors.push(finding(repo, "manifest/compat-missing", "error", rule.compatGlob, "no compatibility manifest found"));
    } else {
      const compat = readJson(root, compatFile);
      if (!compat.ok) {
        errors.push(finding(repo, "manifest/compat-unreadable", "error", compatFile, compat.error));
      } else {
        const data = compat.value;
        if (data?.schema !== "dirgha.compatibility.v1") {
          errors.push(finding(repo, "manifest/compat-schema", "error", compatFile, `schema must be "dirgha.compatibility.v1", got ${JSON.stringify(data?.schema)}`));
        }
        if (data?.dirgha?.version !== canonical) {
          errors.push(finding(repo, "manifest/compat-version", "error", compatFile, `dirgha.version is ${data?.dirgha?.version}, canonical is ${canonical}`));
        }
        const moduleRepos = config.moduleRepos ?? {};
        for (const mod of modules) {
          const productKey = moduleRepos[mod.id];
          if (!productKey) continue;
          const productVersion = data?.products?.[productKey]?.packageVersion;
          if (productVersion && mod.version !== productVersion) {
            errors.push(finding(repo, "manifest/compat-product-drift", "error", compatFile, `products.${productKey}.packageVersion is ${productVersion}, modules.manifest.json ${mod.id} is ${mod.version}`));
          }
        }
        facts.compatManifest = { file: compatFile, dirgha: data?.dirgha?.version, products: data?.products ?? {} };
      }
    }
  }
}

function checkPackageName(root, repo, rule, errors) {
  if (rule.file.endsWith(".toml")) {
    const text = readText(root, rule.file);
    if (text === null) {
      errors.push(finding(repo, "manifest/unreadable", "error", rule.file, "file not found"));
      return;
    }
    const actual = matchPattern(text, "^name\\s*=\\s*\"([^\"]+)\"", "m");
    if (actual !== rule.expected) {
      errors.push(finding(repo, "naming/package-name", "error", rule.file, `name is ${JSON.stringify(actual)}, expected "${rule.expected}"`));
    }
    return;
  }
  const parsed = readJson(root, rule.file);
  if (!parsed.ok) {
    errors.push(finding(repo, "manifest/unreadable", "error", rule.file, parsed.error));
    return;
  }
  if (parsed.value?.name !== rule.expected) {
    errors.push(finding(repo, "naming/package-name", "error", rule.file, `name is ${JSON.stringify(parsed.value?.name)}, expected "${rule.expected}"`));
  }
}

function checkNamingRegex(root, repo, rule, errors) {
  const text = readText(root, rule.file);
  if (text === null) {
    errors.push(finding(repo, "naming/unreadable", "error", rule.file, "file not found"));
    return;
  }
  const actual = matchPattern(text, rule.pattern, rule.flags);
  if (actual !== rule.expected) {
    errors.push(finding(repo, "naming/regex", "error", rule.file, `${rule.label ?? "value"} is ${JSON.stringify(actual)}, expected "${rule.expected}"`));
  }
}

function checkYamlKeys(root, repo, rule, errors) {
  const text = readText(root, rule.file);
  if (text === null) {
    errors.push(finding(repo, "manifest/unreadable", "error", rule.file, "file not found"));
    return;
  }
  for (const key of rule.required ?? []) {
    if (!new RegExp(`^${escapeRegExp(key)}:`, "m").test(text)) {
      errors.push(finding(repo, "manifest/missing-key", "error", rule.file, `required key "${key}" is missing`));
    }
  }
  for (const [key, expected] of Object.entries(rule.expect ?? {})) {
    const actual = matchPattern(text, `^${escapeRegExp(key)}:\\s*"?([^"\\n#]+)"?`, "m");
    if (actual === null || actual.trim() !== expected) {
      errors.push(finding(repo, "manifest/value", "error", rule.file, `${key} is ${JSON.stringify(actual?.trim() ?? null)}, expected "${expected}"`));
    }
  }
}

function checkYamlCounts(root, repo, rule, errors) {
  const text = readText(root, rule.file);
  if (text === null) {
    errors.push(finding(repo, "manifest/unreadable", "error", rule.file, "file not found"));
    return;
  }
  for (const check of rule.checks ?? []) {
    const declared = matchPattern(text, `^${escapeRegExp(check.key)}:\\s*([0-9]+)`, "m");
    if (declared === null) {
      errors.push(finding(repo, "manifest/missing-key", "error", rule.file, `required count key "${check.key}" is missing`));
      continue;
    }
    let actual = null;
    if (check.glob) {
      actual = expandGlob(root, check.glob).length;
    } else if (check.file) {
      const parsed = readJson(root, check.file);
      if (!parsed.ok) {
        errors.push(finding(repo, "manifest/unreadable", "error", check.file, parsed.error));
        continue;
      }
      const value = getPointer(parsed.value, check.pointer);
      if (Array.isArray(value)) actual = value.length;
      else if (typeof value === "number") actual = value;
      else if (value && typeof value === "object") actual = Object.keys(value).length;
    }
    if (actual === null) {
      errors.push(finding(repo, "manifest/count-unreadable", "error", check.file ?? check.glob, `${check.key}: count source is unreadable`));
    } else if (String(actual) !== declared) {
      errors.push(finding(repo, "manifest/count-drift", "error", rule.file, `${check.key} is ${declared}, ${check.file ?? check.glob} has ${actual}`));
    }
  }
}

function checkWorkflowNames(root, repo, rule, errors) {
  const files = expandGlob(root, rule.glob ?? ".github/workflows/*.yml")
    .concat(expandGlob(root, (rule.glob ?? ".github/workflows/*.yml").replace(/\.yml$/, ".yaml")));
  const allow = new Set(rule.allow ?? []);
  const re = rule.pattern ? new RegExp(rule.pattern) : null;
  for (const file of files) {
    const base = path.posix.basename(file);
    if (allow.has(base)) continue;
    if (re && !re.test(base)) {
      errors.push(finding(repo, "naming/workflow-name", "error", file, `workflow file "${base}" does not match ${rule.pattern}`));
    }
  }
}

function checkForbidden(root, repo, rule, category, errors, warnings, today) {
  const files = [];
  for (const glob of rule.files ?? []) {
    for (const file of expandGlob(root, glob)) {
      if (!files.includes(file)) files.push(file);
    }
  }
  const re = new RegExp(rule.pattern, rule.flags ?? "");
  const allow = rule.allow ?? [];
  const usedAllow = new Map();
  for (const file of files) {
    const text = readText(root, file);
    if (text === null) continue;
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      re.lastIndex = 0;
      if (!re.test(line)) return;
      re.lastIndex = 0;
      const allowIndex = allow.findIndex((entry) => {
        if (entry.file !== "*" && entry.file !== file) return false;
        if (entry.contains && !line.includes(entry.contains)) return false;
        return true;
      });
      if (allowIndex !== -1) {
        const entry = allow[allowIndex];
        const record = usedAllow.get(allowIndex) ?? { count: 0, first: { file, line: index + 1 } };
        record.count += 1;
        usedAllow.set(allowIndex, record);
        if (entry.expires && today && today > entry.expires) {
          errors.push(finding(repo, `${category}/allowlist-expired`, "error", file, `line ${index + 1}: allowlist entry expired on ${entry.expires} (${entry.reason ?? "no reason"})`));
        }
        return;
      }
      errors.push(finding(repo, `${category}/${rule.id ?? "forbidden"}`, "error", file, `line ${index + 1}: ${rule.message ?? "forbidden pattern"} — ${line.trim().slice(0, 140)}`));
    });
  }
  allow.forEach((entry, i) => {
    const record = usedAllow.get(i);
    if (!record) {
      warnings.push(finding(repo, `${category}/allowlist-stale`, "warning", entry.file ?? "*", `allowlist entry no longer matches anything: ${entry.contains ?? entry.reason ?? `#${i}`} — remove it`));
      return;
    }
    if (entry.expires && today && today > entry.expires) return;
    warnings.push(finding(repo, `${category}/baselined`, "warning", record.first.file, `${record.count} line(s) baselined from line ${record.first.line} — ${entry.reason ?? "allowlisted"}${entry.expires ? ` (expires ${entry.expires})` : ""}`));
  });
}

function checkDocRule(root, repo, rule, ctx, errors, warnings, facts) {
  const { canonical, modules, today } = ctx;
  if (rule.kind === "exists") {
    for (const file of rule.files ?? []) {
      const text = readText(root, file);
      if (text === null || text.trim().length === 0) {
        errors.push(finding(repo, "doc/missing", "error", file, "required doc pointer is missing or empty"));
      }
    }
    return;
  }
  if (rule.kind === "file-versioned") {
    const file = rule.pattern.replace("{version}", canonical);
    if (readText(root, file) === null) {
      errors.push(finding(repo, "doc/versioned-file-missing", "error", file, `expected file for version ${canonical} is missing`));
    }
    return;
  }
  if (rule.kind === "version-claim") {
    const text = readText(root, rule.file);
    if (text === null) {
      errors.push(finding(repo, "doc/missing", "error", rule.file, "doc file is missing"));
      return;
    }
    const actual = matchPattern(text, rule.pattern, rule.flags);
    if (actual === null) {
      errors.push(finding(repo, "doc/version-claim-missing", "error", rule.file, `version claim pattern did not match: ${rule.label ?? rule.pattern}`));
      return;
    }
    let expected;
    if (rule.expected === "canonical") expected = canonical;
    else if (typeof rule.expected === "string" && rule.expected.startsWith("module:")) {
      const id = rule.expected.slice("module:".length);
      const mod = (modules ?? []).find((m) => m.id === id);
      expected = mod ? mod.version : null;
      if (expected === null || expected === undefined) {
        warnings.push(finding(repo, "doc/version-claim-skipped", "warning", rule.file, `module "${id}" has no recorded version`));
        return;
      }
    } else expected = rule.expected;
    if (actual === expected) {
      for (const entry of rule.allow ?? []) {
        warnings.push(finding(repo, "doc/allowlist-stale", "warning", rule.file, `allowlist entry no longer needed: ${entry.contains ?? entry.reason ?? "baselined claim"} — remove it`));
      }
      return;
    }
    if (actual !== expected) {
      const line = firstMatchLine(text, rule.pattern, rule.flags) ?? "";
      const allow = (rule.allow ?? []).find((entry) => !entry.contains || line.includes(entry.contains));
      if (allow) {
        if (allow.expires && today && today > allow.expires) {
          errors.push(finding(repo, "doc/allowlist-expired", "error", rule.file, `version claim ${actual} ≠ ${expected}: allowlist entry expired on ${allow.expires} (${allow.reason ?? "no reason"})`));
        } else {
          warnings.push(finding(repo, "doc/baselined", "warning", rule.file, `version claim ${actual} ≠ ${expected}: baselined — ${allow.reason ?? "allowlisted"}${allow.expires ? ` (expires ${allow.expires})` : ""}`));
        }
      } else {
        errors.push(finding(repo, "doc/version-claim-drift", "error", rule.file, `${rule.label ?? "version claim"} is ${actual}, expected ${expected}`));
      }
    }
    return;
  }
  if (rule.kind === "forbidden") {
    checkForbidden(root, repo, rule, "doc", errors, warnings, today);
    return;
  }
  errors.push(finding(repo, "config/unknown-doc-rule", "error", "config", `unknown doc rule kind "${rule.kind}"`));
}

export function checkRepo({ root, name, config, today }) {
  const errors = [];
  const warnings = [];
  const facts = { repo: name, root };
  const repoConfig = config.repos?.[name];
  if (!repoConfig) {
    errors.push(finding(name, "config/unknown-repo", "error", "config", `repository "${name}" is not in config/repos.json`));
    return { repo: name, ok: false, errors, warnings, facts };
  }
  facts.repo = repoConfig.repo ?? name;
  facts.product = repoConfig.product ?? name;
  facts.package = repoConfig.package ?? null;
  facts.visibility = repoConfig.visibility ?? "public";

  const canonicalResult = extractCanonical(root, repoConfig.canonical);
  if (!canonicalResult.ok) {
    errors.push(finding(name, "version/canonical-unreadable", "error", repoConfig.canonical?.file ?? "config", canonicalResult.error));
    return { repo: name, ok: false, errors, warnings, facts };
  }
  const canonical = canonicalResult.value;
  facts.canonical = canonical;
  facts.canonicalFile = canonicalResult.file;

  checkVersionSources(root, name, repoConfig, canonical, errors, warnings, facts);
  checkChangelog(root, name, repoConfig, canonical, errors, warnings, facts);

  for (const rule of repoConfig.manifests ?? []) {
    if (rule.kind === "modules-manifest") {
      checkModulesManifest(root, name, rule, config, canonical, errors, warnings, facts);
    } else if (rule.kind === "package-name") {
      checkPackageName(root, name, rule, errors);
    } else if (rule.kind === "yaml-keys") {
      checkYamlKeys(root, name, rule, errors);
    } else if (rule.kind === "yaml-counts") {
      checkYamlCounts(root, name, rule, errors);
    } else {
      errors.push(finding(name, "config/unknown-manifest-rule", "error", "config", `unknown manifest rule kind "${rule.kind}"`));
    }
  }

  for (const rule of repoConfig.naming ?? []) {
    if (rule.kind === "package-name") {
      checkPackageName(root, name, rule, errors);
    } else if (rule.kind === "workflow-names") {
      checkWorkflowNames(root, name, rule, errors);
    } else if (rule.kind === "forbidden") {
      checkForbidden(root, name, rule, "naming", errors, warnings, today);
    } else if (rule.kind === "regex") {
      checkNamingRegex(root, name, rule, errors);
    } else {
      errors.push(finding(name, "config/unknown-naming-rule", "error", "config", `unknown naming rule kind "${rule.kind}"`));
    }
  }

  const ctx = { canonical, modules: facts.modules ?? [], today };
  for (const rule of repoConfig.docs ?? []) {
    checkDocRule(root, name, rule, ctx, errors, warnings, facts);
  }

  facts.evidence = [];
  for (const rel of repoConfig.evidence ?? []) {
    const abs = path.join(root, rel);
    try {
      const stat = fs.statSync(abs);
      if (stat.isDirectory()) {
        const entries = fs.readdirSync(abs).filter((n) => !n.startsWith("."));
        facts.evidence.push({ file: rel, dir: true, entries: entries.length });
      } else {
        facts.evidence.push({ file: rel, bytes: stat.size });
      }
    } catch {
      /* evidence pointer absent: not a gate failure, the Truth Sheet lists what exists */
    }
  }

  return { repo: name, ok: errors.length === 0, errors, warnings, facts };
}

export function parseManifestProducts(root, file) {
  const text = readText(root, file);
  if (text === null) return null;
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^products:\s*$/.test(line));
  if (start === -1) return null;
  const products = {};
  let current = null;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\S/.test(line)) break;
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const indent = line.match(/^ */)[0].length;
    if (indent === 2) {
      const m = /^\s{2}([a-z_]+):\s*(.*)$/.exec(line);
      if (!m) continue;
      const [, key, rest] = m;
      products[key] = { version: null, tag: null };
      current = key;
      if (rest.startsWith("{")) {
        const version = /version:\s*"([^"]+)"/.exec(rest);
        const tag = /tag:\s*"([^"]+)"/.exec(rest);
        if (version) products[key].version = version[1];
        if (tag) products[key].tag = tag[1];
        current = null;
      }
    } else if (indent > 2 && current) {
      const version = /^\s+version:\s*"?([^"#\s]+)"?/.exec(line);
      const tag = /^\s+tag:\s*"?([^"#\s]+)"?/.exec(line);
      if (version) products[current].version = version[1];
      if (tag) products[current].tag = tag[1];
    }
  }
  return products;
}

function checkCrossRepo(workspace, config, results, today) {
  const findings = [];
  const byRepo = new Map(results.map((r) => [r.repo, r]));
  const canonicalOf = (repo) => {
    const r = byRepo.get(repo);
    return r && r.facts?.canonical ? r.facts.canonical : null;
  };
  const add = (rule, severity, file, message) => findings.push(finding("cross-repo", rule, severity, file, message));

  const dirgha = byRepo.get("dirgha");
  const moduleRepos = config.moduleRepos ?? {};
  if (dirgha?.facts?.modules) {
    for (const mod of dirgha.facts.modules) {
      const sibling = moduleRepos[mod.id];
      if (!sibling) continue;
      const siblingVersion = canonicalOf(sibling);
      if (!siblingVersion) continue;
      if (mod.version !== siblingVersion) {
        add("cross-repo/module-version-drift", "error", "dirgha/modules.manifest.json", `module ${mod.id} records ${mod.version ?? "null"}, ${sibling} is ${siblingVersion}`);
      }
    }
  }
  if (dirgha?.facts?.compatManifest) {
    const compat = dirgha.facts.compatManifest;
    for (const [product, productData] of Object.entries(compat.products ?? {})) {
      const recorded = productData?.packageVersion;
      if (!recorded || !config.repos?.[product]) continue;
      const siblingVersion = canonicalOf(product);
      if (!siblingVersion) {
        add("cross-repo/sibling-missing", "warning", `dirgha/${compat.file}`, `products.${product}.packageVersion is ${recorded}, but ${product} is not checked out`);
        continue;
      }
      if (recorded !== siblingVersion) {
        add("cross-repo/compat-drift", "error", `dirgha/${compat.file}`, `products.${product}.packageVersion is ${recorded}, ${product} is ${siblingVersion}`);
      }
    }
  }

  const bench = byRepo.get("oversight-bench");
  const benchConfig = config.repos?.["oversight-bench"];
  if (bench && benchConfig?.manifestFile) {
    const products = parseManifestProducts(workspace, path.posix.join("oversight-bench", benchConfig.manifestFile));
    if (products === null || Object.keys(products).length === 0) {
      add("cross-repo/bench-products-unreadable", "error", `oversight-bench/${benchConfig.manifestFile}`, "products block is missing or parsed to zero entries");
    } else {
      const map = { dirgha: "dirgha", arniko: "arniko", lokahi: "lokahi", abundance: "abundance", savvy: "savvy", machine_mail: "machine-mail", hetu: "Hetu", science: "science" };
      for (const [key, repo] of Object.entries(map)) {
        const recorded = products[key]?.version;
        if (!recorded || !config.repos?.[repo]) continue;
        const siblingVersion = canonicalOf(repo);
        if (!siblingVersion) {
          add("cross-repo/sibling-missing", "warning", `oversight-bench/${benchConfig.manifestFile}`, `products.${key}.version is ${recorded}, but ${repo} is not checked out`);
          continue;
        }
        if (recorded !== siblingVersion) {
          add("cross-repo/bench-product-drift", "error", `oversight-bench/${benchConfig.manifestFile}`, `products.${key}.version is ${recorded}, ${repo} is ${siblingVersion}`);
        }
      }
    }
  }
  return findings;
}

export function checkWorkspace({ workspace, config, today, repos }) {
  const names = repos ?? Object.keys(config.repos ?? {});
  const results = [];
  const missing = [];
  for (const name of names) {
    const root = path.join(workspace, name);
    if (!fs.existsSync(root)) {
      missing.push(name);
      continue;
    }
    results.push(checkRepo({ root, name, config, today }));
  }
  const crossRepo = checkCrossRepo(workspace, config, results, today);
  const errors = results.flatMap((r) => r.errors).concat(crossRepo.filter((f) => f.severity === "error"));
  const warnings = results.flatMap((r) => r.warnings).concat(crossRepo.filter((f) => f.severity === "warning"));
  return {
    scope: "workspace",
    ok: errors.length === 0,
    repos: results,
    missing,
    crossRepo,
    errors,
    warnings,
  };
}

export function validateConfig(config) {
  const errors = [];
  if (!config || typeof config !== "object") return ["config must be an object"];
  if (config.schema !== "dirgha.drift-gate.v1") errors.push(`schema must be "dirgha.drift-gate.v1"`);
  if (!config.repos || typeof config.repos !== "object") {
    errors.push("repos must be an object");
    return errors;
  }
  for (const [name, repo] of Object.entries(config.repos)) {
    const where = `repos.${name}`;
    if (!repo.repo) errors.push(`${where}.repo is required`);
    if (!repo.canonical || !["json", "regex"].includes(repo.canonical.kind)) errors.push(`${where}.canonical must be json or regex`);
    for (const source of repo.versionSources ?? []) {
      if (!source.id) errors.push(`${where}.versionSources: id is required`);
      if (!SOURCE_KINDS.has(source.kind)) errors.push(`${where}.versionSources.${source.id}: unknown kind "${source.kind}"`);
      if (!source.file) errors.push(`${where}.versionSources.${source.id}: file is required`);
    }
    for (const rule of repo.manifests ?? []) {
      if (!MANIFEST_KINDS.has(rule.kind)) errors.push(`${where}.manifests: unknown kind "${rule.kind}"`);
    }
    for (const rule of repo.naming ?? []) {
      if (!NAMING_KINDS.has(rule.kind)) errors.push(`${where}.naming: unknown kind "${rule.kind}"`);
    }
    for (const rule of repo.docs ?? []) {
      if (!DOC_KINDS.has(rule.kind)) errors.push(`${where}.docs: unknown kind "${rule.kind}"`);
    }
  }
  return errors;
}

export function loadConfig(configPath = DEFAULT_CONFIG) {
  const text = fs.readFileSync(configPath, "utf8");
  const config = JSON.parse(text);
  const errors = validateConfig(config);
  if (errors.length) throw new Error(`invalid config ${configPath}:\n- ${errors.join("\n- ")}`);
  return config;
}

export function renderSummary(result) {
  const lines = [];
  if (result.scope === "workspace") {
    lines.push("## Drift gate — workspace");
    lines.push("");
    lines.push("| Repo | Version | Gate | Errors | Warnings |");
    lines.push("|---|---|---|---|---|");
    for (const r of result.repos) {
      lines.push(`| ${r.repo} | ${r.facts?.canonical ?? "?"} | ${r.ok ? "pass" : "FAIL"} | ${r.errors.length} | ${r.warnings.length} |`);
    }
    for (const name of result.missing ?? []) lines.push(`| ${name} | — | not checked out | — | — |`);
    lines.push("");
    lines.push(`Cross-repo findings: ${result.crossRepo.length}`);
  } else {
    lines.push(`## Drift gate — ${result.repo} ${result.ok ? "pass" : "FAIL"}`);
    lines.push("");
    lines.push(`- Canonical version: ${result.facts?.canonical ?? "?"} (${result.facts?.canonicalFile ?? "?"})`);
    lines.push(`- Errors: ${result.errors.length}; warnings: ${result.warnings.length}`);
  }
  const all = [...(result.errors ?? []), ...(result.warnings ?? [])];
  if (all.length) {
    lines.push("");
    lines.push("| Severity | Rule | File | Message |");
    lines.push("|---|---|---|---|");
    for (const f of all) {
      lines.push(`| ${f.severity} | ${f.rule} | ${f.file} | ${String(f.message).replace(/\|/g, "\\|")} |`);
    }
  }
  return `${lines.join("\n")}\n`;
}

function parseArgs(argv) {
  const opts = { repo: null, name: null, workspace: null, config: DEFAULT_CONFIG, json: false, summary: false, today: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--repo") opts.repo = path.resolve(argv[++i] ?? "");
    else if (arg === "--name") opts.name = argv[++i] ?? null;
    else if (arg === "--workspace") opts.workspace = path.resolve(argv[++i] ?? "");
    else if (arg === "--config") opts.config = path.resolve(argv[++i] ?? "");
    else if (arg === "--json") opts.json = true;
    else if (arg === "--summary") opts.summary = true;
    else if (arg === "--today") opts.today = argv[++i] ?? null;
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
  if (opts.help) {
    console.log("usage: node scripts/drift-gate.mjs --repo <dir> --name <repo> [--config <path>] [--json] [--summary] [--today YYYY-MM-DD]");
    console.log("       node scripts/drift-gate.mjs --workspace <dir> [--config <path>] [--json] [--summary] [--today YYYY-MM-DD]");
    process.exit(0);
  }
  let config;
  try {
    config = loadConfig(opts.config);
  } catch (err) {
    console.error(`drift-gate: ${err.message}`);
    process.exit(2);
  }
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  let result;
  if (opts.workspace) {
    result = checkWorkspace({ workspace: opts.workspace, config, today });
  } else if (opts.repo && opts.name) {
    result = checkRepo({ root: opts.repo, name: opts.name, config, today });
    result.scope = "repo";
  } else {
    console.error("drift-gate: pass --repo <dir> --name <repo> or --workspace <dir>");
    process.exit(2);
  }
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (opts.summary) {
    process.stdout.write(renderSummary(result));
  } else {
    const label = result.scope === "workspace" ? `workspace (${result.repos.length} repos)` : result.repo;
    console.log(`drift-gate ${label}: ${result.ok ? "ok" : "FAILED"} — ${result.errors.length} error(s), ${result.warnings.length} warning(s)`);
    for (const f of result.errors) console.log(`  error   ${f.repo} ${f.rule} ${f.file}: ${f.message}`);
    for (const f of result.warnings) console.log(`  warning ${f.repo} ${f.rule} ${f.file}: ${f.message}`);
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
