import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeftRight, MapPin, X } from 'lucide-react';
import {
  AIRCRAFT_FLEET,
  ALL_AIRPORTS,
  CARGO_MANIFEST_TYPES,
  PILOT_RANKS,
} from '../data/efbData';
import type {
  Aircraft,
  Airport,
  CargoFlight,
  CargoManifest,
  Carrier,
  LogEntry,
  PilotRankInfo,
  WeightUnit,
} from '../types/efb';
import {
  KG_TO_LBS,
  calculateFlightPayout,
  calculateLandingAdjustment,
  computeCruiseFl,
  formatBlockTime,
  formatEtaUtc,
  formatUsd,
  formatWeight,
  haversineNm,
  initialBearingDeg,
} from '../utils/aviation';
import { PilotRankBadge } from './BrandAndBadges';
import { SpotlightGlass } from './UIComponents';

/* --------------------------------------------------------------------------
 * Rank Progression Modal
 * -------------------------------------------------------------------------- */
interface RankProgressionModalProps {
  totalHours: number;
  rankInfo: PilotRankInfo;
  onClose: () => void;
}

export function RankProgressionModal({ totalHours, rankInfo, onClose }: RankProgressionModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const tierFinish: Record<number, string> = {
    1: '1-Bar Brushed Silver',
    2: '2-Bar Champagne Gold',
    3: '3-Bar Braided Gold',
    4: '4-Bar Winged Command',
    5: '4-Bar Command Star',
    6: '4-Bar Aviator Wings & Diamond',
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl apple-glass-elevated p-6 space-y-5 animate-spring-up"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.10]">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <PilotRankBadge tier={rankInfo.current.tier} size={88} glow />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-amber-300/80">
                Career Rank Ladder · Tier {rankInfo.current.tier} of 6
              </div>
              <h3 className="text-xl font-bold text-white leading-tight tracking-tight">
                {rankInfo.current.title}
              </h3>
              <p className="text-xs text-white/60 tabular-nums">
                {totalHours.toFixed(1)}h logged ·{' '}
                {rankInfo.next
                  ? `${rankInfo.hoursToNext.toFixed(1)}h remaining to ${rankInfo.next.title}`
                  : 'Maximum Fleet Rank Achieved'}
              </p>
              <div className="flex items-center gap-2.5 pt-1.5 max-w-sm">
                <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(4, Math.min(100, rankInfo.pct))}%`,
                      background: 'linear-gradient(90deg, #B8860B, #F4C95D, #FFF3C4)',
                    }}
                  />
                </div>
                <span className="font-mono-tech text-[10.5px] text-amber-300/90 tabular-nums">
                  {Math.round(rankInfo.pct)}%
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/75 shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PILOT_RANKS.map((r) => {
            const unlocked = totalHours >= r.minHours;
            const isCurrent = rankInfo.current.tier === r.tier;
            const hoursRemaining = Math.max(0, r.minHours - totalHours);
            const rangeText =
              r.maxHours === Infinity ? `${r.minHours}h+ block hrs` : `${r.minHours}–${r.maxHours}h`;

            return (
              <div
                key={r.tier}
                className={`group p-3.5 rounded-2xl border flex items-center gap-3.5 transition-all duration-200 ${
                  isCurrent
                    ? 'bg-amber-400/[0.08] border-amber-300/40 shadow-[0_0_28px_rgba(245,196,78,0.12)]'
                    : unlocked
                    ? 'apple-glass-well hover:bg-white/[0.06]'
                    : 'bg-black/30 border-white/[0.06] hover:border-white/[0.12]'
                }`}
              >
                <div className="transition-transform duration-300 group-hover:scale-[1.08] group-hover:-rotate-2">
                  <PilotRankBadge tier={r.tier} size={70} locked={!unlocked} glow={isCurrent} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] text-white/45">
                      TIER {r.tier}
                    </span>
                    <span
                      className={`font-mono-tech text-[10px] font-semibold ${
                        isCurrent
                          ? 'text-amber-300'
                          : unlocked
                          ? 'text-emerald-300/85'
                          : 'text-white/40'
                      }`}
                    >
                      {isCurrent ? 'ACTIVE' : unlocked ? 'EARNED' : `+${hoursRemaining.toFixed(0)}h`}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5">{r.title}</div>
                  <div className="text-[11px] text-white/50 truncate">{tierFinish[r.tier]}</div>
                  <div className="font-mono-tech text-[10.5px] text-white/65 mt-1 tabular-nums">
                    {rangeText}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------
 * Custom Flight Plan Builder Modal
 * -------------------------------------------------------------------------- */
interface CustomFlightPlanModalProps {
  carrier: Carrier;
  aircraft: Aircraft;
  weightUnit: WeightUnit;
  initialOrigin: string;
  initialDestination: string;
  initialLoadPct: number;
  onSubmit: (params: {
    origin: Airport;
    destination: Airport;
    manifest: CargoManifest;
    loadPct: number;
    customCallsign: string;
  }) => void;
  onClose: () => void;
}

export function CustomFlightPlanModal({
  carrier,
  aircraft,
  weightUnit,
  initialOrigin,
  initialDestination,
  initialLoadPct,
  onSubmit,
  onClose,
}: CustomFlightPlanModalProps) {
  const [depInput, setDepInput] = useState(initialOrigin);
  const [arrInput, setArrInput] = useState(initialDestination);
  const [depOpen, setDepOpen] = useState(false);
  const [arrOpen, setArrOpen] = useState(false);
  const [depMeta, setDepMeta] = useState({ lat: '28.56', lon: '77.10', city: 'Custom Departure' });
  const [arrMeta, setArrMeta] = useState({ lat: '19.09', lon: '72.87', city: 'Custom Arrival' });
  const [manifestCode, setManifestCode] = useState('AUTO');
  const [loadPct, setLoadPct] = useState(initialLoadPct || 75);
  const [callsign, setCallsign] = useState(
    `${carrier.callsignPrefix}${Math.floor(1000 + Math.random() * 8900)}`
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const depCode = depInput.trim().toUpperCase().slice(0, 4);
  const arrCode = arrInput.trim().toUpperCase().slice(0, 4);
  const matchedDep = useMemo(() => ALL_AIRPORTS.find((a) => a.icao === depCode) || null, [depCode]);
  const matchedArr = useMemo(() => ALL_AIRPORTS.find((a) => a.icao === arrCode) || null, [arrCode]);

  const resolvedOrigin: Airport | null = useMemo(() => {
    if (matchedDep) return matchedDep;
    if (depCode.length === 4) {
      return {
        icao: depCode,
        iata: depCode.slice(1, 4),
        name: depMeta.city || `${depCode} Custom Field`,
        city: depMeta.city || `${depCode} Custom`,
        lat: Math.max(-85, Math.min(85, parseFloat(depMeta.lat) || 0)),
        lon: Math.max(-180, Math.min(180, parseFloat(depMeta.lon) || 0)),
        region: 'CUSTOM',
      };
    }
    return null;
  }, [matchedDep, depCode, depMeta]);

  const resolvedDest: Airport | null = useMemo(() => {
    if (matchedArr) return matchedArr;
    if (arrCode.length === 4) {
      return {
        icao: arrCode,
        iata: arrCode.slice(1, 4),
        name: arrMeta.city || `${arrCode} Custom Field`,
        city: arrMeta.city || `${arrCode} Custom`,
        lat: Math.max(-85, Math.min(85, parseFloat(arrMeta.lat) || 0)),
        lon: Math.max(-180, Math.min(180, parseFloat(arrMeta.lon) || 0)),
        region: 'CUSTOM',
      };
    }
    return null;
  }, [matchedArr, arrCode, arrMeta]);

  const preview = useMemo(() => {
    if (!resolvedOrigin || !resolvedDest || resolvedOrigin.icao === resolvedDest.icao) return null;
    const dist = Math.max(
      25,
      haversineNm(resolvedOrigin.lat, resolvedOrigin.lon, resolvedDest.lat, resolvedDest.lon)
    );
    const payloadKg = Math.round((aircraft.maxPayloadKg * (loadPct / 100)) / 100) * 100;
    const blockHours = Number((dist / aircraft.cruiseTasKt + 0.45).toFixed(2));
    const cruiseFl = computeCruiseFl(dist, resolvedOrigin.lon, resolvedDest.lon, aircraft.ceilingFl);
    const bearing = initialBearingDeg(
      resolvedOrigin.lat,
      resolvedOrigin.lon,
      resolvedDest.lat,
      resolvedDest.lon
    );
    const manifest =
      manifestCode === 'AUTO'
        ? CARGO_MANIFEST_TYPES[0]
        : CARGO_MANIFEST_TYPES.find((m) => m.code === manifestCode) || CARGO_MANIFEST_TYPES[0];
    const payout = calculateFlightPayout(dist, payloadKg, manifest);

    return {
      dist,
      blockHours,
      cruiseFl,
      bearing,
      etaUtc: formatEtaUtc(blockHours),
      rangeWarning: dist > aircraft.maxRangeNm,
      payout: payout.total,
    };
  }, [resolvedOrigin, resolvedDest, aircraft, loadPct, manifestCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedOrigin || !resolvedDest || resolvedOrigin.icao === resolvedDest.icao) return;
    const chosenManifest =
      manifestCode === 'AUTO'
        ? CARGO_MANIFEST_TYPES[Math.floor(Math.random() * CARGO_MANIFEST_TYPES.length)]
        : CARGO_MANIFEST_TYPES.find((m) => m.code === manifestCode) || CARGO_MANIFEST_TYPES[0];
    onSubmit({
      origin: resolvedOrigin,
      destination: resolvedDest,
      manifest: chosenManifest,
      loadPct,
      customCallsign: callsign,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/48 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl apple-glass-elevated p-6 space-y-5 animate-spring-up"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.10]">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center border border-white/15"
              style={{ backgroundColor: carrier.theme.accentMuted }}
            >
              <MapPin className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xs text-white/50">Custom Charter Dispatch</div>
              <h3 className="text-lg font-bold text-white leading-tight">Custom Flight Plan Builder</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-start">
          {/* Departure */}
          <div className="relative">
            <label className="block text-xs text-white/65 mb-1.5">Departure ICAO</label>
            <input
              type="text"
              maxLength={4}
              value={depInput}
              onFocus={() => {
                setDepOpen(true);
                setArrOpen(false);
              }}
              onChange={(e) => {
                setDepInput(e.target.value.toUpperCase());
                setDepOpen(true);
              }}
              placeholder="e.g. OMDW"
              className="w-full px-3.5 py-2.5 rounded-xl apple-glass-input font-mono-tech text-sm font-bold text-white uppercase"
            />
            <div className="mt-1 text-[11px] text-white/55 truncate">
              {matchedDep
                ? `${matchedDep.name} · ${matchedDep.city}`
                : depCode.length === 4
                ? 'Unlisted ICAO (enter coordinates below)'
                : 'Type 4-letter ICAO or pick from list'}
            </div>

            {depOpen && (
              <div className="absolute left-0 right-0 mt-1 z-50 max-h-48 overflow-y-auto rounded-xl apple-glass-popover p-1 space-y-0.5">
                {ALL_AIRPORTS.filter(
                  (a) =>
                    !depInput ||
                    a.icao.includes(depCode) ||
                    a.city.toLowerCase().includes(depInput.toLowerCase()) ||
                    a.name.toLowerCase().includes(depInput.toLowerCase())
                )
                  .slice(0, 12)
                  .map((a) => (
                    <button
                      key={a.icao}
                      type="button"
                      onClick={() => {
                        setDepInput(a.icao);
                        setDepOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.10] flex items-center justify-between text-left text-xs"
                    >
                      <span className="font-mono-tech font-bold text-white">{a.icao}</span>
                      <span className="text-white/60 truncate ml-2">{a.city}</span>
                    </button>
                  ))}
              </div>
            )}

            {!matchedDep && depCode.length === 4 && (
              <div className="mt-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={depMeta.lat}
                  onChange={(e) => setDepMeta({ ...depMeta, lat: e.target.value })}
                  placeholder="Lat"
                  className="px-2 py-1 rounded-lg bg-black/40 border border-white/10 font-mono-tech text-[11px] text-white"
                />
                <input
                  type="number"
                  step="0.01"
                  value={depMeta.lon}
                  onChange={(e) => setDepMeta({ ...depMeta, lon: e.target.value })}
                  placeholder="Lon"
                  className="px-2 py-1 rounded-lg bg-black/40 border border-white/10 font-mono-tech text-[11px] text-white"
                />
                <input
                  type="text"
                  value={depMeta.city}
                  onChange={(e) => setDepMeta({ ...depMeta, city: e.target.value })}
                  placeholder="City / Airport Name"
                  className="col-span-2 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] text-white"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-center sm:pt-7">
            <button
              type="button"
              onClick={() => {
                const prev = depInput;
                setDepInput(arrInput);
                setArrInput(prev);
              }}
              className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-white/80 hover:text-white transition-colors"
              title="Swap Departure & Arrival"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* Arrival */}
          <div className="relative">
            <label className="block text-xs text-white/65 mb-1.5">Arrival ICAO</label>
            <input
              type="text"
              maxLength={4}
              value={arrInput}
              onFocus={() => {
                setArrOpen(true);
                setDepOpen(false);
              }}
              onChange={(e) => {
                setArrInput(e.target.value.toUpperCase());
                setArrOpen(true);
              }}
              placeholder="e.g. VIDP"
              className="w-full px-3.5 py-2.5 rounded-xl apple-glass-input font-mono-tech text-sm font-bold text-white uppercase"
            />
            <div className="mt-1 text-[11px] text-white/55 truncate">
              {matchedArr
                ? `${matchedArr.name} · ${matchedArr.city}`
                : arrCode.length === 4
                ? 'Unlisted ICAO (enter coordinates below)'
                : 'Type 4-letter ICAO or pick from list'}
            </div>

            {arrOpen && (
              <div className="absolute left-0 right-0 mt-1 z-50 max-h-48 overflow-y-auto rounded-xl apple-glass-popover p-1 space-y-0.5">
                {ALL_AIRPORTS.filter(
                  (a) =>
                    !arrInput ||
                    a.icao.includes(arrCode) ||
                    a.city.toLowerCase().includes(arrInput.toLowerCase()) ||
                    a.name.toLowerCase().includes(arrInput.toLowerCase())
                )
                  .slice(0, 12)
                  .map((a) => (
                    <button
                      key={a.icao}
                      type="button"
                      onClick={() => {
                        setArrInput(a.icao);
                        setArrOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.10] flex items-center justify-between text-left text-xs"
                    >
                      <span className="font-mono-tech font-bold text-white">{a.icao}</span>
                      <span className="text-white/60 truncate ml-2">{a.city}</span>
                    </button>
                  ))}
              </div>
            )}

            {!matchedArr && arrCode.length === 4 && (
              <div className="mt-2 p-2.5 rounded-xl bg-white/[0.04] border border-white/10 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={arrMeta.lat}
                  onChange={(e) => setArrMeta({ ...arrMeta, lat: e.target.value })}
                  placeholder="Lat"
                  className="px-2 py-1 rounded-lg bg-black/40 border border-white/10 font-mono-tech text-[11px] text-white"
                />
                <input
                  type="number"
                  step="0.01"
                  value={arrMeta.lon}
                  onChange={(e) => setArrMeta({ ...arrMeta, lon: e.target.value })}
                  placeholder="Lon"
                  className="px-2 py-1 rounded-lg bg-black/40 border border-white/10 font-mono-tech text-[11px] text-white"
                />
                <input
                  type="text"
                  value={arrMeta.city}
                  onChange={(e) => setArrMeta({ ...arrMeta, city: e.target.value })}
                  placeholder="City / Airport Name"
                  className="col-span-2 px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-[11px] text-white"
                />
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-white/65 mb-1.5">Callsign / Flight Number</label>
            <input
              type="text"
              value={callsign}
              onChange={(e) => setCallsign(e.target.value.toUpperCase())}
              className="w-full px-3.5 py-2 rounded-xl apple-glass-input font-mono-tech text-xs font-semibold text-white uppercase"
            />
          </div>
          <div>
            <label className="block text-xs text-white/65 mb-1.5">Cargo Manifest Type</label>
            <select
              value={manifestCode}
              onChange={(e) => setManifestCode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl apple-glass-input text-xs text-white"
            >
              <option value="AUTO">Auto-Assign Manifest</option>
              {CARGO_MANIFEST_TYPES.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} — {m.type} {m.notoc ? '(NOTOC +$4.5k)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.09] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/70 font-medium">Payload Load Factor ({aircraft.icao})</span>
            <span className="font-mono-tech font-semibold text-white">
              {loadPct}% ·{' '}
              {formatWeight(
                Math.round((aircraft.maxPayloadKg * (loadPct / 100)) / 100) * 100,
                weightUnit
              )}{' '}
              ·{' '}
              {Math.max(
                2,
                Math.min(
                  aircraft.mainDeckPallets,
                  Math.round(aircraft.mainDeckPallets * (loadPct / 100))
                )
              )}
              /{aircraft.mainDeckPallets} PMC
            </span>
          </div>
          <input
            type="range"
            min={30}
            max={100}
            step={2}
            value={loadPct}
            onChange={(e) => setLoadPct(Number(e.target.value))}
            className="w-full accent-white cursor-pointer"
          />
        </div>

        {preview ? (
          <div className="p-4 rounded-2xl apple-glass-well space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono-tech">
              <div>
                <div className="text-[10px] text-white/45">Distance</div>
                <div className="text-sm font-bold text-white">{preview.dist.toLocaleString()} NM</div>
              </div>
              <div>
                <div className="text-[10px] text-white/45">Block / ETA</div>
                <div className="text-sm font-bold text-white">
                  {formatBlockTime(preview.blockHours)}
                </div>
                <div className="text-[10px] text-white/45">{preview.etaUtc}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/45">Cruise</div>
                <div className="text-sm font-bold text-white">FL{preview.cruiseFl}</div>
              </div>
              <div>
                <div className="text-[10px] text-white/45">Track</div>
                <div className="text-sm font-bold text-white">
                  {String(preview.bearing).padStart(3, '0')}°
                </div>
              </div>
              <div>
                <div className="text-[10px] text-white/45">Est Payout</div>
                <div className="text-sm font-bold text-emerald-400">
                  {formatUsd(preview.payout)}
                </div>
              </div>
            </div>
            {preview.rangeWarning && (
              <div className="text-xs text-amber-300 flex items-center gap-1.5 pt-2 border-t border-white/[0.08]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Exceeds {aircraft.icao} max-payload range ({aircraft.maxRangeNm.toLocaleString()}{' '}
                  NM).
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] text-xs text-white/50 text-center">
            Select two distinct 4-letter ICAO airports to preview distance, bearing, cruise level,
            and payout.
          </div>
        )}

        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs text-white/80 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!preview}
            style={{
              backgroundColor: carrier.theme.accent,
              color: carrier.theme.accentFg,
            }}
            className="px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-40"
          >
            Load Flight Plan
          </button>
        </div>
      </form>
    </div>
  );
}

/* --------------------------------------------------------------------------
 * Manual Logbook Entry Drawer
 * -------------------------------------------------------------------------- */
interface ManualLogDrawerProps {
  carrier: Carrier;
  weightUnit: WeightUnit;
  onAdd: (entry: LogEntry) => void;
  onClose: () => void;
}

export function ManualLogDrawer({ carrier, weightUnit, onAdd, onClose }: ManualLogDrawerProps) {
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    callsign: `${carrier.callsignPrefix}9420`,
    origin: 'OMDW',
    destination: 'EDDF',
    aircraft: 'B77L',
    distanceNm: '2612',
    cargoValue: weightUnit === 'LBS' ? String(Math.round(78500 * KG_TO_LBS)) : '78500',
    blockHours: '6.1',
    landingRateFpm: '-142',
    payoutUsd: '21950',
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const cargoToKg = (val: string) => {
    const num = parseInt(val, 10) || 65000;
    return weightUnit === 'LBS' ? Math.round(num / KG_TO_LBS) : num;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const distVal = Math.max(50, parseInt(form.distanceNm, 10) || 1200);
    const cargoKg = Math.max(1000, cargoToKg(form.cargoValue));
    const estPayout = calculateFlightPayout(distVal, cargoKg, CARGO_MANIFEST_TYPES[1]).total;
    const payoutVal = Math.max(0, parseInt(form.payoutUsd, 10) || estPayout);

    onAdd({
      id: `log-manual-${Date.now()}`,
      date: form.date || new Date().toISOString().slice(0, 10),
      carrierId: carrier.id,
      callsign: form.callsign.toUpperCase().trim() || `${carrier.callsignPrefix}101`,
      origin: form.origin.toUpperCase().trim() || 'OMDW',
      destination: form.destination.toUpperCase().trim() || 'EHAM',
      aircraft: form.aircraft || 'B77L',
      distanceNm: distVal,
      cargoKg,
      blockHours: Math.max(0.3, parseFloat(form.blockHours) || 3.5),
      landingRateFpm: -Math.abs(parseInt(form.landingRateFpm, 10) || 150),
      payoutUsd: payoutVal,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/42 backdrop-blur-md flex justify-end animate-fade-in"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full apple-glass-elevated border-y-0 border-r-0 p-6 flex flex-col justify-between overflow-y-auto"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h2 className="text-base font-semibold text-white">Log Flight Manually</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/60 mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Callsign</label>
              <input
                type="text"
                value={form.callsign}
                onChange={(e) => setForm({ ...form, callsign: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Origin ICAO</label>
              <input
                type="text"
                maxLength={4}
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Destination ICAO</label>
              <input
                type="text"
                maxLength={4}
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white uppercase"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Airframe</label>
              <select
                value={form.aircraft}
                onChange={(e) => setForm({ ...form, aircraft: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0D1119] border border-white/12 font-mono-tech text-xs text-white"
              >
                {AIRCRAFT_FLEET.map((a) => (
                  <option key={a.id} value={a.icao}>
                    {a.icao} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Distance (NM)</label>
              <input
                type="number"
                value={form.distanceNm}
                onChange={(e) => setForm({ ...form, distanceNm: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Cargo Payload ({weightUnit})</label>
              <input
                type="number"
                value={form.cargoValue}
                onChange={(e) => setForm({ ...form, cargoValue: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Block Hours</label>
              <input
                type="number"
                step="0.1"
                value={form.blockHours}
                onChange={(e) => setForm({ ...form, blockHours: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-white/60 mb-1">Landing Rate (fpm)</label>
              <input
                type="number"
                value={form.landingRateFpm}
                onChange={(e) => setForm({ ...form, landingRateFpm: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-white"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs text-white/60">Payout (USD)</label>
                <button
                  type="button"
                  onClick={() => {
                    const est = calculateFlightPayout(
                      parseInt(form.distanceNm, 10) || 1200,
                      cargoToKg(form.cargoValue),
                      CARGO_MANIFEST_TYPES[1]
                    ).total;
                    setForm({ ...form, payoutUsd: String(est) });
                  }}
                  className="text-[10px] font-mono-tech text-emerald-400 hover:text-emerald-300"
                >
                  Auto-Est
                </button>
              </div>
              <input
                type="number"
                value={form.payoutUsd}
                onChange={(e) => setForm({ ...form, payoutUsd: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/12 font-mono-tech text-xs text-emerald-300"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-white/75"
          >
            Cancel
          </button>
          <button
            type="submit"
            style={{
              backgroundColor: carrier.theme.accent,
              color: carrier.theme.accentFg,
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Save Flight Record
          </button>
        </div>
      </form>
    </div>
  );
}

/* --------------------------------------------------------------------------
 * Post-Flight Debrief Modal
 * -------------------------------------------------------------------------- */
interface DebriefModalProps {
  flight: CargoFlight;
  carrier: Carrier;
  initialLandingFpm: string;
  onConfirm: (landingFpm: string) => void;
  onClose: () => void;
}

export function DebriefModal({
  flight,
  carrier,
  initialLandingFpm,
  onConfirm,
  onClose,
}: DebriefModalProps) {
  const [fpm, setFpm] = useState(initialLandingFpm);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const adj = calculateLandingAdjustment(flight.estimatedPayoutUsd || 15000, fpm);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/48 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md">
        <SpotlightGlass variant="elevated" className="rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Post-Flight Debrief</h3>
              <p className="font-mono-tech text-xs text-white/55">
                {flight.callsign} · {flight.origin.icao} → {flight.destination.icao}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs text-white/65 mb-1.5">
              Touchdown Landing Rate (fpm)
            </label>
            <input
              type="number"
              value={fpm}
              onChange={(e) => setFpm(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/15 font-mono-tech text-sm text-white focus:outline-none focus:border-white/35"
            />
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.09] space-y-2 font-mono-tech text-xs">
            <div className="flex items-center justify-between text-white/70">
              <span>Contract Payout</span>
              <span>{formatUsd(flight.estimatedPayoutUsd || 15000)}</span>
            </div>
            <div
              className={`flex items-center justify-between gap-2 ${
                adj.tone === 'emerald'
                  ? 'text-emerald-400'
                  : adj.tone === 'rose'
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }`}
            >
              <span className="truncate">{adj.label}</span>
              <span className="shrink-0">
                {adj.delta >= 0 ? '+' : ''}
                {formatUsd(adj.delta)}
              </span>
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-sm font-bold text-white">
              <span>Final Settlement</span>
              <span className="text-emerald-400">{formatUsd(adj.finalPayout)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs text-white/80"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(fpm)}
              style={{
                backgroundColor: carrier.theme.accent,
                color: carrier.theme.accentFg,
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Log Completed Sector
            </button>
          </div>
        </SpotlightGlass>
      </div>
    </div>
  );
}
