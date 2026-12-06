# ADPO Adaptive Runtime Contract v1

ADPO extends IRO v1 (`IRO_RESOURCE_CONTRACT_VERSION = 1`) with an optional advisory snapshot and decision for nonessential work. The existing IRO coordinator owns budget application. Existing IRO modes, buffer ownership, reclaim rules and wire fields retain their v1 semantics. BatteryAware belongs to the ADPO profile field. Legacy consumers continue to receive an IRO mode.

## Snapshot

The coordinator submits a coherent snapshot with a strictly increasing monotonic timestamp in milliseconds. Each row is an independent dimension. For example, a minimized Host serving a client can have stopped local playback and normal memory pressure.

| Dimension | Contract values | Producer |
| --- | --- | --- |
| Playback | stopped, playing, paused, buffering, seeking | Playback owner |
| Visibility | foreground, minimized, hidden, mini-player-visible, multiple-windows-visible | Electron main aggregates actual application windows |
| Power | ac, battery, battery-saver, unknown | Platform power provider |
| Pressure | normal, elevated, critical | IRO pressure sampler |
| Host | disabled, standby, active, active-client-streams | Host service, using active streams |
| Lifecycle | starting, running, suspending, resuming, shutting-down | Application and OS lifecycle owner |

Visibility aggregation counts visible, non-minimized windows. Two or more yield multiple-windows-visible. A sole mini player yields mini-player-visible. A sole ordinary window yields foreground. With zero visible windows, use minimized if a window is minimized, otherwise hidden. Visibility describes presentation even when the visible window lacks keyboard focus.

## Metrics and capability boundary

| Validity tag | Value | Interpretation |
| --- | --- | --- |
| measured | typed reading | Observed by the authoritative provider |
| configured | typed setting | Requested budget, threshold or limit |
| estimated | typed estimate | Derived quantity with its basis identified |
| unknown | null | Missing, pending, stale or failed reading |
| not-available | null | Provider or device lacks the capability |

Preserve validity on each diagnostic metric. Carry not-available in the ADPO extension and project it to unknown for legacy IRO ResourceMetric consumers. Windows supplies total and available physical RAM in bytes, logical CPU count, and sampled power state. Battery-saver takes precedence when explicitly reported. Pass fresh measured capability readings into AdpoCapabilities. Normalize unusable numeric readings to None and indeterminate power to unknown. Until pressure has a valid level, the adapter supplies elevated as a conservative policy input and retains the original metric validity in diagnostics.

Portable Rust consumes values and time from its caller. It performs no OS queries, IPC, scheduling or allocation of worker pools. Electron main owns visibility, lifecycle, sample ordering and the application of decisions through IRO. Renderers consume presentation hints per visible surface. A hidden main window with a visible mini player still needs live mini-player controls. The Windows provider and Electron adapter are integration boundaries for this core contract.

## Budget decision

The following rules run in order. GiB means 2^30 bytes. Worker limits are ceilings for combined optional background work. Individual tools retain any lower configured concurrency.

| First matching condition | Target profile | Background ceiling |
| --- | --- | ---: |
| Critical pressure | Recovery | 1 |
| Total RAM <= 8 GiB, available RAM <= 2 GiB or greater than total, missing RAM or CPU reading, fewer than 2 logical CPUs, elevated pressure, unknown power, or lifecycle outside running | Conservative | 1 |
| Battery or battery-saver | BatteryAware | 2 |
| Total RAM >= 32 GiB, available RAM >= 8 GiB, and >= 8 logical CPUs | Expanded | 4 |
| Remaining known AC devices | Balanced | 3 |

Start Conservative. Enter Recovery or any lower worker ceiling on the first accepted sample. Other profile changes require the same target on samples spanning at least 2,000 ms and at least 5,000 ms since the last profile change. A different target resets the dwell interval. Duplicate or older timestamps return the last complete decision. Use a new engine for a new monotonic clock epoch.

On each accepted sample, hidden/minimized visibility, active client streams, or battery-saver caps optional workers at one. Hidden/minimized requests reduced UI work. Defer speculative work for any of those three conditions, for a profile ceiling of two or fewer, and during buffering or seeking. A relaxed limit only permits work otherwise authorized by IRO and existing prefetch policy.

Protect local playback while playing, buffering or seeking. Independently protect active Host client streams, including when the local player is paused or stopped. The optional concurrency ceiling excludes foreground decode, endpoint delivery and active network stream service. Preserve source bit depth, sample rate, channel layout and user-selected EQ in every profile. The decision has no audio-format or DSP mutation fields.
