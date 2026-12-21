import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  Plane,
  Radio,
  RefreshCw,
  RotateCcw,
  Route,
  Settings,
  Square,
  Trash2,
} from 'lucide-react';
import type { CargoFlight, Carrier, WeightUnit } from '../types/efb';
import { formatWeight } from '../utils/aviation';
import { fetchLiveMetar, type MetarResult } from '../utils/airportInfo';
import type { SimBriefOfp } from '../utils/simbrief';
import { CarrierLogo } from './BrandAndBadges';

interface KneeboardViewProps {
  flight: CargoFlight;
  carrier: Carrier;
  weightUnit: WeightUnit;
  simBriefPilotId: string;
  simBriefUrl: string;
  syncedOfp: SimBriefOfp | null;
  syncingOfp: boolean;
  onSyncOfp: () => void;
  onClearOfp: () => void;
  onOpenSettings: () => void;
  onPlayClick?: () => void;
}

interface ScratchpadState {
  clearanceLimit: string;
  sid: string;
  initAlt: string;
  squawk: string;
  depFreq: string;
  atis: string;
  notes: string;
  checklist: {
    clearance: boolean;
    pushStart: boolean;
    taxiDep: boolean;
    descentArr: boolean;
  };
}

const EMPTY_SCRATCHPAD: ScratchpadState = {
  clearanceLimit: '',
  sid: '',
  initAlt: '',
  squawk: '',
  depFreq: '',
  atis: '',
  notes: '',
  checklist: {
    clearance: false,
    pushStart: false,
    taxiDep: false,
    descentArr: false,
  },
};

const STORAGE_PREFIX = 'fs_freight_ops_kneeboard_v1_';

function loadScratchpad(key: string): ScratchpadState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        ...EMPTY_SCRATCHPAD,
        ...raw,
        checklist: {
          ...EMPTY_SCRATCHPAD.checklist,
          ...(raw.checklist || {}),
        },
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return EMPTY_SCRATCHPAD;
}

const CATEGORY_STYLES: Record<NonNullable<MetarResult['category']>, string> = {
  VFR: 'bg-emerald-500/18 text-emerald-300 border-emerald-400/30',
  MVFR: 'bg-sky-500/18 text-sky-300 border-sky-400/30',
  IFR: 'bg-rose-500/18 text-rose-300 border-rose-400/30',
  LIFR: 'bg-fuchsia-500/18 text-fuchsia-300 border-fuchsia-400/30',
};

const CHECKLIST_ITEMS: { key: keyof ScratchpadState['checklist']; label: string; hint: string }[] = [
  { key: 'clearance', label: 'PDC / IFR Clearance', hint: 'SID, init alt, squawk read back' },
  { key: 'pushStart', label: 'Pushback & Engine Start', hint: 'ATIS received, QNH set' },
  { key: 'taxiDep', label: 'Taxi & Departure', hint: 'Runway verified, freq monitored' },
  { key: 'descentArr', label: 'Descent & Approach', hint: 'ARR METAR, STAR & gate ready' },
];

interface MetarBoxProps {
  role: 'DEP' | 'ARR' | 'ALTN';
  icao: string;
  accentColor: string;
  onPlayClick?: () => void;
}

function MetarBox({ role, icao, accentColor, onPlayClick }: MetarBoxProps) {
  const [metar, setMetar] = useState<MetarResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setMetar(null);
    fetchLiveMetar(icao, false, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMetar(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMetar(null);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [icao]);

  const handleRefresh = useCallback(() => {
    if (refreshing) return;
    onPlayClick?.();
    setRefreshing(true);
    fetchLiveMetar(icao, true)
      .then((res) => setMetar(res))
      .catch(() => setMetar(null))
      .finally(() => setRefreshing(false));
  }, [icao, refreshing, onPlayClick]);

  const handleCopy = useCallback(() => {
    if (!metar?.raw || !navigator.clipboard) return;
    navigator.clipboard.writeText(metar.raw).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }, [metar]);

  return (
    <div className="rounded-xl apple-glass-well p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10"
            style={{ color: role === 'ALTN' ? '#CBD5E1' : accentColor }}
          >
            {role}
          </span>
          <span className="font-mono-tech text-sm font-bold text-white">{icao}</span>
          {metar?.category && (
            <span
              className={`px-1.5 py-0.2 rounded font-mono-tech text-[9px] font-semibold border ${
                CATEGORY_STYLES[metar.category]
              }`}
            >
              {metar.category}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {metar?.raw && (
            <button
              type="button"
              onClick={handleCopy}
              className="p-1 rounded-md hover:bg-white/[0.10] text-white/45 hover:text-white transition-colors"
              title="Copy METAR"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="p-1 rounded-md hover:bg-white/[0.10] text-white/45 hover:text-white disabled:opacity-40 transition-colors"
            title="Refresh live METAR"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-1.5 py-1">
          <div className="h-2.5 w-full rounded bg-white/[0.08] animate-pulse" />
          <div className="h-2.5 w-2/3 rounded bg-white/[0.06] animate-pulse" />
        </div>
      ) : metar?.raw ? (
        <>
          <div className="font-mono-tech text-[10.5px] leading-relaxed text-white/88 break-words select-text">
            {metar.raw}
          </div>
          {(metar.wind || metar.tempDew || metar.qnh) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 border-t border-white/[0.07] font-mono-tech text-[10px] text-white/60 tabular-nums">
              {metar.wind && (
                <span>
                  WND <strong className="text-white/90 font-medium">{metar.wind}</strong>
                </span>
              )}
              {metar.tempDew && (
                <span>
                  T/TD <strong className="text-white/90 font-medium">{metar.tempDew}</strong>
                </span>
              )}
              {metar.qnh && (
                <span>
                  QNH <strong className="text-white/90 font-medium">{metar.qnh}</strong>
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="text-[11px] text-white/45">Live METAR unavailable for {icao}.</div>
      )}
    </div>
  );
}

export function KneeboardView({
  flight,
  carrier,
  weightUnit,
  simBriefPilotId,
  simBriefUrl,
  syncedOfp,
  syncingOfp,
  onSyncOfp,
  onClearOfp,
  onOpenSettings,
  onPlayClick,
}: KneeboardViewProps) {
  const scratchKey = `${flight.id}`;
  const [pad, setPad] = useState<ScratchpadState>(() => loadScratchpad(scratchKey));
  const [routeCopied, setRouteCopied] = useState(false);

  // Switch scratchpad storage cleanly whenever active flight changes
  useEffect(() => {
    setPad(loadScratchpad(scratchKey));
  }, [scratchKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFIX + scratchKey, JSON.stringify(pad));
    } catch {
      // Ignore quota errors
    }
  }, [scratchKey, pad]);

  const updateField = (field: Exclude<keyof ScratchpadState, 'checklist'>, value: string) => {
    setPad((prev) => ({ ...prev, [field]: value }));
  };

  const toggleCheck = (key: keyof ScratchpadState['checklist']) => {
    onPlayClick?.();
    setPad((prev) => ({
      ...prev,
      checklist: { ...prev.checklist, [key]: !prev.checklist[key] },
    }));
  };

  const insertTimestamp = () => {
    const zulu = new Date().toISOString().slice(11, 16).replace(':', '') + 'Z';
    setPad((prev) => ({
      ...prev,
      notes: prev.notes ? `${prev.notes.trimEnd()}\n${zulu} — ` : `${zulu} — `,
    }));
  };

  const clearScratchpad = () => {
    onPlayClick?.();
    setPad(EMPTY_SCRATCHPAD);
  };

  const ofpMatchesRoute =
    Boolean(syncedOfp) &&
    syncedOfp!.originIcao === flight.origin.icao &&
    syncedOfp!.destIcao === flight.destination.icao;

  const displayOrigin = ofpMatchesRoute ? syncedOfp!.originIcao : flight.origin.icao;
  const displayDest = ofpMatchesRoute ? syncedOfp!.destIcao : flight.destination.icao;
  const radioCallsign = `${carrier.radioCallsign} ${flight.flightNumber.replace(/^[A-Z]+/i, '')} Heavy`.replace(
    /\s+/g,
    ' '
  );

  const handleCopyRoute = () => {
    if (!syncedOfp?.route || !navigator.clipboard) return;
    navigator.clipboard.writeText(syncedOfp.route).then(() => {
      setRouteCopied(true);
      setTimeout(() => setRouteCopied(false), 1600);
    });
  };

  const fmtEte = (sec?: number) => {
    if (!sec) return '—';
    const hrs = Math.floor(sec / 3600);
    const mins = Math.round((sec % 3600) / 60);
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  };

  return (
    <main className="relative z-10 min-h-screen pt-[82px] pb-10 px-4 max-w-[1280px] mx-auto space-y-4">
      {/* Top Cockpit Identity & SimBrief Sync Bar */}
      <section className="apple-glass-elevated rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <CarrierLogo carrierId={carrier.id} size={40} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono-tech text-lg font-bold text-white tracking-tight">
                {syncedOfp && ofpMatchesRoute ? syncedOfp.callsign : flight.callsign}
              </h1>
              <span className="text-white/20">·</span>
              <span className="font-mono-tech text-sm font-semibold text-white/90">
                {displayOrigin} → {displayDest}
              </span>
              {syncedOfp?.alternateIcao && (
                <span className="font-mono-tech text-xs text-white/45">
                  ALTN {syncedOfp.alternateIcao}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-white/55 mt-0.5">
              <span className="flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5" style={{ color: carrier.theme.accentText }} />
                Radio: <strong className="text-white/85 font-medium">{radioCallsign}</strong>
              </span>
              <span className="text-white/20">·</span>
              <span className="font-mono-tech">
                FL{syncedOfp?.cruiseFl || flight.cruiseFl}
              </span>
              <span className="text-white/20">·</span>
              <span className="font-mono-tech">
                {syncedOfp?.aircraftIcao && ofpMatchesRoute
                  ? syncedOfp.aircraftIcao
                  : flight.aircraftId}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!simBriefPilotId ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-white/85 flex items-center gap-1.5 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Set SimBrief ID
            </button>
          ) : (
            <button
              type="button"
              onClick={onSyncOfp}
              disabled={syncingOfp}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50"
              style={{
                backgroundColor: carrier.theme.accent,
                color: carrier.theme.accentFg,
              }}
              title="Pull your latest generated SimBrief OFP and plot its real waypoints on the globe"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOfp ? 'animate-spin' : ''}`} />
              {syncingOfp ? 'Syncing OFP...' : syncedOfp ? 'Re-sync OFP' : 'Sync SimBrief OFP'}
            </button>
          )}
          <a
            href={simBriefUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-white/80 hover:text-white flex items-center gap-1.5 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            SimBrief
          </a>
        </div>
      </section>

      {/* Main 2-Column Cockpit Kneeboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4 items-start">
        {/* LEFT COLUMN: BeyondATC Scratchpad + Synced SimBrief OFP */}
        <div className="space-y-4">
          {/* BeyondATC Clearance & PDC Scratchpad */}
          <section className="apple-glass-elevated rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white tracking-tight">
                  BeyondATC Clearance & PDC Scratchpad
                </h2>
                <p className="text-[11px] text-white/45 mt-0.5">
                  Auto-saved for {flight.origin.icao} → {flight.destination.icao}
                </p>
              </div>
              <button
                type="button"
                onClick={clearScratchpad}
                className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] text-white/60 hover:text-white flex items-center gap-1 transition-colors"
                title="Clear all fields for this flight"
              >
                <RotateCcw className="w-3 h-3" />
                Clear
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  Cleared To
                </span>
                <input
                  type="text"
                  value={pad.clearanceLimit}
                  onChange={(e) => updateField('clearanceLimit', e.target.value.toUpperCase())}
                  placeholder={flight.destination.icao}
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 uppercase"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  SID / Departure
                </span>
                <input
                  type="text"
                  value={pad.sid}
                  onChange={(e) => updateField('sid', e.target.value.toUpperCase())}
                  placeholder={syncedOfp?.sid || 'e.g. GUPT1A'}
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 uppercase"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  Initial Alt
                </span>
                <input
                  type="text"
                  value={pad.initAlt}
                  onChange={(e) => updateField('initAlt', e.target.value.toUpperCase())}
                  placeholder="e.g. 5000 / FL120"
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 uppercase"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  Squawk
                </span>
                <input
                  type="text"
                  maxLength={4}
                  value={pad.squawk}
                  onChange={(e) => updateField('squawk', e.target.value.replace(/[^0-7]/g, ''))}
                  placeholder="e.g. 4271"
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 tabular-nums"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  Dep Frequency
                </span>
                <input
                  type="text"
                  value={pad.depFreq}
                  onChange={(e) => updateField('depFreq', e.target.value)}
                  placeholder="e.g. 124.350"
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 tabular-nums"
                />
              </label>

              <label className="space-y-1">
                <span className="block font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  ATIS / QNH
                </span>
                <input
                  type="text"
                  value={pad.atis}
                  onChange={(e) => updateField('atis', e.target.value.toUpperCase())}
                  placeholder="e.g. INFO B / 1016"
                  className="w-full px-2.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs text-white placeholder:text-white/25 uppercase"
                />
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                  ATC Readback & Flight Notes
                </span>
                <button
                  type="button"
                  onClick={insertTimestamp}
                  className="px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-white/[0.11] text-[10px] font-mono-tech text-white/60 hover:text-white flex items-center gap-1 transition-colors"
                >
                  <Clock className="w-2.5 h-2.5" />
                  + UTC Stamp
                </button>
              </div>
              <textarea
                rows={5}
                value={pad.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Type PDC text, taxi instructions, runway changes, headings, or speed restrictions from BeyondATC..."
                className="w-full px-3 py-2.5 rounded-xl apple-glass-input font-mono-tech text-xs leading-relaxed text-white placeholder:text-white/28 resize-y"
              />
            </div>
          </section>

          {/* Synced SimBrief OFP Card */}
          <section className="apple-glass-elevated rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Route className="w-4 h-4" style={{ color: carrier.theme.accentText }} />
                <h2 className="text-sm font-semibold text-white tracking-tight">
                  SimBrief OFP
                </h2>
                {syncedOfp?.airac && (
                  <span className="font-mono-tech text-[10px] text-white/45">
                    AIRAC {syncedOfp.airac}
                  </span>
                )}
              </div>
              {syncedOfp && (
                <button
                  type="button"
                  onClick={onClearOfp}
                  className="p-1.5 rounded-lg hover:bg-white/[0.08] text-white/40 hover:text-white/85 transition-colors"
                  title="Remove synced OFP"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {!syncedOfp ? (
              <div className="rounded-xl apple-glass-well p-4 text-xs text-white/55 space-y-1.5">
                <p>
                  Click <strong className="text-white/85">Sync SimBrief OFP</strong> above after generating your flight in SimBrief.
                </p>
                <p className="text-[11px] text-white/40">
                  Pulls your filed route, runways, SID/STAR, fuel, ZFW, cost index, and plots the real waypoints onto the 3D globe.
                </p>
              </div>
            ) : (
              <>
                {!ofpMatchesRoute && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-[11px] text-amber-200">
                    Synced OFP is for{' '}
                    <span className="font-mono-tech font-semibold">
                      {syncedOfp.originIcao} → {syncedOfp.destIcao}
                    </span>{' '}
                    ({syncedOfp.callsign}). Your active dispatch is{' '}
                    <span className="font-mono-tech font-semibold">
                      {flight.origin.icao} → {flight.destination.icao}
                    </span>
                    .
                  </div>
                )}

                <div className="rounded-xl apple-glass-well p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                      Filed Route ({syncedOfp.waypoints.length} waypoints)
                    </span>
                    {syncedOfp.route && (
                      <button
                        type="button"
                        onClick={handleCopyRoute}
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-mono-tech text-white/70 hover:text-white flex items-center gap-1 transition-colors"
                      >
                        {routeCopied ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5" />}
                        {routeCopied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  <div className="font-mono-tech text-[11px] leading-relaxed text-white/90 break-words select-text">
                    {syncedOfp.route || 'DCT'}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">DEP / ARR Rwy</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5">
                      {syncedOfp.originRwy || '—'} / {syncedOfp.destRwy || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">Cost Index</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5">
                      {syncedOfp.costIndex ? `CI ${syncedOfp.costIndex}` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">Avg Wind</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5">
                      {syncedOfp.avgWind || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">ETE / Dist</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5">
                      {fmtEte(syncedOfp.eteSec)}
                      {syncedOfp.distanceNm ? ` · ${Math.round(syncedOfp.distanceNm)} NM` : ''}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">Block Fuel</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5 tabular-nums">
                      {syncedOfp.blockFuelKg ? formatWeight(syncedOfp.blockFuelKg, weightUnit) : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">Est. ZFW</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5 tabular-nums">
                      {syncedOfp.zfwKg ? formatWeight(syncedOfp.zfwKg, weightUnit) : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl apple-glass-well px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-white/40">Est. TOW</div>
                    <div className="font-mono-tech text-xs font-semibold text-white/90 mt-0.5 tabular-nums">
                      {syncedOfp.towKg ? formatWeight(syncedOfp.towKg, weightUnit) : '—'}
                    </div>
                  </div>
                </div>

                {ofpMatchesRoute && (
                  <div className="text-[11px] text-emerald-300/85 flex items-center gap-1.5">
                    <Plane className="w-3.5 h-3.5" />
                    Real filed waypoints are now plotted on the Dispatch globe.
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Live Weather + BeyondATC Flow Checklist */}
        <div className="space-y-4">
          <section className="apple-glass-elevated rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-white/60" />
              <h2 className="text-sm font-semibold text-white tracking-tight">Live Weather (METAR)</h2>
            </div>

            <div className="space-y-2.5">
              <MetarBox
                role="DEP"
                icao={syncedOfp?.originIcao && ofpMatchesRoute ? syncedOfp.originIcao : flight.origin.icao}
                accentColor={carrier.theme.accentText}
                onPlayClick={onPlayClick}
              />
              <MetarBox
                role="ARR"
                icao={syncedOfp?.destIcao && ofpMatchesRoute ? syncedOfp.destIcao : flight.destination.icao}
                accentColor={carrier.theme.accentText}
                onPlayClick={onPlayClick}
              />
              {syncedOfp?.alternateIcao && (
                <MetarBox
                  role="ALTN"
                  icao={syncedOfp.alternateIcao}
                  accentColor={carrier.theme.accentText}
                  onPlayClick={onPlayClick}
                />
              )}
            </div>
          </section>

          <section className="apple-glass-elevated rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white tracking-tight">
                BeyondATC Flight Flow
              </h2>
              <span className="font-mono-tech text-[10px] text-white/45">
                {Object.values(pad.checklist).filter(Boolean).length} / 4
              </span>
            </div>

            <div className="space-y-1.5">
              {CHECKLIST_ITEMS.map((item) => {
                const checked = pad.checklist[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleCheck(item.key)}
                    className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-start gap-2.5 transition-colors ${
                      checked
                        ? 'bg-emerald-500/10 border-emerald-400/25 text-white/90'
                        : 'bg-black/25 hover:bg-white/[0.06] border-white/[0.07] text-white/75'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-white/35 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className={`text-xs font-medium ${checked ? 'line-through text-white/55' : 'text-white/90'}`}>
                        {item.label}
                      </div>
                      <div className="text-[10.5px] text-white/40">{item.hint}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
