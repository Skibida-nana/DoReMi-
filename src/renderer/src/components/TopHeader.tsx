import { ArrowLeft, ArrowRight, Globe, Wifi } from 'lucide-react';
import { NotSymbol, NotWordmark } from '../assets/brand/NotBrandMark';
import { useConnectState } from '../stores/connect-store';
import { uiStore, useUiState } from '../stores/ui-store';

/**
 * Minimal top identity & navigation history strip.
 * Native Windows title bar provides genuine OS window controls (Minimize / Maximize / Close),
 * so no redundant upper-right toolbar or custom window controls are rendered here (RC2-14).
 */
export function TopHeader() {
  const ui = useUiState();
  const connect = useConnectState();
  const canGoBack = uiStore.canGoBack();
  const canGoForward = uiStore.canGoForward();

  const activeRemoteSource =
    ui.librarySourceId !== 'local'
      ? connect.clientSnapshot?.rememberedHosts.find(
          (h) => `connect:${h.hostId}` === ui.librarySourceId,
        ) ?? null
      : null;

  return (
    <header
      data-testid="app-top-header"
      className="relative z-20 flex h-12 shrink-0 items-center justify-between px-6 sm:px-9"
    >
      {/* Left: Restored Brand Identity + Back/Forward History */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => uiStore.navigate('home')}
          className="flex items-center gap-2 text-left transition hover:opacity-90"
          aria-label="NỐT — Trang chủ"
        >
          <NotSymbol size={20} className="transition-colors duration-500" />
          <NotWordmark className="text-[var(--text-primary)]" />
        </button>

        {(canGoBack || canGoForward) && (
          <div className="ml-1 flex items-center gap-1 border-l border-[var(--border-subtle)] pl-2.5">
            <button
              type="button"
              data-testid="header-back-btn"
              disabled={!canGoBack}
              onClick={() => uiStore.goBack()}
              title="Quay lại (Alt + Left)"
              aria-label="Quay lại"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="header-forward-btn"
              disabled={!canGoForward}
              onClick={() => uiStore.goForward()}
              title="Tiến tới"
              aria-label="Tiến tới"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <span className="hidden h-3 w-px bg-[var(--border-glass)] sm:inline-block" />

        <span className="hidden text-[11px] font-medium tracking-[0.06em] text-[var(--text-muted)] sm:inline-block">
          Offline Windows Hi-Res Audio
        </span>
      </div>

      {/* Right: Subtle active source context indicator only (no redundant toolbar) */}
      {activeRemoteSource && (
        <button
          type="button"
          onClick={() => uiStore.navigate('server')}
          className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-glass-light)] px-3 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-glass)] hover:text-[var(--text-primary)]"
          title="Đang duyệt nguồn từ xa — nhấn để mở NỐT Connect"
        >
          {connect.clientSnapshot?.activeTransport === 'remote-https' ? (
            <Globe className="h-3 w-3 text-emerald-400" />
          ) : (
            <Wifi className="h-3 w-3 text-sky-400" />
          )}
          <span className="max-w-[160px] truncate">{activeRemoteSource.displayName}</span>
        </button>
      )}
    </header>
  );
}
