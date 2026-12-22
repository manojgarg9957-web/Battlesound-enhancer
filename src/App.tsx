import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Info,
  Maximize2,
  Minimize2,
  Monitor,
  Move,
  Pause,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SigilDuelEngine } from './game/SigilDuelEngine';
import { beginReleaseDrag, stepReleaseDrag, type ReleaseDragState } from './game/aimControls';
import { triggerHaptic } from './game/haptics';
import { sound } from './game/sound';
import {
  MULTIPLAYER_MAX_HP,
  OPEN_WORLD_ZONES,
  createDefaultRoomSettings,
  formatRoomSettingsSummary,
} from './game/multiplayerShared';
import {
  ALL_STATUS_KEYS,
  COMBO_RECIPES,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MOBILE_LAYOUT,
  ELEMENT_META,
  KEY_LABELS,
  QUALITY_NAMES,
  STAFF_NAMES,
  STATUS_META,
  type DamageNumber,
  type DeviceMode,
  type ElementKey,
  type GameMode,
  type GamePrefs,
  type HudSnapshot,
  type KeyBindings,
  type MobileLayoutConfig,
  type OnlineModeType,
  type QualityLevel,
  type RoomSettings,
} from './game/types';
import { SpellbookModal } from './components/SpellbookModal';
import { TrophiesModal } from './components/TrophiesModal';
import { MasteryModal } from './components/MasteryModal';
import { RoomSettingsModal } from './components/RoomSettingsModal';
import { PixelDamagePop } from './components/PixelDamagePop';
import { ArcaneHealthBar } from './components/ArcaneHealthBar';
import { VirtualJoystick } from './components/VirtualJoystick';
import { MobileLayoutEditor } from './components/MobileLayoutEditor';
import {
  TROPHIES,
  createEmptyAchievementStats,
  loadAchievementStats,
  recordBossPhaseStats,
  recordClashStats,
  recordModeOutcomeStats,
  recordRitualStats,
  recordSpellCastStats,
  recordWaveEventClearStats,
  saveAchievementStats,
  type AchievementStats,
  type TrophyDefinition,
} from './game/achievements';
import {
  awardMasteryProgress,
  computeMasteryBonuses,
  getMasteryPointsSummary,
  loadMasteryState,
  respecMasteryTree,
  unlockMasteryNode,
  type MasteryState,
} from './game/mastery';

type MenuView =
  | 'none'
  | 'home'
  | 'modes'
  | 'mplobby'
  | 'pause'
  | 'controls'
  | 'settings'
  | 'customizeMobile'
  | 'keys'
  | 'end';

const STORAGE_KEY = 'sigil';

function detectDefaultDeviceMode(): DeviceMode {
  if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
    return 'mobile';
  }
  return 'computer';
}

function loadPrefs(): GamePrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const deviceMode: DeviceMode =
      parsed.deviceMode === 'mobile' || parsed.deviceMode === 'computer'
        ? parsed.deviceMode
        : detectDefaultDeviceMode();
    return {
      sh: parsed.sh ?? true,
      gr: parsed.gr ?? true,
      fp: parsed.fp ?? true,
      q: (parsed.q ?? 2) as QualityLevel,
      ws: parsed.ws ?? 0,
      sens: parsed.sens ?? 1,
      vol: parsed.vol ?? 0.75,
      mute: parsed.mute ?? false,
      deviceMode,
      mobileLayout: parsed.mobileLayout || undefined,
      kb: parsed.kb || undefined,
    };
  } catch {
    return {
      sh: true,
      gr: true,
      fp: true,
      q: 2,
      ws: 0,
      sens: 1,
      vol: 0.75,
      mute: false,
      deviceMode: detectDefaultDeviceMode(),
    };
  }
}

function savePrefs(prefs: GamePrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function resolveMobileLayout(raw?: Partial<MobileLayoutConfig>): MobileLayoutConfig {
  const pick = (id: keyof MobileLayoutConfig) => ({
    x: Math.max(8, Math.min(92, raw?.[id]?.x ?? DEFAULT_MOBILE_LAYOUT[id].x)),
    y: Math.max(14, Math.min(92, raw?.[id]?.y ?? DEFAULT_MOBILE_LAYOUT[id].y)),
    scale: Math.max(0.75, Math.min(1.35, raw?.[id]?.scale ?? DEFAULT_MOBILE_LAYOUT[id].scale ?? 1)),
  });
  return {
    joystick: pick('joystick'),
    spells: pick('spells'),
    jump: pick('jump'),
  };
}

function keyLabel(k: string): string {
  if (k === ' ') return 'Space';
  if (k.length === 1) return k.toUpperCase();
  return k;
}

const ELEMENT_ORDER: ElementKey[] = ['fire', 'wind', 'water', 'earth', 'light', 'dark'];

const ONLINE_MODES: { id: OnlineModeType; title: string; badge: string; desc: string }[] = [
  { id: '1v1', title: '1v1 Duel', badge: '1v1 · Open', desc: 'Head-to-head open-world duel (180 HP) across ruins, groves & plazas.' },
  { id: '2v2', title: '2v2 Team Duel', badge: '2v2 · Open', desc: 'Two-on-two squad combat (180 HP each) across an open valley.' },
];

const OFFLINE_MODES: { id: Exclude<GameMode, 'multiplayer'>; title: string; badge: string; desc: string }[] = [
  { id: 'duel', title: 'Boss Fight', badge: '3-Phase Boss', desc: 'Face the Arcane Boss across 3 color-shifting phases with telegraph attacks.' },
  { id: 'wave', title: 'Wave Arena', badge: 'Endless Waves', desc: 'Battle escalating waves of elemental mages and arcane champions.' },
  { id: 'practice', title: 'Practice', badge: 'Training', desc: `Free play against the training dummy. Experiment with all ${COMBO_RECIPES.length} combos.` },
];

const PLAYER_NAME_KEY = 'sigil_name';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SigilDuelEngine | null>(null);

  const [prefs, setPrefs] = useState<GamePrefs>(loadPrefs);
  const [kb, setKb] = useState<KeyBindings>(() => ({ ...DEFAULT_KEY_BINDINGS, ...(loadPrefs().kb || {}) }));
  const [menu, setMenu] = useState<MenuView>('home');
  const [spellbookOpen, setSpellbookOpen] = useState(false);
  const [trophiesOpen, setTrophiesOpen] = useState(false);
  const [masteryOpen, setMasteryOpen] = useState(false);
  const [roomSettingsOpen, setRoomSettingsOpen] = useState(false);
  const [draftRoomSettings, setDraftRoomSettings] = useState<RoomSettings>(() => createDefaultRoomSettings(false));
  const [masteryState, setMasteryState] = useState<MasteryState>(loadMasteryState);
  const masteryStateRef = useRef<MasteryState>(masteryState);
  masteryStateRef.current = masteryState;
  const [achievementStats, setAchievementStats] = useState<AchievementStats>(loadAchievementStats);
  const achievementStatsRef = useRef<AchievementStats>(achievementStats);
  achievementStatsRef.current = achievementStats;
  const masteryBonuses = useMemo(() => computeMasteryBonuses(masteryState), [masteryState]);
  const masterySummary = useMemo(() => getMasteryPointsSummary(masteryState), [masteryState]);
  const [trophyToastQueue, setTrophyToastQueue] = useState<TrophyDefinition[]>([]);
  const [activeTrophyToast, setActiveTrophyToast] = useState<TrophyDefinition | null>(null);
  const [capturingAction, setCapturingAction] = useState<keyof KeyBindings | null>(null);

  const [onlineModeType, setOnlineModeType] = useState<OnlineModeType>('1v1');
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(PLAYER_NAME_KEY) || 'Arcane Mage';
    } catch {
      return 'Arcane Mage';
    }
  });
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<
    { code: string; mode: OnlineModeType; hostName: string; roomName?: string; playerCount: number; maxPlayers: number; settings?: RoomSettings }[]
  >([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>({
    hp: 100,
    ehp: 120,
    emax: 120,
    shield: 0,
    mode: 'practice',
    timer: 60,
    score: 0,
    queue: [],
    activeComboName: null,
    castAnnouncement: null,
    flying: false,
    flyTime: 0,
    aiming: false,
    crosshairHit: false,
    fpsText: '',
    staffName: STAFF_NAMES[0],
    charging: false,
    chargeProgress: 0,
  });

  const [endInfo, setEndInfo] = useState<{ win: boolean; title: string; msg: string }>({
    win: true,
    title: 'Victory!',
    msg: '',
  });

  const [damagePops, setDamagePops] = useState<DamageNumber[]>([]);
  const popIdRef = useRef(1);
  const [screenFlash, setScreenFlash] = useState<{ color: string; opacity: number }>({
    color: '#dff0ff',
    opacity: 0,
  });

  const menuRef = useRef<MenuView>(menu);
  menuRef.current = menu;
  const spellbookRef = useRef(spellbookOpen);
  spellbookRef.current = spellbookOpen;
  const trophiesRef = useRef(trophiesOpen);
  trophiesRef.current = trophiesOpen;
  const masteryRef = useRef(masteryOpen);
  masteryRef.current = masteryOpen;
  const roomSettingsRef = useRef(roomSettingsOpen);
  roomSettingsRef.current = roomSettingsOpen;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const releaseDragRef = useRef<ReleaseDragState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const applyAchievementUpdate = useCallback(
    (updater: (prev: AchievementStats) => { next: AchievementStats; unlocked: TrophyDefinition[] }) => {
      const { next, unlocked } = updater(achievementStatsRef.current);
      achievementStatsRef.current = next;
      setAchievementStats(next);
      if (unlocked.length > 0) {
        setTrophyToastQueue((prev) => [...prev, ...unlocked]);
      }
    },
    []
  );

  const applyMasteryUpdate = useCallback(
    (updater: (prev: MasteryState) => { next: MasteryState; pointsGained: number }) => {
      const { next } = updater(masteryStateRef.current);
      masteryStateRef.current = next;
      setMasteryState(next);
    },
    []
  );

  useEffect(() => {
    if (activeTrophyToast || trophyToastQueue.length === 0) return;
    const [nextToast, ...rest] = trophyToastQueue;
    setActiveTrophyToast(nextToast);
    setTrophyToastQueue(rest);
    sound.playTrophyUnlock();
  }, [activeTrophyToast, trophyToastQueue]);

  useEffect(() => {
    if (!activeTrophyToast) return;
    const timer = window.setTimeout(() => {
      setActiveTrophyToast(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [activeTrophyToast]);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    sound.unlock();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const el = (rootRef.current || document.documentElement) as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Ignore if browser or embed blocks fullscreen
    }
  }, []);

  const updatePrefs = useCallback((patch: Partial<GamePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      engineRef.current?.applyPrefs(next);
      return next;
    });
  }, []);

  const handleSelectDeviceMode = (mode: DeviceMode) => {
    sound.unlock();
    updatePrefs({ deviceMode: mode });
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SigilDuelEngine(container, prefs, {
      onHud: (snap) => setHud(snap),
      onDamagePop: (x, y, amount, color, label) => {
        const id = popIdRef.current++;
        setDamagePops((prev) => [...prev.slice(-10), { id, x, y, amount, color, label }]);
        window.setTimeout(() => {
          setDamagePops((prev) => prev.filter((p) => p.id !== id));
        }, 1000);
      },
      onScreenFlash: (color, opacity) => {
        setScreenFlash({ color, opacity });
        requestAnimationFrame(() => {
          setScreenFlash({ color, opacity: 0 });
        });
      },
      onPauseToggle: () => {
        if (spellbookRef.current) {
          setSpellbookOpen(false);
          return;
        }
        if (trophiesRef.current) {
          setTrophiesOpen(false);
          return;
        }
        if (masteryRef.current) {
          setMasteryOpen(false);
          return;
        }
        if (roomSettingsRef.current) {
          setRoomSettingsOpen(false);
          return;
        }
        if (menuRef.current === 'none') {
          engine.pause();
          setMenu('pause');
        } else if (menuRef.current === 'pause') {
          engine.resume();
          setMenu('none');
        }
      },
      onSpellCast: (info) => {
        applyAchievementUpdate((prev) => recordSpellCastStats(prev, info));
        applyMasteryUpdate((prev) => awardMasteryProgress(prev, { type: 'cast', elements: info.elements }));
      },
      onRitualComplete: (info) => {
        applyAchievementUpdate((prev) => recordRitualStats(prev));
        applyMasteryUpdate((prev) => awardMasteryProgress(prev, { type: 'ritual', element: info.element }));
      },
      onAttackClash: (info) => {
        applyAchievementUpdate((prev) => recordClashStats(prev, info));
      },
      onWaveReached: (wave) => {
        applyAchievementUpdate((prev) => recordModeOutcomeStats(prev, { mode: 'wave', win: false, wave }));
      },
      onWaveCleared: ({ wave, isEvent }) => {
        applyMasteryUpdate((prev) => awardMasteryProgress(prev, { type: 'wave_clear', wave, isEvent }));
        if (isEvent) {
          applyAchievementUpdate((prev) => recordWaveEventClearStats(prev));
        }
      },
      onBossPhase: (phase) => {
        if (phase === 2 || phase === 3) {
          applyMasteryUpdate((prev) => awardMasteryProgress(prev, { type: 'boss_phase', phase }));
        }
        applyAchievementUpdate((prev) => recordBossPhaseStats(prev, phase));
      },
      onGameEnd: (win, title, msg, mode) => {
        if (mode) {
          applyAchievementUpdate((prev) => recordModeOutcomeStats(prev, { mode, win }));
          if (win) {
            applyMasteryUpdate((prev) => awardMasteryProgress(prev, { type: 'victory', mode }));
          }
        }
        setEndInfo({ win, title, msg });
        setMenu('end');
      },
    });

    engineRef.current = engine;
    engine.setMasteryBonuses(masteryBonuses);
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const rawMode = params.get('mode');
      const modeArg: Exclude<GameMode, 'multiplayer'> =
        rawMode === 'duel' || rawMode === 'wave' ? rawMode : 'practice';
      setMenu('none');
      engine.startMode(modeArg);
    }
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setMasteryBonuses(masteryBonuses);
  }, [masteryBonuses]);

  // Expose high-level screen state for automated checks
  useEffect(() => {
    const state =
      menu === 'none'
        ? 'playing'
        : menu === 'pause'
          ? 'paused'
          : menu === 'end'
            ? 'gameover'
            : 'title';
    document.body.dataset.state = state;
  }, [menu]);

  // Keyboard shortcuts for Home Enter, Spellbook (B), and Mastery Trees (M)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (capturingAction) return;
      if (e.key === 'Enter' && menuRef.current === 'home') {
        sound.unlock();
        setMenu('modes');
      } else if (e.key.toLowerCase() === 'b' && menuRef.current === 'none') {
        setMasteryOpen(false);
        setSpellbookOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'm' && menuRef.current === 'none') {
        setSpellbookOpen(false);
        setMasteryOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capturingAction]);

  // Return from end screen automatically when multiplayer rematch countdown begins
  useEffect(() => {
    if (
      menu === 'end' &&
      hud.mode === 'multiplayer' &&
      (hud.mp?.phase === 'countdown' || hud.mp?.phase === 'active')
    ) {
      setMenu('none');
    }
  }, [menu, hud.mode, hud.mp?.phase]);

  const fetchOpenRooms = useCallback(async () => {
    setRoomsLoading(true);
    try {
      const res = await fetch(`/api/rooms?mode=${onlineModeType}`);
      if (res.ok) {
        const data = (await res.json()) as {
          rooms?: {
            code: string;
            mode: OnlineModeType;
            hostName: string;
            roomName?: string;
            playerCount: number;
            maxPlayers: number;
            settings?: RoomSettings;
          }[];
        };
        setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
      }
    } catch {
      // ignore network error
    } finally {
      setRoomsLoading(false);
    }
  }, [onlineModeType]);

  useEffect(() => {
    if (menu !== 'mplobby') return;
    void fetchOpenRooms();
    const id = window.setInterval(() => {
      void fetchOpenRooms();
    }, 4000);
    return () => window.clearInterval(id);
  }, [menu, fetchOpenRooms]);

  const deviceMode: DeviceMode = prefs.deviceMode === 'mobile' ? 'mobile' : 'computer';
  const mobileLayout = resolveMobileLayout(prefs.mobileLayout);

  const persistPlayerName = (name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // ignore storage errors
    }
  };

  const launchMultiplayer = (action: 'quick' | 'create' | 'join', code?: string, overrideSettings?: RoomSettings) => {
    sound.unlock();
    setSpellbookOpen(false);
    setTrophiesOpen(false);
    setMasteryOpen(false);
    setRoomSettingsOpen(false);
    setMenu('none');
    engineRef.current?.startMultiplayer({
      action,
      mode: onlineModeType,
      roomCode: code,
      name: playerName.trim() || 'Arcane Mage',
      settings: action === 'create' ? (overrideSettings || draftRoomSettings) : undefined,
    });
  };

  const copyRoomCode = (code: string) => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const openOnlineLobby = (modeType: OnlineModeType) => {
    sound.unlock();
    setOnlineModeType(modeType);
    setMenu('mplobby');
  };

  const startMode = (mode: GameMode) => {
    if (mode === 'multiplayer') {
      sound.unlock();
      setMenu('mplobby');
      return;
    }
    sound.unlock();
    setSpellbookOpen(false);
    setTrophiesOpen(false);
    setMasteryOpen(false);
    setRoomSettingsOpen(false);
    setMenu('none');
    engineRef.current?.startMode(mode);
  };

  const handleResume = () => {
    sound.unlock();
    engineRef.current?.resume();
    setMenu('none');
  };

  const handleRestart = () => {
    sound.unlock();
    if (hud.mode === 'multiplayer') {
      engineRef.current?.requestRematch();
      return;
    }
    setMenu('none');
    engineRef.current?.startMode(hud.mode);
  };

  const handleCycleStaff = () => {
    sound.unlock();
    const idx = engineRef.current?.cycleStaff();
    if (idx !== undefined) {
      updatePrefs({ ws: idx });
    }
  };

  const handleQuickLoadCombo = (elements: ElementKey[]) => {
    sound.unlock();
    const eng = engineRef.current;
    if (!eng) return;
    eng.clearQueue();
    elements.forEach((el) => eng.storeElement(el));
  };

  const beginCaptureKey = (action: keyof KeyBindings) => {
    setCapturingAction(action);
    engineRef.current?.setKeyCapture((newKey) => {
      if (newKey) {
        setKb((prev) => {
          const old = prev[action];
          const other = (Object.keys(prev) as (keyof KeyBindings)[]).find(
            (a) => prev[a] === newKey && a !== action
          );
          const next = { ...prev, [action]: newKey };
          if (other) next[other] = old;
          engineRef.current?.setKeyBindings(next);
          updatePrefs({ kb: next });
          return next;
        });
      }
      setCapturingAction(null);
      engineRef.current?.setKeyCapture(null);
    });
  };

  const resetKeys = () => {
    const next = { ...DEFAULT_KEY_BINDINGS };
    setKb(next);
    engineRef.current?.setKeyBindings(next);
    updatePrefs({ kb: undefined });
  };

  const inGame = menu === 'none';
  const is2v2 = hud.mode === 'multiplayer' && hud.mp?.modeType === '2v2';
  const isSpectating2v2 = is2v2 && hud.mp?.phase === 'active' && hud.hp <= 0;
  const allies2v2 = is2v2 ? hud.mp?.players.filter((p) => p.isAlly) ?? [] : [];
  const enemies2v2 = is2v2 ? hud.mp?.players.filter((p) => !p.isAlly) ?? [] : [];
  const playerMax =
    hud.mode === 'multiplayer'
      ? hud.mp?.settings?.maxHp || hud.maxHp || MULTIPLAYER_MAX_HP
      : hud.maxHp || 100;
  const unlockedTrophyCount = TROPHIES.filter((t) => Boolean(achievementStats.unlockedAt[t.id])).length;
  const inRoomContext = Boolean(hud.mode === 'multiplayer' && (inGame || menu === 'pause' || menu === 'end'));
  const isRoomHost = Boolean(hud.mp && (!hud.mp.hostId || hud.mp.hostId === hud.mp.playerId));
  const totalRounds = hud.mp?.totalRounds ?? 1;
  const mySetScore = hud.mp ? (hud.mp.teamScores?.[hud.mp.myTeam] ?? 0) : 0;
  const oppSetScore = hud.mp ? (hud.mp.teamScores?.[hud.mp.myTeam === 0 ? 1 : 0] ?? 0) : 0;

  const handleResetAchievements = () => {
    const empty = createEmptyAchievementStats();
    saveAchievementStats(empty);
    achievementStatsRef.current = empty;
    setAchievementStats(empty);
    setTrophyToastQueue([]);
    setActiveTrophyToast(null);
  };

  return (
    <div ref={rootRef} className="relative w-full h-full overflow-hidden bg-[#0b0816] select-none">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Menu Fullscreen Toggle Button */}
      {!inGame && (
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
          className="fixed right-3 top-3 z-30 w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-200/50 transition-colors cursor-pointer"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.78)' }}
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4 text-amber-200" /> : <Maximize2 className="w-4 h-4 text-amber-200" />}
        </button>
      )}

      {/* Trophy Unlock Toast Banner */}
      {activeTrophyToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 w-full max-w-sm">
          <div
            className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-amber-300/45 shadow-2xl"
            style={{ backgroundColor: 'rgba(16, 11, 34, 0.94)' }}
          >
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-300/35 flex items-center justify-center shrink-0">
              <Trophy className="w-4.5 h-4.5 text-amber-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Trophy Unlocked · {activeTrophyToast.tier}
              </div>
              <div className="text-sm font-semibold text-white truncate">{activeTrophyToast.title}</div>
              <div className="text-[11px] text-slate-300 truncate">{activeTrophyToast.description}</div>
            </div>
          </div>
        </div>
      )}

      {/* Screen Flash Overlay */}
      <div
        className="fixed inset-0 pointer-events-none z-20 transition-opacity duration-300"
        style={{ backgroundColor: screenFlash.color, opacity: screenFlash.opacity }}
      />

      {/* Blindness Shadow Veil Overlay */}
      {inGame && (hud.playerEffects?.blind || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-15 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(circle, rgba(10,4,22,0.82) 16%, rgba(4,1,10,0.97) 68%)',
            opacity: Math.min(1, (hud.playerEffects?.blind || 0) / 0.8),
          }}
        />
      )}

      {/* Subtle Screen-Edge Elemental Status Vignettes */}
      {inGame && (hud.playerEffects?.chill || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 58%, rgba(56, 189, 248, 0.28) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.chill || 0) / 0.6),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.burn || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 58%, rgba(249, 115, 22, 0.28) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.burn || 0) / 0.6),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.shock || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-150"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 60%, rgba(250, 204, 21, 0.3) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.shock || 0) / 0.35),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.bleed || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 60%, rgba(225, 29, 72, 0.26) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.bleed || 0) / 0.6),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.frostbitten || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 52%, rgba(186, 230, 253, 0.34) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.frostbitten || 0) / 0.6),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.silenced || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 56%, rgba(244, 63, 94, 0.28) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.silenced || 0) / 0.5),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.cursed || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 54%, rgba(147, 51, 234, 0.3) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.cursed || 0) / 0.6),
          }}
        />
      )}
      {inGame && (hud.playerEffects?.disoriented || 0) > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-14 transition-opacity duration-200"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 58%, rgba(254, 240, 138, 0.22) 100%)',
            opacity: Math.min(1, (hud.playerEffects?.disoriented || 0) / 0.6),
          }}
        />
      )}

      {/* Floating Damage Numbers */}
      <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden">
        {damagePops.map((pop) => (
          <PixelDamagePop key={pop.id} pop={pop} />
        ))}
      </div>

      {/* Gameplay HUD */}
      {inGame && (
        <>
          {/* Top Health Bars & Mode Status */}
          <header className="fixed top-0 left-0 right-0 z-10 p-2.5 sm:px-5 sm:pt-3 pointer-events-none">
            <div className="grid grid-cols-[1fr_auto_1fr] gap-2 sm:gap-4 max-w-5xl mx-auto items-start">
              <div className="min-w-0">
                {is2v2 && allies2v2.length > 0 ? (
                  <div className="space-y-1.5">
                    {allies2v2.map((ally) => {
                      const isMe = ally.id === hud.mp?.playerId;
                      return (
                        <ArcaneHealthBar
                          key={ally.id}
                          name={ally.name}
                          subtitle={isMe ? 'You' : 'Ally'}
                          hp={ally.hp}
                          maxHp={ally.maxHp}
                          tone={isMe ? 'player' : 'ally'}
                          align="left"
                          compact
                          shieldSec={isMe ? hud.shield : 0}
                          ko={ally.hp <= 0}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <ArcaneHealthBar
                    name={hud.mode === 'multiplayer' ? hud.mp?.playerName || 'You' : 'You'}
                    hp={hud.hp}
                    maxHp={playerMax}
                    tone="player"
                    align="left"
                    shieldSec={hud.shield}
                    ko={hud.hp <= 0}
                  />
                )}
                {((hud.activeBuffs?.pyrePower || 0) > 0 || (hud.activeBuffs?.zephyrHaste || 0) > 0) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(hud.activeBuffs?.pyrePower || 0) > 0 && (
                      <span className="px-2 py-0.5 rounded border border-orange-300/45 bg-orange-950/80 text-[11px] text-amber-200 font-medium font-mono-num">
                        🔥 Pyre Power {hud.activeBuffs!.pyrePower.toFixed(1)}s · +25% Dmg
                      </span>
                    )}
                    {(hud.activeBuffs?.zephyrHaste || 0) > 0 && (
                      <span className="px-2 py-0.5 rounded border border-cyan-300/45 bg-cyan-950/80 text-[11px] text-cyan-200 font-medium font-mono-num">
                        💨 Zephyr Haste {hud.activeBuffs!.zephyrHaste.toFixed(1)}s · +35% Spd
                      </span>
                    )}
                  </div>
                )}
                {hud.playerEffects && ALL_STATUS_KEYS.some((k) => (hud.playerEffects?.[k] || 0) > 0) && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ALL_STATUS_KEYS.map((key) => {
                      const val = hud.playerEffects?.[key] || 0;
                      if (val <= 0) return null;
                      const meta = STATUS_META[key];
                      return (
                        <span
                          key={key}
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium font-mono-num ${meta.badgeClass}`}
                        >
                          {meta.icon} {meta.label} {val.toFixed(1)}s{meta.note ? ` · ${meta.note}` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Center Arcane Duel Crest */}
              <div className="pt-3 sm:pt-3.5 flex items-center justify-center shrink-0" aria-hidden="true">
                <div
                  className="w-6 h-6 sm:w-7 sm:h-7 rotate-45 flex items-center justify-center border border-amber-300/55 shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, rgba(16, 11, 34, 0.94), rgba(46, 30, 82, 0.92))',
                    boxShadow: '0 0 12px rgba(212, 175, 55, 0.25)',
                  }}
                >
                  <Swords className="-rotate-45 w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-200" />
                </div>
              </div>

              <div className="min-w-0">
                {is2v2 ? (
                  enemies2v2.length > 0 ? (
                    <div className="space-y-1.5">
                      {enemies2v2.map((rival) => (
                        <ArcaneHealthBar
                          key={rival.id}
                          name={rival.name}
                          hp={rival.hp}
                          maxHp={rival.maxHp}
                          tone="enemy"
                          align="right"
                          compact
                          ko={rival.hp <= 0}
                        />
                      ))}
                    </div>
                  ) : (
                    <ArcaneHealthBar
                      name="Waiting for Rivals..."
                      hp={0}
                      maxHp={180}
                      tone="enemy"
                      align="right"
                      compact
                    />
                  )
                ) : (
                  <ArcaneHealthBar
                    name={
                      hud.mode === 'multiplayer'
                        ? hud.mp?.opponentName || 'Waiting for Rival...'
                        : hud.mode === 'duel'
                          ? hud.bossPhase && hud.bossPhase > 1 && hud.bossPhaseName
                            ? `Arcane Boss · P${hud.bossPhase} ${hud.bossPhaseName}`
                            : 'Arcane Boss · P1'
                          : hud.mode === 'wave'
                            ? hud.waveTargetName
                              ? hud.waveTargetRole && hud.waveTargetRole !== 'caster' && hud.waveTargetRole !== 'champion'
                                ? `${hud.waveTargetName} · ${hud.waveTargetRole.charAt(0).toUpperCase()}${hud.waveTargetRole.slice(1)}`
                                : hud.waveTargetName
                              : hud.waveRemaining === 0
                                ? 'Wave Cleared!'
                                : 'Enemy Mage'
                            : 'Training Dummy'
                    }
                    hp={hud.ehp}
                    maxHp={hud.emax}
                    tone="enemy"
                    align="right"
                    shieldSec={hud.mode === 'multiplayer' ? hud.mp?.opponentShield || 0 : 0}
                    ko={hud.ehp <= 0 && hud.mode !== 'practice'}
                    isBoss={hud.mode === 'duel'}
                  />
                )}
                {hud.enemyEffects && ALL_STATUS_KEYS.some((k) => (hud.enemyEffects?.[k] || 0) > 0) && (
                  <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">
                    {ALL_STATUS_KEYS.map((key) => {
                      const val = hud.enemyEffects?.[key] || 0;
                      if (val <= 0) return null;
                      const meta = STATUS_META[key];
                      return (
                        <span
                          key={key}
                          className={`px-2 py-0.5 rounded border text-[11px] font-medium font-mono-num ${meta.badgeClass}`}
                        >
                          {meta.icon} {meta.label} {val.toFixed(1)}s{meta.note ? ` · ${meta.note}` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Wave Arena Status Strip */}
            {hud.mode === 'wave' && (
              <div className="mt-2 flex justify-center pointer-events-none">
                <div
                  className="inline-flex items-center gap-3 px-3.5 py-1 rounded-xl border border-amber-300/30 text-xs text-slate-100"
                  style={{ backgroundColor: 'rgba(15, 11, 29, 0.78)' }}
                >
                  <span className="font-semibold text-amber-200 font-mono-num">WAVE {hud.wave ?? 1}</span>
                  {hud.waveEventName && (
                    <span
                      className="font-semibold uppercase tracking-wide border-l border-white/15 pl-3 text-[11px]"
                      style={{ color: hud.waveEventColor || '#fb923c' }}
                    >
                      {hud.waveEventName}
                    </span>
                  )}
                  <span className="text-slate-300 border-l border-white/15 pl-3 font-mono-num">
                    Left: {hud.waveRemaining ?? 0} / {hud.waveTotal ?? 0}
                  </span>
                  <span className="text-emerald-300 border-l border-white/15 pl-3 font-mono-num">
                    KOs: {hud.waveKills ?? 0}
                  </span>
                </div>
              </div>
            )}

            {/* Multiplayer Room & Ping Bar */}
            {hud.mode === 'multiplayer' && hud.mp && (
              <div className="mt-2 flex justify-center pointer-events-auto">
                <div
                  className="inline-flex items-center gap-2.5 px-3.5 py-1 rounded-xl border border-white/15 text-xs text-slate-200 max-w-full"
                  style={{ backgroundColor: 'rgba(15, 11, 29, 0.84)' }}
                >
                  <span className="font-semibold uppercase text-violet-300 shrink-0">{hud.mp.modeType}</span>
                  {totalRounds > 1 && (
                    <span
                      data-round-scoreboard="true"
                      className="inline-flex items-center gap-1.5 border-l border-white/15 pl-2.5 font-mono-num whitespace-nowrap shrink-0"
                    >
                      <span className="text-amber-200 font-semibold">
                        R{hud.mp.roundNumber}/{totalRounds}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-emerald-300 font-bold">{mySetScore}</span>
                      <span className="text-slate-400">–</span>
                      <span className="text-rose-300 font-bold">{oppSetScore}</span>
                    </span>
                  )}
                  {hud.mp.settings?.roomName && (
                    <span className="text-slate-100 font-medium border-l border-white/15 pl-2.5 truncate max-w-[140px]">
                      {hud.mp.settings.roomName}
                    </span>
                  )}
                  {hud.mp.roomCode ? (
                    <button
                      type="button"
                      onClick={() => copyRoomCode(hud.mp?.roomCode || '')}
                      title="Copy Room Code"
                      className="inline-flex items-center gap-1.5 font-mono-num font-semibold text-amber-200 hover:text-white border-l border-white/15 pl-2.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>ROOM {hud.mp.roomCode}</span>
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 opacity-80" />}
                    </button>
                  ) : (
                    <span className="text-slate-300 border-l border-white/15 pl-2.5 whitespace-nowrap">Connecting...</span>
                  )}
                  {hud.mp.pingMs !== null && (
                    <span className="font-mono-num text-[11px] text-emerald-300 border-l border-white/15 pl-2.5 whitespace-nowrap shrink-0">
                      {hud.mp.pingMs} ms
                    </span>
                  )}
                  <button
                    type="button"
                    data-open-room-settings="true"
                    onClick={() => {
                      sound.unlock();
                      setRoomSettingsOpen(true);
                    }}
                    title="Room Settings"
                    className="inline-flex items-center gap-1 text-slate-200 hover:text-amber-200 border-l border-white/15 pl-2.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                    <span className="hidden sm:inline">Rules</span>
                  </button>
                </div>
              </div>
            )}

            {/* Top-right Quick Utility Buttons */}
            <div className="fixed right-3 top-14 flex flex-col gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  engineRef.current?.pause();
                  setMenu('pause');
                }}
                title="Menu (Esc)"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-200/50 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  updatePrefs({ mute: !prefs.mute });
                }}
                title={prefs.mute ? 'Unmute Sound' : 'Mute Sound'}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-200/50 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
              >
                {prefs.mute ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-amber-200" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  setMasteryOpen(false);
                  setSpellbookOpen((v) => !v);
                }}
                title={`Grimoire / All ${COMBO_RECIPES.length} Combos (B)`}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-300/60 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
              >
                <BookOpen className="w-4 h-4 text-amber-200" />
              </button>
              <button
                type="button"
                data-open-mastery="true"
                onClick={() => {
                  sound.unlock();
                  setSpellbookOpen(false);
                  setMasteryOpen((v) => !v);
                }}
                title="Elemental Mastery Trees (M)"
                className="relative w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-300/60 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                {masterySummary.available > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 font-mono-num text-[10px] font-bold leading-tight">
                    {masterySummary.available}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                aria-label={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-[#ece4f6] border border-violet-300/25 hover:border-amber-200/50 transition-colors cursor-pointer"
                style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4 text-amber-200" /> : <Maximize2 className="w-4 h-4 text-amber-200" />}
              </button>
            </div>
          </header>

          {/* Small Open World Tactical Radar & Current Zone */}
          {hud.mode === 'multiplayer' && hud.openWorld && (() => {
            const ow = hud.openWorld;
            const fwdX = -Math.sin(ow.playerYaw);
            const fwdZ = -Math.cos(ow.playerYaw);
            const rightX = Math.cos(ow.playerYaw);
            const rightZ = -Math.sin(ow.playerYaw);
            const radarScale = 40 / 60;
            const nearestEnemy = ow.markers
              .filter((m) => !m.isAlly && m.alive)
              .sort((a, b) => a.dist - b.dist)[0];

            return (
              <div
                data-open-world-hud="true"
                data-zone-name={ow.zoneName}
                className="fixed left-2 sm:left-3 top-[102px] sm:top-[104px] z-10 pointer-events-none flex items-start gap-2.5"
              >
                <div
                  className="rounded-2xl border border-violet-300/25 p-1 sm:p-1.5 shadow-xl"
                  style={{ backgroundColor: 'rgba(11, 8, 22, 0.78)' }}
                >
                  <svg width="88" height="88" viewBox="-46 -46 92 92" className="block w-[62px] h-[62px] sm:w-[88px] sm:h-[88px]">
                    {/* Radar Range Rings */}
                    <circle cx="0" cy="0" r="42" fill="rgba(16, 13, 34, 0.72)" stroke="rgba(196, 181, 253, 0.28)" strokeWidth="1" />
                    <circle cx="0" cy="0" r="24" fill="none" stroke="rgba(196, 181, 253, 0.14)" strokeWidth="1" strokeDasharray="3 3" />
                    {/* Forward FOV Wedge */}
                    <path d="M 0 0 L -21 -36 A 42 42 0 0 1 21 -36 Z" fill="rgba(167, 139, 250, 0.1)" />

                    {/* Valley Zone Landmarks */}
                    {OPEN_WORLD_ZONES.map((z) => {
                      const dx = z.x - ow.playerX;
                      const dz = z.z - ow.playerZ;
                      const rx = (dx * rightX + dz * rightZ) * radarScale;
                      const ry = -(dx * fwdX + dz * fwdZ) * radarScale;
                      const dPx = Math.hypot(rx, ry);
                      if (dPx > 40) return null;
                      return (
                        <circle
                          key={z.id}
                          cx={rx}
                          cy={ry}
                          r={z.id === 'plaza' ? 2.6 : 1.9}
                          fill={z.id === 'plaza' ? 'rgba(251, 191, 36, 0.55)' : 'rgba(251, 191, 36, 0.38)'}
                        />
                      );
                    })}

                    {/* Remote Mages (Allies & Enemies) */}
                    {ow.markers.map((m) => {
                      if (!m.alive) return null;
                      const rawR = m.dist * radarScale;
                      const clampedR = Math.min(38, rawR);
                      const mx = Math.sin(m.bearingRad) * clampedR;
                      const my = -Math.cos(m.bearingRad) * clampedR;
                      return (
                        <g key={m.id}>
                          <circle
                            cx={mx}
                            cy={my}
                            r={m.isAlly ? 3.2 : 3.8}
                            fill={m.isAlly ? '#38bdf8' : '#fb7185'}
                            stroke="#0b0816"
                            strokeWidth="1.1"
                          />
                        </g>
                      );
                    })}

                    {/* Player Arrow */}
                    <polygon points="0,-5.5 3.6,3.8 0,1.6 -3.6,3.8" fill="#34d399" stroke="#06281e" strokeWidth="0.9" />
                  </svg>
                </div>

                <div
                  className="hidden sm:flex flex-col gap-0.5 px-2.5 py-1.5 rounded-xl border border-violet-300/20 text-[11px] leading-tight"
                  style={{ backgroundColor: 'rgba(11, 8, 22, 0.78)' }}
                >
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-200 whitespace-nowrap">
                    <Compass className="w-3 h-3 text-amber-300 shrink-0" />
                    {ow.zoneName}
                  </span>
                  {nearestEnemy ? (
                    <span className="font-mono-num text-rose-300 whitespace-nowrap">
                      Rival {nearestEnemy.dist}m
                    </span>
                  ) : (
                    <span className="font-mono-num text-slate-400 whitespace-nowrap">
                      Open Valley
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Ritual Channeling Progress Overlay */}
          {hud.ritual && (
            <div
              data-ritual-hud="true"
              className="fixed top-24 left-1/2 -translate-x-1/2 z-15 pointer-events-none w-full max-w-xs px-4"
            >
              <div
                className={`rounded-xl border px-3.5 py-2.5 shadow-2xl ${
                  hud.ritual.insideCircle ? 'border-cyan-300/55' : 'border-rose-400/75'
                }`}
                style={{ backgroundColor: 'rgba(14, 11, 30, 0.9)' }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-1.5">
                  <span className="flex items-center gap-1.5 text-amber-100 truncate">
                    <span>{ELEMENT_META[hud.ritual.element].icon}</span>
                    <span className="truncate">{hud.ritual.name}</span>
                  </span>
                  <span className="font-mono-num text-cyan-200 shrink-0">
                    {Math.min(100, Math.round(hud.ritual.progress * 100))}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/55 overflow-hidden border border-white/15">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${Math.min(100, Math.max(4, Math.round(hud.ritual.progress * 100)))}%`,
                      backgroundColor: hud.ritual.insideCircle
                        ? ELEMENT_META[hud.ritual.element].color
                        : '#fb7185',
                    }}
                  />
                </div>
                <div
                  className={`mt-1.5 text-[11px] font-medium text-center font-mono-num ${
                    hud.ritual.insideCircle ? 'text-slate-300' : 'text-rose-300'
                  }`}
                >
                  {hud.ritual.insideCircle
                    ? `Hold ${keyLabel(kb.release)} inside circle · ${Math.max(0, (1 - hud.ritual.progress) * hud.ritual.duration).toFixed(1)}s`
                    : 'Return inside the Ritual circle!'}
                </div>
              </div>
            </div>
          )}

          {/* 2v2 KO Spectator Banner */}
          {isSpectating2v2 && (
            <div className="fixed top-28 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <div
                className="px-4 py-1.5 rounded-xl border border-sky-400/50 text-xs sm:text-sm font-semibold text-sky-200 tracking-wide whitespace-nowrap shadow-lg"
                style={{ backgroundColor: 'rgba(11, 16, 36, 0.86)', textShadow: '0 1px 3px #000' }}
              >
                SPECTATING TEAMMATE — MATCH IN PROGRESS
              </div>
            </div>
          )}

          {/* Multiplayer Waiting / Error Banner */}
          {hud.mode === 'multiplayer' && hud.mp && (hud.mp.phase === 'waiting' || hud.mp.phase === 'connecting' || hud.mp.error) && (
            <div className="fixed top-[102px] sm:top-28 left-1/2 -translate-x-1/2 z-10 pointer-events-auto w-[calc(100vw-164px)] sm:w-auto sm:max-w-lg">
              <div
                className="px-4 py-2 rounded-xl border border-violet-400/40 text-xs sm:text-sm text-center text-slate-100 shadow-lg flex flex-col items-center gap-1.5"
                style={{ backgroundColor: 'rgba(17, 12, 34, 0.88)' }}
              >
                {hud.mp.error ? (
                  <>
                    <div className="text-rose-300 font-semibold">{hud.mp.error}</div>
                    <button
                      type="button"
                      onClick={() => {
                        engineRef.current?.stopToMenu();
                        setMenu('mplobby');
                      }}
                      className="px-3 py-1 rounded-lg bg-[#7c5cff] hover:bg-[#8c70ff] text-white text-xs font-medium cursor-pointer"
                    >
                      Back to Lobby
                    </button>
                  </>
                ) : hud.mp.phase === 'connecting' ? (
                  <div>Connecting to arena server...</div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span>
                        {is2v2
                          ? `Waiting for mages (${hud.mp.players.length}/4) · Warm up while squad fills! Code:`
                          : 'Waiting for challenger · Warm up while they join! Share code:'}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyRoomCode(hud.mp?.roomCode || '')}
                        className="px-2 py-0.5 rounded bg-violet-600/60 hover:bg-violet-500/70 text-amber-200 font-mono-num font-bold cursor-pointer whitespace-nowrap"
                      >
                        {hud.mp.roomCode}
                      </button>
                    </div>
                    {hud.mp.settings && (
                      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300 font-mono-num">
                        <span>{formatRoomSettingsSummary(hud.mp.settings)}</span>
                        <button
                          type="button"
                          onClick={() => {
                            sound.unlock();
                            setRoomSettingsOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-amber-200 font-sans font-semibold cursor-pointer whitespace-nowrap transition-colors"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>{isRoomHost ? 'Room Settings' : 'View Rules'}</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Round Intermission Overlay */}
          {hud.mode === 'multiplayer' && hud.mp?.phase === 'round_intermission' && (
            <div
              data-round-intermission="true"
              className="fixed inset-0 pointer-events-none z-10 flex flex-col items-center justify-center px-4"
            >
              <div
                className="px-6 py-4 rounded-2xl border border-amber-300/45 text-center shadow-2xl max-w-sm w-full"
                style={{ backgroundColor: 'rgba(14, 10, 28, 0.9)' }}
              >
                <div className="text-[11px] uppercase tracking-[0.22em] text-violet-200 font-semibold font-mono-num">
                  Round {hud.mp.roundNumber} of {totalRounds} Complete
                </div>
                <div
                  className={`font-display text-3xl sm:text-4xl font-bold mt-1 ${
                    hud.mp.lastRoundWinnerTeam === hud.mp.myTeam ? 'text-amber-300' : 'text-rose-400'
                  }`}
                >
                  {hud.mp.lastRoundWinnerTeam === hud.mp.myTeam ? 'ROUND WON' : 'ROUND LOST'}
                </div>
                {hud.mp.lastRoundFinisher && (
                  <div className="text-xs text-slate-300 mt-1">
                    Finisher: <span className="text-amber-200 font-medium">{hud.mp.lastRoundFinisher}</span>
                  </div>
                )}
                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-center gap-3 font-mono-num text-lg font-bold">
                  <span className="text-emerald-300">{mySetScore}</span>
                  <span className="text-slate-400 text-sm">–</span>
                  <span className="text-rose-300">{oppSetScore}</span>
                  <span className="text-xs font-normal text-slate-400 ml-1">(Best of {totalRounds})</span>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-300">Next round starting shortly...</div>
              </div>
            </div>
          )}

          {/* Multiplayer Countdown Overlay */}
          {hud.mode === 'multiplayer' && hud.mp?.phase === 'countdown' && hud.mp.countdown > 0 && (
            <div className="fixed inset-0 pointer-events-none z-10 flex flex-col items-center justify-center">
              {totalRounds > 1 && (
                <div
                  className="text-xs sm:text-sm uppercase tracking-[0.25em] text-amber-200 font-semibold font-mono-num mb-1"
                  style={{ textShadow: '0 2px 6px #000' }}
                >
                  Round {hud.mp.roundNumber} of {totalRounds} · Series {mySetScore}–{oppSetScore}
                </div>
              )}
              <div
                className="font-display text-7xl sm:text-8xl font-bold text-amber-300"
                style={{ textShadow: '0 0 28px rgba(124, 92, 255, 0.95), 0 4px 12px #000' }}
              >
                {hud.mp.countdown}
              </div>
              <div className="text-sm uppercase tracking-[0.25em] text-violet-200 font-semibold mt-1" style={{ textShadow: '0 2px 6px #000' }}>
                {is2v2 ? '2v2 Match Starting' : totalRounds > 1 ? `Round ${hud.mp.roundNumber} Starting` : 'Duel Starting'}
              </div>
            </div>
          )}

          {/* Dragon Flight Status Banner */}
          {hud.flying && (
            <div
              className="fixed top-20 left-1/2 -translate-x-1/2 z-10 px-4 py-1.5 rounded-lg border border-orange-400/40 text-xs font-medium text-orange-100 pointer-events-none whitespace-nowrap"
              style={{ backgroundColor: 'rgba(30, 14, 8, 0.8)' }}
            >
              Dragon Flight · {hud.flyTime.toFixed(1)}s · Space up / {keyLabel(kb.down)} down / R or F breathe fire
            </div>
          )}

          {/* Center Crosshair & Combo Readiness Indicator */}
          {!(hud.mode === 'multiplayer' && (hud.mp?.phase === 'round_intermission' || hud.mp?.phase === 'countdown')) && (
            <div
              className="fixed left-1/2 top-1/2 pointer-events-none z-10"
              style={{
                width: 18,
                height: 18,
                marginLeft: -9,
                marginTop: -9,
                borderRadius: '50%',
                border: `2px solid ${hud.crosshairHit ? '#ff4d4d' : 'rgba(245, 222, 179, 0.85)'}`,
                boxShadow: '0 0 6px rgba(0,0,0,0.65)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: 4,
                  height: 4,
                  marginLeft: -2,
                  marginTop: -2,
                  borderRadius: '50%',
                  backgroundColor: hud.crosshairHit ? '#ff4d4d' : 'rgba(245, 222, 179, 0.9)',
                }}
              />
            </div>
          )}

          {hud.activeComboName && (
            <div
              className="fixed left-1/2 top-[calc(50%+18px)] -translate-x-1/2 z-10 pointer-events-none text-center text-[11px] font-semibold text-amber-100 whitespace-nowrap"
              style={{ textShadow: '0 1px 4px #000' }}
            >
              {hud.activeComboName}
            </div>
          )}

          {/* Cast Announcement */}
          {hud.castAnnouncement && (
            <div
              className="fixed left-1/2 top-[34%] -translate-x-1/2 z-10 pointer-events-none font-display text-2xl sm:text-3xl font-bold text-amber-100 whitespace-nowrap"
              style={{ textShadow: '0 0 18px rgba(167, 139, 250, 0.9), 0 2px 6px #000' }}
            >
              {hud.castAnnouncement}
            </div>
          )}

          {/* Compact Left Quick Hints (Desktop) */}
          {deviceMode === 'computer' && (
            <aside
              className="hidden lg:block fixed left-3 bottom-3 z-10 pointer-events-none rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-slate-200 border border-white/15 max-w-[235px]"
              style={{ backgroundColor: 'rgba(15, 11, 29, 0.78)' }}
            >
              <div className="font-semibold text-amber-200 mb-1">
                {hud.staffName} Staff · {COMBO_RECIPES.length} Combos
              </div>
              <div>Move: {keyLabel(kb.fwd)}{keyLabel(kb.left)}{keyLabel(kb.back)}{keyLabel(kb.right)} · Jump: {keyLabel(kb.jump)} (x2)</div>
              <div>Turn: Drag / {keyLabel(kb.tl)} {keyLabel(kb.tr)} · Face: {keyLabel(kb.face)}</div>
              <div>Staff: {keyLabel(kb.staff)} · Grimoire: B · Mastery: M</div>
            </aside>
          )}

          {/* Mobile Virtual Joystick */}
          {deviceMode === 'mobile' && !isSpectating2v2 && (
            <div
              className="fixed z-20 pointer-events-auto flex flex-col items-center gap-1.5"
              style={{
                left: `${mobileLayout.joystick.x}%`,
                top: `clamp(72px, ${mobileLayout.joystick.y}%, calc(100vh - 68px))`,
                transform: `translate(-50%, -50%) scale(${mobileLayout.joystick.scale ?? 1})`,
              }}
            >
              <VirtualJoystick
                onChange={(x, y) => {
                  engineRef.current?.setJoystickInput(x, y);
                }}
              />
              <span
                className="text-[10px] font-medium text-violet-200/80 tracking-wide pointer-events-none whitespace-nowrap"
                style={{ textShadow: '0 1px 3px #000' }}
              >
                Joystick · Drag screen to look
              </span>
            </div>
          )}

          {/* Bottom Element Queue & Spell Controls Dock */}
          {!isSpectating2v2 && (
          <div
            className={
              deviceMode === 'mobile'
                ? 'fixed z-10 flex flex-col items-center gap-2 pointer-events-auto'
                : 'fixed left-1/2 bottom-3 -translate-x-1/2 z-10 flex flex-col items-center gap-2 pointer-events-auto'
            }
            style={
              deviceMode === 'mobile'
                ? {
                    left: `${mobileLayout.spells.x}%`,
                    top: `clamp(72px, ${mobileLayout.spells.y}%, calc(100vh - 54px))`,
                    transform: `translate(-50%, -50%) scale(${mobileLayout.spells.scale ?? 1})`,
                  }
                : undefined
            }
          >
            {hud.gateReady && (
              <div
                className="px-3 py-1 rounded-full text-[11px] font-semibold text-amber-200 border border-amber-400/50 pointer-events-none"
                style={{ backgroundColor: 'rgba(20, 14, 38, 0.85)', textShadow: '0 1px 3px #000' }}
              >
                Gate Ready · Click or press {keyLabel(kb.release)} to attack
              </div>
            )}
            {!hud.gateReady && (hud.voidGaleCharges ?? 0) > 0 && (
              <div
                className="px-3 py-1 rounded-full text-[11px] font-semibold text-violet-200 border border-violet-400/55 pointer-events-none"
                style={{ backgroundColor: 'rgba(20, 14, 38, 0.85)', textShadow: '0 1px 3px #000' }}
              >
                {hud.voidGaleCharges === 3
                  ? `Void Gale · 3 Orbs · Click/${keyLabel(kb.release)} to slice · Dark+Wind+Fire → Cleave`
                  : `Void Gale · ${hud.voidGaleCharges} Dismantle${hud.voidGaleCharges === 1 ? '' : 's'} Left · Click or press ${keyLabel(kb.release)}`}
              </div>
            )}
            {/* Queue Slots */}
            <div className="flex items-center gap-2">
              {[0, 1, 2, 3, 4].map((slotIdx) => {
                const el = hud.queue[slotIdx];
                return (
                  <div
                    key={slotIdx}
                    className="w-10 h-10 rounded-full flex items-center justify-center text-lg transition-transform"
                    style={{
                      backgroundColor: el ? 'rgba(20, 15, 42, 0.85)' : 'rgba(11, 8, 22, 0.5)',
                      border: el ? `2px solid ${ELEMENT_META[el].color}` : '2px dashed rgba(196, 181, 253, 0.35)',
                    }}
                  >
                    {el ? ELEMENT_META[el].icon : ''}
                  </div>
                );
              })}
              {hud.queue.length > 0 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.clearQueue()}
                  title="Clear elements (X)"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-slate-300 hover:text-amber-100 border border-violet-300/25 cursor-pointer"
                  style={{ backgroundColor: 'rgba(11, 8, 22, 0.72)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Element Buttons + Cast */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {ELEMENT_ORDER.map((el) => {
                const meta = ELEMENT_META[el];
                const keyName = keyLabel(kb[el]);
                return (
                  <button
                    key={el}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (deviceMode === 'mobile') triggerHaptic('tap');
                      engineRef.current?.storeElement(el);
                    }}
                    title={`${meta.label} (${keyName})`}
                    className={`${
                      deviceMode === 'mobile'
                        ? 'w-[54px] h-[54px] rounded-2xl'
                        : 'w-12 h-12 sm:w-[54px] sm:h-[54px] rounded-2xl'
                    } border-2 border-amber-100/35 text-[#f6efe2] flex flex-col items-center justify-center leading-none shadow-md active:scale-95 transition-transform cursor-pointer touch-none select-none`}
                    style={{ backgroundColor: meta.bg }}
                  >
                    <span className={deviceMode === 'mobile' ? 'text-xl' : 'text-lg sm:text-xl'}>{meta.icon}</span>
                    <span className="text-[10px] opacity-90 mt-0.5 font-mono-num">{keyName}</span>
                  </button>
                );
              })}
              <button
                type="button"
                data-release-btn="true"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (deviceMode === 'mobile') triggerHaptic('cast');
                  releaseDragRef.current = beginReleaseDrag(e.pointerId, e.clientX, e.clientY);
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore environments without pointer capture
                  }
                  engineRef.current?.startCharge(true);
                }}
                onPointerMove={(e) => {
                  const active = releaseDragRef.current;
                  if (!active || active.pointerId !== e.pointerId) return;
                  e.stopPropagation();
                  const { next, dx, dy } = stepReleaseDrag(active, e.pointerId, e.clientX, e.clientY);
                  releaseDragRef.current = next;
                  if (dx !== 0 || dy !== 0) {
                    engineRef.current?.addCameraLookDelta(dx, dy);
                  }
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  if (!releaseDragRef.current || releaseDragRef.current.pointerId !== e.pointerId) return;
                  releaseDragRef.current = null;
                  try {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                  } catch {
                    // ignore
                  }
                  engineRef.current?.endCharge();
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  if (!releaseDragRef.current || releaseDragRef.current.pointerId !== e.pointerId) return;
                  releaseDragRef.current = null;
                  engineRef.current?.endCharge();
                }}
                onLostPointerCapture={(e) => {
                  if (!releaseDragRef.current || releaseDragRef.current.pointerId !== e.pointerId) return;
                  releaseDragRef.current = null;
                  engineRef.current?.endCharge();
                }}
                title={
                  hud.gateReady
                    ? `Launch Gate of Blades (${keyLabel(kb.release)} · Hold & drag to aim)`
                    : (hud.voidGaleCharges ?? 0) > 0
                      ? `Unleash Dismantle (${hud.voidGaleCharges} left · ${keyLabel(kb.release)} · Hold & drag to aim)`
                      : hud.waterOrbReady
                        ? `Launch Water Orb (${keyLabel(kb.release)} · Hold & drag to aim)`
                        : `Release Combo (${keyLabel(kb.release)} · Hold & drag to aim)`
                }
                className={`${
                  deviceMode === 'mobile'
                    ? 'w-[66px] h-[54px]'
                    : 'w-14 h-12 sm:w-16 sm:h-[54px]'
                } rounded-2xl border-2 text-[#f6efe2] flex flex-col items-center justify-center leading-none shadow-md active:scale-95 transition-transform cursor-pointer touch-none select-none ${
                  hud.charging
                    ? 'border-amber-200 ring-2 ring-amber-200/80 shadow-lg shadow-violet-500/40'
                    : hud.gateReady
                      ? 'border-amber-200 ring-2 ring-amber-400/60'
                      : (hud.voidGaleCharges ?? 0) > 0
                        ? 'border-violet-200 ring-2 ring-violet-400/70'
                        : hud.waterOrbReady
                          ? 'border-sky-200 ring-2 ring-sky-400/70'
                          : 'border-amber-300/55'
                }`}
                style={{
                  backgroundColor: hud.gateReady
                    ? '#b45309'
                    : (hud.voidGaleCharges ?? 0) > 0
                      ? '#7c3aed'
                      : hud.waterOrbReady
                        ? '#0284c7'
                        : '#6d28d9',
                }}
              >
                <span className="text-lg sm:text-xl">
                  {hud.gateReady ? '⚔️' : (hud.voidGaleCharges ?? 0) > 0 ? '🌙' : hud.waterOrbReady ? '💧' : '✨'}
                </span>
                <span className="text-[10px] opacity-90 mt-0.5 font-mono-num">
                  {(hud.voidGaleCharges ?? 0) > 0 && !hud.gateReady ? `${hud.voidGaleCharges}x` : keyLabel(kb.release)}
                </span>
              </button>
            </div>
          </div>
          )}

          {/* Right Touch / Quick Action Buttons */}
          {!isSpectating2v2 && (deviceMode === 'mobile' ? (
            <div
              className="fixed z-10 flex flex-col items-center gap-2 pointer-events-auto"
              style={{
                left: `${mobileLayout.jump.x}%`,
                top: `clamp(64px, ${mobileLayout.jump.y}%, calc(100vh - 48px))`,
                transform: `translate(-50%, -50%) scale(${mobileLayout.jump.scale ?? 1})`,
              }}
            >
              {hud.flying && (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.faceTarget();
                    }}
                    title="Breathe Dragon Fire"
                    className="w-14 h-11 rounded-2xl border-2 border-orange-200/50 text-[#f6efe2] flex flex-col items-center justify-center leading-none active:scale-95 transition-transform cursor-pointer"
                    style={{ backgroundColor: '#c2410c' }}
                  >
                    <span className="text-sm">🔥</span>
                    <span className="text-[9px]">Breath</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      engineRef.current?.setTouchFlyClimb(false, true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }}
                    onPointerLeave={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }}
                    onPointerCancel={(e) => {
                      e.stopPropagation();
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }}
                    title="Dragon Descend"
                    className="w-14 h-11 rounded-2xl border-2 border-orange-300/40 text-[#f6efe2] flex flex-col items-center justify-center leading-none active:scale-95 transition-transform cursor-pointer"
                    style={{ backgroundColor: '#9a3412' }}
                  >
                    <span className="text-sm">⬇</span>
                    <span className="text-[9px]">Down</span>
                  </button>
                </>
              )}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    triggerHaptic('jump');
                    if (hud.flying) {
                      engineRef.current?.setTouchFlyClimb(true, false);
                    } else {
                      engineRef.current?.jumpPress();
                    }
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    if (hud.flying) {
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }
                  }}
                  onPointerLeave={(e) => {
                    e.stopPropagation();
                    if (hud.flying) {
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    if (hud.flying) {
                      engineRef.current?.setTouchFlyClimb(false, false);
                    }
                  }}
                  title="Jump / Double Jump"
                  className="w-16 h-16 rounded-2xl border-2 border-emerald-200/40 text-[#f6efe2] flex flex-col items-center justify-center leading-none active:scale-95 transition-transform cursor-pointer touch-none select-none shadow-lg"
                  style={{ backgroundColor: '#15803d' }}
                >
                  <span className="text-xl">⬆</span>
                  <span className="text-[11px] font-medium mt-0.5">{hud.flying ? 'Up' : 'Jump'}</span>
                </button>
            </div>
          ) : (
            <div className="fixed right-3 bottom-12 z-10 flex flex-col items-end gap-2 pointer-events-auto">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  engineRef.current?.jumpPress();
                }}
                title="Jump / Double Jump"
                className="w-14 h-14 rounded-2xl border-2 border-emerald-200/35 text-[#f6efe2] flex flex-col items-center justify-center leading-none active:scale-95 transition-transform cursor-pointer"
                style={{ backgroundColor: '#15803d' }}
              >
                <span className="text-lg">⬆</span>
                <span className="text-[10px] mt-0.5">Jump</span>
              </button>
            </div>
          ))}

          {/* FPS Readout */}
          {prefs.fp && hud.fpsText && (
            <div
              className="fixed right-3 bottom-2 z-10 pointer-events-none text-[11px] text-white/80 font-mono-num"
              style={{ textShadow: '0 1px 2px #000' }}
            >
              {hud.fpsText}
            </div>
          )}
        </>
      )}

      {/* Home Splash Overlay */}
      {menu === 'home' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center text-center p-4 sm:p-6 overflow-y-auto"
          style={{
            background: 'radial-gradient(ellipse at 50% 42%, rgba(42, 26, 90, 0.84), rgba(11, 8, 22, 0.95) 72%)',
          }}
        >
          <svg
            viewBox="-100 -100 200 200"
            className="sigil-spin absolute w-[min(90vw,600px)] h-[min(90vw,600px)] opacity-15 pointer-events-none"
            fill="none"
            stroke="#c4b5fd"
            strokeWidth="1.2"
          >
            <circle r="98" />
            <circle r="84" strokeDasharray="3 5" />
            <polygon points="0,-76 44.7,61.5 -72.3,-23.5 72.3,-23.5 -44.7,61.5" />
            <circle r="30" />
            <circle r="6" fill="#c4b5fd" />
          </svg>
          <svg
            viewBox="-100 -100 200 200"
            className="sigil-spin-rev absolute w-[min(65vw,420px)] h-[min(65vw,420px)] opacity-12 pointer-events-none"
            fill="none"
            stroke="#fde68a"
            strokeWidth="1"
          >
            <circle r="96" />
            <circle r="76" strokeDasharray="2 6" />
            <circle r="36" />
          </svg>

          <div className="relative z-10 flex flex-col items-center gap-3 sm:gap-4 max-w-md w-full my-auto">
            <h1 className="font-display text-5xl sm:text-7xl font-bold tracking-wider text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-violet-200 to-violet-500">
              SIGIL DUEL
            </h1>
            <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed">
              Combine six primal elements, weave magic circles from your staff, and summon a fire dragon in 3D arena combat.
            </p>

            {/* Device Mode Selector Card */}
            <div
              className="w-full rounded-2xl border border-violet-300/25 p-3.5 text-left"
              style={{ backgroundColor: 'rgba(18, 13, 38, 0.78)' }}
            >
              <div className="flex items-center gap-2 text-xs font-medium text-violet-200 mb-2.5">
                <span className="w-5 h-5 rounded-full bg-violet-500/30 border border-violet-300/40 flex items-center justify-center shrink-0">
                  <Info className="w-3 h-3 text-amber-200" />
                </span>
                <span>Which device are you playing on?</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectDeviceMode('computer')}
                  className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    deviceMode === 'computer'
                      ? 'bg-[#7c5cff] border-violet-200/70 text-white shadow-md'
                      : 'bg-[#211a3d] border-white/10 text-slate-300 hover:text-white hover:bg-[#2c234f]'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>Computer</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectDeviceMode('mobile')}
                  className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    deviceMode === 'mobile'
                      ? 'bg-[#7c5cff] border-violet-200/70 text-white shadow-md'
                      : 'bg-[#211a3d] border-white/10 text-slate-300 hover:text-white hover:bg-[#2c234f]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Mobile</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap justify-center gap-2.5 mt-1 w-full">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  sound.unlock();
                  setMenu('modes');
                }}
                className="px-9 py-3.5 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold text-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Play
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  setSpellbookOpen(true);
                }}
                className="px-4 py-3.5 rounded-xl bg-[#2c254d] hover:bg-[#3a3263] text-slate-100 font-medium text-sm border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                Grimoire ({COMBO_RECIPES.length})
              </button>
              <button
                type="button"
                data-open-mastery="true"
                onClick={() => {
                  sound.unlock();
                  setMasteryOpen(true);
                }}
                className="px-4 py-3.5 rounded-xl bg-[#2c254d] hover:bg-[#3a3263] text-cyan-200 font-medium text-sm border border-cyan-300/30 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 font-mono-num"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Mastery{masterySummary.available > 0 ? ` (${masterySummary.available} pts)` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.unlock();
                  setTrophiesOpen(true);
                }}
                className="px-4 py-3.5 rounded-xl bg-[#2c254d] hover:bg-[#3a3263] text-amber-200 font-medium text-sm border border-amber-300/25 transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 font-mono-num"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                <span>Trophies ({unlockedTrophyCount}/{TROPHIES.length})</span>
              </button>
            </div>
            <span className="text-xs text-slate-400">
              {deviceMode === 'mobile' ? 'Touch & Joystick controls enabled' : 'Press Enter to start'}
            </span>
          </div>
        </div>
      )}

      {/* Mode Selection Overlay */}
      {menu === 'modes' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-5 sm:p-6 overflow-y-auto"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.92)' }}
        >
          <div className="w-full max-w-lg flex flex-col gap-4 my-auto">
            <h2 className="font-display text-3xl font-bold text-violet-300 text-center">Choose Game Mode</h2>

            {/* Online Modes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">Online Multiplayer</span>
                <span className="text-[11px] text-slate-400">Open World · 180 HP</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ONLINE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openOnlineLobby(m.id)}
                    className="text-left p-4 rounded-xl bg-[#6d4cff] hover:bg-[#8266ff] border border-violet-300/35 text-white transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-base">{m.title}</span>
                      <span className="px-2 py-0.5 rounded bg-black/25 font-mono-num text-[11px] font-semibold text-amber-200 whitespace-nowrap shrink-0">
                        {m.badge}
                      </span>
                    </div>
                    <div className="text-xs text-white/85 mt-1.5 leading-relaxed">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Offline Modes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-200">Offline Modes</span>
                <span className="text-[11px] text-slate-400">Solo Play</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {OFFLINE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => startMode(m.id)}
                    className="text-left p-3.5 rounded-xl bg-[#272047] hover:bg-[#352c5f] border border-white/15 text-white transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-base">{m.title}</span>
                      <span className="px-2 py-0.5 rounded bg-black/25 text-[11px] font-medium text-amber-200">
                        {m.badge}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300 mt-1 leading-relaxed">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMenu('home')}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {/* Multiplayer Lobby Overlay */}
      {menu === 'mplobby' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 overflow-y-auto"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.94)' }}
        >
          <div className="w-full max-w-md flex flex-col gap-4 my-auto">
            <div className="text-center">
              <h2 className="font-display text-3xl font-bold text-violet-300">
                {onlineModeType === '2v2' ? 'Online 2v2 Open World' : 'Online 1v1 Open World'}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                {onlineModeType === '2v2'
                  ? '2v2 Open-World Squad Combat · 180 HP · Friendly fire off'
                  : 'Open-World Valley Duel · 180 HP · Ruins, groves & landmarks'}
              </p>
            </div>

            {/* 1v1 / 2v2 Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#1a1433] border border-white/10">
              {(['1v1', '2v2'] as OnlineModeType[]).map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setOnlineModeType(mt)}
                  className={`py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    onlineModeType === mt
                      ? 'bg-[#7c5cff] text-white shadow'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {mt === '1v1' ? '1v1 Duel' : '2v2 Team Duel'}
                </button>
              ))}
            </div>

            {hud.mp?.error && (
              <div className="px-3.5 py-2 rounded-xl bg-rose-950/70 border border-rose-400/40 text-xs text-rose-200 text-center">
                {hud.mp.error}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-slate-300" htmlFor="wizard-name-input">
                Wizard Name
              </label>
              <input
                id="wizard-name-input"
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => persistPlayerName(e.target.value)}
                placeholder="Arcane Mage"
                className="px-3.5 py-2.5 rounded-xl bg-[#1a1433] border border-white/15 text-sm text-white focus:outline-none focus:border-violet-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => launchMultiplayer('quick')}
                className="py-3 px-4 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span>Quick Match</span>
              </button>
              <button
                type="button"
                onClick={() => launchMultiplayer('create')}
                className="py-3 px-4 rounded-xl bg-[#322959] hover:bg-[#413672] text-white font-medium text-sm border border-white/15 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Users className="w-4 h-4 text-amber-200 shrink-0" />
                <span>Create Room</span>
              </button>
            </div>

            <button
              type="button"
              data-open-room-settings="true"
              onClick={() => {
                sound.unlock();
                setRoomSettingsOpen(true);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#1a1433] hover:bg-[#241c45] border border-violet-300/25 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Room Settings</span>
                  {draftRoomSettings.roomName && (
                    <span className="text-slate-200 font-medium truncate">· {draftRoomSettings.roomName}</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 font-mono-num truncate mt-0.5">
                  {formatRoomSettingsSummary(draftRoomSettings)}
                </div>
              </div>
              <span className="text-xs font-semibold text-violet-200 shrink-0 whitespace-nowrap">Configure</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (roomCodeInput.trim()) launchMultiplayer('join', roomCodeInput.trim());
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={8}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter Room Code (e.g. X7K9)"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#1a1433] border border-white/15 text-sm text-white font-mono-num uppercase tracking-wider focus:outline-none focus:border-violet-400"
              />
              <button
                type="submit"
                disabled={!roomCodeInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
              >
                Join
              </button>
            </form>

            {/* Open Public Rooms */}
            <div className="rounded-xl border border-white/10 p-3" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-300">
                  Open {onlineModeType.toUpperCase()} Rooms
                </span>
                <button
                  type="button"
                  onClick={() => void fetchOpenRooms()}
                  title="Refresh Open Rooms"
                  className="text-slate-300 hover:text-white cursor-pointer p-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
              {openRooms.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-2">
                  No open {onlineModeType} rooms waiting — click Quick Match to host one!
                </div>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {openRooms.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => launchMultiplayer('join', r.code)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#231b42] hover:bg-[#31265b] text-xs text-white text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate">
                          {r.roomName ? `${r.roomName} · ${r.hostName}` : r.hostName}
                        </div>
                        {r.settings && (
                          <div className="text-[11px] text-slate-300 font-mono-num truncate">
                            {formatRoomSettingsSummary(r.settings)}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-slate-300">
                          {r.playerCount}/{r.maxPlayers}
                        </span>
                        <span className="font-mono-num text-amber-200 font-semibold whitespace-nowrap">Join {r.code}</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMenu('modes')}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {/* Pause Menu Overlay */}
      {menu === 'pause' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.9)' }}
        >
          <div className="w-full max-w-xs flex flex-col gap-3 text-center">
            <h2 className="font-display text-3xl font-bold text-violet-300 mb-1">
              {hud.mode === 'multiplayer' ? 'Match Menu' : 'Paused'}
            </h2>
            <button
              type="button"
              onClick={handleResume}
              className="py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold cursor-pointer"
            >
              {hud.mode === 'multiplayer' ? 'Back to Duel' : 'Resume'}
            </button>
            {hud.mode !== 'multiplayer' && (
              <button
                type="button"
                onClick={handleRestart}
                className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restart
              </button>
            )}
            <button
              type="button"
              data-open-mastery="true"
              onClick={() => {
                sound.unlock();
                setMasteryOpen(true);
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-cyan-200 font-medium cursor-pointer flex items-center justify-center gap-2 font-mono-num"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Mastery Trees{masterySummary.available > 0 ? ` (${masterySummary.available} pts)` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                setTrophiesOpen(true);
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-amber-200 font-medium cursor-pointer flex items-center justify-center gap-2 font-mono-num"
            >
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>Trophies ({unlockedTrophyCount}/{TROPHIES.length})</span>
            </button>
            {hud.mode === 'multiplayer' && hud.mp && (
              <button
                type="button"
                data-open-room-settings="true"
                onClick={() => {
                  sound.unlock();
                  setRoomSettingsOpen(true);
                }}
                className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-amber-200 font-medium cursor-pointer flex items-center justify-center gap-2"
              >
                <SlidersHorizontal className="w-4 h-4 text-amber-300" />
                <span>Room Settings</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMenu('settings')}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => {
                const wasMp = hud.mode === 'multiplayer';
                engineRef.current?.stopToMenu();
                setMenu(wasMp ? 'mplobby' : 'modes');
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              {hud.mode === 'multiplayer' ? 'Leave Duel' : 'Change Mode'}
            </button>
          </div>
        </div>
      )}

      {/* Controls Overlay */}
      {menu === 'controls' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 overflow-y-auto"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.94)' }}
        >
          <div className="w-full max-w-lg space-y-4">
            <h2 className="font-display text-3xl font-bold text-violet-300 text-center">Controls</h2>
            <div className="rounded-xl p-5 text-sm text-slate-200 space-y-2 border border-white/10" style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}>
              {deviceMode === 'mobile' ? (
                <>
                  <div><strong className="text-white">Move:</strong> Left-side Virtual Joystick</div>
                  <div><strong className="text-white">Aim & Turn:</strong> Drag on the right side of the arena or hold & drag ✨</div>
                  <div><strong className="text-white">Cast Spells:</strong> Tap Element buttons, then tap or hold & drag ✨ to aim and release</div>
                  <div><strong className="text-white">Jump / Dragon Flight:</strong> Tap Jump on right (Up / Down & Breath when riding Dragon)</div>
                </>
              ) : (
                <>
                  <div><strong className="text-white">Move:</strong> {keyLabel(kb.fwd)} {keyLabel(kb.left)} {keyLabel(kb.back)} {keyLabel(kb.right)} or Arrow keys</div>
                  <div><strong className="text-white">Jump / Double Jump:</strong> {keyLabel(kb.jump)}</div>
                  <div><strong className="text-white">Store Elements:</strong> {keyLabel(kb.fire)} Fire · {keyLabel(kb.wind)} Wind · {keyLabel(kb.water)} Water · {keyLabel(kb.earth)} Earth · {keyLabel(kb.light)} Light · {keyLabel(kb.dark)} Dark</div>
                  <div><strong className="text-white">Release / Aim & Channel:</strong> Hold {keyLabel(kb.release)} or hold & drag ✨ to aim & release</div>
                  <div><strong className="text-white">Turn & Aim:</strong> Drag screen, {keyLabel(kb.tl)} / {keyLabel(kb.tr)}, or hold Right Mouse / {keyLabel(kb.aim)}</div>
                  <div><strong className="text-white">Face Target / Dragon Breath:</strong> {keyLabel(kb.face)}</div>
                  <div><strong className="text-white">Change Staff:</strong> {keyLabel(kb.staff)} · <strong className="text-white">Grimoire:</strong> B · <strong className="text-white">Clear:</strong> X</div>
                </>
              )}
            </div>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setMenu('pause')}
                className="px-8 py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold cursor-pointer"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Overlay */}
      {menu === 'settings' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 overflow-y-auto"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.94)' }}
        >
          <div className="w-full max-w-sm flex flex-col gap-3 my-auto">
            <h2 className="font-display text-3xl font-bold text-violet-300 text-center mb-1">Settings</h2>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>Sound Effects</span>
              <button
                type="button"
                onClick={() => updatePrefs({ mute: !prefs.mute })}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {prefs.mute ? 'Muted' : 'On'}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm gap-3">
              <span>Volume</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={prefs.vol}
                  onChange={(e) => updatePrefs({ vol: parseFloat(e.target.value) })}
                  className="w-28"
                />
                <span className="font-mono-num w-10 text-right">{Math.round(prefs.vol * 100)}%</span>
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>Staff Style</span>
              <button
                type="button"
                onClick={handleCycleStaff}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {STAFF_NAMES[prefs.ws % STAFF_NAMES.length]}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>Quality</span>
              <button
                type="button"
                onClick={() => updatePrefs({ q: ((prefs.q + 1) % 3) as QualityLevel })}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {QUALITY_NAMES[prefs.q]}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>Shadows</span>
              <button
                type="button"
                onClick={() => updatePrefs({ sh: !prefs.sh })}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {prefs.sh ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>3D Grass</span>
              <button
                type="button"
                onClick={() => updatePrefs({ gr: !prefs.gr })}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {prefs.gr ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>FPS Counter</span>
              <button
                type="button"
                onClick={() => updatePrefs({ fp: !prefs.fp })}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer"
              >
                {prefs.fp ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm gap-3">
              <span>Sensitivity</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0.3}
                  max={2}
                  step={0.1}
                  value={prefs.sens}
                  onChange={(e) => updatePrefs({ sens: parseFloat(e.target.value) })}
                  className="w-28"
                />
                <span className="font-mono-num w-10 text-right">{prefs.sens.toFixed(1)}x</span>
              </div>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
              <span>Device Controls</span>
              <button
                type="button"
                onClick={() => handleSelectDeviceMode(deviceMode === 'mobile' ? 'computer' : 'mobile')}
                className="px-4 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 cursor-pointer flex items-center gap-1.5"
              >
                {deviceMode === 'mobile' ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
                <span>{deviceMode === 'mobile' ? 'Mobile' : 'Computer'}</span>
              </button>
            </div>

            {deviceMode === 'mobile' && (
              <button
                type="button"
                onClick={() => setMenu('customizeMobile')}
                className="py-3 px-4 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-amber-100 font-medium cursor-pointer flex items-center justify-center gap-2 border border-amber-200/20"
              >
                <Move className="w-4 h-4 text-amber-200" />
                <span>Customize Button Positions</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenu('keys')}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-[#ece4f6] font-medium cursor-pointer"
            >
              Key Bindings
            </button>
            <button
              type="button"
              onClick={() => setMenu('pause')}
              className="py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-[#f6efe2] font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {/* Mobile Control Layout Editor */}
      {menu === 'customizeMobile' && (
        <MobileLayoutEditor
          initialLayout={mobileLayout}
          onSave={(nextLayout) => {
            updatePrefs({ mobileLayout: nextLayout });
            setMenu('settings');
          }}
          onCancel={() => setMenu('settings')}
        />
      )}

      {/* Key Bindings Overlay */}
      {menu === 'keys' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.94)' }}
        >
          <div className="w-full max-w-md flex flex-col gap-3">
            <h2 className="font-display text-3xl font-bold text-violet-300 text-center">Key Bindings</h2>
            <p className="text-xs text-slate-300 text-center">Click a binding, then press the new key (Esc cancels).</p>
            <div className="max-h-[52vh] overflow-y-auto space-y-2 pr-1">
              {(Object.keys(DEFAULT_KEY_BINDINGS) as (keyof KeyBindings)[]).map((action) => (
                <div key={action} className="flex items-center justify-between px-4 py-2 rounded-xl bg-violet-950/55 border border-violet-300/15 text-sm">
                  <span>{KEY_LABELS[action]}</span>
                  <button
                    type="button"
                    onClick={() => beginCaptureKey(action)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#3b3566] text-amber-100 font-mono-num text-xs cursor-pointer"
                  >
                    {capturingAction === action ? 'Press a key...' : keyLabel(kb[action])}
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={resetKeys}
              className="py-2.5 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white text-sm font-medium cursor-pointer"
            >
              Reset to Defaults
            </button>
            <button
              type="button"
              onClick={() => {
                setCapturingAction(null);
                engineRef.current?.setKeyCapture(null);
                setMenu('settings');
              }}
              className="py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      )}

      {/* Victory / Defeat Overlay */}
      {menu === 'end' && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 text-center"
          style={{ backgroundColor: 'rgba(11, 8, 22, 0.92)' }}
        >
          <div className="w-full max-w-sm flex flex-col gap-3">
            <h2 className={`font-display text-4xl font-bold ${endInfo.win ? 'text-amber-300' : 'text-rose-400'}`}>
              {endInfo.title}
            </h2>
            <p className="text-slate-200 text-sm mb-1">{endInfo.msg}</p>
            {hud.mode === 'multiplayer' && hud.mp && hud.mp.players.some((p) => p.rematchReady) && (
              <div className="text-xs text-emerald-300 font-medium">
                {is2v2
                  ? `${hud.mp.players.filter((p) => p.rematchReady).length} / ${hud.mp.players.length} players ready for rematch`
                  : hud.mp.opponentRematch
                    ? `${hud.mp.opponentName || 'Your rival'} wants a rematch!`
                    : null}
              </div>
            )}
            {hud.mode === 'multiplayer' ? (
              <>
                {(hud.mp?.players.length ?? 0) > 1 && (
                  <button
                    type="button"
                    disabled={!!hud.mp?.rematchReady}
                    onClick={handleRestart}
                    className="py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] disabled:opacity-60 text-white font-semibold cursor-pointer"
                  >
                    {hud.mp?.rematchReady ? 'Waiting for Players...' : 'Rematch'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.stopToMenu();
                    setMenu('mplobby');
                  }}
                  className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
                >
                  Online Lobby
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleRestart}
                className="py-3 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-white font-semibold cursor-pointer"
              >
                Play Again
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                engineRef.current?.stopToMenu();
                setMenu('modes');
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              Change Mode
            </button>
            <button
              type="button"
              onClick={() => {
                sound.unlock();
                setTrophiesOpen(true);
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-amber-200 font-medium cursor-pointer flex items-center justify-center gap-2 font-mono-num"
            >
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>Trophies ({unlockedTrophyCount}/{TROPHIES.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                engineRef.current?.stopToMenu();
                setMenu('home');
              }}
              className="py-3 rounded-xl bg-[#2c254d] hover:bg-[#3b3566] text-white font-medium cursor-pointer"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}

      {/* Grimoire Modal */}
      <SpellbookModal
        open={spellbookOpen}
        onClose={() => setSpellbookOpen(false)}
        onQuickLoad={inGame ? handleQuickLoadCombo : undefined}
      />

      {/* Trophies & Combo Mastery Modal */}
      <TrophiesModal
        open={trophiesOpen}
        stats={achievementStats}
        onClose={() => setTrophiesOpen(false)}
        onReset={handleResetAchievements}
        onQuickLoad={inGame ? handleQuickLoadCombo : undefined}
      />

      {/* Elemental Mastery Trees Modal */}
      <MasteryModal
        open={masteryOpen}
        state={masteryState}
        onClose={() => setMasteryOpen(false)}
        onUnlockNode={(nodeId) => {
          sound.unlock();
          setMasteryState((prev) => {
            const res = unlockMasteryNode(prev, nodeId);
            if (res.ok) sound.playMasteryUnlock();
            return res.next;
          });
        }}
        onRespec={(element) => {
          sound.unlock();
          sound.playClear();
          setMasteryState((prev) => respecMasteryTree(prev, element));
        }}
      />

      {/* Room Settings Modal */}
      <RoomSettingsModal
        open={roomSettingsOpen}
        modeType={inRoomContext && hud.mp ? hud.mp.modeType : onlineModeType}
        initialSettings={inRoomContext && hud.mp?.settings ? hud.mp.settings : draftRoomSettings}
        context={inRoomContext ? 'room' : 'lobby'}
        canEdit={
          inRoomContext
            ? Boolean(hud.mp && hud.mp.phase === 'waiting' && isRoomHost)
            : true
        }
        readOnlyReason={
          inRoomContext
            ? hud.mp?.phase !== 'waiting'
              ? 'Room settings are locked once the match begins.'
              : 'Only the room host can edit settings.'
            : undefined
        }
        onClose={() => setRoomSettingsOpen(false)}
        onSave={(next) => {
          sound.unlock();
          if (inRoomContext) {
            engineRef.current?.updateRoomSettings(next);
          } else {
            setDraftRoomSettings(next);
          }
        }}
        onSaveAndCreate={
          inRoomContext
            ? undefined
            : (next) => {
                setDraftRoomSettings(next);
                launchMultiplayer('create', undefined, next);
              }
        }
      />
    </div>
  );
}
