import { useSyncExternalStore } from 'react';
import {
  createInitialUpdateState,
  type UpdateActionResult,
  type UpdateChannel,
  type UpdateStartDownloadOptions,
  type UpdateStateSnapshot,
} from '../../../shared/types/update';

type Listener = () => void;

class UpdateStore {
  private state: UpdateStateSnapshot = createInitialUpdateState('1.0.0', 'stable', 'windows');
  private listeners = new Set<Listener>();
  private initialized = false;
  private unsubscribeIpc: (() => void) | null = null;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    if (!this.initialized) {
      this.initialize();
    }
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): UpdateStateSnapshot => this.state;

  private setState(next: UpdateStateSnapshot): void {
    this.state = next;
    for (const listener of this.listeners) {
      listener();
    }
  }

  public initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateGetState) return;

    void api
      .updateGetState()
      .then((snapshot) => {
        if (snapshot) {
          this.setState(snapshot);
        }
      })
      .catch(() => {
        // Non-fatal in preview/test harnesses
      });

    if (api.onUpdateStateChanged) {
      this.unsubscribeIpc = api.onUpdateStateChanged((snapshot) => {
        if (snapshot) {
          this.setState(snapshot);
        }
      });
    }
  }

  public dispose(): void {
    this.unsubscribeIpc?.();
    this.unsubscribeIpc = null;
    this.initialized = false;
  }

  public async checkForUpdates(): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateCheckForUpdates) return null;
    const result = await api.updateCheckForUpdates();
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async setChannel(channel: UpdateChannel): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateSetChannel) return null;
    const result = await api.updateSetChannel(channel);
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async startDownload(
    options?: UpdateStartDownloadOptions,
  ): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateStartDownload) return null;
    const result = await api.updateStartDownload(options);
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async cancelDownload(): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateCancelDownload) return null;
    const result = await api.updateCancelDownload();
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async deferUpdate(): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateDefer) return null;
    const result = await api.updateDefer();
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async installNow(): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateInstallNow) return null;
    const result = await api.updateInstallNow();
    if (result?.state) this.setState(result.state);
    return result;
  }

  public syncPlaybackActive(playing: boolean): void {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateSetPlaybackActive) return;
    void api.updateSetPlaybackActive(playing).catch(() => {});
  }

  public async dismissWhatsNew(version?: string): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateDismissWhatsNew) return null;
    const result = await api.updateDismissWhatsNew(version);
    if (result?.state) this.setState(result.state);
    return result;
  }

  public async openWhatsNew(): Promise<UpdateActionResult | null> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.updateOpenWhatsNew) return null;
    const result = await api.updateOpenWhatsNew();
    if (result?.state) this.setState(result.state);
    return result;
  }
}

export const updateStore = new UpdateStore();

export function useUpdateState(): UpdateStateSnapshot {
  return useSyncExternalStore(
    updateStore.subscribe,
    updateStore.getSnapshot,
    updateStore.getSnapshot,
  );
}
