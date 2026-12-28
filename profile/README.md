<div align="center">
  <img src="../assets/dirgha_banner.png" alt="Dirgha: a coding agent that runs on your machine, with a rule, an owner and a receipt on every agent action" width="100%">

  <h1>Dirgha</h1>

  <p><strong>The agent that runs on your machine.</strong></p>

  <p><strong>Every agent action gets a rule, an owner, and a receipt.</strong></p>

  <p>
    <a href="https://dirgha.ai"><img src="https://img.shields.io/badge/Website-dirgha.ai-1F2937" alt="Dirgha website"></a>
    <a href="https://github.com/Dirgha-AI/dirgha"><img src="https://img.shields.io/badge/Product-Dirgha-1F2937" alt="Dirgha on GitHub"></a>
    <a href="https://dirgha.ai/docs"><img src="https://img.shields.io/badge/Docs-dirgha.ai%2Fdocs-1F2937" alt="Dirgha documentation"></a>
    <a href="https://opencollective.com/dirgha"><img src="https://img.shields.io/badge/Fund-Open_Collective-A8734A" alt="Fund Dirgha on Open Collective"></a>
  </p>
</div>

Dirgha is a complete coding agent for the terminal and desktop: a plan, edit, run, verify loop on hardware you own. Dirgha is security, control and payment infrastructure for enterprise agents and robots.

Five mechanisms run in order: a deterministic policy gate checks a human-authored rule before every tool call, an approval for a risky action binds the digest of that exact action, execution is sandboxed, every action becomes a signed receipt that verifies offline with the tool switched off, and agent spend runs against a cap set in a contract rather than in a prompt.

```bash
npm install -g @dirgha/code
dirgha demo     # offline proof: seven checks and a tampered receipt refused, no account or API key
```

30,000+ organic npm downloads between 1 April and 21 December 2026, with $0 ad spend. Apache-2.0, no telemetry, no mandatory cloud proxy. The product is [github.com/Dirgha-AI/dirgha](https://github.com/Dirgha-AI/dirgha).

## What it replaces

- **Guardrails written into a prompt.** An injected document can talk a model out of an instruction. A rule checked outside the model cannot be argued with, and it fails closed when a manifest is unsigned or an approval window expires.
- **Hosted agent services.** Your transcripts stay on your machine and you choose the model provider, including a local model with no network.
- **Wallet keys handed to a model.** Spend is bounded per transaction and per day in a contract, and an approval for a payment binds the exact amount and recipient.
- **Logs that prove nothing without the vendor.** A receipt binds the rule, the action, the machine and the approver, and it verifies on a separate machine with no network and no daemon.

## Who it is for

- **Infrastructure and security engineers** who have to let agents run shell, git, MCP and payment calls on systems that matter.
- **Solo developers and small teams** running agents on machines they own, who need a record that survives an audit.
- **Robotics and lab engineers** who need a human in the loop before physical action, with evidence of who approved it.

## How it is built

Dirgha is one product. Some modules ship inside the binary and some install from their own repository, and all of them answer to the same gate and write the same receipt format. A module keeps its own repository so one can be installed, audited or replaced on its own; that is an installation detail, not a separate product. `dirgha modules` lists what is present on a machine, with versions and licences.

<!-- modules:start -->
| Module | Source | Job | Ships |
|---|---|---|---|
| **Dirgha** | [`dirgha`](https://github.com/Dirgha-AI/dirgha) | The computer: CLI, desktop, web console, mobile, runner, sandbox, skills, MCP and gateway | Built in |
| **Dirgha Avatars** | in `dirgha` | Governed teammates, teams, relays, budgets, memory and computers | Built in |
| **Dirgha Guard** | [`lokahi`](https://github.com/Dirgha-AI/lokahi) | Deterministic policy engine, MCP pre-flight gate, consent quorum and decision ledger | Bundled |
| **Dirgha Witness** | [`hetu`](https://github.com/Dirgha-AI/hetu) | Checkpoints, witness quorum, deterministic adjudication and settlement anchors | Separate |
| **Dirgha Receipts** | in `dirgha` | Canonical dirgha.receipt/v1 format, hash chain, Merkle checkpoints and offline verifier | Built in |
| **Dirgha Jobs** | in `dirgha` | Canonical dirgha.job.v1 work protocol, GPU adapter, public/private projections, job receipts and the jobs/wallet/market/receipts CLI | Built in |
| **Dirgha Pay** | [`abundance`](https://github.com/Dirgha-AI/abundance) | Spend authority: budgeted wallets, caps, dual-signature escrow and payment rails | Separate |
| **Dirgha Mail** | [`machine-mail`](https://github.com/Dirgha-AI/machine-mail) | Sovereign mail for agents, robots, phones and machines (postboxd/MIMP, SMTP/IMAP/JMAP/MCP, Nostr) | Separate |
| **Dirgha Scan** | [`arniko`](https://github.com/Dirgha-AI/arniko) | Security scanning, reachability, SARIF and SBOM/VEX | Separate |
| **Dirgha Computer Use** | [`savvy`](https://github.com/Dirgha-AI/savvy) | Voice-first computer-use layer, MCP server, identity gate and receipts | Separate |
| **Dirgha Health** | [`sancho`](https://github.com/Dirgha-AI/sancho) | Offline-first clinical intake: safety screen, signed records and FHIR export (vertical showcase) | Separate |
| **Dirgha Science** | [`science`](https://github.com/Dirgha-AI/science) | Verifiable research and optimization run recording (vertical showcase) | Separate |
| **Dirgha Lab** | in `dirgha` | Lab protocol toolchain: compile, simulate, verify, optimize, bench, packs, fleet, console and SDK | Built in |
<!-- modules:end -->

The canonical map, with recorded versions and the naming policy, is [`docs/MODULES.md`](https://github.com/Dirgha-AI/dirgha/blob/main/docs/MODULES.md).

## What is running today

- **Shipped:** the runtime, the loopback gateway, host-scoped execution, digest-bound approvals, local receipt verification, the desktop client and the policy gate. `npm install -g @dirgha/code` installs it.
- **Preview:** Dirgha Pay. The contracts and the policy calls are in the repository, and an independent contract audit is the gate before any production funds.
- **Separate install:** Dirgha Scan, Dirgha Witness, Dirgha Mail, Dirgha Computer Use, Dirgha Science and Dirgha Health install from their own repositories. Dirgha never installs or starts them for you.
- **Foundation:** Dirgha Lab. Simulation and approval-gated execution only; no hardware certification is offered.

Each repository states its own status in its README and release notes. This page does not duplicate it.

## Scope and roadmap

The gate, the approvals and the receipts are application-layer controls. Pair them with operating-system or container isolation; an operator with root on the machine is outside their boundary.

SOC 2 Type I and II, ISO 27001 and an independent penetration test are scheduled post-pilot milestones, and [dirgha.ai/security](https://dirgha.ai/security) carries the current status. A hosted workspace is available under a separate agreement for teams that want one; self-hosting stays supported.

## The rest of the organisation

- **Skills:** [`dirgha-skills`](https://github.com/Dirgha-AI/dirgha-skills) ships agent skills as plain `SKILL.md` files that install with no runtime.
- **Applications built on Dirgha:** [`writer-studio`](https://github.com/Dirgha-AI/writer-studio) for long-form manuscripts and research, [`creator-studio`](https://github.com/Dirgha-AI/creator-studio) for content and audience work.
- **Standards and research:** [`ahimsa-ai`](https://github.com/Dirgha-AI/ahimsa-ai) writes an impact assessment that compiles into signed runtime manifests, [`synthetic-humanism`](https://github.com/Dirgha-AI/synthetic-humanism) publishes the framework behind it, and [`Rama-I-Dirgha-AI-OS`](https://github.com/Dirgha-AI/Rama-I-Dirgha-AI-OS) holds the long-horizon architecture archive. None of the three is a product surface.

## Frequently asked questions

### Is Dirgha one product or several repositories?

One product. Dirgha is the control plane and the modules above are its parts. A few modules keep their own repository so one can be installed, audited or replaced without the rest, and all of them are governed by the same gate and write the same receipt format.

### Does Dirgha need a hosted service?

No. The runtime, the gate, the approvals and the receipts run on a machine with no network, against a local model. A hosted workspace is available under a separate agreement for teams that want one, and each repository documents its own requirements.

### What does local-first mean here?

The decision about an action is made on the machine that runs the action, the record of that decision is written there, and both can be checked later on a different machine with no network. Nothing about the enforcement path needs a server of ours.

### What happens when the gate cannot decide?

The action is refused. An unsigned manifest, an unreachable policy source or an approval window that expires without a yes all produce a refusal, and the refusal is written to the same record as an allow.

### Do you hold SOC 2 or ISO 27001?

SOC 2 Type I and II, ISO 27001 and an independent penetration test are scheduled post-pilot milestones. The security page at [dirgha.ai/security](https://dirgha.ai/security) carries the current status.

### What licence does Dirgha use?

Apache-2.0 for the product and most modules. Dirgha Scan's source is Apache-2.0 or MPL-2.0 at your choice, Dirgha Mail is MIT or Apache-2.0, `ahimsa-ai` uses MIT, `synthetic-humanism` uses MIT and Apache-2.0, and `Rama-I-Dirgha-AI-OS` uses Apache-2.0. Each repository's licence file is authoritative.

### How do I report a security issue?

Email [hello@dirgha.ai](mailto:hello@dirgha.ai) with `SECURITY` in the subject. Please do not open a public issue for a vulnerability report.

---

<div align="center">

[Website](https://dirgha.ai) · [Docs](https://dirgha.ai/docs) · [Product](https://github.com/Dirgha-AI/dirgha) · [Fund](https://opencollective.com/dirgha) · [Contact](mailto:hello@dirgha.ai)

<sub>Dirgha is a local-first coding agent for the terminal and desktop, built to run on hardware you own.</sub>

</div>
