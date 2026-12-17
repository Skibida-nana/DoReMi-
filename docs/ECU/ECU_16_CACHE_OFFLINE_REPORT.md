# ECU-16 — Cloud Cache & Offline Music Report

- **Status:** `COMPLETE_MOCK_VERIFIED`
- **Module:** [cloud-cache-service.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/services/cloud/cloud-cache-service.ts)
- **Summary:** Separates LRU-evictable Temporary Streaming Cache (default `1 GiB`, configurable `512 MiB`–`10 GiB`) from Pinned Offline Music; atomic `.tmp` -> final rename with byte-size & MD5 verification; active-track & pinned-file protection; account-isolated cleanup on disconnect.
