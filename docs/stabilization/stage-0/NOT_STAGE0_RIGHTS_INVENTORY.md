# NỐT — STAGE 0 EARLY RIGHTS & DEPENDENCY INVENTORY

- **Stage:** Stage 0 (`FEATURE_FREEZE_ACTIVE — STABILIZATION_MODE`)
- **Date:** 2026-12-26
- **Scope:** Preliminary inventory of NPM, Rust crates, Android Gradle dependencies, native binaries/FFmpeg, fonts, icons, artwork, and third-party assets across `G:\Source code DoReMi` (Windows) and `G:\NOT-Android-Phone` (Android).
- **Important Legal Disclaimer:** Automated dependency/license inspection does **NOT** constitute full legal compliance certification. Every `RISK_IDENTIFIED`, `NEEDS_REVIEW`, `REMOVE_OR_REPLACE`, and `NOT_RUN` item below must be resolved before any public distribution.

---

## 1. Windows Desktop NPM Dependencies (`G:\Source code DoReMi\package.json`)

| Package | Spec / Installed | License | Bundled in App? | In `THIRD_PARTY_NOTICES.md` & `resources/licenses/`? | Status | Distribution Obligations & Unknowns |
|---|---|---|---|---|---|---|
| `electron` | `^45.4.1` / `45.4.1` | MIT (+ Chromium BSD-3-Clause, LGPL/MPL components) | Yes (runtime) | Yes (`LICENSE.electron.txt`, `LICENSES.chromium.html`) | `VERIFIED` | Ship Electron/Chromium license files (handled by `electron-builder`). |
| `react` | `^19.0.1` / `19.3.1` | MIT | Yes (renderer) | Yes (`react/LICENSE`) | `VERIFIED` | Retain MIT copyright notice. |
| `react-dom` | `^19.0.1` / `19.3.1` | MIT | Yes (renderer) | Yes (`react-dom/LICENSE`) | `VERIFIED` | Retain MIT copyright notice. |
| `better-sqlite3` | `^13.2.0` / `13.2.0` | MIT (+ SQLite Public Domain) | Yes (`asarUnpack`) | Yes (`better-sqlite3/LICENSE`) | `VERIFIED` | Retain MIT notice; includes native `.node` addon. |
| `music-metadata` | `^12.8.0` / `12.8.1` | MIT | Yes (main/asar) | Yes (`music-metadata/LICENSE.txt`) | `VERIFIED` | Retain MIT notice; transitive deps (`strtok3`, `file-type`, etc.) not individually enumerated in `THIRD_PARTY_NOTICES.md`. |
| `@mgz-dev/alac` | `^0.1.1` / `0.1.1` | MIT (`LICENSE` + `NOTICE` present) | Yes (main/asar) | Partial (`LICENSE` copied, **`NOTICE` NOT copied** in `electron-builder.yml`) | `NEEDS_REVIEW` | Package contains an Apache/Apple ALAC `NOTICE` file alongside MIT `LICENSE`; include `NOTICE` in `resources/licenses/` and verify provenance. |
| `lucide-react` | `^0.546.0` / `0.546.0` | ISC | Yes (renderer) | Yes (`lucide-react/LICENSE`) | `VERIFIED` | Retain ISC notice. |
| `@fontsource/poppins` | `^5.3.0` / `5.3.0` | OFL-1.1 | Yes (`mini-player-main.tsx`) | Yes (`@fontsource/poppins/LICENSE`) | `VERIFIED` | OFL-1.1 permits commercial bundling; cannot sell font standalone or use Reserved Font Name for modified derivative. |
| `jsqr` | `^1.4.0` / `1.4.0` | Apache-2.0 | Yes (renderer) | Yes (`jsqr/LICENSE`) | `VERIFIED` | Retain Apache-2.0 license notice. |
| `qrcode` | `^1.5.4` / `1.5.4` | MIT | Yes (renderer) | Yes (`qrcode/license`) | `VERIFIED` | Retain MIT notice. |
| `electron-updater` | `^6.8.11` / `6.8.11` | MIT | **Yes** (`windows-update-provider.ts`) | **NO — MISSING from `THIRD_PARTY_NOTICES.md`, `electron-builder.yml` licenses filter, and `AboutSection.tsx`** | `RISK_IDENTIFIED` | Must add `electron-updater` (MIT) and its bundled transitive deps (`js-yaml`, `lodash.isequal`, `semver`, `lazy-val`, etc.) to `THIRD_PARTY_NOTICES.md` & `electron-builder.yml`. |
| `devDependencies` (`@electron/rebuild`, `@tailwindcss/vite`, `@types/*`, `@vitejs/plugin-react`, `electron-builder`, `electron-vite`, `tailwindcss`, `tsx`, `typescript` [Apache-2.0], `vite`) | See `package.json` | MIT (all except `typescript`: Apache-2.0) | Build-time only | Not required at runtime | `VERIFIED` | Build toolchain only; no copyleft build deps. |
| Transitive `node_modules` packed into `app.asar` | Full tree | Not audited individually | Yes | Not listed individually | `NOT_RUN` | Run automated SBOM / license scanner (`license-checker` / CycloneDX) on production `node_modules` before public release. |

*Note:* `G:\Source code DoReMi\THIRD_PARTY_NOTICES.md` header still references `1.0.0-rc.9` and product name `DoReMi`.

---

## 2. Rust Native Core (`G:\Source code DoReMi\native` & `G:\NOT-Android-Phone\native`)

Verified offline via `cargo metadata --format-version 1 --offline --locked` (**78 external crates** in both workspaces):

| Crate / Group | Version | License | Bundled? | Status | Distribution Obligations & Risks |
|---|---|---|---|---|---|
| `not-audio`, `not-core`, `not-windows`, `not-android-jni` | `0.1.0` | In-repo (`publish = false`, no `license` field) | Yes (`resources/nrc04/addon.node` on Windows; `libnot_core.so` on Android) | `NEEDS_REVIEW` | First-party code; add explicit workspace license metadata. |
| **`symphonia` suite (9 crates)**: `symphonia`, `symphonia-bundle-flac`, `symphonia-codec-alac`, `symphonia-codec-pcm`, `symphonia-core`, `symphonia-format-isomp4`, `symphonia-format-riff`, `symphonia-metadata`, `symphonia-utils-xiph` | `0.5.5` | **MPL-2.0** (file-level weak copyleft) | **YES** — statically linked into distributed `addon.node` & `libnot_core.so` | `RISK_IDENTIFIED` | **CRITICAL OMISSION:** Completely absent from `THIRD_PARTY_NOTICES.md` and `resources/licenses/` on **both** Windows and Android. MPL-2.0 permits linking in proprietary binaries, **provided** recipients are informed that Covered Software is under MPL-2.0 with instructions on how to obtain its source code, notices are preserved, and any modified MPL-2.0 files are made available under MPL-2.0. |
| `napi` / `napi-derive` / `napi-sys` / `napi-build` / `napi-derive-backend` + `convert_case`, `extended`, `generic-array`, `slab` (9 crates) | `napi@3.16.3`, `napi-derive@3.7.2` | MIT | Yes (`addon.node`) | `NEEDS_REVIEW` | Missing from `THIRD_PARTY_NOTICES.md`; add attribution. |
| `windows` & `windows-core` (`0.58.0`) + 46 `MIT OR Apache-2.0` crates (`futures@0.3.34`, `libc@0.2.191`, `log`, `arrayvec`, etc.) | See `Cargo.lock` | `MIT OR Apache-2.0` | Yes (statically linked, except proc-macro/dev crates) | `NEEDS_REVIEW` | Permissive; missing from `THIRD_PARTY_NOTICES.md`. Generate Rust third-party notices via `cargo-about` / `cargo-license`. |
| `encoding_rs` | `0.8.44` | `(Apache-2.0 OR MIT) AND BSD-3-Clause` | Yes (via `symphonia-metadata`) | `NEEDS_REVIEW` | BSD-3-Clause attribution required in binary distributions; missing from `THIRD_PARTY_NOTICES.md`. |
| `libloading` (`0.9.1`, ISC), `memchr` (`2.8.3`, Unlicense/MIT), `bytemuck` (`1.25.2`, Zlib/Apache-2.0/MIT) | See `Cargo.lock` | ISC / Unlicense-MIT / Zlib | Yes | `NEEDS_REVIEW` | Permissive; missing from `THIRD_PARTY_NOTICES.md`. |
| `unicode-ident` | `1.0.27` | `(MIT OR Apache-2.0) AND Unicode-3.0` | Build/proc-macro only | `VERIFIED` | Build-time only (`syn` dep). |

---

## 3. Android Gradle & Bundled WebView Assets (`G:\NOT-Android-Phone`)

| Item | Path / Version | License | Bundled in APK? | Status | Distribution Obligations & Risks |
|---|---|---|---|---|---|
| AndroidX Core/AppCompat/Activity/WebKit/Browser/DocumentFile | `core-ktx:1.15.0`, `appcompat:1.7.0`, `activity-ktx:1.9.3`, `webkit:1.12.1`, `browser:1.8.0`, `documentfile:1.0.1` (`android/app/build.gradle.kts`) | Apache-2.0 | Yes | `NEEDS_REVIEW` | Apache-2.0 attribution required; missing from `THIRD_PARTY_NOTICES.md`. |
| AndroidX Media3 (`exoplayer`, `session`, `common`, `datasource`) | `1.5.1` | Apache-2.0 | Yes | `NEEDS_REVIEW` | Apache-2.0 attribution required; standard Media3 (no FFmpeg extension). |
| ZXing Core (`com.google.zxing:core`) | `3.5.3` | Apache-2.0 | Yes | `NEEDS_REVIEW` | Apache-2.0 attribution required; missing from Android notices. |
| Android Test Deps (`junit:4.13.2`, `org.json:20240303`) | `testImplementation` | EPL-1.0 / JSON License | **No** (unit test only) | `VERIFIED` | Test-only; verify `org.json` ("Good, not Evil" license) never enters `implementation`. |
| Bundled WebView Renderer Assets (`android/app/src/main/assets/dist/*`) | 58 files (`react`, `lucide-react`, `@fontsource/poppins`, etc.) | MIT / ISC / OFL-1.1 | Yes | `NEEDS_REVIEW` | APK currently ships without an Android-specific `THIRD_PARTY_NOTICES` asset. |
| Android JNI Native Libs (`jniLibs/{arm64-v8a,armeabi-v7a,x86_64}/libnot_core.so`) | Built from `native/crates/not-android-jni` | **MPL-2.0 (`symphonia`)** + BSD-3-Clause + MIT/Apache-2.0 | Yes | `RISK_IDENTIFIED` | Same MPL-2.0 & BSD-3-Clause notice gap as Windows `addon.node`. |
| `G:\NOT-Android-Phone\THIRD_PARTY_NOTICES.md` | Verbatim copy of Windows `1.0.0-rc.9` notice file | Stale / inaccurate for Android | No | `REMOVE_OR_REPLACE` | Replace with accurate Android-specific notices covering AndroidX/Media3, ZXing, Kotlin stdlib, WebView JS deps, and Rust `libnot_core.so` (`symphonia` MPL-2.0). |
| Gradle transitive runtime dependency tree | Full tree | Not audited individually | Yes | `NOT_RUN` | Run `./gradlew :app:dependencies --configuration releaseRuntimeClasspath` + OSS license report. |

---

## 4. Native Binaries, Codecs & FFmpeg

| Item | Path / Version | License | Bundled? | Status | Obligations & Risks |
|---|---|---|---|---|---|
| Codec Manifest | `resources/codecs/manifest.json` (`2026.03.13`, schema v2) | Project file | Yes | `VERIFIED` | Confirmed **0 binary `.exe` files** in `resources/codecs/`. |
| **FFmpeg / FFprobe (`host-service.ts:2494`)** | External (tested with `9.1`, `expectedSha256: null`) | **LGPL-2.1+ or GPL-2.0+/GPL-3.0** (`full_build` is GPL-3.0!) | **NOT bundled** in `resources/codecs/` | `RISK_IDENTIFIED` | Uncommitted `src/main/services/connect/host-service.ts:2494` hardcodes developer path `'D:\\ffmpeg-2026-11-23-git-05c674c913-full_build\\bin\\ffmpeg.exe'` (`full_build` = GPL-3.0) and unvetted `'ffmpeg'` fallback. Never bundle a GPL `full_build`; remove hardcoded path and enforce Trust Policy / LGPL-only auditing if ever bundled. |
| Proprietary/Restricted Encoders (`qaac`, `CoreAudioToolbox.dll`, `fhgaacenc`, `nsutil.dll`, `enc_fhgaac.dll`, `fdkaac`, `takc.exe`) | Manifest-only metadata | Proprietary / Non-redistributable / FDK-AAC | **NOT bundled** | `VERIFIED` | Correctly marked non-redistributable in `manifest.json`; never bundle. |
| FOSS External Encoders (`flac`, `opusenc`, `oggenc`, `wavpack`, `mac`, `refalac`, `lame`, `mpcenc`) | Manifest-only metadata | BSD-3-Clause / Apache-2.0 / LGPL-2.0+/2.1 | **NOT bundled** | `VERIFIED` | External user-provided CLI only; `expectedSha256` is `null` (not verified). |

---

## 5. Fonts, Icons, Artwork, Branding & Third-Party Assets

| Asset Category | Exact Path(s) | License / Origin | Bundled? | Status | Obligations & Risks |
|---|---|---|---|---|---|
| **Unreferenced AI Studio Files (`public/assets/aistudio/`)** | `image_5b9390c8.png` (200 KB), `image_79333423.png` (787 KB), 3 `Paste_November_23__2026_*` files | Unknown / AI Studio raw exports | **No** (Vite `root` is `src/renderer`) | `REMOVE_OR_REPLACE` | Unreferenced scratch/prototype files with unknown image provenance sitting in repo `public/`. Remove or move out of repo after PO approval. |
| Brand Assets & Icons | `assets/branding/**`, `build/icon.{ico,png}`, `build/tray.{ico,png}`, `build/brand/**`, `src/renderer/src/assets/brand/**`, `src/renderer/public/favicon.{ico,svg}` | First-party NỐT (`n.` / `nốt.`) geometric SVGs & rasterized PNG/ICO | Yes | `VERIFIED` | First-party generated assets (`scripts/generate-cross-platform-brand-assets.cjs`, `scripts/rasterize-brand-assets.cjs`). |
| Default Artwork | `src/renderer/src/assets/default-artwork.ts` | First-party inline SVG data URI | Yes | `VERIFIED` | Zero external URLs or stock images. |
| Fonts | `@fontsource/poppins` (OFL-1.1); CSS stacks in `recap-tokens.css` & `recap-service.ts` (`Be Vietnam Pro`, `Barlow Condensed`, `Inter`, `system-ui`) | OFL-1.1 (`@fontsource/poppins`) + OS system fonts + user-imported custom fonts | `@fontsource/poppins` only | `VERIFIED` | No bundled `.woff`/`.ttf` for Be Vietnam Pro/Inter/Barlow; no Google Fonts CDN links; CSP `font-src 'self' lossless-media:` enforces offline-only. |
| Sample Audio / Prototype Catalog | `src/renderer/src/data/prototype-catalog.ts` | Type definitions + `DEFAULT_CATALOG_PALETTE` only | Types erased at build | `VERIFIED` | Zero bundled sample audio files or copyrighted stock artwork. |

---

## 6. Pending Verification Actions (`NOT_RUN`)

1. Run automated transitive NPM license scan (`license-checker` / CycloneDX SBOM) over production `node_modules` for both Windows and Android WebView builds.
2. Run `./gradlew :app:dependencies --configuration releaseRuntimeClasspath` on `G:\NOT-Android-Phone\android` to audit transitive Kotlin/AndroidX/Guava licenses.
3. Verify reproducible SHA-256 provenance of prebuilt `addon.node` and `libnot_core.so` against audited `Cargo.lock` commits.
4. Code signing: Windows builds are `UNSIGNED_BUILD` (no Authenticode cert); Android release signing uses local `keystore.properties` (excluded from git).
