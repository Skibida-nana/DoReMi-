# DOREMI PRODUCT DECISION CONTRACT

> **02/12/2026 · Quyết định triển khai.** D01–D15 và F01–F18 đã duyệt, 7.3–7.4 đã cấp quyền. 6.7/6.8 `UNKNOWN` ngoài Windows gate. Stable `BLOCKED`. Ghi chú review bên dưới lưu bối cảnh W02/W03. [Tiến độ](DOREMI_PHASE7_PROGRESS.md)

> **02/12/2026 · Bổ sung tích hợp.** Bảng §2 giữ nguyên các quyết định đã duyệt; §3–§10 chứa cả ràng buộc và refinement đề xuất. Tra [bảng ánh xạ D/UX/LIB/finding/AC](DOREMI_UX_DECISION_TRACEABILITY.md) và [review W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md). Production gate `BLOCKED`.

Version: 1.0 · 2026-12-02
Product approval: D01–D15 APPROVED by project owner in conversation.
Repository integration: CONSOLIDATED on 2026-12-02. Implementation: NOT AUTHORIZED by this document alone.
Scope: Windows Desktop; preserve future Google Drive and Android device roadmap.

## 0. Authority and reading order

Read AGENTS.md → .ai-context/CURRENT_STATE.md → .ai-context/NEXT_TASK.md → PHASE7_UX_INDEX.md → relevant contracts. This decision contract supersedes conflicting *proposed behavior* in the Phase 7.1 audit and UX Master Specification draft only where D01–D15 explicitly settle a decision. It does not supersede security guarantees, data protection, protected UI, official phase numbering, or actual evidence. Source describes current behavior; approved decisions describe the target. Preserve historical audit results. A decision is not proof of implementation or permission to begin production changes. Unsettled details below are proposed acceptance refinements, not additional owner approvals.

## 1. Baseline and independent gates

Reported Phase 7.1 baseline: branch feature/phase-6.5-resource-power-management; HEAD 1d46f31a4f0d07a74e2b895f8e3b9023264acfb9 plus existing working-tree changes. App 1.0.0-rc.9, candidate phase66.7-uat-fix4-r3-20261202; SQLite schema v10. Candidate manifest 5/5 matched according to audit. Reverify in repository; a sourceRevision label is not a full working-tree hash.

- Audit: AUDIT_COMPLETE (32 feature groups, 42 journeys, 21 findings).
- D01–D15: APPROVED. Research traceability structurally verified for 144 IDs in 40 groups. See [decision traceability](DOREMI_UX_DECISION_TRACEABILITY.md) and [consolidation evidence](PHASE-7.2-CONSOLIDATION-REPORT.md).
- 6.1–6.5: retain scoped historical PASS, not blanket R3 physical PASS.
- 6.6 FIX4-R3: `PRODUCT_OWNER_UAT_PASS` for `1.0.0-rc.9`, build `phase66.7-uat-fix4-r3-20261202`. Owner confirmation covers the build overall. No individual physical results or measurements were supplied. [Acceptance record](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)
- Adaptive Forward Buffer: keep disabled. Conditional Next-Track Warmup: preserve existing bounded policy; field measurements pending. Do not alter resource budgets.
- 6.7/6.8: UNKNOWN, owner must establish scope or explicitly approve a Windows-gate disposition. Do not equate with 6.6.7 or invent titles.
- Production entry: BLOCKED pending owner-approved Windows disposition of 6.7/6.8 and explicit authorization of the first bounded task. FIX4-R3 physical acceptance has been met. W03 is documentation-only.
- Backup/Restore is a Stable release blocker and prerequisite for affected migrations/data-risk changes. No unilateral change to the audit gate. Any staged authorization requires explicit owner approval.
- Stable release: BLOCKED; requires official Phase 08/09 gates, backup/restore, packaged installer/upgrade tests, security, performance and applicable codec/signing decisions. No stable tag, production implementation, packaging or publishing authorization here.
- Audit test evidence: 277 pass / 0 fail / 8 skip (285 total), 25 lab Connect scenarios errorCount=0; not physical UAT. Native encoder pack/QAAC skips remain environment-dependent.

## 2. Approved decisions and acceptance boundaries

| ID | Approved target | Workstream | Core acceptance |
|---|---|---|---|
| D01 | One Library interface, choose one source at a time | W04/W09 | Local and authorized Host share interaction contract; no aggregated All Sources view/search; changing browse source does not change playback |
| D02 | Preserve manual queue when starting new playback context | W05 | Explicit Play starts chosen item and replaces old context, retaining manually added entries and their order, subject to permission/availability checks |
| D03 | Play Next LIFO between separate operations | W05 | A playing, Play Next X then Y → A,Y,X; batch internal order preserved as proposed refinement |
| D04 | Previous threshold 3 seconds | W05 | >3s restart current; <=3s previous history if present; test 2.99/3.00/3.01; no fake history |
| D05 | Library playback follows displayed filtered/sorted set | W04/W05 | Click track in filtered/sorted view starts chosen ref and captured scope/order, not full unfiltered catalog; later browsing changes do not rewrite session |
| D06 | Auto Continue preserves source and filters | W05/W06 | No silent cross-source or out-of-filter fallback; stop cleanly if no valid candidate |
| D07 | Restore track, position and queue paused | W05 | Durable, validated session restoration; never unsolicited autoplay or silently substitute another recording |
| D08 | Distinguish album editions with metadata evidence | W04 | Original/remaster/deluxe and compilations tested; do not merge solely by title/artist or split solely by bit depth/year |
| D09 | Seven Settings groups; retain Profile and Audio Lab | W07 | Single owner per setting; preserve keys, defaults, values, assets, contextual links |
| D10 | Contextual Library personalization, no dashboard | W06 | Existing history/metadata where useful, bounded and private; protected Playlist unchanged |
| D11 | Backup/Restore application data, not music files by default | W11/Phase 08–09 safety gates | User-facing validated backup and recovery, documented data scope, rollback; DPAPI handled separately |
| D12 | Small Sleep Timer UI in Player | W05/W08 | Integrate existing controller if suitable; timer stops automatic continuation; no separate route |
| D13 | Defer advanced Converter/Analyzer UI | Future | Preserve isolated backend and existing tests; no new product surface now |
| D14 | 6.7/6.8 remain UNKNOWN, define separately | Planning | Explicit scope decision recorded before gate change |
| D15 | Preserve official Phase 08/09, redistribute workstreams | Planning | Official roadmap unchanged in this task; mapping proposal and conflicts documented |

## 3. Library and source contract

D01/D05/D08 are linked. Reuse existing track UUID and remote::<hostId>::<trackId> identity where safe; distinguish durable identity from revision. Maintain ACL, TLS/SPKI, endpoint verification, DPAPI, read-only remote semantics, filesystem guard, public exposure consent. Source browse, playback source, connection mode, active transport and output device remain independent. No cross-source catalog duplication into local SQLite; bounded caches allowed only under existing access/revision policy. Local remains usable when Host is unavailable. Revoke invalidates protected metadata/art/lyrics/media and prevents further access. No automatic source substitution.

Proposed architecture: common semantic query/capability contract, Local/Host adapters; not a mandate to replace stores or add classes. Local has Songs/Albums/Artists/Folders/Playlists/Favorites; Remote exposes only supported and authorized views/actions. Keep source selector hidden for a solely local library. Google Drive adapter is future scope, no implementation or placeholder UI required. No new source/sidebar route by default. Existing Playlist, Favorites shortcut and Local ownership preserved. Cross-source playlist capabilities must be separately assessed, not assumed.

Use shared search semantics where feasible (Vietnamese accents/đ, Unicode, case, whitespace; preserve displayed text), stable sort tie-breaks and source-bound pagination/revision. Explicitly distinguish Global Search vs contextual filter. Keep browse state per source/view; proposed durable tab/sort/view mode, session query/filter/anchor and transient selection. Do not persist inaccessible cached results. Back restores valid anchor/focus. Inspect LIB-01…LIB-11 before selecting implementation strategy.

Album identity: preserve stable track refs and user overrides, custom art/lyrics, playlist/favorite/history references. Use trustworthy release/edition tags and corroborating metadata/folder evidence, validate multi-disc order, compilation Album Artist, same-title albums, missing tags, relink/moved paths and path reuse. Do not infer mastering from format alone. No destructive deduplication. Schema change requires separate approval and backup safety.

File lifecycle: Refresh/Rescan/Rebuild have distinct semantics; do not convert unavailable drive into permanent removal. Preserve physical files. Existing multiselect, virtualization, metadata editor, watcher, incremental scan and relink are KEEP/IMPROVE targets, not rebuild requests. Selection scope, hidden selected count and permissions must be clear. Measure database, IPC payload, renderer heap and artwork independently before choosing cursor/hybrid strategy.

## 4. Playback contract

Current AudioEngine, PlaybackQueueController, UiStore, ConnectStore ownership should be preserved unless evidence warrants change. Proposed context model is semantic, not an imposed schema. A queue entry identity differs from track identity, allowing intentional repeats. Manual queue includes explicit Play Next and Add entries; preserve relative order on explicit Play from all supported contexts. New track starts immediately; retained manual entries follow it, before remaining context as proposed refinement. Never clear old manual entries silently because a new album is selected. Invalid/revoked entries must not play; define safe visibility/removal policy without exposing unauthorized metadata.

D03: separate Play Next operations LIFO, batch order stable. Add to Queue appends explicit entries (proposed stable ordering before context). Shuffle only affects context by default, not saved playlist or manually ordered items. D04: preserve >3s restart threshold, <=3s history behavior; pause semantics and no-history fallback to verify against code. D05: distinguish track click in a filtered/sorted Folder list from explicit Play Folder action; scope of the latter must be unambiguous. Capture order/scope at Play, support bounded cursor/revision strategy for large sets. Do not load every item unnecessarily. Playlist edit does not imply queue rewrite; detailed edit policy still to review.

D06: preserve the source and explicit scope constraints of the active context; no widening filter on exhaustion. For global search, distinguish exact typed query from explicit Library filters and resolve existing context-vs-recommendation semantics in W03/W05 before coding. Recommendation algorithm, exhaustion/repeat avoidance and small catalog behavior require test fixtures. No insertion ahead of manual items without explicit action. Natural end, manual Next, Repeat, Auto Next and Sleep are separate events. Pause/Stop/Sleep and permission failure override automatic continuation, including in-flight auth/recovery/warmup. Generation guards reject stale callbacks. Preserve currently supported Repeat modes; document exact finite repeat semantics before changing them. Do not invent new precedence for Clear Upcoming vs Repeat All/Auto Continue.

D07: durable versioned snapshot with current ref, position, bounded context representation, manual queue, necessary ordering/control state; restore paused. Validate identity/revision, permissions, bounds and missing tracks. Never persist raw credentials in session. Re-resolve transport. Do not auto-reconnect/play without allowed existing policy. Proposed retain volume/mute safely and existing DSP prefs; persistence cadence, history extent, reset/Stop behavior and large context replay need design review. Debounce/checkpoint writes, atomic consistency, crash recovery; no SQLite write on every timeupdate. No accidental statistics increment at restore.

D12: integrate existing SleepTimerController and hook blockers into small contextual Player UI, not new route. Preserve explicit user intent. Timer mode/options, wall-clock semantics across Sleep and restart policy require review; no automatic timer restart by default proposed. Test timer expiry with Repeat, Auto Continue, pending remote request and paused state.

## 5. Settings and personalization

D09 seven groups: Appearance, Playback, Audio, Library, Connect, Data & Privacy, About & Help. Preserve Profile and Audio Lab; deep links or shared controls rather than duplicate settings state. Existing key/default/scope must survive upgrade. Distinguish long-term preference from session action, keep Shuffle/Repeat/Auto Next behavior pending exact scope review. Preserve OS reduced-motion effective policy. Keep developer diagnostics available in dev until release boundary work; release retains user-help, bounded local logs, status, build ID, security controls and genuine audio information. No unsupported bit-perfect claim. Settings Search optional after usability measurement.

D10 contextual discovery only: use existing metadata/listening data where justified, no new For You/Daily Mix dashboard, no changes to Editorial Playlist Gallery; no background catalog-wide sonic scan or mandatory cloud. Recently Played/Added, smart collections, related music are candidates, not all approved features. D13 preserve backend Converter/Analyzer isolation; no UI integration this workstream. Preserve current Graphic/Parametric EQ, A/B, headroom, ReplayGain, presets and source quality. Do not redesign Audio Lab or replace audio backend.

## 6. Data safety / backup

D11 backup application data, not original music files by default. Reuse verified SQLite snapshot/restore helpers; document library, playlist/favorites, metadata overrides, custom lyrics/art, preferences, profile assets/fonts, EQ presets and history coverage. Distinguish cache from non-reconstructible assets. Backup manifest/version/schema/integrity, safe destination, sufficient storage, validation before restore, transactional/staged replacement with rollback, preserve original backup, report errors; implementation details require design review. Restore should never silently delete source music or enable Host/public exposure. Exclude plaintext credentials, verify DPAPI portability and re-pair/re-authorize on new machine when required; do not claim all Connect identity transfers. Preserve com.losslessplayer.desktop, %APPDATA%/Lossless Player and existing schema until approved migration. Test on isolated profiles, never active real DB. No auto-upload.

## 7. Protected UI and release policy

Keep current Playlist and seven-card Editorial Gallery, Giant Editorial Typography, transitions, Editorial Album Gallery/Coverflow, Dual-Tone Now Playing, Focus Vinyl/tonearm/radial lyrics, theme/font/Profile. Tonearm overlapping lyrics intentional; unintended lyric collision/clipping is defect. No redesign, dashboard, unsolicited new route. Local-first, no ads, mandatory account/cloud or unsolicited telemetry. Music and resource stability over cosmetic changes. Protect original audio and existing Connect security. No native audio rewrite, WASAPI Exclusive/ASIO, Sonic Analysis, Offline Downloads, multiroom, Google Drive or Android implementation now; Google Drive and Android phone/tablet/TV/car remain future roadmap, Android Auto separately researched; no SoundCloud.

## 8. Proposed dependency mapping (not official phase renumbering)

W01 audit complete; W02 integrate research and decisions; W03 information architecture and precise contracts (documentation only while gate blocked). W05 playback semantics and W09 source/permission foundation design precede W04 adapter integration. Backup safety design precedes affected migration. After explicit production authorization, plan small reversible slices: foundations → Library/search/state → contextual personalization → Settings/interactions/Connect UI → refinement. Allocate W10 comprehensive optimization to existing Phase 08 as appropriate, W11 cleanup/backup and W12 packaged acceptance across existing Phase 08/09 according to official roadmap. Do not relabel official Phase 07/08/09 without owner review. Preserve 6.7/6.8 UNKNOWN. No production implementation until applicable entry gate resolved.

## 9. Pending details (not additional approved decisions)

- Exact Search initial context (single chosen result vs ranked result set) and distinction from contextual filters.
- Repeat Once/Twice counter reset, Clear Upcoming vs Repeat All/Auto Continue, manual Next/Previous from Pause, editing/deleting saved playlist during playback.
- Queue invalid entries/revoke handling; cursor revision invalidation and snapshot persistence limits; state retention duration.
- Album evidence hierarchy, unknown metadata, collision handling, migration/relink tests.
- Sleep Timer options, persistence and sleep/wake policy; backup manifest/assets/DPAPI cross-machine recovery; codec pack skips and installer signing channel.
- Exact official W-to-phase mapping and scope 6.7/6.8; FIX4-R3 accepted overall by the owner.

## 10. Traceability and verification

Integrate original research draft files without pretending they are current implementation evidence. Verify 144 IDs exactly once in 40 groups, and map D01–D15 to UX groups, LIB-01…LIB-11, actual audit finding IDs and acceptance tests. Where no 1:1 link exists, explicitly record new decision or gap. Preserve historical findings and evidence. Do not invent source paths/IDs. Keep research traceability structural verification separate from hands-on competitor verification and implementation testing.

Minimum target regression fixtures: source switch while playing; revoke/offline; duplicate tracks/editions; Vietnamese Search parity; filtered/sorted Folder; Play with manual queue; LIFO/batch; 3s threshold; filtered continuation exhaustion; pause/stop races; restore paused valid/missing/revoked; shared setting state and migration; Sleep Timer precedence; backup/restore corruption/rollback; protected UI and low-resource profiling. Use actual acceptance IDs from repository; mark test status pending until executed. Phase 7.1 reports 50k synthetic snapshot 292.98ms, Search 147.25ms, heap delta 147.18MB on i5-14600K/31.65GB, not target laptop performance. No numerical target is newly approved here.
