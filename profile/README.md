<div align="center">

![Dirgha AI Banner](../assets/dirgha_banner.jpg)

# Dirgha AI

**Open, local-first security harnesses and payment rails for AI, autonomous agents, and robots.**
Run autonomous software and physical-AI systems on hardware you own, governed by rules humans write, with offline-verifiable traces.

[dirgha.ai](https://dirgha.ai) · [Documentation](https://dirgha.ai/docs) · [Security & Threat Model](https://dirgha.ai/security) · [Benchmarks](https://dirgha.ai/arniko/benchmarks)

</div>

---

*Dirgha* (दीर्घ) means *long* or *lasting* — open infrastructure built to outlast any single vendor or cloud proxy.

Dirgha AI builds the control layer between an AI model's proposal and real-world execution across terminals, codebases, remote hosts, treasuries, and robotics simulators. Developers run the open-source stack free with their own model keys (OpenRouter, Anthropic, OpenAI, Gemini, free-tier models) or offline local models (Ollama, llama.cpp). Enterprises and labs run the same deterministic engine on developer workstations, CI runners, and self-hosted VPCs.

## 1. Core Software Suite

| Repository | Layer | Version | License | What it does |
|---|---|---|---|---|
| [`Dirgha-AI/dirgha`](https://github.com/Dirgha-AI/dirgha) | **Runtime, Gateway & Host Execution** | `v2.0.3` | Apache-2.0 | Local coding agent (`@dirgha/code`), loopback SSE gateway for Claude Code / Codex / OpenCode / Gemini, host-scoped execution (`hostd` + dial-out Noise XX transport), bundled Tauri desktop client, and MuJoCo robotics harness. |
| [`Dirgha-AI/arniko`](https://github.com/Dirgha-AI/arniko) | **Code & Supply-Chain Verification** | `v0.2.1` | Apache-2.0 OR MPL-2.0 | Pre-release scanner with 449 native IaC checks, 13-language call-graph reachability, sandboxed execution proofs, six schema-enforced finding states, CycloneDX/SPDX SBOM, and signed CSAF 2.0 VEX. |
| [`Dirgha-AI/lokahi`](https://github.com/Dirgha-AI/lokahi) | **Deterministic Policy Engine** | `v1.3.1` | Apache-2.0 | Fail-closed runtime policy firewall (`pip install lokahi`) for MCP tool calls and Vision-Language-Action (VLA) robot chunks. Ed25519 approval quorums, RFC 8785 canonical digests, and offline-verifiable traces. |
| [`Dirgha-AI/abundance`](https://github.com/Dirgha-AI/abundance) *(formerly `abundance-protocol`)* | **Spend Authority & Payment Rail** | `v0.1.1` *(Preview)* | Apache-2.0 | Non-custodial agent spend limits, Base/EVM `x402` V2 metering, EIP-712 dual-signature escrow, 2-of-3 Safe + Zodiac Roles, AP2 mandates, and Lightning/Strike settlement gated by Arniko and Cedar checks. *Not a licensed bank; external smart-contract audit pending.* |

### Web, Desktop & Mobile Surfaces

- **Web & Docs (`dirgha.ai`)**: Static documentation, verified benchmarks, ship-gate workflows, and threat model.
- **Desktop**: Bundled Tauri desktop client (`dirgha/desktop`) with JSON-RPC sidecar (`app_server`) and sandboxed artifact preview, alongside Rust/WebGPU desktop work (`opencode-rune`, MIT).
- **Mobile**: Responsive PWA design and native Android client (`abundance/android`).

---

## 2. AI Safety, Civic Standards & Physical AI Research

Alongside the core software suite, Dirgha AI maintains open specifications, safety tooling, and public-interest research built around two principles: **ahimsa** (non-harm: when in doubt, the machine does not act) and **lōkahi** (no single party or model authorizes irreversible actions alone).

| Repository | Focus | Version | License | What lives here |
|---|---|---|---|---|
| [`Dirgha-AI/ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) | **Design-Time Impact Manifests** | `v0.1.1` | Apache-2.0 | AI Impact Assessment (`AIA v1.1`) schema and compiler that turns human-authored safety reviews directly into enforceable LOKAHI runtime manifests. |
| [`Dirgha-AI/synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) | **Research & Charter** | `v0.1.0` | Apache-2.0 | Public manifesto, essays, *Kinetic Ahimsa* robotics safety framing, and two-stage evaluation benchmark for human-accountable autonomous systems. |
| [`Dirgha-AI/Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) | **Sovereign AI OS & Physical AI** | Archive / Roadmap | Apache-2.0 | Long-horizon architecture essays, sovereign compute notes, and historical vision archive. |

---

## 3. Architectural Principles & Honest Boundaries

- **A model cannot authorize itself.** Policy evaluation runs deterministically outside the LLM context window.
- **Silence means refusal.** Unreachable hosts, missing keys, and expired 45-second human approval windows fail closed.
- **Local-first key custody.** Host keys, signed manifests, and hash-chained traces remain on your infrastructure and verify offline with Dirgha disconnected.
- **Honest maturity disclosures.** Every repository documents what is verified today, what is preview, and what is not yet claimed (no SOC 2 Type II, ISO 27001, third-party penetration test, hosted multi-tenant SaaS, or physical-hardware certification today).

---

## 4. Founder & Deployment Path

**Founder:** **Salik Shah** — self-taught software engineer (15+ years shipping production systems and leading engineering teams) and founder/editor of *Mithila Review*. For ten years he wrote and published science fiction about machines in public life; now he builds their open safety infrastructure.

**How teams adopt Dirgha today:**
1. **Open Source Core (Free forever):** Clone or install locally (`@dirgha/code`, `pip install lokahi`, `@dirgha/arniko`) with your own model API keys or offline local models.
2. **Design Partner Pilots & Self-Hosted In-VPC:** Scoped engineering rollouts, Arniko discrepancy reviews, and sovereign in-VPC deployment bundles on customer-owned hardware or regional neoclouds.

---

## Contact

- **General, pilots, enterprise & grant collaborations:** [`hello@dirgha.ai`](mailto:hello@dirgha.ai)
- **Security vulnerability reports:** [`hello@dirgha.ai`](mailto:hello@dirgha.ai?subject=SECURITY) with `SECURITY` in the subject line (see [`SECURITY.md`](../SECURITY.md); 24-hour business-day acknowledgement)
- **Direct founder contact:** [`salik@dirgha.ai`](mailto:salik@dirgha.ai)
