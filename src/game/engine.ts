import * as THREE from 'three';
import { sound } from './audio';
import {
  ARENAS,
  ArenaDef,
  ArenaId,
  BOMB_SPECS,
  BOT_ARCHETYPES,
  BotArchetype,
  BotArchetypeId,
  BombType,
  CharacterDef,
  DEFAULT_POWERUP_INTERVAL,
  GameMode,
  LAST_STAND_SPAWN_TABLE,
  MapChoice,
  ONSLAUGHT_WAVES,
  OnslaughtPreset,
  PLAYABLE_CHARACTERS,
  POWERUP_DISTRIBUTION,
  POWERUP_EXPIRE_TIME,
  POWERUP_FLASH_TIME,
  PowerupType,
  QualityTier,
} from './constants';
import {
  FighterRig,
  buildArenaGroup,
  createBombMesh,
  createFighterRig,
  createKothFlag,
  createPowerupMesh,
  createSpawnerPortal,
} from './meshes';
import { getScorchTexture } from './textures';
import { t } from '../i18n/mm';

export interface ActiveBuff {
  icon: string;
  secs: number;
  pct: number;
  color: string;
}

export interface BossHudInfo {
  name: string;
  hpPct: number;
  shieldPct: number;
}

export interface HudSnapshot {
  score: number;
  wave: number;
  waveLabel: string;
  hpPct: number;
  shieldPct: number;
  bombIcon: string;
  bombInfo: string;
  cursedTimer: number | null;
  buffs: ActiveBuff[];
  boss: BossHudInfo | null;
}

export interface MatchResult {
  victory: boolean;
  mode: GameMode;
  preset: OnslaughtPreset;
  score: number;
  wave: number;
  kills: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onBanner: (title: string, sub?: string, durationMs?: number) => void;
  onPopup: (screenX: number, screenY: number, text: string, color?: string) => void;
  onKillFeed?: (text: string) => void;
  onMatchEnd: (result: MatchResult) => void;
}

interface FighterEntity {
  id: number;
  isPlayer: boolean;
  isMenuDemo?: boolean;
  isFfaRival?: boolean;
  isBoss?: boolean;
  displayName: string;
  archetype?: BotArchetype;
  rig: FighterRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facingAngle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  onGround: boolean;
  stunTimer: number;
  freezeTimer: number;
  curseTimer: number | null;
  punchCooldown: number;
  punchAnim: number;
  spinPunch: boolean;
  boxingGlovesTimer: number;
  bombType: BombType;
  bombTypeTimer: number;
  maxBombs: number;
  tripleBombTimer: number;
  landMineCount: number;
  heldBomb: BombEntity | null;
  heldFighter: FighterEntity | null;
  carriedBy: FighterEntity | null;
  walkPhase: number;
  aiThrowTimer: number;
  aiWindupTimer: number;
  aiPunchRollTimer: number;
  pointsMult: number;
  invincibleTimer: number;
  stunImmuneTimer: number;
  ragdollSpin: number;
}

interface BombEntity {
  id: number;
  type: BombType;
  ownerId: number;
  fromPlayer: boolean;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  fuseLeft: number | null;
  initialFuse: number;
  armed: boolean;
  exploded: boolean;
  stuckTo: FighterEntity | null;
  stuckOffset: THREE.Vector3;
  heldBy: FighterEntity | null;
  targetRing?: THREE.Mesh;
}

interface PowerupEntity {
  id: number;
  type: PowerupType;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  collected: boolean;
}

interface SpawnerBeacon {
  type: BotArchetypeId;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  timer: number;
  duration: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  maxAge: number;
  scaleStart: number;
  scaleEnd: number;
  gravityMult: number;
}

interface BlastLight {
  light: THREE.PointLight;
  age: number;
  maxAge: number;
  peakIntensity: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxRadius: number;
}

interface ScorchMark {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

const GRAVITY = 26;
const FLOOR_Y = 0;
const KILL_Y = -9.5;

const sharedVfxGeo = {
  sphere: new THREE.SphereGeometry(0.28, 10, 8),
  cube: new THREE.BoxGeometry(0.24, 0.24, 0.24),
  ring: new THREE.RingGeometry(0.65, 1.0, 32),
  scorch: new THREE.CircleGeometry(1, 24),
  targetRing: new THREE.RingGeometry(0.5, 0.85, 24),
};

export class BombSquadEngine {
  private canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;

  private arenaGroup: THREE.Group | null = null;
  private arenaDef: ArenaDef = ARENAS.doom_shroom;
  private quality: QualityTier = 'high';

  private running = false;
  private paused = false;
  private inMenu = true;
  private rafId = 0;
  private lastTime = 0;
  private nextEntityId = 1;

  // Match state
  private mode: GameMode = 'onslaught';
  private preset: OnslaughtPreset = 'training';
  private score = 0;
  private wave = 1;
  private kills = 0;
  private timeScale = 1.0;
  private matchElapsed = 0;
  private waveHurtFlag = false;
  private matchEnded = false;
  private cameraShake = 0;
  private hitStopTimer = 0;
  private slowMoKillTimer = 0;
  private menuOrbitAngle = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private ffaTargetKills = 10;
  private ffaRespawnTimer = 0;
  private ambientSpawnAccum = 0;

  // Entities
  private player: FighterEntity | null = null;
  private bots: FighterEntity[] = [];
  private bombs: BombEntity[] = [];
  private powerups: PowerupEntity[] = [];
  private spawners: SpawnerBeacon[] = [];
  private particles: Particle[] = [];
  private blastLights: BlastLight[] = [];
  private shockwaves: Shockwave[] = [];
  private scorches: ScorchMark[] = [];

  // KOTH state (kingofthehill.py)
  private kothFlag: { group: THREE.Group; cloth: THREE.Mesh; zoneRing: THREE.Mesh } | null = null;
  private kothHoldRemaining = 30;
  private kothTickAccum = 0;
  private kothSpawnTimer = 1.2;

  // Mode timers
  private powerupTimer = 3.5;
  private lastPowerupType: PowerupType | null = null;
  private powerupPool: PowerupType[] = [];
  private tntRespawnTimer = 0;
  private waveDelayTimer = 0;
  private pendingWaveSpawns: Array<{ type: BotArchetypeId; delay: number }> = [];
  private demoRespawnTimer = 0;

  // Last Stand state
  private lsSpawnRates: Array<{ type: BotArchetypeId; spawnrate: number; increase: number; dincrease: number }> = [];
  private lsBotInterval = 3.0;
  private lsBotTimer = 1.0;

  // Meteor Shower state
  private meteorTime = 2.0;
  private meteorDropTimer = 2.0;
  private meteorDecTimer = 2.5;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyZ = 0;
  private touchSprint = false;
  private bombHoldStart = 0;
  private bombPressed = false;
  private hudSyncAccum = 0;
  private aimReticle: THREE.Mesh | null = null;
  private aimArcDots: THREE.Mesh[] = [];
  private grabHighlight: THREE.Mesh | null = null;
  private lastKillerName = '';

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 160);
    this.camera.position.set(0, 14.5, 16.5);
    this.camera.lookAt(0, 0.5, 0);

    this.setupLighting();
    this.buildPowerupPool();
    this.setQuality('high');
    this.loadArena('doom_shroom');
    this.startMenuAttractBattle();
    this.resize();
    this.bindInput();

    this.running = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xd8f8ff, 0x4e8c5b, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e1, 1.75);
    this.sunLight.position.set(12, 22, 13);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 60;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.5);
    rim.position.set(-14, 10, -12);
    this.scene.add(rim);
  }

  public setQuality(tier: QualityTier): void {
    this.quality = tier;
    const maxPr = tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPr));
    this.renderer.shadowMap.enabled = tier !== 'low';
    const smSize = tier === 'high' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== smSize) {
      this.sunLight.shadow.mapSize.set(smSize, smSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public getQuality(): QualityTier {
    return this.quality;
  }

  private buildPowerupPool(): void {
    this.powerupPool = [];
    for (const [ptype, weight] of POWERUP_DISTRIBUTION) {
      for (let i = 0; i < weight; i++) {
        this.powerupPool.push(ptype);
      }
    }
  }

  public resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public previewArenaForMode(mode: GameMode, preset: OnslaughtPreset, mapChoice: MapChoice = 'auto'): void {
    const arenaId = this.resolveArena(mode, preset, mapChoice);
    if (this.arenaDef.id !== arenaId) {
      this.loadArena(arenaId);
      if (this.inMenu) this.startMenuAttractBattle();
    }
  }

  private resolveArena(mode: GameMode, preset: OnslaughtPreset, mapChoice: MapChoice = 'auto'): ArenaId {
    if (mapChoice !== 'auto') return mapChoice;
    if (mode === 'last_stand' || mode === 'meteor_shower') return 'rampage';
    if (mode === 'king_of_the_hill') return 'doom_shroom';
    if (mode === 'ffa') return 'bridgit';
    if (preset === 'rookie' || preset === 'uber') return 'courtyard';
    return 'doom_shroom';
  }

  private loadArena(arenaId: ArenaId): void {
    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
    }
    this.arenaDef = ARENAS[arenaId];
    this.arenaGroup = buildArenaGroup(arenaId);
    this.scene.add(this.arenaGroup);

    // Apply sunlit maps.py atmosphere lighting!
    this.scene.background = new THREE.Color(this.arenaDef.fogColor);
    this.scene.fog = new THREE.FogExp2(this.arenaDef.fogColor, 0.0085);
    this.hemiLight.color.setHex(this.arenaDef.hemiSky);
    this.hemiLight.groundColor.setHex(this.arenaDef.hemiGround);
    this.sunLight.color.setHex(this.arenaDef.sunColor);
  }

  private clearEntities(): void {
    if (this.player) {
      this.scene.remove(this.player.rig.root);
      this.player = null;
    }
    for (const b of this.bots) this.scene.remove(b.rig.root);
    for (const b of this.bombs) {
      this.scene.remove(b.mesh);
      if (b.targetRing) this.scene.remove(b.targetRing);
    }
    for (const p of this.powerups) this.scene.remove(p.mesh);
    for (const sp of this.spawners) this.scene.remove(sp.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    for (const bl of this.blastLights) this.scene.remove(bl.light);
    for (const sw of this.shockwaves) this.scene.remove(sw.mesh);
    for (const sc of this.scorches) this.scene.remove(sc.mesh);
    if (this.kothFlag) {
      this.scene.remove(this.kothFlag.group);
      this.kothFlag = null;
    }
    if (this.aimReticle) {
      this.scene.remove(this.aimReticle);
      this.aimReticle = null;
    }
    for (const d of this.aimArcDots) this.scene.remove(d);
    this.aimArcDots = [];
    if (this.grabHighlight) {
      this.scene.remove(this.grabHighlight);
      this.grabHighlight = null;
    }
    this.bots = [];
    this.bombs = [];
    this.powerups = [];
    this.spawners = [];
    this.particles = [];
    this.blastLights = [];
    this.shockwaves = [];
    this.scorches = [];
    this.pendingWaveSpawns = [];
  }

  /** Authentic BombSquad mainmenu.py live AI attract-mode battle behind the menu! */
  private startMenuAttractBattle(): void {
    this.clearEntities();
    const demoTypes: BotArchetypeId[] = ['BomberBot', 'BrawlerBot', 'StickyBot', 'ChargerBot'];
    demoTypes.forEach((tid, i) => {
      const a = (i / demoTypes.length) * Math.PI * 2;
      const arch = BOT_ARCHETYPES[tid];
      const bot = this.spawnFighter({
        isPlayer: false,
        isMenuDemo: true,
        color: i === 0 ? 0x2563eb : arch.color,
        highlight: i === 0 ? 0xff5b45 : arch.highlight,
        style: arch.style,
        pos: new THREE.Vector3(Math.cos(a) * 5.2, 2.0, Math.sin(a) * 4.2),
        hp: arch.hp,
        archetype: arch,
      });
      this.bots.push(bot);
    });
    this.spawnTntCrate();
    this.spawnRandomPowerup();
    this.demoRespawnTimer = 2.0;
  }

  public startMatch(
    mode: GameMode,
    preset: OnslaughtPreset,
    character: CharacterDef,
    mapChoice: MapChoice = 'auto',
  ): void {
    sound.unlock();
    this.clearEntities();
    this.mode = mode;
    this.preset = preset;
    this.inMenu = false;
    this.paused = false;
    this.matchEnded = false;

    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.matchElapsed = 0;
    this.cameraShake = 0;
    this.hitStopTimer = 0;
    this.slowMoKillTimer = 0;
    this.lastPowerupType = null;
    this.waveHurtFlag = false;
    this.timeScale = mode === 'last_stand' ? 0.62 : 1.0;

    sound.setMusicMood(
      mode === 'last_stand' ? 'epic' : mode === 'meteor_shower' ? 'survival' : 'onslaught',
    );

    const arenaId = this.resolveArena(mode, preset, mapChoice);
    this.loadArena(arenaId);

    const spawnPos = arenaId === 'bridgit' ? new THREE.Vector3(-7.2, 1.2, 0) : new THREE.Vector3(0, 1.2, 2.2);
    this.player = this.spawnFighter({
      isPlayer: true,
      displayName: character.nameMm,
      color: character.color,
      highlight: character.highlight,
      style: character.style,
      pos: spawnPos,
      hp: 150,
    });

    // 3D Parabolic Aim Trajectory Beads + Fuse-Reactive Landing Reticle
    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.78, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    this.aimReticle.rotation.x = -Math.PI / 2;
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);

    const dotGeo = new THREE.SphereGeometry(0.11, 8, 6);
    for (let i = 0; i < 8; i++) {
      const dot = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 - i * 0.06 }),
      );
      dot.visible = false;
      this.scene.add(dot);
      this.aimArcDots.push(dot);
    }

    // Golden Grab-Range Highlight Ring (shows grabbable bots / TNT / bombs!)
    this.grabHighlight = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.98, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.grabHighlight.rotation.x = -Math.PI / 2;
    this.grabHighlight.visible = false;
    this.scene.add(this.grabHighlight);

    if (mode === 'onslaught') {
      this.powerupTimer = 3.2;
      if (this.arenaDef.hasTnt && preset !== 'training') {
        this.spawnTntCrate();
      }
      this.startOnslaughtWave(1);
    } else if (mode === 'last_stand') {
      this.powerupTimer = 2.4;
      this.spawnTntCrate();
      this.lsSpawnRates = LAST_STAND_SPAWN_TABLE.map((s) => ({ ...s }));
      this.lsBotInterval = 2.8;
      this.lsBotTimer = 0.8;
      this.callbacks.onBanner(t('lastStandBanner'), t('lastStandSub'), 2600);
      sound.playWaveHorn(false);
      this.spawnLastStandBot();
      this.spawnLastStandBot();
    } else if (mode === 'meteor_shower') {
      this.meteorTime = 2.0;
      this.meteorDropTimer = 1.4;
      this.meteorDecTimer = 2.5;
      this.callbacks.onBanner(t('meteorBanner'), t('meteorSub'), 2400);
      sound.playWaveHorn(false);
    } else if (mode === 'king_of_the_hill') {
      this.powerupTimer = 3.8;
      this.kothHoldRemaining = 30;
      this.kothTickAccum = 0;
      this.kothSpawnTimer = 1.0;
      this.kothFlag = createKothFlag();
      this.kothFlag.group.position.set(0, 0, arenaId === 'bridgit' ? 0 : -0.5);
      this.scene.add(this.kothFlag.group);
      this.spawnTntCrate();
      this.callbacks.onBanner(t('kothBanner'), t('kothSub'), 2600);
      sound.playWaveHorn(false);
      this.queueBotWithPortal('BrawlerBot');
      this.queueBotWithPortal('BomberBot');
    } else if (mode === 'ffa') {
      this.powerupTimer = 3.5;
      this.ffaTargetKills = 10;
      this.ffaRespawnTimer = 0;
      this.spawnTntCrate();
      this.callbacks.onBanner(t('ffaBanner'), t('ffaSub'), 2600);
      sound.playWaveHorn(false);
      const rivals: BotArchetypeId[] = ['BrawlerBot', 'BomberBot', 'TriggerBot', 'StickyBot', 'ChargerBot'];
      rivals.forEach((r) => this.queueBotWithPortal(r));
    }

    this.emitHud();
  }

  public returnToMenu(): void {
    this.inMenu = true;
    this.paused = false;
    this.matchEnded = false;
    this.timeScale = 1.0;
    sound.setMusicMood('menu');
    this.startMenuAttractBattle();
  }

  public setPaused(p: boolean): void {
    if (this.inMenu || this.matchEnded) return;
    this.paused = p;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isPlaying(): boolean {
    return !this.inMenu && !this.matchEnded;
  }

  public setJoystick(x: number, z: number): void {
    this.joyX = x;
    this.joyZ = z;
    this.touchSprint = Math.hypot(x, z) > 0.78;
  }

  public triggerTouchAction(action: 'bomb' | 'punch' | 'jump' | 'grab', pressed: boolean): void {
    sound.unlock();
    if (!this.isPlaying() || this.paused) return;
    if (action === 'bomb') {
      if (pressed) this.onBombPress();
      else this.onBombRelease();
    } else if (pressed) {
      if (action === 'punch') this.onPunchPress();
      else if (action === 'jump') this.onJumpPress();
      else if (action === 'grab') this.onGrabPress();
    }
  }

  private bindInput(): void {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && this.isPlaying()) {
        e.preventDefault();
      }
      if (this.keys.has(code)) return;
      this.keys.add(code);

      if (!this.isPlaying() || this.paused) return;
      sound.unlock();

      if (code === 'Space' || code === 'KeyJ' || code === 'KeyK') {
        this.onBombPress();
      } else if (code === 'KeyF' || code === 'KeyX' || code === 'KeyU') {
        this.onPunchPress();
      } else if (code === 'KeyE' || code === 'KeyC' || code === 'KeyI') {
        this.onJumpPress();
      } else if (code === 'KeyG' || code === 'KeyV' || code === 'KeyO') {
        this.onGrabPress();
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);
      if (!this.isPlaying() || this.paused) return;
      if (code === 'Space' || code === 'KeyJ' || code === 'KeyK') {
        this.onBombRelease();
      }
    });
  }

  private spawnFighter(opts: {
    isPlayer: boolean;
    isMenuDemo?: boolean;
    isFfaRival?: boolean;
    isBoss?: boolean;
    displayName?: string;
    color: number;
    highlight: number;
    style: CharacterDef['style'];
    pos: THREE.Vector3;
    hp: number;
    archetype?: BotArchetype;
  }): FighterEntity {
    const rig = createFighterRig(opts.color, opts.highlight, opts.style, opts.isPlayer);
    if (opts.isBoss) {
      rig.root.scale.setScalar(1.42);
      rig.bossCrown.visible = true;
    }
    rig.root.position.copy(opts.pos);
    this.scene.add(rig.root);

    const arch = opts.archetype;
    const entity: FighterEntity = {
      id: this.nextEntityId++,
      isPlayer: opts.isPlayer,
      isMenuDemo: opts.isMenuDemo,
      isFfaRival: opts.isFfaRival,
      isBoss: opts.isBoss,
      displayName: opts.displayName ?? arch?.nameMm ?? 'Fighter',
      archetype: arch,
      rig,
      pos: opts.pos.clone(),
      vel: new THREE.Vector3(),
      facingAngle: opts.isPlayer ? 0 : Math.PI,
      hp: opts.isBoss ? 280 : opts.hp,
      maxHp: opts.isBoss ? 280 : opts.hp,
      shield: opts.isBoss ? 100 : arch?.shield ? 65 : 0,
      maxShield: opts.isBoss ? 100 : 65,
      alive: true,
      onGround: false,
      stunTimer: 0,
      freezeTimer: 0,
      curseTimer: arch?.startCursed ? 5.0 : null,
      punchCooldown: 0,
      punchAnim: 0,
      spinPunch: false,
      boxingGlovesTimer: arch?.boxingGloves ? 9999 : 0,
      bombType: arch?.bombType ?? 'normal',
      bombTypeTimer: 0,
      maxBombs: 1,
      tripleBombTimer: 0,
      landMineCount: 0,
      heldBomb: null,
      heldFighter: null,
      carriedBy: null,
      walkPhase: Math.random() * Math.PI * 2,
      aiThrowTimer: 2.0 + Math.random() * 1.6,
      aiWindupTimer: 0,
      aiPunchRollTimer: 0.35 + Math.random() * 0.35,
      pointsMult: arch?.pointsMult ?? 1,
      invincibleTimer: opts.isPlayer ? 2.0 : 0.35,
      stunImmuneTimer: 0,
      ragdollSpin: 0,
    };

    rig.shieldMesh.visible = entity.shield > 0;
    rig.leftGlove.visible = entity.boxingGlovesTimer > 0;
    rig.rightGlove.visible = entity.boxingGlovesTimer > 0;
    rig.curseRing.visible = entity.curseTimer !== null;

    return entity;
  }

  /** Authentic BombSquad Spawner (spawner.py): pulsing red portal for 1.0s, then drops bot in! */
  private queueBotWithPortal(archetypeId: BotArchetypeId, isBoss = false): void {
    let sx = 0;
    let sz = 0;
    if (this.arenaDef.shape === 'bridge') {
      const side = Math.random() < 0.5 ? -1 : 1;
      sx = side * (6.2 + Math.random() * 3.8);
      sz = (Math.random() * 2 - 1) * (this.arenaDef.radiusZ * 0.7);
    } else {
      const angle = Math.random() * Math.PI * 2;
      const rx = this.arenaDef.radiusX * 0.72;
      const rz = this.arenaDef.radiusZ * 0.7;
      sx = Math.cos(angle) * rx;
      sz = Math.sin(angle) * rz;
    }

    if (this.player) {
      const d = Math.hypot(sx - this.player.pos.x, sz - this.player.pos.z);
      if (d < 4.5) {
        sx = -this.player.pos.x * 0.7;
        sz = -this.player.pos.z * 0.7;
      }
    }

    const portalMesh = createSpawnerPortal();
    if (isBoss) portalMesh.scale.setScalar(1.55);
    const pos = new THREE.Vector3(sx, 0, sz);
    portalMesh.position.copy(pos);
    this.scene.add(portalMesh);
    if (!this.inMenu) sound.playSpawnSwipe();

    this.spawners.push({
      type: archetypeId,
      pos,
      mesh: portalMesh,
      timer: 0,
      duration: isBoss ? 1.35 : 0.95,
    });
    if (isBoss) {
      (this.spawners[this.spawners.length - 1] as SpawnerBeacon & { isBoss?: boolean }).isBoss = true;
    }
  }

  private finalizePortalSpawn(sp: SpawnerBeacon & { isBoss?: boolean }): void {
    const arch = BOT_ARCHETYPES[sp.type];
    const isBoss = Boolean(sp.isBoss);
    const bot = this.spawnFighter({
      isPlayer: false,
      isFfaRival: this.mode === 'ffa',
      isBoss,
      displayName: isBoss ? `${t('bossPrefix')} ${arch.nameMm}` : arch.nameMm,
      color: isBoss ? 0xdc2626 : arch.color,
      highlight: isBoss ? 0xfacc15 : arch.highlight,
      style: arch.style,
      pos: new THREE.Vector3(sp.pos.x, 1.5, sp.pos.z),
      hp: arch.hp,
      archetype: arch,
    });
    bot.vel.y = 3.2;
    this.bots.push(bot);
    this.spawnCubeDebris(sp.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), isBoss ? 0xfacc15 : 0xff4d6d, isBoss ? 14 : 6);
    if (isBoss && !this.inMenu) {
      this.callbacks.onBanner(`👑 ${bot.displayName}`, t('bossSub'), 2400);
      this.emitHud();
    }
  }

  // ===== PLAYER ACTIONS =====

  private onBombPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0) return;
    if (this.mode === 'meteor_shower') return;

    if (p.heldFighter) {
      this.throwHeldFighter(p);
      return;
    }
    if (p.heldBomb) {
      this.throwHeldBomb(p);
      this.bombPressed = false;
      return;
    }

    if (p.landMineCount > 0) {
      p.landMineCount--;
      this.spawnBomb({
        type: 'land_mine',
        owner: p,
        pos: p.pos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        vel: new THREE.Vector3(Math.sin(p.facingAngle) * 2.5, 2.2, Math.cos(p.facingAngle) * 2.5),
      });
      sound.playThrow();
      this.emitHud();
      return;
    }

    const activeOwned = this.bombs.filter(
      (b) => !b.exploded && b.ownerId === p.id && b.type !== 'land_mine' && b.type !== 'tnt',
    ).length;
    if (activeOwned >= p.maxBombs) {
      sound.playBeep(false);
      return;
    }

    const bomb = this.spawnBomb({
      type: p.bombType,
      owner: p,
      pos: p.pos.clone().add(new THREE.Vector3(0, 1.88, 0)),
      vel: new THREE.Vector3(),
    });
    bomb.heldBy = p;
    p.heldBomb = bomb;
    this.bombPressed = true;
    this.bombHoldStart = performance.now();
  }

  private onBombRelease(): void {
    const p = this.player;
    if (!p || !this.bombPressed) return;
    this.bombPressed = false;
    // Intentional hold-to-cook (>320ms) throws on release; quick tap keeps bomb ready for second tap!
    if (p.heldBomb && performance.now() - this.bombHoldStart > 320) {
      this.throwHeldBomb(p);
    }
  }

  private throwHeldBomb(f: FighterEntity): void {
    const bomb = f.heldBomb;
    if (!bomb) return;
    f.heldBomb = null;
    bomb.heldBy = null;

    // Gentle player aim-assist toward nearest enemy within a 34° forward cone
    let throwAngle = f.facingAngle;
    let power = 9.2 + Math.hypot(f.vel.x, f.vel.z) * 0.75;
    if (f.isPlayer) {
      const fx = Math.sin(f.facingAngle);
      const fz = Math.cos(f.facingAngle);
      let bestScore = Infinity;
      let targetBot: FighterEntity | null = null;
      for (const b of this.bots) {
        if (!b.alive || b.carriedBy) continue;
        const dx = b.pos.x - f.pos.x;
        const dz = b.pos.z - f.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.5 || dist > 12.5) continue;
        const dot = (dx * fx + dz * fz) / dist;
        if (dot > 0.82 && dist < bestScore) {
          bestScore = dist;
          targetBot = b;
        }
      }
      if (targetBot) {
        const dx = targetBot.pos.x - f.pos.x;
        const dz = targetBot.pos.z - f.pos.z;
        const dist = Math.hypot(dx, dz);
        throwAngle = Math.atan2(dx, dz);
        f.facingAngle = throwAngle;
        power = Math.min(13.5, Math.max(6.2, dist * 1.42));
      }
    }

    const dirX = Math.sin(throwAngle);
    const dirZ = Math.cos(throwAngle);

    bomb.pos.set(f.pos.x + dirX * 0.72, f.pos.y + 1.4, f.pos.z + dirZ * 0.72);
    bomb.vel.set(dirX * power + f.vel.x * 0.25, 5.8 + Math.hypot(f.vel.x, f.vel.z) * 0.2, dirZ * power + f.vel.z * 0.25);
    if (!this.inMenu) sound.playThrow();
  }

  private onPunchPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0 || p.punchCooldown > 0) return;
    if (this.mode === 'meteor_shower') return;
    this.executePunch(p);
  }

  private executePunch(attacker: FighterEntity): void {
    const hasGloves = attacker.boxingGlovesTimer > 0;
    const speed = Math.hypot(attacker.vel.x, attacker.vel.z);
    const isSpinPunch = speed > 5.8;

    // Fair cooldown: player punches fast & snappy; bots have fair telegraph cooldown (no infinite stun-lock!)
    attacker.punchCooldown = attacker.isPlayer
      ? hasGloves
        ? 0.28
        : 0.42
      : hasGloves
        ? 0.95
        : 1.25;
    attacker.punchAnim = 0.26;
    attacker.spinPunch = isSpinPunch;

    const dirX = Math.sin(attacker.facingAngle);
    const dirZ = Math.cos(attacker.facingAngle);
    attacker.vel.x += dirX * (isSpinPunch ? 4.8 : 3.4);
    attacker.vel.z += dirZ * (isSpinPunch ? 4.8 : 3.4);
    if (!this.inMenu) sound.playPunch(hasGloves || isSpinPunch);

    const targets =
      attacker.isMenuDemo || attacker.isFfaRival
        ? [
            ...(this.player && this.player.alive && this.player.id !== attacker.id ? [this.player] : []),
            ...this.bots.filter((b) => b.id !== attacker.id),
          ]
        : attacker.isPlayer
          ? this.bots
          : this.player
            ? [this.player]
            : [];

    const speedBonus = Math.min(1.9, 1 + speed * 0.13);
    const reach = attacker.isPlayer ? (hasGloves ? 2.45 : 2.1) : hasGloves ? 1.95 : 1.7;

    for (const target of targets) {
      if (!target.alive || target.carriedBy) continue;
      const dx = target.pos.x - attacker.pos.x;
      const dz = target.pos.z - attacker.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;

      const dot = (dx * dirX + dz * dirZ) / Math.max(0.01, dist);
      if (!isSpinPunch && dot < (attacker.isPlayer ? 0.05 : 0.3)) continue;

      // Fair punch damage: player punches hit hard; bot punches don't insta-delete or stun-lock player
      const baseDmg = attacker.isPlayer ? (hasGloves ? 46 : 28) : hasGloves ? 22 : 14;
      const frozenBonus = target.freezeTimer > 0 ? 2.2 : 1.0;
      const knock = attacker.isPlayer
        ? (hasGloves ? 16.0 : 11.5) * speedBonus
        : (hasGloves ? 9.5 : 7.0);
      const nx = dx / Math.max(0.01, dist);
      const nz = dz / Math.max(0.01, dist);

      this.damageFighter(
        target,
        baseDmg * (attacker.isPlayer ? speedBonus : 1) * frozenBonus,
        new THREE.Vector3(nx * knock, attacker.isPlayer ? 6.8 : 4.2, nz * knock),
        attacker.isPlayer,
        true,
        attacker.displayName,
      );
      if (target.isPlayer) {
        if (target.stunImmuneTimer <= 0) {
          target.stunTimer = Math.max(target.stunTimer, 0.32);
          target.stunImmuneTimer = 1.4;
        }
      } else {
        target.stunTimer = Math.max(target.stunTimer, hasGloves || isSpinPunch ? 1.35 : 0.8);
        target.ragdollSpin = (Math.random() > 0.5 ? 1 : -1) * 11;
      }

      if (isSpinPunch && attacker.isPlayer) {
        this.hitStopTimer = 0.032;
        this.spawnPopupAt(target.pos, t('spinPunchPop'), '#ffd166');
      }
      if (target.freezeTimer > 0) {
        target.freezeTimer = 0;
        target.rig.iceMesh.visible = false;
        this.spawnCubeDebris(target.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x7dd3fc, 14);
        if (attacker.isPlayer) this.spawnPopupAt(target.pos, t('shatterPop'), '#38bdf8');
      }
      this.spawnCubeDebris(target.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xfde047, 7);
    }

    // Punch bombs away!
    for (const b of this.bombs) {
      if (b.exploded || b.heldBy || b.stuckTo) continue;
      const dx = b.pos.x - attacker.pos.x;
      const dz = b.pos.z - attacker.pos.z;
      if (Math.hypot(dx, dz) < 1.95) {
        b.vel.set(dirX * 14.5, 5.8, dirZ * 14.5);
        b.fromPlayer = attacker.isPlayer;
        b.ownerId = attacker.id;
      }
    }
  }

  private onJumpPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0 || !p.onGround) return;
    p.vel.y = 10.4;
    p.onGround = false;
    sound.playJump();
  }

  private onGrabPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0) return;
    if (this.mode === 'meteor_shower') return;

    if (p.heldBomb) {
      this.throwHeldBomb(p);
      return;
    }
    if (p.heldFighter) {
      this.throwHeldFighter(p);
      return;
    }

    let nearestBomb: BombEntity | null = null;
    let bestBDist = 2.1;
    for (const b of this.bombs) {
      if (b.exploded || b.heldBy || b.stuckTo || b.type === 'land_mine') continue;
      const d = b.pos.distanceTo(p.pos);
      if (d < bestBDist) {
        bestBDist = d;
        nearestBomb = b;
      }
    }
    if (nearestBomb) {
      nearestBomb.heldBy = p;
      nearestBomb.fromPlayer = true;
      nearestBomb.ownerId = p.id;
      p.heldBomb = nearestBomb;
      sound.playThrow();
      return;
    }

    let nearestBot: FighterEntity | null = null;
    let bestFDist = 2.15;
    for (const bot of this.bots) {
      if (!bot.alive || bot.carriedBy) continue;
      const d = bot.pos.distanceTo(p.pos);
      if (d < bestFDist) {
        bestFDist = d;
        nearestBot = bot;
      }
    }
    if (nearestBot) {
      p.heldFighter = nearestBot;
      nearestBot.carriedBy = p;
      nearestBot.stunTimer = Math.max(nearestBot.stunTimer, 1.4);
      sound.playThrow();
    }
  }

  private throwHeldFighter(carrier: FighterEntity): void {
    const target = carrier.heldFighter;
    if (!target) return;
    carrier.heldFighter = null;
    target.carriedBy = null;
    const dirX = Math.sin(carrier.facingAngle);
    const dirZ = Math.cos(carrier.facingAngle);
    const boost = Math.hypot(carrier.vel.x, carrier.vel.z);
    target.pos.set(carrier.pos.x + dirX * 0.85, carrier.pos.y + 1.45, carrier.pos.z + dirZ * 0.85);
    target.vel.set(dirX * (13.5 + boost), 8.2, dirZ * (13.5 + boost));
    target.stunTimer = 1.3;
    target.ragdollSpin = 12;
    sound.playThrow();
  }

  // ===== BOMBS & VOLUMETRIC EXPLOSIONS (bomb.py) =====

  private spawnBomb(opts: {
    type: BombType;
    owner: FighterEntity | null;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    showTargetRing?: boolean;
  }): BombEntity {
    const spec = BOMB_SPECS[opts.type];
    const mesh = createBombMesh(opts.type);
    mesh.position.copy(opts.pos);
    this.scene.add(mesh);

    let targetRing: THREE.Mesh | undefined;
    if (opts.showTargetRing) {
      targetRing = new THREE.Mesh(
        sharedVfxGeo.targetRing,
        new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
      );
      targetRing.rotation.x = -Math.PI / 2;
      targetRing.position.set(opts.pos.x, 0.04, opts.pos.z);
      this.scene.add(targetRing);
    }

    const bomb: BombEntity = {
      id: this.nextEntityId++,
      type: opts.type,
      ownerId: opts.owner?.id ?? 0,
      fromPlayer: opts.owner?.isPlayer ?? false,
      mesh,
      pos: opts.pos.clone(),
      vel: opts.vel.clone(),
      age: 0,
      fuseLeft: spec.fuseTime,
      initialFuse: spec.fuseTime ?? 3.0,
      armed: opts.type !== 'impact' && opts.type !== 'land_mine',
      exploded: false,
      stuckTo: null,
      stuckOffset: new THREE.Vector3(),
      heldBy: null,
      targetRing,
    };
    this.bombs.push(bomb);
    return bomb;
  }

  private spawnTntCrate(): void {
    const [tx, tz] = this.arenaDef.tntPos;
    this.spawnBomb({
      type: 'tnt',
      owner: null,
      pos: new THREE.Vector3(tx, 1.4, tz),
      vel: new THREE.Vector3(),
    });
  }

  private explodeBomb(bomb: BombEntity): void {
    if (bomb.exploded) return;
    bomb.exploded = true;

    if (bomb.heldBy) {
      bomb.heldBy.heldBomb = null;
      bomb.heldBy = null;
    }
    if (bomb.targetRing) {
      this.scene.remove(bomb.targetRing);
    }

    const spec = BOMB_SPECS[bomb.type];
    const pos = bomb.pos.clone();
    this.scene.remove(bomb.mesh);

    if (!this.inMenu) {
      if (bomb.type === 'tnt') {
        sound.playExplosion('tnt');
        this.cameraShake = Math.max(this.cameraShake, 1.5);
        this.hitStopTimer = 0.04;
        this.spawnPopupAt(pos, t('tntPop'), '#ffb830');
      } else if (bomb.type === 'ice') {
        sound.playExplosion('ice');
        this.cameraShake = Math.max(this.cameraShake, 0.45);
      } else if (bomb.type === 'land_mine') {
        sound.playExplosion('mine');
        this.cameraShake = Math.max(this.cameraShake, 0.9);
      } else {
        sound.playExplosion('normal');
        this.cameraShake = Math.max(this.cameraShake, 0.58);
      }
    }

    if (bomb.type === 'tnt') {
      this.tntRespawnTimer = 10.0;
    }

    // Dynamic BombSquad Explosion PointLight (bomb.py intensity flash!)
    const lightColor = bomb.type === 'ice' ? 0x7dd3fc : 0xff6b20;
    const pLight = new THREE.PointLight(lightColor, bomb.type === 'tnt' ? 18 : 11, spec.blastRadius * 4.5);
    pLight.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
    this.scene.add(pLight);
    this.blastLights.push({
      light: pLight,
      age: 0,
      maxAge: bomb.type === 'tnt' ? 0.6 : 0.35,
      peakIntensity: bomb.type === 'tnt' ? 20 : 12,
    });

    // Volumetric Fireball Core + Billowing Smoke Puffs + 3D Spinning Cube Debris (matching Preview!)
    const dense = this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.7 : 0.45;
    const blastColor = bomb.type === 'ice' ? 0x38bdf8 : bomb.type === 'tnt' ? 0xff4500 : 0xff8c1a;
    this.spawnShockwave(pos, spec.blastRadius, blastColor);
    this.spawnVolumetricFireball(pos, bomb.type, dense);
    this.spawnCubeDebris(
      pos,
      bomb.type === 'tnt' ? 0xa16207 : bomb.type === 'ice' ? 0xbae6fd : 0x57483f,
      Math.max(5, Math.round((bomb.type === 'tnt' ? 20 : 11) * dense)),
    );

    if (this.isOnArena(pos.x, pos.z) && pos.y < 2.2) {
      this.spawnScorch(pos.x, pos.z, spec.blastRadius * 0.56, bomb.type === 'ice');
    }

    // Blast damage & ragdoll knockback
    const allFighters: FighterEntity[] = [...this.bots];
    if (this.player) allFighters.push(this.player);

    for (const f of allFighters) {
      if (!f.alive) continue;
      const diff = f.pos.clone().sub(pos);
      const dist = diff.length();
      if (dist > spec.blastRadius + 0.7) continue;

      const falloff = Math.max(0.28, 1 - dist / (spec.blastRadius + 0.85));
      const dir =
        dist > 0.05
          ? diff.normalize()
          : new THREE.Vector3(Math.random() - 0.5, 0.5, Math.random() - 0.5).normalize();

      // Fair blast scaling: player takes reduced self-bomb damage/knockback & fair enemy blast knockback
      const isSelfBomb = f.isPlayer && bomb.ownerId === f.id;
      const dmgMult = isSelfBomb ? 0.35 : f.isPlayer ? 0.62 : 1.15;
      const knockMult = isSelfBomb ? 0.42 : f.isPlayer ? 0.58 : 1.05;
      const knockSpeed = (spec.magnitude / 2000) * 14.5 * falloff * knockMult;
      const impulse = new THREE.Vector3(
        dir.x * knockSpeed,
        Math.max(f.isPlayer ? 3.8 : 6.0, knockSpeed * 0.55),
        dir.z * knockSpeed,
      );

      this.damageFighter(
        f,
        spec.damage * falloff * dmgMult,
        impulse,
        bomb.fromPlayer || bomb.type === 'tnt',
        false,
        bomb.fromPlayer ? this.player?.displayName : undefined,
      );

      if (bomb.type === 'ice' && f.alive && f.shield <= 0 && !isSelfBomb) {
        f.freezeTimer = f.isPlayer ? 2.2 : 4.2;
        f.rig.iceMesh.visible = true;
        if (!this.inMenu) this.spawnPopupAt(f.pos, t('frozenPop'), '#7dd3fc');
      } else if (f.isPlayer) {
        if (f.stunImmuneTimer <= 0 && !isSelfBomb) {
          f.stunTimer = Math.max(f.stunTimer, 0.35 * falloff);
          f.stunImmuneTimer = 1.4;
        }
      } else {
        f.stunTimer = Math.max(f.stunTimer, 0.8 * falloff);
        f.ragdollSpin = (Math.random() > 0.5 ? 1 : -1) * 13 * falloff;
      }
    }

    // Chain-reaction explosions!
    for (const other of this.bombs) {
      if (other.exploded || other.id === bomb.id) continue;
      const d = other.pos.distanceTo(pos);
      if (d < spec.blastRadius + 0.75) {
        if (other.type === 'tnt' || other.type === 'land_mine' || d < spec.blastRadius * 0.78) {
          other.fromPlayer = other.fromPlayer || bomb.fromPlayer;
          other.fuseLeft = Math.min(other.fuseLeft ?? 0.08, 0.08);
        } else {
          const push = other.pos.clone().sub(pos).normalize().multiplyScalar(11.5);
          other.vel.add(push);
          other.vel.y += 5.2;
        }
      }
    }
  }

  private damageFighter(
    f: FighterEntity,
    amount: number,
    impulse: THREE.Vector3,
    byPlayer: boolean,
    isPunch: boolean,
    attackerName?: string,
  ): void {
    if (!f.alive) return;
    if (f.invincibleTimer > 0 && f.isPlayer) return;
    if (attackerName) this.lastKillerName = attackerName;
    if (f.isBoss) {
      impulse.multiplyScalar(0.55); // Bosses have weighty knockback resistance!
    }

    f.vel.add(impulse);
    f.onGround = false;

    if (f.isPlayer) {
      this.waveHurtFlag = true;
      // Grant brief post-hit invulnerability frames (0.65s) so overlapping hits can never one-shot combo the player!
      f.invincibleTimer = 0.65;
    }

    if (f.shield > 0) {
      f.shield = Math.max(0, f.shield - amount * (isPunch ? 0.85 : 1.0));
      f.rig.shieldMesh.visible = f.shield > 0;
      this.spawnCubeDebris(f.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x60a5fa, 8);
      if (f.isPlayer) this.emitHud();
      return;
    }

    f.hp -= amount;
    // Update overhead 3D HP bar on bots
    if (!f.isPlayer && f.hp > 0 && f.hp < f.maxHp) {
      const pct = Math.max(0.05, f.hp / f.maxHp);
      f.rig.hpBarGroup.visible = true;
      f.rig.hpBarFill.scale.x = pct;
      f.rig.hpBarFill.position.x = -(1 - pct) * 0.5;
      (f.rig.hpBarFill.material as THREE.MeshBasicMaterial).color.setHex(
        pct > 0.5 ? 0x22c55e : pct > 0.25 ? 0xfacc15 : 0xef4444,
      );
    }

    if (f.hp <= 0) {
      this.killFighter(f, false);
    }
    if (f.isPlayer) this.emitHud();
  }

  private killFighter(f: FighterEntity, fellOffCliff: boolean): void {
    if (!f.alive) return;
    f.alive = false;

    if (f.heldBomb) {
      f.heldBomb.heldBy = null;
      f.heldBomb = null;
    }
    if (f.heldFighter) {
      f.heldFighter.carriedBy = null;
      f.heldFighter = null;
    }
    if (f.carriedBy) {
      f.carriedBy.heldFighter = null;
      f.carriedBy = null;
    }

    this.spawnCubeDebris(f.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xff5b45, 14);
    this.scene.remove(f.rig.root);

    if (this.inMenu) return;

    if (f.isPlayer) {
      sound.playExplosion('mine');
      this.finishMatch(false);
    } else {
      const wasBoss = Boolean(f.isBoss);
      const isLastInWave =
        this.mode === 'onslaught' &&
        this.pendingWaveSpawns.length === 0 &&
        this.spawners.length === 0 &&
        this.bots.filter((b) => b.alive).length === 0;

      this.kills++;
      this.comboCount++;
      this.comboTimer = 2.8;
      const comboBonus = this.comboCount >= 3 ? 140 : this.comboCount === 2 ? 50 : 0;
      const bossBonus = wasBoss ? 500 : 0;
      const pts = 100 * f.pointsMult + (fellOffCliff ? 50 : 0) + comboBonus + bossBonus;
      this.score += pts;

      // Cinematic Slow-Mo Kill-Cam on Boss KO, Wave Final KO, or Triple Kill!
      if (wasBoss || isLastInWave || this.comboCount >= 3) {
        this.slowMoKillTimer = 0.42;
      }

      // Boss drops 2 guaranteed celebratory powerups!
      if (wasBoss) {
        this.spawnRandomPowerup();
        this.spawnRandomPowerup();
      }

      if (this.mode === 'ffa') {
        const killer = this.lastKillerName || this.player?.displayName || 'Player';
        this.callbacks.onKillFeed?.(`${killer} 💥 ${f.displayName}`);
        if (this.kills >= this.ffaTargetKills) {
          this.score += 500;
          sound.playWaveHorn(true);
          this.finishMatch(true);
        }
      }

      const label = wasBoss
        ? `👑 BOSS KO! +${pts}`
        : this.comboCount >= 3
          ? `${t('tripleKill')} +${pts}`
          : this.comboCount === 2
            ? `${t('doubleKill')} +${pts}`
            : fellOffCliff
              ? `${t('cliffKill')} +${pts}`
              : `+${pts}`;
      this.spawnPopupAt(
        f.pos.clone().setY(Math.max(0.8, f.pos.y)),
        label,
        wasBoss ? '#facc15' : this.comboCount >= 2 ? '#ff5b45' : fellOffCliff ? '#2ce4ff' : '#ffd166',
      );
      this.emitHud();
    }
  }

  // ===== POWERUPS (powerupbox.py) =====

  private nextPowerupType(): PowerupType {
    if (this.lastPowerupType === 'curse') {
      this.lastPowerupType = 'health';
      return 'health';
    }
    // Fair survival helper: if player HP is below 45%, strongly prioritize a Med Pack!
    if (this.player && this.player.alive && this.player.hp < this.player.maxHp * 0.45 && Math.random() < 0.55) {
      this.lastPowerupType = 'health';
      return 'health';
    }
    const excludeCurse = this.preset === 'training' && this.mode === 'onslaught';
    let chosen: PowerupType = 'triple_bombs';
    for (let tries = 0; tries < 10; tries++) {
      chosen = this.powerupPool[Math.floor(Math.random() * this.powerupPool.length)];
      if (excludeCurse && chosen === 'curse') continue;
      break;
    }
    this.lastPowerupType = chosen;
    return chosen;
  }

  private spawnRandomPowerup(): void {
    if (this.powerups.length >= 4) return;
    const ptype = this.nextPowerupType();
    const rx = this.arenaDef.radiusX * 0.62;
    const rz = this.arenaDef.radiusZ * 0.62;
    const x = (Math.random() * 2 - 1) * rx;
    const z = (Math.random() * 2 - 1) * rz;

    const mesh = createPowerupMesh(ptype);
    const pos = new THREE.Vector3(x, 6.2, z);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.powerups.push({
      id: this.nextEntityId++,
      type: ptype,
      mesh,
      pos,
      vel: new THREE.Vector3(0, -1.5, 0),
      age: 0,
      collected: false,
    });
  }

  private applyPowerup(f: FighterEntity, ptype: PowerupType): void {
    if (ptype === 'health') {
      f.hp = f.maxHp;
      f.curseTimer = null;
      f.rig.curseRing.visible = false;
      sound.playPowerup('health');
      this.spawnPopupAt(f.pos, t('healthPop'), '#38e58d');
    } else if (ptype === 'curse') {
      f.curseTimer = 5.0;
      f.rig.curseRing.visible = true;
      sound.playPowerup('curse');
      this.callbacks.onBanner(t('cursedWarn'), undefined, 2400);
    } else if (ptype === 'shield') {
      f.shield = f.maxShield;
      f.rig.shieldMesh.visible = true;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('shieldPop'), '#60a5fa');
    } else if (ptype === 'triple_bombs') {
      f.maxBombs = 3;
      f.tripleBombTimer = 18.0;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('triplePop'), '#fb923c');
    } else if (ptype === 'punch') {
      f.boxingGlovesTimer = 18.0;
      f.rig.leftGlove.visible = true;
      f.rig.rightGlove.visible = true;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('punchPop'), '#ff5b45');
    } else if (ptype === 'ice_bombs') {
      f.bombType = 'ice';
      f.bombTypeTimer = 16.0;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('icePop'), '#38bdf8');
    } else if (ptype === 'sticky_bombs') {
      f.bombType = 'sticky';
      f.bombTypeTimer = 16.0;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('stickyPop'), '#4ade80');
    } else if (ptype === 'impact_bombs') {
      f.bombType = 'impact';
      f.bombTypeTimer = 16.0;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('impactPop'), '#e2e8f0');
    } else if (ptype === 'land_mines') {
      f.landMineCount = 3;
      sound.playPowerup('normal');
      this.spawnPopupAt(f.pos, t('minePop'), '#2dd4bf');
    }
    this.emitHud();
  }

  // ===== WAVES & MODE LOGIC =====

  private startOnslaughtWave(waveNum: number): void {
    this.wave = waveNum;
    this.waveHurtFlag = false;
    this.pendingWaveSpawns = [];

    let list: BotArchetypeId[];
    if (this.preset === 'endless') {
      list = this.generateEndlessWave(waveNum);
    } else {
      const table = ONSLAUGHT_WAVES[this.preset];
      if (waveNum > table.length) {
        sound.playWaveHorn(true);
        this.finishMatch(true);
        return;
      }
      list = table[waveNum - 1];
    }

    list.forEach((type, idx) => {
      this.pendingWaveSpawns.push({ type, delay: 0.35 + idx * 0.65 });
    });

    // Spawn a Giant Crowned Boss Bot on Wave 3, 6, 9... in Onslaught!
    if (waveNum % 3 === 0) {
      const bossType: BotArchetypeId = waveNum >= 6 ? 'ChargerBotProShielded' : 'BrawlerBotProShielded';
      this.queueBotWithPortal(bossType, true);
    }

    const totalWaves = this.preset === 'endless' ? '∞' : ONSLAUGHT_WAVES[this.preset].length;
    this.callbacks.onBanner(`${t('waveBanner')} ${waveNum} / ${totalWaves}`, this.arenaDef.nameMm, 2000);
    sound.playWaveHorn(false);
    this.emitHud();
  }

  private generateEndlessWave(waveNum: number): BotArchetypeId[] {
    const count = Math.min(10, 3 + Math.floor(waveNum * 0.9));
    const pool: BotArchetypeId[] =
      waveNum <= 2
        ? ['BomberBot', 'BrawlerBot', 'TriggerBot']
        : waveNum <= 4
          ? ['BomberBot', 'BrawlerBotPro', 'ChargerBot', 'TriggerBot', 'StickyBot']
          : [
              'BomberBotPro',
              'BomberBotProShielded',
              'BrawlerBotProShielded',
              'ChargerBotProShielded',
              'TriggerBotPro',
              'StickyBot',
              'ExplodeyBot',
            ];
    const out: BotArchetypeId[] = [];
    for (let i = 0; i < count; i++) {
      out.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    return out;
  }

  private spawnLastStandBot(): void {
    if (this.bots.length + this.spawners.length >= 10) return;
    let total = 0;
    for (const s of this.lsSpawnRates) {
      s.spawnrate += s.increase;
      s.increase += s.dincrease;
      total += s.spawnrate;
    }
    let roll = Math.random() * total;
    let picked: BotArchetypeId = 'BomberBot';
    for (const s of this.lsSpawnRates) {
      roll -= s.spawnrate;
      if (roll <= 0) {
        picked = s.type;
        break;
      }
    }
    this.queueBotWithPortal(picked);
  }

  private dropMeteorCluster(): void {
    const count = 1 + Math.floor(Math.random() * 2) + (this.matchElapsed > 25 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() * 2 - 1) * (this.arenaDef.radiusX - 1.2);
      const z = (Math.random() * 2 - 1) * (this.arenaDef.radiusZ - 0.8);
      const dropDir = x > 0 ? -1 : 1;
      const vx = (-1.5 + Math.random() * 6) * dropDir;
      const vy = -3.6 - Math.random() * 1.6;
      const bomb = this.spawnBomb({
        type: Math.random() < 0.25 ? 'impact' : 'normal',
        owner: null,
        pos: new THREE.Vector3(x, 12.2 + i * 1.4, z),
        vel: new THREE.Vector3(vx, vy, (Math.random() - 0.5) * 2.0),
        showTargetRing: true,
      });
      if (bomb.fuseLeft !== null && bomb.type === 'normal') {
        bomb.fuseLeft = 2.6;
      }
    }
  }

  private finishMatch(victory: boolean): void {
    if (this.matchEnded) return;
    this.matchEnded = true;
    const finalScore =
      this.mode === 'meteor_shower' ? Math.floor(this.matchElapsed * 100) : Math.floor(this.score);
    this.score = finalScore;
    this.emitHud();

    window.setTimeout(() => {
      this.callbacks.onMatchEnd({
        victory,
        mode: this.mode,
        preset: this.preset,
        score: finalScore,
        wave:
          this.mode === 'meteor_shower'
            ? Math.floor(this.matchElapsed)
            : this.mode === 'king_of_the_hill'
              ? 30 - this.kothHoldRemaining
              : this.wave,
        kills: this.kills,
      });
    }, 900);
  }

  // ===== MAIN SIMULATION LOOP =====

  private loop = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.inMenu) {
      this.menuOrbitAngle += rawDt * 0.16;
      this.camera.position.set(
        Math.sin(this.menuOrbitAngle) * 17.5,
        12.8,
        Math.cos(this.menuOrbitAngle) * 17.5,
      );
      this.camera.lookAt(0, 0.5, 0);
      this.stepMenuAttract(rawDt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.paused) {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
      } else {
        let activeScale = this.timeScale;
        if (this.slowMoKillTimer > 0) {
          this.slowMoKillTimer -= rawDt;
          activeScale = Math.min(activeScale, 0.32);
        }
        const dt = rawDt * activeScale;
        this.stepSimulation(dt);
      }
      this.updateCamera(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private stepMenuAttract(dt: number): void {
    // Keep live AI bots fighting on Doom Shroom behind the menu!
    if (this.bots.length < 4) {
      this.demoRespawnTimer -= dt;
      if (this.demoRespawnTimer <= 0) {
        const pool: BotArchetypeId[] = ['BomberBot', 'BrawlerBot', 'StickyBot', 'ChargerBot', 'TriggerBot'];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const arch = BOT_ARCHETYPES[pick];
        const a = Math.random() * Math.PI * 2;
        this.bots.push(
          this.spawnFighter({
            isPlayer: false,
            isMenuDemo: true,
            color: arch.color,
            highlight: arch.highlight,
            style: arch.style,
            pos: new THREE.Vector3(Math.cos(a) * 5.8, 3.0, Math.sin(a) * 4.5),
            hp: arch.hp,
            archetype: arch,
          }),
        );
        this.demoRespawnTimer = 1.6;
      }
    }
    if (this.tntRespawnTimer > 0) {
      this.tntRespawnTimer -= dt;
      if (this.tntRespawnTimer <= 0) this.spawnTntCrate();
    }
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      this.stepBotAI(bot, dt);
      this.stepFighterPhysics(bot, dt);
    }
    this.bots = this.bots.filter((b) => b.alive);
    this.stepBombs(dt);
    this.stepPowerups(dt);
    this.stepVfx(dt);
  }

  private stepSimulation(dt: number): void {
    if (!this.matchEnded) {
      this.matchElapsed += dt;
      if (this.mode === 'meteor_shower') {
        this.score = Math.floor(this.matchElapsed * 100);
      }
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.comboCount = 0;
      }

      if (this.mode === 'onslaught') {
        this.stepOnslaught(dt);
      } else if (this.mode === 'last_stand') {
        this.stepLastStand(dt);
      } else if (this.mode === 'meteor_shower') {
        this.stepMeteorShower(dt);
      } else if (this.mode === 'king_of_the_hill') {
        this.stepKingOfTheHill(dt);
      } else if (this.mode === 'ffa') {
        this.stepFfaBrawl(dt);
      }

      this.stepAmbientVfx(dt);

      if (this.tntRespawnTimer > 0) {
        this.tntRespawnTimer -= dt;
        if (this.tntRespawnTimer <= 0) this.spawnTntCrate();
      }

      if (this.mode !== 'meteor_shower') {
        this.powerupTimer -= dt;
        if (this.powerupTimer <= 0) {
          this.spawnRandomPowerup();
          this.powerupTimer = this.mode === 'last_stand' ? 4.2 : DEFAULT_POWERUP_INTERVAL;
        }
      }
    }

    // Step Spawner Portals (spawner.py)
    for (let i = this.spawners.length - 1; i >= 0; i--) {
      const sp = this.spawners[i];
      sp.timer += dt;
      const ring = sp.mesh.getObjectByName('ring');
      const beam = sp.mesh.getObjectByName('beam');
      const pulse = 0.85 + Math.sin(sp.timer * 24) * 0.2;
      if (ring) ring.scale.setScalar(pulse);
      if (beam) beam.scale.set(pulse, 1, pulse);

      if (sp.timer >= sp.duration) {
        this.scene.remove(sp.mesh);
        this.finalizePortalSpawn(sp);
        this.spawners.splice(i, 1);
      }
    }

    if (this.player && this.player.alive) {
      this.stepPlayerInput(this.player, dt);
      this.stepFighterPhysics(this.player, dt);
    }
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      this.stepBotAI(bot, dt);
      this.stepFighterPhysics(bot, dt);
    }
    this.bots = this.bots.filter((b) => b.alive);

    this.stepBombs(dt);
    this.stepPowerups(dt);
    this.stepVfx(dt);

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.1) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private stepOnslaught(dt: number): void {
    for (let i = this.pendingWaveSpawns.length - 1; i >= 0; i--) {
      this.pendingWaveSpawns[i].delay -= dt;
      if (this.pendingWaveSpawns[i].delay <= 0) {
        this.queueBotWithPortal(this.pendingWaveSpawns[i].type);
        this.pendingWaveSpawns.splice(i, 1);
      }
    }

    if (this.pendingWaveSpawns.length === 0 && this.spawners.length === 0 && this.bots.length === 0) {
      if (this.waveDelayTimer <= 0) {
        this.waveDelayTimer = 2.0;
        // Restore +40 HP on wave clear so multi-wave Onslaught stays fair and rewarding!
        if (this.player?.alive) {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);
          this.emitHud();
        }
        if (!this.waveHurtFlag && this.player?.alive) {
          this.score += 200;
          this.callbacks.onBanner(t('waveCleared'), t('flawlessBonus'), 1700);
        } else {
          this.callbacks.onBanner(t('waveCleared'), undefined, 1500);
        }
        sound.playPowerup('health');
      } else {
        this.waveDelayTimer -= dt;
        if (this.waveDelayTimer <= 0) {
          this.startOnslaughtWave(this.wave + 1);
        }
      }
    }
  }

  private stepLastStand(dt: number): void {
    this.lsBotTimer -= dt;
    if (this.lsBotTimer <= 0) {
      this.spawnLastStandBot();
      this.lsBotInterval = Math.max(0.75, this.lsBotInterval * 0.98);
      this.lsBotTimer = this.lsBotInterval;
      this.wave = Math.max(1, Math.floor(this.kills / 5) + 1);
    }
  }

  private stepMeteorShower(dt: number): void {
    this.meteorDropTimer -= dt;
    if (this.meteorDropTimer <= 0) {
      this.dropMeteorCluster();
      this.meteorDropTimer = (0.9 + 0.25 * Math.random()) * this.meteorTime;
    }
    this.meteorDecTimer -= dt;
    if (this.meteorDecTimer <= 0) {
      this.meteorTime = Math.max(0.32, this.meteorTime * 0.9);
      this.meteorDecTimer = 2.5;
    }
  }

  /** King of the Hill (kingofthehill.py): Hold the central flag zone for 30s! */
  private stepKingOfTheHill(dt: number): void {
    if (!this.kothFlag || !this.player || !this.player.alive) return;

    // Wave flag gently in the alpine breeze
    this.kothFlag.cloth.rotation.y = Math.sin(this.matchElapsed * 5.2) * 0.22;

    // Continuous challenger spawns
    this.kothSpawnTimer -= dt;
    if (this.kothSpawnTimer <= 0 && this.bots.length + this.spawners.length < 5) {
      const pool: BotArchetypeId[] =
        this.kothHoldRemaining > 20
          ? ['BrawlerBot', 'BomberBot']
          : this.kothHoldRemaining > 10
            ? ['ChargerBot', 'BrawlerBotPro', 'TriggerBot', 'StickyBot']
            : ['ChargerBotProShielded', 'BomberBotPro', 'StickyBot', 'ExplodeyBot'];
      this.queueBotWithPortal(pool[Math.floor(Math.random() * pool.length)]);
      this.kothSpawnTimer = 3.2;
    }

    const flagPos = this.kothFlag.group.position;
    const playerIn = Math.hypot(this.player.pos.x - flagPos.x, this.player.pos.z - flagPos.z) < 2.75;
    const botIn = this.bots.some(
      (b) => b.alive && Math.hypot(b.pos.x - flagPos.x, b.pos.z - flagPos.z) < 2.75,
    );

    const clothMat = this.kothFlag.cloth.material as THREE.MeshStandardMaterial;
    const ringMat = this.kothFlag.zoneRing.material as THREE.MeshBasicMaterial;

    if (playerIn && !botIn) {
      clothMat.color.setHex(0x2ce4ff);
      ringMat.color.setHex(0x2ce4ff);
      this.kothTickAccum += dt;
      if (this.kothTickAccum >= 1.0) {
        this.kothTickAccum -= 1.0;
        this.kothHoldRemaining = Math.max(0, this.kothHoldRemaining - 1);
        this.score += 65;
        sound.playBeep(this.kothHoldRemaining <= 5);
        this.spawnPopupAt(flagPos, `🚩 ${this.kothHoldRemaining}s`, '#2ce4ff');
        if (this.kothHoldRemaining <= 0) {
          this.score += 500;
          sound.playWaveHorn(true);
          this.finishMatch(true);
        }
      }
    } else if (playerIn && botIn) {
      clothMat.color.setHex(0xfacc15);
      ringMat.color.setHex(0xfacc15);
    } else {
      clothMat.color.setHex(0xffffff);
      ringMat.color.setHex(0xffffff);
    }
  }

  /** Free-For-All Arena Brawl (deathmatch.py): Rivals fight each other + you! */
  private stepFfaBrawl(dt: number): void {
    if (this.bots.length + this.spawners.length < 5) {
      this.ffaRespawnTimer -= dt;
      if (this.ffaRespawnTimer <= 0) {
        const pool: BotArchetypeId[] = ['BomberBot', 'BrawlerBot', 'TriggerBot', 'StickyBot', 'ChargerBot', 'BomberBotPro'];
        this.queueBotWithPortal(pool[Math.floor(Math.random() * pool.length)]);
        this.ffaRespawnTimer = 2.0;
      }
    }
  }

  /** Live ambient atmosphere particles per arena (snowflakes, golden fireflies, embers) */
  private stepAmbientVfx(dt: number): void {
    if (this.quality === 'low') return;
    this.ambientSpawnAccum += dt;
    const interval = this.arenaDef.id === 'lake_frigid' ? 0.08 : 0.28;
    if (this.ambientSpawnAccum < interval) return;
    this.ambientSpawnAccum = 0;

    const isSnow = this.arenaDef.id === 'lake_frigid';
    const isEmber = this.arenaDef.id === 'rampage' || this.arenaDef.id === 'courtyard';
    const color = isSnow ? 0xffffff : isEmber ? 0xff9f43 : 0xfef08a;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isSnow ? 0.85 : 0.72 });
    const m = new THREE.Mesh(sharedVfxGeo.sphere, mat);
    const x = (Math.random() * 2 - 1) * (this.arenaDef.radiusX + 1.5);
    const z = (Math.random() * 2 - 1) * (this.arenaDef.radiusZ + 1.5);
    const y = isSnow ? 10.5 : isEmber ? 0.2 : 0.8 + Math.random() * 2.5;
    m.position.set(x, y, z);
    this.scene.add(m);

    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, isSnow ? -2.4 : 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.9),
      rotVel: new THREE.Vector3(),
      age: 0,
      maxAge: isSnow ? 4.2 : 2.6,
      scaleStart: isSnow ? 0.26 : 0.18,
      scaleEnd: 0.05,
      gravityMult: 0,
    });
  }

  private stepPlayerInput(p: FighterEntity, dt: number): void {
    if (p.stunTimer > 0 || p.freezeTimer > 0) return;

    let mx = this.joyX;
    let mz = this.joyZ;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;

    const len = Math.hypot(mx, mz);
    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    const baseSpeed = p.heldFighter ? 5.0 : sprinting ? 8.2 : 6.0;
    const isIce = Boolean(this.arenaDef.slippery);

    if (len > 0.08) {
      const nx = mx / Math.max(1, len);
      const nz = mz / Math.max(1, len);
      // Real Lake Frigid slippery ice physics (maps.py) vs crisp normal traction!
      const accel = p.onGround ? (isIce ? 5.2 : 32) : 19;
      p.vel.x += (nx * baseSpeed - p.vel.x) * Math.min(1, accel * dt);
      p.vel.z += (nz * baseSpeed - p.vel.z) * Math.min(1, accel * dt);
      p.facingAngle = Math.atan2(nx, nz);
    } else if (p.onGround) {
      const drag = Math.exp(-(isIce ? 1.4 : 10) * dt);
      p.vel.x *= drag;
      p.vel.z *= drag;
    }

    // 3D Parabolic Aim Trajectory Arc + Fuse-Reactive Landing Reticle!
    if (this.aimReticle) {
      if (p.heldBomb && !p.heldBomb.exploded) {
        const dirX = Math.sin(p.facingAngle);
        const dirZ = Math.cos(p.facingAngle);
        const moveBoost = Math.hypot(p.vel.x, p.vel.z);
        const power = 9.2 + moveBoost * 0.75;
        const vx = dirX * power + p.vel.x * 0.25;
        const vy = 5.8 + moveBoost * 0.2;
        const vz = dirZ * power + p.vel.z * 0.25;
        const sx = p.pos.x + dirX * 0.72;
        const sy = p.pos.y + 1.4;
        const sz = p.pos.z + dirZ * 0.72;

        // Solve sy + vy*t - 0.5*G*t^2 = 0 for exact flight time
        const disc = vy * vy + 2 * GRAVITY * sy;
        const tLand = (vy + Math.sqrt(Math.max(0, disc))) / GRAVITY;

        const fuse = p.heldBomb.fuseLeft ?? 3.0;
        const arcColor = fuse < 0.85 ? 0xff3b30 : fuse < 1.5 ? 0xfacc15 : 0x38bdf8;
        (this.aimReticle.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
        this.aimReticle.position.set(sx + vx * tLand, 0.05, sz + vz * tLand);
        this.aimReticle.scale.setScalar(fuse < 0.85 ? 1.1 + Math.sin(performance.now() * 0.03) * 0.2 : 1.0);
        this.aimReticle.visible = true;

        this.aimArcDots.forEach((dot, idx) => {
          const frac = (idx + 1) / (this.aimArcDots.length + 1);
          const tt = tLand * frac;
          dot.position.set(sx + vx * tt, Math.max(0.15, sy + vy * tt - 0.5 * GRAVITY * tt * tt), sz + vz * tt);
          (dot.material as THREE.MeshBasicMaterial).color.setHex(arcColor);
          dot.visible = true;
        });
      } else {
        this.aimReticle.visible = false;
        for (const dot of this.aimArcDots) dot.visible = false;
      }
    }

    // Golden Grab-Range Highlight Ring under nearest grabbable bot / TNT / bomb
    if (this.grabHighlight) {
      if (p.heldBomb || p.heldFighter || this.mode === 'meteor_shower') {
        this.grabHighlight.visible = false;
      } else {
        let bestPos: THREE.Vector3 | null = null;
        let bestD = 2.25;
        for (const b of this.bombs) {
          if (b.exploded || b.heldBy || b.stuckTo || b.type === 'land_mine') continue;
          const d = b.pos.distanceTo(p.pos);
          if (d < bestD) {
            bestD = d;
            bestPos = b.pos;
          }
        }
        if (!bestPos) {
          for (const bot of this.bots) {
            if (!bot.alive || bot.carriedBy || bot.isBoss) continue;
            const d = bot.pos.distanceTo(p.pos);
            if (d < bestD) {
              bestD = d;
              bestPos = bot.pos;
            }
          }
        }
        if (bestPos) {
          this.grabHighlight.position.set(bestPos.x, 0.06, bestPos.z);
          this.grabHighlight.rotation.z += dt * 3;
          this.grabHighlight.visible = true;
        } else {
          this.grabHighlight.visible = false;
        }
      }
    }
  }

  private stepBotAI(bot: FighterEntity, dt: number): void {
    const arch = bot.archetype;
    if (!arch || bot.stunTimer > 0 || bot.freezeTimer > 0 || bot.carriedBy) return;

    // Pick target: in live menu demo or FFA Brawl, bots fight nearest fighter (including other bots!)
    let targetPos: THREE.Vector3 | null = null;
    if (bot.isMenuDemo || bot.isFfaRival) {
      let bestDist = Infinity;
      const candidates =
        bot.isFfaRival && this.player && this.player.alive ? [this.player, ...this.bots] : this.bots;
      for (const other of candidates) {
        if (other.id === bot.id || !other.alive) continue;
        const d = other.pos.distanceTo(bot.pos);
        if (d < bestDist) {
          bestDist = d;
          targetPos = other.pos;
        }
      }
    } else if (this.player && this.player.alive) {
      targetPos = this.player.pos;
    }
    if (!targetPos) return;

    const toTarget = targetPos.clone().sub(bot.pos);
    toTarget.y = 0;
    const dist = toTarget.length();
    const dir = dist > 0.01 ? toTarget.normalize() : new THREE.Vector3(0, 0, 1);

    const edgeFactor = this.arenaEdgeRatio(bot.pos.x, bot.pos.z);
    const moveDir = dir.clone();
    if (edgeFactor > 0.82) {
      const inward = new THREE.Vector3(-bot.pos.x, 0, -bot.pos.z).normalize();
      moveDir.lerp(inward, 0.76).normalize();
    }

    bot.facingAngle = Math.atan2(moveDir.x, moveDir.z);

    // Fair periodic punch roll (every 0.45s, NOT every frame!) so bots never instant-frame stun-lock
    if (dist < 1.8 && bot.punchCooldown <= 0) {
      bot.aiPunchRollTimer -= dt;
      if (bot.aiPunchRollTimer <= 0) {
        bot.aiPunchRollTimer = 0.45;
        if (Math.random() < arch.punchiness) {
          this.executePunch(bot);
        }
      }
    }

    // Fair telegraphed bomb throw: bot pulls bomb overhead for 0.45s before throwing with slight natural scatter!
    if (bot.heldBomb && bot.aiWindupTimer > 0) {
      bot.aiWindupTimer -= dt;
      if (bot.aiWindupTimer <= 0) {
        const scatter = (Math.random() - 0.5) * 0.28;
        bot.facingAngle = Math.atan2(dir.x, dir.z) + scatter;
        this.throwHeldBomb(bot);
      }
    } else if (arch.throwiness > 0 && !bot.heldBomb && dist >= arch.throwDistMin * 0.55 && dist <= arch.throwDistMax + 1.5) {
      bot.aiThrowTimer -= dt * arch.throwRate;
      if (bot.aiThrowTimer <= 0) {
        bot.aiThrowTimer = (2.4 + Math.random() * 1.6) / Math.max(0.5, arch.throwRate);
        const bomb = this.spawnBomb({
          type: arch.bombType,
          owner: bot,
          pos: bot.pos.clone().add(new THREE.Vector3(0, 1.9, 0)),
          vel: new THREE.Vector3(),
        });
        bomb.heldBy = bot;
        bot.heldBomb = bomb;
        bot.aiWindupTimer = 0.45; // Visible overhead telegraph!
      }
    }

    const shouldAdvance = arch.throwiness === 0 || dist > arch.throwDistMin || arch.startCursed;
    const fairBotSpeed = arch.speed * (bot.isMenuDemo ? 1.0 : 0.86);
    if (shouldAdvance && bot.onGround && bot.aiWindupTimer <= 0) {
      bot.vel.x += (moveDir.x * fairBotSpeed - bot.vel.x) * Math.min(1, 9 * dt);
      bot.vel.z += (moveDir.z * fairBotSpeed - bot.vel.z) * Math.min(1, 9 * dt);
    } else if (bot.onGround) {
      bot.vel.x *= Math.exp(-6 * dt);
      bot.vel.z *= Math.exp(-6 * dt);
    }
  }

  private stepFighterPhysics(f: FighterEntity, dt: number): void {
    if (f.invincibleTimer > 0) {
      f.invincibleTimer -= dt;
      // Visible blink during post-hit i-frames on player!
      if (f.isPlayer) {
        f.rig.body.visible = f.invincibleTimer <= 0 || Math.floor(f.invincibleTimer * 18) % 2 === 0;
      }
    } else if (f.isPlayer) {
      f.rig.body.visible = true;
    }
    if (f.stunImmuneTimer > 0) f.stunImmuneTimer -= dt;
    if (f.punchCooldown > 0) f.punchCooldown -= dt;
    if (f.punchAnim > 0) f.punchAnim -= dt;
    if (f.stunTimer > 0) f.stunTimer -= dt;

    if (f.freezeTimer > 0) {
      f.freezeTimer -= dt;
      if (f.freezeTimer <= 0) f.rig.iceMesh.visible = false;
    }

    if (f.boxingGlovesTimer > 0 && f.isPlayer) {
      f.boxingGlovesTimer -= dt;
      if (f.boxingGlovesTimer <= 0) {
        f.rig.leftGlove.visible = false;
        f.rig.rightGlove.visible = false;
      }
    }

    if (f.tripleBombTimer > 0) {
      f.tripleBombTimer -= dt;
      if (f.tripleBombTimer <= 0) f.maxBombs = 1;
    }

    if (f.bombTypeTimer > 0) {
      f.bombTypeTimer -= dt;
      if (f.bombTypeTimer <= 0) f.bombType = 'normal';
    }

    if (f.curseTimer !== null) {
      f.curseTimer -= dt;
      f.rig.curseRing.rotation.z += dt * 7;
      if (f.curseTimer <= 0) {
        f.curseTimer = null;
        const curseBlast = this.spawnBomb({
          type: 'normal',
          owner: f.isPlayer ? null : f,
          pos: f.pos.clone().add(new THREE.Vector3(0, 0.8, 0)),
          vel: new THREE.Vector3(),
        });
        this.explodeBomb(curseBlast);
        this.killFighter(f, false);
        return;
      }
    }

    if (f.carriedBy && f.carriedBy.alive) {
      f.pos.set(f.carriedBy.pos.x, f.carriedBy.pos.y + 1.9, f.carriedBy.pos.z);
      f.vel.set(0, 0, 0);
      f.rig.root.position.copy(f.pos);
      f.rig.root.rotation.y = f.carriedBy.facingAngle;
      return;
    }

    f.vel.y -= GRAVITY * dt;
    f.pos.addScaledVector(f.vel, dt);

    const onArena = this.isOnArena(f.pos.x, f.pos.z);
    if (onArena && f.pos.y <= FLOOR_Y && f.vel.y <= 0 && f.pos.y > -1.3) {
      f.pos.y = FLOOR_Y;
      f.vel.y = 0;
      f.onGround = true;
      f.ragdollSpin *= 0.6;
      if (f.stunTimer > 0) {
        f.vel.x *= Math.exp(-5 * dt);
        f.vel.z *= Math.exp(-5 * dt);
      }
    } else if (!onArena) {
      f.onGround = false;
    }

    const others = f.isPlayer ? this.bots : this.player ? [this.player, ...this.bots] : this.bots;
    for (const o of others) {
      if (o.id === f.id || !o.alive || o.carriedBy) continue;
      const dx = f.pos.x - o.pos.x;
      const dz = f.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 0.96 && Math.abs(f.pos.y - o.pos.y) < 1.2) {
        const push = (0.96 - d) * 8 * dt;
        f.pos.x += (dx / d) * push;
        f.pos.z += (dz / d) * push;
      }
    }

    if (f.pos.y < KILL_Y) {
      this.killFighter(f, true);
      return;
    }

    // Articulated character animation + squash-stretch + dizzy stars + ragdoll tumble!
    f.rig.root.position.copy(f.pos);
    f.rig.root.rotation.y = f.facingAngle;
    f.rig.shadow.visible = onArena && f.pos.y >= -0.2;
    f.rig.shadow.position.y = Math.max(0.025, FLOOR_Y - f.pos.y + 0.025);
    if (f.rig.hpBarGroup.visible) {
      f.rig.hpBarGroup.lookAt(this.camera.position);
    }

    const speed = Math.hypot(f.vel.x, f.vel.z);
    if (speed > 0.35 && f.onGround && f.freezeTimer <= 0 && f.stunTimer <= 0) {
      f.walkPhase += dt * (8.5 + speed * 1.45);
      const swing = Math.sin(f.walkPhase) * 0.65;
      f.rig.leftLeg.rotation.x = swing;
      f.rig.rightLeg.rotation.x = -swing;
      f.rig.body.position.y = Math.abs(Math.sin(f.walkPhase)) * 0.11;
      f.rig.body.rotation.x = Math.min(0.24, speed * 0.028); // Lean forward into run!
    } else {
      f.rig.leftLeg.rotation.x = 0;
      f.rig.rightLeg.rotation.x = 0;
      f.rig.body.position.y = 0;
      f.rig.body.rotation.x = 0;
    }

    // Arms pose: overhead hold / spinning haymaker / punch / run swing
    if (f.heldBomb || f.heldFighter) {
      f.rig.leftArm.rotation.x = -Math.PI * 0.92;
      f.rig.rightArm.rotation.x = -Math.PI * 0.92;
    } else if (f.punchAnim > 0) {
      const pFrac = f.punchAnim / 0.26;
      f.rig.rightArm.rotation.x = -Math.PI * 0.55 * Math.sin(pFrac * Math.PI);
      f.rig.leftArm.rotation.x = 0.4;
      if (f.spinPunch) {
        f.rig.body.rotation.y = (1 - pFrac) * Math.PI * 2;
      }
    } else {
      f.rig.body.rotation.y = 0;
      const armSwing = speed > 0.35 && f.onGround ? Math.sin(f.walkPhase) * 0.55 : 0;
      f.rig.leftArm.rotation.x = -armSwing;
      f.rig.rightArm.rotation.x = armSwing;
    }

    // Stunned dizzy stars & airborne ragdoll tumble!
    f.rig.dizzyRing.visible = f.stunTimer > 0 && f.freezeTimer <= 0;
    if (f.rig.dizzyRing.visible) {
      f.rig.dizzyRing.rotation.y += dt * 6;
    }
    if (!f.onGround && Math.abs(f.ragdollSpin) > 0.5) {
      f.rig.body.rotation.z += f.ragdollSpin * dt;
    } else {
      f.rig.body.rotation.z = f.stunTimer > 0 ? Math.sin(performance.now() * 0.025) * 0.28 : 0;
    }
  }

  private stepBombs(dt: number): void {
    const allFighters: FighterEntity[] = [...this.bots];
    if (this.player) allFighters.push(this.player);

    for (const b of this.bombs) {
      if (b.exploded) continue;
      b.age += dt;

      if (!b.armed && b.age >= 0.2 && !b.heldBy) {
        b.armed = true;
        if (b.type === 'land_mine' && !this.inMenu) sound.playBeep(true);
      }

      if (b.fuseLeft !== null) {
        b.fuseLeft -= dt;
        if (b.fuseLeft <= 0) {
          this.explodeBomb(b);
          continue;
        }
      }

      if (b.heldBy && b.heldBy.alive) {
        b.pos.set(b.heldBy.pos.x, b.heldBy.pos.y + 1.92, b.heldBy.pos.z);
        b.vel.set(0, 0, 0);
      } else if (b.stuckTo && b.stuckTo.alive) {
        b.pos.copy(b.stuckTo.pos).add(b.stuckOffset);
        b.vel.set(0, 0, 0);
      } else {
        b.vel.y -= GRAVITY * dt;
        b.pos.addScaledVector(b.vel, dt);

        if (b.targetRing) {
          b.targetRing.position.set(b.pos.x, 0.04, b.pos.z);
          const s = Math.max(0.4, 1.4 - b.pos.y * 0.06);
          b.targetRing.scale.setScalar(s);
        }

        const onArena = this.isOnArena(b.pos.x, b.pos.z);
        const radius = b.type === 'tnt' ? 0.54 : b.type === 'land_mine' ? 0.14 : 0.42;

        if (onArena && b.pos.y <= FLOOR_Y + radius && b.vel.y <= 0 && b.pos.y > -1.2) {
          b.pos.y = FLOOR_Y + radius;
          if (b.targetRing) {
            this.scene.remove(b.targetRing);
            b.targetRing = undefined;
          }
          if (b.type === 'impact' && b.armed) {
            this.explodeBomb(b);
            continue;
          }
          if (b.type === 'sticky') {
            b.vel.set(0, 0, 0);
            if (!this.inMenu) sound.playSplat();
          } else {
            b.vel.y = Math.abs(b.vel.y) > 2.2 ? -b.vel.y * 0.42 : 0;
            b.vel.x *= 0.84;
            b.vel.z *= 0.84;
          }
        }

        if (!b.heldBy && b.age > 0.16) {
          for (const f of allFighters) {
            if (!f.alive || (f.id === b.ownerId && b.age < 0.45)) continue;
            const d = b.pos.distanceTo(f.pos.clone().add(new THREE.Vector3(0, 0.85, 0)));
            if (d < 0.94) {
              if ((b.type === 'impact' || b.type === 'land_mine') && b.armed) {
                this.explodeBomb(b);
                break;
              } else if (b.type === 'sticky' && !b.stuckTo) {
                b.stuckTo = f;
                b.stuckOffset.set(0, 1.08, 0.36);
                if (!this.inMenu) sound.playSplat();
                break;
              }
            }
          }
          if (b.exploded) continue;
        }
      }

      if (b.pos.y < KILL_Y - 2) {
        b.exploded = true;
        this.scene.remove(b.mesh);
        if (b.targetRing) this.scene.remove(b.targetRing);
        continue;
      }

      b.mesh.position.copy(b.pos);
      if (b.type !== 'land_mine' && b.type !== 'tnt' && !b.stuckTo) {
        b.mesh.rotation.x += b.vel.z * dt * 1.4;
        b.mesh.rotation.z -= b.vel.x * dt * 1.4;
      }

      // Physically shorten rope fuse + emit live orange sparks!
      const fuse = b.mesh.getObjectByName('fuse');
      const spark = b.mesh.getObjectByName('spark') ?? b.mesh.getObjectByName('led');
      if (fuse && b.fuseLeft !== null) {
        const frac = Math.max(0.15, b.fuseLeft / b.initialFuse);
        fuse.scale.y = 0.26 * frac;
        if (spark) {
          spark.position.y = 0.43 + 0.05 + 0.22 * frac;
        }
      }
      if (spark) {
        const fast = b.fuseLeft !== null && b.fuseLeft < 1.0 ? 32 : 16;
        const pulse = 0.9 + 0.55 * Math.sin(b.age * fast);
        spark.scale.setScalar(b.type === 'impact' ? 0.36 * (0.9 + pulse * 0.14) : 1.15 * pulse);
        spark.rotation.y += dt * 10;
      }
    }

    this.bombs = this.bombs.filter((b) => !b.exploded);
  }

  private stepPowerups(dt: number): void {
    for (const pu of this.powerups) {
      if (pu.collected) continue;
      pu.age += dt;
      if (pu.age >= POWERUP_EXPIRE_TIME) {
        pu.collected = true;
        this.scene.remove(pu.mesh);
        continue;
      }

      pu.vel.y -= GRAVITY * 0.7 * dt;
      pu.pos.addScaledVector(pu.vel, dt);
      if (pu.pos.y <= FLOOR_Y + 0.5) {
        pu.pos.y = FLOOR_Y + 0.5;
        pu.vel.y = Math.abs(pu.vel.y) > 1.5 ? -pu.vel.y * 0.38 : 0;
      }

      pu.mesh.position.copy(pu.pos);
      pu.mesh.rotation.y += dt * 2.0;

      if (pu.age >= POWERUP_FLASH_TIME) {
        pu.mesh.visible = Math.floor(pu.age * 14) % 2 === 0;
      }

      if (this.player && this.player.alive) {
        const d = pu.pos.distanceTo(this.player.pos.clone().add(new THREE.Vector3(0, 0.78, 0)));
        if (d < 1.2) {
          pu.collected = true;
          this.scene.remove(pu.mesh);
          this.applyPowerup(this.player, pu.type);
        }
      }
    }
    this.powerups = this.powerups.filter((p) => !p.collected);
  }

  /** Volumetric cartoon explosion: glowing fireball core + billowing tan/grey smoke puffs */
  private spawnVolumetricFireball(pos: THREE.Vector3, type: BombType, dense: number): void {
    const isTnt = type === 'tnt';
    const isIce = type === 'ice';

    // Core flash spheres
    const coreCount = Math.max(3, Math.round((isTnt ? 9 : 5) * dense));
    for (let i = 0; i < coreCount; i++) {
      const col = isIce ? (i % 2 === 0 ? 0xe0f2fe : 0x38bdf8) : i % 2 === 0 ? 0xfff07c : 0xff6b1a;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
      const m = new THREE.Mesh(sharedVfxGeo.sphere, mat);
      m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.25 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8));
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 2.5 + Math.random() * 4, (Math.random() - 0.5) * 4),
        rotVel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.34 + Math.random() * 0.18,
        scaleStart: isTnt ? 2.4 : 1.5,
        scaleEnd: isTnt ? 4.4 : 2.6,
        gravityMult: -0.1,
      });
    }

    // Billowing warm cream/grey smoke clouds (just like the preview!)
    const smokeCount = Math.max(4, Math.round((isTnt ? 11 : 6) * dense));
    for (let i = 0; i < smokeCount; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: isIce ? 0xdbeafe : 0xe7d9c6,
        roughness: 0.95,
        transparent: true,
        opacity: 0.85,
      });
      const m = new THREE.Mesh(sharedVfxGeo.sphere, mat);
      const a = (i / smokeCount) * Math.PI * 2;
      m.position.copy(pos).add(new THREE.Vector3(Math.cos(a) * 0.7, 0.4, Math.sin(a) * 0.7));
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * (2.5 + Math.random() * 2), 2.8 + Math.random() * 2.5, Math.sin(a) * (2.5 + Math.random() * 2)),
        rotVel: new THREE.Vector3(),
        age: 0,
        maxAge: 0.65 + Math.random() * 0.35,
        scaleStart: isTnt ? 1.8 : 1.2,
        scaleEnd: isTnt ? 3.5 : 2.3,
        gravityMult: -0.08,
      });
    }
  }

  /** Tumbling 3D cube shatter debris (PVZ 3D & BombSquad signature juice!) */
  private spawnCubeDebris(pos: THREE.Vector3, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.55,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(sharedVfxGeo.cube, mat);
      m.position.copy(pos);
      m.castShadow = this.quality === 'high';
      this.scene.add(m);
      const speed = 3.5 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(theta) * speed, 4 + Math.random() * 8, Math.sin(theta) * speed),
        rotVel: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12),
        age: 0,
        maxAge: 0.55 + Math.random() * 0.45,
        scaleStart: 0.7 + Math.random() * 0.85,
        scaleEnd: 0.1,
        gravityMult: 0.85,
      });
    }
  }

  private spawnShockwave(pos: THREE.Vector3, radius: number, color: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(sharedVfxGeo.ring, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, Math.max(0.08, pos.y), pos.z);
    ring.scale.setScalar(0.2);
    this.scene.add(ring);
    this.shockwaves.push({ mesh: ring, age: 0, maxAge: 0.34, maxRadius: radius });
  }

  private spawnScorch(x: number, z: number, radius: number, isIce: boolean): void {
    const mat = new THREE.MeshBasicMaterial({
      map: getScorchTexture(isIce),
      transparent: true,
      opacity: isIce ? 0.78 : 0.72,
      depthWrite: false,
    });
    const m = new THREE.Mesh(sharedVfxGeo.scorch, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI * 2;
    m.position.set(x, 0.025, z);
    m.scale.setScalar(radius * 1.15);
    this.scene.add(m);
    this.scorches.push({ mesh: m, age: 0, maxAge: 10.0 });
  }

  private stepVfx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= GRAVITY * p.gravityMult * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      const frac = p.age / p.maxAge;
      const s = p.scaleStart + (p.scaleEnd - p.scaleStart) * frac;
      p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.Material & { opacity: number }).opacity = 1 - frac;
    }

    for (let i = this.blastLights.length - 1; i >= 0; i--) {
      const bl = this.blastLights[i];
      bl.age += dt;
      if (bl.age >= bl.maxAge) {
        this.scene.remove(bl.light);
        this.blastLights.splice(i, 1);
        continue;
      }
      const frac = bl.age / bl.maxAge;
      bl.light.intensity = bl.peakIntensity * Math.pow(1 - frac, 2);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
        continue;
      }
      const frac = sw.age / sw.maxAge;
      sw.mesh.scale.setScalar(0.2 + sw.maxRadius * frac);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.85;
    }

    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.age += dt;
      if (sc.age >= sc.maxAge) {
        this.scene.remove(sc.mesh);
        this.scorches.splice(i, 1);
        continue;
      }
      if (sc.age > 3.0) {
        const fade = 1 - (sc.age - 3.0) / (sc.maxAge - 3.0);
        (sc.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade * 0.44);
      }
    }
  }

  private updateCamera(dt: number): void {
    const targetX = this.player ? this.player.pos.x * 0.34 : 0;
    const targetZ = this.player ? this.player.pos.z * 0.28 : 0;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.01) {
      shakeX = (Math.random() * 2 - 1) * this.cameraShake * 0.72;
      shakeY = (Math.random() * 2 - 1) * this.cameraShake * 0.58;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.4);
    }

    const desiredPos = new THREE.Vector3(targetX + shakeX, 13.8 + shakeY, targetZ + 15.6);
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 6));
    this.camera.lookAt(targetX * 0.62, 0.4, targetZ * 0.52);
  }

  private isOnArena(x: number, z: number): boolean {
    if (this.arenaDef.shape === 'circle') {
      const nx = x / this.arenaDef.radiusX;
      const nz = z / this.arenaDef.radiusZ;
      return nx * nx + nz * nz <= 1.0;
    }
    if (this.arenaDef.shape === 'bridge') {
      const absX = Math.abs(x);
      const absZ = Math.abs(z);
      if (absX > this.arenaDef.radiusX) return false;
      const startX = this.arenaDef.islandStartX ?? 4.4;
      const bridgeZ = this.arenaDef.bridgeHalfZ ?? 2.35;
      if (absX >= startX) return absZ <= this.arenaDef.radiusZ;
      return absZ <= bridgeZ;
    }
    return Math.abs(x) <= this.arenaDef.radiusX && Math.abs(z) <= this.arenaDef.radiusZ;
  }

  private arenaEdgeRatio(x: number, z: number): number {
    if (this.arenaDef.shape === 'circle') {
      return Math.hypot(x / this.arenaDef.radiusX, z / this.arenaDef.radiusZ);
    }
    if (this.arenaDef.shape === 'bridge') {
      const absX = Math.abs(x);
      const absZ = Math.abs(z);
      const startX = this.arenaDef.islandStartX ?? 4.4;
      const bridgeZ = this.arenaDef.bridgeHalfZ ?? 2.35;
      if (absX < startX) return absZ / bridgeZ;
      return Math.max(absX / this.arenaDef.radiusX, absZ / this.arenaDef.radiusZ);
    }
    return Math.max(Math.abs(x) / this.arenaDef.radiusX, Math.abs(z) / this.arenaDef.radiusZ);
  }

  private spawnPopupAt(worldPos: THREE.Vector3, text: string, color = '#ffd166'): void {
    const projected = worldPos.clone().add(new THREE.Vector3(0, 1.9, 0)).project(this.camera);
    if (projected.z > 1) return;
    const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    this.callbacks.onPopup(sx, sy, text, color);
  }

  private emitHud(): void {
    const p = this.player;
    const bombIcon = p && p.landMineCount > 0 ? '🔺' : BOMB_SPECS[p?.bombType ?? 'normal'].icon;
    const bombInfo =
      p && p.landMineCount > 0
        ? `×${p.landMineCount}`
        : p && p.curseTimer !== null
          ? `💀 ${p.curseTimer.toFixed(1)}s`
          : `×${p?.maxBombs ?? 1}${p && p.boxingGlovesTimer > 0 ? ' 🥊' : ''}`;

    const waveVal =
      this.mode === 'meteor_shower'
        ? Math.floor(this.matchElapsed)
        : this.mode === 'king_of_the_hill'
          ? this.kothHoldRemaining
          : this.mode === 'ffa'
            ? this.kills
            : this.wave;
    const waveLabel =
      this.mode === 'meteor_shower'
        ? t('survived')
        : this.mode === 'king_of_the_hill'
          ? t('flagTimer')
          : this.mode === 'ffa'
            ? t('ffaGoal')
            : t('wave');

    const buffs: ActiveBuff[] = [];
    if (p && p.alive) {
      if (p.boxingGlovesTimer > 0 && p.boxingGlovesTimer < 100) {
        buffs.push({ icon: '🥊', secs: Math.ceil(p.boxingGlovesTimer), pct: (p.boxingGlovesTimer / 18) * 100, color: '#ff5b45' });
      }
      if (p.tripleBombTimer > 0) {
        buffs.push({ icon: '💣×3', secs: Math.ceil(p.tripleBombTimer), pct: (p.tripleBombTimer / 18) * 100, color: '#fb923c' });
      }
      if (p.bombTypeTimer > 0) {
        buffs.push({ icon: BOMB_SPECS[p.bombType].icon, secs: Math.ceil(p.bombTypeTimer), pct: (p.bombTypeTimer / 16) * 100, color: '#38bdf8' });
      }
      if (p.curseTimer !== null) {
        buffs.push({ icon: '💀', secs: Math.ceil(p.curseTimer), pct: (p.curseTimer / 5) * 100, color: '#d946ef' });
      }
    }

    const activeBoss = this.bots.find((b) => b.alive && b.isBoss);
    const boss: BossHudInfo | null = activeBoss
      ? {
          name: activeBoss.displayName,
          hpPct: Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100),
          shieldPct: Math.max(0, (activeBoss.shield / activeBoss.maxShield) * 100),
        }
      : null;

    this.callbacks.onHudUpdate({
      score: this.score,
      wave: waveVal,
      waveLabel,
      hpPct: p ? Math.max(0, (p.hp / p.maxHp) * 100) : 0,
      shieldPct: p ? Math.max(0, (p.shield / p.maxShield) * 100) : 0,
      bombIcon,
      bombInfo,
      cursedTimer: p?.curseTimer ?? null,
      buffs,
      boss,
    });
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
