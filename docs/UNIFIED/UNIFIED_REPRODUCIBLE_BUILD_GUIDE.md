# UNIFIED_REPRODUCIBLE_BUILD_GUIDE.md

1. `git -C G:\NOT_WINDOWS_V1.2.0_UNIFIED status` (ensure clean checkpoint).
2. `npm ci` (never symlink/junction `node_modules` from another workspace).
3. `node scripts/ensure-electron.mjs` and `npm run rebuild:electron`.
4. `npm run lint` (`tsc --noEmit`).
5. `npx tsx --test ...` (97 Unified Node tests) and `cargo test --manifest-path native/Cargo.toml --locked` (with `%USERPROFILE%\.cargo\bin` in `PATH`).
6. `npm run build` (`electron-vite build && node scripts/verify-build.mjs`).
7. `npx electron-builder --config scripts/unified/uat-r10-electron-builder.yml --win dir`.
8. `node scripts/unified/verify-packaged-deps.mjs`.
9. Run `DOREMI_SMOKE_TEST=1` smoke verification and generate `SHA256SUMS.txt`.
