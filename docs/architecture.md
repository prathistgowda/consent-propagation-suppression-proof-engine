# Architecture

Deterministic `src/engine.js` models capture → profile propagation → identity/merge arbitration → AJO gate/exit/suppression → channel/fallback → CJA proof. UI is dependency-free static HTML/CSS/JS.

Key distinction: entry eligibility is a snapshot; permission is live state. A correct gate can still fail if identity scope, merge winner, latency, retry timing, channel switch, fallback, or suppression identity is wrong.
