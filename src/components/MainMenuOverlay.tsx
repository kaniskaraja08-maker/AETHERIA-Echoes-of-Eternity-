import React from 'react';
import {
  BookOpen,
  Compass,
  Package,
  Play,
  Power,
  Settings,
  Sparkles,
  Users,
  UserCheck,
} from 'lucide-react';
import { ELEMENT_COLORS, getCharacterById } from '../data/characters';

interface MainMenuOverlayProps {
  selectedCharacterId: string;
  playerName: string;
  playerLevel: number;
  astralShards: number;
  hasSavedProgress: boolean;
  onStartGame: () => void;
  onOpenMultiplayer: () => void;
  onOpenCharacters: () => void;
  onOpenInventory: () => void;
  onOpenQuests: () => void;
  onOpenMap: () => void;
  onOpenFriends: () => void;
  onOpenSettings: () => void;
  onResetSave: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  selectedCharacterId,
  playerName,
  playerLevel,
  astralShards,
  hasSavedProgress,
  onStartGame,
  onOpenMultiplayer,
  onOpenCharacters,
  onOpenInventory,
  onOpenQuests,
  onOpenMap,
  onOpenFriends,
  onOpenSettings,
  onResetSave,
}) => {
  const char = getCharacterById(selectedCharacterId);
  const elemColor = ELEMENT_COLORS[char.element];

  const menuItems = [
    { label: hasSavedProgress ? 'Continue Adventure' : 'Start Game', icon: Play, primary: true, onClick: onStartGame },
    { label: 'Multiplayer Co-op', icon: Users, primary: false, onClick: onOpenMultiplayer },
    { label: 'Character Collection', icon: Sparkles, primary: false, onClick: onOpenCharacters },
    { label: 'Inventory', icon: Package, primary: false, onClick: onOpenInventory },
    { label: 'Quest Journal', icon: BookOpen, primary: false, onClick: onOpenQuests },
    { label: 'World Map', icon: Compass, primary: false, onClick: onOpenMap },
    { label: 'Friends', icon: UserCheck, primary: false, onClick: onOpenFriends },
    { label: 'Settings', icon: Settings, primary: false, onClick: onOpenSettings },
  ];

  return (
    <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle left contrast scrim for crisp readability without covering the 3D hero */}
      <div
        className="absolute inset-y-0 left-0 w-full md:w-[540px] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(7,10,18,0.88) 0%, rgba(7,10,18,0.62) 65%, rgba(7,10,18,0) 100%)',
        }}
      />

      {/* Top Row: Title Wordmark & Active Traveler Summary */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs tracking-[0.22em] text-amber-300/90 font-medium">
            ECHOES OF ETERNITY
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-wide text-slate-50 drop-shadow-lg">
            AETHERIA
          </h1>
          <p className="text-xs md:text-sm text-slate-300 max-w-sm">
            {playerName} · Level {playerLevel} · {astralShards} Astral Shards
          </p>
        </div>

        {/* Selected Hero Readout (Top-Right) */}
        <div className="pointer-events-auto hidden sm:block bg-[#0b101b]/90 border border-slate-700/70 rounded-xl px-4 py-3 max-w-xs">
          <div className="flex items-center justify-between gap-4">
            <span className="font-display text-base font-semibold text-slate-100">{char.name}</span>
            <span className="text-xs font-medium" style={{ color: elemColor.hex }}>
              {char.element} · {char.weaponType}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">{char.title}</p>
        </div>
      </div>

      {/* Main Left Navigation Column */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6 my-auto md:my-0">
        <nav className="pointer-events-auto w-full max-w-[300px] flex flex-col gap-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={item.onClick}
                className={`group flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-all duration-150 cursor-pointer whitespace-nowrap ${
                  item.primary
                    ? 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 font-semibold shadow-lg'
                    : 'bg-[#0b101b]/88 hover:bg-[#131b2e] border-slate-700/70 hover:border-amber-400/60 text-slate-100 font-medium'
                }`}
              >
                <span className="flex items-center gap-3 text-sm">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`text-xs transition-transform group-hover:translate-x-0.5 ${
                    item.primary ? 'text-slate-900' : 'text-amber-300/80'
                  }`}
                >
                  &rsaquo;
                </span>
              </button>
            );
          })}

          <button
            onClick={onResetSave}
            className="mt-1 flex items-center gap-3 px-4 py-2.5 rounded-lg bg-[#0b101b]/75 hover:bg-rose-950/60 border border-slate-800 hover:border-rose-500/40 text-xs text-slate-400 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Power className="w-3.5 h-3.5 shrink-0" />
            <span>Reset Save Progress</span>
          </button>
        </nav>

        {/* Bottom-Right Active Hero Lore & Controls Hint */}
        <div className="pointer-events-auto hidden lg:block max-w-sm bg-[#0b101b]/88 border border-slate-700/60 rounded-xl p-4 space-y-2">
          <div className="text-xs font-medium text-amber-300">
            {char.weaponName} · {char.kingdom}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">{char.lore}</p>
          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400">
            Controls: WASD Move · Drag Camera · J / K Attack · E Skill · Q Ultimate · Shift Dash
          </div>
        </div>
      </div>
    </div>
  );
};
