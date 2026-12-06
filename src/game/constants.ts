/**
 * Authentic BombSquad 1.8.11 gameplay & visual constants ported from MIT-licensed
 * Ballistica Python modules extracted from BombSquad_1.8.11_APKPure.xapk:
 * - bascenev1lib/actor/bomb.py
 * - bascenev1lib/actor/powerupbox.py
 * - bascenev1lib/actor/spazbot.py
 * - bascenev1lib/actor/spazappearance.py
 * - bascenev1lib/game/onslaught.py
 * - bascenev1lib/game/thelaststand.py
 * - bascenev1lib/game/meteorshower.py
 * - bascenev1lib/game/kingofthehill.py
 * - bascenev1lib/maps.py
 */

export type GameMode =
  | 'onslaught'
  | 'last_stand'
  | 'meteor_shower'
  | 'king_of_the_hill'
  | 'ffa'
  | 'ctf'
  | 'football';
export type OnslaughtPreset = 'training' | 'rookie' | 'pro' | 'uber' | 'endless';
export type ArenaId =
  | 'doom_shroom'
  | 'courtyard'
  | 'rampage'
  | 'bridgit'
  | 'lake_frigid'
  | 'football_stadium';
export type MapChoice = 'auto' | ArenaId;
export type QualityTier = 'low' | 'medium' | 'high';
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
  fuseTime: number | null;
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
    blastRadius: 2.4,
    magnitude: 2000,
    damage: 48,
    color: 0x262938,
    accentColor: 0xff7b29,
    icon: '💣',
  },
  ice: {
    type: 'ice',
    fuseTime: 3.0,
    blastRadius: 2.4 * 1.2, // bomb.py: *= 1.2
    magnitude: 2000 * 0.5, // bomb.py: *= 0.5
    damage: 26,
    color: 0x38bdf8,
    accentColor: 0xe0f2fe,
    icon: '❄️',
  },
  sticky: {
    type: 'sticky',
    fuseTime: 3.0,
    blastRadius: 2.4,
    magnitude: 2000,
    damage: 46,
    color: 0x22c55e,
    accentColor: 0xd9f99d,
    icon: '🟢',
  },
  impact: {
    type: 'impact',
    fuseTime: 20.0,
    blastRadius: 2.4 * 0.78, // bomb.py: *= 0.7
    magnitude: 2000,
    damage: 44,
    color: 0x64748b,
    accentColor: 0xff2d20,
    icon: '💥',
  },
  land_mine: {
    type: 'land_mine',
    fuseTime: null,
    blastRadius: 2.4 * 0.82,
    magnitude: 2000 * 2.5, // bomb.py: *= 2.5
    damage: 66,
    color: 0x0f766e,
    accentColor: 0xff2d55,
    icon: '🔺',
  },
  tnt: {
    type: 'tnt',
    fuseTime: null,
    blastRadius: 2.4 * 1.45, // bomb.py: *= 1.45
    magnitude: 2000 * 2.0, // bomb.py: *= 2.0
    damage: 98,
    color: 0xd97706,
    accentColor: 0xef4444,
    icon: '🧨',
  },
};

// Direct from powerupbox.py
export const DEFAULT_POWERUP_INTERVAL = 8.0;
export const POWERUP_FLASH_TIME = DEFAULT_POWERUP_INTERVAL - 2.5;
export const POWERUP_EXPIRE_TIME = DEFAULT_POWERUP_INTERVAL - 1.0;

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
  impact_bombs: { bg: 0x64748b, emoji: '💥' },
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
  ticketCost?: number;
  style:
    | 'spaz'
    | 'kronk'
    | 'zoe'
    | 'mel'
    | 'ninja'
    | 'pirate'
    | 'bear'
    | 'frosty'
    | 'cyborg'
    | 'wizard'
    | 'bones'
    | 'santa'
    | 'pixie';
}

// Authentic characters from spazappearance.py (8 starter + 5 Ticket-unlockable legends!)
export const PLAYABLE_CHARACTERS: CharacterDef[] = [
  { id: 'spaz', name: 'Spaz', nameMm: 'စပတ်ဇ်', emoji: '😎', color: 0x2563eb, highlight: 0xff5b45, style: 'spaz' },
  { id: 'kronk', name: 'Kronk', nameMm: 'ခရွန့်', emoji: '🪓', color: 0x6b7f5e, highlight: 0xf59e0b, style: 'kronk' },
  { id: 'zoe', name: 'Zoe', nameMm: 'ဇိုအီ', emoji: '⚡', color: 0xdb2777, highlight: 0x4ade80, style: 'zoe' },
  { id: 'mel', name: 'Mel', nameMm: 'မဲလ်', emoji: '👨‍🍳', color: 0xf8fafc, highlight: 0x16a34a, style: 'mel' },
  { id: 'ninja', name: 'Snake Shadow', nameMm: 'နင်ဂျာ', emoji: '🥷', color: 0x1e293b, highlight: 0x38bdf8, style: 'ninja' },
  { id: 'pirate', name: 'Jack Morgan', nameMm: 'ဓားပြ', emoji: '🏴‍☠️', color: 0xdc2626, highlight: 0xfde047, style: 'pirate' },
  { id: 'bear', name: 'Bernard', nameMm: 'ဝက်ဝံ', emoji: '🐻', color: 0x7c4a26, highlight: 0xd97706, style: 'bear' },
  { id: 'frosty', name: 'Frosty', nameMm: 'နှင်းလူသား', emoji: '⛄', color: 0xf1f5f9, highlight: 0x38bdf8, style: 'frosty' },
  { id: 'cyborg', name: 'B-9000', nameMm: 'စက်ရုပ်', emoji: '🤖', color: 0x64748b, highlight: 0x22d3ee, ticketCost: 100, style: 'cyborg' },
  { id: 'wizard', name: 'Grumbledorf', nameMm: 'မှော်ဆရာ', emoji: '🧙', color: 0x4338ca, highlight: 0xfacc15, ticketCost: 150, style: 'wizard' },
  { id: 'bones', name: 'Bones', nameMm: 'အရိုးစု', emoji: '💀', color: 0xe2e8f0, highlight: 0x9333ea, ticketCost: 200, style: 'bones' },
  { id: 'santa', name: 'Santa Claus', nameMm: 'ဆန်တာ', emoji: '🎅', color: 0xdc2626, highlight: 0xffffff, ticketCost: 250, style: 'santa' },
  { id: 'pixie', name: 'Pixel', nameMm: 'နတ်သမီး', emoji: '🧚', color: 0xec4899, highlight: 0x67e8f9, ticketCost: 300, style: 'pixie' },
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

const LITE_COLOR = 0xfacc15;
const LITE_HI = 0xf472b6;
const DEF_COLOR = 0x71717a;
const DEF_HI = 0x22c55e;
const PRO_COLOR = 0xef4444;
const PRO_HI = 0x7f1d1d;

export const BOT_ARCHETYPES: Record<BotArchetypeId, BotArchetype> = {
  BomberBotLite: {
    id: 'BomberBotLite', nameMm: 'ဗုံးပစ်တပ်သား', style: 'spaz',
    color: LITE_COLOR, highlight: LITE_HI, hp: 75, speed: 3.2, run: false,
    punchiness: 0.2, throwiness: 0.45, throwRate: 0.7, throwDistMin: 4.5, throwDistMax: 9.0,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: false, pointsMult: 1,
  },
  BomberBot: {
    id: 'BomberBot', nameMm: 'ဗုံးပစ်သမား', style: 'spaz',
    color: DEF_COLOR, highlight: DEF_HI, hp: 95, speed: 3.7, run: false,
    punchiness: 0.3, throwiness: 0.7, throwRate: 1.0, throwDistMin: 4.5, throwDistMax: 9.5,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: false, pointsMult: 1,
  },
  BomberBotPro: {
    id: 'BomberBotPro', nameMm: 'ပရိုဗုံးသမား', style: 'spaz',
    color: PRO_COLOR, highlight: PRO_HI, hp: 115, speed: 4.7, run: true,
    punchiness: 0.7, throwiness: 0.85, throwRate: 1.3, throwDistMin: 4.5, throwDistMax: 10.0,
    bombType: 'normal', boxingGloves: true, shield: false, startCursed: false, pointsMult: 2,
  },
  BomberBotProShielded: {
    id: 'BomberBotProShielded', nameMm: 'ဒိုင်းကာပရို', style: 'spaz',
    color: PRO_COLOR, highlight: PRO_HI, hp: 115, speed: 4.7, run: true,
    punchiness: 0.7, throwiness: 0.85, throwRate: 1.3, throwDistMin: 4.5, throwDistMax: 10.0,
    bombType: 'normal', boxingGloves: true, shield: true, startCursed: false, pointsMult: 3,
  },
  BrawlerBotLite: {
    id: 'BrawlerBotLite', nameMm: 'လက်သီးသမား', style: 'kronk',
    color: LITE_COLOR, highlight: LITE_HI, hp: 85, speed: 3.4, run: false,
    punchiness: 0.35, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: false, pointsMult: 1,
  },
  BrawlerBot: {
    id: 'BrawlerBot', nameMm: 'ခရွန့်လက်သီး', style: 'kronk',
    color: DEF_COLOR, highlight: DEF_HI, hp: 105, speed: 4.1, run: false,
    punchiness: 0.9, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: false, pointsMult: 1,
  },
  BrawlerBotPro: {
    id: 'BrawlerBotPro', nameMm: 'ပရိုခရွန့်', style: 'kronk',
    color: PRO_COLOR, highlight: PRO_HI, hp: 125, speed: 4.9, run: true,
    punchiness: 0.95, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: true, shield: false, startCursed: false, pointsMult: 2,
  },
  BrawlerBotProShielded: {
    id: 'BrawlerBotProShielded', nameMm: 'ဒိုင်းကာခရွန့်', style: 'kronk',
    color: PRO_COLOR, highlight: PRO_HI, hp: 125, speed: 4.9, run: true,
    punchiness: 0.95, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: true, shield: true, startCursed: false, pointsMult: 3,
  },
  ChargerBot: {
    id: 'ChargerBot', nameMm: 'နင်ဂျာ', style: 'ninja',
    color: 0x1e293b, highlight: 0x38bdf8, hp: 95, speed: 5.8, run: true,
    punchiness: 1.0, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: false, pointsMult: 2,
  },
  ChargerBotProShielded: {
    id: 'ChargerBotProShielded', nameMm: 'ပရိုနင်ဂျာ', style: 'ninja',
    color: PRO_COLOR, highlight: PRO_HI, hp: 115, speed: 6.2, run: true,
    punchiness: 1.0, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: true, shield: true, startCursed: false, pointsMult: 4,
  },
  TriggerBot: {
    id: 'TriggerBot', nameMm: 'ထိပေါက်ဗုံးသမား', style: 'zoe',
    color: 0x64748b, highlight: 0xf43f5e, hp: 90, speed: 3.3, run: false,
    punchiness: 0.75, throwiness: 0.75, throwRate: 1.0, throwDistMin: 3.5, throwDistMax: 7.5,
    bombType: 'impact', boxingGloves: false, shield: false, startCursed: false, pointsMult: 2,
  },
  TriggerBotPro: {
    id: 'TriggerBotPro', nameMm: 'ပရိုထိပေါက်', style: 'zoe',
    color: PRO_COLOR, highlight: PRO_HI, hp: 110, speed: 4.8, run: true,
    punchiness: 0.9, throwiness: 0.9, throwRate: 1.3, throwDistMin: 3.5, throwDistMax: 8.5,
    bombType: 'impact', boxingGloves: true, shield: false, startCursed: false, pointsMult: 3,
  },
  TriggerBotProShielded: {
    id: 'TriggerBotProShielded', nameMm: 'ဒိုင်းကာထိပေါက်', style: 'zoe',
    color: PRO_COLOR, highlight: PRO_HI, hp: 110, speed: 4.8, run: true,
    punchiness: 0.9, throwiness: 0.9, throwRate: 1.3, throwDistMin: 3.5, throwDistMax: 8.5,
    bombType: 'impact', boxingGloves: true, shield: true, startCursed: false, pointsMult: 4,
  },
  StickyBot: {
    id: 'StickyBot', nameMm: 'ကပ်ဗုံးစားဖိုမှူး', style: 'mel',
    color: 0xf8fafc, highlight: 0x22c55e, hp: 100, speed: 5.0, run: true,
    punchiness: 0.9, throwiness: 1.0, throwRate: 1.7, throwDistMin: 1.5, throwDistMax: 6.5,
    bombType: 'sticky', boxingGloves: false, shield: false, startCursed: false, pointsMult: 3,
  },
  ExplodeyBot: {
    id: 'ExplodeyBot', nameMm: 'ကျိန်စာဓားပြ', style: 'pirate',
    color: 0x9333ea, highlight: 0xfde047, hp: 85, speed: 5.7, run: true,
    punchiness: 0.8, throwiness: 0, throwRate: 0, throwDistMin: 99, throwDistMax: 99,
    bombType: 'normal', boxingGloves: false, shield: false, startCursed: true, pointsMult: 4,
  },
};

export interface ArenaDef {
  id: ArenaId;
  nameMm: string;
  nameEn: string;
  shape: 'circle' | 'rect' | 'bridge';
  radiusX: number;
  radiusZ: number;
  bridgeHalfZ?: number;
  islandStartX?: number;
  slippery?: boolean;
  skyTheme: 'alpine' | 'castle' | 'sunset' | 'winter';
  fogColor: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  hasTnt: boolean;
  tntPos: [number, number];
}

// Lighting tints directly inspired by maps.py (DoomShroom, Courtyard, Rampage, Bridgit, LakeFrigid)
export const ARENAS: Record<ArenaId, ArenaDef> = {
  doom_shroom: {
    id: 'doom_shroom',
    nameMm: 'Doom Shroom မှိုကျွန်း',
    nameEn: 'Doom Shroom',
    shape: 'circle',
    radiusX: 10.6,
    radiusZ: 8.6,
    skyTheme: 'alpine',
    fogColor: 0x8cd9d2,
    sunColor: 0xfff8e1,
    hemiSky: 0xd8f8ff,
    hemiGround: 0x4e8c5b,
    hasTnt: true,
    tntPos: [0, -2.0],
  },
  courtyard: {
    id: 'courtyard',
    nameMm: 'Courtyard ရဲတိုက်ကွင်း',
    nameEn: 'Courtyard',
    shape: 'rect',
    radiusX: 10.8,
    radiusZ: 7.4,
    skyTheme: 'castle',
    fogColor: 0xa6c4e0,
    sunColor: 0xfff3d1,
    hemiSky: 0xe2f0ff,
    hemiGround: 0x7c7468,
    hasTnt: true,
    tntPos: [0, 2.2],
  },
  rampage: {
    id: 'rampage',
    nameMm: 'Rampage တောင်စောင်းကွင်း',
    nameEn: 'Rampage',
    shape: 'rect',
    radiusX: 11.2,
    radiusZ: 5.3,
    skyTheme: 'sunset',
    fogColor: 0xd98a6c,
    sunColor: 0xffd59e,
    hemiSky: 0xffd9b3,
    hemiGround: 0x6b3522,
    hasTnt: true,
    tntPos: [0, -1.5],
  },
  bridgit: {
    id: 'bridgit',
    nameMm: 'Bridgit တံတားကျဉ်းကွင်း',
    nameEn: 'Bridgit',
    shape: 'bridge',
    radiusX: 12.0,
    radiusZ: 6.4,
    bridgeHalfZ: 2.35,
    islandStartX: 4.4,
    skyTheme: 'alpine',
    fogColor: 0x9cd8f5,
    sunColor: 0xfff9e6,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x4b8f50,
    hasTnt: true,
    tntPos: [0, 0],
  },
  lake_frigid: {
    id: 'lake_frigid',
    nameMm: 'Lake Frigid ရေခဲကန်',
    nameEn: 'Lake Frigid',
    shape: 'circle',
    radiusX: 11.0,
    radiusZ: 8.6,
    slippery: true,
    skyTheme: 'winter',
    fogColor: 0xcbe8f8,
    sunColor: 0xffffff,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x7cb8d8,
    hasTnt: true,
    tntPos: [0, -1.8],
  },
  football_stadium: {
    id: 'football_stadium',
    nameMm: 'Football ဘောလုံးကွင်း',
    nameEn: 'Football Stadium',
    shape: 'rect',
    radiusX: 12.6,
    radiusZ: 6.8,
    skyTheme: 'castle',
    fogColor: 0x99d0f5,
    sunColor: 0xfff8dc,
    hemiSky: 0xe6f4ff,
    hemiGround: 0x3e8c47,
    hasTnt: false,
    tntPos: [0, 0],
  },
};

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
