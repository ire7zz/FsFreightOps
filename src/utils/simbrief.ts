export interface OfpWaypoint {
  ident: string;
  lat: number;
  lon: number;
  altFt?: number;
  type?: string;
}

export interface SimBriefOfp {
  fetchedAt: number;
  generatedAtIso?: string;
  airac?: string;
  units: 'KG' | 'LBS';
  callsign: string;
  aircraftIcao: string;
  originIcao: string;
  originRwy?: string;
  destIcao: string;
  destRwy?: string;
  alternateIcao?: string;
  route: string;
  routeWithRunways?: string;
  sid?: string;
  star?: string;
  cruiseFl?: number;
  costIndex?: string;
  avgWind?: string;
  distanceNm?: number;
  eteSec?: number;
  blockFuelKg?: number;
  zfwKg?: number;
  towKg?: number;
  payloadKg?: number;
  waypoints: OfpWaypoint[];
  remarks?: string;
}

const LBS_TO_KG = 0.45359237;

function str(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return '';
}

function num(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Number(val.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function toKg(val: unknown, isLbs: boolean): number | undefined {
  const n = num(val);
  if (n === undefined) return undefined;
  return Math.round(isLbs ? n * LBS_TO_KG : n);
}

export async function fetchSimBriefOfp(pilotIdOrUsername: string): Promise<SimBriefOfp> {
  const trimmed = pilotIdOrUsername.trim();
  if (!trimmed) {
    throw new Error('Add your SimBrief Pilot ID in Settings first.');
  }

  const param = /^\d+$/.test(trimmed)
    ? `userid=${encodeURIComponent(trimmed)}`
    : `username=${encodeURIComponent(trimmed)}`;

  const res = await fetch(`https://www.simbrief.com/api/xml.fetcher.php?json=1&${param}`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`SimBrief returned HTTP ${res.status}. Check your Pilot ID in Settings.`);
  }

  const data = (await res.json()) as Record<string, any>;
  const status = str(data?.fetch?.status);
  if (status && status.toLowerCase() !== 'success') {
    throw new Error(status);
  }

  const originIcao = str(data?.origin?.icao_code).toUpperCase();
  const destIcao = str(data?.destination?.icao_code).toUpperCase();
  if (!originIcao || !destIcao) {
    throw new Error('No generated OFP found for this SimBrief account.');
  }

  const isLbs = str(data?.params?.units).toLowerCase() === 'lbs';
  const genTime = num(data?.params?.time_generated);
  const cruiseAltRaw = num(data?.general?.initial_altitude);
  const avgWindDir = str(data?.general?.avg_wind_dir);
  const avgWindSpd = str(data?.general?.avg_wind_spd);
  const avgWind = avgWindDir && avgWindSpd ? `${avgWindDir.padStart(3, '0')}/${avgWindSpd}KT` : undefined;

  // SimBrief navlog.fix may be an array or single object
  const rawFixes = data?.navlog?.fix;
  const fixList: any[] = Array.isArray(rawFixes) ? rawFixes : rawFixes ? [rawFixes] : [];
  const waypoints: OfpWaypoint[] = [];

  for (const fx of fixList) {
    const ident = str(fx?.ident).toUpperCase();
    const lat = num(fx?.pos_lat);
    const lon = num(fx?.pos_long);
    if (!ident || lat === undefined || lon === undefined) continue;
    waypoints.push({
      ident,
      lat,
      lon,
      altFt: num(fx?.altitude_feet),
      type: str(fx?.type) || undefined,
    });
  }

  // Ensure origin & destination anchor the waypoint line cleanly
  const originLat = num(data?.origin?.pos_lat);
  const originLon = num(data?.origin?.pos_long);
  const destLat = num(data?.destination?.pos_lat);
  const destLon = num(data?.destination?.pos_long);

  if (
    originLat !== undefined &&
    originLon !== undefined &&
    (waypoints.length === 0 || waypoints[0].ident !== originIcao)
  ) {
    waypoints.unshift({ ident: originIcao, lat: originLat, lon: originLon });
  }
  if (
    destLat !== undefined &&
    destLon !== undefined &&
    (waypoints.length === 0 || waypoints[waypoints.length - 1].ident !== destIcao)
  ) {
    waypoints.push({ ident: destIcao, lat: destLat, lon: destLon });
  }

  const alternateObj = Array.isArray(data?.alternate) ? data.alternate[0] : data?.alternate;
  const alternateIcao = str(alternateObj?.icao_code).toUpperCase() || undefined;
  const icaoAirline = str(data?.general?.icao_airline).toUpperCase();
  const flightNum = str(data?.general?.flight_number);
  const callsign =
    str(data?.atc?.callsign).toUpperCase() ||
    `${icaoAirline}${flightNum}`.toUpperCase() ||
    'N/A';

  return {
    fetchedAt: Date.now(),
    generatedAtIso: genTime ? new Date(genTime * 1000).toISOString() : undefined,
    airac: str(data?.params?.airac) || undefined,
    units: isLbs ? 'LBS' : 'KG',
    callsign,
    aircraftIcao: str(data?.aircraft?.icaocode).toUpperCase() || '—',
    originIcao,
    originRwy: str(data?.origin?.plan_rwy) || undefined,
    destIcao,
    destRwy: str(data?.destination?.plan_rwy) || undefined,
    alternateIcao,
    route: str(data?.general?.route),
    routeWithRunways: str(data?.general?.route_ifps) || undefined,
    sid: str(data?.general?.sid_ident) || undefined,
    star: str(data?.general?.star_ident) || undefined,
    cruiseFl: cruiseAltRaw ? Math.round(cruiseAltRaw / 100) : undefined,
    costIndex: str(data?.general?.costindex) || undefined,
    avgWind,
    distanceNm: num(data?.general?.air_distance) ?? num(data?.general?.route_distance),
    eteSec: num(data?.times?.est_time_enroute),
    blockFuelKg: toKg(data?.fuel?.plan_ramp, isLbs),
    zfwKg: toKg(data?.weights?.est_zfw, isLbs),
    towKg: toKg(data?.weights?.est_tow, isLbs),
    payloadKg: toKg(data?.weights?.payload, isLbs),
    waypoints,
    remarks: str(data?.general?.dx_rmk) !== 'NONE' ? str(data?.general?.dx_rmk) : undefined,
  };
}
