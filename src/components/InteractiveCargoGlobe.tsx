import React, { useEffect, useRef, useState } from 'react';
import {
  ALL_AIRPORTS,
  CARGO_HUBS,
  GLOBAL_FREIGHT_CORRIDORS,
  NIGHT_CITY_LIGHTS,
  WORLD_POLYGONS,
} from '../data/efbData';
import type {
  Airport,
  CargoFlight,
  Carrier,
  TelemetryPacket,
  ZoomCommand,
} from '../types/efb';
import {
  DEG2RAD,
  decodeWorldAtlasTopoJSON,
  interpolateGreatCircle,
} from '../utils/aviation';
import type { OfpWaypoint } from '../utils/simbrief';

export interface FocusedPinFrame {
  x: number;
  y: number;
  z: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

interface InteractiveCargoGlobeProps {
  flight: CargoFlight | null;
  carrier: Carrier;
  liveTelemetry: TelemetryPacket | null;
  liveTrail: { lat: number; lon: number }[];
  showSolar: boolean;
  showTracks: boolean;
  zoomCommand: ZoomCommand | null;
  focusedCity: Airport | null;
  ofpWaypoints?: OfpWaypoint[] | null;
  onSelectCity?: (airport: Airport) => void;
  onFocusedPinFrame?: (frame: FocusedPinFrame | null) => void;
}

interface HoveredHub {
  hub: Airport;
  x: number;
  y: number;
  role?: 'DEP' | 'ARR';
  pillRect?: { x: number; y: number; w: number; h: number };
}

interface GlobeInternalState {
  rotLon: number;
  rotLat: number;
  targetLon: number;
  targetLat: number;
  zoom: number;
  targetZoom: number;
  dragging: boolean;
  moved: boolean;
  downX: number;
  downY: number;
  lastX: number;
  lastY: number;
  planeT: number;
  routeDrawT: number;
  hubScreenPts: HoveredHub[];
}

export function InteractiveCargoGlobe({
  flight,
  carrier,
  liveTelemetry,
  liveTrail,
  showSolar,
  showTracks,
  zoomCommand,
  focusedCity,
  ofpWaypoints,
  onSelectCity,
  onFocusedPinFrame,
}: InteractiveCargoGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredHub, setHoveredHub] = useState<HoveredHub | null>(null);
  const [geoPolygons, setGeoPolygons] = useState<[number, number][][]>(WORLD_POLYGONS);
  const [isHighResGeo, setIsHighResGeo] = useState(false);

  // Load Natural Earth 110m then upgrade to 50m for crisp city zoom-ins
  useEffect(() => {
    let cancelled = false;
    async function loadHighResWorld() {
      try {
        const res = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
        if (!res.ok) throw new Error('Primary atlas unavailable');
        const topo = await res.json();
        const decoded = decodeWorldAtlasTopoJSON(topo);
        if (!cancelled && decoded) {
          setGeoPolygons(decoded);
          setIsHighResGeo(true);
        }
        try {
          const res50 = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json');
          if (res50.ok) {
            const topo50 = await res50.json();
            const decoded50 = decodeWorldAtlasTopoJSON(topo50);
            if (!cancelled && decoded50) {
              setGeoPolygons(decoded50);
              setIsHighResGeo(true);
            }
          }
        } catch {
          // Keep 110m atlas if 50m is unavailable
        }
        return;
      } catch {
        try {
          const res2 = await fetch(
            'https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json'
          );
          if (!res2.ok) return;
          const gj = await res2.json();
          const polys: [number, number][][] = [];
          for (const feat of gj.features || []) {
            const g = feat.geometry;
            if (!g) continue;
            if (g.type === 'Polygon' && g.coordinates?.[0]) {
              polys.push(g.coordinates[0]);
            } else if (g.type === 'MultiPolygon') {
              for (const p of g.coordinates || []) {
                if (p?.[0]) polys.push(p[0]);
              }
            }
          }
          if (!cancelled && polys.length > 20) {
            setGeoPolygons(polys);
            setIsHighResGeo(true);
          }
        } catch {
          // Stay on built-in offline WORLD_POLYGONS
        }
      }
    }
    loadHighResWorld();
    return () => {
      cancelled = true;
    };
  }, []);

  const stateRef = useRef<GlobeInternalState>({
    rotLon: 20,
    rotLat: 26,
    targetLon: 20,
    targetLat: 26,
    zoom: 1.08,
    targetZoom: 1.08,
    dragging: false,
    moved: false,
    downX: 0,
    downY: 0,
    lastX: 0,
    lastY: 0,
    planeT: 0,
    routeDrawT: 0,
    hubScreenPts: [],
  });

  // Smoothly frame globe camera toward the active flight midpoint
  useEffect(() => {
    if (!flight) return;
    const mid = interpolateGreatCircle(
      flight.origin.lat,
      flight.origin.lon,
      flight.destination.lat,
      flight.destination.lon,
      0.5
    );
    stateRef.current.targetLon = mid.lon;
    stateRef.current.targetLat = Math.max(-55, Math.min(62, mid.lat));
    stateRef.current.targetZoom = 1.08;
    stateRef.current.routeDrawT = 0;
    stateRef.current.planeT = 0;
  }, [flight?.id]);

  // Handle zoom, recenter, and smooth city focus commands
  useEffect(() => {
    if (!zoomCommand) return;
    const st = stateRef.current;
    if (zoomCommand.type === 'in') st.targetZoom = Math.min(5.2, st.targetZoom * 1.28);
    if (zoomCommand.type === 'out') st.targetZoom = Math.max(0.75, st.targetZoom / 1.28);
    if (zoomCommand.type === 'focus' && zoomCommand.target) {
      st.targetLon = zoomCommand.target.lon;
      st.targetLat = Math.max(-75, Math.min(75, zoomCommand.target.lat));
      st.targetZoom = Math.min(5.2, zoomCommand.zoom || 3.4);
    }
    if (zoomCommand.type === 'reset' && flight) {
      const mid = interpolateGreatCircle(
        flight.origin.lat,
        flight.origin.lon,
        flight.destination.lat,
        flight.destination.lon,
        0.5
      );
      st.targetLon = mid.lon;
      st.targetLat = Math.max(-55, Math.min(62, mid.lat));
      st.targetZoom = 1.08;
    }
  }, [zoomCommand, flight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = container.clientWidth;
      const h = container.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const project3D = (
      lat: number,
      lon: number,
      cx: number,
      cy: number,
      R: number,
      rotLat: number,
      rotLon: number,
      altScale = 1
    ) => {
      const phi = lat * DEG2RAD;
      const lam = (lon - rotLon) * DEG2RAD;
      const rPhi = rotLat * DEG2RAD;

      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const cosLam = Math.cos(lam);
      const sinLam = Math.sin(lam);

      const x = cosPhi * sinLam;
      const y = sinPhi * Math.cos(rPhi) - cosPhi * cosLam * Math.sin(rPhi);
      const z = sinPhi * Math.sin(rPhi) + cosPhi * cosLam * Math.cos(rPhi);

      return {
        x: cx + x * R * altScale,
        y: cy - y * R * altScale,
        z,
        visible: z > -0.04,
      };
    };

    const render = () => {
      const st = stateRef.current;
      const w = container.clientWidth;
      const h = container.clientHeight;

      if (!st.dragging) {
        let dLon = st.targetLon - st.rotLon;
        if (dLon > 180) dLon -= 360;
        if (dLon < -180) dLon += 360;
        st.rotLon += dLon * 0.068;
        st.rotLat += (st.targetLat - st.rotLat) * 0.068;
      }
      st.zoom += (st.targetZoom - st.zoom) * 0.11;
      st.routeDrawT = Math.min(1, st.routeDrawT + (reducedMotion ? 1 : 0.022));
      if (!reducedMotion) {
        st.planeT = (st.planeT + 0.002) % 1;
      } else {
        st.planeT = 0.5;
      }

      ctx.clearRect(0, 0, w, h);

      const isDesktop = w >= 1024;
      const cx = isDesktop ? w * 0.58 : w * 0.5;
      const cy = isDesktop ? h * 0.42 : h * 0.36;
      const R = Math.min(w, h) * 0.36 * st.zoom;

      const hubMap = new Map(CARGO_HUBS.map((hb) => [hb.icao, hb]));
      const accent = carrier.theme.accent;
      const routeGlow = carrier.theme.routeGlow;

      // Solar sub-point calculation (UTC)
      const now = new Date();
      const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
      const sunLon = (12 - utcHours) * 15;
      const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
      const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
      const sunLat = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
      const sunVec = {
        x: Math.cos(sunLat * DEG2RAD) * Math.cos(sunLon * DEG2RAD),
        y: Math.cos(sunLat * DEG2RAD) * Math.sin(sunLon * DEG2RAD),
        z: Math.sin(sunLat * DEG2RAD),
      };

      const isNightAt = (lat: number, lon: number) => {
        const vx = Math.cos(lat * DEG2RAD) * Math.cos(lon * DEG2RAD);
        const vy = Math.cos(lat * DEG2RAD) * Math.sin(lon * DEG2RAD);
        const vz = Math.sin(lat * DEG2RAD);
        return vx * sunVec.x + vy * sunVec.y + vz * sunVec.z < -0.05;
      };

      {
        const rimGrad = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.18);
        rimGrad.addColorStop(0, 'rgba(0,0,0,0)');
        rimGrad.addColorStop(0.55, carrier.theme.globeRim);
        rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
        ctx.fill();

        const sunP = project3D(sunLat, sunLon, cx, cy, R, st.rotLat, st.rotLon);
        const lightX = showSolar ? cx + (sunP.x - cx) * 0.45 : cx - R * 0.28;
        const lightY = showSolar ? cy + (sunP.y - cy) * 0.45 : cy - R * 0.28;
        const sphereGrad = ctx.createRadialGradient(lightX, lightY, R * 0.08, cx, cy, R);
        sphereGrad.addColorStop(0, '#132036');
        sphereGrad.addColorStop(0.55, '#0A1220');
        sphereGrad.addColorStop(1, '#050810');
        ctx.fillStyle = sphereGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.clip();

        // Graticule grid
        for (let lat = -75; lat <= 75; lat += 15) {
          ctx.strokeStyle =
            lat === 0 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.035)';
          ctx.lineWidth = lat === 0 ? 0.9 : 0.6;
          ctx.beginPath();
          let started = false;
          for (let lon = -180; lon <= 180; lon += 5) {
            const p = project3D(lat, lon, cx, cy, R, st.rotLat, st.rotLon);
            if (p.visible) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }
        for (let lon = -180; lon < 180; lon += 15) {
          ctx.strokeStyle =
            lon === 0 ? 'rgba(255, 255, 255, 0.075)' : 'rgba(255, 255, 255, 0.032)';
          ctx.lineWidth = lon === 0 ? 0.85 : 0.6;
          ctx.beginPath();
          let started = false;
          for (let lat = -84; lat <= 84; lat += 5) {
            const p = project3D(lat, lon, cx, cy, R, st.rotLat, st.rotLon);
            if (p.visible) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.stroke();
        }

        // Land polygons
        const landGrad = ctx.createRadialGradient(lightX, lightY, R * 0.05, cx, cy, R * 1.05);
        landGrad.addColorStop(0, '#24344D');
        landGrad.addColorStop(0.55, '#192437');
        landGrad.addColorStop(1, '#111827');
        ctx.fillStyle = landGrad;
        ctx.strokeStyle = isHighResGeo ? 'rgba(165, 194, 232, 0.28)' : 'rgba(148, 175, 214, 0.30)';
        ctx.lineWidth = isHighResGeo ? 0.72 : 1;
        ctx.lineJoin = 'round';

        for (const poly of geoPolygons) {
          let hasFront = false;
          const pts = new Array(poly.length);
          for (let i = 0; i < poly.length; i++) {
            const [lon, lat] = poly[i];
            const p = project3D(lat, lon, cx, cy, R, st.rotLat, st.rotLon);
            if (p.z > 0.01) hasFront = true;
            pts[i] = p;
          }
          if (!hasFront) continue;

          ctx.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            let px = p.x;
            let py = p.y;
            if (p.z < 0) {
              const dx = p.x - cx;
              const dy = p.y - cy;
              const len = Math.hypot(dx, dy) || 1;
              px = cx + (dx / len) * R;
              py = cy + (dy / len) * R;
            }
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          let penDown = false;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p.z > -0.02) {
              if (!penDown) {
                ctx.moveTo(p.x, p.y);
                penDown = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              penDown = false;
            }
          }
          ctx.stroke();
        }

        // Solar terminator + night city lights
        if (showSolar) {
          const antiX = cx - (sunP.x - cx) * 0.92;
          const antiY = cy - (sunP.y - cy) * 0.92;
          const nightGrad = ctx.createRadialGradient(antiX, antiY, R * 0.12, antiX, antiY, R * 1.42);
          nightGrad.addColorStop(0, 'rgba(2, 4, 10, 0.66)');
          nightGrad.addColorStop(0.58, 'rgba(4, 8, 18, 0.36)');
          nightGrad.addColorStop(0.8, 'rgba(12, 24, 48, 0.10)');
          nightGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = nightGrad;
          ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

          for (const [lat, lon] of NIGHT_CITY_LIGHTS) {
            if (!isNightAt(lat, lon)) continue;
            const p = project3D(lat, lon, cx, cy, R, st.rotLat, st.rotLon);
            if (p.z > 0.05) {
              ctx.fillStyle = 'rgba(255, 196, 102, 0.24)';
              ctx.beginPath();
              ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = 'rgba(255, 228, 165, 0.88)';
              ctx.beginPath();
              ctx.arc(p.x, p.y, 1.25, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // Global freight corridors
        if (showTracks) {
          ctx.save();
          ctx.setLineDash([3, 5]);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
          ctx.lineWidth = 0.9;
          for (const [oCode, dCode] of GLOBAL_FREIGHT_CORRIDORS) {
            const o = hubMap.get(oCode);
            const d = hubMap.get(dCode);
            if (!o || !d) continue;
            ctx.beginPath();
            let started = false;
            for (let s = 0; s <= 24; s++) {
              const pt = interpolateGreatCircle(o.lat, o.lon, d.lat, d.lon, s / 24);
              const p = project3D(pt.lat, pt.lon, cx, cy, R, st.rotLat, st.rotLon);
              if (p.z > 0) {
                if (!started) {
                  ctx.moveTo(p.x, p.y);
                  started = true;
                } else {
                  ctx.lineTo(p.x, p.y);
                }
              } else {
                started = false;
              }
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.restore();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.stroke();
      }

      const proj = (lat: number, lon: number, altScale = 1) =>
        project3D(lat, lon, cx, cy, R, st.rotLat, st.rotLon, altScale);

      // Draw airports & dynamic labels when zoomed in
      const screenPts: HoveredHub[] = [];
      const drawnLabels: { x: number; y: number }[] = [];
      const showCityLabels = st.zoom >= 1.85;
      const airportsToDraw = st.zoom >= 1.5 ? ALL_AIRPORTS : CARGO_HUBS;

      for (const hub of airportsToDraw) {
        const p = proj(hub.lat, hub.lon);
        if (p.z > 0.04) {
          const isCarrierHub = carrier.hubs.includes(hub.icao);
          const isFocused = focusedCity?.icao === hub.icao;
          const dotRadius = isFocused ? 4 : isCarrierHub ? 2.5 : st.zoom >= 2.2 ? 2.1 : 1.5;

          ctx.fillStyle = isFocused
            ? accent
            : isCarrierHub
            ? 'rgba(255,255,255,0.82)'
            : 'rgba(148,163,184,0.48)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, dotRadius, 0, Math.PI * 2);
          ctx.fill();
          screenPts.push({
            hub,
            x: p.x,
            y: p.y,
            role:
              flight && flight.origin.icao === hub.icao
                ? 'DEP'
                : flight && flight.destination.icao === hub.icao
                ? 'ARR'
                : undefined,
          });

          if (showCityLabels && p.z > 0.25 && !isFocused) {
            const isFlightEndpoint =
              flight && (flight.origin.icao === hub.icao || flight.destination.icao === hub.icao);
            if (!isFlightEndpoint) {
              const tooClose = drawnLabels.some(
                (lbl) => Math.abs(lbl.x - p.x) < 96 && Math.abs(lbl.y - p.y) < 18
              );
              if (!tooClose) {
                const shortCity = hub.city.split(',')[0];
                ctx.font = '500 10px "JetBrains Mono", monospace';
                ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
                ctx.fillText(`${hub.icao} ${shortCity}`, p.x + 7, p.y + 3);
                drawnLabels.push({ x: p.x, y: p.y });
              }
            }
          }
        }
      }
      st.hubScreenPts = screenPts;

      // Focused city terminal radar rings
      if (focusedCity) {
        const fp = proj(focusedCity.lat, focusedCity.lon, 1.004);
        onFocusedPinFrame?.({ x: fp.x, y: fp.y, z: fp.z, cx, cy, w, h });
        if (fp.z > 0.05) {
          const ringScale = Math.max(18, Math.min(64, st.zoom * 14));
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, ringScale, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = accent;
          ctx.globalAlpha = 0.65;
          ctx.setLineDash([]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, ringScale * 0.48, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = 1;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        onFocusedPinFrame?.(null);
      }

      // Active flight route arc (real SimBrief OFP waypoints when synced, otherwise great-circle)
      if (flight) {
        const useOfpRoute = Boolean(ofpWaypoints && ofpWaypoints.length >= 2);
        const routePts: { lat: number; lon: number }[] = useOfpRoute
          ? ofpWaypoints!
          : Array.from({ length: 65 }, (_, i) =>
              interpolateGreatCircle(
                flight.origin.lat,
                flight.origin.lon,
                flight.destination.lat,
                flight.destination.lon,
                i / 64
              )
            );
        const lastIdx = routePts.length - 1;
        const maxIdx = Math.max(1, Math.floor(lastIdx * st.routeDrawT));

        {
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= maxIdx; i++) {
            const pt = routePts[i];
            const p = proj(pt.lat, pt.lon, 1);
            if (p.z > -0.02) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        ctx.save();
        ctx.shadowColor = routeGlow;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        let started = false;
        const arcPeak = useOfpRoute ? 0.032 : 0.065;
        for (let i = 0; i <= maxIdx; i++) {
          const t = lastIdx > 0 ? i / lastIdx : 0;
          const pt = routePts[i];
          const altScale = 1 + Math.sin(t * Math.PI) * arcPeak;
          const p = proj(pt.lat, pt.lon, altScale);
          if (p.z > -0.02) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
        ctx.restore();

        // Subtle waypoint dots along synced SimBrief airway route
        if (useOfpRoute && st.routeDrawT > 0.85) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          for (let i = 1; i < lastIdx; i++) {
            const t = i / lastIdx;
            const pt = routePts[i];
            const p = proj(pt.lat, pt.lon, 1 + Math.sin(t * Math.PI) * arcPeak);
            if (p.z > 0.08) {
              ctx.beginPath();
              ctx.arc(p.x, p.y, 1.45, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // TOC / TOD markers
        if (st.routeDrawT > 0.85) {
          for (const [tVal, label] of [
            [0.16, 'TOC'],
            [0.84, 'TOD'],
          ] as const) {
            const pt = interpolateGreatCircle(
              flight.origin.lat,
              flight.origin.lon,
              flight.destination.lat,
              flight.destination.lon,
              tVal
            );
            const p = proj(pt.lat, pt.lon, 1 + Math.sin(tVal * Math.PI) * arcPeak);
            if (p.z > 0.05) {
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.font = '600 9px "JetBrains Mono", monospace';
              ctx.fillStyle = 'rgba(255,255,255,0.78)';
              ctx.fillText(label, p.x + 6, p.y - 4);
            }
          }
        }

        // Animated aircraft chevron when no live SimConnect position
        if (!liveTelemetry && st.routeDrawT > 0.9) {
          const t = st.planeT;
          const pt1 = interpolateGreatCircle(
            flight.origin.lat,
            flight.origin.lon,
            flight.destination.lat,
            flight.destination.lon,
            t
          );
          const pt2 = interpolateGreatCircle(
            flight.origin.lat,
            flight.origin.lon,
            flight.destination.lat,
            flight.destination.lon,
            Math.min(1, t + 0.015)
          );
          const altScale = 1 + Math.sin(t * Math.PI) * arcPeak;
          const p1 = proj(pt1.lat, pt1.lon, altScale);
          const p2 = proj(pt2.lat, pt2.lon, altScale);
          if (p1.z > 0.04) {
            const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
            ctx.save();
            ctx.translate(p1.x, p1.y);
            ctx.rotate(ang);
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.moveTo(6.5, 0);
            ctx.lineTo(-4, -3.5);
            ctx.lineTo(-2, 0);
            ctx.lineTo(-4, 3.5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        // DEP & ARR tags
        for (const [tag, hub] of [
          ['DEP', flight.origin],
          ['ARR', flight.destination],
        ] as const) {
          const p = proj(hub.lat, hub.lon, 1.005);
          if (p.z > 0.02) {
            const pulse = reducedMotion ? 6 : 5 + Math.sin(performance.now() * 0.004) * 2;
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
            ctx.fill();

            const text = `${tag}  ${hub.icao}`;
            ctx.font = '600 10px "JetBrains Mono", monospace';
            const tw = ctx.measureText(text).width;
            const bx = p.x + 10;
            const by = p.y - 10;
            ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(bx, by, tw + 14, 19, 6);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,255,255,0.58)';
            ctx.fillText(tag, bx + 6, by + 13);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(hub.icao, bx + 32, by + 13);

            // Always register active route endpoints so clicking DEP/ARR dots or tags opens preview
            screenPts.push({
              hub,
              x: p.x,
              y: p.y,
              role: tag,
              pillRect: { x: bx, y: by, w: tw + 14, h: 19 },
            });
          }
        }
      }

      // Live SimConnect breadcrumb trail
      if (liveTrail && liveTrail.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#22D3EE';
        ctx.shadowColor = 'rgba(34, 211, 238, 0.65)';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        let started = false;
        for (const pt of liveTrail) {
          const p = proj(pt.lat, pt.lon, 1.02);
          if (p.z > 0) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      // Live SimConnect aircraft marker
      if (liveTelemetry) {
        const p = proj(liveTelemetry.lat, liveTelemetry.lon, 1.025);
        if (p.z > 0) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(((liveTelemetry.hdg || 0) - 90) * DEG2RAD);
          ctx.fillStyle = '#22D3EE';
          ctx.shadowColor = '#22D3EE';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-5, -5);
          ctx.lineTo(-2.5, 0);
          ctx.lineTo(-5, 5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [
    flight,
    carrier,
    liveTelemetry,
    liveTrail,
    showSolar,
    showTracks,
    geoPolygons,
    isHighResGeo,
    focusedCity,
    ofpWaypoints,
    onFocusedPinFrame,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stateRef.current.dragging = true;
    stateRef.current.moved = false;
    stateRef.current.downX = e.clientX;
    stateRef.current.downY = e.clientY;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (st.dragging) {
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      if (Math.hypot(e.clientX - st.downX, e.clientY - st.downY) > 5) {
        st.moved = true;
      }
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      const dragFactor = 0.32 / Math.max(1, st.zoom * 0.72);
      st.rotLon -= dx * dragFactor;
      if (st.rotLon > 180) st.rotLon -= 360;
      if (st.rotLon < -180) st.rotLon += 360;
      st.rotLat = Math.max(-75, Math.min(75, st.rotLat + dy * dragFactor));
      st.targetLon = st.rotLon;
      st.targetLat = st.rotLat;
      return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let found: HoveredHub | null = null;
    // Check active route DEP/ARR pins and label pills first (reverse order prioritizes endpoints)
    for (let i = st.hubScreenPts.length - 1; i >= 0; i--) {
      const pt = st.hubScreenPts[i];
      const hitRadius = pt.role ? 16 : 12;
      const hitPill =
        pt.pillRect &&
        mx >= pt.pillRect.x - 3 &&
        mx <= pt.pillRect.x + pt.pillRect.w + 3 &&
        my >= pt.pillRect.y - 3 &&
        my <= pt.pillRect.y + pt.pillRect.h + 3;
      if (hitPill || Math.hypot(pt.x - mx, pt.y - my) < hitRadius) {
        found = pt;
        break;
      }
    }
    setHoveredHub(found);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    const wasClick = st.dragging && !st.moved;
    st.dragging = false;

    if (wasClick && onSelectCity) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      for (let i = st.hubScreenPts.length - 1; i >= 0; i--) {
        const pt = st.hubScreenPts[i];
        const hitRadius = pt.role ? 18 : 14;
        const hitPill =
          pt.pillRect &&
          mx >= pt.pillRect.x - 4 &&
          mx <= pt.pillRect.x + pt.pillRect.w + 4 &&
          my >= pt.pillRect.y - 4 &&
          my <= pt.pillRect.y + pt.pillRect.h + 4;
        if (hitPill || Math.hypot(pt.x - mx, pt.y - my) < hitRadius) {
          onSelectCity(pt.hub);
          break;
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.88 : 1.14;
    stateRef.current.targetZoom = Math.max(0.75, Math.min(5.2, stateRef.current.targetZoom * factor));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        stateRef.current.dragging = false;
        setHoveredHub(null);
      }}
      onWheel={handleWheel}
      className={`fixed inset-0 z-0 select-none ${
        hoveredHub ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      {hoveredHub && (
        <div
          className="pointer-events-none fixed z-30 px-2.5 py-1.5 rounded-xl bg-[#0D1119]/95 border border-white/15 backdrop-blur-xl shadow-xl"
          style={{ left: hoveredHub.x + 14, top: hoveredHub.y - 12 }}
        >
          <div className="flex items-center gap-1.5">
            {hoveredHub.role && (
              <span className="px-1 py-0.2 rounded bg-white/12 font-mono-tech text-[9px] font-semibold text-white/90">
                {hoveredHub.role}
              </span>
            )}
            <span className="font-mono-tech text-xs font-semibold text-white">
              {hoveredHub.hub.icao}
            </span>
            <span className="font-mono-tech text-[10px] text-white/50">{hoveredHub.hub.iata}</span>
          </div>
          <div className="text-[11px] text-white/80">{hoveredHub.hub.name}</div>
          <div className="text-[10px] text-white/45 mt-0.5">Click for photo & live METAR</div>
        </div>
      )}
    </div>
  );
}
