export type ElementType =
  | 'Light'
  | 'Fire'
  | 'Water'
  | 'Ice'
  | 'Wind'
  | 'Lightning'
  | 'Earth';

export type WeaponType =
  | 'Sword'
  | 'Greatsword'
  | 'Grimoire'
  | 'Bow'
  | 'Katana'
  | 'Lance'
  | 'Hammer'
  | 'TwinDaggers';

export type RegionId =
  | 'Sanctuary'
  | 'Elarion'
  | 'Frostveil'
  | 'Solmara'
  | 'Aetheris'
  | 'Thalassia'
  | 'Nocthyr';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type WeatherMode = 'auto' | 'clear' | 'rain' | 'snow' | 'petals';

export type AnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'dodge'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy'
  | 'skill'
  | 'ultimate';

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  element: ElementType;
  weaponType: WeaponType;
  weaponName: string;
  kingdom: RegionId;
  personality: string;
  lore: string;
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  speed: number;
  skillName: string;
  skillDesc: string;
  skillCooldown: number;
  ultimateName: string;
  ultimateDesc: string;
  ultimateCost: number;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    hair: string;
    eyes: string;
    skin: string;
    glow: string;
  };
  hairStyle: 'long' | 'spiky' | 'twinTails' | 'ponytail' | 'bob' | 'braid';
}

export interface CharacterProgress {
  level: number;
  exp: number;
  atkBonus: number;
  hpBonus: number;
  weaponTier: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Weapon' | 'Relic' | 'Consumable' | 'Material';
  rarity: 'Common' | 'Rare' | 'Epic' | 'Celestial';
  description: string;
  quantity: number;
  atkStat?: number;
  hpStat?: number;
  healAmount?: number;
  equippedBy?: string;
}

export interface QuestObjective {
  id: string;
  text: string;
  targetType: 'kill' | 'boss' | 'talk' | 'chest' | 'visit';
  targetId: string;
  required: number;
  current: number;
}

export interface QuestDef {
  id: string;
  title: string;
  category: 'Main' | 'Side' | 'Hidden' | 'Multiplayer';
  region: RegionId;
  giver: string;
  summary: string;
  rewardExp: number;
  rewardShards: number;
  rewardItemName?: string;
  objectives: QuestObjective[];
  completed: boolean;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  region: RegionId;
  x: number;
  z: number;
  color: string;
  greeting: string;
  choices: {
    label: string;
    reply: string;
    unlockQuestId?: string;
    healParty?: boolean;
  }[];
}

export interface TreasureChestDef {
  id: string;
  region: RegionId;
  x: number;
  z: number;
  tier: 'Standard' | 'Precious' | 'Celestial';
  rewardShards: number;
  rewardItem: string;
}

export interface EnemySnapshot {
  id: string;
  name: string;
  region: RegionId;
  isBoss: boolean;
  element: ElementType;
  x: number;
  y: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'dead';
  targetPlayerId: string | null;
  level: number;
  scale: number;
}

export interface RemotePlayerSnapshot {
  id: string;
  name: string;
  characterId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  animState: AnimState;
  hp: number;
  maxHp: number;
  level: number;
  isLeader: boolean;
  lastEmote?: string;
  lastEmoteAt?: number;
}

export interface RoomMember {
  id: string;
  name: string;
  characterId: string;
  ready: boolean;
  isLeader: boolean;
  level: number;
  online: boolean;
}

export interface RoomSummary {
  id: string;
  name: string;
  isPrivate: boolean;
  hasPassword: boolean;
  hostName: string;
  memberCount: number;
  maxMembers: number;
  status: 'lobby' | 'playing';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: 'chat' | 'emote' | 'system';
  timestamp: number;
}

export interface CombatEvent {
  id: string;
  sourcePlayerId: string;
  characterId: string;
  attackType: 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'skill' | 'ultimate';
  element: ElementType;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface DamageEvent {
  id: string;
  targetId: string;
  isEnemy: boolean;
  amount: number;
  element: ElementType;
  isCrit: boolean;
  x: number;
  y: number;
  z: number;
}

export interface FriendEntry {
  id: string;
  name: string;
  status: 'Online' | 'In Lobby' | 'Exploring Elarion';
  characterId: string;
  level: number;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  shadowsEnabled: boolean;
  particlesDensity: number; // 0.3 to 1.0
  cameraSensitivity: number; // 0.4 to 2.0
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  weatherMode: WeatherMode;
  mobileControls: 'auto' | 'on' | 'off';
  timeSpeed: number; // 0 = paused, 1 = normal, 3 = fast
}
