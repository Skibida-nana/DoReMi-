# ECU_CROSS_PLATFORM_STRATEGY.md — Cross-Platform Architecture Strategy

## 1. Shared Modules (`src/shared/` & `native/crates/not-audio`, `not-core`)
| Shared Component | Location | Windows | Android Phone/Tablet | Android TV | Android Car | iOS (Future) |
|---|---|---|---|---|---|---|
| **Motion Tokens & Presets** | `src/shared/contracts/motion-tokens.ts` | Full | Full/Balanced | Balanced/Lite + D-pad focus | Static/Reduced (driving safe) | SwiftUI/RN token mirror |
| **Listening Event Schema** | `src/shared/types/listening-history.ts` | SQLite `v11` | SQLite / Room mirror | SQLite / Room mirror | Read/write minimal events | CoreData/SQLite mirror |
| **Recap & Audiophile Engine** | `src/shared/utils/recap-engine.ts` | Direct TS | Shared WebView / JS | Shared WebView / JS | **Disabled while driving** | Shared JS/Swift port |
| **Track Identity & Source Contract** | `src/shared/contracts/library-source.ts` | Direct TS | Direct TS | Direct TS | Direct TS | Contract mirror |
| **Rust Audio & Policy Core** | `not-audio`, `not-core` | NAPI-RS (`not-windows`) | JNI (`NotRustBridge.kt`) | JNI (`NotRustBridge.kt`) | JNI | C-ABI / Swift |

## 2. Platform-Specific Adapters
- **OAuth:** Windows uses System Browser + PKCE + Loopback (`127.0.0.1`); Android Phone/Tablet uses AppAuth / Custom Tabs; Android TV cannot use Device Flow for `drive.readonly` (requires companion phone QR auth or server-assisted token handoff if ever enabled).
- **Secure Storage:** Windows uses `electron.safeStorage` (DPAPI); Android uses `EncryptedSharedPreferences` / Android Keystore; iOS uses Keychain.
- **Audio Output:** Windows uses WASAPI Shared/Exclusive (`not-windows`) + WebAudio; Android uses Media3 / ExoPlayer + `AudioTrack` (`NotPlaybackService.kt`).
- **Android / iOS Isolation:** Zero changes to `G:\NOT-Android` during Windows ECU phases.
