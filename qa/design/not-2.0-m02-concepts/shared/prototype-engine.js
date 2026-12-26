// NỐT 2.0 M02 — Shared Interactive Prototype Runtime (State, URL params, Queue, Connect, Stress Modes)
window.createNotPrototype = function createNotPrototype(config) {
  const F = window.NOT_M02_FIXTURES;
  const params = new URLSearchParams(window.location.search);

  const state = {
    conceptId: config.id,
    conceptName: config.name,
    viewport: params.get('viewport') || 'windows', // windows | android-portrait | android-landscape
    theme: params.get('theme') || 'dark',          // dark | light
    screen: params.get('screen') || 'home',        // home | library | album | playlist | standard | focus | orbital | connect
    stress: params.get('stress') || 'normal',      // normal | no-artwork | host-offline | loading | empty | connect-fail
    playing: true,
    trackIndex: 0,
    positionSec: 74,
    galleryCenter: 2,
    librarySource: 'all', // all | local | host
    libraryTab: 'songs',  // songs | albums | artists
    librarySearch: '',
    selectedAlbum: F.tracks[0].album,
    queueOpen: false,
    eqOpen: false,
    eqSlot: 'A',
    eqPreset: 'Flat (Bypass)',
    lyricsOpen: true,
    advancedOpen: false,
    connectPaired: true,
    devices: JSON.parse(JSON.stringify(F.hostInfo.devices)),
    queueIds: F.tracks.map((t) => t.id),
    inviteCode: 'K7NP-4M8R-2XQT',
  };

  function fmt(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function currentTrack() {
    return F.tracks[state.trackIndex] || F.tracks[0];
  }

  function isFallbackArt() {
    return state.stress === 'no-artwork';
  }

  function isHostOffline() {
    return state.stress === 'host-offline' || state.stress === 'connect-fail';
  }

  function filteredTracks() {
    if (state.stress === 'empty') return [];
    const q = state.librarySearch.trim().toLowerCase();
    return F.tracks.filter((t) => {
      if (state.librarySource !== 'all' && t.source !== state.librarySource) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.codec.toLowerCase().includes(q)
      );
    });
  }

  function coverHtml(track, sizePx, extraClass = '') {
    const fb = isFallbackArt();
    const glyphSize = Math.max(13, Math.round(sizePx * 0.28));
    return `<div class="cover-box ${fb ? 'fallback' : ''} ${extraClass}" style="width:${sizePx}px;height:${sizePx}px;${fb ? '' : `background:${track.coverGradient};`}">
      <span class="cover-glyph" style="font-size:${glyphSize}px">${fb ? 'n.' : track.coverGlyph}</span>
    </div>`;
  }

  function waveformHtml(track, heightPx = 36) {
    const ratio = track.durationSec > 0 ? state.positionSec / track.durationSec : 0;
    return `<div class="wf-seek" style="height:${heightPx}px" data-action="seek">
      ${track.waveform
        .map((v, i, arr) => {
          const played = i / arr.length <= ratio;
          return `<div class="wf-bar ${played ? 'played' : ''}" style="height:${Math.max(12, v)}%"></div>`;
        })
        .join('')}
    </div>`;
  }

  function orbitalSvgHtml(sizePx) {
    const bars = 64;
    const cx = 140;
    const cy = 140;
    const r0 = 104;
    const lines = [];
    for (let i = 0; i < bars; i++) {
      const ang = (i / bars) * Math.PI * 2;
      const amp = state.playing ? 8 + ((Math.sin(i * 0.7 + state.positionSec * 0.4) + 1) * 11) : 5;
      const x1 = (cx + Math.cos(ang) * r0).toFixed(1);
      const y1 = (cy + Math.sin(ang) * r0).toFixed(1);
      const x2 = (cx + Math.cos(ang) * (r0 + amp)).toFixed(1);
      const y2 = (cy + Math.sin(ang) * (r0 + amp)).toFixed(1);
      lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" opacity="${(0.35 + (amp / 30) * 0.65).toFixed(2)}"/>`);
    }
    return `<svg class="orbital-ring-svg" viewBox="0 0 280 280" style="width:${sizePx + 64}px;height:${sizePx + 64}px;left:-32px;top:-32px;">${lines.join('')}</svg>`;
  }

  function focusSpectrumSvgHtml() {
    // Representative 260-bar arc segment around the vinyl platter
    const lines = [];
    const total = 84;
    for (let i = 0; i < total; i++) {
      const a = (-68 + (i / (total - 1)) * 136) * (Math.PI / 180);
      const r0 = 136;
      const amp = state.playing ? 6 + ((Math.cos(i * 0.45 + state.positionSec) + 1) * 12) : 4;
      const x1 = (160 + Math.cos(a) * r0).toFixed(1);
      const y1 = (160 + Math.sin(a) * r0).toFixed(1);
      const x2 = (160 + Math.cos(a) * (r0 + amp)).toFixed(1);
      const y2 = (160 + Math.sin(a) * (r0 + amp)).toFixed(1);
      lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" opacity="0.72"/>`);
    }
    return `<svg viewBox="0 0 320 320" style="position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);pointer-events:none;">${lines.join('')}</svg>`;
  }

  function editorialGalleryHtml() {
    const center = state.galleryCenter;
    return `<div class="editorial-gallery-wrap">
      <div class="editorial-giant-bg"><span>YOUR MUSIC</span><span>YOUR WORLD</span></div>
      <div class="editorial-track">
        ${F.playlists
          .map((pl, idx) => {
            const dist = Math.min(3, Math.abs(idx - center));
            return `<div class="editorial-card pos-${dist}" style="background:${pl.grad}" data-action="gallery-card" data-idx="${idx}">
              <div style="font-size:11px;opacity:0.78" class="mono">${pl.count} bài · ${pl.duration}</div>
              <div style="font-size:15px;font-weight:500;margin-top:4px">${pl.name}</div>
              ${dist === 0 ? `<div style="font-size:12px;opacity:0.82;margin-top:4px">${pl.desc}</div>` : ''}
            </div>`;
          })
          .join('')}
      </div>
    </div>`;
  }

  function renderNowPlayingMode(mode) {
    const t = currentTrack();
    const isLand = state.viewport === 'android-landscape';
    const isPort = state.viewport === 'android-portrait';
    const fb = isFallbackArt();
    const topAlert =
      state.stress === 'connect-fail'
        ? `<div class="non-occluding-alert"><span>Không thể kết nối máy chủ LAN (${F.hostInfo.ip})</span><button class="btn btn-secondary" style="height:26px;padding:0 10px;min-height:26px" data-action="reset-stress">Thử lại</button></div>`
        : state.stress === 'host-offline' && t.source === 'host'
          ? `<div class="non-occluding-alert"><span>Máy chủ đang ngoại tuyến — bài này tạm không khả dụng</span><button class="btn btn-secondary" style="height:26px;padding:0 10px;min-height:26px" data-action="play-idx" data-idx="0">Phát nhạc cục bộ</button></div>`
          : '';

    const modeSwitcher = `<div class="proto-group" style="background:var(--bg-surface);border-color:var(--border-hairline)">
      <button class="proto-btn ${mode === 'standard' ? 'active' : ''}" data-action="nav" data-screen="standard">Tiêu chuẩn</button>
      <button class="proto-btn ${mode === 'focus' ? 'active' : ''}" data-action="nav" data-screen="focus">Focus Vinyl</button>
      <button class="proto-btn ${mode === 'orbital' ? 'active' : ''}" data-action="nav" data-screen="orbital">Orbital</button>
    </div>`;

    const header = `<div style="display:flex;align-items:center;justify-content:space-between;padding:${isLand ? '8px 16px' : '14px 20px'};border-bottom:1px solid var(--border-hairline);background:var(--np-top-scrim);z-index:10;flex-shrink:0;">
      <button class="btn btn-quiet" style="height:${isLand ? '32px' : '36px'};min-height:${isLand ? '32px' : '36px'}" data-action="nav" data-screen="home">← Quay lại</button>
      ${modeSwitcher}
      <div style="display:flex;gap:6px">
        <button class="btn btn-quiet" style="height:${isLand ? '32px' : '36px'};min-height:${isLand ? '32px' : '36px'}" data-action="toggle-eq">EQ ${state.eqSlot}</button>
        <button class="btn btn-quiet" style="height:${isLand ? '32px' : '36px'};min-height:${isLand ? '32px' : '36px'}" data-action="toggle-queue">Hàng đợi (${state.queueIds.length})</button>
      </div>
    </div>`;

    const transport = `<div style="display:flex;flex-direction:column;gap:${isLand ? '6px' : '10px'};width:100%;">
      ${waveformHtml(t, isLand ? 24 : 36)}
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <span class="mono" style="font-size:12px;color:var(--text-muted)">${fmt(state.positionSec)}</span>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn btn-quiet btn-icon" data-action="prev">⏮</button>
          <button class="btn btn-primary btn-pill" style="width:${isLand ? '40px' : '48px'};height:${isLand ? '40px' : '48px'};min-height:${isLand ? '40px' : '48px'};padding:0;" data-action="toggle-play">${state.playing ? '❚❚' : '▶'}</button>
          <button class="btn btn-quiet btn-icon" data-action="next">⏭</button>
        </div>
        <span class="mono" style="font-size:12px;color:var(--text-muted)">${fmt(t.durationSec)}</span>
      </div>
    </div>`;

    const eqPopover = state.eqOpen
      ? `<div style="position:absolute;right:18px;top:${isLand ? '48px' : '60px'};z-index:50;width:270px;background:var(--bg-surface);border:1px solid var(--border-hairline);border-radius:14px;padding:14px;box-shadow:0 14px 36px rgba(0,0,0,0.35);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <strong style="font-size:13px;font-weight:500">Quick EQ · Vị trí ${state.eqSlot}</strong>
            <button class="btn btn-quiet" style="height:26px;min-height:26px;padding:0 8px" data-action="toggle-eq">Đóng</button>
          </div>
          <div style="display:flex;gap:6px;margin-bottom:10px">
            <button class="btn ${state.eqSlot === 'A' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;height:30px;min-height:30px" data-action="eq-slot" data-slot="A">A · Flat</button>
            <button class="btn ${state.eqSlot === 'B' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;height:30px;min-height:30px" data-action="eq-slot" data-slot="B">B · Warm Vocal</button>
          </div>
          <div class="mono" style="font-size:11px;color:var(--text-muted)">${state.eqSlot === 'A' ? 'DSP Bypass (Bit-Exact PCM)' : 'Parametric 10-band · Auto Headroom -2.4 dB'}</div>
        </div>`
      : '';

    let body = '';
    if (mode === 'standard') {
      const artSize = isLand ? 168 : isPort ? 248 : 340;
      const layoutStyle = isPort
        ? 'display:flex;flex-direction:column;align-items:center;gap:16px;padding:18px 20px;overflow-y:auto;flex:1;'
        : `display:grid;grid-template-columns:${isLand ? '200px 1fr' : '1.05fr 1fr'};gap:${isLand ? '20px' : '36px'};align-items:center;padding:${isLand ? '14px 24px' : '28px 44px'};flex:1;overflow-y:auto;`;
      body = `<div style="${layoutStyle}">
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;">
          ${coverHtml(t, artSize)}
          ${config.id === 'concept-c' ? `<div class="chip mono">${t.codec} · ${t.spec} → Bypass → WASAPI</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:${isLand ? '10px' : '16px'};min-width:0;width:100%;">
          <div>
            <h2 class="line-clamp-2" style="font-size:${isLand ? '17px' : isPort ? '19px' : '24px'};font-weight:500;line-height:1.25;">${t.title}</h2>
            <p class="trunc" style="color:var(--text-secondary);margin-top:4px;font-size:${isLand ? '13px' : '14px'}">${t.artist}</p>
            <p class="mono" style="color:var(--text-muted);font-size:12px;margin-top:4px">${t.album} · ${t.codec} ${t.spec}</p>
          </div>
          ${!isLand ? `<div style="background:var(--bg-surface);border:1px solid var(--border-hairline);border-radius:12px;padding:12px 14px;max-height:150px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
            ${t.lyrics.length ? t.lyrics.map((l, i) => `<div style="font-size:${i === 2 ? '14px' : '13px'};color:${i === 2 ? 'var(--text-primary)' : 'var(--text-muted)'};font-weight:${i === 2 ? '500' : '400'}">${l.text}</div>`).join('') : '<div style="color:var(--text-muted);font-size:13px">Chưa có lời bài hát — nhấn Thêm lời để nhập file .lrc</div>'}
          </div>` : ''}
          ${transport}
        </div>
      </div>`;
    } else if (mode === 'focus') {
      // Protected FIX3 Focus Vinyl: curved arc-following multiline lyrics + 260-bar spectrum + platter
      const discSize = isLand ? 200 : isPort ? 220 : 310;
      const layoutStyle = isPort
        ? 'display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:14px;padding:14px 20px 18px;flex:1;overflow-y:auto;'
        : `display:grid;grid-template-columns:${isLand ? '240px 1fr' : '380px 1fr'};gap:${isLand ? '24px' : '44px'};align-items:center;padding:${isLand ? '12px 24px' : '24px 48px'};flex:1;overflow:hidden;`;
      body = `<div style="${layoutStyle}">
        <div style="position:relative;display:flex;align-items:center;justify-content:center;">
          ${focusSpectrumSvgHtml()}
          <div class="vinyl-disc ${state.playing ? 'spinning' : ''}" style="width:${discSize}px;height:${discSize}px;">
            <div class="vinyl-label" style="${fb ? 'background:var(--bg-raised);' : `background:${t.coverGradient};`}">
              <div class="vinyl-spindle"></div>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:${isLand ? '10px' : '20px'};min-width:0;width:100%;">
          <div class="focus-arc-lyrics">
            ${t.lyrics.length
              ? `<div class="arc-line past-2">${t.lyrics[0]?.text || ''}</div>
                 <div class="arc-line past-1">${t.lyrics[1]?.text || ''}</div>
                 <div class="arc-line current">${t.lyrics[2]?.text || t.title}</div>
                 <div class="arc-line next-1">${t.lyrics[3]?.text || ''}</div>
                 ${!isLand ? `<div class="arc-line next-2">${t.lyrics[4]?.text || ''}</div>` : ''}`
              : `<div class="arc-line current">Nhạc không lời · ${t.codec} ${t.spec}</div>`}
          </div>
          <div style="border-top:1px solid var(--border-hairline);padding-top:${isLand ? '8px' : '14px'};display:flex;flex-direction:column;gap:8px;">
            <div class="trunc" style="font-size:14px;font-weight:500">${t.title}</div>
            <div class="trunc" style="font-size:12px;color:var(--text-secondary)">${t.artist}</div>
            ${transport}
          </div>
        </div>
      </div>`;
    } else {
      // Protected Orbital 360 Ring + left-shift lyrics (ZERO purple donut blob; non-occluding top alert!)
      const discSize = isLand ? 168 : isPort ? 196 : 230;
      const layoutStyle = isPort
        ? 'display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:14px;padding:18px 20px;flex:1;overflow-y:auto;'
        : `display:grid;grid-template-columns:${state.lyricsOpen ? '1fr 1fr' : '1fr'};gap:28px;align-items:center;justify-items:center;padding:${isLand ? '12px 28px' : '24px 48px'};flex:1;overflow:hidden;`;
      body = `<div style="${layoutStyle}">
        <div style="display:flex;flex-direction:column;align-items:center;gap:${isLand ? '10px' : '20px'};max-width:440px;width:100%;">
          <div class="orbital-stage" style="width:${discSize}px;height:${discSize}px;margin:12px 0;">
            ${orbitalSvgHtml(discSize)}
            <div class="vinyl-disc ${state.playing ? 'spinning' : ''}" style="width:${discSize}px;height:${discSize}px;">
              <div class="vinyl-label" style="${fb ? 'background:var(--bg-raised);' : `background:${t.coverGradient};`}">
                <div class="vinyl-spindle"></div>
              </div>
            </div>
          </div>
          <div style="text-align:center;width:100%;">
            <div class="trunc" style="font-size:16px;font-weight:500">${t.title}</div>
            <div class="trunc" style="font-size:13px;color:var(--text-secondary);margin-top:2px">${t.artist}</div>
          </div>
          ${transport}
        </div>
        ${state.lyricsOpen && !isPort ? `<div style="width:100%;max-width:420px;background:var(--bg-surface);border:1px solid var(--border-hairline);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px;max-height:${isLand ? '240px' : '380px'};overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:13px;font-weight:500">Lời bài hát</span>
            <button class="btn btn-quiet" style="height:26px;min-height:26px;padding:0 8px" data-action="toggle-lyrics">Ẩn</button>
          </div>
          ${t.lyrics.length ? t.lyrics.map((l, i) => `<div style="font-size:${i === 2 ? '16px' : '13px'};color:${i === 2 ? 'var(--text-primary)' : 'var(--text-muted)'};font-weight:${i === 2 ? '500' : '400'};line-height:1.6">${l.text}</div>`).join('') : '<div style="color:var(--text-muted)">Bản thu không lời</div>'}
        </div>` : ''}
      </div>`;
    }

    return `<div style="position:relative;display:flex;flex-direction:column;flex:1;height:100%;background:var(--bg-page);overflow:hidden;">
      ${header}
      ${topAlert}
      ${eqPopover}
      ${body}
    </div>`;
  }

  function renderQueueOverlay() {
    if (!state.queueOpen) return '';
    return `<div class="overlay-drawer">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h3 style="font-size:15px;font-weight:500">Hàng đợi phát</h3>
        <button class="btn btn-quiet" style="height:30px;min-height:30px;padding:0 10px" data-action="toggle-queue">Đóng</button>
      </div>
      <div style="font-size:12px;color:var(--text-muted)">Đang phát</div>
      ${[currentTrack()]
        .map(
          (t) => `<div style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;background:var(--bg-raised);border:1px solid var(--border-hairline);">
            ${coverHtml(t, 40)}
            <div style="min-width:0;flex:1;">
              <div class="trunc" style="font-weight:500;font-size:13px">${t.title}</div>
              <div class="trunc" style="font-size:12px;color:var(--text-secondary)">${t.artist}</div>
            </div>
          </div>`,
        )
        .join('')}
      <div style="font-size:12px;color:var(--text-muted);margin-top:4px">Tiếp theo</div>
      <div style="display:flex;flex-direction:column;gap:6px;overflow-y:auto;flex:1;">
        ${F.tracks
          .map((t, idx) =>
            idx === state.trackIndex
              ? ''
              : `<div style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;background:var(--bg-page);border:1px solid var(--border-hairline);cursor:pointer;" data-action="play-idx" data-idx="${idx}">
                  ${coverHtml(t, 34)}
                  <div style="min-width:0;flex:1;">
                    <div class="trunc" style="font-size:13px">${t.title}</div>
                    <div class="trunc" style="font-size:11px;color:var(--text-muted)">${t.artist}</div>
                  </div>
                  <span class="mono" style="font-size:11px;color:var(--text-muted)">${fmt(t.durationSec)}</span>
                </div>`,
          )
          .join('')}
      </div>
    </div>`;
  }

  function renderMiniPlayer() {
    if (['standard', 'focus', 'orbital'].includes(state.screen)) return '';
    const t = currentTrack();
    const isPort = state.viewport === 'android-portrait';
    const isLand = state.viewport === 'android-landscape';
    return `<div class="mini-player">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;cursor:pointer;" data-action="nav" data-screen="standard">
        ${coverHtml(t, isPort || isLand ? 40 : 44)}
        <div style="min-width:0;flex:1;">
          <div class="trunc" style="font-size:13px;font-weight:500">${t.title}</div>
          <div class="trunc" style="font-size:12px;color:var(--text-secondary)">${t.artist}</div>
        </div>
      </div>
      ${!isPort && !isLand ? `<div style="display:flex;align-items:center;gap:14px;width:440px;">
        <button class="btn btn-quiet btn-icon" data-action="prev">⏮</button>
        <button class="btn btn-primary btn-pill" style="width:38px;height:38px;padding:0;" data-action="toggle-play">${state.playing ? '❚❚' : '▶'}</button>
        <button class="btn btn-quiet btn-icon" data-action="next">⏭</button>
        <div style="flex:1">${waveformHtml(t, 26)}</div>
        <span class="mono" style="font-size:11px;color:var(--text-muted)">${fmt(state.positionSec)} / ${fmt(t.durationSec)}</span>
      </div>` : `<div style="display:flex;align-items:center;gap:6px;">
        <button class="btn btn-primary btn-pill" style="width:40px;height:40px;min-height:40px;padding:0;" data-action="toggle-play">${state.playing ? '❚❚' : '▶'}</button>
        <button class="btn btn-quiet btn-icon" style="width:40px;height:40px;min-height:40px;" data-action="next">⏭</button>
      </div>`}
      ${!isPort && !isLand ? `<div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;">
        <button class="btn btn-quiet" style="height:30px;padding:0 10px" data-action="nav" data-screen="focus">Focus</button>
        <button class="btn btn-quiet" style="height:30px;padding:0 10px" data-action="nav" data-screen="orbital">Orbital</button>
        <button class="btn btn-quiet" style="height:30px;padding:0 10px" data-action="toggle-queue">Hàng đợi</button>
      </div>` : ''}
    </div>`;
  }

  function renderConnectScreen() {
    const offline = isHostOffline();
    return `<div style="display:flex;flex-direction:column;gap:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <h2 style="font-size:20px;font-weight:500">NỐT Connect</h2>
          <p style="font-size:13px;color:var(--text-secondary)">Nghe thư viện nhạc nguyên bản giữa Windows và Android trong mạng LAN</p>
        </div>
        <span class="chip ${offline ? 'chip-err' : 'chip-ok'}">${offline ? 'Máy chủ ngoại tuyến' : 'Đã kết nối LAN · TLS SPKI'}</span>
      </div>

      ${state.stress === 'connect-fail' ? `<div style="padding:14px 16px;border-radius:12px;background:var(--bg-surface);border:1px solid var(--status-error);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-weight:500;font-size:13px">Không thể kết nối máy chủ ${F.hostInfo.hostName}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">Kiểm tra hai thiết bị đang cùng mạng Wi-Fi LAN hoặc xác nhận chứng chỉ SPKI.</div>
        </div>
        <button class="btn btn-primary" data-action="reset-stress">Thử kết nối lại</button>
      </div>` : ''}

      <div style="display:grid;grid-template-columns:${state.viewport === 'android-portrait' ? '1fr' : '1.15fr 1fr'};gap:16px;">
        <div style="background:var(--bg-surface);border:1px solid var(--border-hairline);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:15px;font-weight:500">${F.hostInfo.hostName}</strong>
            <span class="mono" style="font-size:12px;color:var(--text-muted)">${F.hostInfo.sharedTracks} bài</span>
          </div>
          <div style="font-size:13px;color:var(--text-secondary)">Phát trực tiếp nguyên bản FLAC / ALAC / WAV, không nén lại qua Internet.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" data-action="nav" data-screen="library">Nghe nhạc trong Thư viện</button>
            <button class="btn btn-secondary" data-action="new-invite">Tạo mã ghép nối mới</button>
          </div>
          <div style="padding:10px 12px;border-radius:10px;background:var(--bg-deep);border:1px solid var(--border-hairline);display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;color:var(--text-muted)">Mã mời một lần (5 phút)</span>
            <span class="mono" style="font-size:14px;font-weight:500;letter-spacing:0.06em">${state.inviteCode}</span>
          </div>
          <button class="btn btn-quiet" style="justify-content:space-between;width:100%" data-action="toggle-advanced">
            <span>Nâng cao (TLS SPKI, Cổng mạng, Xoay vòng khóa)</span>
            <span>${state.advancedOpen ? '▲' : '▼'}</span>
          </button>
          ${state.advancedOpen ? `<div class="mono" style="font-size:12px;color:var(--text-secondary);background:var(--bg-deep);padding:10px 12px;border-radius:10px;display:flex;flex-direction:column;gap:4px;">
            <div>Địa chỉ LAN: ${F.hostInfo.ip}</div>
            <div>Chứng chỉ SPKI: ${F.hostInfo.spki}</div>
            <div>Phạm vi: LAN Direct (không mở WAN)</div>
          </div>` : ''}
        </div>

        <div style="background:var(--bg-surface);border:1px solid var(--border-hairline);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px;">
          <strong style="font-size:14px;font-weight:500">Thiết bị đã cấp quyền (${state.devices.length})</strong>
          ${state.devices
            .map(
              (d) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:var(--bg-deep);border:1px solid var(--border-hairline);">
                <div>
                  <div style="font-size:13px;font-weight:500">${d.name}</div>
                  <div style="font-size:11px;color:var(--text-muted)">${d.platform} · ${d.state === 'revoked' ? 'Đã thu hồi quyền' : d.lastSeen}</div>
                </div>
                ${d.state === 'authorized'
                  ? `<button class="btn btn-secondary" style="height:30px;min-height:30px;padding:0 10px" data-action="revoke-dev" data-id="${d.id}">Thu hồi</button>`
                  : `<span class="chip chip-err">Đã thu hồi</span>`}
              </div>`,
            )
            .join('')}
        </div>
      </div>
    </div>`;
  }

  function render() {
    const root = document.getElementById('app');
    const isNowPlaying = ['standard', 'focus', 'orbital'].includes(state.screen);
    const screenButtons = [
      ['home', 'Trang chủ'],
      ['library', 'Thư viện'],
      ['album', 'Album / Nghệ sĩ'],
      ['playlist', 'Playlist'],
      ['standard', 'Standard NP'],
      ['focus', 'Focus Vinyl'],
      ['orbital', 'Orbital'],
      ['connect', 'Connect'],
    ];

    const helpers = {
      F,
      state,
      fmt,
      currentTrack,
      filteredTracks,
      isFallbackArt,
      isHostOffline,
      coverHtml,
      waveformHtml,
      editorialGalleryHtml,
      renderConnectScreen,
      renderMiniPlayer,
    };

    const innerContent = isNowPlaying
      ? renderNowPlayingMode(state.screen)
      : config.renderShell(helpers);

    root.innerHTML = `
      <div class="proto-bar">
        <div class="proto-badge">
          <span class="proto-pill">MOCK / PROTOTYPE</span>
          <span>${config.name}</span>
          <a href="../index.html" style="color:#a69b87;text-decoration:none;font-size:12px;margin-left:6px">← So sánh 3 Concept</a>
        </div>
        <div class="proto-controls">
          <div class="proto-group">
            <button class="proto-btn ${state.viewport === 'windows' ? 'active' : ''}" data-action="viewport" data-vp="windows">Windows</button>
            <button class="proto-btn ${state.viewport === 'android-portrait' ? 'active' : ''}" data-action="viewport" data-vp="android-portrait">Android Dọc</button>
            <button class="proto-btn ${state.viewport === 'android-landscape' ? 'active' : ''}" data-action="viewport" data-vp="android-landscape">Android Ngang</button>
          </div>
          <div class="proto-group">
            <button class="proto-btn ${state.theme === 'dark' ? 'active' : ''}" data-action="theme" data-theme="dark">Dark</button>
            <button class="proto-btn ${state.theme === 'light' ? 'active' : ''}" data-action="theme" data-theme="light">Light</button>
          </div>
          <select class="proto-select" data-action="screen-select" aria-label="Screen">
            ${screenButtons.map(([id, label]) => `<option value="${id}" ${state.screen === id ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          <select class="proto-select" data-action="stress-select" aria-label="Stress State">
            <option value="normal" ${state.stress === 'normal' ? 'selected' : ''}>State: Bình thường (VN dài + Lyrics)</option>
            <option value="no-artwork" ${state.stress === 'no-artwork' ? 'selected' : ''}>State: Không có ảnh bìa</option>
            <option value="host-offline" ${state.stress === 'host-offline' ? 'selected' : ''}>State: Host ngoại tuyến</option>
            <option value="loading" ${state.stress === 'loading' ? 'selected' : ''}>State: Đang tải</option>
            <option value="empty" ${state.stress === 'empty' ? 'selected' : ''}>State: Thư viện trống</option>
            <option value="connect-fail" ${state.stress === 'connect-fail' ? 'selected' : ''}>State: Lỗi kết nối</option>
          </select>
        </div>
      </div>
      <div class="proto-stage">
        <div class="device-frame vp-${state.viewport} theme-${state.theme}" data-concept="${config.id}">
          ${innerContent}
          ${renderQueueOverlay()}
        </div>
      </div>
    `;
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const act = el.dataset.action;
    if (act === 'viewport') state.viewport = el.dataset.vp;
    else if (act === 'theme') state.theme = el.dataset.theme;
    else if (act === 'nav') state.screen = el.dataset.screen;
    else if (act === 'toggle-play') state.playing = !state.playing;
    else if (act === 'next') { state.trackIndex = (state.trackIndex + 1) % F.tracks.length; state.positionSec = 18; }
    else if (act === 'prev') { state.trackIndex = (state.trackIndex - 1 + F.tracks.length) % F.tracks.length; state.positionSec = 18; }
    else if (act === 'play-idx') { state.trackIndex = Number(el.dataset.idx) || 0; state.playing = true; state.positionSec = 24; }
    else if (act === 'gallery-card') state.galleryCenter = Number(el.dataset.idx);
    else if (act === 'source') state.librarySource = el.dataset.source;
    else if (act === 'lib-tab') state.libraryTab = el.dataset.tab;
    else if (act === 'select-album') { state.selectedAlbum = el.dataset.album; state.screen = 'album'; }
    else if (act === 'toggle-queue') state.queueOpen = !state.queueOpen;
    else if (act === 'toggle-eq') state.eqOpen = !state.eqOpen;
    else if (act === 'eq-slot') state.eqSlot = el.dataset.slot;
    else if (act === 'toggle-lyrics') state.lyricsOpen = !state.lyricsOpen;
    else if (act === 'toggle-advanced') state.advancedOpen = !state.advancedOpen;
    else if (act === 'reset-stress') state.stress = 'normal';
    else if (act === 'new-invite') state.inviteCode = 'M4RT-' + Math.random().toString(36).slice(2, 6).toUpperCase() + '-9Q2W';
    else if (act === 'revoke-dev') {
      const dev = state.devices.find((d) => d.id === el.dataset.id);
      if (dev) dev.state = 'revoked';
    } else if (act === 'seek') {
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      state.positionSec = Math.round(ratio * currentTrack().durationSec);
    }
    render();
  });

  document.addEventListener('change', (e) => {
    const act = e.target.dataset?.action;
    if (act === 'screen-select') { state.screen = e.target.value; render(); }
    else if (act === 'stress-select') { state.stress = e.target.value; render(); }
  });

  document.addEventListener('input', (e) => {
    if (e.target.dataset?.action === 'lib-search') {
      state.librarySearch = e.target.value;
      render();
      const inp = document.querySelector('[data-action="lib-search"]');
      if (inp) { inp.focus(); inp.selectionStart = inp.selectionEnd = state.librarySearch.length; }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === '1') { state.screen = 'standard'; render(); }
    else if (e.key === '2') { state.screen = 'focus'; render(); }
    else if (e.key === '3') { state.screen = 'orbital'; render(); }
    else if (e.key === ' ') { e.preventDefault(); state.playing = !state.playing; render(); }
    else if (e.key === 'Escape' && (state.queueOpen || state.eqOpen)) { state.queueOpen = false; state.eqOpen = false; render(); }
  });

  render();
};
