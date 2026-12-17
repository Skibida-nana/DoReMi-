# UNIFIED_NATIVE_TOOLCHAIN_REPORT.md

- **Cargo / Rustc:** Recovered at `%USERPROFILE%\.cargo\bin` (`cargo 1.100.1`, `rustc 1.100.1`).
- **Rust Test Suite (`cargo test --manifest-path native/Cargo.toml --locked`):** **32 passed, 0 failed, 3 ignored** (`not-audio`: 1+2+1+2+9+4 = 19 passed, 3 ignored; `not-core`: 3+7 = 10 passed; `not-windows`: 3 passed).
- **SQLite Native Binary:** `better-sqlite3@13.2.0` (`prebuilds/win32-x64.node`) verified in `app.asar.unpacked` and runtime (`sqliteVersion: "3.54.1"`).
