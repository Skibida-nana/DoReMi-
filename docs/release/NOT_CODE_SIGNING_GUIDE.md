# NỐT Windows v1.0.0 — Code Signing Readiness & Release Guide

**Status:** `NOT_SIGNED` · `SIGNING_READY` · `PUBLIC_SIGNING_PENDING`  
**Checked:** 2026-12-03 (`CodeSigningCertCount=0`, `CSC_LINK_SET=False`, `WIN_CSC_LINK_SET=False`)

---

## 1. Current Signing Disposition

- **v1.0.0 Candidate Built on This Machine:** **Unsigned (`NotSigned`)** — no valid Authenticode code-signing certificate or `CSC_LINK` / `WIN_CSC_LINK` environment variable is installed on the build host.
- **SmartScreen Notice:** Windows SmartScreen will display an "Unknown Publisher" warning on unsigned executables until signed with a trusted EV/OV Authenticode certificate or Azure Trusted Signing.
- **Honesty Rule:** NỐT never self-signs or spoofs signatures for public distribution. This build is a **private/unsigned v1.0.0 candidate** (`PUBLIC_SIGNING_PENDING`) ready to be signed immediately once a certificate is provisioned.

---

## 2. Signing Architecture (`electron-builder`)

`electron-builder.yml` is configured cleanly for Windows x64 (`nsis` installer, `portable` executable, `zip` archive, `win-unpacked/NỐT.exe`) with `publish: null`.

### What Gets Signed
When `electron-builder` runs with signing credentials configured, it signs:
1. `win-unpacked/NỐT.exe` (and embedded Electron/updater helpers if applicable)
2. `NOT-1.0.0-x64-portable.exe`
3. `NOT-1.0.0-x64-setup.exe` (including the NSIS uninstaller stub)

### Recommended Algorithms
- **Digest / File Hash:** `SHA-256` (`sha256`)
- **Timestamp Server (RFC 3161):** `http://timestamp.digicert.com` (or CA-provided RFC 3161 TSA) so signatures remain valid after certificate expiration.

---

## 3. How to Sign for Public Windows Distribution

### Option A: `.pfx` / `.p12` Certificate (OV or CI Secret)
Set environment variables in PowerShell (or CI secret store — **never** commit to git):

```powershell
$env:CSC_LINK = "C:\secure\certs\not-authenticode.pfx"
$env:CSC_KEY_PASSWORD = "<certificate-password>"
npm.cmd run dist -- nsis zip portable --config.directories.output=release/v1.0.0
```

### Option B: Hardware Token (EV Certificate) or Windows Certificate Store
Install the token driver and certificate into `Cert:\CurrentUser\My`, then either:
- Configure `win.certificateSubjectName` (or `CSC_NAME`) in CI/local env, or
- Use `signtool.exe` post-build with `/fd sha256 /tr http://timestamp.digicert.com /td sha256`.

### Option C: Azure Trusted Signing
Use `azure-trusted-signing` / `TrustedSigningCli` in CI with `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, and an `electron-builder` `afterSign` hook or `signtool` with `Azure.CodeSigning.Dlib.dll`.

---

## 4. Post-Build Verification Commands

Verify Authenticode signature and SHA-256 integrity on all release binaries:

```powershell
Get-AuthenticodeSignature "release\v1.0.0\win-unpacked\NỐT.exe" | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
Get-AuthenticodeSignature "release\v1.0.0\NOT-1.0.0-x64-setup.exe" | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
Get-AuthenticodeSignature "release\v1.0.0\NOT-1.0.0-x64-portable.exe" | Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
Get-FileHash "release\v1.0.0\NOT-1.0.0-x64-*" -Algorithm SHA256
```

Expected for public release: `Status : Valid` with a valid RFC 3161 `TimeStamperCertificate`.

---

## 5. Security Rules
- **Never** commit `.pfx`, `.p12`, `.key`, `.cer`, passwords, or tokens into the repository.
- **Never** disable `sandbox: true`, `contextIsolation: true`, or ASAR integrity.
- Regenerate `SHA256SUMS.txt` after signing, because Authenticode signatures modify the PE binaries.
