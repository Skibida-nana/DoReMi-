# NVE_REFERENCE_INDEX.md — Visual & Design Reference Audit

> **Policy (Directive Section 03 & IMP-02 Section 14):** Record missing local reference assets honestly. Do not fabricate reference assets or invent an alternative approved design. The Product Owner's latest Focus Vinyl instruction takes precedence over Prototype V5 for Focus Vinyl.

| Reference | Status | Local Path / Evidence | Usage & Precedence |
|---|---|---|---|
| **1. NVE-10 Prototype V5** | `MISSING_LOCALLY` | Not present in repository (`src/renderer/src/data/prototype-catalog.ts` is unrelated catalog data) | Visual/interaction direction taken from written NVE Master Implementation Directive. |
| **2. Approved Original Focus Vinyl Screenshot** | `PRESENT` | [focus-vinyl-dark.png](../../qa/ui-baseline/rc9-uat-fix.3/focus-vinyl-dark.png) · [now-playing-dark.png](../../qa/ui-baseline/rc9-uat-fix.3/now-playing-dark.png) · [mini-player-dark.png](../../qa/ui-baseline/rc9-uat-fix.3/mini-player-dark.png) + live `FocusMinimalLyrics.tsx` / `NowPlayingPage.tsx` | Authoritative baseline for Mode B (Focus Vinyl). Protected against flattening or replacement with Orbital. |
| **3. Ten Design Moodboard References** | `MISSING_LOCALLY` | Not present in repository | Competitor inspiration principles (Apple Music, Spotify, Plexamp, MD Vinyl, Poweramp, Roon) applied per written Directive Section 10. |
| **4. Final NVE-12 Specification** | `MISSING_LOCALLY` *(Written Directive + `MASTER.md` used)* | External `NVE-12` file absent; local baseline: [MASTER.md](../../../design-system/not-immersive-editorial/MASTER.md) (`v2.0`) + NVE Master Implementation Directive | Used as written specification for IMP-02..IMP-06; visual approval of IMP-03/IMP-04 requires Product Owner Physical UAT evidence. |
