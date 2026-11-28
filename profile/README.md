<div align="center">

![Dirgha AI Banner](../assets/dirgha_banner.jpg)

# Dirgha AI

**The open-source security harness and payment rail for AI, autonomous agents, and robots.**
Run AI agents across terminals, codebases, servers, and physical simulators inside deterministic rules — verify code before release, and cap autonomous spend.

[dirgha.ai](https://dirgha.ai) · [Documentation](https://dirgha.ai/docs) · [Security](https://dirgha.ai/security) · [Pricing](https://dirgha.ai/pricing)

</div>

---

Dirgha AI builds open-source infrastructure for developers and enterprise security teams operating autonomous AI agents and physical-AI systems. Solo developers run the local stack free under permissive open-source licenses with no proxy fee and no telemetry. Enterprises deploy the same deterministic rules, cryptographic receipts, and verification pipelines across developer workstations, CI, remote hosts, and VPCs.

## The Dirgha Suite

| Repository | Layer | Version | License | What it does |
|---|---|---|---|---|
| [`Dirgha-AI/dirgha`](https://github.com/Dirgha-AI/dirgha) | **Runtime, Gateway & Host Execution** | `v2.0.3` | Apache-2.0 | Local coding agent (`@dirgha/code`), loopback SSE gateway for Claude Code / Codex / OpenCode / Gemini, host-scoped execution (`hostd` + Noise XX dial-out transport), Tauri desktop app, and MuJoCo robotics evaluation harness. |
| [`Dirgha-AI/arniko`](https://github.com/Dirgha-AI/arniko) | **Code & Supply-Chain Security** | `v0.2.1` | Apache-2.0 OR MPL-2.0 | Pre-release security scanner with 449 native IaC checks, call-graph reachability, sandboxed execution verification, schema-enforced finding states, CycloneDX/SPDX SBOM, and signed CSAF 2.0 VEX. |
| [`Dirgha-AI/lokahi`](https://github.com/Dirgha-AI/lokahi) | **Deterministic Policy Engine** | `v1.3.1` | Apache-2.0 | Embedded fail-closed policy gate (`pip install lokahi`) for MCP tool calls and Vision-Language-Action (VLA) robot chunks. Ed25519 approval quorums, RFC 8785 canonical digests, and offline-verifiable hash-chained receipts. |
| [`Dirgha-AI/abundance-protocol`](https://github.com/Dirgha-AI/abundance-protocol) | **Spend & Payment Rail** *(Preview)* | `v0.1.0` | Apache-2.0 | Non-custodial spend bounds, `x402` per-call metering, ERC-4337 session budgets, and Web3 + fiat settlement rails gated by Arniko and LOKAHI checks. *Developer preview; smart-contract audit pending; not a licensed bank.* |
| [`Dirgha-AI/Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) | **Physical AI & OS Architecture** *(Roadmap)* | — | Apache-2.0 | Architecture, roadmap, and long-term vision for sovereign agentic computers and physical-AI safety conformance. |
| [`Dirgha-AI/ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) | **Impact Manifests** | `v0.1.1` | Apache-2.0 | Design-time AI impact assessment schema that compiles into enforceable LOKAHI runtime manifests. |
| [`Dirgha-AI/synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) | **Research & Charter** | `v0.1.0` | Apache-2.0 | Public manifesto, essays, and evaluation benchmark on human-accountable autonomous systems. |

### Web, Desktop & Mobile Surfaces

- **Web & Docs (`dirgha.ai`)**: Product documentation, verified benchmarks, security threat model, and enterprise deployment guides.
- **Desktop**: Bundled Tauri desktop client (`dirgha/desktop`) with sandboxed artifact preview and JSON-RPC sidecar (`app_server`), alongside Rust/WebGPU desktop work (`opencode-rune`, MIT).
- **Mobile**: Responsive PWA console design and Android preview work in the Abundance payment rail.

## Core Principles

- **A model cannot authorize itself.** Policy evaluation runs deterministically outside the model context.
- **Silence means refusal.** Expired approval windows, missing keys, and unreachable hosts fail closed.
- **Local-first key custody.** Host keys, signed manifests, and audit receipts stay on your infrastructure; receipts verify offline with Dirgha disconnected.
- **Open core, honest boundaries.** Every repository documents what is verified today, what is preview, and what requires external audit or OS-level isolation.

## Start Here

- **Website & Docs:** [dirgha.ai](https://dirgha.ai) · [dirgha.ai/docs](https://dirgha.ai/docs)
- **Install Dirgha CLI:** `npm install -g @dirgha/code`
- **Install LOKAHI Engine:** `pip install lokahi`
- **Security disclosures:** `hello@dirgha.ai` with `[SECURITY]` in the subject (see [`SECURITY.md`](../SECURITY.md))
- **Enterprise pilots & In-VPC evaluations:** `hello@dirgha.ai`
- **Direct founder contact:** `salik@dirgha.ai`
