# NỐT 2.0 — M06 Final Experience Stabilization + M07 Product Value MVP Coordination Plan

- **Ngày lập:** 2026-12-30
- **Chế độ thực thi:** `ANTIGRAVITY_CODEX_COLLABORATIVE` (thực thi thật qua Antigravity + Codex CLI `codex-cli 0.172.0` / `gpt-6.2-astra`)
- **Primary Integrator / Experience & Integration Lead:** Antigravity
- **Core Engineering Lead:** Codex (`codex exec`)

## 1. Workspaces & Baselines
- **Windows workspace:** `G:\Source code DoReMi\` (branch `feature/not-2.0-m05-m06-integrated`, base `0d7e7cb` + R01–R08 hotfix)
- **Android workspace:** `G:\NOT-Android-Phone\` (branch `feature/not-android-ui-ux-refinement`, base `a7fa244` + R01–R08 hotfix; `versionCode = 10117`, `versionName = "1.0.0-rc.14-hotfix.3"`)
- **Target Android version:** `versionCode = 10118`, `versionName = "1.0.0-rc.14-m06-m07.1"`
- **Protected Stable Reference (Read-only):** `G:\Source code DoReMi\release\v1.2.0\` (`win-unpacked\NOT.exe` SHA-256 `E32CE88968C3C83EF9B1B4173A8B9CEAF1543D9A8A4679D79B13397F450B552E`)
- **Prior Packaged Baseline (Read-only):** `G:\Source code DoReMi\qa\packaged\not-2.0-playback-lyrics-gesture-hotfix\`
- **Target Packaged Output:** `G:\Source code DoReMi\qa\packaged\not-2.0-m06-final-m07-mvp\`

## 2. Skills Inventory & Scope Applied (Section 5 Compliance)
- **`impeccable` v4.13.21** (`C:\Users\Admin\.gemini\config\skills\impeccable\SKILL.md`, `reference/craft-floor.md`): Áp dụng cho refinement UI (UX-02, UX-09 Audio Lab mobile-first, M07 Moments/Adaptive Library UI) theo nguyên tắc *Refinement preserves; redesign replaces*, kiểm tra contrast >= 4.5:1, không gradient text/neon slop, touch target >= 48dp.
- **`unslop`** (`C:\Users\Admin\.gemini\config\skills\unslop\SKILL.md`): Áp dụng cho UX-09 Android Audio Lab & M07 UI để giữ chrome yên tĩnh, 4px spacing grid, nhãn rõ ràng bằng tiếng Việt tự nhiên, bỏ nhiễu thị giác.
- **`genjutsu`** (`C:\Users\Admin\.gemini\config\skills\genjutsu\SKILL.md`): Áp dụng pipeline `cast` cho UX-05/06/08 (chuyển động `transform/opacity` bám ngón tay, không blank frame, tôn trọng `reducedMotion`).
- **`design-taste-frontend` (Taste Skill 2.6)** (`C:\Users\Admin\.gemini\config\skills\design-taste-frontend\SKILL.md`): Áp dụng cho mật độ dashboard/công cụ trên Android Audio Lab mobile-first và trạng thái nguồn Adaptive Library.
- **Ràng buộc:** Không tự ý cài thêm animation library mới; giữ nguyên kiến trúc React/Tailwind/CSS hiện tại.

## 3. Phases & Gates
- **Stage 0:** Pre-edit checkpoints (`checkpoints/pre-edit-win.diff`, `pre-edit-android.diff`), coordination docs, baseline benchmarks (`NOT_M06_M07_PERFORMANCE_BENCHMARK.csv`).
- **Stage 1 (M06 UX-01..UX-11):**
  - Codex Lane 1A: `UX-01`, `UX-03/04`, `UX-10` core pixel/CORS/generation guard, `UX-11` Windows visualizer continuity.
  - Antigravity Lane 1B: `UX-02`, `UX-05/06/07/08` persistent shell + swipe/dismiss + gesture arbitration, `UX-09` Android Audio Lab mobile-first, `UX-10` presentation wiring.
- **Gate G06 (Mandatory before M07 integration):** Cross-review Round 1 (Codex <-> Antigravity) + automated TS/Rust/Kotlin tests + Android emulator stress suite (50x Lyrics/Up Next, 100x mode switch, 50x dismiss, 30x rapid skip, color matrix).
- **Stage 2 (M07-A Moments MVP + M07-B Adaptive Library MVP):**
  - Full-stack feature gates (`moments_mvp`, `adaptive_library_mvp`, default `false` in standard candidate, toggleable in isolated QA/UAT profile).
  - Codex Lane 2A: SQLite migrations (`v16` Windows / `v3` Android), Host `/api/v1/moments*`, lazy cached `content_sha256`, `SourceResolver`, negative gate & migration tests.
  - Antigravity Lane 2B: Feature-gated Moments bookmark/markers/sheet + Adaptive Library concise source badges & UAT toggle.
- **Stage 3 & 4:** Cross-review Round 2, full Windows/Android regression, post-edit benchmark comparison, packaging to `qa/packaged/not-2.0-m06-final-m07-mvp/`, 19 mandatory deliverables, `.ai-context/*` updates.
