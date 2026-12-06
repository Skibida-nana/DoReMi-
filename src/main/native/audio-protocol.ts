import { isValidTrackUuid } from '../../shared/contracts/media-protocol';
import {
  NATIVE_AUDIO_PROTOCOL_VERSION,
  type NativeAudioCapabilities,
  type NativeAudioErrorCode,
  type ExtendedNativeAudioRequest,
} from '../../shared/types/native-audio';
import { isRecord, isRequestId } from './protocol';
import { NALI_DSP_VERSION, type NaliDspSettings } from '../../shared/types/nali-dsp';
import {
  EQ_MIN_GAIN_DB, EQ_MAX_GAIN_DB, GRAPHIC_BAND_COUNT, PARAMETRIC_BAND_COUNT,
  PARAMETRIC_MIN_FREQ_HZ, PARAMETRIC_DEFAULT_MAX_FREQ_HZ, PARAMETRIC_MIN_Q, PARAMETRIC_MAX_Q,
  PREAMP_MIN_DB, PREAMP_MAX_DB,
} from '../../shared/utils/audio-dsp';

function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && actual.every((key) => keys.includes(key));
}

const bounded = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const filterTypes = new Set(['peaking', 'lowshelf', 'highshelf', 'lowpass', 'highpass', 'notch']);

function isDspSettings(value: unknown): value is NaliDspSettings {
  if (!isRecord(value) || !exactKeys(value, ['version', 'revision', 'audioLab', 'replayGain',
    'trackReplayGain', 'volume', 'muted', 'transition']) || value.version !== NALI_DSP_VERSION ||
    !isRequestId(value.revision) || !bounded(value.volume, 0, 1) || typeof value.muted !== 'boolean') return false;
  const { audioLab, replayGain, trackReplayGain, transition } = value;
  if (!isRecord(audioLab) || !exactKeys(audioLab, ['enabled', 'spectrumEnabled', 'slot']) ||
    typeof audioLab.enabled !== 'boolean' || typeof audioLab.spectrumEnabled !== 'boolean' ||
    !isRecord(replayGain) || !exactKeys(replayGain, ['mode', 'preventClipping']) ||
    (replayGain.mode !== 'off' && replayGain.mode !== 'track' && replayGain.mode !== 'album') ||
    typeof replayGain.preventClipping !== 'boolean' || !isRecord(transition) ||
    !exactKeys(transition, ['enabled', 'durationSec']) || typeof transition.enabled !== 'boolean' ||
    (transition.durationSec !== 0.5 && transition.durationSec !== 1 &&
      transition.durationSec !== 2 && transition.durationSec !== 3)) return false;
  if (trackReplayGain !== null && (!isRecord(trackReplayGain) ||
    !exactKeys(trackReplayGain, ['trackGainDb', 'albumGainDb', 'trackPeak', 'albumPeak']) ||
    ![trackReplayGain.trackGainDb, trackReplayGain.albumGainDb].every((db) => db === null || bounded(db, -40, 40)) ||
    ![trackReplayGain.trackPeak, trackReplayGain.albumPeak].every((peak) => peak === null || bounded(peak, 0, 4)))) return false;
  const { slot } = audioLab;
  if (!isRecord(slot) || !exactKeys(slot, ['mode', 'graphicGainsDb', 'parametricBands', 'preampDb',
    'autoHeadroom', 'activePresetId']) || (slot.mode !== 'graphic' && slot.mode !== 'parametric') ||
    !bounded(slot.preampDb, PREAMP_MIN_DB, PREAMP_MAX_DB) || typeof slot.autoHeadroom !== 'boolean' ||
    (slot.activePresetId !== null && (typeof slot.activePresetId !== 'string' || slot.activePresetId.length > 64)) ||
    !Array.isArray(slot.graphicGainsDb) || slot.graphicGainsDb.length !== GRAPHIC_BAND_COUNT ||
    !Array.from(slot.graphicGainsDb).every((db) => bounded(db, EQ_MIN_GAIN_DB, EQ_MAX_GAIN_DB)) ||
    !Array.isArray(slot.parametricBands) || slot.parametricBands.length !== PARAMETRIC_BAND_COUNT) return false;
  return Array.from(slot.parametricBands).every((band: unknown) => isRecord(band) &&
    exactKeys(band, ['id', 'enabled', 'type', 'frequencyHz', 'gainDb', 'q']) &&
    typeof band.id === 'string' && band.id.length > 0 && band.id.length <= 32 && typeof band.enabled === 'boolean' &&
    typeof band.type === 'string' && filterTypes.has(band.type) &&
    bounded(band.frequencyHz, PARAMETRIC_MIN_FREQ_HZ, PARAMETRIC_DEFAULT_MAX_FREQ_HZ) &&
    bounded(band.gainDb, EQ_MIN_GAIN_DB, EQ_MAX_GAIN_DB) && bounded(band.q, PARAMETRIC_MIN_Q, PARAMETRIC_MAX_Q));
}

export function parseAudioRequest(value: unknown): ExtendedNativeAudioRequest | null {
  if (!isRecord(value) || value.version !== NATIVE_AUDIO_PROTOCOL_VERSION) return null;
  const { version, command, generation, payload } = value;
  const envelope = ['version', 'command'];
  switch (command) {
    case 'open':
    case 'load':
      if (isRequestId(generation) && exactKeys(value, [...envelope, 'generation', 'payload']) &&
          isRecord(payload) && exactKeys(payload, ['trackId']) && isValidTrackUuid(payload.trackId)) {
        return { version, command, generation, payload: { trackId: payload.trackId.toLowerCase() } };
      }
      return null;
    case 'play':
    case 'pause':
    case 'resume':
    case 'stop':
    case 'queryDsp':
    case 'queryVisualization':
      return isRequestId(generation) && exactKeys(value, [...envelope, 'generation'])
        ? { version, command, generation }
        : null;
    case 'setDsp':
      return isRequestId(generation) && exactKeys(value, [...envelope, 'generation', 'payload']) && isDspSettings(payload)
        ? { version, command, generation, payload }
        : null;
    case 'seek':
      if (isRequestId(generation) && exactKeys(value, [...envelope, 'generation', 'payload']) &&
          isRecord(payload) && exactKeys(payload, ['positionSeconds']) &&
          typeof payload.positionSeconds === 'number' &&
          Number.isFinite(payload.positionSeconds) && payload.positionSeconds >= 0) {
        return { version, command, generation, payload: { positionSeconds: payload.positionSeconds } };
      }
      return null;
    case 'listOutputDevices':
    case 'queryState':
    case 'querySignalPath':
    case 'queryCapabilities':
      return exactKeys(value, envelope) ? { version, command } : null;
    default:
      if (!exactKeys(value, [...envelope, 'payload']) || !isRecord(payload)) return null;
  }

  switch (command) {
    case 'setOutputMode': {
      const { mode, fallbackPolicy } = payload;
      return exactKeys(payload, ['mode', 'fallbackPolicy']) &&
        (mode === 'shared' || mode === 'exclusive') && (fallbackPolicy === 'stop' || fallbackPolicy === 'shared')
        ? { version, command, payload: { mode, fallbackPolicy } }
        : null;
    }
    case 'selectOutputDevice': {
      const { deviceId } = payload;
      return exactKeys(payload, ['deviceId']) &&
        (deviceId === null || (typeof deviceId === 'string' && deviceId.length > 0 &&
          deviceId.length <= 512 && !/[\u0000-\u001f\u007f]/u.test(deviceId)))
        ? { version, command, payload: { deviceId } }
        : null;
    }
    case 'setPureAudio':
      return exactKeys(payload, ['enabled']) && typeof payload.enabled === 'boolean'
        ? { version, command, payload: { enabled: payload.enabled } }
        : null;
    default:
      return null;
  }
}

export function handleDisabledAudioRequest(value: unknown):
  { ok: true; result: NativeAudioCapabilities } | { ok: false; code: NativeAudioErrorCode } {
  const request = parseAudioRequest(value);
  if (!request) {
    const mismatch = isRecord(value) && 'version' in value && value.version !== NATIVE_AUDIO_PROTOCOL_VERSION;
    return { ok: false, code: mismatch ? 'PROTOCOL_MISMATCH' : 'INVALID_REQUEST' };
  }
  if (request.command !== 'queryCapabilities') return { ok: false, code: 'DISABLED' };
  return {
    ok: true,
    result: {
      protocolVersion: NATIVE_AUDIO_PROTOCOL_VERSION,
      enabled: false,
      codecs: { FLAC: 'unsupported', ALAC: 'unsupported', WAV_PCM: 'unsupported' },
      outputModes: { shared: 'unsupported', exclusive: 'unsupported' },
      pureAudio: 'unsupported',
    },
  };
}
