# NVE_IMPLEMENTATION_ROADMAP.md — NỐT Now Playing & Vinyl Redesign

| Phase | Scope | Exit Gate | Status |
|---|---|---|---|
| **NVE-IMP-01** | Foundation & Protection: repo audit, baseline tests, parity matrix, isolated branch `feature/nve-now-playing-redesign`, `docs/nve/` setup | Baseline documented, Stable protected, no unresolved destructive risks | **DONE** (`2026-12-17`) |
| **NVE-IMP-02** | Design System & Shared Controls: NVE tokens, 3-mode state (`standard`/`focus`/`orbital`), shared control consolidation, preference & shortcut contracts | `npm run lint` + shared control parity & state persistence tests PASS | **NEXT** |
| **NVE-IMP-03** | Now Playing Redesign (Mode A): Cinematic Editorial layout, default visible lyrics, adaptive typography, horizontal spectrum, Queue & advanced controls | Mode A matches editorial direction, zero playback regressions | **PENDING** |
| **NVE-IMP-04** | Focus & Orbital Vinyl (Modes B & C): Blurred album atmosphere, refined vinyl/tonearm materials, radial lyrics optimization, visible-arc spectrum, centered Orbital Vinyl + 360° spectrum | Distinct layouts intact, zero lyric collisions, mode switching preserves playback state | **PENDING** |
| **NVE-IMP-05** | Motion & Performance: signature transitions, interruption/cancellation, Reduced Motion, minimize/restore sync, CPU/GPU/RAM benchmarking | Performance evidence & automated regression results documented | **PENDING** |
| **NVE-IMP-06** | Integration & Physical UAT: full automated suites, Feature Parity Matrix verification, packaged smoke, screenshots of all 3 modes, PO UAT checklist, isolated Windows RC | Release candidate ready for Product Owner Physical UAT | **PENDING** |
