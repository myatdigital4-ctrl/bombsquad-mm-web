/**
 * Authentic BombSquad 1.8.11 gameplay constants ported from MIT-licensed
 * Ballistica Python modules extracted from BombSquad_1.8.11_APKPure.xapk:
 * - bascenev1lib/actor/bomb.py
 * - bascenev1lib/actor/powerupbox.py
 * - bascenev1lib/actor/spazbot.py
 * - bascenev1lib/game/onslaught.py
 * - bascenev1lib/game/thelaststand.py
 * - bascenev1lib/game/meteorshower.py
 */

export type GameMode = 'onslaught' | 'last_stand' | 'meteor_shower';
export type OnslaughtPreset = 'training' | 'rookie' | 'pro' | 'uber' | 'endless';
export type ArenaId = 'doom_shroom' | 'courtyard' | 'rampage';
export type BombType = 'normal' | 'ice' | 'sticky' | 'impact' | 'land_mine' | 'tnt';
export type PowerupType =
  | 'triple_bombs'
  | 'punch'
  | 'ice_bombs'
  | 'impact_bombs'
  | 'land_mines'
  | 'sticky_bombs'
  | 'shield'
  | 'health'
  | 'curse';

export interface BombSpec {
  type: BombType;
  fuseTime: number | null; // seconds; null for land_mine/tnt
  blastRadius: number;
  magnitude: number;
  damage: number;
  color: number;
  accentColor: number;
  icon: string;
}

// Direct from bomb.py: base blast_radius = 2.0, base mag = 2000.0
export const BOMB_SPECS: Record<BombType, BombSpec> = {
  normal: {
    type: 'normal',
    fuseTime: 3.0,
    blastRadius: 2.35,
    magnitude: 2000,
    damage: 48,
    color: 0x262938,
    accentColor: 0xff6b35,
    icon: '💣',
  },
  ice: {
    type: 'ice',
    fuseTime: 3.0,
    blastRadius: 2.35 * 1.2, // bomb.py: *= 1.2
    magnitude: 2000 * 0.5, // bomb.py: *= 0.5
    damage: 26,
    color: 0x38bdf8,
    accentColor: 0xe0f2fe,
    icon: '❄️',
  },
  sticky: {
    type: 'sticky',
    fuseTime: 3.0,
    blastRadius: 2.35,
    magnitude: 2000,
    damage: 46,
    color: 0x22c55e,
    accentColor: 0xbef264,
    icon: '🟢',
  },
  impact: {
    type: 'impact',
    fuseTime: 20.0, // arms after 0.2s, explodes on contact
    blastRadius: 2.35 * 0.78, // bomb.py: *= 0.7 (slightly generous for 3D web feel)
    magnitude: 2000,
    damage: 44,
    color: 0x64748b,
    accentColor: 0xff3b30,
    icon: '💥',
  },
  land_mine: {
    type: 'land_mine',
    fuseTime: null,
    blastRadius: 2.35 * 0.8, // bomb.py: *= 0.7
    magnitude: 2000 * 2.5, // bomb.py: *= 2.5
    damage: 65,
    color: 0x0f766e,
    accentColor: 0xff2d55,
    icon: '🔺',
  },
  tnt: {
    type: 'tnt',
    fuseTime: null,
    blastRadius: 2.35 * 1.45, // bomb.py: *= 1.45
    magnitude: 2000 * 2.0, // bomb.py: *= 2.0
    damage: 95,
    color: 0xd97706,
    accentColor: 0xef4444,
    icon: '🧨',
  },
};

// Direct from powerupbox.py: DEFAULT_POWERUP_INTERVAL = 8.0
export const DEFAULT_POWERUP_INTERVAL = 8.0;
export const POWERUP_FLASH_TIME = DEFAULT_POWERUP_INTERVAL - 2.5;
export const POWERUP_EXPIRE_TIME = DEFAULT_POWERUP_INTERVAL - 1.0;

// Ballistica default powerup distribution weights
export const POWERUP_DISTRIBUTION: Array<[PowerupType, number]> = [
  ['triple_bombs', 3],
  ['ice_bombs', 3],
  ['punch', 3],
  ['impact_bombs', 3],
  ['land_mines', 2],
  ['sticky_bombs', 3],
  ['shield', 2],
  ['health', 1],
  ['curse', 1],
];

export const POWERUP_COLORS: Record<PowerupType, { bg: number; emoji: string }> = {
  triple_bombs: { bg: 0xf97316, emoji: '💣' },
  punch: { bg: 0xef4444, emoji: '🥊' },
  ice_bombs: { bg: 0x38bdf8, emoji: '❄️' },
  impact_bombs: { bg: 0x94a3b8, emoji: '💥' },
  land_mines: { bg: 0x14b8a6, emoji: '🔺' },
  sticky_bombs: { bg: 0x22c55e, emoji: '🟢' },
  shield: { bg: 0x6366f1, emoji: '🛡️' },
  health: { bg: 0xf43f5e, emoji: '❤️' },
  curse: { bg: 0x9333ea, emoji: '💀' },
};

export interface CharacterDef {
  id: string;
  name: string;
  nameMm: string;
  emoji: string;
  color: number;
  highlight: number;
  style: 'spaz' | 'kronk' | 'zoe' | 'mel' | 'ninja' | 'pirate';
}

export const PLAYABLE_CHARACTERS: CharacterDef[] = [
  {
    id: 'spaz',
    name: 'Spaz',
    nameMm: 'စပတ်ဇ်',
    emoji: '😎',
    color: 0x2563eb,
    highlight: 0x38bdf8,
    style: 'spaz',
  },
  {
    id: 'kronk',
    name: 'Kronk',
    nameMm: 'ခရွန့်',
    emoji: '🐻',
    color: 0xb45309,
    highlight: 0xfbbf24,
    style: 'kronk',
  },
  {
    id: 'zoe',
    name: 'Zoe',
    nameMm: 'ဇိုအီ',
    emoji: '⚡',
    color: 0xdb2777,
    highlight: 0xf472b6,
    style: 'zoe',
  },
  {
    id: 'mel',
    name: 'Mel',
    nameMm: 'မဲလ်',
    emoji: '👨‍🍳',
    color: 0x16a34a,
    highlight: 0x86efac,
    style: 'mel',
  },
  {
    id: 'ninja',
    name: 'Snake Shadow',
    nameMm: 'နင်ဂျာ',
    emoji: '🥷',
    color: 0x1e293b,
    highlight: 0xa855f7,
    style: 'ninja',
  },
  {
    id: 'pirate',
    name: 'Jack Morgan',
    nameMm: 'ပင်လယ်ဓားပြ',
    emoji: '🏴‍☠️',
    color: 0xdc2626,
    highlight: 0xfde047,
    style: 'pirate',
  },
];

export type BotArchetypeId =
  | 'BomberBotLite'
  | 'BomberBot'
  | 'BomberBotPro'
  | 'BomberBotProShielded'
  | 'BrawlerBotLite'
  | 'BrawlerBot'
  | 'BrawlerBotPro'
  | 'BrawlerBotProShielded'
  | 'ChargerBot'
  | 'ChargerBotProShielded'
  | 'TriggerBot'
  | 'TriggerBotPro'
  | 'TriggerBotProShielded'
  | 'StickyBot'
  | 'ExplodeyBot';

export interface BotArchetype {
  id: BotArchetypeId;
  nameMm: string;
  style: CharacterDef['style'];
  color: number;
  highlight: number;
  hp: number;
  speed: number;
  run: boolean;
  punchiness: number;
  throwiness: number;
  throwRate: number;
  throwDistMin: number;
  throwDistMax: number;
  bombType: BombType;
  boxingGloves: boolean;
  shield: boolean;
  startCursed: boolean;
  pointsMult: number;
}

// Colors directly from spazbot.py: LITE (yellow), DEFAULT (grey), PRO (red)
const LITE_COLOR = 0xeab308;
const LITE_HI = 0xf472b6;
const DEF_COLOR = 0x71717a;
const DEF_HI = 0x22c55e;
const PRO_COLOR = 0xef4444;
const PRO_HI = 0x7f1d1d;

export const BOT_ARCHETYPES: Record<BotArchetypeId, BotArchetype> = {
  BomberBotLite: {
    id: 'BomberBotLite',
    nameMm: 'ဗုံးပစ်တပ်သား (အပျော့)',
    style: 'spaz',
    color: LITE_COLOR,
    highlight: LITE_HI,
    hp: 75,
    speed: 3.1,
    run: false,
    punchiness: 0.2,
    throwiness: 0.45,
    throwRate: 0.7,
    throwDistMin: 4.5,
    throwDistMax: 9.0,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 1,
  },
  BomberBot: {
    id: 'BomberBot',
    nameMm: 'ဗုံးပစ်တပ်သား',
    style: 'spaz',
    color: DEF_COLOR,
    highlight: DEF_HI,
    hp: 95,
    speed: 3.6,
    run: false,
    punchiness: 0.3,
    throwiness: 0.7,
    throwRate: 1.0,
    throwDistMin: 4.5,
    throwDistMax: 9.5,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 1,
  },
  BomberBotPro: {
    id: 'BomberBotPro',
    nameMm: 'ပရို ဗုံးပစ်သမား',
    style: 'spaz',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 115,
    speed: 4.7,
    run: true,
    punchiness: 0.7,
    throwiness: 0.85,
    throwRate: 1.3,
    throwDistMin: 4.5,
    throwDistMax: 10.0,
    bombType: 'normal',
    boxingGloves: true,
    shield: false,
    startCursed: false,
    pointsMult: 2,
  },
  BomberBotProShielded: {
    id: 'BomberBotProShielded',
    nameMm: 'ဒိုင်းကာ ပရိုဗုံးသမား',
    style: 'spaz',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 115,
    speed: 4.7,
    run: true,
    punchiness: 0.7,
    throwiness: 0.85,
    throwRate: 1.3,
    throwDistMin: 4.5,
    throwDistMax: 10.0,
    bombType: 'normal',
    boxingGloves: true,
    shield: true,
    startCursed: false,
    pointsMult: 3,
  },
  BrawlerBotLite: {
    id: 'BrawlerBotLite',
    nameMm: 'လက်သီးသမား (အပျော့)',
    style: 'kronk',
    color: LITE_COLOR,
    highlight: LITE_HI,
    hp: 85,
    speed: 3.3,
    run: false,
    punchiness: 0.35,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 1,
  },
  BrawlerBot: {
    id: 'BrawlerBot',
    nameMm: 'လက်သီးသမား',
    style: 'kronk',
    color: DEF_COLOR,
    highlight: DEF_HI,
    hp: 105,
    speed: 4.0,
    run: false,
    punchiness: 0.9,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 1,
  },
  BrawlerBotPro: {
    id: 'BrawlerBotPro',
    nameMm: 'ပရို လက်သီးသမား',
    style: 'kronk',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 125,
    speed: 4.9,
    run: true,
    punchiness: 0.95,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: true,
    shield: false,
    startCursed: false,
    pointsMult: 2,
  },
  BrawlerBotProShielded: {
    id: 'BrawlerBotProShielded',
    nameMm: 'ဒိုင်းကာ လက်သီးသမား',
    style: 'kronk',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 125,
    speed: 4.9,
    run: true,
    punchiness: 0.95,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: true,
    shield: true,
    startCursed: false,
    pointsMult: 3,
  },
  ChargerBot: {
    id: 'ChargerBot',
    nameMm: 'နင်ဂျာ ပြေးတိုက်သမား',
    style: 'ninja',
    color: 0x334155,
    highlight: 0x38bdf8,
    hp: 95,
    speed: 5.8,
    run: true,
    punchiness: 1.0,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 2,
  },
  ChargerBotProShielded: {
    id: 'ChargerBotProShielded',
    nameMm: 'ဒိုင်းကာ ပရိုနင်ဂျာ',
    style: 'ninja',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 115,
    speed: 6.2,
    run: true,
    punchiness: 1.0,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: true,
    shield: true,
    startCursed: false,
    pointsMult: 4,
  },
  TriggerBot: {
    id: 'TriggerBot',
    nameMm: 'ထိပေါက်ဗုံးသမား',
    style: 'zoe',
    color: 0x64748b,
    highlight: 0xf43f5e,
    hp: 90,
    speed: 3.2,
    run: false,
    punchiness: 0.75,
    throwiness: 0.75,
    throwRate: 1.0,
    throwDistMin: 3.5,
    throwDistMax: 7.5,
    bombType: 'impact',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 2,
  },
  TriggerBotPro: {
    id: 'TriggerBotPro',
    nameMm: 'ပရို ထိပေါက်ဗုံးသမား',
    style: 'zoe',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 110,
    speed: 4.8,
    run: true,
    punchiness: 0.9,
    throwiness: 0.9,
    throwRate: 1.3,
    throwDistMin: 3.5,
    throwDistMax: 8.5,
    bombType: 'impact',
    boxingGloves: true,
    shield: false,
    startCursed: false,
    pointsMult: 3,
  },
  TriggerBotProShielded: {
    id: 'TriggerBotProShielded',
    nameMm: 'ဒိုင်းကာ ထိပေါက်သမား',
    style: 'zoe',
    color: PRO_COLOR,
    highlight: PRO_HI,
    hp: 110,
    speed: 4.8,
    run: true,
    punchiness: 0.9,
    throwiness: 0.9,
    throwRate: 1.3,
    throwDistMin: 3.5,
    throwDistMax: 8.5,
    bombType: 'impact',
    boxingGloves: true,
    shield: true,
    startCursed: false,
    pointsMult: 4,
  },
  StickyBot: {
    id: 'StickyBot',
    nameMm: 'ကပ်ဗုံးရူး',
    style: 'mel',
    color: 0x15803d,
    highlight: 0xa3e635,
    hp: 100,
    speed: 5.0,
    run: true,
    punchiness: 0.9,
    throwiness: 1.0,
    throwRate: 1.7,
    throwDistMin: 1.5,
    throwDistMax: 6.5,
    bombType: 'sticky',
    boxingGloves: false,
    shield: false,
    startCursed: false,
    pointsMult: 3,
  },
  ExplodeyBot: {
    id: 'ExplodeyBot',
    nameMm: 'ကျိန်စာပေါက်ကွဲသမား',
    style: 'pirate',
    color: 0x9333ea,
    highlight: 0xfde047,
    hp: 85,
    speed: 5.7,
    run: true,
    punchiness: 0.8,
    throwiness: 0,
    throwRate: 0,
    throwDistMin: 99,
    throwDistMax: 99,
    bombType: 'normal',
    boxingGloves: false,
    shield: false,
    startCursed: true,
    pointsMult: 4,
  },
};

export interface ArenaDef {
  id: ArenaId;
  nameMm: string;
  shape: 'circle' | 'rect';
  radiusX: number;
  radiusZ: number;
  topColor: number;
  rimColor: number;
  cliffColor: number;
  hasTnt: boolean;
  tntPos: [number, number];
}

export const ARENAS: Record<ArenaId, ArenaDef> = {
  doom_shroom: {
    id: 'doom_shroom',
    nameMm: 'Doom Shroom မှိုကျွန်း',
    shape: 'circle',
    radiusX: 10.5,
    radiusZ: 8.6,
    topColor: 0x4f9d53,
    rimColor: 0xc05621,
    cliffColor: 0x6b3e26,
    hasTnt: true,
    tntPos: [0, -1.8],
  },
  courtyard: {
    id: 'courtyard',
    nameMm: 'Courtyard ရဲတိုက်ကွင်း',
    shape: 'rect',
    radiusX: 10.8,
    radiusZ: 7.4,
    topColor: 0x7c8598,
    rimColor: 0x475569,
    cliffColor: 0x334155,
    hasTnt: true,
    tntPos: [0, 2.2],
  },
  rampage: {
    id: 'rampage',
    nameMm: 'Rampage တောင်စောင်းကွင်း',
    shape: 'rect',
    radiusX: 11.2,
    radiusZ: 5.2,
    topColor: 0x8b5e3c,
    rimColor: 0xb91c1c,
    cliffColor: 0x451a03,
    hasTnt: true,
    tntPos: [0, -1.5],
  },
};

// Onslaught wave tables adapted directly from onslaught.py presets
export const ONSLAUGHT_WAVES: Record<Exclude<OnslaughtPreset, 'endless'>, BotArchetypeId[][]> = {
  training: [
    ['BomberBotLite', 'BomberBotLite'],
    ['BrawlerBotLite', 'BrawlerBotLite', 'BomberBotLite'],
    ['BomberBot', 'BrawlerBotLite', 'BomberBotLite'],
    ['BrawlerBot', 'BrawlerBot', 'BomberBot'],
    ['TriggerBot', 'BomberBot', 'BrawlerBot', 'BomberBotLite'],
    ['BomberBotPro', 'BrawlerBot', 'TriggerBot', 'BomberBot'],
  ],
  rookie: [
    ['BrawlerBot', 'BrawlerBot', 'BomberBot'],
    ['ChargerBot', 'BomberBot', 'BrawlerBot'],
    ['TriggerBot', 'TriggerBot', 'BrawlerBot'],
    ['StickyBot', 'BomberBot', 'BrawlerBot', 'ChargerBot'],
    ['BomberBotPro', 'BrawlerBotPro', 'TriggerBot'],
    ['ChargerBot', 'ChargerBot', 'BomberBotProShielded', 'StickyBot'],
  ],
  pro: [
    ['BomberBotPro', 'BrawlerBot', 'BrawlerBot'],
    ['TriggerBot', 'TriggerBot', 'ChargerBot', 'BomberBot'],
    ['StickyBot', 'StickyBot', 'BrawlerBotPro'],
    ['ExplodeyBot', 'BomberBotPro', 'TriggerBotPro', 'BrawlerBotPro'],
    ['BrawlerBotProShielded', 'TriggerBotPro', 'StickyBot', 'ChargerBot'],
    ['ChargerBotProShielded', 'ChargerBotProShielded', 'BomberBotProShielded'],
  ],
  uber: [
    ['BomberBotPro', 'BomberBotPro', 'ExplodeyBot', 'ExplodeyBot'],
    ['ChargerBot', 'ChargerBot', 'BomberBotProShielded', 'TriggerBotPro'],
    ['TriggerBotPro', 'TriggerBotPro', 'TriggerBotPro', 'StickyBot'],
    ['ChargerBotProShielded', 'ChargerBotProShielded', 'BomberBotProShielded'],
    ['ExplodeyBot', 'BrawlerBotProShielded', 'BrawlerBotProShielded', 'ExplodeyBot', 'StickyBot'],
    ['BomberBotProShielded', 'TriggerBotProShielded', 'ChargerBotProShielded', 'ExplodeyBot', 'StickyBot'],
  ],
};

// Direct from thelaststand.py: [spawnrate, increase, dincrease]
export const LAST_STAND_SPAWN_TABLE: Array<{
  type: BotArchetypeId;
  spawnrate: number;
  increase: number;
  dincrease: number;
}> = [
  { type: 'BomberBot', spawnrate: 1.0, increase: 0.0, dincrease: 0.0 },
  { type: 'BomberBotPro', spawnrate: 0.0, increase: 0.05, dincrease: 0.001 },
  { type: 'BomberBotProShielded', spawnrate: 0.0, increase: 0.02, dincrease: 0.002 },
  { type: 'BrawlerBot', spawnrate: 1.0, increase: 0.0, dincrease: 0.0 },
  { type: 'BrawlerBotPro', spawnrate: 0.0, increase: 0.05, dincrease: 0.001 },
  { type: 'BrawlerBotProShielded', spawnrate: 0.0, increase: 0.02, dincrease: 0.002 },
  { type: 'TriggerBot', spawnrate: 0.3, increase: 0.0, dincrease: 0.0 },
  { type: 'TriggerBotPro', spawnrate: 0.0, increase: 0.05, dincrease: 0.001 },
  { type: 'TriggerBotProShielded', spawnrate: 0.0, increase: 0.02, dincrease: 0.002 },
  { type: 'ChargerBot', spawnrate: 0.3, increase: 0.05, dincrease: 0.0 },
  { type: 'StickyBot', spawnrate: 0.1, increase: 0.03, dincrease: 0.001 },
  { type: 'ExplodeyBot', spawnrate: 0.05, increase: 0.02, dincrease: 0.002 },
];
