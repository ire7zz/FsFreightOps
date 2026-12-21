import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Plus, Search, Trash2 } from 'lucide-react';
import { PILOT_RANKS } from '../data/efbData';
import type { Carrier, LogEntry, PilotRankInfo, WeightUnit } from '../types/efb';
import { formatUsd, formatWeight } from '../utils/aviation';
import { CarrierLogo, PilotRankBadge } from './BrandAndBadges';
import { MagneticButton, SpotlightGlass } from './UIComponents';

type SortKey =
  | 'date'
  | 'callsign'
  | 'origin'
  | 'aircraft'
  | 'distanceNm'
  | 'cargoKg'
  | 'blockHours'
  | 'landingRateFpm'
  | 'payoutUsd';

interface LogbookStats {
  totalHours: number;
  totalCargoTonnes: number;
  totalNm: number;
  totalEarningsUsd: number;
  avgPayoutUsd: number;
  avgFpm: number;
  favAirframe: string;
  rankInfo: PilotRankInfo;
}

interface LogbookViewProps {
  logs: LogEntry[];
  stats: LogbookStats;
  carrier: Carrier;
  pilotName: string;
  weightUnit: WeightUnit;
  onOpenRankModal: () => void;
  onOpenManualLog: () => void;
  onDeleteLog: (id: string) => void;
}

export function LogbookView({
  logs,
  stats,
  carrier,
  pilotName,
  weightUnit,
  onOpenRankModal,
  onOpenManualLog,
  onDeleteLog,
}: LogbookViewProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? logs.filter(
          (l) =>
            l.callsign.toLowerCase().includes(q) ||
            l.origin.toLowerCase().includes(q) ||
            l.destination.toLowerCase().includes(q) ||
            l.aircraft.toLowerCase().includes(q)
        )
      : [...logs];

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return list;
  }, [logs, search, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const columns: [SortKey, string][] = [
    ['date', 'Date'],
    ['callsign', 'Callsign'],
    ['origin', 'Route'],
    ['aircraft', 'Airframe'],
    ['distanceNm', 'Dist (NM)'],
    ['cargoKg', `Cargo (${weightUnit})`],
    ['blockHours', 'Block'],
    ['landingRateFpm', 'Touchdown'],
    ['payoutUsd', 'Payout'],
  ];

  return (
    <>
      <div className="fixed inset-0 z-[5] bg-[#04060A]/62 backdrop-blur-md pointer-events-none" />
      <main className="relative z-10 min-h-screen pt-[92px] pb-12 px-4 max-w-[1260px] mx-auto space-y-5 animate-spring-up">
        {/* Unified Apple-Style Telemetry Summary Strip */}
        <SpotlightGlass variant="elevated" className="rounded-3xl overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Career Earnings</div>
              <div className="font-mono-tech text-xl font-semibold text-emerald-400 mt-1">
                {formatUsd(stats.totalEarningsUsd)}
              </div>
              <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                Avg {formatUsd(stats.avgPayoutUsd)}/sector
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Block Hours</div>
              <div className="font-mono-tech text-xl font-semibold text-white mt-1">
                {stats.totalHours}h
              </div>
              <div className="text-[11px] text-white/45 mt-0.5 tabular-nums">
                {logs.length} sectors logged
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Cargo Hauled</div>
              <div className="font-mono-tech text-xl font-semibold text-white mt-1">
                {stats.totalCargoTonnes}t
              </div>
              <div className="text-[11px] text-white/45 mt-0.5">Metric tonnes</div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Total Distance</div>
              <div className="font-mono-tech text-xl font-semibold text-white mt-1">
                {stats.totalNm.toLocaleString()}
              </div>
              <div className="text-[11px] text-white/45 mt-0.5">Nautical miles</div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Primary Airframe</div>
              <div className="font-mono-tech text-xl font-semibold text-white mt-1">
                {logs.length > 0 ? stats.favAirframe : '—'}
              </div>
              <div className="text-[11px] text-white/45 mt-0.5">Most flown type</div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-[11px] font-medium text-white/55">Avg Touchdown</div>
              <div className="font-mono-tech text-xl font-semibold text-emerald-400 mt-1">
                {logs.length > 0 ? stats.avgFpm : '—'}
              </div>
              <div className="text-[11px] text-white/45 mt-0.5">Feet per minute</div>
            </div>
          </div>
        </SpotlightGlass>

        {/* Career Progression Banner */}
        <div
          role="button"
          tabIndex={0}
          onClick={onOpenRankModal}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenRankModal();
            }
          }}
          className="cursor-pointer group rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45"
          title="Preview all pilot ranks and hour requirements"
        >
          <SpotlightGlass
            variant="elevated"
            className="rounded-3xl p-5 sm:p-6 transition-all duration-200 group-hover:brightness-105"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="transition-transform duration-300 group-hover:scale-[1.06]">
                  <PilotRankBadge tier={stats.rankInfo.current.tier} size={76} glow />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-lg font-bold text-white tracking-tight">
                      {stats.rankInfo.current.title}
                    </span>
                    <span className="text-xs text-white/50">
                      {stats.rankInfo.current.subtitle}
                    </span>
                  </div>
                  <div className="text-xs text-white/60 tabular-nums">
                    Capt. <span className="text-white/90 font-medium">{pilotName}</span> ·{' '}
                    {stats.rankInfo.next
                      ? `${stats.rankInfo.hoursToNext.toFixed(1)}h to ${stats.rankInfo.next.title}`
                      : 'Maximum Fleet Rank Achieved'}
                  </div>
                  <div className="flex items-center gap-2.5 pt-1 max-w-xs">
                    <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(4, Math.min(100, stats.rankInfo.pct))}%`,
                          background: 'linear-gradient(90deg, #B8860B, #F4C95D, #FFF3C4)',
                        }}
                      />
                    </div>
                    <span className="font-mono-tech text-[10.5px] text-amber-300/90 tabular-nums">
                      {Math.round(stats.rankInfo.pct)}%
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs shrink-0">
                <span className="font-mono-tech text-white/65">
                  Tier {stats.rankInfo.current.tier} / 6
                </span>
                <span className="text-white/65 group-hover:text-white transition-colors font-medium">
                  Inspect ladder ›
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {PILOT_RANKS.map((r) => {
                const unlocked = stats.totalHours >= r.minHours;
                const isCurrent = stats.rankInfo.current.tier === r.tier;
                return (
                  <div
                    key={r.tier}
                    className={`relative p-3 rounded-2xl border text-center transition-all duration-200 flex flex-col items-center gap-2 ${
                      isCurrent
                        ? 'bg-amber-400/[0.07] border-amber-300/35 text-white shadow-[0_0_24px_rgba(245,196,78,0.10)]'
                        : unlocked
                        ? 'apple-glass-well text-white/90 hover:bg-white/[0.06]'
                        : 'bg-black/30 border-white/[0.06] text-white/40'
                    }`}
                  >
                    <PilotRankBadge tier={r.tier} size={62} locked={!unlocked} glow={isCurrent} />
                    <div className="min-w-0 w-full">
                      <div className="text-[11.5px] font-semibold leading-tight truncate">
                        {r.title}
                      </div>
                      <div
                        className={`font-mono-tech text-[10px] mt-0.5 tabular-nums ${
                          isCurrent ? 'text-amber-300/90' : 'opacity-70'
                        }`}
                      >
                        {isCurrent ? 'ACTIVE' : `${r.minHours}h+`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </SpotlightGlass>
        </div>

        {/* Logbook Table */}
        <SpotlightGlass variant="elevated" className="rounded-3xl overflow-hidden">
          <div className="p-4 border-b border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by callsign, ICAO, or aircraft..."
                className="w-full pl-9 pr-3 py-2 rounded-xl apple-glass-input text-xs text-white placeholder:text-white/40"
              />
            </div>

            <MagneticButton
              onClick={onOpenManualLog}
              style={{
                backgroundColor: carrier.theme.accent,
                color: carrier.theme.accentFg,
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Log Flight
            </MagneticButton>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] bg-white/[0.03] text-[11px] text-white/60 font-mono-tech">
                  {columns.map(([key, label]) => (
                    <th key={key} className="px-4 py-3 font-medium whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort(key)}
                        className={`flex items-center gap-1 hover:text-white transition-colors ${
                          sortKey === key ? 'text-white' : ''
                        }`}
                      >
                        {label}
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-xs text-white/50">
                      {search
                        ? 'No matching sectors found. Try clearing the search filter.'
                        : 'No flight records yet. Complete a dispatched flight or log one manually.'}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="px-4 py-3 font-mono-tech text-white/75 whitespace-nowrap">
                        {entry.date}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <CarrierLogo carrierId={entry.carrierId} size={20} />
                          <span className="font-mono-tech font-semibold text-white">
                            {entry.callsign}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-tech font-semibold text-white whitespace-nowrap">
                        {entry.origin} <span className="text-white/40">→</span> {entry.destination}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-white/85 whitespace-nowrap">
                        {entry.aircraft}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-white/80 whitespace-nowrap">
                        {entry.distanceNm.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-white/85 whitespace-nowrap">
                        {formatWeight(entry.cargoKg, weightUnit)}
                      </td>
                      <td className="px-4 py-3 font-mono-tech text-white/90 whitespace-nowrap">
                        {entry.blockHours}h
                      </td>
                      <td className="px-4 py-3 font-mono-tech whitespace-nowrap">
                        <span
                          className={
                            entry.landingRateFpm > -180
                              ? 'text-emerald-300 font-medium'
                              : entry.landingRateFpm > -320
                              ? 'text-amber-300 font-medium'
                              : 'text-rose-300 font-medium'
                          }
                        >
                          {entry.landingRateFpm} fpm
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono-tech font-semibold text-emerald-400 whitespace-nowrap">
                        {formatUsd(entry.payoutUsd || 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteLog(entry.id)}
                          className="p-1.5 rounded-lg text-white/45 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          title="Delete Entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SpotlightGlass>
      </main>
    </>
  );
}
