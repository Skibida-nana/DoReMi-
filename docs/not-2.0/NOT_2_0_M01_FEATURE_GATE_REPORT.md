# NỐT 2.0 — M01 Feature Freeze Gate & Compliance Report

**Workstream:** `M01-R07` (`STG0-09`, `STG0-14`)  
**Windows Commit:** `db76bf4` (`fix/not-2.0-m01-stabilization`)  
**Android Commit:** `c77bc5c` (`fix/not-2.0-m01-android-stabilization`)

## 1. Candidate Feature Freeze (`STG0-14`)
- Created `src/shared/contracts/feature-gates.ts` in both Windows and Android repositories exporting:
  - `isCandidateFeatureFreezeEnabled(env?)` (`NOT_CANDIDATE_FEATURE_FREEZE === '1'`)
  - `getCandidateFeatureGates(env?)` -> `{ remoteInternet, googleDrive, recap }`
  - `assertCandidateFeatureEnabled(feature, env?)` -> throws `FEATURE_GATED_IN_CANDIDATE: <feature>`
- **Windows Enforcement**:
  - `src/main/ipc/register-ipc.ts`: `RECAP_GET_SNAPSHOT`, `RECAP_SAVE_ARCHIVE`, `CLOUD_IMPORT_OAUTH_CLIENT`, `CLOUD_CONNECT`, `CLOUD_ADD_FOLDER`, `CLOUD_START_DOWNLOAD`, `CONNECT_HOST_ENABLE_REMOTE_ACCESS`.
  - `src/main/services/connect/host-service.ts`: `enableRemoteAccess()` (blocks direct service invocation).
- **Android Enforcement**:
  - `src/renderer/src/utils/android-api-shim.ts`: `getAppCapabilities().googleDrive`, `getRecapSnapshot()`, `connectProvisionRemote()`, `connectGoogleDrive()`, `cloudDriveConnect()`, `cloudDriveListFiles()`.
- **Verification**: `tests/m01-feature-gates.test.ts` **PASS (3/3 Windows, 2/2 Android)**; normal/Stable builds with env unset remain 100% unaffected.

## 2. Third-Party Notices & Asset Rights (`STG0-09`)
- Updated `G:\Source code DoReMi\THIRD_PARTY_NOTICES.md` with Section 3 documenting `symphonia` (`MPL-2.0` + source availability obligation), `encoding_rs` (`Apache-2.0 OR MIT`), `electron-updater` (`MIT`), and `@mgz-dev/alac/NOTICE`.
- Updated `electron-builder.yml` `extraResources` licenses filter to bundle `@mgz-dev/alac/NOTICE` — verified `ALAC_NOTICE_PACKAGED=True` in `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/resources/licenses/@mgz-dev/alac/NOTICE`.
- Created `G:\NOT-Android-Phone\THIRD_PARTY_NOTICES.md` documenting AndroidX, Media3 (`Apache-2.0`), ZXing (`Apache-2.0`), and Rust JNI (`symphonia` MPL-2.0, `encoding_rs`, `jni`).
- `public/assets/aistudio/` preserved untouched on disk and remains marked `REVIEW_REQUIRED` (quarantined from public distribution until Owner clearance).
