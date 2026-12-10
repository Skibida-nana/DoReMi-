# ISDE streaming contract

**NRC-12 decision.** LAN and Remote playback use Option C, the Existing Engine. Main owns remote identity, pairing, authorization, TLS/SPKI policy, HTTP Range and managed-cache validation. Rust local playback retains its file source. The Option A interface below specifies the boundary a future prototype would have to satisfy. The current evaluation implements an in-process synthetic reader only.

## Main's authority

Main resolves an authorized host and track within the selected connection. Credentials, addresses, URLs and trust decisions stay in Main. A native decoder could receive an opaque session identifier, authorized total byte length, and immutable source identity bound to the session. Pairing, reconnect, sign-out, access denial and host changes remain subject to the existing Connect policy. Option B would duplicate this transport and trust lifecycle.

For a bounded source, Main must validate the exact inclusive requested span, 206 status, Content-Range total, Content-Length, actual body length, supported audio content type, identity encoding, direct-original transfer mode, strong ETag and x-doremi-source-revision. Clamp the final block to the known source length. Pin the total, revision and ETag across reads. A changed identity, denial, short body or invalid response terminates the affected read and invalidates stale state. Existing managed cache reuse requires its fresh authorized range validation and generation check. A decoder session must never turn a cached range into an independent authorization grant.

The current implementation and validation predicates are in [connect-client.ts](../../src/main/services/connect/connect-client.ts) and [remote-playback-buffer.ts](../../src/main/services/connect/remote-playback-buffer.ts).

## Bounded decoder interface for Option A

- A decoder worker can use synchronous Read and Seek with a known byte_len and is_seekable set to true. Position uses absolute byte offsets. Seek changes position. Read returns original bytes from that position, advances by bytes returned and reports EOF at or beyond the validated length. Transport errors propagate as errors. The audio render callback must never wait for network or IPC.
- Supply at most 256 KiB per foreground request. The experiment models one aligned retained block and one outstanding fill. Symphonia has a separate 64 KiB read-ahead buffer. Block coalescing serves multiple Read calls. Preserve bounded memory and backpressure across the process boundary.
- Bind every reply to the authorized session, source identity, playback generation and seek revision. On a superseding seek, retire old reads and discard late results before any PCM is published. On stop, close or source switch, abort pending work, wake the reader and release buffers. Pause or stop cancels speculative network work. Invalidation must retire bytes already supplied to the native worker. No speculative reads are required by this contract.
- For fallback, retire the native generation before the Existing Engine takes ownership. Main rechecks authorization for playback. Permission or identity failures must remain terminal for the affected session.

The [native evaluation](NRC_12_NATIVE_SOURCE_EVALUATION.md) records exact startup and seek access, parity checks, Option A/B/C tradeoffs and the comparison needed to change this decision.
