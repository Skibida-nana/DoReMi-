import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Database,
  FolderOpen,
  HardDrive,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Power,
  Radio,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { notTauriApi } from './api/tauri-adapter';
import type {
  AudioEndpointInfo,
  HostStatusDto,
  PlaybackSnapshot,
  ReferenceDecodeReport,
  RequestAuditEntry,
  ShellInfoDto,
  SqliteInspectReport,
  SqlitePlaylistSummary,
  SqliteTracksPage,
  SqliteWritableTxReport,
  TelemetryFrame,
} from './api/contracts';

type TabId = 'audio' | 'sqlite' | 'host' | 'shell';

function formatTime(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function baseName(p: string | null): string {
  if (!p) return 'Chưa chọn bài';
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

export function App() {
  const [tab, setTab] = useState<TabId>('audio');
  const [shell, setShell] = useState<ShellInfoDto | null>(null);
  const [devices, setDevices] = useState<AudioEndpointInfo[]>([]);
  const [fixtures, setFixtures] = useState<string[]>([]);
  const [snap, setSnap] = useState<PlaybackSnapshot | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryFrame | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [refReport, setRefReport] = useState<ReferenceDecodeReport | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [shellEvents, setShellEvents] = useState<string[]>([]);

  // SQLite state
  const [dbReport, setDbReport] = useState<SqliteInspectReport | null>(null);
  const [dbTracks, setDbTracks] = useState<SqliteTracksPage | null>(null);
  const [dbPlaylists, setDbPlaylists] = useState<SqlitePlaylistSummary[]>([]);
  const [dbSearch, setDbSearch] = useState('');
  const [dbSort, setDbSort] = useState<'title' | 'artist' | 'album' | 'duration' | 'sampleRate'>('title');
  const [dbOffset, setDbOffset] = useState(0);
  const [txReport, setTxReport] = useState<SqliteWritableTxReport | null>(null);

  // Host state
  const [hostStatus, setHostStatus] = useState<HostStatusDto | null>(null);
  const [auditLog, setAuditLog] = useState<RequestAuditEntry[]>([]);
  const [guardProbeResult, setGuardProbeResult] = useState<string>('');

  const lastGenRef = useRef<number>(0);

  useEffect(() => {
    let cleanupTelemetry: (() => Promise<void>) | null = null;
    const unlisteners: (() => void)[] = [];

    (async () => {
      try {
        const [sh, devs, s] = await Promise.all([
          notTauriApi.getShellInfo(),
          notTauriApi.listDevices(),
          notTauriApi.getPlaybackSnapshot(),
        ]);
        setShell(sh);
        setDevices(devs);
        setSnap(s);
        try {
          const files = await notTauriApi.listFixtureFiles();
          setFixtures(files);
        } catch {
          // Optional if fixtures directory not next to standalone portable exe
        }
        try {
          const hs = await notTauriApi.hostStatus();
          setHostStatus(hs);
        } catch {
          // Host initially stopped
        }

        cleanupTelemetry = await notTauriApi.subscribeTelemetry((frame) => {
          setTelemetry(frame);
        });

        unlisteners.push(
          await notTauriApi.onPlaybackEvent((ev) => {
            if (ev.type === 'stateChanged') {
              if (ev.snapshot.generation >= lastGenRef.current) {
                lastGenRef.current = ev.snapshot.generation;
                setSnap(ev.snapshot);
              }
            } else if (ev.type === 'deviceChanged') {
              setDevices(ev.devices);
              setShellEvents((prev) => [`Device list updated (${ev.devices.length})`, ...prev.slice(0, 14)]);
            } else if (ev.type === 'error') {
              setStatusMsg(`Audio error [${ev.error.code}]: ${ev.error.message}`);
            }
          }),
        );
        unlisteners.push(
          await notTauriApi.onSingleInstance((p) =>
            setShellEvents((prev) => [`Single-instance signal: ${JSON.stringify(p.argv)}`, ...prev.slice(0, 14)]),
          ),
        );
        unlisteners.push(
          await notTauriApi.onTrayAction((a) =>
            setShellEvents((prev) => [`Tray action: ${a}`, ...prev.slice(0, 14)]),
          ),
        );
        unlisteners.push(
          await notTauriApi.onMediaShortcut((k) =>
            setShellEvents((prev) => [`Media shortcut: ${k}`, ...prev.slice(0, 14)]),
          ),
        );
      } catch (err) {
        setStatusMsg(`Init error: ${String(err)}`);
      }
    })();

    return () => {
      unlisteners.forEach((fn) => fn());
      if (cleanupTelemetry) {
        void cleanupTelemetry();
      }
    };
  }, []);

  useEffect(() => {
    if (!snap?.trackPath) {
      setWaveform([]);
      return;
    }
    void notTauriApi
      .getWaveformPeaks(snap.trackPath, 96)
      .then(setWaveform)
      .catch(() => setWaveform([]));
  }, [snap?.trackPath]);

  const handleLoadFixtures = async (startIdx = 0) => {
    const valid = fixtures.filter((f) => !f.includes('corrupt'));
    if (valid.length === 0) {
      setStatusMsg('No fixtures found in default fixture directory');
      return;
    }
    try {
      const next = await notTauriApi.loadQueue(valid, startIdx, true);
      setSnap(next);
      setStatusMsg(`Playing native Rust WASAPI: ${baseName(next.trackPath)}`);
    } catch (err) {
      setStatusMsg(`Playback error: ${String(err)}`);
    }
  };

  const handleOpenSingleFile = async () => {
    const picked = await notTauriApi.pickAudioFile();
    if (typeof picked === 'string' && picked) {
      try {
        const next = await notTauriApi.loadQueue([picked], 0, true);
        setSnap(next);
        setStatusMsg(`Opened local file: ${baseName(picked)}`);
      } catch (err) {
        setStatusMsg(`Open file failed: ${String(err)}`);
      }
    }
  };

  const handlePickFolder = async () => {
    const picked = await notTauriApi.pickFolder();
    if (typeof picked === 'string' && picked) {
      try {
        const files = await notTauriApi.listFixtureFiles(picked);
        setFixtures(files);
        setStatusMsg(`Loaded ${files.length} lossless files from folder`);
      } catch (err) {
        setStatusMsg(`Folder error: ${String(err)}`);
      }
    }
  };

  const handleInspectSqlite = async () => {
    try {
      const [rep, tracks, pls] = await Promise.all([
        notTauriApi.sqliteInspect(),
        notTauriApi.sqliteQueryTracks({ search: dbSearch, sortBy: dbSort, offset: 0, limit: 25 }),
        notTauriApi.sqliteGetPlaylists(),
      ]);
      setDbReport(rep);
      setDbTracks(tracks);
      setDbPlaylists(pls);
      setDbOffset(0);
      setStatusMsg(`SQLite read-only clone verified: ${rep.counts.tracks} tracks, integrity=${rep.integrityOk}`);
    } catch (err) {
      setStatusMsg(`SQLite inspect failed: ${String(err)}`);
    }
  };

  const handleQueryTracks = async (nextSearch: string, nextSort: typeof dbSort, nextOffset: number) => {
    try {
      const page = await notTauriApi.sqliteQueryTracks({
        search: nextSearch,
        sortBy: nextSort,
        offset: nextOffset,
        limit: 25,
      });
      setDbTracks(page);
      setDbOffset(nextOffset);
    } catch (err) {
      setStatusMsg(`SQLite query failed: ${String(err)}`);
    }
  };

  const currentPos = telemetry && snap && telemetry.generation === snap.generation
    ? telemetry.positionSeconds
    : snap?.positionSeconds ?? 0;
  const duration = snap?.durationSeconds ?? 0;
  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentPos / duration)) : 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <span className="wordmark">
            nốt<span className="dot">.</span>
          </span>
          <span className="tag">M02 Tauri POC</span>
        </div>

        <nav className="nav-list">
          <button
            className={`nav-item ${tab === 'audio' ? 'active' : ''}`}
            onClick={() => setTab('audio')}
          >
            <Activity size={16} strokeWidth={1.6} />
            <span>Native Audio</span>
          </button>
          <button
            className={`nav-item ${tab === 'sqlite' ? 'active' : ''}`}
            onClick={() => {
              setTab('sqlite');
              if (!dbReport) void handleInspectSqlite();
            }}
          >
            <Database size={16} strokeWidth={1.6} />
            <span>SQLite Clone</span>
          </button>
          <button
            className={`nav-item ${tab === 'host' ? 'active' : ''}`}
            onClick={() => setTab('host')}
          >
            <Radio size={16} strokeWidth={1.6} />
            <span>Rust Host</span>
          </button>
          <button
            className={`nav-item ${tab === 'shell' ? 'active' : ''}`}
            onClick={() => setTab('shell')}
          >
            <ShieldCheck size={16} strokeWidth={1.6} />
            <span>Shell & Isolation</span>
          </button>
        </nav>

        <div className="runtime-meta">
          <div className="meta-row">
            <span>Runtime</span>
            <span className="mono">Tauri 2 / Rust</span>
          </div>
          <div className="meta-row">
            <span>Electron / Node</span>
            <span className="mono ok">0 / 0</span>
          </div>
          <div className="meta-row">
            <span>N-API Bridge</span>
            <span className="mono ok">Removed</span>
          </div>
          <div className="meta-row">
            <span>Isolation</span>
            <span className="mono ok">{shell?.profile.preflightPassed ? 'PASS' : 'Checking'}</span>
          </div>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h1>
              {tab === 'audio' && 'Native Rust WASAPI Audio Engine'}
              {tab === 'sqlite' && 'Rust SQLite Read-Only & Transaction POC'}
              {tab === 'host' && 'Pure-Rust LAN HTTPS Host (Android Compatible)'}
              {tab === 'shell' && 'Desktop Shell, Capabilities & Profile Isolation'}
            </h1>
            {statusMsg && <p className="status-line">{statusMsg}</p>}
          </div>
          <div className="win-controls">
            <button className="btn-quiet" onClick={() => void notTauriApi.windowAction('minimize')} title="Minimize">
              <Minimize2 size={15} />
            </button>
            <button className="btn-quiet" onClick={() => void notTauriApi.windowAction('maximize')} title="Maximize">
              <Maximize2 size={15} />
            </button>
            <button className="btn-quiet" onClick={() => void notTauriApi.shutdownApp()} title="Shutdown">
              <Power size={15} />
            </button>
          </div>
        </header>

        {tab === 'audio' && (
          <section className="panel-grid">
            <div className="card wide">
              <div className="card-head">
                <div>
                  <h2>{baseName(snap?.trackPath ?? null)}</h2>
                  <p className="muted mono">
                    {snap?.trackInfo
                      ? `${snap.trackInfo.codec} · ${snap.trackInfo.validBits}-bit / ${(snap.trackInfo.sampleRateHz / 1000).toFixed(1)} kHz · ${snap.trackInfo.channels}ch · WASAPI ${snap.outputInfo?.mode ?? snap.requestedMode}${snap.outputInfo?.fallbackReason ? ` (fallback: ${snap.outputInfo.fallbackReason})` : ''}`
                      : 'Chọn fixture hoặc file lossless cục bộ để phát trực tiếp qua Rust WASAPI'}
                  </p>
                </div>
                <div className="actions">
                  <button className="btn-primary" onClick={() => void handleLoadFixtures(0)}>
                    Load & Play Fixtures
                  </button>
                  <button className="btn-secondary" onClick={() => void handleOpenSingleFile()}>
                    <FolderOpen size={15} />
                    <span>Open File</span>
                  </button>
                  <button className="btn-secondary" onClick={() => void handlePickFolder()}>
                    Pick Folder
                  </button>
                </div>
              </div>

              {/* Static Waveform Seekbar (computed in pure Rust) */}
              <div
                className="waveform-bar"
                role="slider"
                aria-label="Playback position"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentPos)}
                onClick={(e) => {
                  if (!duration) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                  void notTauriApi.seek(ratio * duration).then(setSnap);
                }}
              >
                {(waveform.length ? waveform : Array.from({ length: 64 }, () => 0.14)).map((peak, i, arr) => {
                  const played = i / arr.length <= progressRatio;
                  return (
                    <div
                      key={i}
                      className={`wf-col ${played ? 'played' : ''}`}
                      style={{ height: `${Math.round(peak * 100)}%` }}
                    />
                  );
                })}
              </div>

              <div className="transport-row">
                <span className="mono muted">{formatTime(currentPos)}</span>
                <div className="transport-buttons">
                  <button className="btn-quiet" onClick={() => void notTauriApi.previous().then(setSnap).catch((e) => setStatusMsg(String(e)))}>
                    <SkipBack size={16} />
                  </button>
                  <button
                    className="btn-primary icon-round"
                    onClick={() => {
                      if (snap?.state === 'playing') {
                        void notTauriApi.pause().then(setSnap);
                      } else if (snap?.state === 'paused') {
                        void notTauriApi.resume().then(setSnap);
                      } else {
                        void handleLoadFixtures(0);
                      }
                    }}
                  >
                    {snap?.state === 'playing' ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                  <button className="btn-quiet" onClick={() => void notTauriApi.stop().then(setSnap)}>
                    <Square size={15} />
                  </button>
                  <button className="btn-quiet" onClick={() => void notTauriApi.next().then(setSnap).catch((e) => setStatusMsg(String(e)))}>
                    <SkipForward size={16} />
                  </button>
                </div>
                <span className="mono muted">{formatTime(duration)}</span>
              </div>

              <div className="controls-strip">
                <div className="volume-box">
                  <button
                    className="btn-quiet"
                    onClick={() => void notTauriApi.setVolume(snap?.volume ?? 0.8, !(snap?.muted ?? false)).then(setSnap)}
                  >
                    {snap?.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={snap?.volume ?? 0.8}
                    onChange={(e) => void notTauriApi.setVolume(Number(e.target.value), false).then(setSnap)}
                  />
                  <span className="mono muted">{Math.round((snap?.volume ?? 0.8) * 100)}%</span>
                </div>

                <select
                  className="select-input"
                  value={snap?.selectedDeviceId ?? ''}
                  onChange={(e) =>
                    void notTauriApi
                      .setOutputConfig(
                        snap?.requestedMode ?? 'shared',
                        e.target.value || null,
                        snap?.allowFallback ?? true,
                        false,
                      )
                      .then(setSnap)
                  }
                >
                  <option value="">Default WASAPI Endpoint</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.isDefault ? '★ ' : ''}
                      {d.name}
                    </option>
                  ))}
                </select>

                <button
                  className="btn-secondary"
                  onClick={() => {
                    const nextMode = snap?.requestedMode === 'exclusive' ? 'shared' : 'exclusive';
                    void notTauriApi
                      .setOutputConfig(nextMode, snap?.selectedDeviceId ?? null, true, false)
                      .then(setSnap)
                      .catch((e) => setStatusMsg(String(e)));
                  }}
                >
                  Mode: {snap?.requestedMode ?? 'shared'}
                </button>

                <button
                  className="btn-secondary"
                  onClick={() =>
                    void notTauriApi
                      .setTelemetryEnabled(!(snap?.telemetryEnabled ?? true))
                      .then(setSnap)
                  }
                >
                  Telemetry: {snap?.telemetryEnabled ? 'ON (15 Hz)' : 'OFF (0 Hz)'}
                </button>
              </div>
            </div>

            {/* Live Native Rust Spectrum */}
            <div className="card">
              <div className="card-head">
                <h3>Native Rust Spectrum (Channel)</h3>
                <span className="mono muted">
                  {telemetry ? `seq ${telemetry.sequence} · peak ${telemetry.peak.toFixed(4)}` : 'Idle'}
                </span>
              </div>
              <div className="spectrum-box">
                {(telemetry?.spectrum ?? Array.from({ length: 32 }, () => 0)).map((val, idx) => (
                  <div
                    key={idx}
                    className="spec-bar"
                    style={{ height: `${Math.min(100, Math.max(4, Math.round(val * 420)))}%` }}
                  />
                ))}
              </div>
            </div>

            {/* Fixture Queue & Reference PCM Checksum */}
            <div className="card">
              <div className="card-head">
                <h3>Fixtures & Bit-Exact PCM Verify</h3>
                <span className="mono muted">{fixtures.length} files</span>
              </div>
              <div className="list-rows">
                {fixtures.map((f, idx) => (
                  <div key={f} className="list-row">
                    <span className="truncate">{baseName(f)}</span>
                    <div className="row-actions">
                      <button
                        className="btn-mini"
                        onClick={() =>
                          void notTauriApi
                            .loadQueue(fixtures, idx, true)
                            .then(setSnap)
                            .catch((e) => setStatusMsg(String(e)))
                        }
                      >
                        Play
                      </button>
                      <button
                        className="btn-mini"
                        onClick={() =>
                          void notTauriApi
                            .verifyReferencePcm(f)
                            .then((r) => {
                              setRefReport(r);
                              setStatusMsg(`Verified ${r.codec} SHA-256 ${r.pcmSha256.slice(0, 12)}... (DSP bypass exact=${r.dspBypassBitExact})`);
                            })
                            .catch((e) => setStatusMsg(`Verify failed (expected for corrupt): ${String(e)}`))
                        }
                      >
                        Verify PCM
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {refReport && (
                <div className="code-box mono">
                  <div>{refReport.codec} · {refReport.validBits}/{refReport.containerBits}-bit · {refReport.sampleRateHz} Hz · {refReport.decodedFrames} frames</div>
                  <div>PCM SHA-256: {refReport.pcmSha256}</div>
                  <div>DSP Bypass Bit-Exact: {String(refReport.dspBypassBitExact)}</div>
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'sqlite' && (
          <section className="panel-grid">
            <div className="card wide">
              <div className="card-head">
                <h3>Read-Only Verified M00 Clone (`rusqlite` bundled)</h3>
                <div className="actions">
                  <button className="btn-primary" onClick={() => void handleInspectSqlite()}>
                    Inspect M00 Clone
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() =>
                      void notTauriApi
                        .sqliteRunTxPoc()
                        .then((r) => {
                          setTxReport(r);
                          setStatusMsg('Writable clone Backup API + WAL + Commit + Rollback + Corrupt check completed');
                        })
                        .catch((e) => setStatusMsg(String(e)))
                    }
                  >
                    Run Writable Clone TX / Rollback POC
                  </button>
                </div>
              </div>

              {dbReport && (
                <div className="stats-strip">
                  <div className="stat">
                    <span className="muted">Tracks</span>
                    <strong className="mono">{dbReport.counts.tracks}</strong>
                  </div>
                  <div className="stat">
                    <span className="muted">Albums / Artists</span>
                    <strong className="mono">{dbReport.counts.distinctAlbums} / {dbReport.counts.distinctArtists}</strong>
                  </div>
                  <div className="stat">
                    <span className="muted">Playlists / Entries</span>
                    <strong className="mono">{dbReport.counts.playlists} / {dbReport.counts.playlistTracks}</strong>
                  </div>
                  <div className="stat">
                    <span className="muted">Favorites</span>
                    <strong className="mono">{dbReport.counts.favorites}</strong>
                  </div>
                  <div className="stat">
                    <span className="muted">Integrity / FK</span>
                    <strong className="mono ok">{dbReport.integrityOk ? 'OK' : 'FAIL'} / {dbReport.foreignKeyViolations}</strong>
                  </div>
                </div>
              )}

              <div className="controls-strip">
                <input
                  className="text-input"
                  placeholder="Tìm tiếng Việt không dấu hoặc Unicode"
                  value={dbSearch}
                  onChange={(e) => {
                    setDbSearch(e.target.value);
                    void handleQueryTracks(e.target.value, dbSort, 0);
                  }}
                />
                <select
                  className="select-input"
                  value={dbSort}
                  onChange={(e) => {
                    const next = e.target.value as typeof dbSort;
                    setDbSort(next);
                    void handleQueryTracks(dbSearch, next, 0);
                  }}
                >
                  <option value="title">Sort: Title</option>
                  <option value="artist">Sort: Artist</option>
                  <option value="album">Sort: Album</option>
                  <option value="duration">Sort: Duration</option>
                  <option value="sampleRate">Sort: Sample Rate</option>
                </select>
                <button
                  className="btn-secondary"
                  disabled={dbOffset === 0}
                  onClick={() => void handleQueryTracks(dbSearch, dbSort, Math.max(0, dbOffset - 25))}
                >
                  Prev 25
                </button>
                <button
                  className="btn-secondary"
                  disabled={!dbTracks?.hasMore}
                  onClick={() => void handleQueryTracks(dbSearch, dbSort, dbOffset + 25)}
                >
                  Next 25
                </button>
              </div>

              {dbTracks && (
                <div className="list-rows">
                  {dbTracks.items.slice(0, 12).map((t) => (
                    <div key={t.id} className="list-row">
                      <span className="truncate">{t.title} — <em className="muted">{t.artist}</em></span>
                      <span className="mono muted">
                        {t.codec} · {t.sampleRateHz} Hz · {formatTime(t.durationMs / 1000)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <h3>Playlists (Exact Order)</h3>
              <div className="list-rows">
                {dbPlaylists.map((p) => (
                  <div key={p.id} className="list-row">
                    <span>{p.name}</span>
                    <span className="mono muted">{p.trackCount} tracks</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3>Writable Clone TX & Backup Proof</h3>
              {txReport ? (
                <div className="code-box mono">
                  <div>Online Backup API: {String(txReport.backupApiOk)}</div>
                  <div>WAL Mode Enabled: {String(txReport.walModeEnabled)}</div>
                  <div>Commit Proof: {String(txReport.transactionCommitOk)}</div>
                  <div>Rollback on FK Error: {String(txReport.rollbackOnErrorOk)}</div>
                  <div>Corrupt DB Rejected: {String(txReport.corruptDbRejected)}</div>
                  <div>Integrity After TX: {String(txReport.integrityAfterTxOk)} (FK={txReport.foreignKeyViolationsAfterTx})</div>
                </div>
              ) : (
                <p className="muted">Nhấn &ldquo;Run Writable Clone TX / Rollback POC&rdquo; để chạy kiểm chứng trên bản sao cô lập.</p>
              )}
            </div>
          </section>
        )}

        {tab === 'host' && (
          <section className="panel-grid">
            <div className="card wide">
              <div className="card-head">
                <div>
                  <h3>Pure-Rust LAN HTTPS Host (`tokio` + `axum` + `rustls` + `mdns-sd`)</h3>
                  <p className="muted mono">
                    {hostStatus
                      ? `Host ID ${hostStatus.hostId} · Port ${hostStatus.port} · SPKI ${hostStatus.shortFingerprint} · mDNS=${hostStatus.mdnsActive}`
                      : 'Stopped — zero WAN, private LAN/loopback only'}
                  </p>
                </div>
                <div className="actions">
                  {!hostStatus ? (
                    <button
                      className="btn-primary"
                      onClick={() =>
                        void notTauriApi
                          .hostStart(48620)
                          .then((s) => {
                            setHostStatus(s);
                            setStatusMsg(`Rust Host listening on HTTPS port ${s.port}`);
                          })
                          .catch((e) => setStatusMsg(String(e)))
                      }
                    >
                      Start Rust Host
                    </button>
                  ) : (
                    <>
                      <button
                        className="btn-primary"
                        onClick={() => void notTauriApi.hostCreateInvite().then(setHostStatus)}
                      >
                        Create Pairing Invite
                      </button>
                      <button
                        className="btn-secondary"
                        onClick={() => void notTauriApi.hostAuditLog().then(setAuditLog)}
                      >
                        Refresh Audit Log
                      </button>
                      <button
                        className="btn-secondary"
                        onClick={() =>
                          void notTauriApi.hostStop().then(() => {
                            setHostStatus(null);
                            setStatusMsg('Rust Host stopped cleanly');
                          })
                        }
                      >
                        Stop Host
                      </button>
                    </>
                  )}
                </div>
              </div>

              {hostStatus?.pairingPayloadJson && (
                <div className="code-box mono">
                  <div>Active Invite: {hostStatus.activeInviteCode}</div>
                  <div className="wrap">{hostStatus.pairingPayloadJson}</div>
                </div>
              )}
            </div>

            <div className="card">
              <h3>Authorized Devices ({hostStatus?.authorizedDevices.length ?? 0})</h3>
              <div className="list-rows">
                {(hostStatus?.authorizedDevices ?? []).map((d) => (
                  <div key={d.deviceId} className="list-row">
                    <span>{d.deviceName} ({d.platform}) — {d.authState}</span>
                    {d.authState === 'authorized' && (
                      <button
                        className="btn-mini"
                        onClick={() =>
                          void notTauriApi
                            .hostRevokeDevice(d.deviceId)
                            .then(() => notTauriApi.hostStatus().then(setHostStatus))
                        }
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3>Live Request Audit (No Secrets Logged)</h3>
              <div className="list-rows">
                {auditLog.slice(-10).reverse().map((r, i) => (
                  <div key={i} className="list-row mono">
                    <span>{r.method} {r.path}</span>
                    <span>{r.status} {r.rangeHeader ?? ''}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === 'shell' && (
          <section className="panel-grid">
            <div className="card">
              <h3>Window & Tray Controls</h3>
              <div className="actions wrap-actions">
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('minimize')}>Minimize</button>
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('maximize')}>Maximize</button>
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('restore')}>Restore</button>
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('toggleFullscreen')}>Toggle Fullscreen</button>
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('resize', 1120, 720)}>Resize 1120×720</button>
                <button className="btn-secondary" onClick={() => void notTauriApi.windowAction('hideToTray')}>Hide to Tray</button>
              </div>
              <div className="code-box mono">
                <div>Tray Ready: {String(shell?.trayReady ?? false)}</div>
                <div>Media Shortcuts: {(shell?.shortcutsRegistered ?? []).join(', ') || 'None available'}</div>
                <div>Active Telemetry Channels: {shell?.activeTelemetrySubscribers ?? 0}</div>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3><HardDrive size={15} /> Profile Isolation Guard</h3>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    void notTauriApi
                      .probeIsolationGuard('C:\\Users\\Admin\\AppData\\Roaming\\Lossless Player\\library.db')
                      .then((ok) => setGuardProbeResult(`UNEXPECTED ALLOW: ${ok}`))
                      .catch((err) => setGuardProbeResult(`BLOCKED (PASS): ${String(err)}`))
                  }
                >
                  Test Prod DB Rejection
                </button>
              </div>
              <div className="code-box mono">
                <div>Identifier: {shell?.identifier}</div>
                <div>Root: {shell?.profile.rootDir}</div>
                <div>DB Dir: {shell?.profile.dbDir}</div>
                <div>Cache Dir: {shell?.profile.cacheDir}</div>
                {guardProbeResult && <div className="ok">{guardProbeResult}</div>}
              </div>
            </div>

            <div className="card wide">
              <h3>Shell Events Feed</h3>
              <div className="list-rows mono">
                {shellEvents.length === 0 ? (
                  <p className="muted">Chưa có sự kiện shell/tray/shortcut mới.</p>
                ) : (
                  shellEvents.map((e, i) => <div key={i} className="list-row">{e}</div>)
                )}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
