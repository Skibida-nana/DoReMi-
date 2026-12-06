import type { NativeAudioRequest, NativeAudioResponse } from '../../shared/types/native-audio';

interface SeekWork {
  request: NativeAudioRequest<'seek'>;
  finish: (result: NativeAudioResponse) => void;
}

export class QueuedAudioSeek {
  private latest?: SeekWork;
  private superseded = 0;

  constructor(readonly generation: number) {}

  replace(request: NativeAudioRequest<'seek'>): Promise<NativeAudioResponse> {
    if (this.latest) {
      this.latest.finish({ ok: false, code: 'STALE_GENERATION' });
      this.superseded = Math.min(this.superseded + 1, 0xffff_ffff);
    }
    return new Promise((finish) => { this.latest = { request, finish }; });
  }

  take(): SeekWork & { superseded: number } {
    if (!this.latest) throw new Error('Expected a queued seek');
    const work = { ...this.latest, superseded: this.superseded };
    this.latest = undefined;
    this.superseded = 0;
    return work;
  }
}
