![Consent Propagation & Suppression Proof Engine](assets/banner.svg)

# Consent Propagation & Suppression Proof Engine

**Project context:** Credit One Bank · Aug 2024–Nov 2026. Company named as project context only. Patterns from that project work, rebuilt here as a synthetic system — the simulator itself was not used in the project; no client data/official endorsement.

[![CI](https://github.com/prathistgowda/consent-propagation-suppression-proof-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/prathistgowda/consent-propagation-suppression-proof-engine/actions/workflows/ci.yml)
[![Live demo](https://img.shields.io/badge/Live-demo-2563eb)](https://prathistgowda.github.io/consent-propagation-suppression-proof-engine/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Synthetic only](https://img.shields.io/badge/Synthetic-only-amber)

Interactive synthetic simulator for a difficult consent failure: **Maya opts out while AJO is waiting**. Entry eligibility was true. Permission changed. Does the journey suppress, send, or hold — and can CJA prove it?

![Demo](assets/demo.gif)

## What it proves

- Profile vs `idSpecific` consent scope
- Wrong-fragment consent and identity linking
- Merge-policy stale opt-in winner
- Propagation latency vs wait/retry timing
- Pre-send gate timing after waits, branches, retries, channel switches
- Exit criteria and suppression identity reconciliation
- Fallback-channel bypass
- CJA proof gaps across journey-step, message-feedback, tracking, suppression evidence

## Presets

Clean suppressed · Entry-only sends · Wrong fragment · idSpecific mismatch · Merge stale winner · Propagation delay · Retry after opt-out · Email→push switch · Suppression identity miss · CJA proof gap

## Run

```bash
npm test
npm start
```

Open the local server URL printed by Python, or use the live demo after publication.

## Architecture

Deterministic dependency-free engine in `src/engine.js`; static UI in `index.html`, `src/app.js`, `src/styles.css`. See [architecture](docs/architecture.md), [scenarios](docs/scenarios.md), [learning notes](docs/learning-notes.md).

## Honesty / limitations

Synthetic educational simulator — **not an Adobe official tool**. No Adobe org, customer data, or client code. Timing, scoring, identity assumptions, and proof rules are explicit model assumptions. Verify consent fields, identity behavior, merge policy, exit criteria, channel behavior, and CJA datasets against current Experience League documentation and your sandbox before production use.

## Companions

- [AJO Journey Failure Simulator](https://github.com/prathistgowda/ajo-journey-failure-simulator)
- [Identity Graph Breakpoint Simulator](https://github.com/prathistgowda/identity-graph-breakpoint-simulator)
- [XDM Ingestion Contract Validator](https://github.com/prathistgowda/xdm-ingestion-contract-validator)
- [Portfolio](https://prathistgowda.github.io/)


## Expert decision brief

- **Decision:** Send, suppress, or hold — entry eligibility is only a snapshot.
- **Failure seam:** Opt-out lands during a journey wait; profile vs idSpecific scope, stale merge winner, retry, or channel switch bypasses it.
- **Proof to demand:** Pre-send gate before every send and channel switch; suppression identity reconciled to journey identity; propagation latency measured; journey-step, message-feedback, tracking, and suppression evidence joined in CJA.
- **Hold / rollback trigger:** Stale opt-in wins, suppression identity differs, or fallback channel is unchecked. Hold — a delayed send is recoverable, a wrong send is not.

Synthetic, deterministic proof only — verify product behaviour against current Adobe Experience League documentation and sandbox evidence before applying to a live org.

## Resume skill mapping

Consent/preferences, DULE governance, GDPR/HIPAA/CCPA controls, suppression/fatigue, and CJA proof — the resume's consent and suppression work across Credit One Bank and healthcare contexts, modelled synthetically.

Credit One Bank is named as project context only; no client data is published here, examples are synthetic and labelled.
