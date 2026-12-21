import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Keyboard,
  Play,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { SIMBRIEF_API_CONFIG } from '../data/efbData';
import type { Carrier, SimStatus, WeightUnit } from '../types/efb';
import { formatUsd } from '../utils/aviation';
import { CarrierLogo, FsFreightOpsLogo } from './BrandAndBadges';
import { MagneticButton, SpotlightGlass } from './UIComponents';

interface SettingsViewProps {
  carrier: Carrier;
  pilotName: string;
  setPilotName: (name: string) => void;
  simBriefPilotId: string;
  setSimBriefPilotId: (id: string) => void;
  weightUnit: WeightUnit;
  setWeightUnit: (unit: WeightUnit) => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  customLogoUrl: string | null;
  onLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetLogo: () => void;
  isElectronApp: boolean;
  simStatus: SimStatus;
  wsUrl: string;
  setWsUrl: (url: string) => void;
  flightPhase: string;
  onConnectSimConnect: () => void;
  onDisconnectSimConnect: () => void;
  onStartSimDemo: () => void;
  onDownloadBridgeScript: () => void;
  onSaveSimBrief: () => void;
  logsCount: number;
  totalHours: number;
  totalEarningsUsd: number;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetAllData: () => void;
}

export function SettingsView({
  carrier,
  pilotName,
  setPilotName,
  simBriefPilotId,
  setSimBriefPilotId,
  weightUnit,
  setWeightUnit,
  soundEnabled,
  setSoundEnabled,
  customLogoUrl,
  onLogoUpload,
  onResetLogo,
  isElectronApp,
  simStatus,
  wsUrl,
  setWsUrl,
  flightPhase,
  onConnectSimConnect,
  onDisconnectSimConnect,
  onStartSimDemo,
  onDownloadBridgeScript,
  onSaveSimBrief,
  logsCount,
  totalHours,
  totalEarningsUsd,
  onExportBackup,
  onImportBackup,
  onResetAllData,
}: SettingsViewProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  return (
    <>
      <div className="fixed inset-0 z-[5] bg-[#04060A]/64 backdrop-blur-md pointer-events-none" />
      <main className="relative z-10 min-h-screen pt-[92px] pb-12 px-4 max-w-[1160px] mx-auto space-y-5 animate-spring-up">
        {/* Header Banner */}
        <SpotlightGlass variant="elevated" className="rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="shrink-0 flex items-center justify-center py-1 px-1">
                <FsFreightOpsLogo size={84} customLogoUrl={customLogoUrl} />
              </div>
              <div>
                <div className="text-xs text-white/50">System &amp; Operations Configuration</div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-white tracking-tight">
                    FS Freight Ops Settings
                  </h1>
                  <span className="px-1.5 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.10] font-mono-tech text-[9px] font-medium uppercase tracking-[0.12em] text-white/50 leading-none">
                    Early Access
                  </span>
                </div>
                <p className="text-xs text-white/55">
                  Manage Simlink telemetry, SimBrief dispatch credentials, and local career backups.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={onLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/14 text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                {customLogoUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {customLogoUrl && (
                <button
                  type="button"
                  onClick={onResetLogo}
                  className="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-xs text-white/70 hover:text-white transition-colors"
                >
                  Reset
                </button>
              )}
              <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white/[0.04] border border-white/[0.08]">
                <CarrierLogo carrierId={carrier.id} size={24} />
                <div className="text-xs">
                  <div className="font-semibold text-white">{carrier.name}</div>
                  <div className="font-mono-tech text-[10px] text-white/50">
                    Capt. {pilotName}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </SpotlightGlass>

        {/* 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* LEFT: SIMLINK / SIMCONNECT */}
          <SpotlightGlass variant="elevated" className="rounded-3xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                  {simStatus === 'LIVE' || simStatus === 'SIM_DEMO' ? (
                    <Wifi className="w-5 h-5 text-cyan-300" />
                  ) : (
                    <WifiOff className="w-5 h-5 text-cyan-300/75" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {isElectronApp ? 'Electron Native SimConnect' : 'FS Freight Ops Simlink'}
                  </h2>
                  <p className="text-xs text-white/55">
                    {isElectronApp
                      ? 'Built-in MSFS 2024 SimConnect engine'
                      : 'MSFS 2024 live telemetry & automatic touchdown logger'}
                  </p>
                </div>
              </div>

              <span
                className={`font-mono-tech text-[11px] font-semibold whitespace-nowrap ${
                  simStatus === 'LIVE' || simStatus === 'SIM_DEMO'
                    ? 'text-cyan-300'
                    : simStatus === 'CONNECTING'
                    ? 'text-amber-300'
                    : 'text-white/50'
                }`}
              >
                {simStatus}
              </span>
            </div>

            {isElectronApp ? (
              <div className="p-4 rounded-2xl bg-emerald-500/[0.07] border border-emerald-400/25 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-200">
                    Built-In Desktop SimConnect Active
                  </span>
                  <span className="font-mono-tech text-[10px] text-emerald-300/80">
                    node-simconnect
                  </span>
                </div>
                <p className="text-xs text-white/70 leading-relaxed">
                  Running inside the desktop app. SimConnect automatically detects MSFS 2024,
                  streams telemetry over IPC, and saves your career logbook locally.
                </p>
                <div className="flex items-center gap-2">
                  {simStatus === 'LIVE' || simStatus === 'SIM_DEMO' ? (
                    <button
                      type="button"
                      onClick={onDisconnectSimConnect}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  ) : (
                    <MagneticButton
                      onClick={onConnectSimConnect}
                      style={{
                        backgroundColor: carrier.theme.accent,
                        color: carrier.theme.accentFg,
                      }}
                      className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      Connect to MSFS 2024
                    </MagneticButton>
                  )}
                </div>
                <div className="font-mono-tech text-[10px] text-white/50 flex items-center justify-between">
                  <span>Phase: {flightPhase}</span>
                  <span>Auto-retry: 4s</span>
                </div>
              </div>
            ) : (
              <>
                <div className="p-4 rounded-2xl apple-glass-well space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Simlink Python Bridge
                    </span>
                    <span className="font-mono-tech text-[10px] text-white/45">
                      fs_freightops_simlink.py
                    </span>
                  </div>
                  <p className="text-xs text-white/60 leading-relaxed">
                    Download the lightweight bridge script to stream live coordinates, altitude,
                    groundspeed, heading, and vertical speed from MSFS 2024 and auto-log flights on
                    parking brake set.
                  </p>
                  <div className="p-2.5 rounded-xl bg-black/50 border border-white/[0.07] font-mono-tech text-[11px] text-white/75 space-y-1">
                    <div>1. pip install SimConnect websockets</div>
                    <div>2. python fs_freightops_simlink.py</div>
                  </div>
                  <MagneticButton
                    onClick={onDownloadBridgeScript}
                    style={{
                      backgroundColor: carrier.theme.accent,
                      color: carrier.theme.accentFg,
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Download className="w-4 h-4" />
                    Download Simlink Bridge
                  </MagneticButton>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-white/70">
                    WebSocket Endpoint
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={wsUrl}
                      onChange={(e) => setWsUrl(e.target.value)}
                      className="flex-1 px-3.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white"
                    />
                    {simStatus === 'LIVE' || simStatus === 'SIM_DEMO' ? (
                      <button
                        type="button"
                        onClick={onDisconnectSimConnect}
                        className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onConnectSimConnect}
                        className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/35 text-cyan-200 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                  <div className="font-mono-tech text-[10px] text-white/45 flex items-center justify-between">
                    <span>Phase: {flightPhase}</span>
                    <span>Auto-log: Ground + Parking Brake</span>
                  </div>
                </div>
              </>
            )}

            <div className="p-4 rounded-2xl bg-cyan-500/[0.06] border border-cyan-400/20 space-y-2.5">
              <div className="text-xs font-semibold text-cyan-200 flex items-center gap-1.5">
                <Radio className="w-4 h-4" />
                Telemetry Auto-Log Test
              </div>
              <p className="text-xs text-white/60 leading-relaxed">
                Run a 20-second simulated flight along your active dispatch sector to verify live
                tracking, route progress, and automatic touchdown settlement.
              </p>
              <button
                type="button"
                onClick={onStartSimDemo}
                className="w-full py-2 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/30 text-xs font-semibold text-cyan-100 flex items-center justify-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                Start Simulation Test
              </button>
            </div>
          </SpotlightGlass>

          {/* RIGHT: SIMBRIEF + BACKUP/RESET */}
          <div className="space-y-5">
            <SpotlightGlass variant="elevated" className="rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/12 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-white/85" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">SimBrief &amp; Pilot Profile</h2>
                  <p className="text-xs text-white/55">
                    Configure your SimBrief Pilot ID and Flight Release PIC signature
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1.5">
                    Pilot Display Name
                  </label>
                  <input
                    type="text"
                    value={pilotName}
                    onChange={(e) => setPilotName(e.target.value)}
                    placeholder="Alex Mercer"
                    className="w-full px-3.5 py-2.5 rounded-xl apple-glass-input text-sm text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1.5">
                    SimBrief Username / Pilot ID
                  </label>
                  <input
                    type="text"
                    value={simBriefPilotId}
                    onChange={(e) => setSimBriefPilotId(e.target.value)}
                    placeholder="e.g. 482910 or SimBrief alias"
                    className="w-full px-3.5 py-2.5 rounded-xl apple-glass-input font-mono-tech text-sm text-white"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-medium text-white/70">Default Weight Unit</span>
                  <div className="flex items-center p-1 rounded-xl apple-segmented font-mono-tech text-xs">
                    <button
                      type="button"
                      onClick={() => setWeightUnit('KG')}
                      className={`px-3 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                        weightUnit === 'KG'
                          ? 'bg-white/[0.15] text-white font-semibold'
                          : 'text-white/45 hover:text-white/80'
                      }`}
                    >
                      KG
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeightUnit('LBS')}
                      className={`px-3 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                        weightUnit === 'LBS'
                          ? 'bg-white/[0.15] text-white font-semibold'
                          : 'text-white/45 hover:text-white/80'
                      }`}
                    >
                      LBS
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-white/[0.07]">
                  <div className="flex items-center gap-2 text-xs font-medium text-white/70">
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4 text-white/75" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-white/40" />
                    )}
                    <span>Interface Sound Cues</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundEnabled}
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    className={`px-3 py-1 rounded-xl border font-mono-tech text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                      soundEnabled
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                        : 'bg-[#080B10] border-white/12 text-white/50 hover:text-white/80'
                    }`}
                  >
                    {soundEnabled ? 'On' : 'Muted'}
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl apple-glass-well font-mono-tech text-[11px] text-white/70 space-y-1">
                <div className="text-[10px] text-white/45">SimBrief Endpoint</div>
                <div className="truncate">{SIMBRIEF_API_CONFIG.dispatchBaseUrl}</div>
                <div className="flex items-center justify-between pt-0.5">
                  <span>AIRAC {SIMBRIEF_API_CONFIG.defaultAirac}</span>
                  <span className="text-emerald-400">Auto-saved locally</span>
                </div>
              </div>

              <div className="flex justify-end">
                <MagneticButton
                  onClick={onSaveSimBrief}
                  style={{
                    backgroundColor: carrier.theme.accent,
                    color: carrier.theme.accentFg,
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Save Profile
                </MagneticButton>
              </div>
            </SpotlightGlass>

            <SpotlightGlass variant="elevated" className="rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/12 border border-rose-400/25 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5 text-rose-300" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">Career &amp; Data Management</h2>
                  <p className="text-xs text-white/55">
                    Export, restore, or reset all local flight records
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 font-mono-tech">
                <div className="p-3 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50">Sectors</div>
                  <div className="text-sm font-semibold text-white mt-0.5">{logsCount}</div>
                </div>
                <div className="p-3 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50">Hours</div>
                  <div className="text-sm font-semibold text-white mt-0.5">{totalHours}h</div>
                </div>
                <div className="p-3 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50">Balance</div>
                  <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                    {formatUsd(totalEarningsUsd)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/12 text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                  <input
                    ref={backupInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportBackup(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => backupInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/12 text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import JSON
                  </button>
                </div>

                {!confirmResetOpen && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    className="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset All Data
                  </button>
                )}
              </div>

              {confirmResetOpen && (
                <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/35 space-y-3 animate-fade-in">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-rose-100 leading-relaxed">
                      <span className="font-semibold">Confirm Full Data Reset:</span> This will
                      permanently erase all logged flights, career earnings, pilot rank progress,
                      active dispatch, and SimBrief credentials.
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs text-white/85 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResetOpen(false);
                        onResetAllData();
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Yes, Reset Everything
                    </button>
                  </div>
                </div>
              )}
            </SpotlightGlass>

            <SpotlightGlass variant="elevated" className="rounded-3xl p-5">
              <div className="flex items-center gap-2.5 mb-3">
                <Keyboard className="w-4 h-4 text-white/65" />
                <h2 className="text-sm font-semibold text-white">Keyboard Shortcuts</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  ['G', 'Generate route'],
                  ['P', 'Pin / unpin console'],
                  ['R', 'Recenter globe'],
                  ['Esc', 'Close modals / drawer'],
                ].map(([key, label]) => (
                  <div
                    key={key}
                    className="p-2.5 rounded-xl apple-glass-well flex flex-col gap-1"
                  >
                    <kbd className="font-mono-tech text-[11px] font-semibold text-white bg-white/[0.10] border border-white/16 rounded-md px-1.5 py-0.5 self-start shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                      {key}
                    </kbd>
                    <span className="text-[11px] text-white/60">{label}</span>
                  </div>
                ))}
              </div>
            </SpotlightGlass>

            {typeof window !== 'undefined' && window.fsFreightOps?.isElectron && (
              <SpotlightGlass variant="elevated" className="rounded-3xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-white">App Updates</h2>
                    <p className="text-[11px] text-white/60 mt-0.5">
                      FS Freight Ops checks for updates automatically on startup.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new Event('fsf-check-updates'))}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-white bg-white/[0.10] border border-white/16 hover:bg-white/[0.16] transition-colors"
                  >
                    Check for updates
                  </button>
                </div>
              </SpotlightGlass>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
