# NỐT 2.0 — M05–M06 Technical Regression Report (R17)

| Suite | Command | Scope | Result |
|---|---|---|---|
| Windows Rust Workspace | `cargo test --manifest-path native/Cargo.toml --workspace` | `not-audio`, `not-connect`, `not-core`, `not-storage`, `not-windows`, `not-windows-audio` (incl. `waveform.rs` & `dsp.rs` tests + `m03_engine_dsp_wasapi_stress`) | **PASS** |
| Windows Tauri Crate | `cargo test --manifest-path tauri-m04/src-tauri/Cargo.toml` | Tauri commands, M03/M04/M05 bridges | **PASS** |
| Windows TypeScript & Node Tests | `npx tsc --noEmit`, `tsc -p tauri-m04/tsconfig.json --noEmit`, `node --import tsx --test tests/m05-hotfix01-alac-and-connect-parity.test.ts tests/m05-m06-design-and-theme.test.ts tests/dynamic-color.test.ts` | Type safety + 6 targeted tests (ALAC/Connect parity, monochrome/complementary theme, Static Waveform) | **PASS (6/6)** |
| Android TypeScript & Node Tests | `npx tsc --noEmit`, `node --import tsx --test tests/m05-hotfix02-reconnect-loop.test.ts tests/m05-m06-design-and-theme.test.ts tests/android-rc12-regressions.test.ts tests/android-rc14-hotfix02-regressions.test.ts tests/android-rc14-regressions.test.ts tests/dynamic-color.test.ts` | Type safety + 26 targeted tests (R01 reconnect loop, R03/R09 Focus Vinyl geometry, R06/R07 Home/MiniPlayer, R11 monochrome/complementary theme, RC12/RC14) | **PASS (26/26)** |
| Android Gradle Unit Tests | `.\gradlew.bat :app:testDebugUnitTest` | Kotlin unit tests & `NotDspAudioProcessor` / `NotConnectClient` | **PASS (BUILD SUCCESSFUL)** |
