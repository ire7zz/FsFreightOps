export type WeightUnit = 'KG' | 'LBS';
export type TabId = 'dispatch' | 'kneeboard' | 'logbook' | 'settings';
export type HaulId = 'short' | 'medium' | 'long' | 'ultra';
export type SimStatus = 'OFFLINE' | 'CONNECTING' | 'LIVE' | 'SIM_DEMO';
export type ToastTone = 'info' | 'success' | 'error';

export interface CarrierTheme {
  accent: string;
  accentText: string;
  accentSecondary: string;
  accentFg: string;
  accentMuted: string;
  orb1: string;
  orb2: string;
  orb3: string;
  globeRim: string;
  routeGlow: string;
}

export interface Carrier {
  id: string;
  name: string;
  callsignPrefix: string;
  radioCallsign: string;
  hq: string;
  regionTag: string;
  regPrefix: string;
  hubs: string[];
  theme: CarrierTheme;
}

export interface Aircraft {
  id: string;
  name: string;
  developer: string;
  icao: string;
  maxRangeNm: number;
  maxPayloadKg: number;
  cruiseMach: number;
  cruiseTasKt: number;
  ceilingFl: number;
  fuelBurnKgHr: number;
  mainDeckPallets: number;
}

export interface HaulCategory {
  id: HaulId;
  label: string;
  rangeLabel: string;
  minNm: number;
  maxNm: number;
}

export interface Airport {
  icao: string;
  iata: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
  region: string;
}

export interface CargoManifest {
  type: string;
  code: string;
  unCode: string | null;
  notoc: boolean;
  handling: string;
  minLoadPct: number;
  maxLoadPct: number;
}

export interface PilotRank {
  tier: number;
  title: string;
  subtitle: string;
  minHours: number;
  maxHours: number;
}

export interface PilotRankInfo {
  current: PilotRank;
  next: PilotRank | null;
  pct: number;
  hoursToNext: number;
}

export interface PayoutBreakdown {
  base: number;
  distance: number;
  payload: number;
  special: number;
  total: number;
}

export interface LandingAdjustment {
  fpm: number;
  pct: number;
  delta: number;
  finalPayout: number;
  label: string;
  tone: 'emerald' | 'amber' | 'rose';
}

export interface CargoFlight {
  id: string;
  releaseRef: string;
  callsign: string;
  flightNumber: string;
  registration: string;
  carrierId: string;
  aircraftId: string;
  origin: Airport;
  destination: Airport;
  distanceNm: number;
  blockHours: number;
  cruiseFl: number;
  cruiseMach: number;
  payloadKg: number;
  blockFuelKg: number;
  loadPct: number;
  palletsLoaded: number;
  maxPallets: number;
  manifest: CargoManifest;
  estimatedPayoutUsd: number;
  payoutBreakdown: PayoutBreakdown;
  rangeWarning: boolean;
  dispatcherRemarks: string;
  generatedAtUtc: string;
  isCustom: boolean;
}

export interface LogEntry {
  id: string;
  date: string;
  carrierId: string;
  callsign: string;
  origin: string;
  destination: string;
  aircraft: string;
  distanceNm: number;
  cargoKg: number;
  blockHours: number;
  landingRateFpm: number;
  payoutUsd: number;
}

export interface TelemetryPacket {
  lat: number;
  lon: number;
  alt: number;
  gs: number;
  hdg: number;
  vs: number;
  onGround: boolean;
  parkingBrake: boolean;
}

export interface ZoomCommand {
  type: 'in' | 'out' | 'focus' | 'reset';
  target?: Airport;
  zoom?: number;
  ts: number;
}

export interface ToastMessage {
  message: string;
  tone: ToastTone;
  id: number;
}

export interface CareerBackupPayload {
  logs: LogEntry[];
  pilotName: string;
  simBriefPilotId: string;
  weightUnit: WeightUnit;
}

export interface ElectronStatusInfo {
  status?: SimStatus;
  simName?: string;
}

export interface FsFreightOpsElectronBridge {
  isElectron: boolean;
  loadCareerData?: () => Promise<Partial<CareerBackupPayload> | null>;
  saveCareerData?: (payload: CareerBackupPayload) => Promise<void>;
  connectSimConnect?: () => void;
  disconnectSimConnect?: () => void;
  onTelemetry?: (cb: (pkt: TelemetryPacket) => void) => () => void;
  onStatus?: (cb: (info: SimStatus | ElectronStatusInfo) => void) => () => void;
}

declare global {
  interface Window {
    fsFreightOps?: FsFreightOpsElectronBridge;
  }
}
