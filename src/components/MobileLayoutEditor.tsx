import { useRef, useState } from 'react';
import { Check, Move, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_MOBILE_LAYOUT,
  ELEMENT_META,
  type ElementKey,
  type MobileControlId,
  type MobileLayoutConfig,
} from '../game/types';

interface MobileLayoutEditorProps {
  initialLayout: MobileLayoutConfig;
  onSave: (layout: MobileLayoutConfig) => void;
  onCancel: () => void;
}

const CONTROL_LABELS: Record<MobileControlId, string> = {
  joystick: 'Joystick',
  spells: 'Spell Buttons',
  jump: 'Jump Button',
};

const ELEMENT_ORDER: ElementKey[] = ['fire', 'wind', 'water', 'earth', 'light', 'dark'];
const CONTROL_IDS: MobileControlId[] = ['joystick', 'spells', 'jump'];

export function MobileLayoutEditor({
  initialLayout,
  onSave,
  onCancel,
}: MobileLayoutEditorProps) {
  const [layout, setLayout] = useState<MobileLayoutConfig>(() => ({
    joystick: { ...initialLayout.joystick },
    spells: { ...initialLayout.spells },
    jump: { ...initialLayout.jump },
  }));
  const [selected, setSelected] = useState<MobileControlId>('joystick');
  const dragRef = useRef<{
    id: MobileControlId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const startDrag = (id: MobileControlId, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setSelected(id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: layout[id].x,
      startY: layout[id].y,
    };
  };

  const moveDrag = (id: MobileControlId, e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dxPct = ((e.clientX - d.startClientX) / w) * 100;
    const dyPct = ((e.clientY - d.startClientY) / h) * 100;
    const nextX = Math.max(8, Math.min(92, Math.round((d.startX + dxPct) * 10) / 10));
    const nextY = Math.max(14, Math.min(92, Math.round((d.startY + dyPct) * 10) / 10));
    setLayout((prev) => ({
      ...prev,
      [id]: { ...prev[id], x: nextX, y: nextY },
    }));
  };

  const endDrag = (id: MobileControlId, e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const selectedScale = layout[selected]?.scale ?? 1;

  const setScale = (scale: number) => {
    const clamped = Math.max(0.75, Math.min(1.35, Math.round(scale * 20) / 20));
    setLayout((prev) => ({
      ...prev,
      [selected]: { ...prev[selected], scale: clamped },
    }));
  };

  const handleReset = () => {
    setLayout({
      joystick: { ...DEFAULT_MOBILE_LAYOUT.joystick },
      spells: { ...DEFAULT_MOBILE_LAYOUT.spells },
      jump: { ...DEFAULT_MOBILE_LAYOUT.jump },
    });
  };

  return (
    <div
      className="fixed inset-0 z-30 select-none touch-none overflow-hidden"
      style={{ backgroundColor: 'rgba(11, 8, 22, 0.86)' }}
    >
      {/* Subtle 40 / 60 Split Guide */}
      <div
        className="fixed top-0 bottom-0 border-r border-dashed border-violet-300/25 pointer-events-none"
        style={{ left: 0, width: '40%', backgroundColor: 'rgba(124, 92, 255, 0.04)' }}
      >
        <div className="mt-24 px-3 text-[10px] uppercase tracking-wider text-violet-300/60 font-medium">
          Left 40% · Move Zone
        </div>
      </div>
      <div
        className="fixed top-0 bottom-0 pointer-events-none text-right"
        style={{ left: '40%', width: '60%' }}
      >
        <div className="mt-24 px-3 text-[10px] uppercase tracking-wider text-amber-200/50 font-medium">
          Right 60% · Camera Look Zone
        </div>
      </div>

      {/* Top Toolbar */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-40 w-[min(95vw,560px)] rounded-2xl border border-violet-300/30 bg-[#150f2b]/95 px-3.5 py-2.5 shadow-xl flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Move className="w-4 h-4 text-amber-200 shrink-0" />
            <div className="truncate">
              <div className="text-xs sm:text-sm font-semibold text-white truncate">
                Customize Mobile Controls
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                Drag any button to move · Tap to resize
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              title="Reset to default layout"
              className="px-2.5 py-1.5 rounded-lg bg-[#2c254d] hover:bg-[#3a3166] text-slate-100 text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              title="Cancel"
              className="px-2.5 py-1.5 rounded-lg bg-[#2c254d] hover:bg-[#3a3166] text-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cancel</span>
            </button>
            <button
              type="button"
              onClick={() => onSave(layout)}
              className="px-3 py-1.5 rounded-lg bg-[#7c5cff] hover:bg-[#8c70ff] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          </div>
        </div>

        {/* Selected control size bar */}
        <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-white/10 text-xs">
          <span className="text-amber-200 font-medium shrink-0">
            {CONTROL_LABELS[selected]} Size
          </span>
          <div className="flex items-center gap-2 flex-1 justify-end max-w-[230px]">
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={selectedScale}
              onChange={(e) => setScale(parseFloat(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono-num text-slate-200 w-10 text-right">
              {Math.round(selectedScale * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Draggable Control Items */}
      {CONTROL_IDS.map((id) => {
        const pos = layout[id];
        const isSel = selected === id;
        const scale = pos.scale ?? 1;

        return (
          <div
            key={id}
            onPointerDown={(e) => startDrag(id, e)}
            onPointerMove={(e) => moveDrag(id, e)}
            onPointerUp={(e) => endDrag(id, e)}
            onPointerCancel={(e) => endDrag(id, e)}
            className={`fixed cursor-grab active:cursor-grabbing touch-none rounded-2xl p-1.5 transition-shadow ${
              isSel
                ? 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.35)] bg-violet-500/15'
                : 'ring-1 ring-white/25 bg-white/5 hover:ring-violet-300/60'
            }`}
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              transform: `translate(-50%, -50%) scale(${scale})`,
              zIndex: isSel ? 35 : 32,
            }}
          >
            {id === 'joystick' && (
              <div className="pointer-events-none flex flex-col items-center gap-1">
                <div
                  className="rounded-full border-2 border-violet-300/45 flex items-center justify-center"
                  style={{
                    width: 112,
                    height: 112,
                    background: 'radial-gradient(circle, rgba(28, 20, 56, 0.78) 0%, rgba(11, 8, 22, 0.9) 100%)',
                  }}
                >
                  <div
                    className="rounded-full border-2 border-amber-200/75"
                    style={{
                      width: 44,
                      height: 44,
                      background: 'radial-gradient(circle at 35% 30%, #9f8fef, #4c3a8c 75%)',
                    }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-amber-100">Joystick</span>
              </div>
            )}

            {id === 'spells' && (
              <div className="pointer-events-none flex flex-col items-center gap-1.5">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3, 4].map((slot) => (
                    <div
                      key={slot}
                      className="w-8 h-8 rounded-full border border-dashed border-violet-300/45 bg-[#0b0816]/60"
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {ELEMENT_ORDER.map((el) => (
                    <div
                      key={el}
                      className="w-11 h-11 rounded-2xl border-2 border-amber-100/35 flex items-center justify-center text-base"
                      style={{ backgroundColor: ELEMENT_META[el].bg }}
                    >
                      {ELEMENT_META[el].icon}
                    </div>
                  ))}
                  <div
                    className="w-13 h-11 rounded-2xl border-2 border-amber-300/55 flex items-center justify-center text-base"
                    style={{ backgroundColor: '#6d28d9' }}
                  >
                    ✨
                  </div>
                </div>
              </div>
            )}

            {id === 'jump' && (
              <div className="pointer-events-none flex flex-col items-center gap-1">
                <div
                  className="w-14 h-14 rounded-2xl border-2 border-emerald-200/45 text-[#f6efe2] flex flex-col items-center justify-center leading-none"
                  style={{ backgroundColor: '#15803d' }}
                >
                  <span className="text-lg">⬆</span>
                  <span className="text-[10px] mt-0.5">Jump</span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
