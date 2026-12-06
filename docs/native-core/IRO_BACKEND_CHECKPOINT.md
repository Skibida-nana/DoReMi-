# IRO backend checkpoint

Agent A implemented the NRC-05–07 backend on `feature/nrc-windows-native-core`. The [resource contract](./IRO_RESOURCE_CONTRACT.md) and [TypeScript schema](../../src/shared/types/iro-resource.ts) were published first under `CONTRACT_READY`.

| Stage | Backend result |
| --- | --- |
| NRC-05 | Frame-aligned PCM sizing, refill hysteresis, endpoint rebuffering and drain states, and latest-wins queued seeks. Each executed seek retires the previous decoder revision. |
| NRC-06 | Portable policy engine and budget manager, protected active PCM and staging, fixed 64 KiB source read cache, and versioned worker snapshots at a 500 ms cadence. Main integration uses `updateNativeAudioResourcePolicy` and `getNativeAudioResourceMetrics` from `src/main/native/audio-ipc.ts`. |
| NRC-07 | One reusable, bounded PCM conversion allocation per decoder. WASAPI refill reads that allocation directly. Recovery reclaims it when output releases. Stop drops the decoder and read cache, and utility process exit releases its remaining allocations. |

## Verification

- Rust format and Clippy with warnings denied passed. Rust tests passed **16/16** with the ignored fixture checks enabled, including the concurrent ring test, corrupted input rejection and eight WAV/FLAC/ALAC comparisons.
- TypeScript checking and the targeted Node and Electron-as-Node suites passed **15/15 each**. The built worker integration used actual WASAPI via the native addon in both runtimes. The addon regression passed **7/7**, including Shared and Exclusive render and drain on this Windows host.
- The ten-seek burst returned nine stale replies, completed once at **0.9 s**, and preserved pause at revision **1**. An additional wrong-generation seek brought the rejection counter to **10**.
- The 44.1 kHz stereo run used **16,384 frames** with **8,192 / 12,288** low/high watermarks and recorded zero underruns during the observed pressure interval. Recovery kept the active ring at **64 KiB** and resized it to **32 KiB** at the next resume. Owned scratch fell from **4,608 bytes** to **0 bytes** after pressure and pause. The Rust lifecycle test exercised **128 revisions**, reading **918,528 source bytes** and writing **259,848 PCM bytes** into reused capacity.
- A full Electron utility-process launch was blocked by the Windows AppContainer install-directory ACL check. The Electron-as-Node suite used an IPC adapter for the built worker. Packaged integration, physical soak and comparative performance remain Stage 6–9 work.

The backend self-review covered endpoint retries, resource accounting, stale requests, and teardown. The budget covers the tracked native allocations. The run establishes functional behavior on the host and leaves hardware fidelity verification pending.

## Reproduction

Run `cargo fmt --check`, `cargo clippy --offline --locked --all-targets -- -D warnings` and `cargo test --offline --locked -- --include-ignored` from `native/`. The fixture checks use `native/target/nrc03-fixtures/` by default. Build the addon with `cargo build --offline --locked --release -p not-windows` and place the resulting DLL as `addon.node` beside the ESM bundle of `src/main/native/audio-worker.ts` named `audio-worker.mjs`. Point `DOREMI_IRO_BACKEND_BUILD` at that directory and `DOREMI_IRO_BACKEND_FIXTURE` at the fixture WAV. Run `tests/nrc07-backend-worker.test.ts` with the existing Node or Electron test runner.

Evidence in `qa/logs/iro/` includes `backend-rust-tests.txt`, `backend-node-tests.txt`, `backend-electron-tests.txt`, `backend-addon-regression.json` and `backend-electron-utility.json`.
