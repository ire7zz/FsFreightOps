import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Crosshair,
  DollarSign,
  ExternalLink,
  FileText,
  GripHorizontal,
  MapPin,
  Package,
  PanelLeft,
  Pin,
  PinOff,
  Plane,
  Radio,
  RefreshCw,
  RotateCcw,
  Route,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AirportPreviewCard } from './components/AirportPreviewCard';
import { CarrierLogo, FsFreightOpsLogo, PilotRankBadge } from './components/BrandAndBadges';
import { FlightReleaseDocument } from './components/FlightReleaseDocument';
import {
  InteractiveCargoGlobe,
  type FocusedPinFrame,
} from './components/InteractiveCargoGlobe';
import { KneeboardView } from './components/KneeboardView';
import { LogbookView } from './components/LogbookView';
import {
  CustomFlightPlanModal,
  DebriefModal,
  ManualLogDrawer,
  RankProgressionModal,
} from './components/Modals';
import { SettingsView } from './components/SettingsView';
import { AnimatedNumber, MagneticButton, SpotlightGlass } from './components/UIComponents';
import {
  AIRCRAFT_FLEET,
  ALL_AIRPORTS,
  CARRIERS,
  HAUL_CATEGORIES,
  INITIAL_SAMPLE_LOGS,
  SIMCONNECT_BRIDGE_PY,
} from './data/efbData';
import type {
  Airport,
  CargoFlight,
  CargoManifest,
  HaulId,
  LogEntry,
  SimStatus,
  TabId,
  TelemetryPacket,
  ToastMessage,
  ToastTone,
  WeightUnit,
  ZoomCommand,
} from './types/efb';
import {
  KG_TO_LBS,
  buildSimBriefUrl,
  calculateLandingAdjustment,
  calculateRouteProgress,
  createCustomCargoFlight,
  formatBlockTime,
  formatCoord,
  formatEtaUtc,
  formatUsd,
  formatWeight,
  generateCargoFlight,
  getPilotRank,
  initialBearingDeg,
  interpolateGreatCircle,
  RAD2DEG,
} from './utils/aviation';
import { playClickSound, playLogChime, playStampSound } from './utils/audio';
import { fetchSimBriefOfp, type SimBriefOfp } from './utils/simbrief';

const STORAGE_KEYS = {
  simbrief: 'cargo_ops_simbrief_v1',
  logbook: 'cargo_ops_logbook_v1',
  logo: 'fs_freight_ops_logo_v1',
  activeFlight: 'fs_freight_ops_active_v1',
  syncedOfp: 'fs_freight_ops_ofp_v1',
};

function readStoredActiveState(): {
  activeFlight: CargoFlight | null;
  releaseSigned: boolean;
  activeStartTime: number | null;
} {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.activeFlight) || 'null');
    if (raw && raw.activeFlight?.origin?.icao && raw.activeFlight?.destination?.icao) {
      return {
        activeFlight: raw.activeFlight as CargoFlight,
        releaseSigned: Boolean(raw.releaseSigned),
        activeStartTime: typeof raw.activeStartTime === 'number' ? raw.activeStartTime : null,
      };
    }
  } catch {
    // Ignore corrupted cache
  }
  return { activeFlight: null, releaseSigned: false, activeStartTime: null };
}

export default function App() {
  const electronBridge =
    typeof window !== 'undefined' && window.fsFreightOps?.isElectron ? window.fsFreightOps : null;
  const isElectronApp = Boolean(electronBridge);
  const diskHydratedRef = useRef(!isElectronApp);

  // Core Navigation & Units
  const [activeTab, setActiveTab] = useState<TabId>('dispatch');
  const [splashFading, setSplashFading] = useState(false);
  const [splashDone, setSplashDone] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (splashDone) return;
    const t1 = window.setTimeout(() => setSplashFading(true), 420);
    const t2 = window.setTimeout(() => setSplashDone(true), 920);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [splashDone]);

  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.simbrief) || '{}');
      return saved.weightUnit === 'LBS' ? 'LBS' : 'KG';
    } catch {
      return 'KG';
    }
  });
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.simbrief) || '{}');
      return saved.soundEnabled !== false;
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [utcNow, setUtcNow] = useState(() => new Date().toISOString().slice(11, 19) + 'Z');

  // Carrier, Airframe, Haul
  const [carrierId, setCarrierId] = useState('UAE');
  const [aircraftId, setAircraftId] = useState('B77L');
  const [haulId, setHaulId] = useState<HaulId>('long');
  const [carrierMenuOpen, setCarrierMenuOpen] = useState(false);
  const [aircraftMenuOpen, setAircraftMenuOpen] = useState(false);
  const dropdownCardRef = useRef<HTMLDivElement>(null);

  const carrier = useMemo(
    () => CARRIERS.find((c) => c.id === carrierId) || CARRIERS[0],
    [carrierId]
  );
  const aircraft = useMemo(
    () => AIRCRAFT_FLEET.find((a) => a.id === aircraftId) || AIRCRAFT_FLEET[0],
    [aircraftId]
  );

  // Flight & Active Dispatch State (restored across refreshes)
  const initialActive = useMemo(() => readStoredActiveState(), []);
  const [flight, setFlight] = useState<CargoFlight>(() =>
    initialActive.activeFlight || generateCargoFlight(CARRIERS[0], AIRCRAFT_FLEET[0], 'long')
  );
  const [activeFlight, setActiveFlight] = useState<CargoFlight | null>(initialActive.activeFlight);
  const [releaseSigned, setReleaseSigned] = useState(initialActive.releaseSigned);
  const [activeStartTime, setActiveStartTime] = useState<number | null>(
    initialActive.activeStartTime
  );
  const [showReleaseDoc, setShowReleaseDoc] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [syncedOfp, setSyncedOfp] = useState<SimBriefOfp | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.syncedOfp) || 'null');
      return saved && saved.originIcao && saved.destIcao ? (saved as SimBriefOfp) : null;
    } catch {
      return null;
    }
  });
  const [syncingOfp, setSyncingOfp] = useState(false);

  useEffect(() => {
    try {
      if (syncedOfp) {
        localStorage.setItem(STORAGE_KEYS.syncedOfp, JSON.stringify(syncedOfp));
      } else {
        localStorage.removeItem(STORAGE_KEYS.syncedOfp);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [syncedOfp]);

  useEffect(() => {
    try {
      if (activeFlight) {
        localStorage.setItem(
          STORAGE_KEYS.activeFlight,
          JSON.stringify({ activeFlight, releaseSigned, activeStartTime })
        );
      } else {
        localStorage.removeItem(STORAGE_KEYS.activeFlight);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [activeFlight, releaseSigned, activeStartTime]);

  // Globe Controls
  const [showSolar, setShowSolar] = useState(true);
  const [showTracks, setShowTracks] = useState(true);
  const [zoomCommand, setZoomCommand] = useState<ZoomCommand | null>(null);
  const [focusedCity, setFocusedCity] = useState<Airport | null>(null);
  const [focusedCardReady, setFocusedCardReady] = useState(false);
  const [citySearchOpen, setCitySearchOpen] = useState(false);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const focusedCardWrapRef = useRef<HTMLDivElement>(null);
  const focusedLeaderRef = useRef<SVGLineElement>(null);
  const focusedDotRef = useRef<SVGCircleElement>(null);
  const dispatchPinnedRightRef = useRef(false);

  // Brief fly-in settle delay so the user watches the globe zoom before the card blooms beside the pin
  useEffect(() => {
    if (!focusedCity) {
      setFocusedCardReady(false);
      return;
    }
    setFocusedCardReady(false);
    const t = window.setTimeout(() => setFocusedCardReady(true), 280);
    return () => window.clearTimeout(t);
  }, [focusedCity?.icao]);

  const handleFocusedPinFrame = useCallback((frame: FocusedPinFrame | null) => {
    const el = focusedCardWrapRef.current;
    const lineEl = focusedLeaderRef.current;
    const dotEl = focusedDotRef.current;
    if (!frame || !el) return;

    const cardW = el.offsetWidth || Math.min(308, Math.round(frame.w * 0.88));
    const cardH = el.offsetHeight || 340;
    const isDesktop = frame.w >= 1024;
    const pinVisible = frame.z > 0.05;

    let left: number;
    let top: number;

    if (isDesktop) {
      const minLeft = 356;
      const rightReserve = dispatchPinnedRightRef.current ? 366 : 24;
      const maxLeft = Math.max(minLeft, frame.w - cardW - rightReserve);
      const minTop = 136;
      const bottomSafe = dispatchPinnedRightRef.current
        ? Math.max(minTop, frame.h - cardH - 22)
        : Math.max(minTop, frame.h - cardH - 252);
      const maxTop = Math.max(minTop, Math.min(frame.h - cardH - 22, bottomSafe));

      const gap = 36;
      const fitsRight = frame.x + gap + cardW <= maxLeft;
      const rawLeft = fitsRight ? frame.x + gap : frame.x - gap - cardW;
      left = Math.max(minLeft, Math.min(maxLeft, rawLeft));
      top = Math.max(minTop, Math.min(maxTop, frame.y - cardH * 0.48));
    } else {
      left = Math.max(12, Math.round((frame.w - cardW) / 2));
      top = Math.max(132, Math.min(frame.h - cardH - 20, frame.y + 42));
    }

    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;

    if (lineEl && dotEl) {
      const anchorX = frame.x < left ? left : left + cardW;
      const anchorY = Math.max(top + 28, Math.min(top + cardH - 28, frame.y));
      const dist = Math.hypot(anchorX - frame.x, anchorY - frame.y);
      const showLine = pinVisible && isDesktop && dist >= 14 && dist <= 180;

      if (showLine) {
        lineEl.setAttribute('x1', String(Math.round(frame.x)));
        lineEl.setAttribute('y1', String(Math.round(frame.y)));
        lineEl.setAttribute('x2', String(Math.round(anchorX)));
        lineEl.setAttribute('y2', String(Math.round(anchorY)));
        lineEl.style.opacity = '1';
        dotEl.setAttribute('cx', String(Math.round(anchorX)));
        dotEl.setAttribute('cy', String(Math.round(anchorY)));
        dotEl.style.opacity = '1';
      } else {
        lineEl.style.opacity = '0';
        dotEl.style.opacity = '0';
      }
    }
  }, []);

  // Close menus & city popover on outside click / Escape
  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (dropdownCardRef.current && !dropdownCardRef.current.contains(e.target as Node)) {
        setCarrierMenuOpen(false);
        setAircraftMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCarrierMenuOpen(false);
        setAircraftMenuOpen(false);
        setCitySearchOpen(false);
        setMobileRailOpen(false);
        setFocusedCity(null);
        restoreDispatchRef.current();
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleFocusCity = useCallback((airport: Airport, zoom = 3.4) => {
    autoPinDispatchRef.current();
    setFocusedCity(airport);
    setCitySearchOpen(false);
    setCitySearchQuery('');
    setZoomCommand({ type: 'focus', target: airport, zoom, ts: Date.now() });
  }, []);

  const handleResetGlobeView = useCallback(() => {
    setFocusedCity(null);
    setCitySearchOpen(false);
    restoreDispatchRef.current();
    setZoomCommand({ type: 'reset', ts: Date.now() });
  }, []);

  // Dispatch Console Pulse & Movable / Free Vertical Right-Pin State
  const PIN_MIN_TOP = 180;
  const PIN_BOTTOM_MARGIN = 20;
  const PIN_CARD_WIDTH = 330;
  const PIN_EST_HEIGHT = 285;
  const RIGHT_SNAP_ZONE_PX = 210;
  const UNPIN_PULL_LEFT_PX = 450;

  const clampPinnedTop = useCallback((rawTop: number, cardHeight?: number) => {
    const h = cardHeight || PIN_EST_HEIGHT;
    const maxTop = Math.max(PIN_MIN_TOP, window.innerHeight - h - PIN_BOTTOM_MARGIN);
    return Math.round(Math.max(PIN_MIN_TOP, Math.min(maxTop, rawTop)));
  }, []);

  const [routePulse, setRoutePulse] = useState(false);
  const [dispatchPos, setDispatchPos] = useState({ x: 0, y: 0 });
  const dispatchPosRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    dispatchPosRef.current = dispatchPos;
  }, [dispatchPos]);
  const [isDraggingDispatch, setIsDraggingDispatch] = useState(false);
  const [dispatchPinnedRight, setDispatchPinnedRight] = useState(false);
  useEffect(() => {
    dispatchPinnedRightRef.current = dispatchPinnedRight;
  }, [dispatchPinnedRight]);
  const [pinnedRightY, setPinnedRightY] = useState<number | null>(null);
  const pinnedRightYRef = useRef<number | null>(null);
  useEffect(() => {
    pinnedRightYRef.current = pinnedRightY;
  }, [pinnedRightY]);
  const preAirportDispatchRef = useRef<{
    wasPinned: boolean;
    pos: { x: number; y: number };
    pinnedY: number | null;
  } | null>(null);
  const autoPinDispatchRef = useRef<() => void>(() => {});
  const restoreDispatchRef = useRef<() => void>(() => {});
  const [pinSnapPreviewY, setPinSnapPreviewY] = useState<number | null>(null);
  const [pullToUnpin, setPullToUnpin] = useState(false);
  const [pinAnimating, setPinAnimating] = useState(false);
  const dispatchCardRef = useRef<HTMLDivElement>(null);
  const pinSnapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dispatchDragRef = useRef<{
    active: boolean;
    mode: 'expanded' | 'pinned';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origTop: number;
    grabOffsetY: number;
  }>({
    active: false,
    mode: 'expanded',
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    origTop: 0,
    grabOffsetY: 20,
  });

  const triggerPinAnimation = useCallback(() => {
    setPinAnimating(true);
    if (pinSnapTimerRef.current) clearTimeout(pinSnapTimerRef.current);
    pinSnapTimerRef.current = setTimeout(() => setPinAnimating(false), 380);
  }, []);

  useEffect(() => {
    autoPinDispatchRef.current = () => {
      if (typeof window === 'undefined' || window.innerWidth < 1024) return;
      if (preAirportDispatchRef.current !== null) return;
      preAirportDispatchRef.current = {
        wasPinned: dispatchPinnedRightRef.current,
        pos: { ...dispatchPosRef.current },
        pinnedY: pinnedRightYRef.current,
      };
      if (!dispatchPinnedRightRef.current) {
        const cardH = dispatchCardRef.current?.offsetHeight || PIN_EST_HEIGHT;
        const nextTop = clampPinnedTop(window.innerHeight - cardH - PIN_BOTTOM_MARGIN, cardH);
        dispatchPinnedRightRef.current = true;
        setPinnedRightY(nextTop);
        setDispatchPinnedRight(true);
        triggerPinAnimation();
      }
    };

    restoreDispatchRef.current = () => {
      const saved = preAirportDispatchRef.current;
      preAirportDispatchRef.current = null;
      if (!saved || saved.wasPinned) return;
      dispatchPinnedRightRef.current = false;
      setDispatchPinnedRight(false);
      setDispatchPos(saved.pos);
      setPinnedRightY(saved.pinnedY);
      triggerPinAnimation();
    };
  }, [clampPinnedTop, triggerPinAnimation]);

  useEffect(() => {
    return () => {
      if (pinSnapTimerRef.current) clearTimeout(pinSnapTimerRef.current);
    };
  }, []);

  // Keep pinned vertical position inside viewport on resize
  useEffect(() => {
    if (!dispatchPinnedRight) return;
    const handleResize = () => {
      const cardH = dispatchCardRef.current?.offsetHeight || PIN_EST_HEIGHT;
      setPinnedRightY((prev) =>
        prev === null ? clampPinnedTop(window.innerHeight - cardH - PIN_BOTTOM_MARGIN, cardH) : clampPinnedTop(prev, cardH)
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [dispatchPinnedRight, clampPinnedTop]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dispatchDragRef.current;
      if (!drag.active) return;

      const isDesktop = window.innerWidth >= 1024;

      if (drag.mode === 'pinned') {
        const cardH = dispatchCardRef.current?.offsetHeight || PIN_EST_HEIGHT;
        const nextTop = clampPinnedTop(drag.origTop + (e.clientY - drag.startY), cardH);
        setPinnedRightY(nextTop);
        const pulledLeft = isDesktop && e.clientX < window.innerWidth - UNPIN_PULL_LEFT_PX;
        setPullToUnpin(pulledLeft);
        return;
      }

      const rawX = drag.origX + (e.clientX - drag.startX);
      const rawY = drag.origY + (e.clientY - drag.startY);
      const maxX = Math.max(180, window.innerWidth * 0.42);
      const maxY = Math.max(120, window.innerHeight * 0.62);
      setDispatchPos({
        x: Math.max(-maxX, Math.min(maxX, rawX)),
        y: Math.max(-maxY, Math.min(48, rawY)),
      });

      // Live right-edge pin dock preview while dragging expanded console to the right
      if (isDesktop && e.clientX >= window.innerWidth - RIGHT_SNAP_ZONE_PX) {
        const previewTop = clampPinnedTop(e.clientY - PIN_EST_HEIGHT * 0.42, PIN_EST_HEIGHT);
        setPinSnapPreviewY(previewTop);
      } else {
        setPinSnapPreviewY(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const drag = dispatchDragRef.current;
      if (!drag.active) return;
      drag.active = false;
      setIsDraggingDispatch(false);

      const isDesktop = window.innerWidth >= 1024;

      if (drag.mode === 'pinned') {
        if (isDesktop && e.clientX < window.innerWidth - UNPIN_PULL_LEFT_PX) {
          preAirportDispatchRef.current = null;
          setPullToUnpin(false);
          setDispatchPinnedRight(false);
          setDispatchPos({ x: 0, y: 0 });
          triggerPinAnimation();
          playClickSound(soundEnabledRef.current);
        } else {
          setPullToUnpin(false);
        }
        return;
      }

      // Snap and pin to the exact vertical spot on the right edge!
      if (isDesktop && e.clientX >= window.innerWidth - RIGHT_SNAP_ZONE_PX) {
        const dropTop = clampPinnedTop(e.clientY - PIN_EST_HEIGHT * 0.42, PIN_EST_HEIGHT);
        preAirportDispatchRef.current = null;
        setPinnedRightY(dropTop);
        setPinSnapPreviewY(null);
        setDispatchPos({ x: 0, y: 0 });
        setDispatchPinnedRight(true);
        triggerPinAnimation();
        playClickSound(soundEnabledRef.current);
      } else {
        setPinSnapPreviewY(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [clampPinnedTop, triggerPinAnimation]);

  const handleDispatchDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a')) return;
    e.stopPropagation();

    if (dispatchPinnedRight) {
      const rect = dispatchCardRef.current?.getBoundingClientRect();
      const currentTop = rect
        ? rect.top
        : pinnedRightY ?? clampPinnedTop(window.innerHeight - PIN_EST_HEIGHT - PIN_BOTTOM_MARGIN);
      dispatchDragRef.current = {
        active: true,
        mode: 'pinned',
        startX: e.clientX,
        startY: e.clientY,
        origX: 0,
        origY: 0,
        origTop: currentTop,
        grabOffsetY: e.clientY - currentTop,
      };
      setPullToUnpin(false);
      setIsDraggingDispatch(true);
      return;
    }

    dispatchDragRef.current = {
      active: true,
      mode: 'expanded',
      startX: e.clientX,
      startY: e.clientY,
      origX: dispatchPos.x,
      origY: dispatchPos.y,
      origTop: 0,
      grabOffsetY: 20,
    };
    setIsDraggingDispatch(true);
  };

  const togglePinDispatch = useCallback(() => {
    preAirportDispatchRef.current = null;
    dispatchDragRef.current.active = false;
    setIsDraggingDispatch(false);
    setPinSnapPreviewY(null);
    setPullToUnpin(false);
    setDispatchPinnedRight((prev) => {
      const next = !prev;
      if (next) {
        setPinnedRightY((curr) =>
          curr === null
            ? clampPinnedTop(window.innerHeight - PIN_EST_HEIGHT - PIN_BOTTOM_MARGIN, PIN_EST_HEIGHT)
            : clampPinnedTop(curr, PIN_EST_HEIGHT)
        );
      } else {
        setDispatchPos({ x: 0, y: 0 });
      }
      return next;
    });
    triggerPinAnimation();
    playClickSound(soundEnabledRef.current);
  }, [clampPinnedTop, triggerPinAnimation]);

  const isDispatchMoved = dispatchPos.x !== 0 || dispatchPos.y !== 0;

  // Profile, SimBrief, Custom Logo (Persisted)
  const [simBriefPilotId, setSimBriefPilotId] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.simbrief) || '{}');
      return saved.pilotId || '';
    } catch {
      return '';
    }
  });
  const [pilotName, setPilotName] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.simbrief) || '{}');
      return saved.pilotName || 'Alex Mercer';
    } catch {
      return 'Alex Mercer';
    }
  });
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.logo) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.simbrief,
        JSON.stringify({ pilotId: simBriefPilotId, pilotName, weightUnit, soundEnabled })
      );
    } catch {
      // Ignore quota errors
    }
  }, [simBriefPilotId, pilotName, weightUnit, soundEnabled]);

  // Logbook (Persisted)
  const [logs, setLogs] = useState<LogEntry[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.logbook) || 'null');
      return Array.isArray(saved) ? saved : INITIAL_SAMPLE_LOGS;
    } catch {
      return INITIAL_SAMPLE_LOGS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.logbook, JSON.stringify(logs));
    } catch {
      // Ignore quota errors
    }
  }, [logs]);

  // Modals / Drawers
  const [manualLogOpen, setManualLogOpen] = useState(false);
  const [debriefOpen, setDebriefOpen] = useState(false);
  const [customPlanOpen, setCustomPlanOpen] = useState(false);
  const [rankModalOpen, setRankModalOpen] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  // Toast Notification
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Live MSFS 2024 Simlink Telemetry
  const [wsUrl, setWsUrl] = useState('ws://localhost:8765');
  const [simStatus, setSimStatus] = useState<SimStatus>('OFFLINE');
  const [liveTelemetry, setLiveTelemetry] = useState<TelemetryPacket | null>(null);
  const [liveTrail, setLiveTrail] = useState<{ lat: number; lon: number }[]>([]);
  const [flightPhase, setFlightPhase] = useState('PREFLIGHT');
  const [touchdownFpm, setTouchdownFpm] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const simDemoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseStateRef = useRef<{
    wasAirborne: boolean;
    loggedThisFlight: boolean;
    lastAirborneVs: number;
    touchdownFpm: number | null;
  }>({
    wasAirborne: false,
    loggedThisFlight: false,
    lastAirborneVs: -140,
    touchdownFpm: null,
  });
  const processTelemetryRef = useRef<((pkt: TelemetryPacket) => void) | null>(null);

  // Electron Desktop: Load saved career data
  useEffect(() => {
    if (!electronBridge?.loadCareerData) return;
    let cancelled = false;
    electronBridge
      .loadCareerData()
      .then((saved) => {
        if (cancelled) return;
        if (saved && typeof saved === 'object') {
          if (Array.isArray(saved.logs)) setLogs(saved.logs);
          if (typeof saved.pilotName === 'string' && saved.pilotName.trim()) {
            setPilotName(saved.pilotName);
          }
          if (typeof saved.simBriefPilotId === 'string') {
            setSimBriefPilotId(saved.simBriefPilotId);
          }
          if (saved.weightUnit === 'KG' || saved.weightUnit === 'LBS') {
            setWeightUnit(saved.weightUnit);
          }
        }
        diskHydratedRef.current = true;
      })
      .catch(() => {
        diskHydratedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [electronBridge]);

  // Electron Desktop: Persist career data
  useEffect(() => {
    if (!electronBridge?.saveCareerData || !diskHydratedRef.current) return;
    electronBridge
      .saveCareerData({ logs, pilotName, simBriefPilotId, weightUnit })
      .catch(() => {
        // Fallback already persisted to localStorage
      });
  }, [electronBridge, logs, pilotName, simBriefPilotId, weightUnit]);

  // UTC Clock
  useEffect(() => {
    const id = setInterval(() => {
      setUtcNow(new Date().toISOString().slice(11, 19) + 'Z');
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Active Flight Block Timer
  useEffect(() => {
    if (!activeStartTime) {
      setElapsedSec(0);
      return;
    }
    const update = () => setElapsedSec(Math.floor((Date.now() - activeStartTime) / 1000));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [activeStartTime]);

  // Route Generation
  const triggerGenerate = useCallback(
    (nextCarrier = carrier, nextAircraft = aircraft, nextHaul = haulId, playCue = false) => {
      const prevSig = flight ? `${flight.origin.icao}-${flight.destination.icao}` : '';
      const next = generateCargoFlight(nextCarrier, nextAircraft, nextHaul, prevSig);
      setRoutePulse(true);
      setFlight(next);
      setFocusedCity(null);
      if (playCue) playClickSound(soundEnabledRef.current);
      setTimeout(() => setRoutePulse(false), 240);
    },
    [carrier, aircraft, haulId, flight]
  );

  // Quick Keyboard Shortcuts (G = Generate, P = Pin/Unpin, R = Recenter Globe)
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (showReleaseDoc || manualLogOpen || debriefOpen || customPlanOpen || rankModalOpen) {
        return;
      }
      if (activeTab !== 'dispatch') return;

      const key = e.key.toLowerCase();
      if (key === 'g' && !activeFlight) {
        e.preventDefault();
        triggerGenerate(carrier, aircraft, haulId, true);
      } else if (key === 'p') {
        e.preventDefault();
        togglePinDispatch();
      } else if (key === 'r') {
        e.preventDefault();
        handleResetGlobeView();
        playClickSound(soundEnabledRef.current);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [
    activeTab,
    activeFlight,
    showReleaseDoc,
    manualLogOpen,
    debriefOpen,
    customPlanOpen,
    rankModalOpen,
    carrier,
    aircraft,
    haulId,
    triggerGenerate,
    togglePinDispatch,
    handleResetGlobeView,
  ]);

  const handleSelectCarrier = (id: string) => {
    const nextC = CARRIERS.find((c) => c.id === id) || CARRIERS[0];
    setCarrierId(id);
    setCarrierMenuOpen(false);
    if (!activeFlight) triggerGenerate(nextC, aircraft, haulId);
  };

  const handleSelectAircraft = (id: string) => {
    const nextA = AIRCRAFT_FLEET.find((a) => a.id === id) || AIRCRAFT_FLEET[0];
    setAircraftId(id);
    setAircraftMenuOpen(false);
    if (!activeFlight) triggerGenerate(carrier, nextA, haulId);
  };

  const handleSelectHaul = (id: HaulId) => {
    setHaulId(id);
    if (!activeFlight) triggerGenerate(carrier, aircraft, id);
  };

  const handleLockAndDispatch = () => {
    setActiveFlight(flight);
    setReleaseSigned(false);
    setShowReleaseDoc(true);
    playClickSound(soundEnabledRef.current);
  };

  const handleSignAndAccept = () => {
    setReleaseSigned(true);
    if (!activeStartTime) setActiveStartTime(Date.now());
    playStampSound(soundEnabledRef.current);
    showToast(`Release signed for ${flight.callsign}. Ready for departure.`, 'success');
  };

  const handleCancelFlight = () => {
    const cancelledCallsign = (activeFlight || flight)?.callsign;
    setActiveFlight(null);
    setActiveStartTime(null);
    setReleaseSigned(false);
    setShowReleaseDoc(false);
    setDebriefOpen(false);
    showToast(`Flight ${cancelledCallsign} cancelled. Dispatch unlocked.`, 'info');
  };

  const handleCompleteFlightLog = (landingFpmInput: string) => {
    const target = activeFlight || flight;
    const adj = calculateLandingAdjustment(target.estimatedPayoutUsd || 15000, landingFpmInput);
    const loggedHours =
      elapsedSec > 180 ? Number((elapsedSec / 3600).toFixed(2)) : target.blockHours;

    const newEntry: LogEntry = {
      id: `log-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      carrierId: target.carrierId,
      callsign: target.callsign,
      origin: target.origin.icao,
      destination: target.destination.icao,
      aircraft: target.aircraftId,
      distanceNm: target.distanceNm,
      cargoKg: target.payloadKg,
      blockHours: loggedHours,
      landingRateFpm: adj.fpm,
      payoutUsd: adj.finalPayout,
    };

    setLogs((prev) => [newEntry, ...prev]);
    setActiveFlight(null);
    setActiveStartTime(null);
    setReleaseSigned(false);
    setDebriefOpen(false);
    playLogChime(soundEnabledRef.current);
    showToast(
      `Logged ${newEntry.callsign} (${adj.fpm} fpm) — Earned ${formatUsd(adj.finalPayout)}.`,
      'success'
    );
  };

  // Telemetry Packet Processor (ref-safe touchdown capture)
  const processTelemetryPacket = useCallback(
    (pkt: TelemetryPacket) => {
      setLiveTelemetry(pkt);
      setLiveTrail((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.hypot(last.lat - pkt.lat, last.lon - pkt.lon) < 0.01) return prev;
        return [...prev.slice(-240), { lat: pkt.lat, lon: pkt.lon }];
      });

      const ps = phaseStateRef.current;
      let nextPhase = 'PREFLIGHT';

      if (!pkt.onGround) {
        ps.wasAirborne = true;
        if (pkt.vs < 0) ps.lastAirborneVs = pkt.vs;
        if (pkt.alt < 3000 && pkt.vs > 400) nextPhase = 'TAKEOFF';
        else if (pkt.vs > 350) nextPhase = 'CLIMB';
        else if (pkt.vs < -350 && pkt.alt < 8000) nextPhase = 'APPROACH';
        else if (pkt.vs < -350) nextPhase = 'DESCENT';
        else nextPhase = 'CRUISE';
      } else if (ps.wasAirborne) {
        if (ps.touchdownFpm === null) {
          const captured = Math.min(-45, Math.round(ps.lastAirborneVs || -138));
          ps.touchdownFpm = captured;
          setTouchdownFpm(captured);
        }
        if (pkt.parkingBrake && pkt.gs < 2) {
          nextPhase = 'AT GATE (LOGGED)';
          if (!ps.loggedThisFlight) {
            ps.loggedThisFlight = true;
            const target = activeFlight || flight;
            const capturedFpm = ps.touchdownFpm ?? -138;
            const adj = calculateLandingAdjustment(target.estimatedPayoutUsd || 15000, capturedFpm);
            const autoEntry: LogEntry = {
              id: `log-auto-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              carrierId: target.carrierId,
              callsign: target.callsign,
              origin: target.origin.icao,
              destination: target.destination.icao,
              aircraft: target.aircraftId,
              distanceNm: target.distanceNm,
              cargoKg: target.payloadKg,
              blockHours: target.blockHours,
              landingRateFpm: capturedFpm,
              payoutUsd: adj.finalPayout,
            };
            setLogs((prev) => [autoEntry, ...prev]);
            setActiveFlight(null);
            setActiveStartTime(null);
            setReleaseSigned(false);
            playLogChime(soundEnabledRef.current);
            showToast(
              `Auto-logged ${autoEntry.callsign} (${capturedFpm} fpm) — Earned ${formatUsd(adj.finalPayout)}.`,
              'success'
            );
          }
        } else {
          nextPhase = 'LANDED';
        }
      } else {
        nextPhase = pkt.gs > 3 ? 'TAXI OUT' : 'PREFLIGHT';
      }
      setFlightPhase(nextPhase);
    },
    [activeFlight, flight, showToast]
  );

  useEffect(() => {
    processTelemetryRef.current = processTelemetryPacket;
  }, [processTelemetryPacket]);

  // Electron IPC Stream
  useEffect(() => {
    if (!electronBridge) return;
    const unsubTelemetry = electronBridge.onTelemetry?.((pkt) => {
      if (pkt && processTelemetryRef.current) processTelemetryRef.current(pkt);
    });
    const unsubStatus = electronBridge.onStatus?.((info) => {
      const nextStatus = typeof info === 'string' ? info : info?.status;
      if (nextStatus) {
        setSimStatus((prev) => (prev === 'SIM_DEMO' ? prev : nextStatus));
      }
      if (typeof info === 'object' && info?.status === 'LIVE' && info.simName) {
        showToast(`Connected natively to ${info.simName} via SimConnect.`, 'success');
      }
    });
    electronBridge.connectSimConnect?.();
    return () => {
      unsubTelemetry?.();
      unsubStatus?.();
    };
  }, [electronBridge, showToast]);

  const disconnectSimConnect = useCallback(() => {
    electronBridge?.disconnectSimConnect?.();
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (simDemoIntervalRef.current) {
      clearInterval(simDemoIntervalRef.current);
      simDemoIntervalRef.current = null;
    }
    setSimStatus('OFFLINE');
    setLiveTelemetry(null);
    setLiveTrail([]);
    setFlightPhase('PREFLIGHT');
    setTouchdownFpm(null);
    phaseStateRef.current = {
      wasAirborne: false,
      loggedThisFlight: false,
      lastAirborneVs: -140,
      touchdownFpm: null,
    };
  }, [electronBridge]);

  const connectSimConnect = () => {
    if (electronBridge?.connectSimConnect) {
      if (simDemoIntervalRef.current) {
        clearInterval(simDemoIntervalRef.current);
        simDemoIntervalRef.current = null;
      }
      setSimStatus('CONNECTING');
      electronBridge.connectSimConnect();
      showToast('Connecting to MSFS 2024 via native SimConnect...');
      return;
    }

    disconnectSimConnect();
    setSimStatus('CONNECTING');
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onopen = () => {
        setSimStatus('LIVE');
        showToast('Connected to FS Freight Ops Simlink.', 'success');
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (!data.error) processTelemetryRef.current?.(data);
        } catch {
          // Ignore malformed packet
        }
      };
      ws.onerror = () => {
        setSimStatus('OFFLINE');
        showToast(`Could not reach Simlink on ${wsUrl}`, 'error');
      };
      ws.onclose = () => {
        setSimStatus((prev) => (prev === 'SIM_DEMO' ? prev : 'OFFLINE'));
      };
    } catch {
      setSimStatus('OFFLINE');
    }
  };

  const startSimDemo = () => {
    disconnectSimConnect();
    const target = activeFlight || flight;
    setSimStatus('SIM_DEMO');
    setActiveTab('dispatch');
    phaseStateRef.current = {
      wasAirborne: false,
      loggedThisFlight: false,
      lastAirborneVs: -136,
      touchdownFpm: null,
    };
    setTouchdownFpm(null);
    setLiveTrail([]);
    showToast(`Simulating ${target.callsign} (${target.origin.icao} → ${target.destination.icao})...`);

    let step = 0;
    const totalSteps = 80;
    simDemoIntervalRef.current = setInterval(() => {
      step += 1;
      const t = Math.min(1, step / totalSteps);
      const pos = interpolateGreatCircle(
        target.origin.lat,
        target.origin.lon,
        target.destination.lat,
        target.destination.lon,
        t
      );
      const nextPos = interpolateGreatCircle(
        target.origin.lat,
        target.origin.lon,
        target.destination.lat,
        target.destination.lon,
        Math.min(1, t + 0.02)
      );
      const hdg = (Math.atan2(nextPos.lon - pos.lon, nextPos.lat - pos.lat) * RAD2DEG + 360) % 360;

      let alt = 0;
      let gs = 18;
      let vs = 0;
      let onGround = true;
      let parkingBrake = false;

      if (t < 0.08) {
        onGround = true;
        gs = 18;
      } else if (t < 0.22) {
        onGround = false;
        const p = (t - 0.08) / 0.14;
        alt = Math.round(p * target.cruiseFl * 100);
        gs = Math.round(180 + p * 295);
        vs = 2200;
      } else if (t < 0.78) {
        onGround = false;
        alt = target.cruiseFl * 100;
        gs = Math.round(aircraft.cruiseTasKt);
        vs = 0;
      } else if (t < 0.94) {
        onGround = false;
        const p = (t - 0.78) / 0.16;
        alt = Math.max(120, Math.round((1 - p) * target.cruiseFl * 100));
        gs = Math.round(460 - p * 315);
        vs = p > 0.85 ? -136 : -1800;
      } else if (t < 0.98) {
        onGround = true;
        alt = 0;
        gs = 45;
        vs = 0;
      } else {
        onGround = true;
        alt = 0;
        gs = 0;
        vs = 0;
        parkingBrake = true;
      }

      processTelemetryRef.current?.({
        lat: pos.lat,
        lon: pos.lon,
        alt,
        gs,
        hdg: Math.round(hdg),
        vs,
        onGround,
        parkingBrake,
      });

      if (step >= totalSteps && simDemoIntervalRef.current) {
        clearInterval(simDemoIntervalRef.current);
        simDemoIntervalRef.current = null;
      }
    }, 250);
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      if (simDemoIntervalRef.current) clearInterval(simDemoIntervalRef.current);
    };
  }, []);

  // Logo & Backup Helpers
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      setCustomLogoUrl(dataUrl);
      try {
        localStorage.setItem(STORAGE_KEYS.logo, dataUrl);
      } catch {
        // Ignore storage errors
      }
      showToast('Updated brand logo.', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetLogo = () => {
    setCustomLogoUrl(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.logo);
    } catch {
      // Ignore storage errors
    }
    showToast('Restored default FS Freight Ops emblem.');
  };

  const downloadBridgeScript = () => {
    const blob = new Blob([SIMCONNECT_BRIDGE_PY], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fs_freightops_simlink.py';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded fs_freightops_simlink.py', 'success');
  };

  const handleExportBackup = () => {
    const payload = {
      app: 'FS Freight Ops',
      exportedAt: new Date().toISOString(),
      pilotName,
      simBriefPilotId,
      weightUnit,
      logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fs-freight-ops-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported career & logbook backup JSON.', 'success');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || !Array.isArray(parsed.logs)) {
          showToast('Invalid backup file format.', 'error');
          return;
        }
        setLogs(parsed.logs);
        if (typeof parsed.pilotName === 'string' && parsed.pilotName.trim()) {
          setPilotName(parsed.pilotName.trim());
        }
        if (typeof parsed.simBriefPilotId === 'string') {
          setSimBriefPilotId(parsed.simBriefPilotId);
        }
        if (parsed.weightUnit === 'KG' || parsed.weightUnit === 'LBS') {
          setWeightUnit(parsed.weightUnit);
        }
        showToast(`Restored ${parsed.logs.length} logbook records from backup.`, 'success');
      } catch {
        showToast('Could not parse JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleResetAllData = () => {
    disconnectSimConnect();
    try {
      Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    electronBridge?.saveCareerData?.({
      logs: [],
      pilotName: 'Alex Mercer',
      simBriefPilotId: '',
      weightUnit: 'KG',
    });
    setLogs([]);
    setPilotName('Alex Mercer');
    setSimBriefPilotId('');
    setCustomLogoUrl(null);
    setWeightUnit('KG');
    setSoundEnabled(true);
    setActiveFlight(null);
    setActiveStartTime(null);
    setReleaseSigned(false);
    setShowReleaseDoc(false);
    setFlight(generateCargoFlight(carrier, aircraft, haulId));
    showToast('All local career, logbook, and SimBrief data has been reset.', 'info');
  };

  const handleLoadCustomPlan = ({
    origin,
    destination,
    manifest,
    loadPct,
    customCallsign,
  }: {
    origin: Airport;
    destination: Airport;
    manifest: CargoManifest;
    loadPct: number;
    customCallsign: string;
  }) => {
    const customFlight = createCustomCargoFlight({
      carrier,
      aircraft,
      origin,
      destination,
      manifest,
      loadPct,
      customCallsign,
    });
    setRoutePulse(true);
    setFlight(customFlight);
    setCustomPlanOpen(false);
    setFocusedCity(null);
    setTimeout(() => setRoutePulse(false), 240);
    showToast(
      `Loaded ${customFlight.callsign} (${customFlight.origin.icao} → ${customFlight.destination.icao}) · Est. ${formatUsd(customFlight.estimatedPayoutUsd)}`,
      'success'
    );
  };

  // Aggregates
  const stats = useMemo(() => {
    const totalHours = logs.reduce((s, l) => s + (Number(l.blockHours) || 0), 0);
    const totalCargoTonnes = logs.reduce((s, l) => s + (Number(l.cargoKg) || 0), 0) / 1000;
    const totalNm = logs.reduce((s, l) => s + (Number(l.distanceNm) || 0), 0);
    const totalEarningsUsd = logs.reduce((s, l) => s + (Number(l.payoutUsd) || 0), 0);
    const avgPayoutUsd = logs.length > 0 ? Math.round(totalEarningsUsd / logs.length) : 0;
    const avgFpm =
      logs.length > 0
        ? Math.round(logs.reduce((s, l) => s + (Number(l.landingRateFpm) || -140), 0) / logs.length)
        : 0;

    const airframeCounts: Record<string, number> = {};
    logs.forEach((l) => {
      airframeCounts[l.aircraft] = (airframeCounts[l.aircraft] || 0) + 1;
    });
    const favAirframe =
      Object.entries(airframeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'B77L';

    return {
      totalHours: Number(totalHours.toFixed(1)),
      totalCargoTonnes: Number(totalCargoTonnes.toFixed(1)),
      totalNm: Math.round(totalNm),
      totalEarningsUsd: Math.round(totalEarningsUsd),
      avgPayoutUsd,
      avgFpm,
      favAirframe,
      rankInfo: getPilotRank(totalHours),
    };
  }, [logs]);

  const displayedFlight = activeFlight || flight;
  const rangePct = Math.min(100, Math.round((displayedFlight.distanceNm / aircraft.maxRangeNm) * 100));
  const payloadPct = Math.min(100, Math.round((displayedFlight.payloadKg / aircraft.maxPayloadKg) * 100));
  const routeBearing = initialBearingDeg(
    displayedFlight.origin.lat,
    displayedFlight.origin.lon,
    displayedFlight.destination.lat,
    displayedFlight.destination.lon
  );
  const etaUtc = formatEtaUtc(displayedFlight.blockHours);
  const simBriefUrl = useMemo(
    () => buildSimBriefUrl(displayedFlight, carrier, aircraft, simBriefPilotId),
    [displayedFlight, carrier, aircraft, simBriefPilotId]
  );
  const handleSyncOfp = useCallback(async () => {
    if (syncingOfp) return;
    setSyncingOfp(true);
    try {
      const ofp = await fetchSimBriefOfp(simBriefPilotId);
      setSyncedOfp(ofp);
      playLogChime(soundEnabledRef.current);
      showToast(
        `Synced OFP: ${ofp.originIcao} → ${ofp.destIcao} (${ofp.waypoints.length} wpts)`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to sync SimBrief OFP.',
        'error'
      );
    } finally {
      setSyncingOfp(false);
    }
  }, [syncingOfp, simBriefPilotId, showToast]);
  const matchingOfpWaypoints = useMemo(() => {
    if (
      !syncedOfp ||
      syncedOfp.originIcao !== displayedFlight.origin.icao ||
      syncedOfp.destIcao !== displayedFlight.destination.icao ||
      syncedOfp.waypoints.length < 2
    ) {
      return null;
    }
    return syncedOfp.waypoints;
  }, [syncedOfp, displayedFlight.origin.icao, displayedFlight.destination.icao]);
  const liveProgress = useMemo(() => {
    if (!liveTelemetry) return null;
    return calculateRouteProgress(
      displayedFlight.origin,
      displayedFlight.destination,
      liveTelemetry.lat,
      liveTelemetry.lon
    );
  }, [liveTelemetry, displayedFlight]);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#05070C] text-[#F4F6FA] selection:bg-white/25">
      {/* CALM STATIC ATMOSPHERIC DEPTH (lets the real 3D globe drive the glass tint) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background: `radial-gradient(ellipse 72% 62% at 50% 48%, ${carrier.theme.orb3}, transparent 70%), radial-gradient(circle at 50% 100%, rgba(15, 23, 42, 0.55), transparent 55%)`,
          }}
        />
      </div>

      {/* SUBTLE OBSIDIAN LAUNCH REVEAL */}
      {!splashDone && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-[100] bg-[#05070C] flex flex-col items-center justify-center gap-3 transition-opacity duration-500 ease-out ${
            splashFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <FsFreightOpsLogo
            size={140}
            customLogoUrl={customLogoUrl}
            className={`transition-transform duration-500 ease-out ${
              splashFading ? 'scale-95' : 'scale-100'
            }`}
          />
          <span className="font-mono-tech text-[11px] uppercase tracking-[0.28em] text-white/45">
            FS Freight Ops
          </span>
        </div>
      )}

      {/* FULL-BLEED INTERACTIVE 3D GLOBE */}
      <InteractiveCargoGlobe
        flight={displayedFlight}
        carrier={carrier}
        liveTelemetry={liveTelemetry}
        liveTrail={liveTrail}
        showSolar={showSolar}
        showTracks={showTracks}
        zoomCommand={zoomCommand}
        focusedCity={focusedCity}
        ofpWaypoints={matchingOfpWaypoints}
        onSelectCity={handleFocusCity}
        onFocusedPinFrame={handleFocusedPinFrame}
      />

      {/* FLOATING TOP COMMAND DOCK */}
      <header className="fixed top-3 inset-x-4 z-30">
        <SpotlightGlass variant="dock" className="rounded-2xl px-4 py-2">
          <div className="w-full flex flex-wrap lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
            {/* Left: Brand + Active Carrier */}
            <div className="flex items-center gap-3 min-w-0 justify-self-start">
              <button
                type="button"
                onClick={() => setActiveTab('dispatch')}
                className="flex items-center gap-2.5 shrink-0 text-left group whitespace-nowrap rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <FsFreightOpsLogo
                  size={50}
                  customLogoUrl={customLogoUrl}
                  className="transition-transform duration-200 group-hover:scale-[1.04]"
                />
                <span className="hidden sm:inline-flex items-center gap-2">
                  <span className="text-[14px] font-semibold tracking-tight text-white/95">
                    FS Freight Ops
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.10] font-mono-tech text-[9px] font-medium uppercase tracking-[0.12em] text-white/50 leading-none">
                    Early Access
                  </span>
                </span>
              </button>

              <span className="text-white/20 hidden xl:inline" aria-hidden="true">
                ·
              </span>

              <div className="hidden xl:flex items-center gap-2 text-xs text-white/80 min-w-0">
                <CarrierLogo carrierId={carrier.id} size={18} />
                <span className="font-medium truncate max-w-[140px]">{carrier.name}</span>
              </div>
            </div>

            {/* Center: Dispatch | Logbook | Settings (Apple Segmented Control) */}
            <nav className="justify-self-center flex items-center p-1 rounded-full apple-segmented shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('dispatch')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  activeTab === 'dispatch'
                    ? 'apple-segmented-active text-white'
                    : 'text-white/60 hover:text-white/95'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                Dispatch
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('kneeboard')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  activeTab === 'kneeboard'
                    ? 'apple-segmented-active text-white'
                    : 'text-white/60 hover:text-white/95'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                Kneeboard
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('logbook')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  activeTab === 'logbook'
                    ? 'apple-segmented-active text-white'
                    : 'text-white/60 hover:text-white/95'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Logbook
                <span className="font-mono-tech text-[10px] opacity-75">{logs.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`px-4 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                  activeTab === 'settings'
                    ? 'apple-segmented-active text-white'
                    : 'text-white/60 hover:text-white/95'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
            </nav>

            {/* Right: Balance, UTC, KG/LBS, Simlink */}
            <div className="flex items-center gap-2 justify-self-end shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('logbook')}
                className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/25 font-mono-tech text-xs font-semibold text-emerald-300 transition-colors whitespace-nowrap"
                title="Open Logbook & Earnings"
              >
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                <span>{stats.totalEarningsUsd.toLocaleString()}</span>
              </button>

              <div className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.08] font-mono-tech text-xs text-white/80 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-white/45" />
                {utcNow}
              </div>

              <button
                type="button"
                onClick={() => setWeightUnit((u) => (u === 'KG' ? 'LBS' : 'KG'))}
                className="px-2.5 py-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] font-mono-tech text-[11px] flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                title="Toggle Weight Unit (KG / LBS)"
              >
                <span className={weightUnit === 'KG' ? 'text-white font-semibold' : 'text-white/40'}>
                  KG
                </span>
                <span className="text-white/25">/</span>
                <span className={weightUnit === 'LBS' ? 'text-white font-semibold' : 'text-white/40'}>
                  LBS
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                aria-label={soundEnabled ? 'Mute interface sound cues' : 'Enable interface sound cues'}
                title={soundEnabled ? 'Mute UI sound cues' : 'Enable UI sound cues'}
                className={`p-1.5 rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  soundEnabled
                    ? 'bg-white/[0.05] hover:bg-white/[0.11] border-white/[0.09] text-white/80 hover:text-white'
                    : 'bg-white/[0.02] hover:bg-white/[0.08] border-white/[0.07] text-white/40 hover:text-white/75'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Open Simlink & Settings"
                className={`px-2.5 py-1 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  simStatus === 'LIVE' || simStatus === 'SIM_DEMO'
                    ? 'bg-cyan-500/15 border-cyan-400/35 text-cyan-200'
                    : 'bg-white/[0.05] hover:bg-white/[0.11] border-white/[0.09] text-white/80'
                }`}
              >
                {(simStatus === 'LIVE' || simStatus === 'SIM_DEMO' || simStatus === 'CONNECTING') && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      simStatus === 'CONNECTING' ? 'bg-amber-400 animate-pulse' : 'bg-cyan-400 animate-pulse'
                    }`}
                  />
                )}
                <span className="hidden sm:inline">
                  {simStatus === 'LIVE'
                    ? isElectronApp
                      ? 'MSFS24 Live'
                      : 'Simlink Live'
                    : simStatus === 'SIM_DEMO'
                    ? 'Sim Demo'
                    : 'Simlink'}
                </span>
              </button>
            </div>
          </div>
        </SpotlightGlass>
      </header>

      {/* FLOATING GLOBE CONTROLS (TOP-RIGHT) */}
      {activeTab === 'dispatch' && (
        <div
          className={`fixed top-[80px] right-4 flex flex-col items-end gap-2 ${
            focusedCity || citySearchOpen ? 'z-30' : 'z-20'
          }`}
        >
          <div className="flex items-center gap-1 p-1 rounded-2xl apple-glass-dock">
            <button
              type="button"
              onClick={() => setShowSolar((s) => !s)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-medium flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                showSolar ? 'apple-segmented-active text-white' : 'text-white/55 hover:text-white/90'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Solar
            </button>
            <button
              type="button"
              onClick={() => setShowTracks((t) => !t)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-medium flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                showTracks ? 'apple-segmented-active text-white' : 'text-white/55 hover:text-white/90'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              Tracks
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-2xl apple-glass-dock">
            <button
              type="button"
              onClick={() => handleFocusCity(displayedFlight.origin, 3.6)}
              className={`px-2 py-1 rounded-xl text-[10px] font-mono-tech transition-colors whitespace-nowrap ${
                focusedCity?.icao === displayedFlight.origin.icao
                  ? 'bg-white/[0.16] text-white font-semibold'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.10]'
              }`}
              title={`Zoom to Departure (${displayedFlight.origin.city})`}
            >
              DEP {displayedFlight.origin.icao}
            </button>
            <button
              type="button"
              onClick={() => handleFocusCity(displayedFlight.destination, 3.6)}
              className={`px-2 py-1 rounded-xl text-[10px] font-mono-tech transition-colors whitespace-nowrap ${
                focusedCity?.icao === displayedFlight.destination.icao
                  ? 'bg-white/[0.16] text-white font-semibold'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.10]'
              }`}
              title={`Zoom to Arrival (${displayedFlight.destination.city})`}
            >
              ARR {displayedFlight.destination.icao}
            </button>
            <button
              type="button"
              onClick={() => setCitySearchOpen((o) => !o)}
              className={`px-2 py-1 rounded-xl text-[10px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                citySearchOpen
                  ? 'bg-white/[0.16] text-white'
                  : 'text-white/65 hover:text-white hover:bg-white/[0.10]'
              }`}
              title="Search & Zoom to any City"
            >
              <MapPin className="w-3 h-3" />
              City
            </button>
            <div className="w-px h-4 bg-white/12 mx-0.5" />
            <button
              type="button"
              onClick={() => setZoomCommand({ type: 'in', ts: Date.now() })}
              className="p-1.5 rounded-xl text-white/65 hover:text-white hover:bg-white/[0.10] transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomCommand({ type: 'out', ts: Date.now() })}
              className="p-1.5 rounded-xl text-white/65 hover:text-white hover:bg-white/[0.10] transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetGlobeView}
              className="p-1.5 rounded-xl text-white/65 hover:text-white hover:bg-white/[0.10] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              title="Recenter Route (R)"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          {citySearchOpen && (
            <div className="w-72 rounded-2xl apple-glass-popover p-2 space-y-2 animate-fade-in">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={citySearchQuery}
                  onChange={(e) => setCitySearchQuery(e.target.value)}
                  placeholder="Jump to city or ICAO..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl apple-glass-input text-xs text-white placeholder:text-white/40"
                />
              </div>
              <div className="px-1.5 flex items-center justify-between font-mono-tech text-[9.5px] uppercase tracking-wider text-white/45">
                <span>EFB Airport Database</span>
                <span>
                  {
                    ALL_AIRPORTS.filter((a) => {
                      const q = citySearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        a.icao.toLowerCase().includes(q) ||
                        a.iata.toLowerCase().includes(q) ||
                        a.city.toLowerCase().includes(q) ||
                        a.name.toLowerCase().includes(q) ||
                        a.region.toLowerCase().includes(q)
                      );
                    }).length
                  }{' '}
                  / {ALL_AIRPORTS.length}
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto space-y-0.5 pr-0.5">
                {ALL_AIRPORTS.filter((a) => {
                  const q = citySearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    a.icao.toLowerCase().includes(q) ||
                    a.iata.toLowerCase().includes(q) ||
                    a.city.toLowerCase().includes(q) ||
                    a.name.toLowerCase().includes(q) ||
                    a.region.toLowerCase().includes(q)
                  );
                }).map((a) => (
                  <button
                    key={a.icao}
                    type="button"
                    onClick={() => handleFocusCity(a, 3.6)}
                    className="w-full px-2.5 py-1.5 rounded-xl hover:bg-white/[0.10] flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">
                        {a.city.split(',')[0]}
                        <span className="ml-1.5 text-[9.5px] font-mono-tech text-white/35">
                          {a.region}
                        </span>
                      </div>
                      <div className="text-[10px] text-white/45 truncate">{a.name}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-tech text-[11px] font-semibold text-white/80">
                        {a.icao}
                      </div>
                      <div className="font-mono-tech text-[9px] text-white/40">{a.iata}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

        </div>
      )}

      {/* PIN-ANCHORED AIRPORT PHOTO & LIVE METAR PREVIEW */}
      {activeTab === 'dispatch' && focusedCity && !citySearchOpen && (
        <>
          <svg
            className={`fixed inset-0 z-20 pointer-events-none w-full h-full transition-opacity duration-300 ${
              focusedCardReady ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          >
            <line
              ref={focusedLeaderRef}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
              strokeDasharray="3 3"
              style={{ opacity: 0, transition: 'opacity 220ms ease' }}
            />
            <circle
              ref={focusedDotRef}
              r="3"
              fill={carrier.theme.accentText}
              style={{ opacity: 0, transition: 'opacity 220ms ease' }}
            />
          </svg>
          <div
            ref={focusedCardWrapRef}
            className={`fixed top-0 left-0 z-30 will-change-transform transition-[opacity,scale] duration-300 ease-out ${
              focusedCardReady
                ? 'opacity-100 scale-100 pointer-events-auto'
                : 'opacity-0 scale-95 pointer-events-none'
            }`}
            style={{ transform: 'translate3d(-9999px, -9999px, 0)' }}
          >
            <AirportPreviewCard
              airport={focusedCity}
              role={
                displayedFlight?.origin.icao === focusedCity.icao
                  ? 'DEP'
                  : displayedFlight?.destination.icao === focusedCity.icao
                  ? 'ARR'
                  : null
              }
              accentColor={carrier.theme.accentText}
              onClose={handleResetGlobeView}
            />
          </div>
        </>
      )}

      {/* LIVE SIMCONNECT TELEMETRY HUD STRIP (WITH ROUTE PROGRESS) */}
      {liveTelemetry && activeTab === 'dispatch' && (
        <div className="fixed top-[80px] left-[352px] z-20 hidden lg:flex flex-col gap-1.5 max-w-[calc(100vw-720px)]">
          <div className="px-4 py-2 rounded-2xl apple-glass-dock border-cyan-400/28 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tech text-[11px]">
            <span className="flex items-center gap-1.5 text-cyan-300 font-semibold whitespace-nowrap">
              <Activity className="w-3.5 h-3.5" />
              {flightPhase}
            </span>
            <span className="text-white/80 whitespace-nowrap">
              ALT {liveTelemetry.alt.toLocaleString()} FT
            </span>
            <span className="text-white/80 whitespace-nowrap">GS {liveTelemetry.gs} KT</span>
            <span className="text-white/80 whitespace-nowrap">
              HDG {String(liveTelemetry.hdg).padStart(3, '0')}°
            </span>
            <span className="text-white/80 whitespace-nowrap">
              VS {liveTelemetry.vs >= 0 ? '+' : ''}
              {liveTelemetry.vs}
            </span>
            {liveProgress && (
              <span className="text-cyan-200 whitespace-nowrap">
                {liveProgress.remainingNm.toLocaleString()} NM REM ({liveProgress.pct}%)
              </span>
            )}
            {touchdownFpm !== null && (
              <span className="text-emerald-300 font-semibold whitespace-nowrap">
                TD {touchdownFpm} FPM
              </span>
            )}
          </div>
          {liveProgress && (
            <div className="h-1 w-full rounded-full bg-white/[0.10] overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-300"
                style={{ width: `${liveProgress.pct}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* MAIN CONTENT */}
      {activeTab === 'dispatch' ? (
        <main className="relative z-10 min-h-screen pt-[80px] pb-5 px-4 flex flex-col lg:flex-row gap-4 pointer-events-none">
          {/* MOBILE / TABLET DRAWER TOGGLE */}
          <button
            type="button"
            onClick={() => setMobileRailOpen(true)}
            aria-label="Open fleet and loadsheet drawer"
            className="lg:hidden fixed top-[80px] left-4 z-20 pointer-events-auto px-3 py-1.5 rounded-2xl apple-glass-dock hover:brightness-110 text-xs font-medium text-white flex items-center gap-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45"
          >
            <PanelLeft className="w-3.5 h-3.5 text-white/80" />
            <span>Fleet &amp; Load</span>
          </button>

          {/* MOBILE / TABLET DRAWER BACKDROP */}
          {mobileRailOpen && (
            <div
              onClick={() => setMobileRailOpen(false)}
              className="lg:hidden fixed inset-0 z-40 bg-black/45 backdrop-blur-sm pointer-events-auto animate-fade-in"
              aria-hidden="true"
            />
          )}

          {/* LEFT FLOATING OPERATIONS RAIL (Slide-over drawer on < lg, unboxed on desktop) */}
          <aside
            aria-label="Fleet and loadsheet controls"
            className={`pointer-events-auto shrink-0 flex flex-col gap-3 fixed inset-y-0 left-0 z-50 w-[320px] max-w-[88vw] p-4 pt-5 efb-mobile-drawer overflow-y-auto transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] lg:static lg:translate-x-0 lg:p-0 lg:z-auto lg:w-[320px] lg:overflow-visible ${
              mobileRailOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="lg:hidden flex items-center justify-between pb-1">
              <span className="text-xs font-semibold tracking-wide text-white/85">
                Fleet &amp; Loadsheet
              </span>
              <button
                type="button"
                onClick={() => setMobileRailOpen(false)}
                aria-label="Close fleet and loadsheet drawer"
                className="p-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] text-white/80 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {/* Carrier & Airframe Selector Card */}
            <div
              ref={dropdownCardRef}
              className={`relative ${carrierMenuOpen || aircraftMenuOpen ? 'z-40' : 'z-10'}`}
            >
              <SpotlightGlass
                className="rounded-3xl p-4 space-y-4"
                accentGlow={carrier.theme.accentMuted}
              >
                {/* Carrier Dropdown */}
                <div className="relative">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-white/55 font-medium">Operating Carrier</span>
                    <span className="font-mono-tech text-[10px] text-white/45">
                      {carrier.regionTag}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCarrierMenuOpen((o) => !o);
                      setAircraftMenuOpen(false);
                    }}
                    className="w-full p-2.5 rounded-2xl apple-glass-well hover:bg-white/[0.055] flex items-center justify-between gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CarrierLogo carrierId={carrier.id} size={28} />
                      <div className="text-left min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {carrier.name}
                        </div>
                        <div className="text-[11px] text-white/55 truncate">{carrier.hq}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono-tech text-[11px] text-white/65">{carrier.id}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-white/55 transition-transform duration-200 ${
                          carrierMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {carrierMenuOpen && (
                    <div className="absolute left-0 right-0 mt-2 z-50 rounded-2xl apple-glass-popover p-1.5 space-y-0.5 max-h-[300px] overflow-y-auto animate-fade-in">
                      {CARRIERS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleSelectCarrier(c.id)}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                            c.id === carrier.id
                              ? 'bg-white/[0.14] text-white'
                              : 'text-white/80 hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CarrierLogo carrierId={c.id} size={24} />
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{c.name}</div>
                              <div className="font-mono-tech text-[10px] text-white/50">
                                {c.hubs.slice(0, 3).join(' · ')}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-tech text-[11px] text-white/65">{c.id}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between text-[10px] font-mono-tech text-white/45 px-0.5">
                    <span>Hubs</span>
                    <span>{carrier.hubs.join(' · ')}</span>
                  </div>
                </div>

                <div className="h-px bg-white/[0.08]" />

                {/* Airframe Dropdown */}
                <div className="relative">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-white/55 font-medium">Assigned Airframe</span>
                    <span className="font-mono-tech text-[10px] text-white/45">
                      {aircraft.developer} · {aircraft.icao}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAircraftMenuOpen((o) => !o);
                      setCarrierMenuOpen(false);
                    }}
                    className="w-full p-2.5 rounded-2xl apple-glass-well hover:bg-white/[0.055] flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
                  >
                    <div className="text-left min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{aircraft.name}</div>
                      <div className="font-mono-tech text-[11px] text-white/55">
                        M{aircraft.cruiseMach.toFixed(2)} · FL{aircraft.ceilingFl} ·{' '}
                        {aircraft.mainDeckPallets} PMC
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-white/55 shrink-0 transition-transform duration-200 ${
                        aircraftMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {aircraftMenuOpen && (
                    <div className="absolute left-0 right-0 mt-2 z-50 rounded-2xl apple-glass-popover p-1.5 space-y-0.5 max-h-[280px] overflow-y-auto animate-fade-in">
                      {AIRCRAFT_FLEET.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => handleSelectAircraft(a.id)}
                          className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                            a.id === aircraft.id
                              ? 'bg-white/[0.14] text-white'
                              : 'text-white/80 hover:bg-white/[0.07]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{a.name}</div>
                            <div className="text-[10px] text-white/50">{a.developer}</div>
                          </div>
                          <span className="font-mono-tech text-[11px] text-white/65">{a.icao}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Envelopes */}
                  <div className="mt-3.5 space-y-2.5">
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-white/55">Range Envelope</span>
                        <span className="font-mono-tech text-white/85">
                          {rangePct}% · {aircraft.maxRangeNm.toLocaleString()} NM
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${rangePct}%`,
                            backgroundColor: displayedFlight.rangeWarning
                              ? '#F59E0B'
                              : carrier.theme.accent,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-white/55">Payload Envelope</span>
                        <span className="font-mono-tech text-white/85">
                          {payloadPct}% · {formatWeight(aircraft.maxPayloadKg, weightUnit)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${payloadPct}%`,
                            backgroundColor: carrier.theme.accent,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </SpotlightGlass>
            </div>

            {/* Main Deck Loadsheet (Full accurate PMC pallet count, incl. 34 on 747-8F) */}
            <SpotlightGlass
              className="rounded-3xl p-4 space-y-3.5"
              accentGlow={carrier.theme.accentMuted}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/85">Main Deck Loadsheet</span>
                <span className="font-mono-tech text-[11px] text-white/55">
                  {displayedFlight.palletsLoaded}/{displayedFlight.maxPallets} PMC
                </span>
              </div>

              <div className="grid grid-cols-9 gap-1">
                {Array.from({ length: displayedFlight.maxPallets }).map((_, idx) => {
                  const isFilled = idx < displayedFlight.palletsLoaded;
                  const isNotocSlot =
                    displayedFlight.manifest.notoc &&
                    isFilled &&
                    idx >= displayedFlight.palletsLoaded - 3;
                  return (
                    <div
                      key={idx}
                      className="h-2.5 rounded-[3px] transition-colors duration-300"
                      title={
                        !isFilled
                          ? `Position ${idx + 1}: Empty`
                          : isNotocSlot
                          ? `Position ${idx + 1}: Special / NOTOC`
                          : `Position ${idx + 1}: Loaded`
                      }
                      style={{
                        backgroundColor: !isFilled
                          ? 'rgba(255,255,255,0.07)'
                          : isNotocSlot
                          ? '#F59E0B'
                          : carrier.theme.accent,
                        opacity: isFilled ? 0.92 : 1,
                      }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="p-2 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50 font-mono-tech">BURN</div>
                  <div className="font-mono-tech text-xs font-semibold text-white mt-0.5">
                    {(aircraft.fuelBurnKgHr / 1000).toFixed(1)}t/hr
                  </div>
                </div>
                <div className="p-2 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50 font-mono-tech">LOAD</div>
                  <div className="font-mono-tech text-xs font-semibold text-white mt-0.5">
                    {displayedFlight.loadPct}%
                  </div>
                </div>
                <div className="p-2 rounded-xl apple-glass-well">
                  <div className="text-[10px] text-white/50 font-mono-tech">CLASS</div>
                  <div className="font-mono-tech text-xs font-semibold text-white mt-0.5">
                    {displayedFlight.manifest.code}
                  </div>
                </div>
              </div>

              <div className="h-px bg-white/[0.08]" />

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-medium text-white/60">Recent Sectors</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('logbook')}
                    className="text-[11px] text-white/50 hover:text-white transition-colors"
                  >
                    View all →
                  </button>
                </div>
                <div className="space-y-1.5">
                  {logs.length === 0 ? (
                    <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[11px] text-white/45 text-center">
                      No sectors logged yet
                    </div>
                  ) : (
                    logs.slice(0, 2).map((l) => (
                      <div
                        key={l.id}
                        className="px-2.5 py-1.5 rounded-xl apple-glass-well flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CarrierLogo carrierId={l.carrierId} size={20} />
                          <div className="min-w-0">
                            <div className="font-mono-tech text-[11px] font-semibold text-white">
                              {l.origin} → {l.destination}
                            </div>
                            <div className="font-mono-tech text-[10px] text-white/45">
                              {l.callsign} · {l.aircraft}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-tech shrink-0">
                          <div className="text-[11px] text-emerald-400 font-semibold">
                            {formatUsd(l.payoutUsd || 0)}
                          </div>
                          <div className="text-[10px] text-white/55">
                            {l.blockHours}h · {l.landingRateFpm} fpm
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SpotlightGlass>

            {/* Flight Crew Record */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setRankModalOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setRankModalOpen(true);
                }
              }}
              className="mt-auto cursor-pointer group rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45"
              title="Preview all pilot ranks and hour requirements"
            >
              <SpotlightGlass
                className="rounded-3xl p-4 transition-all duration-200 group-hover:brightness-110"
              >
                <div className="flex items-center justify-between mb-2 text-[11px]">
                  <span className="font-medium text-white/55">Flight Crew Record</span>
                  <span className="font-mono-tech text-white/60">
                    Tier {stats.rankInfo.current.tier}/6
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PilotRankBadge tier={stats.rankInfo.current.tier} size={48} glow />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {stats.rankInfo.current.title}
                      </div>
                      <div className="text-[11px] text-white/50 truncate">
                        {stats.rankInfo.current.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tech text-lg font-bold text-white leading-none">
                      {stats.totalHours}h
                    </div>
                    <div className="font-mono-tech text-[11px] font-semibold text-emerald-400 mt-0.5">
                      {formatUsd(stats.totalEarningsUsd)}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${stats.rankInfo.pct}%`,
                      backgroundColor: carrier.theme.accent,
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] font-mono-tech">
                  <span className="text-white/45">
                    {stats.rankInfo.next
                      ? `${stats.rankInfo.hoursToNext.toFixed(1)}h to ${stats.rankInfo.next.title}`
                      : 'Maximum Fleet Rank'}
                  </span>
                  <span className="text-white/60 group-hover:text-white transition-colors">
                    Ranks ›
                  </span>
                </div>
              </SpotlightGlass>
            </div>
          </aside>

          {/* RIGHT-EDGE LIVE PIN DROP PREVIEW */}
          {pinSnapPreviewY !== null && !dispatchPinnedRight && (
            <div
              className="hidden lg:flex fixed right-4 z-30 pointer-events-none items-center justify-center rounded-3xl border border-dashed border-white/40 bg-white/[0.06] backdrop-blur-md transition-[top] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_0_40px_rgba(255,255,255,0.06)]"
              style={{
                width: PIN_CARD_WIDTH,
                height: PIN_EST_HEIGHT,
                top: pinSnapPreviewY,
              }}
            >
              <div className="flex flex-col items-center gap-1.5 text-white/85">
                <Pin className="w-4 h-4" />
                <span className="text-xs font-medium tracking-tight">Release to pin here</span>
              </div>
            </div>
          )}

          {/* BOTTOM-CENTER UNPIN HINT WHEN PULLING PINNED CARD LEFT */}
          {pullToUnpin && dispatchPinnedRight && (
            <div className="hidden lg:flex fixed bottom-5 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-2 rounded-2xl border border-dashed border-white/35 bg-white/[0.06] backdrop-blur-md text-xs font-medium text-white/85 items-center gap-2 animate-fade-in">
              <PinOff className="w-3.5 h-3.5" />
              Release to expand console
            </div>
          )}

          {/* BOTTOM DRAGGABLE / FREE RIGHT-PINNABLE DISPATCH CONSOLE */}
          <section
            className={`pointer-events-none flex-1 min-w-0 flex flex-col justify-end pt-[160px] lg:pt-0 animate-spring-up ${
              dispatchPinnedRight ? 'items-end' : 'items-center'
            }`}
          >
            <div
              ref={dispatchCardRef}
              className={`pointer-events-auto will-change-transform ${
                dispatchPinnedRight
                  ? 'w-full sm:w-[330px] max-w-[330px] lg:fixed lg:right-4 z-20'
                  : 'w-full max-w-[940px]'
              } ${
                isDraggingDispatch
                  ? 'z-40 select-none transition-none'
                  : 'z-20 transition-[top,transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
              } ${pinAnimating ? 'animate-pin-snap' : ''}`}
              style={{
                ...(dispatchPinnedRight && pinnedRightY !== null
                  ? { top: `${pinnedRightY}px` }
                  : {}),
                transform: dispatchPinnedRight
                  ? isDraggingDispatch
                    ? pullToUnpin
                      ? 'scale(0.96) translateX(-14px)'
                      : 'scale(1.015)'
                    : 'none'
                  : `translate3d(${dispatchPos.x}px, ${dispatchPos.y}px, 0)`,
              }}
            >
              <SpotlightGlass
                variant="elevated"
                className={`w-full rounded-3xl overflow-hidden transition-transform duration-200 ${
                  routePulse ? 'scale-[0.996]' : 'scale-100'
                } ${
                  isDraggingDispatch
                    ? 'ring-1 ring-white/30 shadow-[0_36px_90px_rgba(0,0,0,0.72)]'
                    : ''
                } ${pullToUnpin ? 'opacity-75 ring-1 ring-white/25' : ''}`}
              >
                {dispatchPinnedRight ? (
                  /* COMPACT PINNED RIGHT DISPATCH CARD (drag header vertically to reposition, drag left to unpin) */
                  <div className="divide-y divide-white/[0.08]">
                    <div
                      onPointerDown={handleDispatchDragStart}
                      onDoubleClick={() => {
                        const cardH = dispatchCardRef.current?.offsetHeight || PIN_EST_HEIGHT;
                        setPinnedRightY(clampPinnedTop(window.innerHeight - cardH - PIN_BOTTOM_MARGIN, cardH));
                        triggerPinAnimation();
                      }}
                      title="Drag up/down to reposition anywhere on the right · Drag left to expand · Double-click to snap bottom"
                      className={`px-4 py-2 bg-white/[0.03] flex items-center justify-between gap-2 select-none ${
                        isDraggingDispatch ? 'cursor-grabbing' : 'cursor-grab'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripHorizontal className="w-3.5 h-3.5 text-white/30 shrink-0" />
                        <CarrierLogo carrierId={carrier.id} size={18} />
                        <span
                          className="font-mono-tech text-xs font-bold truncate"
                          style={{ color: carrier.theme.accentText }}
                        >
                          {displayedFlight.callsign}
                        </span>
                        <span className="font-mono-tech text-[10px] text-white/45">
                          {aircraft.icao}
                        </span>
                        {activeFlight && (
                          <span className="font-mono-tech text-[9px] text-emerald-300">Active</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={togglePinDispatch}
                        title="Expand dispatch console (P)"
                        className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] text-[10px] font-mono-tech text-white/80 hover:text-white flex items-center gap-1 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                      >
                        <PinOff className="w-3 h-3" />
                        Unpin
                      </button>
                    </div>

                    <div className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleFocusCity(displayedFlight.origin, 3.6)}
                          className="font-mono-tech text-xl font-bold text-white hover:opacity-80 tracking-tight transition-opacity"
                          title={`Focus ${displayedFlight.origin.city}`}
                        >
                          {displayedFlight.origin.icao}
                        </button>
                        <div className="flex-1 flex flex-col items-center px-1">
                          <span className="font-mono-tech text-[10px] text-white/75">
                            {displayedFlight.distanceNm.toLocaleString()} NM ·{' '}
                            {formatBlockTime(displayedFlight.blockHours)}
                          </span>
                          <div className="w-full flex items-center gap-1.5 mt-1">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: carrier.theme.accent }}
                            />
                            <div className="flex-1 h-px bg-white/25" />
                            <Plane className="w-3 h-3 text-white/80 rotate-90 shrink-0" />
                            <div className="flex-1 h-px bg-white/25" />
                            <span className="w-1.5 h-1.5 rounded-full border border-white/50 shrink-0" />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleFocusCity(displayedFlight.destination, 3.6)}
                          className="font-mono-tech text-xl font-bold text-white hover:opacity-80 tracking-tight transition-opacity"
                          title={`Focus ${displayedFlight.destination.city}`}
                        >
                          {displayedFlight.destination.icao}
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/[0.07] font-mono-tech">
                        <div>
                          <div className="text-[9px] text-white/45">Payload</div>
                          <div className="text-[11px] font-semibold text-white mt-0.5 truncate">
                            {formatWeight(displayedFlight.payloadKg, weightUnit)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-white/45">Fuel</div>
                          <div className="text-[11px] font-semibold text-white mt-0.5 truncate">
                            {formatWeight(displayedFlight.blockFuelKg, weightUnit)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[9px] text-white/45">Payout</div>
                          <div className="text-[11px] font-semibold text-emerald-400 mt-0.5">
                            {formatUsd(displayedFlight.estimatedPayoutUsd || 0)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] font-mono-tech text-white/60 pt-1">
                        <span>
                          FL{displayedFlight.cruiseFl} · TRK {String(routeBearing).padStart(3, '0')}°
                        </span>
                        <span>
                          {displayedFlight.manifest.code} · {displayedFlight.palletsLoaded}/
                          {displayedFlight.maxPallets} PMC
                          {displayedFlight.manifest.notoc ? ' · NOTOC' : ''}
                        </span>
                      </div>

                      {displayedFlight.rangeWarning && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/12 border border-amber-400/30 text-[10px] text-amber-200 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                          <span>Exceeds nominal max range ({aircraft.maxRangeNm} NM)</span>
                        </div>
                      )}

                      <div className="pt-2 border-t border-white/[0.08] flex items-center gap-1.5">
                        {!activeFlight ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setCustomPlanOpen(true)}
                              title="Custom Flight Plan"
                              className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-white/85 transition-colors"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerGenerate(carrier, aircraft, haulId, true)}
                              title="Generate New Route (G)"
                              className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-white/85 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={simBriefUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                showToast(
                                  `Opened SimBrief dispatch for ${displayedFlight.callsign}.`
                                )
                              }
                              title="File to SimBrief"
                              className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-white/85 transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={handleLockAndDispatch}
                              style={{
                                backgroundColor: carrier.theme.accent,
                                color: carrier.theme.accentFg,
                              }}
                              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-md hover:opacity-95 transition-opacity"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Dispatch
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowReleaseDoc(true)}
                              title="View Release Sheet"
                              className="p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelFlight}
                              title="Cancel Flight"
                              className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDebriefOpen(true)}
                              style={{
                                backgroundColor: carrier.theme.accent,
                                color: carrier.theme.accentFg,
                              }}
                              className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Log ({String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:
                              {String(elapsedSec % 60).padStart(2, '0')})
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Drag Handle Bar */}
                    <div
                      onPointerDown={handleDispatchDragStart}
                      onDoubleClick={() => setDispatchPos({ x: 0, y: 0 })}
                      title="Drag to move dispatch console (double-click to reset)"
                      className={`px-5 py-1.5 border-b border-white/[0.08] bg-white/[0.03] flex items-center justify-between select-none ${
                        isDraggingDispatch ? 'cursor-grabbing' : 'cursor-grab'
                      }`}
                    >
                      <span className="text-[11px] font-medium text-white/40">Dispatch Console</span>
                      <GripHorizontal className="w-4 h-4 text-white/35" />
                      <div className="flex items-center gap-1.5">
                        {isDispatchMoved && (
                          <button
                            type="button"
                            onClick={() => setDispatchPos({ x: 0, y: 0 })}
                            className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[10px] font-mono-tech text-white/75 hover:text-white flex items-center gap-1 transition-colors"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={togglePinDispatch}
                          title="Pin compact dispatch console to the right side (P)"
                          className="px-2 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.12] text-[10px] font-mono-tech text-white/75 hover:text-white flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                        >
                          <Pin className="w-2.5 h-2.5" />
                          Pin Right
                        </button>
                      </div>
                    </div>

                    {/* Top Bar: Haul Selector + Actions */}
                    <div
                      onPointerDown={handleDispatchDragStart}
                      className={`px-5 py-3 border-b border-white/[0.09] flex flex-wrap items-center justify-between gap-3 ${
                        isDraggingDispatch ? 'cursor-grabbing' : 'cursor-grab'
                      }`}
                    >
                      <div className="flex items-center gap-1 p-1 rounded-full apple-segmented overflow-x-auto">
                        {HAUL_CATEGORIES.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            disabled={Boolean(activeFlight)}
                            onClick={() => handleSelectHaul(h.id)}
                            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                              haulId === h.id
                                ? 'apple-segmented-active text-white'
                                : 'text-white/55 hover:text-white/90'
                            }`}
                          >
                            {h.label}{' '}
                            <span className="font-mono-tech text-[10px] opacity-65 ml-0.5">
                              {h.rangeLabel}
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!activeFlight ? (
                          <>
                            <MagneticButton
                              onClick={() => setCustomPlanOpen(true)}
                              className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              Custom Plan
                            </MagneticButton>
                            <MagneticButton
                              onClick={() => triggerGenerate(carrier, aircraft, haulId, true)}
                              title="Generate a new route (G)"
                              className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Generate
                            </MagneticButton>
                            <a
                              href={simBriefUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                showToast(
                                  `Opened SimBrief dispatch for ${displayedFlight.callsign}.`
                                )
                              }
                              className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              SimBrief
                            </a>
                            <MagneticButton
                              onClick={handleLockAndDispatch}
                              style={{
                                backgroundColor: carrier.theme.accent,
                                color: carrier.theme.accentFg,
                              }}
                              className="px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-lg whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Lock &amp; Dispatch
                            </MagneticButton>
                          </>
                        ) : (
                          <>
                            <span className="font-mono-tech text-xs text-emerald-300 font-medium px-2 whitespace-nowrap">
                              Active · {String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:
                              {String(elapsedSec % 60).padStart(2, '0')}
                            </span>
                            <MagneticButton
                              onClick={() => setShowReleaseDoc(true)}
                              className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Release Sheet
                            </MagneticButton>
                            <MagneticButton
                              onClick={handleCancelFlight}
                              className="px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-medium text-rose-200 flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <X className="w-3.5 h-3.5" />
                              Cancel Flight
                            </MagneticButton>
                            <MagneticButton
                              onClick={() => setDebriefOpen(true)}
                              style={{
                                backgroundColor: carrier.theme.accent,
                                color: carrier.theme.accentFg,
                              }}
                              className="px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Complete &amp; Log
                            </MagneticButton>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Flight Overview Body */}
                    <div className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <CarrierLogo carrierId={carrier.id} size={20} />
                          <span className="font-semibold text-white">{carrier.name}</span>
                          <span className="text-white/25">·</span>
                          <span
                            className="font-mono-tech font-bold"
                            style={{ color: carrier.theme.accentText }}
                          >
                            {displayedFlight.callsign}
                          </span>
                          <span className="text-white/25">·</span>
                          <span className="font-mono-tech text-white/55">
                            {displayedFlight.registration}
                          </span>
                          {displayedFlight.isCustom && (
                            <>
                              <span className="text-white/25">·</span>
                              <span className="font-mono-tech text-cyan-300 text-[11px]">
                                Custom Charter
                              </span>
                            </>
                          )}
                        </div>
                        <div className="font-mono-tech text-white/65">
                          FL{displayedFlight.cruiseFl} · M{displayedFlight.cruiseMach.toFixed(2)} ·
                          TRK {String(routeBearing).padStart(3, '0')}° · ETA {etaUtc}
                        </div>
                      </div>

                      {/* DEP -> Vector -> ARR (clickable to zoom globe) */}
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
                        <button
                          type="button"
                          onClick={() => handleFocusCity(displayedFlight.origin, 3.6)}
                          className="text-left group focus:outline-none"
                          title={`Zoom globe to ${displayedFlight.origin.name}`}
                        >
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono-tech text-3xl font-bold tracking-tight text-white group-hover:underline decoration-white/30 underline-offset-4">
                              {displayedFlight.origin.icao}
                            </span>
                            <span className="font-mono-tech text-xs text-white/50">
                              {displayedFlight.origin.iata}
                            </span>
                          </div>
                          <div className="text-xs text-white/75 mt-0.5">
                            {displayedFlight.origin.city}
                          </div>
                          <div className="font-mono-tech text-[10px] text-white/40">
                            {formatCoord(displayedFlight.origin.lat, displayedFlight.origin.lon)}
                          </div>
                        </button>

                        <div className="flex flex-col items-center min-w-[195px]">
                          <div className="font-mono-tech text-xs font-semibold text-white mb-1.5">
                            <AnimatedNumber value={displayedFlight.distanceNm} suffix=" NM" />
                            <span className="text-white/35 mx-1.5">·</span>
                            <span>{formatBlockTime(displayedFlight.blockHours)}</span>
                          </div>
                          <div className="w-full flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: carrier.theme.accent }}
                            />
                            <div className="flex-1 h-px bg-gradient-to-r from-white/35 to-white/15" />
                            <Plane className="w-3.5 h-3.5 text-white/80 rotate-90 shrink-0" />
                            <div className="flex-1 h-px bg-gradient-to-r from-white/15 to-white/35" />
                            <span className="w-2 h-2 rounded-full border border-white/50 shrink-0" />
                          </div>
                          <div className="text-[11px] text-white/50 mt-1.5">
                            {aircraft.name} ({aircraft.icao})
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleFocusCity(displayedFlight.destination, 3.6)}
                          className="text-left sm:text-right group focus:outline-none"
                          title={`Zoom globe to ${displayedFlight.destination.name}`}
                        >
                          <div className="flex items-baseline sm:justify-end gap-2">
                            <span className="font-mono-tech text-3xl font-bold tracking-tight text-white group-hover:underline decoration-white/30 underline-offset-4">
                              {displayedFlight.destination.icao}
                            </span>
                            <span className="font-mono-tech text-xs text-white/50">
                              {displayedFlight.destination.iata}
                            </span>
                          </div>
                          <div className="text-xs text-white/75 mt-0.5">
                            {displayedFlight.destination.city}
                          </div>
                          <div className="font-mono-tech text-[10px] text-white/40">
                            {formatCoord(
                              displayedFlight.destination.lat,
                              displayedFlight.destination.lon
                            )}
                          </div>
                        </button>
                      </div>

                      {/* Bottom Telemetry Strip */}
                      <div className="pt-3.5 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
                        <div>
                          <div className="text-[11px] text-white/45">Payload</div>
                          <div className="font-mono-tech text-sm font-semibold text-white mt-0.5">
                            <AnimatedNumber
                              value={
                                weightUnit === 'LBS'
                                  ? Math.round(displayedFlight.payloadKg * KG_TO_LBS)
                                  : displayedFlight.payloadKg
                              }
                              suffix={` ${weightUnit}`}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-white/45">Est. Block Fuel</div>
                          <div className="font-mono-tech text-sm font-semibold text-white mt-0.5">
                            <AnimatedNumber
                              value={
                                weightUnit === 'LBS'
                                  ? Math.round(displayedFlight.blockFuelKg * KG_TO_LBS)
                                  : displayedFlight.blockFuelKg
                              }
                              suffix={` ${weightUnit}`}
                            />
                          </div>
                        </div>
                        <div
                          title={
                            displayedFlight.payoutBreakdown
                              ? `Base ${formatUsd(displayedFlight.payoutBreakdown.base)} + Dist ${formatUsd(displayedFlight.payoutBreakdown.distance)} + Payload ${formatUsd(displayedFlight.payoutBreakdown.payload)}${
                                  displayedFlight.payoutBreakdown.special > 0
                                    ? ` + Special ${formatUsd(displayedFlight.payoutBreakdown.special)}`
                                    : ''
                                }`
                              : 'Estimated Freight Contract Payout'
                          }
                        >
                          <div className="text-[11px] text-white/45">Est. Payout</div>
                          <div className="font-mono-tech text-sm font-semibold text-emerald-400 mt-0.5">
                            $<AnimatedNumber value={displayedFlight.estimatedPayoutUsd || 0} />
                          </div>
                          <div className="font-mono-tech text-[10px] text-white/40">
                            {displayedFlight.manifest.notoc
                              ? 'incl. NOTOC bonus'
                              : displayedFlight.payoutBreakdown?.special > 0
                              ? 'incl. priority bonus'
                              : 'contract rate'}
                          </div>
                        </div>
                        <div className="col-span-2 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-white/50 shrink-0" />
                              <span className="text-xs font-medium text-white truncate">
                                {displayedFlight.manifest.type}
                              </span>
                            </div>
                            <div className="font-mono-tech text-[10px] text-white/45 mt-0.5">
                              {displayedFlight.manifest.code}
                              {displayedFlight.manifest.unCode
                                ? ` · ${displayedFlight.manifest.unCode}`
                                : ''}{' '}
                              · {displayedFlight.palletsLoaded}/{displayedFlight.maxPallets} PMC
                              {displayedFlight.manifest.notoc ? (
                                <span className="text-amber-300 font-semibold"> · NOTOC</span>
                              ) : null}
                            </div>
                          </div>
                          <div className="text-right shrink-0 hidden sm:block">
                            <div className="font-mono-tech text-xs text-white/75">
                              {displayedFlight.loadPct}%
                            </div>
                            <div className="w-16 h-1.5 rounded-full bg-white/[0.08] mt-1 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${displayedFlight.loadPct}%`,
                                  backgroundColor: carrier.theme.accent,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {displayedFlight.rangeWarning && (
                        <div className="px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                          <span>
                            Route exceeds nominal max-payload range (
                            {aircraft.maxRangeNm.toLocaleString()} NM). Tech stop or payload
                            reduction advised.
                          </span>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </SpotlightGlass>
            </div>
          </section>
        </main>
      ) : activeTab === 'kneeboard' ? (
        <KneeboardView
          flight={displayedFlight}
          carrier={carrier}
          weightUnit={weightUnit}
          simBriefPilotId={simBriefPilotId}
          simBriefUrl={simBriefUrl}
          syncedOfp={syncedOfp}
          syncingOfp={syncingOfp}
          onSyncOfp={handleSyncOfp}
          onClearOfp={() => {
            setSyncedOfp(null);
            showToast('Cleared synced SimBrief OFP.', 'info');
          }}
          onOpenSettings={() => setActiveTab('settings')}
          onPlayClick={() => playClickSound(soundEnabledRef.current)}
        />
      ) : activeTab === 'logbook' ? (
        <LogbookView
          logs={logs}
          stats={stats}
          carrier={carrier}
          pilotName={pilotName}
          weightUnit={weightUnit}
          onOpenRankModal={() => setRankModalOpen(true)}
          onOpenManualLog={() => setManualLogOpen(true)}
          onDeleteLog={(id) => setLogs((prev) => prev.filter((item) => item.id !== id))}
        />
      ) : (
        <SettingsView
          carrier={carrier}
          pilotName={pilotName}
          setPilotName={setPilotName}
          simBriefPilotId={simBriefPilotId}
          setSimBriefPilotId={setSimBriefPilotId}
          weightUnit={weightUnit}
          setWeightUnit={setWeightUnit}
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          customLogoUrl={customLogoUrl}
          onLogoUpload={handleLogoUpload}
          onResetLogo={handleResetLogo}
          isElectronApp={isElectronApp}
          simStatus={simStatus}
          wsUrl={wsUrl}
          setWsUrl={setWsUrl}
          flightPhase={flightPhase}
          onConnectSimConnect={connectSimConnect}
          onDisconnectSimConnect={disconnectSimConnect}
          onStartSimDemo={startSimDemo}
          onDownloadBridgeScript={downloadBridgeScript}
          onSaveSimBrief={() =>
            showToast(
              `Saved profile for Capt. ${pilotName}${
                simBriefPilotId ? ` (ID: ${simBriefPilotId})` : ''
              }.`,
              'success'
            )
          }
          logsCount={logs.length}
          totalHours={stats.totalHours}
          totalEarningsUsd={stats.totalEarningsUsd}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onResetAllData={handleResetAllData}
        />
      )}

      {/* MODALS & DRAWERS */}
      {showReleaseDoc && (
        <FlightReleaseDocument
          flight={activeFlight || flight}
          carrier={carrier}
          aircraft={aircraft}
          weightUnit={weightUnit}
          pilotName={pilotName}
          pilotRank={stats.rankInfo.current.title}
          signed={releaseSigned}
          customLogoUrl={customLogoUrl}
          simBriefUrl={simBriefUrl}
          onSignAndAccept={handleSignAndAccept}
          onCancelFlight={handleCancelFlight}
          onSimBriefOpened={() =>
            showToast(`Opened SimBrief dispatch for ${(activeFlight || flight).callsign}.`)
          }
          onClose={() => setShowReleaseDoc(false)}
        />
      )}

      {manualLogOpen && (
        <ManualLogDrawer
          carrier={carrier}
          weightUnit={weightUnit}
          onAdd={(entry) => {
            setLogs((prev) => [entry, ...prev]);
            setManualLogOpen(false);
            showToast(
              `Added ${entry.callsign} (${formatUsd(entry.payoutUsd)}) to logbook.`,
              'success'
            );
          }}
          onClose={() => setManualLogOpen(false)}
        />
      )}

      {rankModalOpen && (
        <RankProgressionModal
          totalHours={stats.totalHours}
          rankInfo={stats.rankInfo}
          onClose={() => setRankModalOpen(false)}
        />
      )}

      {customPlanOpen && (
        <CustomFlightPlanModal
          carrier={carrier}
          aircraft={aircraft}
          weightUnit={weightUnit}
          initialOrigin={displayedFlight.origin.icao}
          initialDestination={displayedFlight.destination.icao}
          initialLoadPct={displayedFlight.loadPct}
          onSubmit={handleLoadCustomPlan}
          onClose={() => setCustomPlanOpen(false)}
        />
      )}

      {debriefOpen && activeFlight && (
        <DebriefModal
          flight={activeFlight}
          carrier={carrier}
          initialLandingFpm={touchdownFpm !== null ? String(touchdownFpm) : '-145'}
          onConfirm={handleCompleteFlightLog}
          onClose={() => setDebriefOpen(false)}
        />
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-2xl apple-glass-popover text-xs text-white flex items-center gap-2 animate-spring-up">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor:
                toast.tone === 'error'
                  ? '#F43F5E'
                  : toast.tone === 'success'
                  ? '#34D399'
                  : carrier.theme.accent,
            }}
          />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
