import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Package,
  Settings,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  X,
} from 'lucide-react';
import { CHARACTERS, ELEMENT_COLORS, getCharacterById } from '../data/characters';
import { MOCK_FRIENDS, REGION_ORDER, REGIONS } from '../data/worldData';
import type {
  CharacterProgress,
  GameSettings,
  InventoryItem,
  NpcDef,
  QuestDef,
  RegionId,
} from '../types/game';

/* -------------------------------------------------------------------------- */
/* 1. CHARACTER COLLECTION & PROGRESSION MODAL                                */
/* -------------------------------------------------------------------------- */
export const CharacterCollectionModal: React.FC<{
  isOpen: boolean;
  selectedId: string;
  progress: Record<string, CharacterProgress>;
  astralShards: number;
  onSelect: (id: string) => void;
  onUpgrade: (id: string) => void;
  onClose: () => void;
}> = ({ isOpen, selectedId, progress, astralShards, onSelect, onUpgrade, onClose }) => {
  const [inspectId, setInspectId] = useState(selectedId);
  if (!isOpen) return null;

  const char = getCharacterById(inspectId);
  const prog = progress[char.id] || { level: 1, exp: 0, atkBonus: 0, hpBonus: 0, weaponTier: 1 };
  const elem = ELEMENT_COLORS[char.element];
  const upgradeCost = prog.level * 40;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Character Collection · 8 Elemental Heroes
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs font-mono-num text-amber-300">
              {astralShards} Astral Shards
            </span>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Roster Grid */}
          <div className="grid grid-cols-2 gap-3 content-start">
            {CHARACTERS.map((c) => {
              const p = progress[c.id] || { level: 1 };
              const eCol = ELEMENT_COLORS[c.element];
              const isInspect = c.id === inspectId;
              const isActive = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  onClick={() => setInspectId(c.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    isInspect
                      ? 'bg-[#151e32] border-amber-400'
                      : 'bg-[#111827] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-100">{c.name}</span>
                    {isActive && (
                      <span className="text-[11px] font-medium text-amber-300">Active</span>
                    )}
                  </div>
                  <div className="text-xs mt-1" style={{ color: eCol.hex }}>
                    {c.element} · {c.weaponType}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
                    Lv.{p.level}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Inspector */}
          <div className="lg:col-span-2 p-6 rounded-xl bg-[#111827] border border-slate-800 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium" style={{ color: elem.hex }}>
                    {char.element} Element · {char.kingdom}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-slate-50 mt-0.5">
                    {char.name}
                  </h3>
                  <p className="text-sm text-slate-400">{char.title}</p>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-sm font-semibold text-amber-300">Level {prog.level}</div>
                  <div className="text-xs text-slate-400">{char.weaponName}</div>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">{char.lore}</p>

              {/* Stats Strip */}
              <div className="grid grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-[11px] text-slate-400">Max HP</div>
                  <div className="text-base font-mono-num font-semibold text-emerald-300">
                    {char.baseHp + prog.hpBonus + (prog.level - 1) * 85}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-[11px] text-slate-400">Attack</div>
                  <div className="text-base font-mono-num font-semibold text-amber-300">
                    {char.baseAtk + prog.atkBonus + (prog.level - 1) * 14}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-[11px] text-slate-400">Defense</div>
                  <div className="text-base font-mono-num font-semibold text-sky-300">
                    {char.baseDef + (prog.level - 1) * 7}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-[11px] text-slate-400">Speed</div>
                  <div className="text-base font-mono-num font-semibold text-slate-200">
                    {char.speed.toFixed(1)}
                  </div>
                </div>
              </div>

              {/* Abilities */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                <div className="p-4 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-xs font-semibold text-sky-300">
                    Elemental Skill [E] · {char.skillName}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{char.skillDesc}</p>
                </div>
                <div className="p-4 rounded-lg bg-[#090d16] border border-slate-800">
                  <div className="text-xs font-semibold text-amber-300">
                    Ultimate Burst [Q] · {char.ultimateName}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{char.ultimateDesc}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => onUpgrade(char.id)}
                disabled={astralShards < upgradeCost}
                className={`px-4 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  astralShards >= upgradeCost
                    ? 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40'
                    : 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed'
                }`}
              >
                Ascend Level ({upgradeCost} Shards)
              </button>
              <button
                onClick={() => onSelect(char.id)}
                className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                {selectedId === char.id ? 'Selected in Party' : `Deploy ${char.name}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. INVENTORY MODAL                                                         */
/* -------------------------------------------------------------------------- */
export const InventoryModal: React.FC<{
  isOpen: boolean;
  items: InventoryItem[];
  selectedCharacterId: string;
  onUseOrEquip: (itemId: string) => void;
  onClose: () => void;
}> = ({ isOpen, items, selectedCharacterId, onUseOrEquip, onClose }) => {
  if (!isOpen) return null;
  const char = getCharacterById(selectedCharacterId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Package className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Inventory & Gear ({char.name})
            </h2>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item) => {
            const isEquipped = item.equippedBy === selectedCharacterId;
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-[#111827] border border-slate-800 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">{item.name}</span>
                    <span className="text-xs font-mono-num text-slate-400">x{item.quantity}</span>
                  </div>
                  <div className="text-xs text-amber-300/90">
                    {item.rarity} · {item.category}
                    {item.atkStat ? ` · +${item.atkStat} ATK` : ''}
                    {item.hpStat ? ` · +${item.hpStat} HP` : ''}
                    {item.healAmount ? ` · Restores ${item.healAmount} HP` : ''}
                  </div>
                  <p className="text-xs text-slate-400">{item.description}</p>
                </div>

                {(item.category === 'Consumable' || item.category === 'Weapon' || item.category === 'Relic') && (
                  <button
                    onClick={() => onUseOrEquip(item.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                      isEquipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    {item.category === 'Consumable' ? 'Use' : isEquipped ? 'Equipped' : 'Equip'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. QUEST JOURNAL MODAL                                                     */
/* -------------------------------------------------------------------------- */
export const QuestJournalModal: React.FC<{
  isOpen: boolean;
  quests: QuestDef[];
  onClose: () => void;
}> = ({ isOpen, quests, onClose }) => {
  const [filter, setFilter] = useState<'all' | QuestDef['category']>('all');
  if (!isOpen) return null;

  const filtered = filter === 'all' ? quests : quests.filter((q) => q.category === filter);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-4xl max-h-[85vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Swords className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-semibold text-slate-100">Quest Journal</h2>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          {(['all', 'Main', 'Side', 'Multiplayer', 'Hidden'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                filter === cat ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {cat === 'all' ? 'All Quests' : cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filtered.map((q) => (
            <div
              key={q.id}
              className={`p-5 rounded-xl border ${
                q.completed
                  ? 'bg-emerald-950/20 border-emerald-500/40'
                  : 'bg-[#111827] border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-amber-300 font-medium">
                    {q.category} Quest · {q.region} · Given by {q.giver}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100 mt-0.5">
                    {q.title}
                  </h3>
                </div>
                <div className="text-xs font-mono-num text-slate-300">
                  {q.completed ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <CheckCircle2 className="w-4 h-4" /> Completed
                    </span>
                  ) : (
                    <span>
                      Reward: {q.rewardExp} EXP · {q.rewardShards} Shards
                    </span>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">{q.summary}</p>
              <div className="mt-3 space-y-1.5">
                {q.objectives.map((obj) => (
                  <div key={obj.id} className="flex items-center justify-between text-xs">
                    <span className={obj.current >= obj.required ? 'text-emerald-300' : 'text-slate-300'}>
                      {obj.text}
                    </span>
                    <span className="font-mono-num text-slate-400">
                      {Math.min(obj.current, obj.required)}/{obj.required}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. WORLD MAP & FAST TRAVEL TELEPORT MODAL                                  */
/* -------------------------------------------------------------------------- */
export const WorldMapModal: React.FC<{
  isOpen: boolean;
  currentRegion: RegionId;
  inGameplay: boolean;
  onTeleport: (region: RegionId) => void;
  onClose: () => void;
}> = ({ isOpen, currentRegion, inGameplay, onTeleport, onClose }) => {
  if (!isOpen) return null;

  const allNodes: RegionId[] = ['Sanctuary', ...REGION_ORDER];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                World Map of Aetheria
              </h2>
              <p className="text-xs text-slate-400">
                Current Location: {REGIONS[currentRegion].name} — {REGIONS[currentRegion].subtitle}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {allNodes.map((id) => {
            const r = REGIONS[id];
            const isHere = currentRegion === id;
            return (
              <div
                key={id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isHere ? 'bg-[#151e32] border-amber-400' : 'bg-[#111827] border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-semibold text-slate-100">
                      {r.name}
                    </span>
                    <span className="text-xs font-medium" style={{ color: r.accentColor }}>
                      {r.element}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{r.subtitle}</div>
                  <p className="text-xs text-slate-300 mt-2">{r.description}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] font-mono-num text-slate-500">
                    Waypoint ({r.centerX}, {r.centerZ})
                  </span>
                  <button
                    onClick={() => onTeleport(id)}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    {inGameplay ? 'Fast Travel' : 'Start Here'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. FRIENDS MODAL                                                           */
/* -------------------------------------------------------------------------- */
export const FriendsModal: React.FC<{
  isOpen: boolean;
  onInviteToCoop: () => void;
  onClose: () => void;
}> = ({ isOpen, onInviteToCoop, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-xl bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <UserCheck className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-semibold text-slate-100">Friends & Allies</h2>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {MOCK_FRIENDS.map((f) => {
            const c = getCharacterById(f.characterId);
            return (
              <div
                key={f.id}
                className="p-3.5 rounded-xl bg-[#111827] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-100">{f.name}</div>
                  <div className="text-xs text-slate-400">
                    {c.name} · Lv.{f.level} · {f.status}
                  </div>
                </div>
                <button
                  onClick={onInviteToCoop}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-400 hover:text-slate-950 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  Open Co-op Lobby
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. SETTINGS MODAL (PC & MOBILE SCALABILITY + AUDIO + WEATHER)              */
/* -------------------------------------------------------------------------- */
export const SettingsModal: React.FC<{
  isOpen: boolean;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}> = ({ isOpen, settings, onChange, onClose }) => {
  if (!isOpen) return null;

  const setQuality = (q: GameSettings['graphicsQuality']) => {
    onChange({
      ...settings,
      graphicsQuality: q,
      shadowsEnabled: q !== 'low',
      particlesDensity: q === 'low' ? 0.35 : q === 'medium' ? 0.6 : q === 'high' ? 0.85 : 1.0,
    });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#0b101b] border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-[#0f1626]">
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Graphics, Audio & Controls
            </h2>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">
              Scalable Graphics Preset (PC & Mobile)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium text-slate-200">Dynamic Shadows</div>
              <div className="text-xs text-slate-400">Real-time directional sun shadows</div>
            </div>
            <button
              onClick={() => onChange({ ...settings, shadowsEnabled: !settings.shadowsEnabled })}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                settings.shadowsEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.shadowsEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">Dynamic Weather</div>
            <div className="grid grid-cols-5 gap-2">
              {(['auto', 'clear', 'petals', 'rain', 'snow'] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => onChange({ ...settings, weatherMode: w })}
                  className={`py-2 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    settings.weatherMode === w
                      ? 'bg-sky-400 text-slate-950 font-semibold'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">Mobile Touch Controls</div>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'on', 'off'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => onChange({ ...settings, mobileControls: m })}
                  className={`py-2 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                    settings.mobileControls === m
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-800">
            <label className="block">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Master Volume</span>
                <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.masterVolume}
                onChange={(e) => onChange({ ...settings, masterVolume: parseFloat(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Orchestral Music</span>
                <span className="font-mono-num">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.musicVolume}
                onChange={(e) => onChange({ ...settings, musicVolume: parseFloat(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Combat & UI SFX</span>
                <span className="font-mono-num">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.sfxVolume}
                onChange={(e) => onChange({ ...settings, sfxVolume: parseFloat(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
            <label className="block">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Day / Night Cycle Speed</span>
                <span className="font-mono-num">{settings.timeSpeed}x</span>
              </div>
              <input
                type="range"
                min="0"
                max="6"
                step="1"
                value={settings.timeSpeed}
                onChange={(e) => onChange({ ...settings, timeSpeed: parseFloat(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. NPC DIALOGUE MODAL                                                      */
/* -------------------------------------------------------------------------- */
export const NpcDialogueModal: React.FC<{
  npc: NpcDef | null;
  replyText: string | null;
  onChoice: (choice: NpcDef['choices'][number]) => void;
  onClose: () => void;
}> = ({ npc, replyText, onChoice, onClose }) => {
  if (!npc) return null;

  return (
    <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-4">
      <div className="w-full max-w-2xl bg-[#0b101b]/95 border border-amber-400/40 rounded-2xl p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-amber-300">
              {npc.role} · {npc.region}
            </div>
            <h3 className="font-display text-xl font-bold text-slate-50">{npc.name}</h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-200 leading-relaxed">
          {replyText || npc.greeting}
        </p>

        <div className="flex flex-wrap gap-2 pt-2">
          {npc.choices.map((ch) => (
            <button
              key={ch.label}
              onClick={() => onChoice(ch)}
              className="px-4 py-2 rounded-lg bg-[#151e32] hover:bg-amber-400 hover:text-slate-950 border border-slate-700 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            >
              {ch.label}
            </button>
          ))}
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
          >
            Farewell
          </button>
        </div>
      </div>
    </div>
  );
};
