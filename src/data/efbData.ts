import type {
  Aircraft,
  Airport,
  CargoManifest,
  Carrier,
  HaulCategory,
  LogEntry,
  PilotRank,
} from '../types/efb';

export const SIMBRIEF_API_CONFIG = {
  apiKey: '',
  dispatchBaseUrl: 'https://dispatch.simbrief.com/options/custom',
  ofpJsonEndpoint: 'https://www.simbrief.com/api/xml.fetcher.php?json=1',
  defaultUnits: 'KGS',
  defaultAirac: '2612',
};

export const SIMCONNECT_BRIDGE_PY = `"""
FS Freight Ops — MSFS 2024 Simlink WebSocket Bridge (fs_freightops_simlink.py)
Requires: pip install SimConnect websockets
Run while MSFS 2024 is active, then click Connect in FS Freight Ops Settings.
"""
import asyncio
import json
import math
import websockets
from SimConnect import SimConnect, AircraftRequests

HOST = "localhost"
PORT = 8765

async def telemetry_server(websocket):
    print(f"[FSFreightOps Simlink] Browser EFB connected from {websocket.remote_address}")
    try:
        sm = SimConnect()
        aq = AircraftRequests(sm, _time=200)
        print("[FSFreightOps Simlink] Connected to MSFS 2024 SimConnect.")
    except Exception as exc:
        await websocket.send(json.dumps({"error": f"SimConnect unavailable: {exc}"}))
        return

    try:
        while True:
            lat = aq.get("PLANE_LATITUDE") or 0.0
            lon = aq.get("PLANE_LONGITUDE") or 0.0
            alt = aq.get("INDICATED_ALTITUDE") or 0.0
            gs = aq.get("GROUND_VELOCITY") or 0.0
            hdg = aq.get("PLANE_HEADING_DEGREES_TRUE") or 0.0
            vs = (aq.get("VERTICAL_SPEED") or 0.0) * 60.0
            on_ground = bool(aq.get("SIM_ON_GROUND"))
            parking_brake = bool(aq.get("BRAKE_PARKING_INDICATOR"))

            payload = {
                "lat": round(float(lat), 5),
                "lon": round(float(lon), 5),
                "alt": round(float(alt)),
                "gs": round(float(gs)),
                "hdg": round(math.degrees(float(hdg)) % 360) if hdg <= 6.3 else round(float(hdg) % 360),
                "vs": round(float(vs)),
                "onGround": on_ground,
                "parkingBrake": parking_brake,
            }
            await websocket.send(json.dumps(payload))
            await asyncio.sleep(0.25)
    except websockets.exceptions.ConnectionClosed:
        print("[FSFreightOps Simlink] Browser EFB disconnected.")

async def main():
    print(f"[FSFreightOps Simlink] Listening on ws://{HOST}:{PORT} ...")
    async with websockets.serve(telemetry_server, HOST, PORT):
        await asyncio.Future()

if __name__ == "__main__":
    asyncio.run(main())
`;

export const CARRIERS: Carrier[] = [
  {
    id: 'UAE',
    name: 'Emirates SkyCargo',
    callsignPrefix: 'UAE',
    radioCallsign: 'EMIRATES',
    hq: 'Dubai World Central',
    regionTag: 'الإمارات للشحن الجوي',
    regPrefix: 'A6-EF',
    hubs: ['OMDW', 'OMDB', 'EHAM', 'VHHH'],
    theme: {
      accent: '#E11D2E',
      accentText: '#FF6B78',
      accentSecondary: '#D4A843',
      accentFg: '#FFFFFF',
      accentMuted: 'rgba(225, 29, 46, 0.24)',
      orb1: 'rgba(225, 29, 46, 0.24)',
      orb2: 'rgba(212, 168, 67, 0.16)',
      orb3: 'rgba(130, 18, 28, 0.20)',
      globeRim: 'rgba(225, 29, 46, 0.42)',
      routeGlow: 'rgba(225, 29, 46, 0.55)',
    },
  },
  {
    id: 'BCS',
    name: 'DHL Aviation',
    callsignPrefix: 'BCS',
    radioCallsign: 'POSTMAN',
    hq: 'Leipzig / Halle Hub',
    regionTag: 'LEIPZIG NIGHT HUB',
    regPrefix: 'D-AAL',
    hubs: ['EDDP', 'EGNX', 'VHHH', 'KCVG'],
    theme: {
      accent: '#FFCC00',
      accentText: '#FFD633',
      accentSecondary: '#D40511',
      accentFg: '#111318',
      accentMuted: 'rgba(255, 204, 0, 0.22)',
      orb1: 'rgba(255, 204, 0, 0.18)',
      orb2: 'rgba(212, 5, 17, 0.18)',
      orb3: 'rgba(180, 130, 0, 0.14)',
      globeRim: 'rgba(255, 204, 0, 0.36)',
      routeGlow: 'rgba(255, 204, 0, 0.50)',
    },
  },
  {
    id: 'QTR',
    name: 'Qatar Airways Cargo',
    callsignPrefix: 'QTR',
    radioCallsign: 'QATARI',
    hq: 'Hamad Int’l, Doha',
    regionTag: 'الخطوط الجوية القطرية',
    regPrefix: 'A7-BF',
    hubs: ['OTHH', 'ELLX', 'VHHH', 'EHAM'],
    theme: {
      accent: '#9E1B4F',
      accentText: '#F06A9B',
      accentSecondary: '#E5C687',
      accentFg: '#FFFFFF',
      accentMuted: 'rgba(158, 27, 79, 0.28)',
      orb1: 'rgba(158, 27, 79, 0.28)',
      orb2: 'rgba(229, 198, 135, 0.14)',
      orb3: 'rgba(92, 6, 50, 0.24)',
      globeRim: 'rgba(185, 42, 98, 0.44)',
      routeGlow: 'rgba(196, 54, 108, 0.58)',
    },
  },
  {
    id: 'UPS',
    name: 'UPS Airlines',
    callsignPrefix: 'UPS',
    radioCallsign: 'UPS',
    hq: 'Worldport, Louisville',
    regionTag: 'WORLDPORT OPS',
    regPrefix: 'N61',
    hubs: ['KSDF', 'PANC', 'EDDK', 'VHHH'],
    theme: {
      accent: '#FFB500',
      accentText: '#FFC633',
      accentSecondary: '#8B5A2B',
      accentFg: '#111318',
      accentMuted: 'rgba(255, 181, 0, 0.22)',
      orb1: 'rgba(255, 181, 0, 0.18)',
      orb2: 'rgba(139, 90, 43, 0.22)',
      orb3: 'rgba(92, 56, 24, 0.20)',
      globeRim: 'rgba(255, 181, 0, 0.36)',
      routeGlow: 'rgba(255, 181, 0, 0.50)',
    },
  },
  {
    id: 'FDX',
    name: 'FedEx Express',
    callsignPrefix: 'FDX',
    radioCallsign: 'FEDEX',
    hq: 'Memphis SuperHub',
    regionTag: 'MEMPHIS SUPERHUB',
    regPrefix: 'N88',
    hubs: ['KMEM', 'PANC', 'LFPG', 'RJAA'],
    theme: {
      accent: '#FF6600',
      accentText: '#FF8A3D',
      accentSecondary: '#7C3AED',
      accentFg: '#FFFFFF',
      accentMuted: 'rgba(255, 102, 0, 0.24)',
      orb1: 'rgba(124, 58, 237, 0.22)',
      orb2: 'rgba(255, 102, 0, 0.20)',
      orb3: 'rgba(77, 20, 140, 0.22)',
      globeRim: 'rgba(255, 102, 0, 0.40)',
      routeGlow: 'rgba(255, 102, 0, 0.55)',
    },
  },
  {
    id: 'GTI',
    name: 'Atlas Air',
    callsignPrefix: 'GTI',
    radioCallsign: 'GIANT',
    hq: 'Anchorage / Miami',
    regionTag: 'GLOBAL CHARTER OPS',
    regPrefix: 'N85',
    hubs: ['PANC', 'KMIA', 'RKSI', 'KORD'],
    theme: {
      accent: '#2B8CFF',
      accentText: '#6BB0FF',
      accentSecondary: '#93C5FD',
      accentFg: '#FFFFFF',
      accentMuted: 'rgba(43, 140, 255, 0.24)',
      orb1: 'rgba(0, 93, 170, 0.28)',
      orb2: 'rgba(43, 140, 255, 0.18)',
      orb3: 'rgba(14, 58, 118, 0.24)',
      globeRim: 'rgba(43, 140, 255, 0.42)',
      routeGlow: 'rgba(43, 140, 255, 0.55)',
    },
  },
  {
    id: 'CLX',
    name: 'Cargolux',
    callsignPrefix: 'CLX',
    radioCallsign: 'CARGOLUX',
    hq: 'Luxembourg Findel',
    regionTag: 'FINDEL FREIGHT OPS',
    regPrefix: 'LX-VC',
    hubs: ['ELLX', 'VHHH', 'KORD', 'PANC'],
    theme: {
      accent: '#E03131',
      accentText: '#F87171',
      accentSecondary: '#E2E8F0',
      accentFg: '#FFFFFF',
      accentMuted: 'rgba(224, 49, 49, 0.24)',
      orb1: 'rgba(224, 49, 49, 0.22)',
      orb2: 'rgba(148, 163, 184, 0.14)',
      orb3: 'rgba(120, 24, 34, 0.18)',
      globeRim: 'rgba(224, 49, 49, 0.40)',
      routeGlow: 'rgba(224, 49, 49, 0.55)',
    },
  },
];

export const AIRCRAFT_FLEET: Aircraft[] = [
  {
    id: 'B77L',
    name: 'Boeing 777F',
    developer: 'PMDG',
    icao: 'B77L',
    maxRangeNm: 4970,
    maxPayloadKg: 102000,
    cruiseMach: 0.84,
    cruiseTasKt: 485,
    ceilingFl: 431,
    fuelBurnKgHr: 7400,
    mainDeckPallets: 27,
  },
  {
    id: 'A332',
    name: 'Airbus A330-200F / P2F',
    developer: 'iniBuilds',
    icao: 'A332',
    maxRangeNm: 4000,
    maxPayloadKg: 65000,
    cruiseMach: 0.82,
    cruiseTasKt: 470,
    ceilingFl: 410,
    fuelBurnKgHr: 5600,
    mainDeckPallets: 22,
  },
  {
    id: 'A306',
    name: 'Airbus A300-600RF',
    developer: 'iniBuilds',
    icao: 'A306',
    maxRangeNm: 2650,
    maxPayloadKg: 48000,
    cruiseMach: 0.79,
    cruiseTasKt: 455,
    ceilingFl: 400,
    fuelBurnKgHr: 4900,
    mainDeckPallets: 15,
  },
  {
    id: 'B748',
    name: 'Boeing 747-8F',
    developer: 'Working Title',
    icao: 'B748',
    maxRangeNm: 4475,
    maxPayloadKg: 137700,
    cruiseMach: 0.85,
    cruiseTasKt: 495,
    ceilingFl: 431,
    fuelBurnKgHr: 10400,
    mainDeckPallets: 34,
  },
  {
    id: 'MD11',
    name: 'McDonnell Douglas MD-11F',
    developer: 'TFDi',
    icao: 'MD11',
    maxRangeNm: 3950,
    maxPayloadKg: 91670,
    cruiseMach: 0.82,
    cruiseTasKt: 476,
    ceilingFl: 430,
    fuelBurnKgHr: 8200,
    mainDeckPallets: 26,
  },
];

export const HAUL_CATEGORIES: HaulCategory[] = [
  { id: 'short', label: 'Short', rangeLabel: '< 1.2k NM', minNm: 180, maxNm: 1200 },
  { id: 'medium', label: 'Medium', rangeLabel: '1.2k–3k NM', minNm: 1200, maxNm: 3000 },
  { id: 'long', label: 'Long', rangeLabel: '3k–5.5k NM', minNm: 3000, maxNm: 5500 },
  { id: 'ultra', label: 'Ultra Long', rangeLabel: '5.5k+ NM', minNm: 5500, maxNm: 9800 },
];

export const CARGO_HUBS: Airport[] = [
  { icao: 'EDDP', iata: 'LEJ', name: 'Leipzig/Halle', city: 'Leipzig, Germany', lat: 51.4239, lon: 12.2364, region: 'EU' },
  { icao: 'EGNX', iata: 'EMA', name: 'East Midlands', city: 'Nottingham, UK', lat: 52.8311, lon: -1.3281, region: 'EU' },
  { icao: 'EDDF', iata: 'FRA', name: 'Frankfurt Main', city: 'Frankfurt, Germany', lat: 50.0379, lon: 8.5622, region: 'EU' },
  { icao: 'EDDK', iata: 'CGN', name: 'Cologne Bonn', city: 'Cologne, Germany', lat: 50.8659, lon: 7.1427, region: 'EU' },
  { icao: 'ELLX', iata: 'LUX', name: 'Luxembourg Findel', city: 'Luxembourg', lat: 49.6233, lon: 6.2044, region: 'EU' },
  { icao: 'EHAM', iata: 'AMS', name: 'Amsterdam Schiphol', city: 'Amsterdam, NL', lat: 52.3105, lon: 4.7683, region: 'EU' },
  { icao: 'LFPG', iata: 'CDG', name: 'Paris Charles de Gaulle', city: 'Paris, France', lat: 49.0097, lon: 2.5479, region: 'EU' },
  { icao: 'EGLL', iata: 'LHR', name: 'London Heathrow', city: 'London, UK', lat: 51.47, lon: -0.4543, region: 'EU' },
  { icao: 'EBLG', iata: 'LGG', name: 'Liège Cargo', city: 'Liège, Belgium', lat: 50.6374, lon: 5.4432, region: 'EU' },
  { icao: 'LIMC', iata: 'MXP', name: 'Milan Malpensa', city: 'Milan, Italy', lat: 45.6301, lon: 8.7255, region: 'EU' },
  { icao: 'OMDW', iata: 'DWC', name: 'Al Maktoum Int’l', city: 'Dubai, UAE', lat: 24.8964, lon: 55.1614, region: 'ME' },
  { icao: 'OMDB', iata: 'DXB', name: 'Dubai Int’l', city: 'Dubai, UAE', lat: 25.2532, lon: 55.3657, region: 'ME' },
  { icao: 'OTHH', iata: 'DOH', name: 'Hamad Int’l', city: 'Doha, Qatar', lat: 25.2731, lon: 51.6081, region: 'ME' },
  { icao: 'OBBI', iata: 'BAH', name: 'Bahrain Int’l', city: 'Manama, Bahrain', lat: 26.2708, lon: 50.6336, region: 'ME' },
  { icao: 'VHHH', iata: 'HKG', name: 'Hong Kong Int’l', city: 'Hong Kong', lat: 22.308, lon: 113.9185, region: 'APAC' },
  { icao: 'RJAA', iata: 'NRT', name: 'Tokyo Narita', city: 'Tokyo, Japan', lat: 35.772, lon: 140.3929, region: 'APAC' },
  { icao: 'RKSI', iata: 'ICN', name: 'Incheon Int’l', city: 'Seoul, South Korea', lat: 37.4602, lon: 126.4407, region: 'APAC' },
  { icao: 'ZSPD', iata: 'PVG', name: 'Shanghai Pudong', city: 'Shanghai, China', lat: 31.1443, lon: 121.8083, region: 'APAC' },
  { icao: 'WSSS', iata: 'SIN', name: 'Singapore Changi', city: 'Singapore', lat: 1.3644, lon: 103.9915, region: 'APAC' },
  { icao: 'RCTP', iata: 'TPE', name: 'Taiwan Taoyuan', city: 'Taipei, Taiwan', lat: 25.0797, lon: 121.2342, region: 'APAC' },
  { icao: 'KMEM', iata: 'MEM', name: 'Memphis Int’l', city: 'Memphis, USA', lat: 35.0424, lon: -89.9767, region: 'NA' },
  { icao: 'KSDF', iata: 'SDF', name: 'Louisville Muhammad Ali', city: 'Louisville, USA', lat: 38.1741, lon: -85.7365, region: 'NA' },
  { icao: 'PANC', iata: 'ANC', name: 'Ted Stevens Anchorage', city: 'Anchorage, USA', lat: 61.1743, lon: -149.9962, region: 'NA' },
  { icao: 'KORD', iata: 'ORD', name: 'Chicago O’Hare', city: 'Chicago, USA', lat: 41.9742, lon: -87.9073, region: 'NA' },
  { icao: 'KMIA', iata: 'MIA', name: 'Miami Int’l', city: 'Miami, USA', lat: 25.7959, lon: -80.287, region: 'NA' },
  { icao: 'KCVG', iata: 'CVG', name: 'Cincinnati/Northern KY', city: 'Cincinnati, USA', lat: 39.0488, lon: -84.6678, region: 'NA' },
  { icao: 'KLAX', iata: 'LAX', name: 'Los Angeles Int’l', city: 'Los Angeles, USA', lat: 33.9416, lon: -118.4085, region: 'NA' },
  { icao: 'KIAH', iata: 'IAH', name: 'George Bush Intercontinental', city: 'Houston, USA', lat: 29.9902, lon: -95.3368, region: 'NA' },
];

export const EXTENDED_AIRPORTS: Airport[] = [
  { icao: 'VIDP', iata: 'DEL', name: 'Indira Gandhi Int’l', city: 'New Delhi, India', lat: 28.5562, lon: 77.1, region: 'APAC' },
  { icao: 'VABB', iata: 'BOM', name: 'Chhatrapati Shivaji Int’l', city: 'Mumbai, India', lat: 19.0896, lon: 72.8656, region: 'APAC' },
  { icao: 'VOBL', iata: 'BLR', name: 'Kempegowda Int’l', city: 'Bengaluru, India', lat: 13.1986, lon: 77.7066, region: 'APAC' },
  { icao: 'VOMM', iata: 'MAA', name: 'Chennai Int’l', city: 'Chennai, India', lat: 12.9941, lon: 80.1709, region: 'APAC' },
  { icao: 'KJFK', iata: 'JFK', name: 'John F. Kennedy Int’l', city: 'New York, USA', lat: 40.6413, lon: -73.7781, region: 'NA' },
  { icao: 'KATL', iata: 'ATL', name: 'Hartsfield-Jackson Int’l', city: 'Atlanta, USA', lat: 33.6407, lon: -84.4277, region: 'NA' },
  { icao: 'KDFW', iata: 'DFW', name: 'Dallas/Fort Worth Int’l', city: 'Dallas, USA', lat: 32.8998, lon: -97.0403, region: 'NA' },
  { icao: 'KSEA', iata: 'SEA', name: 'Seattle-Tacoma Int’l', city: 'Seattle, USA', lat: 47.4502, lon: -122.3088, region: 'NA' },
  { icao: 'CYYZ', iata: 'YYZ', name: 'Toronto Pearson Int’l', city: 'Toronto, Canada', lat: 43.6777, lon: -79.6248, region: 'NA' },
  { icao: 'CYVR', iata: 'YVR', name: 'Vancouver Int’l', city: 'Vancouver, Canada', lat: 49.1967, lon: -123.1815, region: 'NA' },
  { icao: 'MMMX', iata: 'MEX', name: 'Benito Juárez Int’l', city: 'Mexico City, Mexico', lat: 19.4361, lon: -99.0719, region: 'NA' },
  { icao: 'SBGR', iata: 'GRU', name: 'São Paulo/Guarulhos', city: 'São Paulo, Brazil', lat: -23.4356, lon: -46.4731, region: 'SA' },
  { icao: 'SCEL', iata: 'SCL', name: 'Arturo Merino Benítez', city: 'Santiago, Chile', lat: -33.393, lon: -70.7858, region: 'SA' },
  { icao: 'SKBO', iata: 'BOG', name: 'El Dorado Int’l', city: 'Bogotá, Colombia', lat: 4.7016, lon: -74.1469, region: 'SA' },
  { icao: 'LTFM', iata: 'IST', name: 'Istanbul Airport', city: 'Istanbul, Turkey', lat: 41.2753, lon: 28.7519, region: 'EU' },
  { icao: 'LEMD', iata: 'MAD', name: 'Adolfo Suárez Madrid-Barajas', city: 'Madrid, Spain', lat: 40.4983, lon: -3.5676, region: 'EU' },
  { icao: 'LSZH', iata: 'ZRH', name: 'Zurich Airport', city: 'Zurich, Switzerland', lat: 47.4647, lon: 8.5492, region: 'EU' },
  { icao: 'LOWW', iata: 'VIE', name: 'Vienna Int’l', city: 'Vienna, Austria', lat: 48.1103, lon: 16.5697, region: 'EU' },
  { icao: 'EKCH', iata: 'CPH', name: 'Copenhagen Kastrup', city: 'Copenhagen, Denmark', lat: 55.618, lon: 12.6508, region: 'EU' },
  { icao: 'OERK', iata: 'RUH', name: 'King Khalid Int’l', city: 'Riyadh, Saudi Arabia', lat: 24.9576, lon: 46.6988, region: 'ME' },
  { icao: 'HECA', iata: 'CAI', name: 'Cairo Int’l', city: 'Cairo, Egypt', lat: 30.1219, lon: 31.4056, region: 'AF' },
  { icao: 'FAOR', iata: 'JNB', name: 'O.R. Tambo Int’l', city: 'Johannesburg, South Africa', lat: -26.1392, lon: 28.246, region: 'AF' },
  { icao: 'YSSY', iata: 'SYD', name: 'Sydney Kingsford Smith', city: 'Sydney, Australia', lat: -33.9399, lon: 151.1753, region: 'OC' },
  { icao: 'NZAA', iata: 'AKL', name: 'Auckland Airport', city: 'Auckland, New Zealand', lat: -37.0082, lon: 174.785, region: 'OC' },
  { icao: 'VTBS', iata: 'BKK', name: 'Suvarnabhumi Int’l', city: 'Bangkok, Thailand', lat: 13.69, lon: 100.7501, region: 'APAC' },
];

export const ALL_AIRPORTS: Airport[] = [...CARGO_HUBS, ...EXTENDED_AIRPORTS];

export const CARGO_MANIFEST_TYPES: CargoManifest[] = [
  {
    type: 'Temperature-Controlled Pharma',
    code: 'PIL',
    unCode: 'UN1845',
    notoc: true,
    handling: 'Envirotainer active cooling (+2°C to +8°C). Verify lower-deck forward hold temp prior to pushback.',
    minLoadPct: 0.58,
    maxLoadPct: 0.84,
  },
  {
    type: 'E-Commerce Express Pallets',
    code: 'XPS',
    unCode: null,
    notoc: false,
    handling: 'High-priority sortation ULDs. Strict ramp transfer cutoff T-20m at destination cargo terminal.',
    minLoadPct: 0.72,
    maxLoadPct: 0.94,
  },
  {
    type: 'Lithium-Ion Battery Modules',
    code: 'ELI',
    unCode: 'UN3480',
    notoc: true,
    handling: 'Class 9 Dangerous Goods (Cargo Aircraft Only). Main-deck fire-resistant ULD covers verified.',
    minLoadPct: 0.62,
    maxLoadPct: 0.86,
  },
  {
    type: 'Automotive & AOG Engine Spares',
    code: 'AOG',
    unCode: null,
    notoc: false,
    handling: 'Outsized heavy skids tied down to main-deck center-line locks. CG check verified.',
    minLoadPct: 0.66,
    maxLoadPct: 0.91,
  },
  {
    type: 'Live Equine Charter (Jet Stalls)',
    code: 'AVI',
    unCode: null,
    notoc: true,
    handling: '3x HMA Jet Stalls with 2 grooms aboard. Maintain cabin 16°C–18°C and smooth climb/descent rates.',
    minLoadPct: 0.45,
    maxLoadPct: 0.68,
  },
  {
    type: 'Dry Ice Cold-Chain Biologics',
    code: 'ICE',
    unCode: 'UN1845',
    notoc: true,
    handling: 'Dry Ice sublimation limit checked. Ensure pack ventilation settings match MEL/FCOM limits.',
    minLoadPct: 0.54,
    maxLoadPct: 0.82,
  },
  {
    type: 'Precision Semiconductor Tooling',
    code: 'VAL',
    unCode: null,
    notoc: false,
    handling: 'Shock-monitored air-ride pallets. High-value escort required on arrival apron.',
    minLoadPct: 0.55,
    maxLoadPct: 0.78,
  },
];

export const PILOT_RANKS: PilotRank[] = [
  { tier: 1, title: 'Second Officer', subtitle: 'Junior Freighter FO', minHours: 0, maxHours: 25 },
  { tier: 2, title: 'First Officer', subtitle: 'Line Freighter FO', minHours: 25, maxHours: 75 },
  { tier: 3, title: 'Senior First Officer', subtitle: 'Heavy Widebody FO', minHours: 75, maxHours: 150 },
  { tier: 4, title: 'Line Captain', subtitle: 'Freighter Commander', minHours: 150, maxHours: 350 },
  { tier: 5, title: 'Senior Training Captain', subtitle: 'Type Rating Examiner', minHours: 350, maxHours: 750 },
  { tier: 6, title: 'Chief Fleet Captain', subtitle: 'Director of Flight Ops', minHours: 750, maxHours: Infinity },
];

export const INITIAL_SAMPLE_LOGS: LogEntry[] = [
  {
    id: 'log-init-1',
    date: '2026-12-09',
    carrierId: 'UAE',
    callsign: 'UAE9418',
    origin: 'OMDW',
    destination: 'EHAM',
    aircraft: 'B77L',
    distanceNm: 2796,
    cargoKg: 84200,
    blockHours: 6.4,
    landingRateFpm: -132,
    payoutUsd: 26650,
  },
  {
    id: 'log-init-2',
    date: '2026-12-06',
    carrierId: 'CLX',
    callsign: 'CLX772',
    origin: 'ELLX',
    destination: 'KORD',
    aircraft: 'B748',
    distanceNm: 3824,
    cargoKg: 118400,
    blockHours: 8.6,
    landingRateFpm: -168,
    payoutUsd: 33400,
  },
  {
    id: 'log-init-3',
    date: '2026-12-02',
    carrierId: 'BCS',
    callsign: 'BCS408',
    origin: 'EDDP',
    destination: 'EGNX',
    aircraft: 'A306',
    distanceNm: 496,
    cargoKg: 38900,
    blockHours: 1.5,
    landingRateFpm: -116,
    payoutUsd: 10650,
  },
];

export const WORLD_POLYGONS: [number, number][][] = [
  [
    [-168, 65], [-161, 70], [-140, 70], [-125, 70], [-110, 68], [-95, 62],
    [-80, 62], [-64, 59], [-55, 52], [-60, 45], [-70, 42], [-76, 35],
    [-81, 25], [-83, 30], [-90, 29], [-97, 26], [-96, 19], [-88, 21],
    [-84, 10], [-78, 8], [-85, 11], [-93, 15], [-105, 20], [-110, 24],
    [-117, 32], [-124, 40], [-124, 49], [-136, 58], [-152, 60], [-164, 55], [-168, 65],
  ],
  [[-45, 60], [-36, 65], [-20, 72], [-18, 81], [-42, 83], [-68, 76], [-54, 68], [-45, 60]],
  [
    [-78, 9], [-68, 12], [-60, 8], [-50, 1], [-35, -6], [-38, -14],
    [-42, -23], [-53, -33], [-65, -42], [-68, -54], [-74, -52], [-73, -38],
    [-71, -18], [-81, -5], [-78, 9],
  ],
  [
    [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [10, 58],
    [5, 61], [12, 66], [24, 70], [32, 69], [40, 66], [42, 56], [38, 46],
    [29, 41], [23, 37], [16, 40], [12, 44], [5, 43], [-5, 36], [-9, 37],
  ],
  [[-6, 50], [1, 51], [1, 54], [-2, 58], [-6, 57], [-5, 53], [-6, 50]],
  [
    [-17, 15], [-12, 27], [-6, 35], [10, 37], [25, 32], [33, 31], [43, 12],
    [51, 11], [41, -2], [40, -15], [33, -26], [20, -35], [14, -22], [11, -6],
    [8, 4], [-8, 5], [-17, 15],
  ],
  [[49, -12], [50, -17], [47, -25], [44, -24], [44, -16], [49, -12]],
  [
    [27, 41], [36, 42], [41, 46], [48, 46], [54, 56], [68, 70], [95, 74],
    [135, 71], [170, 66], [162, 56], [142, 54], [135, 44], [129, 35],
    [122, 31], [114, 22], [108, 16], [104, 10], [103, 2], [98, 8],
    [90, 22], [80, 14], [77, 8], [72, 20], [66, 25], [56, 25], [59, 22],
    [50, 15], [43, 13], [35, 29], [36, 36], [27, 41],
  ],
  [[130, 31], [136, 34], [141, 36], [145, 43], [141, 45], [139, 39], [131, 34], [130, 31]],
  [[95, 5], [105, -6], [114, -8], [106, -3], [98, 2], [95, 5]],
  [[109, 1], [117, 6], [118, -3], [111, -3], [109, 1]],
  [
    [114, -22], [122, -17], [131, -12], [142, -11], [153, -27], [149, -37],
    [138, -35], [128, -32], [115, -34], [114, -22],
  ],
  [[173, -35], [178, -38], [173, -43], [167, -46], [171, -41], [173, -35]],
];

export const GLOBAL_FREIGHT_CORRIDORS: [string, string][] = [
  ['ELLX', 'VHHH'],
  ['VHHH', 'PANC'],
  ['PANC', 'KMEM'],
  ['PANC', 'KSDF'],
  ['EDDP', 'KCVG'],
  ['OMDW', 'EHAM'],
  ['OTHH', 'ELLX'],
  ['RJAA', 'PANC'],
  ['KMIA', 'EHAM'],
];

export const NIGHT_CITY_LIGHTS: [number, number][] = [
  [51.5, -0.1], [53.4, -2.2], [55.9, -3.2], [53.3, -6.2], [48.8, 2.3], [45.7, 4.8],
  [43.3, 5.4], [50.1, 8.6], [52.5, 13.4], [48.1, 11.6], [53.5, 10.0], [51.2, 6.8],
  [52.3, 4.9], [50.8, 4.3], [49.6, 6.1], [47.4, 8.5], [45.4, 9.2], [41.9, 12.5],
  [40.4, -3.7], [41.4, 2.2], [38.7, -9.1], [48.2, 16.4], [50.1, 14.4], [52.2, 21.0],
  [55.7, 12.6], [59.3, 18.1], [59.9, 10.7], [60.2, 24.9], [55.7, 37.6], [59.9, 30.3],
  [37.9, 23.7], [41.0, 29.0], [44.4, 26.1],
  [25.2, 55.3], [24.4, 54.4], [25.3, 51.5], [26.2, 50.6], [24.7, 46.7], [21.5, 39.2],
  [29.3, 47.9], [32.1, 34.8], [30.0, 31.2], [33.6, -7.6], [36.8, 3.0], [6.5, 3.4],
  [-1.3, 36.8], [-26.2, 28.0], [-33.9, 18.4],
  [28.6, 77.2], [19.1, 72.9], [12.9, 77.6], [13.1, 80.3], [22.6, 88.4], [17.4, 78.5],
  [24.9, 67.0], [22.3, 114.1], [23.1, 113.3], [31.2, 121.5], [39.9, 116.4], [30.6, 104.1],
  [35.7, 139.7], [34.7, 135.5], [35.2, 136.9], [37.5, 127.0], [35.1, 129.0], [25.0, 121.5],
  [13.7, 100.5], [10.8, 106.7], [3.1, 101.7], [1.3, 103.8], [-6.2, 106.8], [14.6, 121.0],
  [-33.8, 151.2], [-37.8, 144.9], [-27.5, 153.0], [-36.8, 174.7],
  [40.7, -74.0], [42.3, -71.1], [38.9, -77.0], [39.9, -75.2], [43.6, -79.4], [45.5, -73.6],
  [41.8, -87.6], [42.3, -83.0], [35.1, -90.0], [38.2, -85.7], [33.7, -84.4], [25.8, -80.2],
  [29.7, -95.3], [32.8, -96.8], [39.7, -104.9], [33.4, -112.1], [34.0, -118.2], [37.8, -122.4],
  [47.6, -122.3], [49.3, -123.1], [61.2, -149.9], [19.4, -99.1], [4.7, -74.1], [-12.0, -77.0],
  [-23.5, -46.6], [-22.9, -43.2], [-34.6, -58.4], [-33.4, -70.6],
];

export const AMBIENT_PARTICLES = [
  { id: 1, left: '12%', top: '24%', size: 2.5, dur: '17s', delay: '0s' },
  { id: 2, left: '28%', top: '72%', size: 2, dur: '21s', delay: '-4s' },
  { id: 3, left: '44%', top: '18%', size: 3, dur: '19s', delay: '-8s' },
  { id: 4, left: '61%', top: '81%', size: 2, dur: '24s', delay: '-2s' },
  { id: 5, left: '78%', top: '32%', size: 2.5, dur: '16s', delay: '-11s' },
  { id: 6, left: '86%', top: '65%', size: 2, dur: '22s', delay: '-6s' },
];
