# ECU-15 — Cloud Audio Report

- **Status:** `COMPLETE_MOCK_VERIFIED_LIVE_PENDING_OWNER_AUTH`
- **Modules:** [cloud-media-service.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/services/cloud/cloud-media-service.ts), [audio-protocol.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/services/audio-protocol.ts), [media-protocol.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/shared/contracts/media-protocol.ts)
- **Summary:** Internal `lossless-media://gdrive-track/<accountId>/<fileId>` transport with Main-process-only OAuth headers, HTTP `200`/`206`/`416` Range support, bounded exponential backoff (`429`/`5xx`), path traversal & disconnected-account rejection, and bit-exact byte parity.
