# NỐT 2.0 — M01-R11 Baseline & Artifact SHA-256 Audit

**Audit Date:** `2026-12-26`  
**Method:** Fresh `Get-FileHash -Algorithm SHA256` directly on disk (zero copied hashes).

## 1. Git Refs Verified
| Platform / Baseline | Branch / Tag | Verified Short SHA |
|---|---|---|
| Windows Stable `v1.2.0` | `release/windows-v1.2.0` | `daf0901` |
| Windows Host V2 Clean | `fix/windows-host-v2-clean-baseline` | `990af83` |
| Windows M01 Stabilization | `fix/not-2.0-m01-stabilization` | `af3d5cb` (code `db76bf4`) |
| Android Pre-M01 (`RC14-hotfix.2`) | `checkpoint/android-rc14-hotfix2-wave1` | `9e097bd` |
| Android M01 Stabilization | `fix/not-2.0-m01-android-stabilization` | `637f740` (updated in R11-B/E from `d7cbdf4`) |

## 2. Fresh SHA-256 Measurements
| Artifact / File | Bytes | LastWriteTime | Fresh SHA-256 | Manifest Match |
|---|---:|---|---|---|
| `release/v1.2.0/NOT-1.2.0-x64-setup.exe` | `135,937,305` | `2026-12-18T23:09:09+07:00` | `A5815CC8671E7C4C92A713240DE5AE54B78142C175E5069588239844A2492B10` | `MATCH` |
| `release/v1.2.0/win-unpacked/NOT.exe` | `249,978,368` | `2026-12-18T23:08:02+07:00` | `E32CE88968C3C83EF9B1B4173A8B9CEAF1543D9A8A4679D79B13397F450B552E` | `MATCH` |
| `release/v1.2.0/NOT-1.2.0-x64-portable.exe` | `123,255,376` | `2026-12-18T23:10:48+07:00` | `18FDFD5A88B47291B9E9CB8EB4CFC1BAC776DA8A55E8009079BA60638AF6CF1A` | `MATCH` |
| `%APPDATA%\Lossless Player\library.db` | `5,304,320` | `2026-12-24T20:40:42+07:00` | `80F939B38D0E8DB777CD4B18191B20687726C6A897E5F0321CCFBE6FA0F1BC91` | `MATCH (UNTOUCHED)` |
| `backups/m00-consistent-backup-20261226/library.db` | `5,304,320` | `2026-12-26T20:58:43+07:00` | `93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9` | `MATCH` |
| `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/NOT.exe` | `249,978,368` | `2026-12-26T21:28:57+07:00` | `EA991351E63609E9C176FE4D64DA1B2C6EF03A7B346F2D8E2DD7D7D8507BB25E` | `MATCH` |
| `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (M01) | `10,658,218` | `2026-12-26T21:28:23+07:00` | `F914A78B7C293C692748D87286E2FD1ACF815CCAD2C1C83119062B315046D359` | `MATCH (pre-R11)` |
| `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (R11 rebuild @ `637f740`) | `10,746,792` | `2026-12-26T22:28:02+07:00` | `B6AF6DA76A9028E828D507664F4A095662BB7C83BE4C0FC8F021A341B044F429` | `UPDATED IN R11` |
| `NOT-Android-Phone/release/android-phone/rc14-hotfix-02/NOT-Android-Phone-1.0.0-rc.14-hotfix.2.apk` | `10,130,716` | `2026-12-25T16:36:48+07:00` | `D20E3BE2F53961727906F8E605225B9D571EC0AB20F6B04CA7B984B70852C400` | `MATCH` |

## 3. Tail-Similarity Resolution
`NOT-1.2.0-x64-setup.exe` ends in `...492B10` while `library.db` ends in `...F1BC91`. Both digests are completely independent and unchanged since `2026-12-18` and `2026-12-24` respectively.
