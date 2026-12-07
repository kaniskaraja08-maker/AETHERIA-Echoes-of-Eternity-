import type {
  ElementType,
  FriendEntry,
  InventoryItem,
  NpcDef,
  QuestDef,
  RegionId,
  TreasureChestDef,
} from '../types/game';

export interface RegionInfo {
  id: RegionId;
  name: string;
  subtitle: string;
  description: string;
  element: ElementType;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  groundPrimary: string;
  groundSecondary: string;
  accentColor: string;
  centerX: number;
  centerZ: number;
}

export const REGIONS: Record<RegionId, RegionInfo> = {
  Sanctuary: {
    id: 'Sanctuary',
    name: 'Celestial Sanctuary',
    subtitle: 'Heart of the Seven Echoes',
    description: 'An ancient floating plaza where the Resonance Spire bridges all six kingdoms.',
    element: 'Light',
    skyTop: '#1E3A8A',
    skyHorizon: '#93C5FD',
    fogColor: '#A5C8F0',
    groundPrimary: '#CBD5E1',
    groundSecondary: '#64748B',
    accentColor: '#F59E0B',
    centerX: 0,
    centerZ: 0,
  },
  Elarion: {
    id: 'Elarion',
    name: 'Elarion',
    subtitle: 'Emerald Forest Kingdom',
    description: 'Verdant spirit woods, crystal rivers, and blossom sanctuaries bathed in golden light.',
    element: 'Wind',
    skyTop: '#0F4C81',
    skyHorizon: '#BAE6FD',
    fogColor: '#9ED8D2',
    groundPrimary: '#2D8A56',
    groundSecondary: '#166534',
    accentColor: '#34D399',
    centerX: 115,
    centerZ: 0,
  },
  Frostveil: {
    id: 'Frostveil',
    name: 'Frostveil',
    subtitle: 'Frozen Crystal Kingdom',
    description: 'Towering glacial spires, aurora-lit snowfields, and singing ice crystals.',
    element: 'Ice',
    skyTop: '#0F172A',
    skyHorizon: '#7DD3FC',
    fogColor: '#BAE6FD',
    groundPrimary: '#E2E8F0',
    groundSecondary: '#94A3B8',
    accentColor: '#22D3EE',
    centerX: 58,
    centerZ: 100,
  },
  Solmara: {
    id: 'Solmara',
    name: 'Solmara',
    subtitle: 'Golden Desert Empire',
    description: 'Sun-bleached sandstone obelisks, sweeping amber dunes, and shimmering oasis springs.',
    element: 'Fire',
    skyTop: '#7C2D12',
    skyHorizon: '#FDE68A',
    fogColor: '#F6D399',
    groundPrimary: '#E5B567',
    groundSecondary: '#B45309',
    accentColor: '#F97316',
    centerX: -58,
    centerZ: 100,
  },
  Aetheris: {
    id: 'Aetheris',
    name: 'Aetheris',
    subtitle: 'Floating Sky Kingdom',
    description: 'Sunlit marble citadels and celestial terraces suspended among wind currents.',
    element: 'Light',
    skyTop: '#1D4ED8',
    skyHorizon: '#E0F2FE',
    fogColor: '#DBEAFE',
    groundPrimary: '#E2E8F0',
    groundSecondary: '#93C5FD',
    accentColor: '#FBBF24',
    centerX: -115,
    centerZ: 0,
  },
  Thalassia: {
    id: 'Thalassia',
    name: 'Thalassia',
    subtitle: 'Ocean Kingdom',
    description: 'Azure coral lagoons, pearl shrines, and singing tides beneath clear coastal skies.',
    element: 'Water',
    skyTop: '#0C4A6E',
    skyHorizon: '#A5F3FC',
    fogColor: '#8EDCF0',
    groundPrimary: '#E6D4A8',
    groundSecondary: '#0284C7',
    accentColor: '#38BDF8',
    centerX: -58,
    centerZ: -100,
  },
  Nocthyr: {
    id: 'Nocthyr',
    name: 'Nocthyr',
    subtitle: 'Ancient Dark Kingdom',
    description: 'Obsidian monoliths, glowing amethyst fissures, and eternal starlit twilight.',
    element: 'Lightning',
    skyTop: '#090617',
    skyHorizon: '#4C1D95',
    fogColor: '#241445',
    groundPrimary: '#1E1B2E',
    groundSecondary: '#4C1D95',
    accentColor: '#C084FC',
    centerX: 58,
    centerZ: -100,
  },
};

export const REGION_ORDER: RegionId[] = [
  'Elarion',
  'Frostveil',
  'Solmara',
  'Aetheris',
  'Thalassia',
  'Nocthyr',
];

export const WATER_LEVEL = -0.35;
export const WORLD_PLAYABLE_RADIUS = 230;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic shared heightfield used by both 3D terrain mesh, physics,
 * prop grounding, and server-side enemy/boss navigation.
 */
export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x); // -PI..PI

  // Central Sanctuary plateau
  if (r < 26) {
    return 1.6;
  }

  // Smooth transition out of Sanctuary
  const outFromCenter = smoothstep(26, 48, r);

  // Rolling multi-octave hills
  const n1 = Math.sin(x * 0.032) * Math.cos(z * 0.032) * 3.8;
  const n2 = Math.sin((x + z) * 0.065) * 1.4;
  const n3 = Math.cos(x * 0.11 - z * 0.08) * 0.55;
  let biomeHeight = n1 + n2 + n3;

  // Sector weights (6 kingdoms around circle)
  const sectorCenters = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, -(2 * Math.PI) / 3, -Math.PI / 3];
  const weights = sectorCenters.map((center) => {
    let diff = Math.abs(angle - center);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    return smoothstep(Math.PI / 3, 0.08, diff);
  });

  // Elarion (0): gentle river trough + terraced glades
  const elarionMod = Math.sin(r * 0.06) * 1.5 - Math.exp(-Math.pow((z - 14) * 0.09, 2)) * 2.1;
  // Frostveil (1): jagged crystalline elevation
  const frostMod = 3.2 + Math.abs(Math.sin(x * 0.07) * Math.cos(z * 0.07)) * 5.2;
  // Solmara (2): sculpted sand dunes
  const solmaraMod = Math.sin(x * 0.085 + Math.sin(z * 0.04) * 1.6) * 3.1 + 1.2;
  // Aetheris (3): stepped floating sky terraces
  const rawTerrace = Math.floor((r - 40) / 35) * 2.4;
  const aetherisMod = 4.0 + Math.min(9.5, Math.max(0, rawTerrace));
  // Thalassia (4): coastal slope into shallow lagoon
  const thalassiaMod = -2.1 + Math.exp(-Math.pow((r - 115) * 0.045, 2)) * 2.6;
  // Nocthyr (5): caldera bowl + obsidian ridge
  const nocthyrMod = 1.4 + Math.sin(r * 0.09) * 2.2 + (r > 130 ? 3.5 : 0);

  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const mod =
    (weights[0] * elarionMod +
      weights[1] * frostMod +
      weights[2] * solmaraMod +
      weights[3] * aetherisMod +
      weights[4] * thalassiaMod +
      weights[5] * nocthyrMod) /
    totalW;

  let h = 1.6 * (1 - outFromCenter) + (biomeHeight + mod) * outFromCenter;

  // Flatten boss arenas slightly so combat feels crisp
  const arenaPoints = [
    { x: 135, z: 0 },
    { x: 68, z: 118 },
    { x: -68, z: 118 },
    { x: -135, z: 0 },
    { x: -68, z: -118 },
    { x: 68, z: -118 },
  ];
  for (const arena of arenaPoints) {
    const dist = Math.hypot(x - arena.x, z - arena.z);
    if (dist < 26) {
      const flatBlend = smoothstep(26, 12, dist);
      const targetH = arena.z < -60 && arena.x < 0 ? 0.55 : 2.2;
      h = h * (1 - flatBlend) + targetH * flatBlend;
    }
  }

  // Natural outer mountain perimeter beyond playable zone
  if (r > WORLD_PLAYABLE_RADIUS - 12) {
    const rim = smoothstep(WORLD_PLAYABLE_RADIUS - 12, WORLD_PLAYABLE_RADIUS + 48, r);
    h += rim * (26 + Math.sin(angle * 12) * 5);
  }

  return h;
}

export function getRegionAt(x: number, z: number): RegionId {
  const r = Math.hypot(x, z);
  if (r < 34) return 'Sanctuary';
  let deg = (Math.atan2(z, x) * 180) / Math.PI;
  if (deg < -30) deg += 360;
  if (deg >= -30 && deg < 30) return 'Elarion';
  if (deg >= 30 && deg < 90) return 'Frostveil';
  if (deg >= 90 && deg < 150) return 'Solmara';
  if (deg >= 150 && deg < 210) return 'Aetheris';
  if (deg >= 210 && deg < 270) return 'Thalassia';
  return 'Nocthyr';
}

export const NPCS: NpcDef[] = [
  {
    id: 'npc_elder_lyra',
    name: 'Archivist Lyra',
    role: 'Keeper of the Spire',
    region: 'Sanctuary',
    x: 0,
    z: -14,
    color: '#F59E0B',
    greeting:
      'Welcome back, Traveler. The Seven Elemental Pillars have dimmed since the Shattering, yet the Resonance Spire still answers your presence.',
    choices: [
      {
        label: 'Tell me about the Six Kingdoms.',
        reply:
          'Six realms surround this Sanctuary: Elarion to the east, Frostveil to the northeast, Solmara to the northwest, Aetheris to the west, Thalassia to the southwest, and Nocthyr to the southeast.',
      },
      {
        label: 'Restore my party vitality.',
        reply: 'May the Celestial Spire mend your wounds and renew your spirit.',
        healParty: true,
      },
    ],
  },
  {
    id: 'npc_elarion_sylva',
    name: 'Sylva, Verdant Warden',
    role: 'Guardian of Elarion',
    region: 'Elarion',
    x: 64,
    z: 8,
    color: '#34D399',
    greeting:
      'The ancient spirit-trees whisper of corruption near the eastern glade. The Sylvan Colossus stirs in restless fury.',
    choices: [
      {
        label: 'Accept Quest: Echoes of the Emerald Glade',
        reply: 'Defeat the corrupted forest sentinels and calm the Sylvan Colossus deeper in Elarion.',
        unlockQuestId: 'q_elarion_side',
      },
      {
        label: 'Bless our blades with Wind.',
        reply: 'Let the forest breeze guide your strikes and mend your wounds.',
        healParty: true,
      },
    ],
  },
  {
    id: 'npc_frostveil_freya',
    name: 'Sentinel Freya',
    role: 'Frostveil Shieldmaiden',
    region: 'Frostveil',
    x: 42,
    z: 68,
    color: '#22D3EE',
    greeting:
      'Beware the frozen ridge ahead. The Glacial Leviathan has frozen the resonance crystal beneath its icy carapace.',
    choices: [
      {
        label: 'How do we break its frost armor?',
        reply: 'Combine swift elemental bursts or rally allies in co-op—even ancient ice yields to coordinated strikes.',
      },
      {
        label: 'Warm up by the frost-brazier (Heal)',
        reply: 'Take heart. The aurora shines kindly upon brave travelers.',
        healParty: true,
      },
    ],
  },
  {
    id: 'npc_solmara_kaelen',
    name: 'Vizier Kaelen',
    role: 'Sun-Scholar of Solmara',
    region: 'Solmara',
    x: -44,
    z: 68,
    color: '#F97316',
    greeting:
      'The golden dunes hide relics of the First Dynasty, but the Solaris Sphinx guards the sun-altar.',
    choices: [
      {
        label: 'Accept Quest: Relics of the Golden Dunes',
        reply: 'Seek the ancient gilded chests scattered across Solmara and defeat the Solaris Sphinx.',
        unlockQuestId: 'q_solmara_side',
      },
      {
        label: 'Drink from the Oasis flask (Heal)',
        reply: 'Refreshed and ready for the desert heat.',
        healParty: true,
      },
    ],
  },
  {
    id: 'npc_aetheris_archon',
    name: 'Archon Seraph',
    role: 'Sky-Citadel Steward',
    region: 'Aetheris',
    x: -66,
    z: 6,
    color: '#FBBF24',
    greeting:
      'Up here among the wind bridges, the Celestial Arch-Automaton tests all who seek the forgotten truth of Aetheria.',
    choices: [
      {
        label: 'What caused the Shattering?',
        reply: 'Seven celestial cores overloaded during the Dawn Convergence. Defeating the six realm bosses awakens their echoes.',
      },
    ],
  },
  {
    id: 'npc_thalassia_marina',
    name: 'Tideweaver Marina',
    role: 'Coral Sanctuary Priestess',
    region: 'Thalassia',
    x: -42,
    z: -68,
    color: '#38BDF8',
    greeting:
      'Listen closely to the waves of Thalassia. Something colossal slumbers past the shallow coral reef.',
    choices: [
      {
        label: 'Channel Tidal Healing',
        reply: 'Let the clear sea wash away your fatigue.',
        healParty: true,
      },
    ],
  },
  {
    id: 'npc_nocthyr_vesper',
    name: 'Chronicler Vesper',
    role: 'Obsidian Sage',
    region: 'Nocthyr',
    x: 42,
    z: -68,
    color: '#C084FC',
    greeting:
      'The Eclipse Sovereign awaits inside the obsidian monolith ring. Only true masters of the elements survive its twilight storm.',
    choices: [
      {
        label: 'Accept Hidden Quest: Crown of the Eclipse',
        reply: 'Strike down the Eclipse Sovereign in Nocthyr and claim the Astral Crown.',
        unlockQuestId: 'q_nocthyr_hidden',
      },
    ],
  },
];

export const TREASURE_CHESTS: TreasureChestDef[] = [
  { id: 'chest_elarion_1', region: 'Elarion', x: 92, z: -22, tier: 'Standard', rewardShards: 40, rewardItem: 'Emerald Dew Elixir' },
  { id: 'chest_elarion_2', region: 'Elarion', x: 162, z: 24, tier: 'Precious', rewardShards: 85, rewardItem: 'Verdant Resonance Crest' },
  { id: 'chest_frostveil_1', region: 'Frostveil', x: 84, z: 92, tier: 'Precious', rewardShards: 90, rewardItem: 'Glacial Sapphire Shard' },
  { id: 'chest_solmara_1', region: 'Solmara', x: -88, z: 94, tier: 'Precious', rewardShards: 95, rewardItem: 'Sunfire Amber Relic' },
  { id: 'chest_aetheris_1', region: 'Aetheris', x: -165, z: -18, tier: 'Celestial', rewardShards: 150, rewardItem: 'Skybound Astrolabe' },
  { id: 'chest_thalassia_1', region: 'Thalassia', x: -86, z: -88, tier: 'Precious', rewardShards: 90, rewardItem: 'Tidal Pearl Talisman' },
  { id: 'chest_nocthyr_1', region: 'Nocthyr', x: 96, z: -92, tier: 'Celestial', rewardShards: 160, rewardItem: 'Eclipse Crown Fragment' },
];

export const INITIAL_QUESTS: QuestDef[] = [
  {
    id: 'q_main_awakening',
    title: 'Chapter I: Awakening of the Spire',
    category: 'Main',
    region: 'Sanctuary',
    giver: 'Archivist Lyra',
    summary: 'Venture into Elarion, quell the corrupted forest creatures, and defeat the Sylvan Colossus to rekindle the first Elemental Echo.',
    rewardExp: 350,
    rewardShards: 120,
    rewardItemName: 'Starlight Crest',
    objectives: [
      { id: 'obj_visit_elarion', text: 'Enter Elarion (Emerald Forest)', targetType: 'visit', targetId: 'Elarion', required: 1, current: 0 },
      { id: 'obj_kill_elarion', text: 'Defeat Elarion Enemies', targetType: 'kill', targetId: 'Elarion', required: 3, current: 0 },
      { id: 'obj_boss_elarion', text: 'Defeat the Sylvan Colossus', targetType: 'boss', targetId: 'boss_elarion', required: 1, current: 0 },
    ],
    completed: false,
  },
  {
    id: 'q_main_six_realms',
    title: 'Chapter II: Echoes Across the Realms',
    category: 'Main',
    region: 'Frostveil',
    giver: 'Archivist Lyra',
    summary: 'Journey across Frostveil, Solmara, and Thalassia to uncover ancient treasures and shatter the silence of the fallen pillars.',
    rewardExp: 600,
    rewardShards: 220,
    rewardItemName: 'Celestial Resonance Core',
    objectives: [
      { id: 'obj_visit_frost', text: 'Explore Frostveil', targetType: 'visit', targetId: 'Frostveil', required: 1, current: 0 },
      { id: 'obj_visit_solmara', text: 'Explore Solmara', targetType: 'visit', targetId: 'Solmara', required: 1, current: 0 },
      { id: 'obj_open_chests', text: 'Open Ancient Treasure Chests', targetType: 'chest', targetId: 'any', required: 2, current: 0 },
    ],
    completed: false,
  },
  {
    id: 'q_coop_raid',
    title: 'Co-op Mission: Guardians of Eternity',
    category: 'Multiplayer',
    region: 'Aetheris',
    giver: 'Party Board',
    summary: 'Unite with allies (solo or in 2–4 player online co-op) and vanquish any 2 World Bosses across the six kingdoms.',
    rewardExp: 900,
    rewardShards: 350,
    rewardItemName: 'Astral Sovereign Blade',
    objectives: [
      { id: 'obj_boss_any', text: 'Defeat World Bosses', targetType: 'boss', targetId: 'any', required: 2, current: 0 },
    ],
    completed: false,
  },
  {
    id: 'q_elarion_side',
    title: 'Echoes of the Emerald Glade',
    category: 'Side',
    region: 'Elarion',
    giver: 'Sylva, Verdant Warden',
    summary: 'Clear wandering corrupted guardians from Elarion and open a hidden woodland chest.',
    rewardExp: 250,
    rewardShards: 80,
    objectives: [
      { id: 'obj_side_kill', text: 'Defeat Forest Enemies', targetType: 'kill', targetId: 'Elarion', required: 4, current: 0 },
      { id: 'obj_side_chest', text: 'Open a Treasure Chest', targetType: 'chest', targetId: 'any', required: 1, current: 0 },
    ],
    completed: false,
  },
  {
    id: 'q_solmara_side',
    title: 'Relics of the Golden Dunes',
    category: 'Side',
    region: 'Solmara',
    giver: 'Vizier Kaelen',
    summary: 'Vanquish the Solaris Sphinx atop the desert altar.',
    rewardExp: 480,
    rewardShards: 180,
    objectives: [
      { id: 'obj_boss_solmara', text: 'Defeat the Solaris Sphinx', targetType: 'boss', targetId: 'boss_solmara', required: 1, current: 0 },
    ],
    completed: false,
  },
  {
    id: 'q_nocthyr_hidden',
    title: 'Crown of the Eclipse',
    category: 'Hidden',
    region: 'Nocthyr',
    giver: 'Chronicler Vesper',
    summary: 'Challenge the Eclipse Sovereign in the obsidian depths of Nocthyr.',
    rewardExp: 850,
    rewardShards: 300,
    rewardItemName: 'Eclipse Crown Fragment',
    objectives: [
      { id: 'obj_boss_nocthyr', text: 'Defeat the Eclipse Sovereign', targetType: 'boss', targetId: 'boss_nocthyr', required: 1, current: 0 },
    ],
    completed: false,
  },
];

export const INITIAL_INVENTORY: InventoryItem[] = [
  {
    id: 'item_luminara',
    name: 'Starlight Resonance Blade',
    category: 'Weapon',
    rarity: 'Celestial',
    description: 'Forged from fallen star-metal. Amplifies elemental skill damage and critical strikes.',
    quantity: 1,
    atkStat: 35,
    equippedBy: 'aeliana',
  },
  {
    id: 'item_feather_relic',
    name: 'Aetheris Windcrest',
    category: 'Relic',
    rarity: 'Epic',
    description: 'An ancient sky-citadel medallion humming with gale resonance.',
    quantity: 1,
    hpStat: 220,
    atkStat: 14,
  },
  {
    id: 'item_nectar',
    name: 'Celestial Nectar',
    category: 'Consumable',
    rarity: 'Rare',
    description: 'Restores 450 HP instantly during exploration or boss encounters.',
    quantity: 5,
    healAmount: 450,
  },
  {
    id: 'item_dew',
    name: 'Emerald Dew Elixir',
    category: 'Consumable',
    rarity: 'Common',
    description: 'Fresh woodland tonic that restores 250 HP.',
    quantity: 6,
    healAmount: 250,
  },
];

export const MOCK_FRIENDS: FriendEntry[] = [
  { id: 'f_aria', name: 'Aria_Starfall', status: 'Online', characterId: 'seraphine', level: 18 },
  { id: 'f_kael', name: 'KaelVanguard', status: 'Exploring Elarion', characterId: 'kaelith', level: 21 },
  { id: 'f_lyra', name: 'MistralWind', status: 'In Lobby', characterId: 'zephyrus', level: 15 },
];
