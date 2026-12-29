# NỐT 2.0 — M05–M06 Decision Log

| ID | Decision | Rationale | Status |
|---|---|---|---|
| D-M06-01 | Do not add GSAP or external animation packages; use existing CSS/WAAPI/Canvas `NveSpectrumCanvas` | Design Heritage Lock & `gsap-performance` / `R13` forbid unnecessary animation dependencies when CSS/WAAPI/Canvas suffice | APPROVED |
| D-M06-02 | Lock Android Focus Vinyl State-0 disc size and position regardless of lyrics open/close | Product Owner explicitly approved current Android disc size | APPROVED |
| D-M06-03 | Static Waveform bars have ZERO live animation; only Live Audio Visualizers animate | Product Owner requirement (`R05` & `R13`) | APPROVED |
| D-M06-04 | Use monotonic `sessionEpoch` + single-flight snapshot coalescing in `android-api-shim.ts` | Prevents stale `refreshSnapshots` from overwriting `explicitlyDisconnected` state | APPROVED |
