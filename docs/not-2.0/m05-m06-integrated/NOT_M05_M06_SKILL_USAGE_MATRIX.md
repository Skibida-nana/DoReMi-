# NỐT 2.0 — M05–M06 Skill Usage Matrix

| Skill | Verified Path | Applicability to NỐT 2.0 | Applied To | Outcome / Reason |
|---|---|---|---|---|
| `unslop` | `C:\Users\Admin\.gemini\config\skills\unslop\SKILL.md` | Remove AI template clutter, redundant copy, dead spacing | Android Home (`R06`), Standard Now Playing (`R08`), MiniPlayer (`R07`) | Removed redundant server metadata blurb, eliminated Portrait dead gap |
| `design-taste-frontend` | `C:\Users\Admin\.gemini\config\skills\design-taste-frontend\SKILL.md` | Visual hierarchy, spacing, contrast (adapted for desktop/mobile music player, not SaaS landing) | `R04`, `R06`, `R08`, `R11`, `R12` | Enforced first-viewport music priority & neutral monochrome contrast |
| `taste-copywriting` | `C:\Users\Admin\.gemini\config\skills\taste-copywriting\SKILL.md` | Concise Vietnamese UI copy, clear error/reconnect states | `R01`, `R06`, `MobileConnectClientView.tsx`, `HomePage.tsx` | Clear connect status messages; relocated privacy text to Connect |
| `impeccable` | `C:\Users\Admin\.gemini\config\skills\impeccable\SKILL.md` | Critique, visual consistency, Liquid Glass calibration | `R04`, `R12` | Prevented glass-on-glass card nesting; calibrated border/blur contrast |
| `genjutsu` | `C:\Users\Admin\.gemini\config\skills\genjutsu\SKILL.md` | Motion language, transition continuity, immersive audio feel | `R03`, `R09`, `R10`, `R13` | Independent lyrics/visualizer layers; seamless mode transitions |
| `gsap-core` / `gsap-performance` | `C:\Users\Admin\.gemini\config\skills\gsap-performance\SKILL.md` | Compositor-only `transform`/`opacity`, zero layout thrashing, RAF pause when hidden | `R03`, `R13`, `R14` | Applied compositor rules without adding GSAP dependency (CSS/WAAPI/Canvas suffice) |
| `accessibility-engineering` | `C:\Users\Admin\.gemini\config\skills\accessibility-engineering\SKILL.md` | WCAG 2.2 AA contrast, keyboard slider seek, 48dp touch targets, `prefers-reduced-motion` | `R05`, `R08`, `R11`, `R14` | Verified 3.4:1+ / 4.5:1+ contrast & reduced-motion snap |
