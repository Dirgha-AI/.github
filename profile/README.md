<div align="center">
  <img src="../assets/dirgha_banner.png" alt="Dirgha AI — Security, payment, and control harness for autonomous agents and robots" width="100%">

  <h1>Dirgha AI</h1>

  <p><strong>Security, payment, and control harness for autonomous agents and robots.</strong></p>
</div>

Agents and robots now write production code, run shell commands, move actuators, and initiate payments. Dirgha puts a human-authored boundary in front of each action: rules are checked before anything runs, code is verified before release, and every agent gets a budgeted wallet with a signed record of what it spent.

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
| [`Dirgha-AI/ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) | Design-time safety manifests (`v0.1.1`) | MIT | AI Impact Assessment (`AIA v1.1`) schema that compiles human reviews directly into Lokahi runtime policies. |
| [`Dirgha-AI/synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) | Research & charter (`v0.1.0`) | MIT | Manifesto, essays, *Kinetic Ahimsa* robotics safety framing, and evaluation benchmark for human-accountable autonomy. |
| [`Dirgha-AI/Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) | Architecture archive | Apache-2.0 | Long-horizon sovereign AI OS essays, physical-AI architecture notes, and historical planning archive. |

---

## Scope & Compliance Roadmap

What works today:

- **Shipped open source:** Local agent runtime, loopback gateway, host-scoped Noise XX execution, Lokahi MCP & VLA policy gate (`754` passing tests), Arniko verification scanner, and Abundance smart-contract & policy stack (`73` passing Foundry tests across 7 suites).

Compliance & Audit Roadmap — each item is scheduled work, not yet obtained:

| Item | Status | Next milestone |
|---|---|---|
| **SOC 2 Type I & II** | Roadmap — scheduled post-pilot | Agree the control scope with a design partner, then appoint an auditor. |
| **ISO 27001** | Roadmap | Complete a gap assessment and set the certification boundary. |
| **Independent Penetration Test** | Roadmap | Scope an engagement across the runtime, policy engine, and on-prem console. |
| **External Smart-Contract Audit** | Pre-mainnet roadmap gate | Commission an independent review before holding production mainnet funds. |

The same status is published in the [DPA](https://dirgha.ai/dpa). A hosted trial and workspace Console are available at [dirgha.ai/app](https://dirgha.ai/app) (see [Pricing](https://dirgha.ai/pricing)); physical-robot hardware certification is not offered. Abundance is non-custodial open-source software, never a licensed bank.

---

## About & Contact

*Dirgha* (दीर्घा) means *long* or *lasting* — open infrastructure built to outlast any single vendor or cloud proxy.

Founded by **Salik Shah**, a self-taught systems builder (15+ years shipping software) and founder of *Mithila Review*.

- **Website & Documentation:** [dirgha.ai](https://dirgha.ai) · [dirgha.ai/docs](https://dirgha.ai/docs)
- **All inquiries, pilots, grants & security disclosures:** [`hello@dirgha.ai`](mailto:hello@dirgha.ai) *(include `SECURITY` in the subject line for vulnerability reports; 24-hour business-day acknowledgement)*
