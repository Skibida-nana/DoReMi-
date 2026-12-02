import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/contracts/channels';
import type {
  MiniPlayerActionPayload,
  MiniPlayerDisplayMode,
  MiniPlayerSnapshot,
} from '../shared/types/mini-player';

const miniPlayerApi = {
  miniPlayerGetState: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_GET_STATE),
  miniPlayerDispatchAction: (action: MiniPlayerActionPayload) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_DISPATCH_ACTION, action),
  miniPlayerRestore: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_RESTORE),
  miniPlayerHide: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_HIDE),
  miniPlayerSetMode: (mode: MiniPlayerDisplayMode) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_SET_MODE, mode),
  miniPlayerSetPin: (alwaysOnTop: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_SET_PIN, alwaysOnTop),
  onMiniPlayerState: (listener: (snapshot: MiniPlayerSnapshot) => void) => {
    const wrapped = (_event: unknown, snapshot: MiniPlayerSnapshot) => listener(snapshot);
    ipcRenderer.on(IPC_CHANNELS.MINI_PLAYER_ON_STATE, wrapped);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.MINI_PLAYER_ON_STATE, wrapped);
  },
};

contextBridge.exposeInMainWorld('losslessApi', miniPlayerApi);
