# NRC-04 · Windows audio backend and package

**Status** · PHYSICAL_UAT_REQUIRED. The experimental x64 package built offline. The packaged addon passed live WASAPI shared and exclusive playback under Node. This session's Windows AppContainer ACLs blocked packaged Chromium before JavaScript startup. The package requires an Electron-enabled session for end-to-end IPC and Utility Process acceptance, and a physical setup for hotplug and hardware output verification.

## Implementation

- Windows COM enumerates active render endpoints and registers IMMNotificationClient. The worker refreshes endpoint state on notification and retires the active stream if the selected endpoint is lost or the followed default changes.
- WASAPI reads a bounded PCM ring from its event-driven render thread. File reads and PCM conversion run on the Utility Process worker. Shared playback derives position from submitted frames minus device padding. Exclusive playback uses IAudioClock and tracks which frames are PCM and which are silence. [Microsoft IAudioClock documentation](https://learn.microsoft.com/en-us/windows/win32/api/audioclient/nf-audioclient-iaudioclock-getposition)
- Shared permits Windows format conversion. Exclusive requires an exact accepted WAVEFORMATEXTENSIBLE format. Exclusive format rejection and device contention may try shared output according to the selected fallback policy. Pure Audio requires exclusive and retains unity digital gain and DSP bypass. The signal path reports HARDWARE_OUTPUT_NOT_VERIFIED.
- Main resolves library UUIDs through SQLite and checks the primary renderer frame and ownership lease. The native addon validates the drive of the opened file handle. Playback is available only from the experimental entry with the explicit NRC-04 flag. The NRC-02 checksum worker retains its own opt-in flag and protocol.

## Automated evidence

| Check | Result |
|---|---|
| Rust tests | 10 regular workspace tests and 2 explicit fixture tests passed |
| TypeScript and targeted Electron regression | Lint and 28 tests passed |
| Packaged addon, 16-bit / 44.1 kHz | 7 checks passed. Three active endpoints. Shared playback, pause, seek and drain reached 4.000 s. Exact exclusive playback and IAudioClock drain also reached 4.000 s |
| Packaged addon, 24-bit / 192 kHz | 7 checks passed. Shared playback reached 4.000 s. The endpoint rejected the exact exclusive format and the configured fallback played in shared mode |
| Built worker, Node IPC adapter | 3 checks passed for real worker messages, generation and state transitions, abrupt child crash, and worker timeout retirement |
| Native addon crash isolation | Child abort exited with code 134. Child timeout and crash both left the parent usable |
| Windows Stable | All three binary hashes matched the existing manifest |

The direct packaged-addon shared samples reached their first nonzero clock at 13.59 ms for 16-bit/44.1 kHz and 13.78 ms for 24-bit/192 kHz. The one-second seek-to-drain samples used about 46.9 MiB process RSS and 16 ms or 63 ms process CPU time, respectively. The process values include the Node host and do not measure Electron Utility Process overhead.

The end-to-end Electron launch harness reported an AppContainer install-directory ACL failure in both dev and packaged modes. The packaged result persisted after applying the read/execute grant requested by Electron to the isolated experimental directory. Full regression is tracked separately from the passing targeted suite. [NRC-04 QA logs](../../qa/logs/nrc04/)

## Package

Unsigned x64 unpacked package at qa/packaged/nrc04/win-unpacked. The build uses the installed Electron distribution to avoid a download and skips signing and executable metadata editing. It packages the addon outside ASAR.

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/nrc04/build.ps1
    node scripts/nrc04/verify-addon.mjs qa/packaged/nrc04/win-unpacked/resources/nrc04/addon.node native/target/nrc03-fixtures/wav-16-44100.wav qa/logs/nrc04/packaged-addon.json
    node scripts/nrc04/verify-worker.mjs out/main/nrc04-worker.js native/target/nrc04/addon.node native/target/nrc03-fixtures/wav-16-44100.wav qa/logs/nrc04/worker-node.json
    node scripts/nrc04/verify.mjs 'qa/packaged/nrc04/win-unpacked/NOT NRC-04 Experimental.exe' qa/logs/nrc04/packaged-enabled.json native/target/nrc03-fixtures/wav-16-44100.wav enabled
