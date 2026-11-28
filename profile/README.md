<p align="center">
  <img src="../assets/dirgha_banner.png" alt="Dirgha AI — Security Harness and Payment Rail for AI, Agents, and Robots" width="100%">
</p>

# Dirgha AI

**Open, local-first security harnesses and payment rails for AI, autonomous agents, and robots.**

AI agents can now write production code, run shell commands, operate robots, and initiate payments — mostly without hard boundaries or verifiable records. Dirgha AI builds the open infrastructure that sits between an AI model's proposal and real-world execution: checking every action against human-authored rules before it runs, verifying code before it ships, and capping autonomous spend with offline-verifiable traces.

Everything runs on hardware you own — from a solo developer's laptop (using your own API keys, OpenRouter free models, or offline Ollama) to an enterprise VPC or robotics simulator — under permissive open-source licenses with no telemetry and no mandatory cloud proxy.

---

## Why Dirgha Exists

Teams running autonomous coding tools, MCP servers, and robot controllers face three practical engineering problems:

- **Prompt guardrails are easy to bypass.** Safety instructions inside the prompt window can be overridden by indirect prompt injection or hallucinated arguments. Dirgha checks human-authored JSON rules outside the model and fails closed whenever a manifest is unsigned or an approval window expires.
- **Static scanners create noisy backlogs and silent gaps.** Many tools flood teams with unreachable alerts and return exit zero even when a scanner binary failed to run. Arniko traces 13-language call graphs, tests supported bugs inside Docker containers, and lists scanner coverage explicitly.
- **Unconstrained wallet keys create financial risk.** Agents paying for compute, APIs, or contracted tasks need hard per-transaction and daily spending caps enforced in smart contracts and dual-signature escrow rather than in prompt text.

---

## The Dirgha Suite

Each repository is standalone and ships its own `docs/` alongside the code. Use one layer or the full stack.

| Repository | Role | Version | License | What it does |
|---|---|---|---|---|
| [`Dirgha-AI/dirgha`](https://github.com/Dirgha-AI/dirgha) | **Runtime & Gateway** | `v2.0.3` | Apache-2.0 | Local coding agent (`@dirgha/code`), loopback gateway for Claude Code / Codex / OpenCode / Gemini, host-scoped execution (`hostd` + Noise XX dial-out transport), Tauri desktop app, and MuJoCo robotics harness. |
| [`Dirgha-AI/arniko`](https://github.com/Dirgha-AI/arniko) | **Code & Supply-Chain Security** | `v0.2.1` | Apache-2.0 OR MPL-2.0 | Pre-release scanner with 449 native IaC checks, 13-language call-graph reachability, sandboxed proof-by-execution, CycloneDX/SPDX SBOM, and signed CSAF 2.0 VEX. |
| [`Dirgha-AI/lokahi`](https://github.com/Dirgha-AI/lokahi) | **Deterministic Policy Engine** | `v1.3.1` | Apache-2.0 | Fail-closed runtime policy gate (`pip install lokahi`) for MCP tool calls and Vision-Language-Action (VLA) robot chunks, writing RFC 8785 Ed25519 hash-chained traces that verify offline. |
| [`Dirgha-AI/abundance`](https://github.com/Dirgha-AI/abundance) | **Spend Authority & Payment Rail** | `v0.1.1` *(Preview)* | Apache-2.0 | Non-custodial agent spend bounds, Base/EVM `x402` V2 metering, on-chain EIP-712 dual-signature escrow, 2-of-3 Safe + Zodiac Roles, AP2 mandates, and Lightning/Strike settlement. |

---

## AI Safety, Civic Standards & Long-Horizon Research

Our engineering rests on two principles: **ahimsa** (non-harm — when in doubt, the machine does not act) and **lōkahi** (unity — no single model or party authorizes irreversible actions alone).

| Repository | Focus | License | What lives here |
|---|---|---|---|
| [`Dirgha-AI/ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) | Design-time safety manifests (`v0.1.1`) | Apache-2.0 | AI Impact Assessment (`AIA v1.1`) schema that compiles human reviews directly into LOKAHI runtime policies. |
| [`Dirgha-AI/synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) | Research & charter (`v0.1.0`) | Apache-2.0 | Manifesto, essays, *Kinetic Ahimsa* robotics safety framing, and evaluation benchmark for human-accountable autonomy. |
| [`Dirgha-AI/Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) | Architecture archive | Apache-2.0 | Long-horizon sovereign AI OS essays, physical-AI architecture notes, and historical planning archive. |

---

## Honest Scope

We publish what works today alongside what is not finished yet:

- **Shipped open source:** Local agent runtime, loopback gateway, host-scoped Noise XX execution, LOKAHI MCP & VLA policy gate (`754` passing tests), Arniko verification scanner, and Abundance smart-contract & policy stack (`73` passing Foundry tests across 7 suites).
- **Not claimed today:** No SOC 2 Type II, ISO 27001, third-party penetration test, external smart-contract audit, hosted multi-tenant SaaS, or physical-robot hardware certification yet. Abundance is non-custodial open-source software, never a licensed bank.

---

## About & Contact

*Dirgha* (दीर्घा) means *long* or *lasting* — open infrastructure built to outlast any single vendor or cloud proxy.

Founded by **Salik Shah**, a self-taught systems builder (15+ years shipping software) and founder of *Mithila Review*.

- **Website & Documentation:** [dirgha.ai](https://dirgha.ai) · [dirgha.ai/docs](https://dirgha.ai/docs)
- **All inquiries, pilots, grants & security disclosures:** [`hello@dirgha.ai`](mailto:hello@dirgha.ai) *(include `SECURITY` in the subject line for vulnerability reports; 24-hour business-day acknowledgement)*
