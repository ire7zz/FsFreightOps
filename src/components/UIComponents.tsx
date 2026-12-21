import React, { useEffect, useRef, useState } from 'react';

type GlassVariant = 'regular' | 'elevated' | 'dock';

interface SpotlightGlassProps {
  children: React.ReactNode;
  className?: string;
  /** Optional subtle carrier tint along the top rim (kept calm, never a neon glow) */
  accentGlow?: string;
  bgClass?: string;
  blurClass?: string;
  variant?: GlassVariant;
  style?: React.CSSProperties;
}

const VARIANT_CLASS: Record<GlassVariant, string> = {
  regular: 'apple-glass',
  elevated: 'apple-glass-elevated',
  dock: 'apple-glass-dock',
};

export function SpotlightGlass({
  children,
  className = '',
  variant = 'regular',
  style = {},
}: SpotlightGlassProps) {
  return (
    <div style={style} className={`${VARIANT_CLASS[variant]} ${className}`}>
      <div className="relative z-10">{children}</div>
    </div>
  );
}

interface MagneticButtonProps {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit' | 'reset';
}

export function MagneticButton({
  children,
  onClick,
  className = '',
  style = {},
  disabled = false,
  title,
  type = 'button',
}: MagneticButtonProps) {
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      style={style}
      className={`transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${className}`}
    >
      {children}
    </button>
  );
}

interface AnimatedNumberProps {
  value: number;
  suffix?: string;
}

export function AnimatedNumber({ value, suffix = '' }: AnimatedNumberProps) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    let rafId = 0;
    const duration = 360;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className="font-mono-tech tabular-nums">
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}
