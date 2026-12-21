import { useEffect } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  PenTool,
  Printer,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SIMBRIEF_API_CONFIG } from '../data/efbData';
import type { Aircraft, CargoFlight, Carrier, WeightUnit } from '../types/efb';
import {
  formatBlockTime,
  formatCoord,
  formatEtaUtc,
  formatUsd,
  formatWeight,
  initialBearingDeg,
} from '../utils/aviation';
import { CarrierLogo, FsFreightOpsLogo } from './BrandAndBadges';

interface FlightReleaseDocumentProps {
  flight: CargoFlight | null;
  carrier: Carrier;
  aircraft: Aircraft;
  weightUnit: WeightUnit;
  pilotName: string;
  pilotRank: string;
  signed: boolean;
  customLogoUrl: string | null;
  simBriefUrl: string;
  onSignAndAccept: () => void;
  onCancelFlight: () => void;
  onSimBriefOpened: () => void;
  onClose: () => void;
}

export function FlightReleaseDocument({
  flight,
  carrier,
  aircraft,
  weightUnit,
  pilotName,
  pilotRank,
  signed,
  customLogoUrl,
  simBriefUrl,
  onSignAndAccept,
  onCancelFlight,
  onSimBriefOpened,
  onClose,
}: FlightReleaseDocumentProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!flight) return null;

  const trackDeg = initialBearingDeg(
    flight.origin.lat,
    flight.origin.lon,
    flight.destination.lat,
    flight.destination.lon
  );
  const etaUtc = formatEtaUtc(flight.blockHours);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/48 backdrop-blur-md overflow-y-auto flex items-start justify-center p-4 sm:p-8 animate-fade-in"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[860px] my-4">
        {/* Top Utility Toolbar (hidden when printing) */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-2.5 rounded-2xl apple-glass-dock">
          <div className="flex items-center gap-2.5">
            <FileText className="w-4 h-4 text-white/70" />
            <span className="text-xs font-medium text-white/90">
              Operational Flight Release · <span className="font-mono-tech">{flight.releaseRef}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs text-white/90 flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
            <a
              href={simBriefUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onSimBriefOpened}
              className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs text-white/90 flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              File to SimBrief
            </a>
            <button
              type="button"
              onClick={onCancelFlight}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs text-rose-200 flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Flight
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs text-white/80 flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              {signed ? 'Go to EFB' : 'Return to EFB'}
            </button>
          </div>
        </div>

        {/* Authentic Off-White Airline Dispatch Document */}
        <div
          id="flight-release-paper"
          className="relative overflow-hidden bg-[#F5F3EB] text-[#17191E] rounded-md shadow-[0_30px_90px_rgba(0,0,0,0.65)] border border-[#D8D3C5] p-6 sm:p-10 print:shadow-none print:border-none"
        >
          {/* Subtle document authenticity watermark */}
          <div
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center opacity-[0.032]"
            aria-hidden="true"
          >
            <FsFreightOpsLogo size={380} customLogoUrl={customLogoUrl} tone="dark" />
          </div>

          <div
            className="relative h-1.5 w-full mb-6 rounded-sm"
            style={{ backgroundColor: carrier.theme.accent }}
          />

          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#CFC9B8]">
            <div className="flex items-center gap-3.5">
              <CarrierLogo carrierId={carrier.id} size={42} />
              <div>
                <div className="text-lg font-bold tracking-tight text-[#121418]">
                  {carrier.name}
                </div>
                <div className="text-xs text-[#555B66] font-medium">
                  Operational Flight Release &amp; Cargo Loadsheet
                </div>
                <div className="font-mono-tech text-[11px] text-[#6B7280] mt-0.5">
                  REF: {flight.releaseRef} · ISSUED: {flight.generatedAtUtc}
                </div>
              </div>
            </div>

            <div
              className="px-3.5 py-2 border-2 border-[#B91C1C] text-[#B91C1C] rounded-sm font-mono-tech text-center select-none animate-stamp-slam"
              style={{ transform: 'rotate(-3deg)' }}
            >
              <div className="text-[11px] font-bold tracking-widest">DISPATCH RELEASED</div>
              <div className="text-[9px] tracking-wider opacity-85">
                {signed ? 'CAPTAIN ACCEPTED' : 'AWAITING PIC SIGNATURE'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-[#CFC9B8] text-xs">
            <div>
              <div className="text-[10px] font-semibold text-[#666C77]">Flight / Callsign</div>
              <div className="font-mono-tech text-sm font-bold text-[#121418] mt-0.5">
                {flight.callsign}
              </div>
              <div className="text-[11px] text-[#555B66]">{carrier.radioCallsign}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-[#666C77]">Pilot in Command</div>
              <div className="text-sm font-semibold text-[#121418] mt-0.5">
                CAPT. {pilotName.toUpperCase()}
              </div>
              <div className="text-[11px] text-[#555B66]">{pilotRank}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-[#666C77]">Aircraft &amp; Tail</div>
              <div className="font-mono-tech text-sm font-bold text-[#121418] mt-0.5">
                {aircraft.icao} · {flight.registration}
              </div>
              <div className="text-[11px] text-[#555B66]">
                {aircraft.name} ({aircraft.developer})
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-[#666C77]">Cruise Profile</div>
              <div className="font-mono-tech text-sm font-bold text-[#121418] mt-0.5">
                FL{flight.cruiseFl} · M{flight.cruiseMach.toFixed(2)}
              </div>
              <div className="text-[11px] text-[#555B66]">
                AIRAC {SIMBRIEF_API_CONFIG.defaultAirac} · TRK {String(trackDeg).padStart(3, '0')}°
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 border-b border-[#CFC9B8] items-center">
            <div>
              <div className="text-[10px] font-semibold text-[#666C77]">Departure</div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="font-mono-tech text-2xl font-bold text-[#121418]">
                  {flight.origin.icao}
                </span>
                <span className="font-mono-tech text-xs text-[#555B66]">({flight.origin.iata})</span>
              </div>
              <div className="text-xs font-medium text-[#2A2F38]">{flight.origin.name}</div>
              <div className="font-mono-tech text-[10px] text-[#666C77]">
                {formatCoord(flight.origin.lat, flight.origin.lon)}
              </div>
            </div>

            <div className="text-left sm:text-center py-2 sm:py-0 sm:border-x border-[#DED8C8] sm:px-4">
              <div className="text-[10px] font-semibold text-[#666C77]">Great Circle Sector</div>
              <div className="font-mono-tech text-lg font-bold text-[#121418] mt-0.5">
                {flight.distanceNm.toLocaleString()} NM
              </div>
              <div className="font-mono-tech text-xs text-[#444A54]">
                BLK {formatBlockTime(flight.blockHours)} · ETA {etaUtc}
              </div>
            </div>

            <div className="sm:text-right">
              <div className="text-[10px] font-semibold text-[#666C77]">Destination</div>
              <div className="flex items-baseline sm:justify-end gap-2 mt-0.5">
                <span className="font-mono-tech text-2xl font-bold text-[#121418]">
                  {flight.destination.icao}
                </span>
                <span className="font-mono-tech text-xs text-[#555B66]">
                  ({flight.destination.iata})
                </span>
              </div>
              <div className="text-xs font-medium text-[#2A2F38]">{flight.destination.name}</div>
              <div className="font-mono-tech text-[10px] text-[#666C77]">
                {formatCoord(flight.destination.lat, flight.destination.lon)}
              </div>
            </div>
          </div>

          <div className="py-5 border-b border-[#CFC9B8]">
            <div className="text-[11px] font-bold text-[#555B66] mb-2.5">
              Performance &amp; Loadsheet Summary
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono-tech text-xs">
                <thead>
                  <tr className="border-b border-[#D5CFC0] text-[10px] text-[#666C77]">
                    <th className="py-1.5 pr-4 font-semibold">EST BLOCK TIME</th>
                    <th className="py-1.5 pr-4 font-semibold">PAYLOAD</th>
                    <th className="py-1.5 pr-4 font-semibold">EST BLOCK FUEL</th>
                    <th className="py-1.5 pr-4 font-semibold">MAIN DECK</th>
                    <th className="py-1.5 font-semibold">DECK UTIL</th>
                  </tr>
                </thead>
                <tbody className="text-[#121418] font-semibold">
                  <tr>
                    <td className="py-2 pr-4">{formatBlockTime(flight.blockHours)}</td>
                    <td className="py-2 pr-4">{formatWeight(flight.payloadKg, weightUnit)}</td>
                    <td className="py-2 pr-4">{formatWeight(flight.blockFuelKg, weightUnit)}</td>
                    <td className="py-2 pr-4">
                      {flight.palletsLoaded} / {flight.maxPallets} PMC
                    </td>
                    <td className="py-2">{flight.loadPct}%</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {flight.payoutBreakdown && (
              <div className="mt-4 p-3.5 rounded-sm bg-[#EBE7DA] border border-[#CFC9B8] font-mono-tech text-[11px] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[10px] font-bold text-[#555B66]">
                    Freight Contract &amp; Payout Breakdown
                  </div>
                  <div className="text-[#2A2F38]">
                    BASE {formatUsd(flight.payoutBreakdown.base)} + DIST{' '}
                    {formatUsd(flight.payoutBreakdown.distance)} + PAYLOAD{' '}
                    {formatUsd(flight.payoutBreakdown.payload)}
                    {flight.payoutBreakdown.special > 0
                      ? ` + SPECIAL ${formatUsd(flight.payoutBreakdown.special)}`
                      : ''}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#555B66]">Contract Value</div>
                  <div className="text-base font-bold text-[#14532D]">
                    {formatUsd(flight.estimatedPayoutUsd)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="py-5 border-b border-[#CFC9B8] space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold text-[#555B66]">
                Cargo Manifest &amp; Special Load
              </div>
              <span className="font-mono-tech text-[11px] font-semibold text-[#2A2F38]">
                CODE: {flight.manifest.code}
                {flight.manifest.unCode ? ` · ${flight.manifest.unCode}` : ''}
              </span>
            </div>
            <div className="text-sm font-semibold text-[#121418]">{flight.manifest.type}</div>
            <p className="text-xs text-[#3A404B] leading-relaxed">{flight.manifest.handling}</p>

            {flight.manifest.notoc && (
              <div className="mt-3 p-3.5 rounded-sm bg-[#FEF2F2] border border-[#DC2626]/40 text-[#7F1D1D]">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-[#B91C1C]" />
                  <span>NOTOC — Notification to Captain (Special / Dangerous Goods)</span>
                </div>
                <p className="text-xs mt-1 leading-relaxed text-[#7F1D1D]/90">
                  Special cargo ({flight.manifest.code}
                  {flight.manifest.unCode ? ` / ${flight.manifest.unCode}` : ''}) is loaded on this
                  sector.{' '}
                  {signed
                    ? 'Captain has reviewed and acknowledged special load handling procedures.'
                    : 'Captain review and signature required prior to release acceptance.'}
                </p>
              </div>
            )}
          </div>

          <div className="py-5 border-b border-[#CFC9B8]">
            <div className="text-[11px] font-bold text-[#555B66] mb-1.5">Dispatcher Remarks</div>
            <p className="font-mono-tech text-xs text-[#2B303A] leading-relaxed">
              {flight.dispatcherRemarks}
            </p>
          </div>

          <div className="pt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="flex-1">
              <div className="text-[11px] font-bold text-[#555B66]">
                Captain Acceptance &amp; Signature
              </div>
              <div className="mt-2 h-12 border-b border-[#8C8778] flex items-end pb-1.5">
                {signed ? (
                  <span
                    className="text-2xl italic font-serif text-[#1E3A8A] tracking-wide select-none"
                    style={{ fontFamily: 'Georgia, serif' }}
                  >
                    Capt. {pilotName}
                  </span>
                ) : (
                  <span className="font-mono-tech text-xs text-[#8C8778] italic">
                    Awaiting Captain acceptance signature...
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono-tech text-[10px] text-[#666C77]">
                PIC: CAPT. {pilotName.toUpperCase()} · {pilotRank.toUpperCase()}
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onCancelFlight}
                className="px-4 py-2.5 rounded-md border border-[#DC2626]/35 bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2] text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/50"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Flight
              </button>
              {!signed ? (
                <button
                  type="button"
                  onClick={onSignAndAccept}
                  style={{
                    backgroundColor: carrier.theme.accent,
                    color: carrier.theme.accentFg,
                  }}
                  className="px-5 py-2.5 rounded-md text-xs font-semibold flex items-center gap-2 shadow-md hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121418]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F3EB]"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Sign &amp; Accept Release
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    backgroundColor: carrier.theme.accent,
                    color: carrier.theme.accentFg,
                  }}
                  className="px-5 py-2.5 rounded-md text-xs font-semibold flex items-center gap-2 shadow-md hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121418]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F3EB]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Proceed to EFB
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-[#DED8C8] flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] text-[#7A7F8A]">
            <span>FOR FLIGHT SIMULATION USE ONLY (MSFS 2024) — NOT FOR REAL-WORLD NAVIGATION</span>
            <div className="flex items-center gap-2">
              <FsFreightOpsLogo
                size={28}
                customLogoUrl={customLogoUrl}
                tone="dark"
                className="opacity-75"
              />
              <span>FS FREIGHT OPS · {flight.releaseRef}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
