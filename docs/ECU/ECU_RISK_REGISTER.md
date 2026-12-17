# ECU_RISK_REGISTER.md — Risk Register

| ID | Risk | Severity | Likelihood | Mitigation | Affected Phases |
|---|---|---|---|---|---|
| `ECU-R01` | **Google OAuth `Testing` mode 7-day refresh token expiry** | High | High | Document GCP `In Production` toggle for personal use; handle `invalid_grant` gracefully with reconnect prompt. | ECU-12, ECU-13 |
| `ECU-R02` | **Public distribution with `drive.readonly` triggers Google CASA security audit** | High | Medium | Keep NỐT personal-use; if public distribution is ever desired, plan CASA Tier 2/3 or `drive.file` Picker flow. | ECU-12..20 |
| `ECU-R03` | **OAuth access token expiry (`3600s`) mid-stream during long FLAC playback** | Medium | High | Proactive single-flight token refresh (`expires_at - 120s`) + automatic `401` retry once in `GoogleDriveStreamAdapter`. | ECU-15 |
| `ECU-R04` | **Google Drive API `429`/`403` rate limiting during large folder scan** | Medium | Medium | Bounded concurrency (`<= 2`), `changes.list` incremental sync, truncated exponential backoff with jitter. | ECU-14, ECU-15 |
| `ECU-R05` | **UI animations causing audio underruns or Focus Vinyl regression** | High | Low | Strictly GPU-composited `transform`/`opacity`, `data-app-hidden` pause, ADPO pressure downgrade, preserve `ADR-057`. | ECU-03..07 |
| `ECU-R06` | **Dev ECU builds accidentally mutating Stable `%APPDATA%\Lossless Player\library.db`** | Critical | Low | Keep `isPackaged = false` on `%APPDATA%\lossless-player` + add `NOT_ECU_USER_DATA` isolation for packaged QA builds. | ECU-02..19 |
