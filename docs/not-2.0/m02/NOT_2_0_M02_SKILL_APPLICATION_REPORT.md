# NỐT 2.0 M02 — Design Skill Readiness & Concrete Application Report (M02-U01)

## 1. Installed Skill Verification

| Skill | Verified Local Path | Version / Credit | Primary Role in M02 |
|---|---|---|---|
| **Unslop** | `C:\Users\Admin\.gemini\config\skills\unslop\SKILL.md` (+ `references/signs.md`, `references/tokens.md`) | `CC-BY-4.0`, Damir Sokolovsky (`@heydamir`) | 9-pass redline audit (Spacing → Color → Icons → Copy → Type → Layout → Details → Visuals → Motion) eliminating AI-template chrome slop without flattening product soul. |
| **TasteSkill** (`design-taste-frontend`) | `C:\Users\Admin\.gemini\config\skills\design-taste-frontend\SKILL.md` | **Taste Skill 2.6** | Art direction & composition discipline (`Dashboard/App` workspace mode: start inside the task, quiet chrome, real hierarchy, genuine material, visual choice previews, keyboard/reduced-motion discipline). |
| **Taste Copywriting** | `C:\Users\Admin\.gemini\config\skills\taste-copywriting\SKILL.md` | Companion skill | Plain 2–4 word action verbs, single-language consistency, specific error causes + named retry actions, zero fake claims or hype words. |

## 2. Explicit Adaptations for a Personal Music Player (Not SaaS / Landing Page)

| Skill Rule | Adjustment Made for NỐT 2.0 | Rationale |
|---|---|---|
| Unslop: *"Remove all radial washes & glass"* | **Scoped by surface zone:** Remove ambient purple washes from **Functional** views (`Library`, `Search`, `Connect`, `Settings`) and fallback-artwork states; **preserve** subtle real-artwork atmosphere (`--ambient-rgb`) and 7-Layer Adaptive Glass in **Editorial** (`Home`, `Playlists`) and **Immersive** (`Now Playing`). | NỐT is a hi-fi listening room where album covers set mood; wiping all atmosphere would create a sterile enterprise spreadsheet. |
| Unslop: *"Avoid circular/curved geometry"* | **Exempt Protected Listening Surfaces:** Focus Vinyl curved-arc lyrics (`FIX3` baseline), Orbital 360° ring, and Editorial 7-card 2D gallery remain 100% protected. | Explicitly protected by `NOT_PROTECTED_FEATURE_CONTRACT.md` and `AGENTS.md` Focus Vinyl Preservation Policy. |
| TasteSkill 2.6: *"8+ distinct landing sections"* | Use TasteSkill's **Dashboard / Tool** rule (*"Start inside the task. No section quota."*) rather than marketing landing page rules. | NỐT is an offline desktop/mobile player, not a promotional website. |
| Taste Copywriting: *"B2 English / German du/Sie"* | Apply plain-language, 2–4 word verb-object, and error-clarity principles to **natural Vietnamese** (primary) and **English** (secondary), removing mixed VI/EN strings and parenthetical translations. | Matches NỐT's actual user base and i18n architecture (`vi.ts` / `en.ts`). |

## 3. Concrete Decisions Driven Directly by Each Skill in M02

1. **Unslop Pass 1–2 (Spacing & Color) → Applied to ALL 3 Concepts & Tauri POC:**
   - Replaced `#8B5CF6` violet default + idle purple background glow with tinted neutral ramps derived from NỐT's listening-room world (`Graphite/Obsidian` `#0F0F10–#232325`, `Warm Listening Room` `#12110F–#262421`, `Studio Slate` `#111316–#22262C`) + Warm Stone `#A69B87` signature accent.
   - Enforced strict 4px grid spacing and unified track row heights (`56px` desktop / `64px` Android touch) + nested radius math (`outer - padding >= 4px`).
2. **Unslop Pass 3–5 (Icons, Copy, Type) → Applied across UI Audit, IA, & Prototypes:**
   - Removed all 9 `Sparkles` icons (`✨`); standardized `lucide-react` `16/18px` `strokeWidth=1.5–1.75` aligned to text roles.
   - Converted ALL-CAPS wide-tracked labels (`KHÁM PHÁ BỘ SƯU TẬP`, `ĐÃ PHÁT`, `THỜI LƯỢNG`) to calm sentence case; capped headings at weight `500–600`; enforced `tabular-nums` on every duration, sample rate, bit depth, and track count.
3. **Unslop Pass 6–9 (Layout, Details, Visuals, Motion) → Applied to Prototypes & Interaction Contract:**
   - Differentiated pills (MiniPlayer & primary Play button only) from standard controls (`8–10px` radius) and cards (`12–16px` radius).
   - Fixed fallback-artwork purple donut wash by rendering a clean typographic monogram/vinyl sleeve placeholder when `isFallback = true`.
   - Replaced `transition-all`, `animate-pulse`, and card `hover:scale` with single easing `cubic-bezier(0.22, 1, 0.36, 1)` on `transform`/`opacity`/`background-color`/`border-color` only.
4. **TasteSkill 2.6 → Drove True Structural Divergence Across Concepts A, B, and C:**
   - Defined NỐT's 5-line Art Direction (*Listening Room — quiet, tactile, editorial, unhurried; signature Warm Stone `.`*) and forced Concepts A, B, and C to differ in **spatial architecture, primary task entry, and listening hierarchy** — never superficial re-skinning.
5. **Taste Copywriting → Rewrote 16 Concrete UI Strings (`NOT_2_0_M02_UI_UX_AUDIT.md §4C`):**
   - Eliminated `Chào buổi tối, NỐT Listener`, `MÁY TÍNH NÀY` on phones, raw `Error invoking remote method...`, `(ECU-02 QA)` / `(Dev)` labels, trailing periods on empty headings, and mixed EN/VI buttons (`Import`/`Sửa`, `Lyrics`/`Quay lại`).
