interface FsFreightOpsLogoProps {
  size?: number;
  customLogoUrl?: string | null;
  tone?: 'light' | 'dark';
  className?: string;
}

export function FsFreightOpsLogo({
  size = 44,
  customLogoUrl = null,
  tone = 'light',
  className = '',
}: FsFreightOpsLogoProps) {
  const height = Math.round(size / 1.618);
  const src = customLogoUrl || '/assets/fsfreight-logo.png';

  return (
    <img
      src={src}
      alt="FS Freight Ops"
      draggable={false}
      style={{ width: size, height }}
      className={`shrink-0 object-contain select-none ${
        tone === 'dark' ? 'brightness-0' : ''
      } ${className}`}
    />
  );
}

interface CarrierLogoProps {
  carrierId: string;
  size?: number;
}

interface CarrierLogoConfig {
  src: string;
  alt: string;
  bg: string;
  /** Width multiplier relative to height so wordmarks stay crisp and legible */
  ratio: number;
  pad: number;
  ring?: string;
}

const CARRIER_LOGOS: Record<string, CarrierLogoConfig> = {
  UAE: {
    src: '/assets/logos/uae.svg',
    alt: 'Emirates SkyCargo',
    bg: '#FFFFFF',
    ratio: 1.0,
    pad: 0.08,
    ring: 'rgba(0,0,0,0.08)',
  },
  BCS: {
    src: '/assets/logos/bcs.svg',
    alt: 'DHL Aviation',
    bg: '#FFCC00',
    ratio: 1.65,
    pad: 0.1,
    ring: 'rgba(0,0,0,0.10)',
  },
  QTR: {
    src: '/assets/logos/qtr.svg',
    alt: 'Qatar Airways Cargo',
    bg: '#FFFFFF',
    ratio: 1.65,
    pad: 0.1,
    ring: 'rgba(0,0,0,0.08)',
  },
  UPS: {
    src: '/assets/logos/ups.svg',
    alt: 'UPS Airlines',
    bg: 'transparent',
    ratio: 0.92,
    pad: 0,
  },
  FDX: {
    src: '/assets/logos/fdx.svg',
    alt: 'FedEx Express',
    bg: '#FFFFFF',
    ratio: 1.48,
    pad: 0.1,
    ring: 'rgba(0,0,0,0.08)',
  },
  GTI: {
    src: '/assets/logos/gti.svg',
    alt: 'Atlas Air',
    bg: '#FFFFFF',
    ratio: 1.65,
    pad: 0.1,
    ring: 'rgba(0,0,0,0.08)',
  },
  CLX: {
    src: '/assets/logos/clx.svg',
    alt: 'Cargolux',
    bg: '#FFFFFF',
    ratio: 1.65,
    pad: 0.1,
    ring: 'rgba(0,0,0,0.08)',
  },
};

export function CarrierLogo({ carrierId, size = 28 }: CarrierLogoProps) {
  const cfg = CARRIER_LOGOS[carrierId] || CARRIER_LOGOS.CLX;
  const height = size;
  const width = Math.round(size * cfg.ratio);
  const padPx = Math.max(cfg.pad === 0 ? 0 : 2, Math.round(size * cfg.pad));
  const radius = Math.max(4, Math.round(size * 0.22));

  if (cfg.bg === 'transparent') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 select-none"
        style={{ width, height }}
      >
        <img
          src={cfg.src}
          alt={cfg.alt}
          draggable={false}
          loading="eager"
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center shrink-0 select-none overflow-hidden shadow-xs"
      style={{
        width,
        height,
        padding: `${padPx}px`,
        borderRadius: `${radius}px`,
        backgroundColor: cfg.bg,
        boxShadow: cfg.ring ? `inset 0 0 0 1px ${cfg.ring}` : undefined,
      }}
    >
      <img
        src={cfg.src}
        alt={cfg.alt}
        draggable={false}
        loading="eager"
        className="w-full h-full object-contain"
      />
    </span>
  );
}

const RANK_BADGE_IMAGES: Record<number, string> = {
  1: '/assets/ranks/tier1.png',
  2: '/assets/ranks/tier2.png',
  3: '/assets/ranks/tier3.png',
  4: '/assets/ranks/tier4.png',
  5: '/assets/ranks/tier5.png',
  6: '/assets/ranks/tier6.png',
};

const RANK_GLOW: Record<number, string> = {
  1: 'rgba(148, 163, 184, 0.16)',
  2: 'rgba(218, 188, 128, 0.20)',
  3: 'rgba(234, 190, 96, 0.24)',
  4: 'rgba(245, 196, 78, 0.28)',
  5: 'rgba(245, 196, 78, 0.34)',
  6: 'rgba(251, 191, 36, 0.40)',
};

interface PilotRankBadgeProps {
  tier?: number;
  size?: number;
  locked?: boolean;
  glow?: boolean;
  className?: string;
}

export function PilotRankBadge({
  tier = 1,
  size = 44,
  locked = false,
  glow = false,
  className = '',
}: PilotRankBadgeProps) {
  const safeTier = Math.min(6, Math.max(1, Math.round(tier)));
  const src = RANK_BADGE_IMAGES[safeTier];
  const glowColor = RANK_GLOW[safeTier];

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label={`Tier ${safeTier} Pilot Rank Badge`}
    >
      {glow && !locked && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[-18%] rounded-full blur-xl opacity-80"
          style={{
            background: `radial-gradient(circle, ${glowColor} 0%, transparent 70%)`,
          }}
        />
      )}
      <img
        src={src}
        alt={`Tier ${safeTier} Pilot Epaulette`}
        draggable={false}
        className={`relative w-full h-full object-contain transition-all duration-300 ${
          locked
            ? 'grayscale opacity-40 brightness-75'
            : 'opacity-100 drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]'
        }`}
      />
    </span>
  );
}
