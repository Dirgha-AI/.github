# Dirgha AI

**Security, control and payment infrastructure for enterprise agents and robots.**

Every agent action gets a rule, an owner, and a receipt.

[![Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](https://github.com/Dirgha-AI/dirgha/blob/main/LICENSE) [![npm @dirgha/code](https://img.shields.io/badge/npm-@dirgha%2Fcode-cb3837)](https://www.npmjs.com/package/@dirgha/code) [![PyPI dirgha-savvy](https://img.shields.io/badge/pypi-dirgha--savvy-3775a9)](https://pypi.org/project/dirgha-savvy/) [![DOI](https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25474892-1682d4)](https://doi.org/10.5281/zenodo.25474892)

## The problem

An agent with a shell, a browser and a wallet can delete a database, leak a key or pay the wrong invoice, and its own log is the only witness. Prompt rules do not bind it. Dirgha puts a deterministic boundary between intent and execution, and emits a cryptographic receipt that verifies on a machine with no network.

## Try it

```bash
npm install -g @dirgha/code
dirgha demo    # zero-key offline proof: 7 of 7 checks in about a second
dirgha doctor  # checks the CLI and local setup
```

The policy gate decides in **7.57 microseconds** at p50. Approvals bind to the exact action digest with a 45-second default window. Signed receipts verify offline in **149.78 microseconds**. Spend caps bound what an agent can pay. `@dirgha/code` has **30,000+ organic npm downloads** at $0 ad spend.

## How it works

```mermaid
flowchart LR
  A["Agent proposes an action"] --> G["Lokahi policy gate"]
  G -->|allow| E["Execute in sandbox"]
  G -->|confirm| H["Human approval, digest-bound"]
  H --> E
  G -->|refuse| R["Refusal logged"]
  E --> W["Receipt in hash-chained ledger"]
  W --> V["Hetu verifies offline"]
```

## Start here

| I want to... | Go to |
| --- | --- |
| Run a local-first coding agent with a policy gate | [dirgha](https://github.com/Dirgha-AI/dirgha) |
| Enforce fail-closed policy on tool calls and robot actions | [lokahi](https://github.com/Dirgha-AI/lokahi) |
| Verify action receipts offline | [Hetu](https://github.com/Dirgha-AI/Hetu) |
| Scan and verify SAST findings with evidence | [arniko](https://github.com/Dirgha-AI/arniko) |
| Bound what an agent can spend | [abundance](https://github.com/Dirgha-AI/abundance) |
| Record reproducible research and training runs | [science](https://github.com/Dirgha-AI/science) |

## Core infrastructure

Dirgha is one open-source system: the runtime calls the policy gate before every tool call, logs signed receipts to a hash-chained ledger, and verifies them offline.

**Dirgha (runtime)** at [github.com/Dirgha-AI/dirgha](https://github.com/Dirgha-AI/dirgha)

Local-first coding agent for terminal and desktop. One JSON-RPC contract across CLI, TUI, desktop, web, mobile and MCP; deterministic policy gate before every tool call; digest-bound approvals; sandboxed execution; spend caps; and `dirgha.receipt/v1` receipts over RFC 8785 canonical JSON, Ed25519, a hash chain and Merkle checkpoints. *Apache-2.0.*

**Lokahi (Dirgha Guard)** at [github.com/Dirgha-AI/lokahi](https://github.com/Dirgha-AI/lokahi)

Fail-closed policy gate. Fifteen rules, including Rule 14: silence resolves to refusal. Disjoint human-consent quorums, digest-bound approvals and hash-chained ledgers. Inspects proposed MCP tool calls and robot trajectories against signed capability manifests, including Safety-Gymnasium (`LokahiVLAGate`). *Apache-2.0.*

**Hetu (Dirgha Witness)** at [github.com/Dirgha-AI/Hetu](https://github.com/Dirgha-AI/Hetu)

Offline witness verifier. Checks receipts and chains over RFC 8785 canonical JSON, BLAKE3-256, Ed25519, an RLIMIT-bounded worker and RFC 6962 Merkle roots with no network. *Apache-2.0.*

**Arniko (Dirgha Scan)** at [github.com/Dirgha-AI/arniko](https://github.com/Dirgha-AI/arniko)

Static and sandboxed security verifier. Scans code, containers, infrastructure and supply chains; tracks which analyzers actually ran; traces cross-language reachability; verifies SAST findings with source-backed evidence in no-network containers; emits SARIF, SBOM and VEX. *Apache-2.0 / MPL-2.0.*

**Abundance (Dirgha Pay)** at [github.com/Dirgha-AI/abundance](https://github.com/Dirgha-AI/abundance)

Payment rail for agents. Non-custodial agent wallets, spending caps, reserve/commit/release budget envelopes, dual-signature escrow and payment audit trails. *Apache-2.0.*

**Dirgha Science** at [github.com/Dirgha-AI/science](https://github.com/Dirgha-AI/science)

Record layer for research runs. Sealed evaluators, hash-chained envelopes, signed receipts, sandboxed job execution, a citation-contract research loop and `dirgha train`. Related: [TwinSight](https://github.com/salikshah/twinsight), a counterfactual visual-state honesty benchmark. *Apache-2.0.*

## Applications and research

| Repository | Focus | License |
| --- | --- | --- |
| [savvy](https://github.com/Dirgha-AI/savvy) | Voice-first computer-use layer with fail-closed action gate, deterministic replay and MCP server (`dirgha-savvy` on PyPI) | Apache-2.0 |
| [machine-mail](https://github.com/Dirgha-AI/machine-mail) | Sovereign machine inboxes (`did:key`, NIP-44/NIP-59 over Nostr, agent-safe gate, escrow-backed Paid Inbox, 24-tool MCP server) | Apache-2.0 |
| [ahimsa-ai](https://github.com/Dirgha-AI/ahimsa-ai) | Design-time impact assessment compiling red-line policies into signed runtime manifests | MIT |
| [synthetic-humanism](https://github.com/Dirgha-AI/synthetic-humanism) | Framework and working papers for human-accountable AI | MIT |
| [sancho](https://github.com/Dirgha-AI/sancho) | Multilingual voice-first clinical intake with explicit clinician approval (National Finalist, Scaler x Wispr Flow Build for Bharat, Dec 2026) | Apache-2.0 |
| [dirgha-skills](https://github.com/Dirgha-AI/dirgha-skills) | Open agent skills packaged as plain `SKILL.md` files | Apache-2.0 |
| [writer-studio](https://github.com/Dirgha-AI/writer-studio) | Long-form writing workspace for manuscripts, research and screenplays | Apache-2.0 |
| [creator-studio](https://github.com/Dirgha-AI/creator-studio) | Creator workspace for content, campaigns, memberships and audience insight | See repo |
| [Rama-I-Dirgha-AI-OS](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) | Long-horizon vision and architecture archive for sovereign agentic computing | See repo |

## Proof

* **Preprints:** *Harness Matters* ([DOI 10.5281/zenodo.25416440](https://doi.org/10.5281/zenodo.25416440)) on GUI grounding; *Machine Mail* ([DOI 10.5281/zenodo.25474892](https://doi.org/10.5281/zenodo.25474892)) on device-rooted identity, capability-gated agent mail and refundable postage.
* **Working papers:** Receipted tri-class safety supervision for agent tool calls at 1.5B; receipted fine-tuning with signed, eval-gated run records.
* **Adoption:** `@dirgha/code` has 30,000+ organic npm downloads at $0 ad spend.
* **Recognition:** Sancho (Dirgha Health) placed as a National Finalist out of 90,000+ entries at Scaler x Wispr Flow Build for Bharat (December 2026).

*Scope note: deterministic guarantees depend on the module and its configuration. Application-level controls do not replace operating-system or container isolation, and no compliance certification is claimed unless stated in a canonical source.*

## Links

* Website: [dirgha.ai](https://dirgha.ai)
* GitHub: [github.com/Dirgha-AI](https://github.com/Dirgha-AI)
* X: [@dirghaai](https://x.com/dirghaai)
* Contact: hello@dirgha.ai

If the boundary matters to you, star [dirgha](https://github.com/Dirgha-AI/dirgha) and email us the workload you want gated. We look forward to working with you!
