# DOREMI — PHASE-7.2-PRODUCT-DECISION-CONSOLIDATION

Agent: Codex only. Mode: documentation, traceability and architecture preparation ONLY. Production changes NOT AUTHORIZED. Preserve UAT gate. Do not proceed automatically to implementation.

## Mission

Integrate the product owner's approved D01–D15 decisions into the existing Phase 7.1 audit and project memory, reconcile the research draft and traceability matrix, prepare W03 Information Architecture/Foundation Decision review, and preserve official Phase 6 UAT as the immediate next operational task. Phase 7.1 is already AUDIT_COMPLETE; do not repeat the entire audit. Use the supplied DOREMI_PRODUCT_DECISION_CONTRACT.md as the controlling approved decision record. Its detailed proposals beyond D01–D15 remain proposals and must be identified as such.

## 1. Recover minimal context

Read AGENTS.md, .ai-context/CURRENT_STATE.md, NEXT_TASK.md, PHASE7_UX_INDEX.md, ROADMAP.md and relevant entries of KNOWN_ISSUES/TEST_MATRIX. Read Phase 7.1 audit report, findings register, implementation plan, Library/Playback/Settings/Information Architecture contracts, acceptance checklist and release readiness matrix only as relevant. Verify git status, HEAD, candidate build metadata, dirty working tree and actual docs. Do not read all source or rerun full suites unless a specific discrepancy requires targeted inspection. Do not change existing uncommitted changes. Record exact baseline; prior reported HEAD 1d46f31a4f0d07a74e2b895f8e3b9023264acfb9, branch feature/phase-6.5-resource-power-management, schema v10, candidate phase66.7-uat-fix4-r3-20261202. If newer evidence exists, report it rather than assuming stale baseline.

Locate the three supplied research/decision documents (Master Specification, Traceability, Product Decision Contract), preferably under docs/phase-7. If missing, report which files and continue with verifiable decisions only; never reconstruct a missing 144-ID set from guesswork. Preserve original drafts or add a controlled addendum, not wholesale overwrite. Use existing filenames/format if equivalent authoritative files exist.

## 2. Integrate approved decisions

D01 one Library UI, one selected source at a time (no All Sources now). D02 preserve manual queue on explicit new Play. D03 LIFO Play Next. D04 Previous 3 seconds. D05 Library playback follows displayed filtered/sorted scope. D06 Auto Continue stays within source and filters. D07 durable track/position/queue restore PAUSED. D08 album editions distinguished by metadata evidence. D09 seven settings groups, retain Profile/Audio Lab. D10 contextual Library personalization, no Dashboard. D11 app-data backup/restore, no music files by default. D12 small Sleep Timer UI in Player. D13 advanced Converter/Analyzer UI deferred. D14 6.7/6.8 UNKNOWN, define separately. D15 official Phase 08/09 preserved, redistribute workstreams without renumbering.

For every decision record APPROVED product status, current implementation evidence, desired delta, actual owning source symbols if already known, impacted contract sections, finding IDs, UX research group(s), LIB ID(s), acceptance/test IDs, dependency, owner and outstanding decisions. Do not label approval as implementation PASS. Distinguish existing capabilities from missing UI: multiselect, watcher, relink, EQ A/B, headroom already present; Sleep Timer helper not confirmed wired; durable session restore absent in audit; Backup/Restore helpers present but no user flow. Reconcile conflicting draft statements through a dated decision addendum. Do not create fake research IDs to force a mapping.

## 3. Research traceability reconciliation

If both supplied original research draft files are present, mechanically validate 40 UX groups and 144 distinct research IDs, expected family counts SP18/AM26/YM26/PX26/RN24/FB24. Validate uniqueness and coverage by family sequence. Link each group to actual audit findings/checks and D01–D15 where applicable, mark unmatched/new decisions explicitly. Structural verification is not proof of competitor behavior, source implementation or UAT. Retain existing research-pending status where claims not independently verified. Do not fabricate exact competitor version behavior or missing provenance. Report actual number mapped/unmapped and unresolved conflicts.

## 4. Prepare W03 architecture review (docs only)

Deliver a small set of architecture options/ADRs and concrete state-transition examples, not production code. Keep official roadmap untouched unless owner later approves material changes. Use the existing architecture and identify minimal changes, reuse components and state owners. Design dependency order:

- Library source/capability and identity contract: single selected Local/Host source, independent browse/playback/transport/output state, permission and revision isolation; retain stable UUID/remote refs, assess album grouping evidence and compilation/edition fixtures; no All Sources, no Drive implementation. Avoid full catalog duplication. Propose bounded query/cursor only after measuring actual cost.
- Playback contract: manual queue preserved across all explicit Play, LIFO and batch ordering, 3s Previous, stable filtered/sorted contexts, source/filter-limited Auto Continue, paused restore, minimal Sleep Timer. Produce state table for natural end, manual Next/Previous, Pause/Stop, Repeat, Auto Next, Clear Upcoming, queue edit, seek, revoke, pending async work and Sleep/Resume. Explicitly identify unresolved Search initial context, repeat counters, Clear/Repeat precedence, playlist editing, restore limits and timer settings. Do not silently decide unresolved product semantics.
- Library state memory: proposed per-source/view tab/sort/anchor, transient query/filter/selection, no playback changes on navigation. Compare existing Local/Host Search and folder semantics, reuse established fixtures. Identify exact migration/backup risk; no schema changes.
- Settings: seven groups, one state owner, protected Profile/Audio Lab, contextual links, distinction session/default. Retain existing keys/defaults. Do not redesign.
- Backup safety: define proposed manifest, DB/assets scope, integrity and staged rollback, DPAPI/credential exclusions, cross-machine re-pair policy. Backup is release blocker and prerequisite for affected migrations; no actual restore against user DB. Identify decisions still needed.
- Protected UI: existing Playlist/7-card Editorial, transitions, typography, Album Gallery/Coverflow, Dual-Tone, Focus Vinyl, Profile/theme/font remain. Tonearm-over-lyrics intentional. Respect OS reduced motion. No new dashboard or route. No advanced Converter/Analyzer UI.

## 5. Gates and roadmap reconciliation

Keep 6.1–6.5 scoped PASS. 6.6 FIX4-R3 PENDING_UAT. Use existing official A–E ledger, real two-machine DPI, Remote Hotspot transition and rebuffer data, Local/LAN/Remote Search continuation, permissions/sync, handover, Sleep/Resume. No invented UAT or changing historical PASS scopes. Machine B rotor user-confirmed after OS setting; do not reopen without evidence. Adaptive Forward Buffer remains off; preserve bounded Conditional Next-Track Warmup; no budget changes. 6.7/6.8 UNKNOWN: record unresolved scope and owner decision required, not automatically close or rename. Production gate BLOCKED until actual acceptance and authorized gate decision. Preserve Backup/Restore P0 for Stable and data-risk changes, do not unilaterally redefine P0/gate. Research/doc work allowed only.

Map W01–W12 to actual existing Phase 07/08/09 in a proposal table. W05 and W09 foundation contracts before W04 integration; backup safety before migration. Keep Phase 08 Comprehensive Optimization and Phase 09 Final Stable as authoritative. Retain future Google Drive, Android phone/tablet/TV/car and separate Android Auto research, no SoundCloud. No new features, implementation or roadmap renumbering. Official NEXT_TASK remains physical FIX4-R3 UAT unless authoritative verified evidence/owner authorization changes it; add W03 documentation-preparation as separate conditional/parallel task.

## 6. Deliverables

Reuse existing docs. Suggested new or updated files:
- docs/phase-7/DOREMI_PRODUCT_DECISION_CONTRACT.md (approved decisions + pending refinements)
- docs/phase-7/PHASE-7.2-CONSOLIDATION-REPORT.md
- docs/phase-7/DOREMI_UX_DECISION_TRACEABILITY.md (mapping D/UX/LIB/finding/test IDs; evidence levels)
- docs/phase-7/DOREMI_PHASE7_IMPLEMENTATION_PLAN.md (proposed dependency/phase mapping, no authorization)
- docs/phase-7/PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md (options, proposed ADRs, state examples and pending decisions)
- controlled addenda or targeted updates to Library, Playback, Settings, IA, Acceptance, Release contracts.
- .ai-context/PHASE7_UX_INDEX.md, CURRENT_STATE.md, NEXT_TASK.md as appropriate, keeping UAT task first and concise future reading order. Avoid duplicating entire contracts in AI context.

Validate markdown links/anchors, D01–D15 completeness, trace IDs if available, absence of contradictory approved decisions, gate status and diff scope. Run git diff --check and docs:sync -- --check if safe/applicable; record exact commands/outcomes. No mandatory full Electron suite for documentation-only unless project rules require it; report historical 277/0/8 as historical, not new result. Do not modify generated output beyond authorized docs. Do not change source/tests/scripts/package, dependencies, binaries, active DB, user files, release artifacts, security or build settings. No git reset --hard, git clean, commits/push, install, release packaging, shutdown or sleep. Stop after report.

## 7. Final report (Vietnamese)

Report baseline and evidence, decision integration 15/15 (or actual count), trace verification (actual counts, gaps), all contradictions resolved/pending, W03 architecture review readiness, proposal mapping Phase 07/08/09, UAT gates and exact next operational task, docs paths, validation, diff scope and remaining owner decisions. Separate verdicts: CONSOLIDATION_COMPLETE/PARTIAL/BLOCKED; W03_DOC_REVIEW_READY/NOT_READY; PRODUCTION_GATE BLOCKED unless independently authorized and evidenced (this prompt grants no authorization to open it). No claim of physical PASS. Stop. Do not automatically begin W03 production or move phases.
