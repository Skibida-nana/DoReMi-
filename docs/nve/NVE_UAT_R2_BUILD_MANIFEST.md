# NVE_UAT_R2_BUILD_MANIFEST.md — UAT-R2 Build Manifest

- **Build ID:** `nve-imp05-fix1-uat-r2`
- **Branch / Base Commit:** `feature/nve-now-playing-redesign` (`ab1f5fb9c36a0c0219b3ac19c0f908c7e306c6e4` + FIX1 working tree)
- **Executable:** `G:\Source code DoReMi\release\nve-imp05-fix1-uat-r2\win-unpacked\NOT-NVE-UAT.exe`
- **Launcher:** `G:\Source code DoReMi\release\nve-imp05-fix1-uat-r2\Launch-NVE-UAT.cmd`
- **Isolated Profile:** `%APPDATA%\NỐT NVE UAT` (`appId: com.notmusic.nve.uat` — preserves existing UAT library while isolated from Stable `%APPDATA%\Lossless Player`)
- **SHA-256 Checksums:**
  - `win-unpacked/NOT-NVE-UAT.exe`: `252c84198db7d55be40795030944f9b685741d64321956ebea53c55b4cf1b2f8`
  - `win-unpacked/resources/app.asar`: `ced0a73f0afd29e91d978bec26a4a2cd666cab49ee68037032825b81987790b0`
- **Packaged Smoke (`DOREMI_SMOKE=1`):** PASS (exit code 0)
- **UAT-R1 Preserved:** `release/nve-imp03-04-uat-r1/` untouched (`app.asar` `5abb7bc3...`)
- **Stable Preserved:** `release/v1.0.0/` and `release/v1.1.0-not-uxr-fix1-stable-candidate/` untouched
