# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, served equally on public surfaces (confirmed 2026-12-18):

- **Small engineering teams** (startups without a security department) who need an official, safe place for outsiders to report vulnerabilities, and a way to prove fixes actually happened. Roles: Organization Owner, Program Defender.
- **Security researchers** who find a bug and need a trustworthy disclosure channel, often without wanting to create an account. They follow up through a documented retest.

## Product Purpose

BugBountyTrack is a **private bug bounty platform** (confirmed 2026-12-20): a two-sided platform in the HackerOne / Bugcrowd category, made private, end-to-end encrypted and affordable for small teams. Under the hood it is a multi-tenant vulnerability disclosure platform. It gives a team a `security.txt` beacon and public program page, an intake where reports are encrypted in the researcher's browser before they leave it, and a fix tracker that will not close a report without stated proof. Success: a report goes from private submission to a verified, deployed fix with an honest record of how it was verified.

## Positioning

"The Honest Fix Loop": a report cannot close on a status dropdown. It closes only as `VERIFIED_RESEARCHER`, `VERIFIED_INTERNAL` (audit log records who tested and whether they wrote the fix), or `CLOSED_UNVERIFIED_TIMEOUT` with a manager's written reason, and a timeout never counts as a pass. A failed retest is recorded (`RETEST_FAILED`) and the report returns to triage. Combined with browser-side OpenPGP (RFC 9580 v6, Curve25519) so the server stores ciphertext for report prose, evidence and titles.

## Operating Context

- Researcher reads `acme.com/.well-known/security.txt`, lands on the program page (scope, policy, safe harbor), submits as a guest or with an account. Guests get a secret tracking URL (token in the URI fragment) and a `.bbt-recovery.json` recovery package.
- Defenders (N ≤ 10 per program) decrypt in the browser, score with deterministic CVSS 3.1, triage in dual-lane threads (shared conversation vs internal notes), link a fix by Git commit hash (checked against GitHub) or a configuration note, then the report enters `RETEST_PENDING`.
- Organization offline recovery key, generated at onboarding and verified by a client-side challenge.
- SHA-256 `prev_hash` hash-chained audit ledger over every triage event.

## Capabilities and Constraints

- 15-state lifecycle incl. `NEED_MORE_INFO`, `RISK_ACCEPTED` (manager approval, rationale, review date), `DUPLICATE`, `WITHDRAWN`, `CLOSED_INCOMPLETE`.
- Encrypted attachments up to 25 MB.
- Server-readable: status, timestamps, CVSS, commit hashes, retest logs, a neutral operational label enum. Not server-readable: exploit steps, PoC, report titles.
- No AI triage; deterministic math and audited libraries only.
- Several capabilities are specified but still in progress (see `BYPASS_LEDGER.md`); public copy must not overstate what is live.

## Brand Commitments

- Name: **BugBountyTrack**. Founder and sole author: Taha Asadullah (Wreckwright).
- Public surfaces must feel **calm, trustworthy, premium and modern** (confirmed 2026-12-20). Category reference: HackerOne / Bugcrowd. Trust and tone reference: 1Password / Proton. Hero mixes real product UI with a brand visual. Literal metaphors (evidence bags, stamps, forms) were rejected as cold and bureaucratic. Generic SaaS templates (dark hero + product card + card grids) were rejected as AI slop (2026-12-20).
- Colour: **frost teal** (chosen 2026-12-20 over the dark monochrome sample): icy teal-grey surfaces (#E4EDED canvas, #EEF5F5 panels, #DCEAEA tints) with the app's Deep Teal (#18605D / #0E3B39) as ink and accent. Frost tints are surfaces only, never text; every text pair passes WCAG AA (tools/design/landing-frost/contrast.py). Shapes use modest radii; nothing is fully rounded (no pills or circles, except objects that are round in life). Monoline object illustrations with one teal accent, no people; exception (Taha, 2026-12-21): the sign-in, sign-up and registration pages use monoline line-art people scenes after his reference, same ink and single teal accent. Pages must look unconventional, not mass-produced, while keeping a clear professional structure. Mobile is picture first, one idea per card; detail lives on dedicated pages.
- No payout claims: the MVP has no payout rails (BRD section 152). Say rewards are set by each program, never that BugBountyTrack pays researchers.
- No pricing, customer logos, testimonials, usage numbers or benchmarks on public surfaces until real (confirmed 2026-12-18). Illustrative report data must be labelled as a sample. Demo build exception (Taha, 2026-12-20): the landing shows fictional testimonials, a fictional defender list and fictional company wordmarks, captioned as illustrative. They must be replaced with real, consented quotes and logos (or removed) before a commercial launch.
- Earlier visual explorations (FigCraft v3–v6, web theme iterations) are not binding; new surfaces derive from the product, not prior designs (confirmed 2026-12-18).

## Evidence on Hand

- Specs: `requirements/SRS.md`, `requirements/BRD.md`, `PROJECT_SUMMARY.md`, `architecture/KEY_MANAGEMENT.md`.
- Synthetic report fixture: BBT-0241 "Workspace export crosses the authorization boundary" (researcher Alex Rivera, defender Sarah Chen, Northstar Labs; CVSS defender 6.5 Medium, researcher 8.1 High; v0.8.4 failed retest, v0.8.5 verified). Synthetic, must be labelled as sample.
- No customers, testimonials, press or usage data exist.

## Product Principles

1. Prove, don't assert: every closure states how it was verified.
2. The server should not be able to read the secret.
3. Low friction for the person reporting; no account required.
4. Honest states over optimistic ones: unverified is labelled unverified.

## Accessibility & Inclusion

WCAG 2.2 AA contrast; responsive to 320px; touch targets ≥ 44×44px; drawn SVG icons only (no Unicode/emoji icons).
