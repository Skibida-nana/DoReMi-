# NỐT 2.0 — M05–M06 Agent Handoff

- **Coordinator:** Antigravity IDE (Anti)
- **Independent Reviewer / Native Verification:** OpenAI Codex CLI (`codex-cli 0.172.0`, `scripts/codex/run-codex-review.ps1`)
- **Single-Writer Rule:** Anti executes coordinated edits on Windows & Android branches; Codex runs read-only independent technical review on diffs and verifies Rust/Android/IPC contracts without concurrent file writes.
- **Current Checkpoint:** `R00` complete (`1a05feb` Win / `53ef4d8` Android). Moving into `R01` (Android Reconnection Loop).
