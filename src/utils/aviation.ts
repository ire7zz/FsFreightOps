import {
  CARGO_HUBS,
  CARGO_MANIFEST_TYPES,
  HAUL_CATEGORIES,
  PILOT_RANKS,
  SIMBRIEF_API_CONFIG,
} from '../data/efbData';
import type {
  Aircraft,
  Airport,
  CargoFlight,
  CargoManifest,
  Carrier,
  HaulId,
  LandingAdjustment,
  PayoutBreakdown,
  PilotRankInfo,
  WeightUnit,
} from '../types/efb';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const KG_TO_LBS = 2.20462;

interface TopoGeometry {
  type: 'Polygon' | 'MultiPolygon' | string;
  arcs?: number[][] | number[][][];
}

interface WorldAtlasTopo {
  arcs?: number[][][];
  transform?: {
    scale?: [number, number];
    translate?: [number, number];
  };
  objects?: {
    countries?: {
      geometries?: TopoGeometry[];
    };
  };
}

export function decodeWorldAtlasTopoJSON(topo: WorldAtlasTopo): [number, number][][] | null {
  if (!topo || !Array.isArray(topo.arcs) || !topo.objects?.countries?.geometries) return null;
  const scale = topo.transform?.scale || [1, 1];
  const translate = topo.transform?.translate || [0, 0];

  const decodedArcs = topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]] as [number, number];
    });
  });

  const stitchRing = (arcIndices: number[]): [number, number][] => {
    const coords: [number, number][] = [];
    for (const idx of arcIndices) {
      const arc = idx < 0 ? [...(decodedArcs[~idx] || [])].reverse() : decodedArcs[idx];
      if (!arc) continue;
      for (let i = coords.length > 0 ? 1 : 0; i < arc.length; i++) {
        coords.push(arc[i]);
      }
    }
    return coords;
  };

  const polygons: [number, number][][] = [];
  for (const geom of topo.objects.countries.geometries) {
    if (geom.type === 'Polygon' && Array.isArray(geom.arcs)) {
      const firstRing = geom.arcs[0];
      if (Array.isArray(firstRing) && typeof firstRing[0] === 'number') {
        const ring = stitchRing(firstRing as number[]);
        if (ring.length >= 3) polygons.push(ring);
      }
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.arcs)) {
      for (const polyArcs of geom.arcs as number[][][]) {
        if (Array.isArray(polyArcs) && Array.isArray(polyArcs[0])) {
          const ring = stitchRing(polyArcs[0]);
          if (ring.length >= 3) polygons.push(ring);
        }
      }
    }
  }
  return polygons.length > 20 ? polygons : null;
}

export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065;
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function initialBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const phi1 = lat1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return (Math.round(Math.atan2(y, x) * RAD2DEG) + 360) % 360;
}

export function interpolateGreatCircle(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  t: number
): { lat: number; lon: number } {
  const p1 = lat1 * DEG2RAD;
  const l1 = lon1 * DEG2RAD;
  const p2 = lat2 * DEG2RAD;
  const l2 = lon2 * DEG2RAD;

  const x1 = Math.cos(p1) * Math.cos(l1);
  const y1 = Math.cos(p1) * Math.sin(l1);
  const z1 = Math.sin(p1);

  const x2 = Math.cos(p2) * Math.cos(l2);
  const y2 = Math.cos(p2) * Math.sin(l2);
  const z2 = Math.sin(p2);

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  if (omega < 0.0001) return { lat: lat1, lon: lon1 };
  const sinOmega = Math.sin(omega);
  const a = Math.sin((1 - t) * omega) / sinOmega;
  const b = Math.sin(t * omega) / sinOmega;

  const x = a * x1 + b * x2;
  const y = a * y1 + b * y2;
  const z = a * z1 + b * z2;

  return {
    lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * RAD2DEG,
    lon: Math.atan2(y, x) * RAD2DEG,
  };
}

export function calculateRouteProgress(
  origin: Airport,
  destination: Airport,
  lat: number,
  lon: number
): { pct: number; remainingNm: number; distanceFlownNm: number } {
  const totalNm = Math.max(1, haversineNm(origin.lat, origin.lon, destination.lat, destination.lon));
  const remainingNm = haversineNm(lat, lon, destination.lat, destination.lon);
  const distanceFlownNm = Math.max(0, totalNm - remainingNm);
  const pct = Math.max(0, Math.min(100, Math.round((distanceFlownNm / totalNm) * 100)));
  return { pct, remainingNm, distanceFlownNm };
}

export function formatBlockTime(hours: number): string {
  const totalMin = Math.round((Number(hours) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}

export function formatEtaUtc(blockHours: number, fromDate: Date = new Date()): string {
  const eta = new Date(fromDate.getTime() + Math.max(0, blockHours) * 3600 * 1000);
  const hh = String(eta.getUTCHours()).padStart(2, '0');
  const mm = String(eta.getUTCMinutes()).padStart(2, '0');
  const dayDelta =
    Date.UTC(eta.getUTCFullYear(), eta.getUTCMonth(), eta.getUTCDate()) -
    Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate());
  return dayDelta > 0 ? `${hh}:${mm}Z +1` : `${hh}:${mm}Z`;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  const base = Number(kg) || 0;
  const val = unit === 'LBS' ? Math.round(base * KG_TO_LBS) : Math.round(base);
  return `${val.toLocaleString()} ${unit}`;
}

export function formatCoord(lat: number, lon: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lon).toFixed(2)}°${ew}`;
}

export function formatUsd(amount: number): string {
  const num = Number(amount) || 0;
  const sign = num < 0 ? '-' : '';
  return `${sign}$${Math.round(Math.abs(num)).toLocaleString()}`;
}

export function calculateFlightPayout(
  distanceNm: number,
  payloadKg: number,
  manifest?: CargoManifest
): PayoutBreakdown {
  const base = 2400;
  const distance = Math.round((Number(distanceNm) || 0) * 2.85);
  const payload = Math.round((Number(payloadKg) || 0) * 0.14);
  const special = manifest?.notoc
    ? 4500
    : manifest?.code === 'VAL' || manifest?.code === 'AOG'
    ? 2200
    : 0;
  const total = Math.round((base + distance + payload + special) / 50) * 50;
  return { base, distance, payload, special, total };
}

export function calculateLandingAdjustment(
  basePayout: number,
  rawFpm: string | number
): LandingAdjustment {
  const parsed = typeof rawFpm === 'number' ? rawFpm : parseInt(rawFpm, 10);
  const fpm = -Math.abs(Number.isFinite(parsed) && parsed !== 0 ? parsed : 145);
  let pct = 0;
  let label = 'Firm Touchdown (0%)';
  let tone: LandingAdjustment['tone'] = 'amber';

  if (fpm >= -140) {
    pct = 0.15;
    label = 'Butter Touchdown Bonus (+15%)';
    tone = 'emerald';
  } else if (fpm >= -240) {
    pct = 0.05;
    label = 'On-Target Touchdown Bonus (+5%)';
    tone = 'emerald';
  } else if (fpm >= -360) {
    pct = 0;
    label = 'Firm Touchdown (0%)';
    tone = 'amber';
  } else {
    pct = -0.15;
    label = 'Hard Landing Inspection Deduction (-15%)';
    tone = 'rose';
  }

  const delta = Math.round((basePayout * pct) / 10) * 10;
  const finalPayout = Math.max(0, Math.round(basePayout + delta));
  return { fpm, pct, delta, finalPayout, label, tone };
}

export function getPilotRank(totalHours: number): PilotRankInfo {
  for (let i = PILOT_RANKS.length - 1; i >= 0; i--) {
    if (totalHours >= PILOT_RANKS[i].minHours) {
      const current = PILOT_RANKS[i];
      const next = PILOT_RANKS[i + 1] || null;
      const pct = next
        ? Math.min(
            100,
            Math.max(0, ((totalHours - current.minHours) / (next.minHours - current.minHours)) * 100)
          )
        : 100;
      const hoursToNext = next ? Math.max(0, next.minHours - totalHours) : 0;
      return { current, next, pct, hoursToNext };
    }
  }
  return { current: PILOT_RANKS[0], next: PILOT_RANKS[1], pct: 0, hoursToNext: 25 };
}

export function computeCruiseFl(dist: number, originLon: number, destLon: number, ceilingFl: number): number {
  const eastbound = ((destLon - originLon + 540) % 360) - 180 >= 0;
  const baseFl = dist < 900 ? 310 : dist < 2400 ? 350 : 370;
  return Math.min(
    ceilingFl - 20,
    eastbound ? (baseFl % 20 === 10 ? baseFl : baseFl + 10) : baseFl % 20 === 0 ? baseFl : baseFl + 10
  );
}

export function generateCargoFlight(
  carrier: Carrier,
  aircraft: Aircraft,
  haulId: HaulId,
  prevSignature = ''
): CargoFlight {
  const haul = HAUL_CATEGORIES.find((h) => h.id === haulId) || HAUL_CATEGORIES[2];
  const hubSet = new Set(carrier.hubs);

  const pairs: { orig: Airport; dest: Airport; dist: number; weight: number }[] = [];
  for (let i = 0; i < CARGO_HUBS.length; i++) {
    for (let j = 0; j < CARGO_HUBS.length; j++) {
      if (i === j) continue;
      const orig = CARGO_HUBS[i];
      const dest = CARGO_HUBS[j];
      const dist = haversineNm(orig.lat, orig.lon, dest.lat, dest.lon);
      if (dist >= haul.minNm && dist <= haul.maxNm) {
        const isHubPair = hubSet.has(orig.icao) || hubSet.has(dest.icao);
        const isDualHub = hubSet.has(orig.icao) && hubSet.has(dest.icao);
        pairs.push({ orig, dest, dist, weight: isDualHub ? 8 : isHubPair ? 4 : 1 });
      }
    }
  }

  let pool = pairs.filter((p) => `${p.orig.icao}-${p.dest.icao}` !== prevSignature);
  if (pool.length === 0) pool = pairs;

  if (pool.length === 0) {
    const orig = CARGO_HUBS.find((h) => h.icao === carrier.hubs[0]) || CARGO_HUBS[0];
    const dest = CARGO_HUBS.find((h) => h.icao === carrier.hubs[1]) || CARGO_HUBS[1];
    pool = [{ orig, dest, dist: haversineNm(orig.lat, orig.lon, dest.lat, dest.lon), weight: 1 }];
  }

  const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * totalWeight;
  let picked = pool[0];
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) {
      picked = item;
      break;
    }
  }

  const manifest = CARGO_MANIFEST_TYPES[Math.floor(Math.random() * CARGO_MANIFEST_TYPES.length)];
  const loadFactor =
    manifest.minLoadPct + Math.random() * (manifest.maxLoadPct - manifest.minLoadPct);
  const payloadKg = Math.round((aircraft.maxPayloadKg * loadFactor) / 100) * 100;
  const palletsLoaded = Math.max(
    4,
    Math.min(aircraft.mainDeckPallets, Math.round(aircraft.mainDeckPallets * loadFactor))
  );
  const blockHours = Number((picked.dist / aircraft.cruiseTasKt + 0.45).toFixed(2));
  const blockFuelKg = Math.round((blockHours * aircraft.fuelBurnKgHr + 6200) / 100) * 100;
  const payoutBreakdown = calculateFlightPayout(picked.dist, payloadKg, manifest);
  const cruiseFl = computeCruiseFl(picked.dist, picked.orig.lon, picked.dest.lon, aircraft.ceilingFl);

  const flightNum = Math.floor(1000 + Math.random() * 8900);
  const callsign = `${carrier.callsignPrefix}${flightNum}`;
  const tailSuffix = String.fromCharCode(65 + Math.floor(Math.random() * 20));
  const registration = `${carrier.regPrefix}${tailSuffix}`;
  const releaseRef = `OFR-${carrier.id}-${Math.floor(10000 + Math.random() * 89999)}`;

  const windNote =
    picked.dist > 3000
      ? `Upper-level jetstream core near FL${cruiseFl} (+35kt component). Step-climb FL${Math.min(
          aircraft.ceilingFl - 10,
          cruiseFl + 20
        )} planned after burn-off.`
      : `Routine regional routing via ${picked.orig.icao} SID to ${picked.dest.icao} STAR. Expect standard radar vectors for arrival.`;

  const rampNote = `Cargo doors close T-15m prior to ETD. ${manifest.handling}`;

  return {
    id: `${callsign}-${Date.now()}`,
    releaseRef,
    callsign,
    flightNumber: String(flightNum),
    registration,
    carrierId: carrier.id,
    aircraftId: aircraft.id,
    origin: picked.orig,
    destination: picked.dest,
    distanceNm: picked.dist,
    blockHours,
    cruiseFl,
    cruiseMach: aircraft.cruiseMach,
    payloadKg,
    blockFuelKg,
    loadPct: Math.round(loadFactor * 100),
    palletsLoaded,
    maxPallets: aircraft.mainDeckPallets,
    manifest,
    estimatedPayoutUsd: payoutBreakdown.total,
    payoutBreakdown,
    rangeWarning: picked.dist > aircraft.maxRangeNm,
    dispatcherRemarks: `${windNote} ${rampNote}`,
    generatedAtUtc: new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z',
    isCustom: false,
  };
}

export function createCustomCargoFlight({
  carrier,
  aircraft,
  origin,
  destination,
  manifest,
  loadPct = 75,
  customCallsign = '',
}: {
  carrier: Carrier;
  aircraft: Aircraft;
  origin: Airport;
  destination: Airport;
  manifest: CargoManifest;
  loadPct?: number;
  customCallsign?: string;
}): CargoFlight {
  const dist = Math.max(25, haversineNm(origin.lat, origin.lon, destination.lat, destination.lon));
  const loadFactor = Math.max(0.25, Math.min(1, loadPct / 100));
  const payloadKg = Math.round((aircraft.maxPayloadKg * loadFactor) / 100) * 100;
  const palletsLoaded = Math.max(
    2,
    Math.min(aircraft.mainDeckPallets, Math.round(aircraft.mainDeckPallets * loadFactor))
  );
  const blockHours = Number((dist / aircraft.cruiseTasKt + 0.45).toFixed(2));
  const blockFuelKg = Math.round((blockHours * aircraft.fuelBurnKgHr + 6200) / 100) * 100;
  const payoutBreakdown = calculateFlightPayout(dist, payloadKg, manifest);
  const cruiseFl = computeCruiseFl(dist, origin.lon, destination.lon, aircraft.ceilingFl);

  const cleanCallsign =
    customCallsign.trim().toUpperCase() ||
    `${carrier.callsignPrefix}${Math.floor(1000 + Math.random() * 8900)}`;
  const digitsMatch = cleanCallsign.match(/\d+/);
  const flightNumber = digitsMatch ? digitsMatch[0] : String(Math.floor(1000 + Math.random() * 8900));
  const tailSuffix = String.fromCharCode(65 + Math.floor(Math.random() * 20));
  const registration = `${carrier.regPrefix}${tailSuffix}`;
  const releaseRef = `OFR-${carrier.id}-${Math.floor(10000 + Math.random() * 89999)}`;

  return {
    id: `${cleanCallsign}-${Date.now()}`,
    releaseRef,
    callsign: cleanCallsign,
    flightNumber,
    registration,
    carrierId: carrier.id,
    aircraftId: aircraft.id,
    origin,
    destination,
    distanceNm: dist,
    blockHours,
    cruiseFl,
    cruiseMach: aircraft.cruiseMach,
    payloadKg,
    blockFuelKg,
    loadPct: Math.round(loadFactor * 100),
    palletsLoaded,
    maxPallets: aircraft.mainDeckPallets,
    manifest,
    estimatedPayoutUsd: payoutBreakdown.total,
    payoutBreakdown,
    rangeWarning: dist > aircraft.maxRangeNm,
    dispatcherRemarks: `Custom charter sector ${origin.icao} to ${destination.icao} dispatched by Captain. ${manifest.handling}`,
    generatedAtUtc: new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z',
    isCustom: true,
  };
}

export function buildSimBriefUrl(
  flight: CargoFlight,
  carrier: Carrier,
  aircraft: Aircraft,
  pilotId: string
): string {
  const params = new URLSearchParams({
    airline: carrier.callsignPrefix,
    fltnum: flight.flightNumber,
    orig: flight.origin.icao,
    dest: flight.destination.icao,
    type: aircraft.icao,
    units: SIMBRIEF_API_CONFIG.defaultUnits,
    cargo: (flight.payloadKg / 1000).toFixed(1),
    reg: flight.registration,
  });
  if (pilotId) params.set('userid', pilotId);
  return `${SIMBRIEF_API_CONFIG.dispatchBaseUrl}?${params.toString()}`;
}
