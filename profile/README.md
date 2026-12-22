<div align="center">
  <img src="../assets/dirgha_banner.png" alt="Dirgha: a local-first control plane that puts a rule, an owner and a receipt on every agent action" width="100%">

  <h1>Dirgha</h1>

  <p><strong>Every agent action gets a rule, an owner, and a receipt.</strong></p>

  <p>
    <a href="https://dirgha.ai"><img src="https://img.shields.io/badge/Website-dirgha.ai-1F2937" alt="Dirgha website"></a>
    <a href="https://github.com/Dirgha-AI/dirgha"><img src="https://img.shields.io/badge/Product-Dirgha-1F2937" alt="Dirgha on GitHub"></a>
    <a href="https://dirgha.ai/docs"><img src="https://img.shields.io/badge/Docs-dirgha.ai%2Fdocs-1F2937" alt="Dirgha documentation"></a>
    <a href="https://github.com/sponsors/Dirgha-AI"><img src="https://img.shields.io/badge/Sponsor-Dirgha-A8734A" alt="Sponsor Dirgha"></a>
  </p>
</div>

Dirgha is a local-first control plane for agents. It is security, control and payment infrastructure for enterprise agents and robots: it sits between an agent and everything the agent can touch, and it decides before the action runs.

Five mechanisms run in order. A deterministic policy gate checks a human-authored rule before every tool call. An action that needs a human gets an approval bound to a digest of that exact action. Execution runs in a command sandbox where the platform supports one. Every action is written to a signed receipt that verifies offline, with the tool switched off. Agent spend runs against a cap you set in a contract, not in a prompt.

It runs on hardware you own, from a laptop to a VPC, under Apache-2.0, with telemetry off by default (opt-in only) and no mandatory cloud proxy.

```bash
npm install -g @dirgha/code
dirgha demo     # zero-key offline proof, no account or API key needed
```

30,112 npm downloads from 1 April to 20 December 2026. The product is [github.com/Dirgha-AI/dirgha](https://github.com/Dirgha-AI/dirgha).

## What it replaces

- **Guardrails written into a prompt.** An injected document can talk a model out of an instruction. A rule checked outside the model cannot be argued with, and it fails closed when a manifest is unsigned or an approval window expires.
- **Hosted agent services.** Your transcripts stay on your machine, and you pick the model provider, including a local model with no network.
- **Wallet keys handed to a model.** Spend is bounded per transaction and per day in a contract, and an approval for a payment is bound to the exact amount and recipient.
- **Logs that prove nothing.** A receipt binds the rule, the action, the machine and the approver, and it verifies without the daemon that wrote it.

## Who it is for

- **Platform and security engineers** who have to let agents run shell, git, MCP and payment calls on systems that matter.
- **Solo developers and small teams** running agents on machines they own, who need a record that survives an audit.
- **Robotics and lab engineers** who need a human in the loop before physical action, with evidence of who approved it.

## How it is built

Dirgha is one product built from modules. Some ship inside the binary and some install from their own repository. All of them are designed to answer to the same gate and write the same receipt format; [`docs/architecture/SECURITY-ARCHITECTURE.md`](https://github.com/Dirgha-AI/dirgha/blob/main/docs/architecture/SECURITY-ARCHITECTURE.md) records what is implemented today. `dirgha modules` lists what is present on a machine, with versions and licences.

| Module | Source | What it does | Ships |
|---|---|---|---|
| **Dirgha** | [`dirgha`](https://github.com/Dirgha-AI/dirgha) | Local coding agent, loopback gateway, digest-bound approvals, signed receipts and desktop client | Built in |
| **Dirgha Receipts** | [`dirgha`](https://github.com/Dirgha-AI/dirgha) | Signed action receipts that verify offline, without the daemon that wrote them (`dirgha evidence verify`) | Built in |
| **Dirgha Avatars** | [`dirgha`](https://github.com/Dirgha-AI/dirgha) | Named agent identities with their own permissions and records (`dirgha avatar`) | Built in |
| **Dirgha Lab** | [`dirgha`](https://github.com/Dirgha-AI/dirgha) | Offline protocol layer for simulated, approval-gated runs | Built in |
| **Dirgha Guard** | [`lokahi`](https://github.com/Dirgha-AI/lokahi) | Deterministic allow, clamp or refuse for MCP tool calls and robot actions, with human consent and an offline-verifiable ledger | Bundled |
| **Dirgha Scan** | [`arniko`](https://github.com/Dirgha-AI/arniko) | Pre-release scanning of code, infrastructure, containers and supply chain, with reachability and execution evidence | Separate |
| **Dirgha Pay** | [`abundance`](https://github.com/Dirgha-AI/abundance) | Spend caps, dual-signature escrow and a non-custodial payment rail | Separate, preview |
| **Dirgha Witness** | [`Hetu`](https://github.com/Dirgha-AI/Hetu) | Adjudicates signed execution receipts against deterministic policy and anchors the verdict | Separate |
| **Dirgha Mail** | [`machine-mail`](https://github.com/Dirgha-AI/machine-mail) | Inbox for agents, with `did:key` identity and a gate before mail reaches a model | Separate |
| **Dirgha Computer Use** | [`savvy`](https://github.com/Dirgha-AI/savvy) | Opt-in computer-use layer, disabled by default and gated by approvals | Separate, alpha |
| **Dirgha Science** | [`science`](https://github.com/Dirgha-AI/science) | Sealed evaluators and run records that others can check without trusting the runner | Separate |
| **Dirgha Health** | [`sancho`](https://github.com/Dirgha-AI/sancho) | Clinical intake prototype with deterministic urgent-safety checks, as a vertical showcase | Separate |

The module map, recorded versions and the naming policy live in [`docs/MODULES.md`](https://github.com/Dirgha-AI/dirgha/blob/main/docs/MODULES.md). A module keeps its own repository so you can install, audit or replace it on its own; that is an installation detail, not a separate product.

## What is running today

- **Shipped:** the runtime, the loopback gateway, host-scoped execution, digest-bound approvals, local receipt verification, the desktop client and the policy gate (`npm install -g @dirgha/code`).
- **Preview:** Dirgha Pay. The contracts and the policy stack are in the repository; an independent contract audit is the gate before production funds.
- **Separate install:** Dirgha Scan, Dirgha Witness, Dirgha Mail, Dirgha Computer Use, Dirgha Science and Dirgha Health install from their own repositories. Dirgha never auto-installs or starts them.
- **Bundled:** Dirgha Lab, the offline protocol layer. Simulated and approval-gated execution only; no hardware certification is offered.

The exact status of each repository is in its own README and release notes. This page does not duplicate it.

## Limits

Dirgha's gate, approvals and receipts are application-layer controls. They do not replace operating-system or container isolation, and they do not stop an operator with root access to the machine.

SOC 2, ISO 27001 and independent penetration testing are scheduled work, not yet obtained. A hosted workspace is available at [dirgha.ai/app](https://dirgha.ai/app) for teams that want one; self-hosting stays supported.

## The rest of the organisation

- **Skills:** [`dirgha-skills`](https://github.com/Dirgha-AI/dirgha-skills) ships open agent skills as plain `SKILL.md` files.
- **Applications built on Dirgha:** [`writer-studio`](https://github.com/Dirgha-AI/writer-studio) for long-form manuscripts and research, [`creator-studio`](https://github.com/Dirgha-AI/creator-studio) for content and audience work.
- **Standards and research, not product surfaces:** [`ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) writes impact assessment that compiles into signed runtime manifests, [`synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) publishes the human-accountability framework behind it, and [`Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) holds the long-horizon architecture archive.

## Frequently asked questions

### Is Dirgha one product or several repositories?

One product. Dirgha is the control plane; the modules above are the main ones and the module map lists all twelve. A few of them keep their own repository so that one can be installed, audited or replaced without the rest, and all of them are designed to answer to the same gate and produce the same receipt format.

### Does Dirgha require a hosted service?

No. The runtime, the policy gate, the approvals and the receipts work on a machine with no network, against a local model. A hosted workspace exists for teams that want one, and each repository documents its own requirements.

### What licence does Dirgha use?

Apache-2.0. Dirgha Scan's source is Apache-2.0 or MPL-2.0 at your choice, Dirgha Mail is MIT or Apache-2.0, and the research repositories use MIT. Each repository's licence file is authoritative.

### How do I report a security issue?

Email [hello@dirgha.ai](mailto:hello@dirgha.ai) with `SECURITY` in the subject. Do not open a public issue for a vulnerability report.

---

<div align="center">

[Website](https://dirgha.ai) · [Docs](https://dirgha.ai/docs) · [GitHub](https://github.com/Dirgha-AI/dirgha) · [Discussions](https://github.com/orgs/Dirgha-AI/discussions) · [Sponsor](https://github.com/sponsors/Dirgha-AI) · [Contact](mailto:hello@dirgha.ai)

<sub>Dirgha: security, control and payment infrastructure for enterprise agents and robots.</sub>

</div>
