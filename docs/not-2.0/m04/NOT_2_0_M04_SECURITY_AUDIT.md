# NỐT 2.0 — M04 Security & Isolation Audit

**Evidence:** [m04-r13-security-audit.json](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/m04-r13-security-audit.json)

## 1. Capability & CSP Hygiene
- `capabilitiesClean`: `true` (13 main permissions, 9 mini-player permissions; **0** wildcard `*`, **0** `fs:*`, **0** `shell:*`).
- `cspStrict`: `true` (`media-src 'none'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`).
- SQLite queries use parameterized/prepared `rusqlite` statements; zero dynamic SQL string interpolation of user input.
- Packaged runtime contains zero Electron, Node.js, N-API (`NAPI_MATCHES=0`), `better-sqlite3`, or FFmpeg runtime binaries.

## 2. Production Database & Baseline Protection
- Negative isolation test (`not-2-m04-library.exe --smoke --data-dir="%APPDATA%\Lossless Player"`): rejected pre-open with **exit code `91`**.
- All 6 protected baseline hashes/refs verified **100% unchanged** post-audit:
  - `%APPDATA%\Lossless Player\library.db`: `DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19`
  - `backups/m00-consistent-backup-20261226/library.db`: `93EEC309B4D6738273E7C71AB8D9C04D48AF92AC00D79B3A493ACA74919BB7E9`
  - `release/v1.2.0/NOT-1.2.0-x64-setup.exe`: `A5815CC8671E7C4C92A713240DE5AE54B78142C175E5069588239844A2492B10`
  - `qa/packaged/not-2.0-m03-native-reference/not-2-m03-native.exe`: `87F0E010E819C429E3A233871201B6589324F1831E0D474775E1EBB908452903`
  - `qa/packaged/not-2.0-m03-native-reference/NOT-2.0-M03-Native-x64-setup.exe`: `EA65981EDE8C67439DFEBCE444711A5E7EBFECE78942C1020A86C2CD40277C5B`
  - `G:\NOT-Android-Phone` HEAD: `637f740299bfe7c158b9f8958e4cd8f22403fc29`
