import { useEffect, useState } from 'react';
import { Lock, RotateCcw, SlidersHorizontal, Unlock, X } from 'lucide-react';
import {
  ROOM_COUNTDOWN_OPTIONS,
  ROOM_DAMAGE_OPTIONS,
  ROOM_HP_OPTIONS,
  ROOM_ROUNDS_OPTIONS,
  createDefaultRoomSettings,
  formatRoomSettingsSummary,
  getRoundsToWin,
  sanitizeRoomName,
} from '../game/multiplayerShared';
import type { OnlineModeType, RoomSettings } from '../game/types';

interface RoomSettingsModalProps {
  open: boolean;
  modeType: OnlineModeType;
  initialSettings: RoomSettings;
  context: 'lobby' | 'room';
  canEdit: boolean;
  readOnlyReason?: string;
  onClose: () => void;
  onSave: (settings: RoomSettings) => void;
  onSaveAndCreate?: (settings: RoomSettings) => void;
}

const DAMAGE_LABELS: Record<RoomSettings['damageScale'], string> = {
  0.75: '0.75x Tactical',
  1: '1.0x Standard',
  1.25: '1.25x Intense',
  1.5: '1.5x Mayhem',
};

export function RoomSettingsModal({
  open,
  modeType,
  initialSettings,
  context,
  canEdit,
  readOnlyReason,
  onClose,
  onSave,
  onSaveAndCreate,
}: RoomSettingsModalProps) {
  const [draft, setDraft] = useState<RoomSettings>(initialSettings);

  useEffect(() => {
    if (open) {
      setDraft({ ...initialSettings });
    }
  }, [open, initialSettings]);

  if (!open) return null;

  const commitSave = () => {
    const cleaned: RoomSettings = {
      ...draft,
      roomName: sanitizeRoomName(draft.roomName),
    };
    onSave(cleaned);
    onClose();
  };

  const commitCreate = () => {
    if (!onSaveAndCreate) return;
    const cleaned: RoomSettings = {
      ...draft,
      roomName: sanitizeRoomName(draft.roomName),
    };
    onSave(cleaned);
    onSaveAndCreate(cleaned);
    onClose();
  };

  const resetDefaults = () => {
    if (!canEdit) return;
    setDraft(createDefaultRoomSettings(draft.isPublic));
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 6, 18, 0.88)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="room-settings-title"
    >
      <div
        data-room-settings-modal="true"
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-violet-300/25 p-5 sm:p-6 shadow-2xl text-slate-100"
        style={{ backgroundColor: '#120d26' }}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4.5 h-4.5 text-amber-300 shrink-0" />
              <h2 id="room-settings-title" className="font-display text-xl sm:text-2xl font-bold text-amber-200 truncate">
                Room Settings
              </h2>
            </div>
            <p className="text-xs text-slate-300 mt-1 font-mono-num">
              {modeType.toUpperCase()} Arena · {formatRoomSettingsSummary(draft)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Room Settings"
            className="w-9 h-9 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-200 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!canEdit && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl border border-amber-300/30 bg-amber-500/10 text-xs text-amber-200">
            {readOnlyReason || 'Only the room host can adjust settings while waiting for players.'}
          </div>
        )}

        <div className="mt-4 space-y-4">
          {/* Room Name */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="room-settings-name" className="text-xs font-semibold text-slate-200">
              Room Name
            </label>
            <input
              id="room-settings-name"
              type="text"
              maxLength={24}
              disabled={!canEdit}
              value={draft.roomName}
              onChange={(e) => setDraft((prev) => ({ ...prev, roomName: e.target.value }))}
              placeholder="Optional custom room title"
              className="px-3.5 py-2.5 rounded-xl bg-[#1b1436] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-300/70 disabled:opacity-60"
            />
          </div>

          {/* Room Visibility */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-200">Room Visibility</span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#1b1436] border border-white/10">
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setDraft((prev) => ({ ...prev, isPublic: false }))}
                className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                  !draft.isPublic
                    ? 'bg-[#7c5cff] text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Private (Code Only)</span>
              </button>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setDraft((prev) => ({ ...prev, isPublic: true }))}
                className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                  draft.isPublic
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                <span>Public Lobby</span>
              </button>
            </div>
          </div>

          {/* Match Format / Rounds */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">Match Format</span>
              <span className="text-[11px] font-mono-num text-amber-200/90">
                First to {getRoundsToWin(draft.rounds)} {getRoundsToWin(draft.rounds) === 1 ? 'win' : 'wins'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ROOM_ROUNDS_OPTIONS.map((rOpt) => (
                <button
                  key={rOpt}
                  type="button"
                  disabled={!canEdit}
                  data-round-option={rOpt}
                  onClick={() => setDraft((prev) => ({ ...prev, rounds: rOpt }))}
                  className={`py-2 px-2 rounded-xl border text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                    draft.rounds === rOpt
                      ? 'bg-amber-500 border-amber-300 text-slate-950'
                      : 'bg-[#1b1436] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                  }`}
                >
                  {rOpt === 1 ? '1 Round' : `Best of ${rOpt}`}
                </button>
              ))}
            </div>
          </div>

          {/* Starting Health */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-200">Starting Health</span>
            <div className="grid grid-cols-4 gap-2">
              {ROOM_HP_OPTIONS.map((hpOpt) => (
                <button
                  key={hpOpt}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDraft((prev) => ({ ...prev, maxHp: hpOpt }))}
                  className={`py-2 px-2 rounded-xl border text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                    draft.maxHp === hpOpt
                      ? 'bg-[#7c5cff] border-violet-300/60 text-white'
                      : 'bg-[#1b1436] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                  }`}
                >
                  {hpOpt} HP
                </button>
              ))}
            </div>
          </div>

          {/* Spell Damage Multiplier */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-200">Spell Damage Multiplier</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ROOM_DAMAGE_OPTIONS.map((dmgOpt) => (
                <button
                  key={dmgOpt}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDraft((prev) => ({ ...prev, damageScale: dmgOpt }))}
                  className={`py-2 px-2 rounded-xl border text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                    draft.damageScale === dmgOpt
                      ? 'bg-amber-500 border-amber-300 text-slate-950'
                      : 'bg-[#1b1436] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                  }`}
                >
                  {DAMAGE_LABELS[dmgOpt]}
                </button>
              ))}
            </div>
          </div>

          {/* Match Start Countdown */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-slate-200">Countdown Timer</span>
            <div className="grid grid-cols-3 gap-2">
              {ROOM_COUNTDOWN_OPTIONS.map((cdOpt) => (
                <button
                  key={cdOpt}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDraft((prev) => ({ ...prev, countdownSec: cdOpt }))}
                  className={`py-2 px-3 rounded-xl border text-xs font-mono-num font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                    draft.countdownSec === cdOpt
                      ? 'bg-[#7c5cff] border-violet-300/60 text-white'
                      : 'bg-[#1b1436] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                  }`}
                >
                  {cdOpt}s
                </button>
              ))}
            </div>
          </div>

          {/* Combat Ruleset Toggles */}
          <div className="flex flex-col gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-200">Combat Ruleset</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { key: 'allowForbidden', label: 'Forbidden Spells', sub: '5-slot ultimates' },
                  { key: 'allowRituals', label: 'Ritual Spells', sub: '4-slot ground circles' },
                  { key: 'allowDragonFlight', label: 'Dragon Flight', sub: 'Aerial mount' },
                ] as const
              ).map((item) => {
                const enabled = draft[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={enabled}
                    onClick={() => setDraft((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:cursor-default ${
                      enabled
                        ? 'bg-emerald-950/55 border-emerald-400/50 text-white'
                        : 'bg-[#1b1436] border-white/10 text-slate-400 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">{item.label}</span>
                      <span
                        className={`text-[11px] font-mono-num font-bold ${
                          enabled ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{item.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          {canEdit ? (
            <button
              type="button"
              onClick={resetDefaults}
              className="py-2 px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-4 rounded-xl bg-[#272047] hover:bg-[#342b5e] text-xs sm:text-sm font-medium text-slate-100 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              {canEdit ? 'Cancel' : 'Close'}
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={commitSave}
                className="py-2 px-4 rounded-xl bg-[#7c5cff] hover:bg-[#8c70ff] text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                {context === 'room' ? 'Apply Changes' : 'Save Rules'}
              </button>
            )}
            {context === 'lobby' && canEdit && onSaveAndCreate && (
              <button
                type="button"
                onClick={commitCreate}
                className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs sm:text-sm font-semibold text-slate-950 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Create Room
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
