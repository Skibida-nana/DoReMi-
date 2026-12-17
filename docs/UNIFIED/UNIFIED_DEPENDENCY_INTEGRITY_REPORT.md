# UNIFIED_DEPENDENCY_INTEGRITY_REPORT.md

- **Policy:** Unified builds MUST NOT use a `node_modules` junction pointing to another workspace.
- **Installation:** Independent `npm ci` in `G:\NOT_WINDOWS_V1.2.0_UNIFIED` (`added 395 packages, audited 402 packages in 23s`), followed by `npm run rebuild:electron` (`better-sqlite3` for Electron 45.4.1 ABI) and `node scripts/ensure-electron.mjs`.
- **Production Tree (`npm ls --omit=dev --depth=1`):** Verified complete: `@fontsource/poppins@5.3.0`, `@mgz-dev/alac@0.1.1`, `better-sqlite3@13.2.0` (`node-addon-api@8.9.2`), `jsqr@1.4.0`, `lucide-react@0.546.0`, `music-metadata@12.8.1` (`@borewit/text-codec`, `@tokenizer/token`, `content-type`, `debug`, `file-type`, `media-typer`, `strtok3`, `token-types`, `uint8array-extras`, `win-guid`), `qrcode@1.5.4` (`dijkstrajs@1.0.3`, `pngjs@5.0.0`, `yargs@15.4.1`), `react@19.3.1`, `react-dom@19.3.1`.
