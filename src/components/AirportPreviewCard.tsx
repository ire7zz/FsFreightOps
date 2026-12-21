import React, { useCallback, useEffect, useState } from 'react';
import {
  CameraOff,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import type { Airport } from '../types/efb';
import { formatCoord } from '../utils/aviation';
import {
  fetchAirportPhoto,
  fetchLiveMetar,
  type AirportPhotoResult,
  type MetarResult,
} from '../utils/airportInfo';

interface AirportPreviewCardProps {
  airport: Airport;
  role?: 'DEP' | 'ARR' | null;
  accentColor: string;
  onClose: () => void;
}

const CATEGORY_STYLES: Record<NonNullable<MetarResult['category']>, string> = {
  VFR: 'bg-emerald-500/18 text-emerald-300 border-emerald-400/30',
  MVFR: 'bg-sky-500/18 text-sky-300 border-sky-400/30',
  IFR: 'bg-rose-500/18 text-rose-300 border-rose-400/30',
  LIFR: 'bg-fuchsia-500/18 text-fuchsia-300 border-fuchsia-400/30',
};

export function AirportPreviewCard({
  airport,
  role,
  accentColor,
  onClose,
}: AirportPreviewCardProps) {
  const [photo, setPhoto] = useState<AirportPhotoResult | null>(null);
  const [photoLoading, setPhotoLoading] = useState(true);
  const [photoLoaded, setPhotoLoaded] = useState(false);

  const [metar, setMetar] = useState<MetarResult | null>(null);
  const [metarLoading, setMetarLoading] = useState(true);
  const [metarRefreshing, setMetarRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setPhoto(null);
    setPhotoLoading(true);
    setPhotoLoaded(false);
    setMetar(null);
    setMetarLoading(true);
    setCopied(false);

    fetchAirportPhoto(airport, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setPhoto(res);
          setPhotoLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPhoto(null);
          setPhotoLoading(false);
        }
      });

    fetchLiveMetar(airport.icao, false, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setMetar(res);
          setMetarLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMetar(null);
          setMetarLoading(false);
        }
      });

    return () => controller.abort();
  }, [airport]);

  const handleRefreshMetar = useCallback(() => {
    if (metarRefreshing) return;
    setMetarRefreshing(true);
    fetchLiveMetar(airport.icao, true)
      .then((res) => {
        setMetar(res);
      })
      .catch(() => {
        setMetar(null);
      })
      .finally(() => setMetarRefreshing(false));
  }, [airport.icao, metarRefreshing]);

  const handleCopyMetar = useCallback(() => {
    if (!metar?.raw || !navigator.clipboard) return;
    navigator.clipboard.writeText(metar.raw).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }, [metar]);

  return (
    <div
      className="w-[308px] max-w-[88vw] rounded-2xl apple-glass-popover overflow-hidden shadow-2xl animate-fade-in"
      role="dialog"
      aria-label={`${airport.icao} airport preview and live METAR`}
    >
      {/* Real Airport Photo Header */}
      <div className="relative aspect-[16/9] w-full bg-[#070a10] overflow-hidden">
        {photo?.url ? (
          <img
            src={photo.url}
            alt={`${airport.name} (${airport.icao})`}
            referrerPolicy="no-referrer"
            onLoad={() => setPhotoLoaded(true)}
            onError={() => {
              setPhoto(null);
              setPhotoLoaded(false);
            }}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              photoLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : null}

        {(photoLoading || (photo?.url && !photoLoaded)) && (
          <div className="absolute inset-0 bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-transparent animate-pulse flex items-center justify-center">
            <span className="font-mono-tech text-[10px] tracking-widest uppercase text-white/35">
              Loading Photo
            </span>
          </div>
        )}

        {!photoLoading && !photo?.url && (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0e1522] to-[#070a10] flex flex-col items-center justify-center gap-1.5 text-white/35">
            <CameraOff className="w-5 h-5" />
            <span className="font-mono-tech text-[10px] tracking-wide uppercase">
              No Photo Available
            </span>
          </div>
        )}

        {/* Top & bottom obsidian scrims for crisp readability */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#090c12] via-[#090c12]/25 to-black/40 pointer-events-none" />

        {/* Top controls */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {role && (
              <span
                className="px-1.5 py-0.5 rounded-md font-mono-tech text-[9px] font-semibold uppercase tracking-wider text-white bg-black/55 backdrop-blur-md border border-white/15"
                style={{ borderColor: `${accentColor}66`, color: accentColor }}
              >
                {role}
              </span>
            )}
            <span className="px-1.5 py-0.5 rounded-md font-mono-tech text-[9px] uppercase tracking-wider text-white/80 bg-black/50 backdrop-blur-md border border-white/10">
              {airport.region}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {photo?.pageUrl && (
              <a
                href={photo.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-lg bg-black/55 hover:bg-black/75 backdrop-blur-md text-white/75 hover:text-white border border-white/12 transition-colors"
                title="View source on Wikipedia"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-black/55 hover:bg-black/75 backdrop-blur-md text-white/80 hover:text-white border border-white/12 transition-colors"
              title="Close (Esc / R)"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Bottom airport title overlaid on scrim */}
        <div className="absolute bottom-2.5 left-3 right-3">
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tech text-base font-bold text-white tracking-tight">
              {airport.icao}
            </span>
            <span className="font-mono-tech text-[11px] font-medium text-white/60">
              {airport.iata}
            </span>
          </div>
          <div className="text-[12px] font-medium text-white/92 leading-tight truncate">
            {airport.name}
          </div>
        </div>
      </div>

      {/* Airport city & coords strip */}
      <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3 h-3 shrink-0" style={{ color: accentColor }} />
          <span className="text-[11px] text-white/72 truncate">{airport.city}</span>
        </div>
        <span className="font-mono-tech text-[9.5px] text-white/45 shrink-0 tabular-nums">
          {formatCoord(airport.lat, airport.lon)}
        </span>
      </div>

      {/* Live METAR Section underneath the photo */}
      <div className="p-3 space-y-2 bg-black/25">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-white/55" />
            <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-widest text-white/60">
              Live METAR
            </span>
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
          <div className="flex items-center gap-1">
            {metar?.raw && (
              <button
                type="button"
                onClick={handleCopyMetar}
                className="p-1 rounded-md hover:bg-white/[0.10] text-white/45 hover:text-white transition-colors"
                title="Copy METAR"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            )}
            <button
              type="button"
              onClick={handleRefreshMetar}
              disabled={metarRefreshing}
              className="p-1 rounded-md hover:bg-white/[0.10] text-white/45 hover:text-white disabled:opacity-40 transition-colors"
              title="Refresh live METAR"
            >
              <RefreshCw className={`w-3 h-3 ${metarRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {metarLoading ? (
          <div className="space-y-1.5 py-1">
            <div className="h-2.5 w-full rounded bg-white/[0.08] animate-pulse" />
            <div className="h-2.5 w-3/4 rounded bg-white/[0.06] animate-pulse" />
          </div>
        ) : metar?.raw ? (
          <>
            <div className="rounded-xl bg-black/45 border border-white/[0.07] px-2.5 py-2 font-mono-tech text-[10.5px] leading-relaxed text-white/90 break-words select-text">
              {metar.raw}
            </div>
            {(metar.wind || metar.tempDew || metar.qnh) && (
              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <div className="text-[8.5px] uppercase tracking-wider text-white/40">Wind</div>
                  <div className="font-mono-tech text-[10px] text-white/85 tabular-nums truncate">
                    {metar.wind || '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <div className="text-[8.5px] uppercase tracking-wider text-white/40">T / Td</div>
                  <div className="font-mono-tech text-[10px] text-white/85 tabular-nums truncate">
                    {metar.tempDew || '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2 py-1">
                  <div className="text-[8.5px] uppercase tracking-wider text-white/40">QNH</div>
                  <div className="font-mono-tech text-[10px] text-white/85 tabular-nums truncate">
                    {metar.qnh || '—'}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-xl bg-black/35 border border-white/[0.06] px-2.5 py-2 text-[11px] text-white/45">
            Live METAR unavailable for {airport.icao}.
          </div>
        )}
      </div>
    </div>
  );
}
