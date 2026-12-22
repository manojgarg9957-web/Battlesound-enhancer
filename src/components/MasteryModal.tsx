import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Droplets,
  Flame,
  Lock,
  Mountain,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  MASTERY_ELEMENTS,
  MASTERY_NODES,
  computeMasteryBonuses,
  getElementRankInfo,
  getMasteryNodeInspectInfo,
  getMasteryPointsSummary,
  type MasteryNodeDef,
  type MasteryState,
} from '../game/mastery';
import { ELEMENT_META, type ElementKey } from '../game/types';

interface MasteryModalProps {
  open: boolean;
  state: MasteryState;
  onClose: () => void;
  onUnlockNode: (nodeId: string) => void;
  onRespec: (element?: ElementKey) => void;
}

const HOLD_THRESHOLD_MS = 160;
const ROMAN_TIER: Record<1 | 2 | 3, string> = { 1: 'I', 2: 'II', 3: 'III' };

function ElementGlyph({ element, className }: { element: ElementKey; className?: string }) {
  switch (element) {
    case 'fire':
      return <Flame className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'water':
      return <Droplets className={className} />;
    case 'earth':
      return <Mountain className={className} />;
    case 'light':
      return <Sun className={className} />;
    case 'dark':
      return <Moon className={className} />;
  }
}

export function MasteryModal({
  open,
  state,
  onClose,
  onUnlockNode,
  onRespec,
}: MasteryModalProps) {
  const [activeEl, setActiveEl] = useState<ElementKey>('fire');
  const [confirmAllReset, setConfirmAllReset] = useState(false);
  const [pressingNodeId, setPressingNodeId] = useState<string | null>(null);
  const [heldNodeId, setHeldNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('fire_1');

  const holdTimerRef = useRef<number | null>(null);
  const suppressClickNodeRef = useRef<string | null>(null);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      clearHoldTimer();
      setPressingNodeId(null);
      setHeldNodeId(null);
      suppressClickNodeRef.current = null;
    }
    return () => clearHoldTimer();
  }, [open]);

  useEffect(() => {
    setSelectedNodeId(`${activeEl}_1`);
    setHeldNodeId(null);
    setPressingNodeId(null);
    clearHoldTimer();
  }, [activeEl]);

  if (!open) return null;

  const summary = getMasteryPointsSummary(state);
  const bonuses = computeMasteryBonuses(state);

  const treeNodes = MASTERY_NODES.filter((n) => n.element === activeEl);
  const tier1 = treeNodes.find((n) => n.branch === 'core');
  const tier2Left = treeNodes.find((n) => n.branch === 'left');
  const tier2Right = treeNodes.find((n) => n.branch === 'right');
  const tier3 = treeNodes.find((n) => n.branch === 'apex');

  const meta = ELEMENT_META[activeEl];
  const elXp = state.elementXp[activeEl] || 0;
  const rankInfo = getElementRankInfo(elXp);
  const treeSpent = treeNodes.reduce(
    (acc, n) => (state.unlockedNodes[n.id] ? acc + n.cost : acc),
    0
  );

  const inspectedId = heldNodeId || selectedNodeId;
  const inspectedInfo = inspectedId ? getMasteryNodeInspectInfo(state, inspectedId) : null;
  const heldInfo = heldNodeId ? getMasteryNodeInspectInfo(state, heldNodeId) : null;

  const activeBonusRows: { label: string; value: string; accent?: string }[] = [];
  for (const el of MASTERY_ELEMENTS) {
    const pct = Math.round((bonuses.elementDamageMult[el] - 1) * 100);
    if (pct > 0) {
      activeBonusRows.push({
        label: `${ELEMENT_META[el].label} Power`,
        value: `+${pct}%`,
        accent: ELEMENT_META[el].color,
      });
    }
    const statusPct = Math.round((bonuses.statusDurationMult[el] - 1) * 100);
    if (statusPct > 0) {
      activeBonusRows.push({
        label: `${ELEMENT_META[el].label} Status Dur.`,
        value: `+${statusPct}%`,
      });
    }
  }
  if (bonuses.moveSpeedMult > 1) {
    activeBonusRows.push({
      label: 'Move Speed',
      value: `+${Math.round((bonuses.moveSpeedMult - 1) * 100)}%`,
    });
  }
  if (bonuses.projectileSpeedMult > 1) {
    activeBonusRows.push({
      label: 'Projectile Speed',
      value: `+${Math.round((bonuses.projectileSpeedMult - 1) * 100)}%`,
    });
  }
  if (bonuses.castCooldownMult < 1) {
    activeBonusRows.push({
      label: 'Cast Recovery',
      value: `-${Math.round((1 - bonuses.castCooldownMult) * 100)}%`,
    });
  }
  if (bonuses.ultCooldownMult < 1) {
    activeBonusRows.push({
      label: 'Ult & Forbidden CD',
      value: `-${Math.round((1 - bonuses.ultCooldownMult) * 100)}%`,
    });
  }
  if (bonuses.maxHpBonus > 0) {
    activeBonusRows.push({
      label: 'Max Health',
      value: `+${bonuses.maxHpBonus} HP`,
    });
  }
  if (bonuses.shieldDurationMult > 1) {
    activeBonusRows.push({
      label: 'Shield Duration',
      value: `+${Math.round((bonuses.shieldDurationMult - 1) * 100)}%`,
    });
  }
  if (bonuses.healingMult > 1) {
    activeBonusRows.push({
      label: 'Healing Received',
      value: `+${Math.round((bonuses.healingMult - 1) * 100)}%`,
    });
  }
  if (bonuses.aoeRadiusMult > 1) {
    activeBonusRows.push({
      label: 'AoE & Ritual Radius',
      value: `+${Math.round((bonuses.aoeRadiusMult - 1) * 100)}%`,
    });
  }
  if (bonuses.ritualSpeedMult > 1) {
    activeBonusRows.push({
      label: 'Ritual Channel Speed',
      value: `+${Math.round((bonuses.ritualSpeedMult - 1) * 100)}%`,
    });
  }
  if (bonuses.ritualDamageReduction > 0) {
    activeBonusRows.push({
      label: 'Ritual Armor',
      value: `-${Math.round(bonuses.ritualDamageReduction * 100)}% Dmg`,
    });
  }
  if (bonuses.ritualCompletionHeal > 0) {
    activeBonusRows.push({
      label: 'Ritual Completion Mend',
      value: `+${bonuses.ritualCompletionHeal} HP`,
    });
  }
  if (bonuses.waterCastHeal > 0) {
    activeBonusRows.push({
      label: 'Water Cast Mend',
      value: `+${bonuses.waterCastHeal} HP`,
    });
  }
  if (bonuses.dragonDurationBonusSec > 0) {
    activeBonusRows.push({
      label: 'Dragon Flight',
      value: `+${bonuses.dragonDurationBonusSec.toFixed(1)}s`,
    });
  }
  if (bonuses.waterOrbDurationBonusSec > 0) {
    activeBonusRows.push({
      label: 'Water Orb Hover',
      value: `+${bonuses.waterOrbDurationBonusSec.toFixed(1)}s`,
    });
  }
  if (bonuses.echoCloneDurationBonusSec > 0) {
    activeBonusRows.push({
      label: 'Echo / Clone Duration',
      value: `+${bonuses.echoCloneDurationBonusSec.toFixed(1)}s`,
    });
  }
  if (bonuses.forbiddenDamageMult > 1) {
    activeBonusRows.push({
      label: 'Forbidden Spell Power',
      value: `+${Math.round((bonuses.forbiddenDamageMult - 1) * 100)}%`,
    });
  }

  const startHold = (node: MasteryNodeDef) => {
    clearHoldTimer();
    suppressClickNodeRef.current = null;
    setPressingNodeId(node.id);
    setSelectedNodeId(node.id);
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      suppressClickNodeRef.current = node.id;
      setHeldNodeId(node.id);
      setSelectedNodeId(node.id);
    }, HOLD_THRESHOLD_MS);
  };

  const endHold = (nodeId?: string) => {
    clearHoldTimer();
    setPressingNodeId((cur) => (!nodeId || cur === nodeId ? null : cur));
    setHeldNodeId((cur) => (!nodeId || cur === nodeId ? null : cur));
  };

  const renderNodeCircle = (node?: MasteryNodeDef) => {
    if (!node) return null;
    const inspect = getMasteryNodeInspectInfo(state, node.id);
    if (!inspect) return null;

    const unlocked = inspect.status === 'unlocked';
    const available = inspect.status === 'available';
    const isPressing = pressingNodeId === node.id;
    const isHeld = heldNodeId === node.id;
    const isSelected = selectedNodeId === node.id;
    const nodeMeta = ELEMENT_META[node.element];

    const ringStroke = unlocked
      ? nodeMeta.color
      : available
        ? '#fde047'
        : 'rgba(148, 163, 184, 0.34)';

    return (
      <div key={node.id} className="w-24 sm:w-28 flex flex-col items-center select-none">
        <button
          type="button"
          data-mastery-node={node.id}
          data-mastery-circle="true"
          aria-label={`${node.name}, Tier ${node.tier}, ${unlocked ? 'Active' : available ? `Unlock for ${node.cost} point${node.cost > 1 ? 's' : ''}` : 'Locked'}`}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            startHold(node);
          }}
          onPointerUp={() => endHold(node.id)}
          onPointerCancel={() => endHold(node.id)}
          onPointerLeave={() => {
            if (pressingNodeId === node.id || heldNodeId === node.id) {
              endHold(node.id);
            }
          }}
          onMouseEnter={() => {
            if (!heldNodeId) setSelectedNodeId(node.id);
          }}
          onFocus={() => setSelectedNodeId(node.id)}
          onClick={() => {
            if (suppressClickNodeRef.current === node.id) {
              suppressClickNodeRef.current = null;
              return;
            }
            setSelectedNodeId(node.id);
            if (available) {
              onUnlockNode(node.id);
            }
          }}
          className={`group relative w-20 h-20 sm:w-[88px] sm:h-[88px] rounded-full flex flex-col items-center justify-center transition-transform duration-150 touch-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
            isHeld || isPressing ? 'scale-95' : 'hover:scale-105'
          }`}
          style={{
            background: unlocked
              ? `radial-gradient(circle at 35% 30%, ${nodeMeta.color}38, rgba(32, 21, 66, 0.96) 72%)`
              : available
                ? 'radial-gradient(circle at 35% 30%, rgba(253, 224, 71, 0.2), rgba(24, 18, 48, 0.96) 72%)'
                : 'radial-gradient(circle at 35% 30%, rgba(51, 65, 85, 0.18), rgba(14, 11, 29, 0.95) 75%)',
            boxShadow: isHeld
              ? `0 0 24px ${nodeMeta.color}66, inset 0 0 14px ${nodeMeta.color}33`
              : unlocked
                ? `0 0 18px ${nodeMeta.color}40`
                : isSelected
                  ? '0 0 0 2px rgba(245, 222, 179, 0.45)'
                  : undefined,
          }}
        >
          {/* Outer Circular Ring + Hold Indicator */}
          <svg
            viewBox="0 0 100 100"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke={ringStroke}
              strokeWidth={unlocked || isHeld ? '4' : available ? '3' : '2'}
              strokeDasharray={available && !unlocked ? '6 4' : undefined}
            />
            {isSelected && !isHeld && (
              <circle
                cx="50"
                cy="50"
                r="41"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.25"
              />
            )}
            {(isPressing || isHeld) && (
              <circle
                cx="50"
                cy="50"
                r="46"
                fill="none"
                stroke="#fde047"
                strokeWidth="5"
                strokeLinecap="round"
                transform="rotate(-90 50 50)"
                strokeDasharray="289"
                strokeDashoffset={isHeld ? '0' : '72'}
              />
            )}
          </svg>

          {/* Tier Marker */}
          <span className="text-[10px] font-mono-num font-bold tracking-wider text-slate-300/90 leading-none mb-0.5">
            {ROMAN_TIER[node.tier]}
          </span>

          {/* Central Elemental Glyph */}
          <ElementGlyph
            element={node.element}
            className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
              unlocked ? 'text-white' : available ? 'text-amber-200' : 'text-slate-400'
            }`}
          />

          {/* Compact Cost / State Indicator */}
          <span
            className="mt-0.5 text-[10px] font-mono-num font-bold leading-none flex items-center gap-0.5"
            style={{
              color: unlocked ? nodeMeta.color : available ? '#fde047' : '#94a3b8',
            }}
          >
            {unlocked ? (
              <Check className="w-3 h-3" />
            ) : available ? (
              <span>{node.cost} pt</span>
            ) : (
              <>
                <Lock className="w-2.5 h-2.5" />
                <span>{node.cost}p</span>
              </>
            )}
          </span>
        </button>

        {/* Crisp Title Below Circle */}
        <div className="mt-1.5 text-center max-w-[128px]">
          <div
            className={`text-xs font-semibold leading-tight truncate ${
              unlocked ? 'text-white' : available ? 'text-amber-100' : 'text-slate-300'
            }`}
          >
            {node.name}
          </div>
          <div
            className="text-[10px] font-mono-num leading-tight mt-0.5"
            style={{
              color: unlocked ? nodeMeta.color : available ? '#fde68a' : '#94a3b8',
            }}
          >
            {unlocked ? 'Active' : available ? `Tap · ${node.cost} pt` : 'Locked'}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(9, 7, 18, 0.88)' }}
      onClick={() => {
        setConfirmAllReset(false);
        onClose();
      }}
    >
      <div
        data-mastery-modal="true"
        className="relative w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-violet-300/25 text-[#efe9ff] shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(16, 12, 32, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-violet-300/15">
          <div className="flex items-center gap-3 min-w-0">
            <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold tracking-wide text-amber-100">
                Elemental Mastery Trees
              </h2>
              <p className="text-xs text-slate-400">
                Hold any circle to view full details · Tap an available circle to unlock
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-[#241c45] border border-amber-300/35 text-xs flex items-center gap-3 font-mono-num whitespace-nowrap">
              <span>
                Available:{' '}
                <strong className="text-amber-300 text-sm" data-mastery-available={summary.available}>
                  {summary.available}
                </strong>
              </span>
              <span className="text-slate-400 border-l border-white/15 pl-3">
                Spent: {summary.spent}/{summary.total}
              </span>
              <span className="text-violet-200 border-l border-white/15 pl-3 hidden sm:inline">
                Next pt: {summary.nextPointInXp} XP
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setConfirmAllReset(false);
                onClose();
              }}
              className="p-2 rounded-lg text-slate-300 hover:text-amber-100 hover:bg-violet-900/40 transition-colors cursor-pointer"
              aria-label="Close mastery trees"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Element Selector Tabs */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-violet-300/10">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {MASTERY_ELEMENTS.map((el) => {
              const elMeta = ELEMENT_META[el];
              const isSelected = el === activeEl;
              const unlockedInEl = MASTERY_NODES.filter(
                (n) => n.element === el && state.unlockedNodes[n.id]
              ).length;
              return (
                <button
                  key={el}
                  type="button"
                  data-mastery-tab={el}
                  onClick={() => setActiveEl(el)}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'text-white shadow-sm'
                      : 'text-slate-300 border-white/10 bg-[#1a1434] hover:bg-[#231b46]'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: `${elMeta.color}28`,
                          borderColor: elMeta.color,
                        }
                      : undefined
                  }
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span>{elMeta.icon}</span>
                    <span>{elMeta.label}</span>
                  </span>
                  <span className="font-mono-num text-[10px] opacity-85">{unlockedInEl}/4</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[1fr_270px] gap-5">
          {/* Circular Constellation Stage */}
          <div className="space-y-3">
            {/* Element Rank & Controls Strip */}
            <div
              className="p-3.5 rounded-xl border border-white/10 flex flex-wrap items-center justify-between gap-3"
              style={{ backgroundColor: 'rgba(26, 20, 52, 0.72)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-xl border shrink-0"
                  style={{
                    backgroundColor: `${meta.color}22`,
                    borderColor: `${meta.color}66`,
                  }}
                >
                  {meta.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-white">
                      {meta.label} · {rankInfo.title}
                    </span>
                    <span className="text-[11px] font-mono-num text-amber-200">
                      Rank {rankInfo.rank}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-28 h-1.5 rounded-full bg-black/50 overflow-hidden border border-white/10">
                      <div
                        className="h-full transition-[width] duration-300"
                        style={{
                          width: `${rankInfo.progressPct}%`,
                          backgroundColor: meta.color,
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-mono-num text-slate-400">
                      {elXp} / {rankInfo.nextThreshold} XP
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {treeSpent > 0 && (
                  <button
                    type="button"
                    data-mastery-respec-el={activeEl}
                    onClick={() => onRespec(activeEl)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2c254d] hover:bg-[#3a3166] border border-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Respec {meta.label}</span>
                  </button>
                )}
                {summary.spent > 0 &&
                  (confirmAllReset ? (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        data-mastery-respec-confirm="true"
                        onClick={() => {
                          onRespec();
                          setConfirmAllReset(false);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer whitespace-nowrap"
                      >
                        Reset All
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAllReset(false)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-mastery-respec-all="true"
                      onClick={() => setConfirmAllReset(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#241d42] hover:bg-rose-950/70 border border-white/10 text-xs text-slate-300 hover:text-rose-200 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Respec All</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Circular Mandala Constellation */}
            <div
              className="relative rounded-2xl border border-violet-300/15 px-3 py-5 sm:py-6 overflow-hidden"
              style={{
                background: `radial-gradient(circle at 50% 50%, ${meta.color}16, rgba(16, 12, 34, 0.92) 70%)`,
              }}
            >
              <div className="relative max-w-[380px] mx-auto">
                {/* Sacred Geometry Rings & Conduit Paths */}
                <svg
                  viewBox="0 0 380 416"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  fill="none"
                  aria-hidden="true"
                >
                  {/* Concentric Mandala Circles */}
                  <circle
                    cx="190"
                    cy="192"
                    r="164"
                    stroke={`${meta.color}28`}
                    strokeWidth="1.25"
                    strokeDasharray="6 6"
                  />
                  <circle
                    cx="190"
                    cy="192"
                    r="116"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />

                  {/* Tier 1 -> Tier 2 Left */}
                  <path
                    d="M190 44 Q112 86 72 192"
                    stroke={
                      tier1 && tier2Left && state.unlockedNodes[tier2Left.id]
                        ? meta.color
                        : tier1 && state.unlockedNodes[tier1.id]
                          ? 'rgba(253, 224, 71, 0.6)'
                          : 'rgba(148, 163, 184, 0.25)'
                    }
                    strokeWidth="2.5"
                  />
                  {/* Tier 1 -> Tier 2 Right */}
                  <path
                    d="M190 44 Q268 86 308 192"
                    stroke={
                      tier1 && tier2Right && state.unlockedNodes[tier2Right.id]
                        ? meta.color
                        : tier1 && state.unlockedNodes[tier1.id]
                          ? 'rgba(253, 224, 71, 0.6)'
                          : 'rgba(148, 163, 184, 0.25)'
                    }
                    strokeWidth="2.5"
                  />
                  {/* Tier 2 Left -> Tier 3 Apex */}
                  <path
                    d="M72 192 Q112 298 190 340"
                    stroke={
                      tier3 && state.unlockedNodes[tier3.id] && tier2Left && state.unlockedNodes[tier2Left.id]
                        ? meta.color
                        : tier2Left && state.unlockedNodes[tier2Left.id]
                          ? 'rgba(253, 224, 71, 0.6)'
                          : 'rgba(148, 163, 184, 0.25)'
                    }
                    strokeWidth="2.5"
                  />
                  {/* Tier 2 Right -> Tier 3 Apex */}
                  <path
                    d="M308 192 Q268 298 190 340"
                    stroke={
                      tier3 && state.unlockedNodes[tier3.id] && tier2Right && state.unlockedNodes[tier2Right.id]
                        ? meta.color
                        : tier2Right && state.unlockedNodes[tier2Right.id]
                          ? 'rgba(253, 224, 71, 0.6)'
                          : 'rgba(148, 163, 184, 0.25)'
                    }
                    strokeWidth="2.5"
                  />
                </svg>

                {/* 4 Circular Nodes in Diamond Constellation */}
                <div className="relative z-10 flex flex-col items-center gap-6 sm:gap-7">
                  {/* Tier 1 Core */}
                  <div className="flex justify-center">{renderNodeCircle(tier1)}</div>

                  {/* Tier 2 Left & Right */}
                  <div className="w-full flex items-center justify-between px-4">
                    {renderNodeCircle(tier2Left)}
                    {renderNodeCircle(tier2Right)}
                  </div>

                  {/* Tier 3 Apex */}
                  <div className="flex justify-center">{renderNodeCircle(tier3)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Inspector + Active Bonuses Sidebar */}
          <aside className="flex flex-col gap-4 h-fit">
            {/* Node Details Inspector */}
            <div
              data-mastery-details="true"
              className="rounded-xl border border-violet-300/20 p-4 flex flex-col gap-2.5"
              style={{ backgroundColor: 'rgba(24, 18, 48, 0.9)' }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                  Node Details
                </h3>
                {inspectedInfo && (
                  <span className="text-[11px] font-mono-num text-slate-300">
                    Tier {ROMAN_TIER[inspectedInfo.node.tier]} · {inspectedInfo.node.cost} pt
                    {inspectedInfo.node.cost > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {inspectedInfo ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center border shrink-0"
                      style={{
                        backgroundColor: `${ELEMENT_META[inspectedInfo.node.element].color}22`,
                        borderColor: ELEMENT_META[inspectedInfo.node.element].color,
                      }}
                    >
                      <ElementGlyph
                        element={inspectedInfo.node.element}
                        className="w-4.5 h-4.5 text-white"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {inspectedInfo.node.name}
                      </div>
                      <div
                        className="text-[11px] font-mono-num font-semibold"
                        style={{
                          color:
                            inspectedInfo.status === 'unlocked'
                              ? ELEMENT_META[inspectedInfo.node.element].color
                              : '#fde68a',
                        }}
                      >
                        {inspectedInfo.node.statTag}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-200/95 leading-relaxed">
                    {inspectedInfo.node.summary}
                  </p>

                  <div className="text-[11px] text-slate-400 border-t border-white/10 pt-2 space-y-1">
                    <div>
                      Requires:{' '}
                      <span className="text-slate-200">{inspectedInfo.prerequisiteLabel}</span>
                    </div>
                    {inspectedInfo.status === 'unlocked' ? (
                      <div className="text-emerald-300 font-semibold">Unlocked &amp; Active</div>
                    ) : inspectedInfo.status === 'available' ? (
                      <button
                        type="button"
                        onClick={() => onUnlockNode(inspectedInfo.node.id)}
                        className="mt-1.5 w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs font-mono-num cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Unlock for {inspectedInfo.node.cost} pt{inspectedInfo.node.cost > 1 ? 's' : ''}
                      </button>
                    ) : (
                      <div className="text-rose-300 font-medium">{inspectedInfo.reason}</div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400 leading-relaxed">
                  Hold or select any circle to inspect its effect and requirements.
                </div>
              )}
            </div>

            {/* Active Bonuses Summary */}
            <div
              className="rounded-xl border border-violet-300/15 p-4 flex flex-col gap-3"
              style={{ backgroundColor: 'rgba(22, 16, 44, 0.82)' }}
            >
              <div className="border-b border-violet-300/15 pb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-200">
                  Active Mastery Bonuses
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Rituals Completed:{' '}
                  <strong className="text-cyan-300 font-mono-num">{state.ritualsCompleted}</strong>
                </p>
              </div>

              {activeBonusRows.length === 0 ? (
                <div className="text-xs text-slate-400 leading-relaxed py-1">
                  No nodes unlocked yet. Tap an available circle to invest Mastery Points.
                </div>
              ) : (
                <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                  {activeBonusRows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-b border-white/5 last:border-0"
                    >
                      <span className="text-slate-300">{row.label}</span>
                      <span
                        className="font-mono-num font-semibold shrink-0"
                        style={{ color: row.accent || '#fde68a' }}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Hold-to-Inspect Floating Details Popover (Visible while pressing & holding a circle on Desktop & Mobile) */}
        {heldInfo && (
          <div
            data-mastery-hold-popover="true"
            role="status"
            aria-live="polite"
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md pointer-events-none"
          >
            <div
              className="rounded-2xl border-2 px-4 py-3.5 shadow-2xl"
              style={{
                backgroundColor: 'rgba(13, 9, 28, 0.97)',
                borderColor: ELEMENT_META[heldInfo.node.element].color,
                boxShadow: `0 14px 36px rgba(0,0,0,0.75), 0 0 24px ${ELEMENT_META[heldInfo.node.element].color}38`,
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center border shrink-0"
                    style={{
                      backgroundColor: `${ELEMENT_META[heldInfo.node.element].color}28`,
                      borderColor: ELEMENT_META[heldInfo.node.element].color,
                    }}
                  >
                    <ElementGlyph
                      element={heldInfo.node.element}
                      className="w-4.5 h-4.5 text-white"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
                      Tier {ROMAN_TIER[heldInfo.node.tier]} · {heldInfo.node.branch === 'core' ? 'Core' : heldInfo.node.branch === 'apex' ? 'Apex' : 'Branch'} · {heldInfo.node.cost} pt{heldInfo.node.cost > 1 ? 's' : ''}
                    </div>
                    <div className="text-sm sm:text-base font-bold text-white truncate">
                      {heldInfo.node.name}
                    </div>
                  </div>
                </div>

                <span
                  className="text-xs font-mono-num font-bold shrink-0"
                  style={{
                    color:
                      heldInfo.status === 'unlocked'
                        ? ELEMENT_META[heldInfo.node.element].color
                        : '#fde68a',
                  }}
                >
                  {heldInfo.node.statTag}
                </span>
              </div>

              <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-relaxed">
                {heldInfo.node.summary}
              </p>

              <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">
                  Requires: <span className="text-slate-200">{heldInfo.prerequisiteLabel}</span>
                </span>
                <span
                  className={`font-semibold ${
                    heldInfo.status === 'unlocked'
                      ? 'text-emerald-300'
                      : heldInfo.status === 'available'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }`}
                >
                  {heldInfo.status === 'unlocked'
                    ? 'Active'
                    : heldInfo.status === 'available'
                      ? 'Release & tap to unlock'
                      : heldInfo.reason}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
