import { useEffect, useRef, useState } from 'react';

export type HealthBarTone = 'player' | 'ally' | 'enemy';

export interface ArcaneHealthBarProps {
  name: string;
  subtitle?: string;
  hp: number;
  maxHp: number;
  tone: HealthBarTone;
  align?: 'left' | 'right';
  compact?: boolean;
  shieldSec?: number;
  ko?: boolean;
  isBoss?: boolean;
}

const TONE_PALETTE: Record<
  HealthBarTone,
  {
    frameBorder: string;
    frameGlow: string;
    crestBg: string;
    crestBorder: string;
    crestIconColor: string;
    fillGradient: string;
    lowFillGradient: string;
    trailGradient: string;
    hpTextClass: string;
    tipGlow: string;
  }
> = {
  player: {
    frameBorder: 'rgba(212, 175, 55, 0.55)',
    frameGlow: 'rgba(16, 185, 129, 0.22)',
    crestBg: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)',
    crestBorder: 'rgba(167, 243, 208, 0.78)',
    crestIconColor: '#ecfdf5',
    fillGradient: 'linear-gradient(90deg, #047857 0%, #10b981 55%, #34d399 88%, #a7f3d0 100%)',
    lowFillGradient: 'linear-gradient(90deg, #991b1b 0%, #ef4444 65%, #fca5a5 100%)',
    trailGradient: 'linear-gradient(90deg, #f59e0b 0%, #fde68a 100%)',
    hpTextClass: 'text-emerald-200',
    tipGlow: 'rgba(167, 243, 208, 0.95)',
  },
  ally: {
    frameBorder: 'rgba(125, 211, 252, 0.5)',
    frameGlow: 'rgba(56, 189, 248, 0.2)',
    crestBg: 'linear-gradient(135deg, #075985 0%, #38bdf8 100%)',
    crestBorder: 'rgba(186, 230, 253, 0.75)',
    crestIconColor: '#f0f9ff',
    fillGradient: 'linear-gradient(90deg, #0369a1 0%, #0ea5e9 55%, #38bdf8 88%, #bae6fd 100%)',
    lowFillGradient: 'linear-gradient(90deg, #991b1b 0%, #ef4444 65%, #fca5a5 100%)',
    trailGradient: 'linear-gradient(90deg, #f59e0b 0%, #fde68a 100%)',
    hpTextClass: 'text-sky-200',
    tipGlow: 'rgba(186, 230, 253, 0.92)',
  },
  enemy: {
    frameBorder: 'rgba(212, 175, 55, 0.55)',
    frameGlow: 'rgba(244, 63, 94, 0.24)',
    crestBg: 'linear-gradient(135deg, #881337 0%, #f43f5e 100%)',
    crestBorder: 'rgba(253, 164, 175, 0.78)',
    crestIconColor: '#fff1f2',
    fillGradient: 'linear-gradient(270deg, #9f1239 0%, #e11d48 52%, #fb7185 88%, #fecdd3 100%)',
    lowFillGradient: 'linear-gradient(270deg, #7f1d1d 0%, #dc2626 60%, #fca5a5 100%)',
    trailGradient: 'linear-gradient(270deg, #f59e0b 0%, #fef08a 100%)',
    hpTextClass: 'text-rose-200',
    tipGlow: 'rgba(254, 205, 211, 0.95)',
  },
};

export function ArcaneHealthBar({
  name,
  subtitle,
  hp,
  maxHp,
  tone,
  align = 'left',
  compact = false,
  shieldSec = 0,
  ko = false,
  isBoss = false,
}: ArcaneHealthBarProps) {
  const safeMax = Math.max(1, maxHp);
  const clampedHp = Math.max(0, Math.min(safeMax, hp));
  const pct = (clampedHp / safeMax) * 100;

  const [trailPct, setTrailPct] = useState(pct);
  const prevPctRef = useRef(pct);

  useEffect(() => {
    const prev = prevPctRef.current;
    prevPctRef.current = pct;
    if (pct >= prev) {
      setTrailPct(pct);
      return;
    }
    const timer = window.setTimeout(() => {
      setTrailPct(pct);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [pct]);

  const palette = TONE_PALETTE[tone];
  const isRight = align === 'right';
  const isLow = !ko && pct > 0 && pct <= 25;
  const hasShield = shieldSec > 0 && !ko;

  const outerClip = isRight
    ? 'polygon(0% 0%, calc(100% - 10px) 0%, 100% 50%, calc(100% - 10px) 100%, 8px 100%, 0% calc(100% - 6px))'
    : 'polygon(10px 0%, 100% 0%, 100% calc(100% - 6px), calc(100% - 8px) 100%, 10px 100%, 0% 50%)';

  const innerClip = isRight
    ? 'polygon(1px 1px, calc(100% - 10px) 1px, calc(100% - 2px) 50%, calc(100% - 10px) calc(100% - 1px), 8px calc(100% - 1px), 1px calc(100% - 6px))'
    : 'polygon(10px 1px, calc(100% - 1px) 1px, calc(100% - 1px) calc(100% - 6px), calc(100% - 8px) calc(100% - 1px), 10px calc(100% - 1px), 2px 50%)';

  const activeGradient = isLow ? palette.lowFillGradient : palette.fillGradient;

  return (
    <div
      data-health-bar={tone}
      className={`select-none transition-opacity duration-200 ${ko ? 'opacity-55 saturate-50' : 'opacity-100'}`}
    >
      {/* Top Nameplate & Numeric HP Readout */}
      <div
        className={`flex items-center justify-between gap-2 leading-none ${
          compact ? 'h-4 mb-1' : 'h-[18px] sm:h-5 mb-1.5'
        } ${isRight ? 'flex-row-reverse' : ''}`}
        style={{ textShadow: '0 1px 4px rgba(0, 0, 0, 0.92)' }}
      >
        <div className={`flex items-center gap-1.5 min-w-0 ${isRight ? 'flex-row-reverse' : ''}`}>
          {/* Diamond Arcane Emblem */}
          <span
            aria-hidden="true"
            className={`shrink-0 rotate-45 inline-flex items-center justify-center ${
              compact ? 'w-2.5 h-2.5' : 'w-3 h-3'
            }`}
            style={{
              background: hasShield
                ? 'linear-gradient(135deg, #0284c7 0%, #67e8f9 100%)'
                : palette.crestBg,
              border: `1px solid ${hasShield ? '#bae6fd' : palette.crestBorder}`,
              boxShadow: `0 0 8px ${hasShield ? 'rgba(56, 189, 248, 0.7)' : palette.frameGlow}`,
            }}
          />
          <span
            className={`truncate font-semibold tracking-wide ${
              compact ? 'text-[11px] sm:text-xs text-[#ece4f6]' : 'font-display text-xs sm:text-sm text-[#f7f1e3]'
            }`}
          >
            {name}
          </span>
          {subtitle && (
            <span className="hidden sm:inline text-[10px] font-medium text-slate-300/80 shrink-0">
              {subtitle}
            </span>
          )}
          {isBoss && !compact && (
            <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-widest text-amber-300/90 shrink-0">
              Boss
            </span>
          )}
        </div>

        <div className={`flex items-baseline gap-1.5 shrink-0 font-mono-num ${isRight ? 'flex-row-reverse' : ''}`}>
          {hasShield && (
            <span className="text-[10px] font-semibold text-cyan-300">
              +{shieldSec.toFixed(1)}s
            </span>
          )}
          {ko ? (
            <span className="text-[11px] font-bold tracking-wider text-slate-400">KO</span>
          ) : (
            <span className={`${compact ? 'text-[11px]' : 'text-xs sm:text-[13px]'} font-bold ${isLow ? 'text-rose-300' : palette.hpTextClass}`}>
              {Math.round(clampedHp)}
              <span className="text-[10px] font-medium text-slate-300/75">
                {' '}/ {safeMax}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Beveled Obsidian & Filigree Bar Container */}
      <div
        className="relative"
        style={{
          filter: hasShield
            ? 'drop-shadow(0 0 8px rgba(56, 189, 248, 0.5))'
            : isLow
              ? 'drop-shadow(0 0 9px rgba(244, 63, 94, 0.45))'
              : `drop-shadow(0 2px 8px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 6px ${palette.frameGlow})`,
        }}
      >
        {/* Outer Gold / Barrier Bevel Frame */}
        <div
          className={compact ? 'h-[11px] sm:h-[13px]' : 'h-[15px] sm:h-[18px]'}
          style={{
            clipPath: outerClip,
            background: hasShield
              ? 'linear-gradient(90deg, rgba(125, 211, 252, 0.9), rgba(212, 175, 55, 0.78), rgba(125, 211, 252, 0.9))'
              : isLow
                ? 'linear-gradient(90deg, rgba(251, 113, 133, 0.9), rgba(245, 158, 11, 0.7), rgba(251, 113, 133, 0.9))'
                : `linear-gradient(180deg, rgba(253, 230, 138, 0.78) 0%, ${palette.frameBorder} 50%, rgba(120, 90, 40, 0.55) 100%)`,
          }}
        >
          {/* Inner Recessed Track */}
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              clipPath: innerClip,
              background: 'linear-gradient(180deg, rgba(9, 7, 20, 0.95) 0%, rgba(20, 15, 38, 0.92) 100%)',
            }}
          >
            {/* Delayed Damage Ghost Trail */}
            <div
              className="absolute inset-0 transition-transform duration-700 ease-out"
              style={{
                background: palette.trailGradient,
                opacity: 0.78,
                transform: `scaleX(${Math.max(0, Math.min(1, trailPct / 100))})`,
                transformOrigin: isRight ? 'right center' : 'left center',
              }}
            />

            {/* Primary Live Vitality Bar */}
            <div
              className={`absolute inset-0 transition-transform duration-150 ease-out ${isLow ? 'arcane-low-hp-pulse' : ''}`}
              style={{
                background: activeGradient,
                transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`,
                transformOrigin: isRight ? 'right center' : 'left center',
              }}
            >
              {/* Upper Crystalline Bevel Gloss */}
              <div
                className="w-full h-[46%]"
                style={{
                  background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.04) 100%)',
                }}
              />
            </div>

            {/* Leading Edge Energy Spark (only visible while partially filled) */}
            {pct > 2 && pct < 99.5 && (
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 w-[2px] pointer-events-none transition-[left,right] duration-150 ease-out"
                style={{
                  left: isRight ? undefined : `${pct}%`,
                  right: isRight ? `${pct}%` : undefined,
                  transform: isRight ? 'translateX(1px)' : 'translateX(-1px)',
                  background: '#ffffff',
                  boxShadow: `0 0 8px 1px ${palette.tipGlow}`,
                }}
              />
            )}

            {/* Shield Shimmer Overlay */}
            {hasShield && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none arcane-shield-sweep"
                style={{
                  background:
                    'linear-gradient(110deg, transparent 25%, rgba(186, 230, 253, 0.32) 48%, rgba(255, 255, 255, 0.45) 50%, rgba(186, 230, 253, 0.25) 54%, transparent 75%)',
                }}
              />
            )}

            {/* Arcane Quarter Segment Dividers */}
            <div className="absolute inset-0 flex justify-evenly pointer-events-none">
              <span className="w-px h-full bg-black/35" />
              <span className="w-px h-full bg-black/45" />
              <span className="w-px h-full bg-black/35" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
