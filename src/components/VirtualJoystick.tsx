import { useRef, useState } from 'react';
import { triggerHaptic } from '../game/haptics';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
}

const OUTER_RADIUS = 62;
const KNOB_MAX = 40;
const DEADZONE = 0.06;

export function VirtualJoystick({ onChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(KNOB_MAX, dist);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;

    setKnob({ x: kx, y: ky, active: true });

    const norm = clampedDist / KNOB_MAX;
    if (norm < DEADZONE) {
      onChange(0, 0);
      return;
    }
    const scaled = (norm - DEADZONE) / (1 - DEADZONE);
    const nx = (kx / (clampedDist || 1)) * scaled;
    const ny = (-ky / (clampedDist || 1)) * scaled;
    onChange(nx, ny);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      role="slider"
      aria-label="Movement Joystick"
      aria-valuetext={`${Math.round(knob.x)}, ${Math.round(-knob.y)}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        triggerHaptic('tap');
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        resetStick();
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== e.pointerId) return;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        resetStick();
      }}
      className="relative rounded-full touch-none select-none flex items-center justify-center border-2 border-violet-300/35 shadow-lg"
      style={{
        width: OUTER_RADIUS * 2,
        height: OUTER_RADIUS * 2,
        background: 'radial-gradient(circle, rgba(28, 20, 56, 0.72) 0%, rgba(11, 8, 22, 0.84) 100%)',
        boxShadow: knob.active ? '0 0 18px rgba(124, 92, 255, 0.45)' : '0 4px 16px rgba(0, 0, 0, 0.5)',
      }}
    >
      {/* Directional ticks */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-violet-200/40 pointer-events-none" />
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-violet-200/40 pointer-events-none" />
      <div className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-violet-200/40 pointer-events-none" />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-violet-200/40 pointer-events-none" />

      {/* Thumb Knob */}
      <div
        className="rounded-full border-2 border-amber-200/75 pointer-events-none transition-transform duration-75"
        style={{
          width: 48,
          height: 48,
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          background: knob.active
            ? 'radial-gradient(circle at 35% 30%, #c4b5fd, #7c5cff 70%)'
            : 'radial-gradient(circle at 35% 30%, #9f8fef, #4c3a8c 75%)',
          boxShadow: '0 2px 10px rgba(0, 0, 0, 0.65)',
        }}
      />
    </div>
  );
}
