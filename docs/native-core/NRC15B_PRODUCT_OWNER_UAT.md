# NRC-15B — Official Product Owner Physical UAT Record

- **Status Tag:** `NRC15B_PRODUCT_OWNER_UAT_PASS`
- **Memory Observation Tag:** `PRODUCT_OWNER_OBSERVED_MINIMIZED_MEMORY_APPROX_176_MB`
- **Date Recorded:** `2026-12-07`
- **Tested Artifact:** `qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe` (`SHA-256: E7E873B6489D74021EBB3BCAFB26F7AAB48E27AD0DF070E463145384A0651565`)
- **UAT Result:** **54 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN**

## Confirmed Observations
1. All 54 physical UAT items on NRC-15B passed without failure, skipped item, or unrun item.
2. Product Owner confirmed significant resource optimization compared to prior builds, observing **approximately 176 MB RAM when minimized**.
3. Architecture & scope decisions remain locked:
   - `RUNTIME_OPTION_B_APPROVED`
   - `WINDOWS_RUNTIME_ELECTRON`
   - `RUST_NATIVE_CORE_RETAINED`
   - `NRC_14M_NOT_REQUIRED`
   - `ANDROID_PAUSED`
   - `CONVERTER_PRODUCTION_INTEGRATION_DEFERRED`
   - `HARDWARE_BIT_PERFECT_NOT_VERIFIED` (preserved until dedicated hardware bit-perfect instrumentation/DAC verification)
