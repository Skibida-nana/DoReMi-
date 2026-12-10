# CCA-FIX-01 — Root Cause Analysis Report

**Incident:** `tests/nrc14-cca-connect-e2e.test.ts` ran >2 hours without exiting (`task-162` / `task-187`).  
**Classification:** **Type B — Lifecycle Hang** (plus 4 test/schema mismatches in initial E2E).

## 1. Confirmed Root Cause
1. **Event-Loop Hang (`TCPServerWrap`)**: In `tests/nrc14-cca-connect-e2e.test.ts`, `const blocker = net.createServer()` was opened for the `EADDRINUSE` port-conflict test without a `try { ... } finally { blocker.close(...) }` block. When the assertion on `connect.startHost` failed in ~310 ms, `blocker.close()` was skipped, leaving an active `TCPServerWrap` handle (`process.getActiveResourcesInfo()` = `["PipeWrap","PipeWrap","TCPServerWrap","PipeWrap","ProcessWrap"]`). Because `node --test` waits for all active event-loop handles to close, the process hung indefinitely after printing the failure.
2. **SQLite `query_only` & `app_preferences`**: `PRAGMA lib.query_only = ON` in SQLite applies connection-wide (not per-attached-schema), blocking writes to `connect.db`; `app_preferences(key, value_json, updated_at)` was also needed for `ConnectRepository.setHostPowerPolicy`.
3. **Test Contract Mismatches**: `ConnectHostService.start()` and `ConnectClientService.enrollWithHost()` return error states in `HostSnapshot` / `ConnectClientSnapshot` rather than throwing; `qrDataUrl` is `data:image/svg+xml`; `RemoteLibraryPage` uses `.total`; `LibraryRootRepository.upsertRoot(orig, norm)` takes `normalizedPath` as 2nd argument.

## 2. Targeted Repair
- Wrapped `blocker` and all `SidecarHandle` / `ConnectHostService` / `ConnectClientService` / `DatabaseConnection` lifecycles in deterministic `try/finally` blocks.
- Removed connection-wide `PRAGMA lib.query_only = ON` (relying on `connect_sidecar`'s read-only `TrackRepository`/`ArtworkService`/`LyricsService` adapters) and added `app_preferences` DDL to `initConnectDatabase` in `connect-sidecar.ts`.
- Added step-level instrumentation (`[CCA-E2E][01/12..12/12]`), per-step deadlines (`15–30s`), external watchdog (`scripts/nrc14/run-cca-e2e.mjs`, `180s` overall deadline), and Group I fault-injection + 10x lifecycle repeatability tests.

## 3. Verification
- **3 consecutive runs** of `node scripts/nrc14/run-cca-e2e.mjs`: **3/3 PASS** (`1334 ms`, `1306 ms`, `1326 ms`), natural process exit `code=0`, 0 orphan processes.
