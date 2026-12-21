// Connects the React app to the Tauri (Rust) side.
// The app was written to talk to `window.fsFreightOps`; this file provides it on desktop.
import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {openUrl} from '@tauri-apps/plugin-opener';
import type {
  CareerBackupPayload,
  ElectronStatusInfo,
  FsFreightOpsElectronBridge,
  SimStatus,
  TelemetryPacket,
} from './types/efb';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function subscribe<T>(event: string) {
  return (cb: (value: T) => void) => {
    let unlisten: (() => void) | null = null;
    let cancelled = false;
    listen<T>(event, (e) => cb(e.payload)).then((fn) => {
      if (cancelled) fn();
      else unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  };
}

export function installTauriBridge() {
  if (!isTauri) return;

  const bridge: FsFreightOpsElectronBridge = {
    isElectron: true,
    loadCareerData: () => invoke<Partial<CareerBackupPayload> | null>('load_career_data'),
    saveCareerData: (payload) => invoke<void>('save_career_data', {payload}),
    connectSimConnect: () => void invoke('sim_connect'),
    disconnectSimConnect: () => void invoke('sim_disconnect'),
    onTelemetry: subscribe<TelemetryPacket>('sim-telemetry'),
    onStatus: subscribe<SimStatus | ElectronStatusInfo>('sim-status'),
  };
  window.fsFreightOps = bridge;

  // Links to websites open in the user's normal browser instead of inside the app.
  document.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link) return;
    const href = link.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      event.preventDefault();
      openUrl(href).catch(() => {});
    }
  });
}
