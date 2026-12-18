Implemented FIX6 across five source and test files. **All 15 requested tests passed**, and `npm run lint` passed. The native addon loaded successfully and exported `analyzeTrackSpectrum` as a function. The analyzer worker built and passed its syntax check.

| Modified file | Change |
|---|---|
| `src/main/ipc/register-ipc.ts` | Preserves up to 256 finite waveform bars and clamps finite `liveEnergy` values to 0–1. |
| `src/main/index.ts` | Allows `lossless-media:` in `connect-src` in development and production. |
| `src/main/services/cloud/cloud-library-service.ts` | Recovers synchronized embedded lyrics as `[mm:ss.xx]` lines, matches sidecars by filename stem or normalized title in the actual parent folder, and performs bounded artwork and lyrics extraction on cache misses. |
| `src/main/database/backup-safety.ts` | Supports schemas 10–13 and writes the snapshot’s actual schema version to its manifest. |
| `tests/phase667-fix4-transition-and-warmup.test.ts` | Protects server cleanup when fixture creation fails, including partial benchmark server startup. |

**Build artifacts:** `native/target/nrc04/addon.node` and `out/main/nrc15b-analyzer-worker.js`. I used the Cargo and Electron Vite build steps from the existing configuration. Renderer `.tsx` edits totaled zero.

**Additional verification:** An in-memory cloud fixture passed checks for nested filename and title sidecars, cold artwork recovery, and synchronized lyrics recovery. The transition/warmup suite exited in **1.34 seconds** with **3 passed and 6 failed**. All six failures reported `spawnSync ffmpeg ENOENT` during fixture creation. That run verified cleanup on the failure path. Media assertions requiring FFmpeg remain unverified.

**Build and verification commands** run from the repository root unless shown otherwise:

```powershell
$env:Path = 'C:\Users\Admin\.cargo\bin;' + $env:Path
Set-Location native
cargo build --offline --locked --release --target x86_64-pc-windows-msvc -p not-windows
New-Item -ItemType Directory -Force target/nrc04 | Out-Null
Copy-Item target/x86_64-pc-windows-msvc/release/not_windows.dll target/nrc04/addon.node -Force
node -e "const f=require('./target/nrc04/addon.node').analyzeTrackSpectrum; console.log(typeof f); if(typeof f!=='function')process.exit(1)"
Set-Location ..

node node_modules/electron-vite/bin/electron-vite.js build --config electron.vite.nrc04.config.ts
node --check out/main/nrc15b-analyzer-worker.js
npm.cmd test -- tests/phase710-rc3-ux-and-mini.test.ts tests/phase73-backup-safety.test.ts tests/ecu12-17-cloud-drive.test.ts tests/unified-fix5-recovery.test.ts
npm.cmd test -- tests/phase667-fix4-transition-and-warmup.test.ts
npm.cmd run lint
git diff --check -- src/main/ipc/register-ipc.ts src/main/index.ts src/main/database/backup-safety.ts src/main/services/cloud/cloud-library-service.ts tests/phase667-fix4-transition-and-warmup.test.ts
```

The additional cloud fixture ran through `node --require tsx/cjs -` with the fixture supplied on standard input.