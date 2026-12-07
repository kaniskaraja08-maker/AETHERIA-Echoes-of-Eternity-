import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  LogOut,
  MessageSquare,
  Package,
  Settings as SettingsIcon,
  Sparkles,
  Users,
} from 'lucide-react';
import { ComboHud } from './components/ComboHud';
import {
  CharacterCollectionModal,
  FriendsModal,
  InventoryModal,
  NpcDialogueModal,
  QuestJournalModal,
  SettingsModal,
  WorldMapModal,
} from './components/GameModals';
import { GameViewport } from './components/GameViewport';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { CHARACTERS, ELEMENT_COLORS, getCharacterById } from './data/characters';
import { INITIAL_INVENTORY, INITIAL_QUESTS, REGIONS } from './data/worldData';
import { audioEngine } from './game/audioEngine';
import { type ActiveRoomState, multiplayerClient } from './network/multiplayerClient';
import type {
  CharacterProgress,
  CombatEvent,
  DamageEvent,
  EnemySnapshot,
  GameSettings,
  InventoryItem,
  NpcDef,
  QuestDef,
  RegionId,
  RemotePlayerSnapshot,
  RoomSummary,
  TreasureChestDef,
} from './types/game';

const SAVE_KEY = 'aetheria_save_v1';

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  shadowsEnabled: true,
  particlesDensity: 0.85,
  cameraSensitivity: 1.0,
  masterVolume: 0.7,
  musicVolume: 0.45,
  sfxVolume: 0.75,
  weatherMode: 'auto',
  mobileControls: 'auto',
  timeSpeed: 1,
};

function createInitialProgress(): Record<string, CharacterProgress> {
  const map: Record<string, CharacterProgress> = {};
  for (const c of CHARACTERS) {
    map[c.id] = { level: 1, exp: 0, atkBonus: 0, hpBonus: 0, weaponTier: 1 };
  }
  return map;
}

export default function App() {
  // Load saved state once
  const initialSave = useMemo(() => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const [mode, setMode] = useState<'menu' | 'solo' | 'multiplayer'>('menu');
  const [isLoadingWorld, setIsLoadingWorld] = useState(false);

  const [playerName, setPlayerName] = useState<string>(initialSave?.playerName || 'Traveler');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>(
    initialSave?.selectedCharacterId || 'aeliana'
  );
  const [charProgress, setCharProgress] = useState<Record<string, CharacterProgress>>(
    initialSave?.charProgress || createInitialProgress()
  );
  const [astralShards, setAstralShards] = useState<number>(initialSave?.astralShards ?? 120);
  const [inventory, setInventory] = useState<InventoryItem[]>(
    initialSave?.inventory || INITIAL_INVENTORY
  );
  const [quests, setQuests] = useState<QuestDef[]>(initialSave?.quests || INITIAL_QUESTS);
  const [openedChests, setOpenedChests] = useState<string[]>(initialSave?.openedChests || []);
  const [settings, setSettings] = useState<GameSettings>(initialSave?.settings || DEFAULT_SETTINGS);

  // Active Gameplay Vitals & Region
  const [currentRegion, setCurrentRegion] = useState<RegionId>('Sanctuary');
  const [stamina, setStamina] = useState(100);
  const [ultEnergy, setUltEnergy] = useState(100);
  const [skillCd, setSkillCd] = useState(0);
  const [activeBoss, setActiveBoss] = useState<EnemySnapshot | null>(null);
  const [comboState, setComboState] = useState<{ count: number; timeLeft: number; hitNonce: number }>({
    count: 0,
    timeLeft: 0,
    hitNonce: 0,
  });
  const mpComboExpiresAtRef = useRef(0);
  const [teleportTarget, setTeleportTarget] = useState<{ x: number; z: number; nonce: number } | null>(
    null
  );

  // Modals & HUD state
  const [openModal, setOpenModal] = useState<
    null | 'multiplayer' | 'characters' | 'inventory' | 'quests' | 'map' | 'friends' | 'settings'
  >(null);
  const [activeNpc, setActiveNpc] = useState<NpcDef | null>(null);
  const [npcReply, setNpcReply] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [inGameChatOpen, setInGameChatOpen] = useState(false);
  const [inGameChatInput, setInGameChatInput] = useState('');

  // Multiplayer State
  const [mpConnected, setMpConnected] = useState(false);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [roomsList, setRoomsList] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<ActiveRoomState | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayerSnapshot[]>([]);
  const [remoteEnemies, setRemoteEnemies] = useState<EnemySnapshot[]>([]);
  const [pendingVfx, setPendingVfx] = useState<CombatEvent[]>([]);
  const [pendingDamage, setPendingDamage] = useState<DamageEvent[]>([]);

  // Derived active character stats
  const activeChar = getCharacterById(selectedCharacterId);
  const activeProg = charProgress[selectedCharacterId] || {
    level: 1,
    exp: 0,
    atkBonus: 0,
    hpBonus: 0,
    weaponTier: 1,
  };
  const equippedStats = useMemo(() => {
    let atk = 0;
    let hp = 0;
    for (const item of inventory) {
      if (item.equippedBy === selectedCharacterId) {
        atk += item.atkStat || 0;
        hp += item.hpStat || 0;
      }
    }
    return { atk, hp };
  }, [inventory, selectedCharacterId]);

  const maxHp = activeChar.baseHp + activeProg.hpBonus + equippedStats.hp + (activeProg.level - 1) * 85;
  const totalAtk = activeChar.baseAtk + activeProg.atkBonus + equippedStats.atk + (activeProg.level - 1) * 14;
  const [playerHp, setPlayerHp] = useState<number>(maxHp);

  // Sync audio volumes with settings
  useEffect(() => {
    audioEngine.setVolumes(settings.masterVolume, settings.musicVolume, settings.sfxVolume);
  }, [settings.masterVolume, settings.musicVolume, settings.sfxVolume]);

  // Persist Save State
  useEffect(() => {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          playerName,
          selectedCharacterId,
          charProgress,
          astralShards,
          inventory,
          quests,
          openedChests,
          settings,
        })
      );
    } catch {
      // ignore storage quota
    }
  }, [playerName, selectedCharacterId, charProgress, astralShards, inventory, quests, openedChests, settings]);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    window.setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const advanceQuestProgress = useCallback(
    (targetType: 'kill' | 'boss' | 'chest' | 'visit', targetId: string) => {
      setQuests((prev) =>
        prev.map((q) => {
          if (q.completed) return q;
          let changed = false;
          const nextObjs = q.objectives.map((o) => {
            if (o.current >= o.required) return o;
            const match =
              o.targetType === targetType && (o.targetId === targetId || o.targetId === 'any');
            if (match) {
              changed = true;
              return { ...o, current: Math.min(o.required, o.current + 1) };
            }
            return o;
          });
          if (!changed) return q;
          const nowComplete = nextObjs.every((o) => o.current >= o.required);
          if (nowComplete) {
            setAstralShards((s) => s + q.rewardShards);
            showToast(`Quest Completed: ${q.title} (+${q.rewardShards} Shards)`);
          }
          return { ...q, objectives: nextObjs, completed: nowComplete };
        })
      );
    },
    [showToast]
  );

  const grantExp = useCallback(
    (amount: number) => {
      setCharProgress((prev) => {
        const cur = prev[selectedCharacterId] || {
          level: 1,
          exp: 0,
          atkBonus: 0,
          hpBonus: 0,
          weaponTier: 1,
        };
        let nextExp = cur.exp + amount;
        let nextLevel = cur.level;
        while (nextExp >= nextLevel * 120) {
          nextExp -= nextLevel * 120;
          nextLevel++;
        }
        if (nextLevel > cur.level) {
          showToast(`${activeChar.name} reached Level ${nextLevel}!`);
        }
        return {
          ...prev,
          [selectedCharacterId]: { ...cur, level: nextLevel, exp: nextExp },
        };
      });
    },
    [selectedCharacterId, activeChar.name, showToast]
  );

  // WebSocket Multiplayer Client Setup
  useEffect(() => {
    multiplayerClient.setCallbacks({
      onConnected: (id) => {
        setMpConnected(true);
        setMpPlayerId(id);
        multiplayerClient.updateProfile(playerName, selectedCharacterId, activeProg.level);
      },
      onDisconnected: () => setMpConnected(false),
      onRoomsList: (list) => setRoomsList(list),
      onRoomState: (room) => {
        setRoomError(null);
        setActiveRoom(room);
      },
      onRoomError: (msg) => setRoomError(msg),
      onChatMessage: (msg) => {
        setActiveRoom((prev) => (prev ? { ...prev, chat: [...prev.chat.slice(-39), msg] } : prev));
      },
      onWorldStart: (players, enemies) => {
        setRemotePlayers(players);
        setRemoteEnemies(enemies);
        setOpenModal(null);
        setIsLoadingWorld(true);
        setPlayerHp(maxHp);
        mpComboExpiresAtRef.current = 0;
        setComboState({ count: 0, timeLeft: 0, hitNonce: 0 });
        setMode('multiplayer');
        window.setTimeout(() => setIsLoadingWorld(false), 650);
      },
      onWorldTick: (players, enemies) => {
        setRemotePlayers(players);
        setRemoteEnemies(enemies);
      },
      onCombatVfx: (evt) => {
        if (evt.sourcePlayerId !== multiplayerClient.playerId) {
          setPendingVfx((prev) => [...prev, evt]);
        }
      },
      onDamageEvent: (evt) => {
        setPendingDamage((prev) => [...prev, evt]);
        if (!evt.isEnemy && evt.targetId === multiplayerClient.playerId) {
          setPlayerHp((hp) => Math.max(0, hp - evt.amount));
        }
      },
      onEnemyKilled: (info) => {
        grantExp(info.expReward);
        setAstralShards((s) => s + info.shardReward);
        advanceQuestProgress('kill', info.region);
        if (info.isBoss) {
          advanceQuestProgress('boss', info.enemyId);
          showToast(`World Boss Vanquished: ${info.enemyName}! (+${info.shardReward} Shards)`);
        }
      },
      onComboUpdate: (info) => {
        mpComboExpiresAtRef.current = performance.now() + info.durationMs;
        setComboState((prev) => ({
          count: info.count,
          timeLeft: info.durationMs / 1000,
          hitNonce: prev.hitNonce + 1,
        }));
      },
    });
    multiplayerClient.connect();
    return () => {
      multiplayerClient.disconnect();
    };
  }, []);

  // Keep player HP clamped when switching characters
  useEffect(() => {
    setPlayerHp((hp) => Math.min(maxHp, Math.max(hp, Math.round(maxHp * 0.7))));
  }, [selectedCharacterId, maxHp]);

  // Multiplayer 3-second combo expiration & HUD countdown
  useEffect(() => {
    if (mode !== 'multiplayer' || comboState.count <= 0) return;
    const timer = window.setInterval(() => {
      const remainingMs = mpComboExpiresAtRef.current - performance.now();
      if (remainingMs <= 0) {
        setComboState((prev) =>
          prev.count === 0 ? prev : { count: 0, timeLeft: 0, hitNonce: prev.hitNonce }
        );
      } else {
        setComboState((prev) => ({ ...prev, timeLeft: remainingMs / 1000 }));
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode, comboState.count]);

  // Reset combo if player falls in battle
  useEffect(() => {
    if (playerHp <= 0) {
      mpComboExpiresAtRef.current = 0;
      setComboState((prev) => (prev.count === 0 ? prev : { count: 0, timeLeft: 0, hitNonce: prev.hitNonce }));
    }
  }, [playerHp]);

  // Global RPG Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Escape') {
        if (activeNpc) {
          setActiveNpc(null);
          return;
        }
        if (openModal) {
          setOpenModal(null);
          return;
        }
      }
      if (mode === 'menu') return;

      if (e.code === 'KeyM') setOpenModal((m) => (m === 'map' ? null : 'map'));
      else if (e.code === 'KeyC') setOpenModal((m) => (m === 'characters' ? null : 'characters'));
      else if (e.code === 'KeyI' || e.code === 'KeyB')
        setOpenModal((m) => (m === 'inventory' ? null : 'inventory'));
      else if (e.code === 'KeyL') setOpenModal((m) => (m === 'quests' ? null : 'quests'));
      else if (e.code >= 'Digit1' && e.code <= 'Digit8') {
        const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        if (CHARACTERS[idx]) {
          setSelectedCharacterId(CHARACTERS[idx].id);
          if (mode === 'multiplayer') multiplayerClient.selectCharacter(CHARACTERS[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, openModal, activeNpc]);

  const handleStartSolo = (startRegion?: RegionId) => {
    audioEngine.unlock();
    audioEngine.playUiClick(760);
    setOpenModal(null);
    setIsLoadingWorld(true);
    setPlayerHp(maxHp);
    setComboState({ count: 0, timeLeft: 0, hitNonce: 0 });
    setMode('solo');
    if (startRegion) {
      const r = REGIONS[startRegion];
      setTeleportTarget({ x: r.centerX, z: r.centerZ + 10, nonce: Date.now() });
    }
    window.setTimeout(() => setIsLoadingWorld(false), 600);
  };

  const handleExitToMenu = () => {
    audioEngine.playUiClick(520);
    if (mode === 'multiplayer') {
      multiplayerClient.leaveRoom();
    }
    mpComboExpiresAtRef.current = 0;
    setComboState({ count: 0, timeLeft: 0, hitNonce: 0 });
    setActiveBoss(null);
    setActiveNpc(null);
    setOpenModal(null);
    setMode('menu');
  };

  const handleRegionChange = useCallback(
    (reg: RegionId) => {
      setCurrentRegion(reg);
      advanceQuestProgress('visit', reg);
      if (reg !== 'Sanctuary') {
        showToast(`Entered ${REGIONS[reg].name} — ${REGIONS[reg].subtitle}`);
      }
    },
    [advanceQuestProgress, showToast]
  );

  const handleVitalsUpdate = useCallback((st: number, ult: number, cd: number) => {
    setStamina(st);
    setUltEnergy(ult);
    setSkillCd(cd);
  }, []);

  const handleSoloComboChange = useCallback((count: number, timeLeft: number, hitNonce: number) => {
    setComboState({ count, timeLeft, hitNonce });
  }, []);

  const handleEnemyKilledSolo = useCallback(
    (info: {
      enemyId: string;
      enemyName: string;
      region: RegionId;
      isBoss: boolean;
      expReward: number;
      shardReward: number;
    }) => {
      grantExp(info.expReward);
      setAstralShards((s) => s + info.shardReward);
      advanceQuestProgress('kill', info.region);
      if (info.isBoss) {
        advanceQuestProgress('boss', info.enemyId);
        showToast(`World Boss Defeated: ${info.enemyName}! (+${info.shardReward} Shards)`);
      }
    },
    [grantExp, advanceQuestProgress, showToast]
  );

  const handleOpenChest = useCallback(
    (chest: TreasureChestDef) => {
      if (openedChests.includes(chest.id)) return;
      setOpenedChests((prev) => [...prev, chest.id]);
      setAstralShards((s) => s + chest.rewardShards);
      advanceQuestProgress('chest', chest.id);
      setInventory((prev) => {
        const idx = prev.findIndex((i) => i.name === chest.rewardItem);
        if (idx >= 0) {
          return prev.map((it, k) => (k === idx ? { ...it, quantity: it.quantity + 1 } : it));
        }
        return [
          ...prev,
          {
            id: 'chest_' + chest.id,
            name: chest.rewardItem,
            category: 'Relic',
            rarity: chest.tier === 'Celestial' ? 'Celestial' : 'Rare',
            description: `Discovered inside a ${chest.tier} chest in ${chest.region}.`,
            quantity: 1,
            atkStat: chest.tier === 'Celestial' ? 28 : 12,
            hpStat: chest.tier === 'Celestial' ? 240 : 100,
          },
        ];
      });
      showToast(`Chest Opened: +${chest.rewardShards} Shards & ${chest.rewardItem}`);
    },
    [openedChests, advanceQuestProgress, showToast]
  );

  const handleUseOrEquipItem = (itemId: string) => {
    audioEngine.playUiClick(700);
    const target = inventory.find((i) => i.id === itemId);
    if (!target) return;
    if (target.category === 'Consumable' && target.healAmount) {
      setPlayerHp((hp) => Math.min(maxHp, hp + target.healAmount!));
      setInventory((prev) =>
        prev
          .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
          .filter((i) => i.quantity > 0)
      );
      showToast(`Used ${target.name}: +${target.healAmount} HP`);
    } else {
      setInventory((prev) =>
        prev.map((i) => {
          if (i.id === itemId) {
            return {
              ...i,
              equippedBy: i.equippedBy === selectedCharacterId ? undefined : selectedCharacterId,
            };
          }
          if (i.category === target.category && i.equippedBy === selectedCharacterId) {
            return { ...i, equippedBy: undefined };
          }
          return i;
        })
      );
    }
  };

  const handleUpgradeHero = (charId: string) => {
    const prog = charProgress[charId] || { level: 1, exp: 0, atkBonus: 0, hpBonus: 0, weaponTier: 1 };
    const cost = prog.level * 40;
    if (astralShards < cost) return;
    audioEngine.playTreasureChime();
    setAstralShards((s) => s - cost);
    setCharProgress((prev) => ({
      ...prev,
      [charId]: {
        ...prog,
        level: prog.level + 1,
        atkBonus: prog.atkBonus + 12,
        hpBonus: prog.hpBonus + 95,
      },
    }));
  };

  const handleConsumePendingEvents = useCallback(() => {
    setPendingVfx([]);
    setPendingDamage([]);
  }, []);

  const elemColor = ELEMENT_COLORS[activeChar.element];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#080b12]">
      {/* Live 3D Open-World Engine */}
      <GameViewport
        mode={mode}
        characterId={selectedCharacterId}
        playerLevel={activeProg.level}
        playerHp={playerHp}
        playerMaxHp={maxHp}
        playerAtk={totalAtk}
        settings={settings}
        openedChests={openedChests}
        remotePlayers={remotePlayers}
        remoteEnemies={remoteEnemies}
        pendingVfx={pendingVfx}
        pendingDamage={pendingDamage}
        teleportTarget={teleportTarget}
        onRegionChange={handleRegionChange}
        onVitalsUpdate={handleVitalsUpdate}
        onPlayerDamaged={(amt) => setPlayerHp((hp) => Math.max(0, hp - amt))}
        onPlayerHealed={(amt) => setPlayerHp((hp) => Math.min(maxHp, hp + amt))}
        onEnemyKilled={handleEnemyKilledSolo}
        onInteractNpc={(npc) => {
          setActiveNpc(npc);
          setNpcReply(null);
        }}
        onOpenChest={handleOpenChest}
        onActiveBossChange={setActiveBoss}
        onComboChange={handleSoloComboChange}
        onConsumePendingEvents={handleConsumePendingEvents}
      />

      {/* Synchronized Loading Screen */}
      {isLoadingWorld && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070a12] gap-4">
          <div className="font-display text-2xl tracking-[0.2em] text-amber-300">
            AETHERIA
          </div>
          <div className="w-64 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full w-2/3 bg-amber-400 rounded-full" />
          </div>
          <p className="text-xs text-slate-400">
            Synchronizing Elemental Resonance & Terrain...
          </p>
        </div>
      )}

      {/* Main Menu Overlay (over animated 3D character showcase) */}
      {mode === 'menu' && (
        <MainMenuOverlay
          selectedCharacterId={selectedCharacterId}
          playerName={playerName}
          playerLevel={activeProg.level}
          astralShards={astralShards}
          hasSavedProgress={Boolean(initialSave)}
          onStartGame={() => handleStartSolo()}
          onOpenMultiplayer={() => {
            audioEngine.playUiClick();
            multiplayerClient.fetchRooms();
            setOpenModal('multiplayer');
          }}
          onOpenCharacters={() => {
            audioEngine.playUiClick();
            setOpenModal('characters');
          }}
          onOpenInventory={() => {
            audioEngine.playUiClick();
            setOpenModal('inventory');
          }}
          onOpenQuests={() => {
            audioEngine.playUiClick();
            setOpenModal('quests');
          }}
          onOpenMap={() => {
            audioEngine.playUiClick();
            setOpenModal('map');
          }}
          onOpenFriends={() => {
            audioEngine.playUiClick();
            setOpenModal('friends');
          }}
          onOpenSettings={() => {
            audioEngine.playUiClick();
            setOpenModal('settings');
          }}
          onResetSave={() => {
            localStorage.removeItem(SAVE_KEY);
            setCharProgress(createInitialProgress());
            setInventory(INITIAL_INVENTORY);
            setQuests(INITIAL_QUESTS);
            setOpenedChests([]);
            setAstralShards(120);
            showToast('Adventure save data reset.');
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {mode !== 'menu' && (
        <>
          {/* Top-Left Region & Quick Menu Bar */}
          <div className="absolute top-4 left-4 z-20 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="px-3.5 py-2 rounded-lg bg-[#0b101b]/90 border border-slate-700/70">
                <div className="font-display text-sm font-semibold text-amber-300">
                  {REGIONS[currentRegion].name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {REGIONS[currentRegion].subtitle} · {astralShards} Shards
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setOpenModal('map')}
                  title="World Map (M)"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpenModal('characters')}
                  title="Characters (C)"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpenModal('inventory')}
                  title="Inventory (I)"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <Package className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpenModal('quests')}
                  title="Quest Journal (L)"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpenModal('multiplayer')}
                  title="Multiplayer Lobby"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setOpenModal('settings')}
                  title="Settings"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-amber-400/60 text-slate-200 cursor-pointer"
                >
                  <SettingsIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={handleExitToMenu}
                  title="Return to Main Menu"
                  className="p-2.5 rounded-lg bg-[#0b101b]/90 border border-slate-700/70 hover:border-rose-400/60 text-slate-300 hover:text-rose-200 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Online Co-op Party Roster */}
            {mode === 'multiplayer' && activeRoom && (
              <div className="w-60 p-2.5 rounded-lg bg-[#0b101b]/88 border border-slate-700/70 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-amber-300 font-medium">
                  <span>Co-op Party · {activeRoom.id}</span>
                  <button
                    onClick={() => setInGameChatOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Chat</span>
                  </button>
                </div>
                {remotePlayers.map((rp) => {
                  const rc = getCharacterById(rp.characterId);
                  return (
                    <div key={rp.id} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] text-slate-200">
                        <span className="inline-flex items-center gap-1 truncate">
                          {rp.isLeader && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                          <span className="truncate">{rp.name}</span>
                        </span>
                        <span className="text-slate-400">{rc.name}</span>
                      </div>
                      <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${Math.max(0, Math.min(100, (rp.hp / rp.maxHp) * 100))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top-Right Combo Counter HUD */}
          {playerHp > 0 && (
            <ComboHud
              comboCount={comboState.count}
              timeLeft={comboState.timeLeft}
              hitNonce={comboState.hitNonce}
              element={activeChar.element}
            />
          )}

          {/* Top-Center World Boss Health Bar */}
          {activeBoss && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 w-[min(460px,88vw)] px-5 py-3 rounded-xl bg-[#0b101b]/92 border border-rose-500/50 shadow-xl">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-display font-semibold text-rose-200">
                  {activeBoss.name}
                </span>
                <span className="font-mono-num text-slate-300">
                  Lv.{activeBoss.level} · {activeBoss.hp}/{activeBoss.maxHp}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-600 to-amber-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Bottom-Left Player Vitals & Quick Hero Switch (desktop) */}
          <div className="hidden md:flex flex-col gap-2 absolute bottom-5 left-5 z-20 w-72 p-3.5 rounded-xl bg-[#0b101b]/90 border border-slate-700/70">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-display text-sm font-semibold text-slate-100">
                  {activeChar.name}
                </span>
                <span className="text-xs ml-2" style={{ color: elemColor.hex }}>
                  {activeChar.element}
                </span>
              </div>
              <span className="text-xs font-mono-num text-amber-300">Lv.{activeProg.level}</span>
            </div>

            {/* HP Bar */}
            <div>
              <div className="flex justify-between text-[11px] font-mono-num text-slate-300 mb-0.5">
                <span>HP</span>
                <span>
                  {playerHp} / {maxHp}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, (playerHp / maxHp) * 100)}%` }}
                />
              </div>
            </div>

            {/* Stamina & Ultimate */}
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono-num">
              <div>
                <div className="flex justify-between text-slate-400 mb-0.5">
                  <span>Stamina</span>
                  <span>{Math.round(stamina)}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-300" style={{ width: `${stamina}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-0.5">
                  <span>Ultimate [Q]</span>
                  <span>{Math.round(ultEnergy)}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full bg-sky-400" style={{ width: `${ultEnergy}%` }} />
                </div>
              </div>
            </div>

            {skillCd > 0 && (
              <div className="text-[11px] font-mono-num text-sky-300">
                Skill Cooldown: {skillCd.toFixed(1)}s
              </div>
            )}

            {/* Quick 1-4 Hero Swap */}
            <div className="grid grid-cols-4 gap-1 pt-1 border-t border-slate-800">
              {CHARACTERS.slice(0, 4).map((c, idx) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedCharacterId(c.id);
                    if (mode === 'multiplayer') multiplayerClient.selectCharacter(c.id);
                  }}
                  className={`py-1 px-1.5 rounded text-[10px] truncate cursor-pointer ${
                    selectedCharacterId === c.id
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {idx + 1}.{c.name}
                </button>
              ))}
            </div>
          </div>

          {/* In-Game Co-op Chat Drawer */}
          {mode === 'multiplayer' && inGameChatOpen && activeRoom && (
            <div className="absolute bottom-44 left-5 z-30 w-72 rounded-xl bg-[#0b101b]/95 border border-slate-700 p-3 space-y-2">
              <div className="h-32 overflow-y-auto space-y-1 text-xs">
                {activeRoom.chat.slice(-12).map((m) => (
                  <div key={m.id} className="text-slate-200">
                    <span className="text-sky-300 font-semibold mr-1">{m.senderName}:</span>
                    <span>{m.text}</span>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!inGameChatInput.trim()) return;
                  multiplayerClient.sendChat(inGameChatInput);
                  setInGameChatInput('');
                }}
                className="flex gap-1.5"
              >
                <input
                  value={inGameChatInput}
                  onChange={(e) => setInGameChatInput(e.target.value)}
                  placeholder="Party chat..."
                  className="flex-1 px-2.5 py-1 rounded bg-[#090d16] border border-slate-700 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Send
                </button>
              </form>
            </div>
          )}

          {/* Defeat / Respawn Overlay */}
          {playerHp <= 0 && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
              <div className="max-w-sm w-full p-6 rounded-2xl bg-[#0b101b] border border-rose-500/50 text-center space-y-4">
                <h3 className="font-display text-2xl font-bold text-rose-200">Fallen in Battle</h3>
                <p className="text-xs text-slate-300">
                  The Celestial Resonance Spire can restore your spirit at the Sanctuary plaza.
                </p>
                <button
                  onClick={() => {
                    setPlayerHp(maxHp);
                    setTeleportTarget({ x: 0, z: 10, nonce: Date.now() });
                  }}
                  className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold cursor-pointer"
                >
                  Revive at Sanctuary
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Toast Notification */}
      {toastText && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#0b101b]/95 border border-amber-400/50 text-xs font-medium text-amber-200 shadow-xl pointer-events-none">
          {toastText}
        </div>
      )}

      {/* Modals */}
      <MultiplayerLobbyModal
        isOpen={openModal === 'multiplayer'}
        connected={mpConnected}
        playerId={mpPlayerId}
        playerName={playerName}
        selectedCharacterId={selectedCharacterId}
        rooms={roomsList}
        activeRoom={activeRoom}
        roomError={roomError}
        onClose={() => setOpenModal(null)}
        onRefreshRooms={() => multiplayerClient.fetchRooms()}
        onCreateRoom={(opts) => {
          audioEngine.unlock();
          multiplayerClient.createRoom({
            ...opts,
            playerName,
            characterId: selectedCharacterId,
          });
        }}
        onJoinRoom={(id, pwd) => {
          audioEngine.unlock();
          multiplayerClient.joinRoom({
            roomId: id,
            password: pwd,
            playerName,
            characterId: selectedCharacterId,
          });
        }}
        onLeaveRoom={() => multiplayerClient.leaveRoom()}
        onSelectCharacter={(cid) => {
          setSelectedCharacterId(cid);
          multiplayerClient.selectCharacter(cid);
        }}
        onToggleReady={() => multiplayerClient.toggleReady()}
        onStartAdventure={() => {
          audioEngine.unlock();
          multiplayerClient.startAdventure();
        }}
        onSendChat={(text) => multiplayerClient.sendChat(text)}
        onSendEmote={(em) => multiplayerClient.sendEmote(em)}
        onUpdateName={(name) => {
          const clean = name.trim() || 'Traveler';
          setPlayerName(clean);
          multiplayerClient.updateProfile(clean, selectedCharacterId, activeProg.level);
        }}
      />

      <CharacterCollectionModal
        isOpen={openModal === 'characters'}
        selectedId={selectedCharacterId}
        progress={charProgress}
        astralShards={astralShards}
        onSelect={(cid) => {
          audioEngine.playUiClick(740);
          setSelectedCharacterId(cid);
          if (mode === 'multiplayer') multiplayerClient.selectCharacter(cid);
        }}
        onUpgrade={handleUpgradeHero}
        onClose={() => setOpenModal(null)}
      />

      <InventoryModal
        isOpen={openModal === 'inventory'}
        items={inventory}
        selectedCharacterId={selectedCharacterId}
        onUseOrEquip={handleUseOrEquipItem}
        onClose={() => setOpenModal(null)}
      />

      <QuestJournalModal
        isOpen={openModal === 'quests'}
        quests={quests}
        onClose={() => setOpenModal(null)}
      />

      <WorldMapModal
        isOpen={openModal === 'map'}
        currentRegion={currentRegion}
        inGameplay={mode !== 'menu'}
        onTeleport={(reg) => {
          audioEngine.playUiClick(780);
          setOpenModal(null);
          if (mode === 'menu') {
            handleStartSolo(reg);
          } else {
            const info = REGIONS[reg];
            setTeleportTarget({ x: info.centerX, z: info.centerZ + 10, nonce: Date.now() });
            showToast(`Fast Traveled to ${info.name}`);
          }
        }}
        onClose={() => setOpenModal(null)}
      />

      <FriendsModal
        isOpen={openModal === 'friends'}
        onInviteToCoop={() => {
          multiplayerClient.fetchRooms();
          setOpenModal('multiplayer');
        }}
        onClose={() => setOpenModal(null)}
      />

      <SettingsModal
        isOpen={openModal === 'settings'}
        settings={settings}
        onChange={setSettings}
        onClose={() => setOpenModal(null)}
      />

      <NpcDialogueModal
        npc={activeNpc}
        replyText={npcReply}
        onChoice={(choice) => {
          audioEngine.playUiClick(720);
          setNpcReply(choice.reply);
          if (choice.healParty) {
            setPlayerHp(maxHp);
            showToast('Vitality restored!');
          }
          if (choice.unlockQuestId) {
            showToast('Quest tracked in Quest Journal!');
          }
        }}
        onClose={() => {
          setActiveNpc(null);
          setNpcReply(null);
        }}
      />
    </div>
  );
}
