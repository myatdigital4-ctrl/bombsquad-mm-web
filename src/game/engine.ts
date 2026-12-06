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
  ONSLAUGHT_WAVES,
  OnslaughtPreset,
  PLAYABLE_CHARACTERS,
  POWERUP_DISTRIBUTION,
  POWERUP_EXPIRE_TIME,
  POWERUP_FLASH_TIME,
  PowerupType,
} from './constants';
import {
  FighterRig,
  buildArenaGroup,
  createBombMesh,
  createFighterRig,
  createPowerupMesh,
} from './meshes';
import { t } from '../i18n/mm';

export interface HudSnapshot {
  score: number;
  wave: number;
  waveLabel: string;
  hpPct: number;
  shieldPct: number;
  bombIcon: string;
  bombInfo: string;
  cursedTimer: number | null;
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
  onMatchEnd: (result: MatchResult) => void;
}

interface FighterEntity {
  id: number;
  isPlayer: boolean;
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
  aiThinkTimer: number;
  aiThrowTimer: number;
  pointsMult: number;
  lastHitByPlayer: boolean;
  invincibleTimer: number;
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
  armed: boolean;
  exploded: boolean;
  stuckTo: FighterEntity | null;
  stuckOffset: THREE.Vector3;
  heldBy: FighterEntity | null;
  warnBeeped: boolean;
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

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  scaleStart: number;
  scaleEnd: number;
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
  sphere: new THREE.SphereGeometry(0.22, 8, 6),
  ring: new THREE.RingGeometry(0.65, 1.0, 28),
  scorch: new THREE.CircleGeometry(1, 22),
};

export class BombSquadEngine {
  private canvas: HTMLCanvasElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private arenaGroup: THREE.Group | null = null;
  private arenaDef: ArenaDef = ARENAS.doom_shroom;

  private running = false;
  private paused = false;
  private inMenu = true;
  private rafId = 0;
  private lastTime = 0;
  private nextEntityId = 1;

  // Match state
  private mode: GameMode = 'onslaught';
  private preset: OnslaughtPreset = 'training';
  private playerChar: CharacterDef = PLAYABLE_CHARACTERS[0];
  private score = 0;
  private wave = 1;
  private kills = 0;
  private timeScale = 1.0;
  private matchElapsed = 0;
  private waveHurtFlag = false;
  private matchEnded = false;
  private cameraShake = 0;
  private menuOrbitAngle = 0;

  // Entities
  private player: FighterEntity | null = null;
  private bots: FighterEntity[] = [];
  private bombs: BombEntity[] = [];
  private powerups: PowerupEntity[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private scorches: ScorchMark[] = [];

  // Mode timers
  private powerupTimer = 3.5;
  private lastPowerupType: PowerupType | null = null;
  private powerupPool: PowerupType[] = [];
  private tntRespawnTimer = 0;
  private waveDelayTimer = 0;
  private pendingWaveSpawns: Array<{ type: BotArchetypeId; delay: number }> = [];

  // Last Stand state (from thelaststand.py)
  private lsSpawnRates: Array<{ type: BotArchetypeId; spawnrate: number; increase: number; dincrease: number }> = [];
  private lsBotInterval = 3.0;
  private lsBotTimer = 1.0;

  // Meteor Shower state (from meteorshower.py)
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

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x160e30);
    this.scene.fog = new THREE.FogExp2(0x160e30, 0.017);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.5, 140);
    this.camera.position.set(0, 14.5, 16.5);
    this.camera.lookAt(0, 0.5, 0);

    this.setupLighting();
    this.buildPowerupPool();
    this.loadArena('doom_shroom');
    this.resize();
    this.bindInput();

    this.running = true;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3b1d5e, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d6, 1.55);
    sun.position.set(11, 20, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 55;
    const d = 16;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.001;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-14, 9, -12);
    this.scene.add(rim);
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

  public previewArenaForMode(mode: GameMode, preset: OnslaughtPreset): void {
    const arenaId = this.resolveArena(mode, preset);
    if (this.arenaDef.id !== arenaId) {
      this.loadArena(arenaId);
    }
  }

  private resolveArena(mode: GameMode, preset: OnslaughtPreset): ArenaId {
    if (mode === 'last_stand' || mode === 'meteor_shower') return 'rampage';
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
  }

  private clearEntities(): void {
    if (this.player) {
      this.scene.remove(this.player.rig.root);
      this.player = null;
    }
    for (const b of this.bots) this.scene.remove(b.rig.root);
    for (const b of this.bombs) this.scene.remove(b.mesh);
    for (const p of this.powerups) this.scene.remove(p.mesh);
    for (const pt of this.particles) this.scene.remove(pt.mesh);
    for (const sw of this.shockwaves) this.scene.remove(sw.mesh);
    for (const sc of this.scorches) this.scene.remove(sc.mesh);
    this.bots = [];
    this.bombs = [];
    this.powerups = [];
    this.particles = [];
    this.shockwaves = [];
    this.scorches = [];
    this.pendingWaveSpawns = [];
  }

  public startMatch(mode: GameMode, preset: OnslaughtPreset, character: CharacterDef): void {
    sound.unlock();
    this.clearEntities();
    this.mode = mode;
    this.preset = preset;
    this.playerChar = character;
    this.inMenu = false;
    this.paused = false;
    this.matchEnded = false;

    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.matchElapsed = 0;
    this.cameraShake = 0;
    this.lastPowerupType = null;
    this.waveHurtFlag = false;
    this.timeScale = mode === 'last_stand' ? 0.62 : 1.0; // thelaststand.py: slow_motion = True

    const arenaId = this.resolveArena(mode, preset);
    this.loadArena(arenaId);

    // Spawn player
    this.player = this.spawnFighter({
      isPlayer: true,
      color: character.color,
      highlight: character.highlight,
      style: character.style,
      pos: new THREE.Vector3(0, 1.2, 1.4),
      hp: 100,
    });

    if (mode === 'onslaught') {
      this.powerupTimer = 3.0;
      if (this.arenaDef.hasTnt && preset !== 'training') {
        this.spawnTntCrate();
      }
      this.startOnslaughtWave(1);
    } else if (mode === 'last_stand') {
      this.powerupTimer = 2.2;
      this.spawnTntCrate();
      this.lsSpawnRates = LAST_STAND_SPAWN_TABLE.map((s) => ({ ...s }));
      this.lsBotInterval = 2.8;
      this.lsBotTimer = 0.8;
      this.callbacks.onBanner(t('lastStandBanner'), t('lastStandSub'), 2600);
      sound.playWaveHorn(false);
      // Spawn initial pair like thelaststand.py
      this.spawnLastStandBot();
      this.spawnLastStandBot();
    } else if (mode === 'meteor_shower') {
      this.meteorTime = 2.0;
      this.meteorDropTimer = 1.4;
      this.meteorDecTimer = 2.5;
      this.callbacks.onBanner(t('meteorBanner'), t('meteorSub'), 2400);
      sound.playWaveHorn(false);
    }

    this.emitHud();
  }

  public returnToMenu(): void {
    this.clearEntities();
    this.inMenu = true;
    this.paused = false;
    this.matchEnded = false;
    this.timeScale = 1.0;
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
    color: number;
    highlight: number;
    style: CharacterDef['style'];
    pos: THREE.Vector3;
    hp: number;
    archetype?: BotArchetype;
  }): FighterEntity {
    const rig = createFighterRig(opts.color, opts.highlight, opts.style, opts.isPlayer);
    rig.root.position.copy(opts.pos);
    this.scene.add(rig.root);

    const arch = opts.archetype;
    const entity: FighterEntity = {
      id: this.nextEntityId++,
      isPlayer: opts.isPlayer,
      archetype: arch,
      rig,
      pos: opts.pos.clone(),
      vel: new THREE.Vector3(),
      facingAngle: opts.isPlayer ? 0 : Math.PI,
      hp: opts.hp,
      maxHp: opts.hp,
      shield: arch?.shield ? 65 : 0,
      maxShield: 65,
      alive: true,
      onGround: false,
      stunTimer: 0,
      freezeTimer: 0,
      curseTimer: arch?.startCursed ? 5.0 : null,
      punchCooldown: 0,
      punchAnim: 0,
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
      aiThinkTimer: 0.25 + Math.random() * 0.4,
      aiThrowTimer: 1.4 + Math.random() * 1.4,
      pointsMult: arch?.pointsMult ?? 1,
      lastHitByPlayer: false,
      invincibleTimer: opts.isPlayer ? 1.5 : 0.4,
    };

    rig.shieldMesh.visible = entity.shield > 0;
    rig.leftGlove.visible = entity.boxingGlovesTimer > 0;
    rig.rightGlove.visible = entity.boxingGlovesTimer > 0;
    rig.curseRing.visible = entity.curseTimer !== null;

    return entity;
  }

  // ===== PLAYER ACTIONS =====

  private onBombPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0) return;
    if (this.mode === 'meteor_shower') return; // meteorshower.py: bombs/punch disabled!

    // If holding a fighter, throw them first
    if (p.heldFighter) {
      this.throwHeldFighter(p);
      return;
    }

    // If already holding a bomb (tap-to-pull, tap-to-throw), throw it now!
    if (p.heldBomb) {
      this.throwHeldBomb(p);
      this.bombPressed = false;
      return;
    }

    // Place land mine if player has mines
    if (p.landMineCount > 0) {
      p.landMineCount--;
      const mine = this.spawnBomb({
        type: 'land_mine',
        owner: p,
        pos: p.pos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        vel: new THREE.Vector3(Math.sin(p.facingAngle) * 2.5, 2.2, Math.cos(p.facingAngle) * 2.5),
      });
      sound.playThrow();
      if (mine) this.emitHud();
      return;
    }

    // Check active player bomb count limit (1 normally, 3 with triple_bombs!)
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
      pos: p.pos.clone().add(new THREE.Vector3(0, 1.55, 0)),
      vel: new THREE.Vector3(),
    });
    if (bomb) {
      bomb.heldBy = p;
      p.heldBomb = bomb;
      this.bombPressed = true;
      this.bombHoldStart = performance.now();
    }
  }

  private onBombRelease(): void {
    const p = this.player;
    if (!p || !this.bombPressed) return;
    this.bombPressed = false;
    // If player held the button > 170ms (cooking the bomb!), release throws it immediately!
    if (p.heldBomb && performance.now() - this.bombHoldStart > 170) {
      this.throwHeldBomb(p);
    }
  }

  private throwHeldBomb(f: FighterEntity): void {
    const bomb = f.heldBomb;
    if (!bomb) return;
    f.heldBomb = null;
    bomb.heldBy = null;

    const dirX = Math.sin(f.facingAngle);
    const dirZ = Math.cos(f.facingAngle);
    const moveBoost = Math.hypot(f.vel.x, f.vel.z);
    const power = 9.5 + moveBoost * 0.85;

    bomb.pos.set(f.pos.x + dirX * 0.65, f.pos.y + 1.35, f.pos.z + dirZ * 0.65);
    bomb.vel.set(dirX * power + f.vel.x * 0.35, 5.8 + moveBoost * 0.25, dirZ * power + f.vel.z * 0.35);
    sound.playThrow();
  }

  private onPunchPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0 || p.punchCooldown > 0) return;
    if (this.mode === 'meteor_shower') return;
    this.executePunch(p);
  }

  private executePunch(attacker: FighterEntity): void {
    const hasGloves = attacker.boxingGlovesTimer > 0;
    attacker.punchCooldown = hasGloves ? 0.32 : 0.48;
    attacker.punchAnim = 0.24;

    const dirX = Math.sin(attacker.facingAngle);
    const dirZ = Math.cos(attacker.facingAngle);
    attacker.vel.x += dirX * 3.4;
    attacker.vel.z += dirZ * 3.4;
    sound.playPunch(hasGloves);

    const targets = attacker.isPlayer ? this.bots : this.player ? [this.player] : [];
    const speedBonus = Math.min(1.8, 1 + Math.hypot(attacker.vel.x, attacker.vel.z) * 0.12);
    const reach = hasGloves ? 2.15 : 1.75;

    for (const target of targets) {
      if (!target.alive || target.carriedBy) continue;
      const dx = target.pos.x - attacker.pos.x;
      const dz = target.pos.z - attacker.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;

      // Facing cone check
      const dot = (dx * dirX + dz * dirZ) / Math.max(0.01, dist);
      if (dot < 0.2) continue;

      const baseDmg = hasGloves ? 40 : 22;
      const frozenBonus = target.freezeTimer > 0 ? 2.1 : 1.0;
      const knock = (hasGloves ? 15.5 : 10.5) * speedBonus;
      const nx = dx / Math.max(0.01, dist);
      const nz = dz / Math.max(0.01, dist);

      this.damageFighter(
        target,
        baseDmg * speedBonus * frozenBonus,
        new THREE.Vector3(nx * knock, 6.2, nz * knock),
        attacker.isPlayer,
        true,
      );
      target.stunTimer = Math.max(target.stunTimer, hasGloves ? 1.15 : 0.65);
      if (target.freezeTimer > 0) {
        target.freezeTimer = 0;
        target.rig.iceMesh.visible = false;
        this.spawnBurstParticles(target.pos, 0x7dd3fc, 14);
      }
      this.spawnBurstParticles(target.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0xfde047, 7);
    }

    // Can also punch bombs away!
    for (const b of this.bombs) {
      if (b.exploded || b.heldBy || b.stuckTo) continue;
      const dx = b.pos.x - attacker.pos.x;
      const dz = b.pos.z - attacker.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.9) {
        b.vel.x = dirX * 14;
        b.vel.y = 5.5;
        b.vel.z = dirZ * 14;
        b.fromPlayer = attacker.isPlayer;
        b.ownerId = attacker.id;
      }
    }
  }

  private onJumpPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0 || !p.onGround) return;
    p.vel.y = 10.2;
    p.onGround = false;
    sound.playJump();
  }

  private onGrabPress(): void {
    const p = this.player;
    if (!p || !p.alive || p.stunTimer > 0 || p.freezeTimer > 0) return;
    if (this.mode === 'meteor_shower') return;

    // Throw held bomb or fighter
    if (p.heldBomb) {
      this.throwHeldBomb(p);
      return;
    }
    if (p.heldFighter) {
      this.throwHeldFighter(p);
      return;
    }

    // Try grabbing a nearby loose bomb or TNT crate first
    let nearestBomb: BombEntity | null = null;
    let bestBDist = 2.0;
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

    // Try grabbing a nearby bot (especially stunned/frozen!)
    let nearestBot: FighterEntity | null = null;
    let bestFDist = 2.05;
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
    target.pos.set(carrier.pos.x + dirX * 0.8, carrier.pos.y + 1.4, carrier.pos.z + dirZ * 0.8);
    target.vel.set(dirX * (13 + boost), 7.8, dirZ * (13 + boost));
    target.stunTimer = 1.25;
    target.lastHitByPlayer = carrier.isPlayer;
    sound.playThrow();
  }

  // ===== BOMBS & EXPLOSIONS (bomb.py) =====

  private spawnBomb(opts: {
    type: BombType;
    owner: FighterEntity | null;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
  }): BombEntity {
    const spec = BOMB_SPECS[opts.type];
    const mesh = createBombMesh(opts.type);
    mesh.position.copy(opts.pos);
    this.scene.add(mesh);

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
      armed: opts.type !== 'impact' && opts.type !== 'land_mine',
      exploded: false,
      stuckTo: null,
      stuckOffset: new THREE.Vector3(),
      heldBy: null,
      warnBeeped: false,
    };
    this.bombs.push(bomb);
    return bomb;
  }

  private spawnTntCrate(): void {
    const [tx, tz] = this.arenaDef.tntPos;
    this.spawnBomb({
      type: 'tnt',
      owner: null,
      pos: new THREE.Vector3(tx, 1.5, tz),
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

    const spec = BOMB_SPECS[bomb.type];
    const pos = bomb.pos.clone();
    this.scene.remove(bomb.mesh);

    // Sound + authentic camerashake (bomb.py: 5.0 for TNT, 1.0 for normal)
    if (bomb.type === 'tnt') {
      sound.playExplosion('tnt');
      this.cameraShake = Math.max(this.cameraShake, 1.35);
      this.tntRespawnTimer = 10.0; // thelaststand.py: respawn_time = 10.0
      this.spawnPopupAt(pos, t('tntPop'), '#ffb830');
    } else if (bomb.type === 'ice') {
      sound.playExplosion('ice');
      this.cameraShake = Math.max(this.cameraShake, 0.45);
    } else if (bomb.type === 'land_mine') {
      sound.playExplosion('mine');
      this.cameraShake = Math.max(this.cameraShake, 0.85);
    } else {
      sound.playExplosion('normal');
      this.cameraShake = Math.max(this.cameraShake, 0.55);
    }

    // Visual shockwave + particles + scorch mark
    const blastColor = bomb.type === 'ice' ? 0x38bdf8 : bomb.type === 'tnt' ? 0xff4500 : 0xff8c00;
    this.spawnShockwave(pos, spec.blastRadius, blastColor);
    this.spawnBurstParticles(pos, blastColor, bomb.type === 'tnt' ? 28 : 16);
    if (this.isOnArena(pos.x, pos.z) && pos.y < 2.2) {
      this.spawnScorch(pos.x, pos.z, spec.blastRadius * 0.52, bomb.type === 'ice');
    }

    // Apply blast impulse & damage to fighters
    const allFighters: FighterEntity[] = [...this.bots];
    if (this.player) allFighters.push(this.player);

    for (const f of allFighters) {
      if (!f.alive) continue;
      const diff = f.pos.clone().sub(pos);
      const dist = diff.length();
      if (dist > spec.blastRadius + 0.65) continue;

      const falloff = Math.max(0.28, 1 - dist / (spec.blastRadius + 0.8));
      const dir = dist > 0.05 ? diff.normalize() : new THREE.Vector3(Math.random() - 0.5, 0.5, Math.random() - 0.5).normalize();
      const knockSpeed = (spec.magnitude / 2000) * 14.5 * falloff;
      const impulse = new THREE.Vector3(dir.x * knockSpeed, Math.max(5.8, knockSpeed * 0.58), dir.z * knockSpeed);

      const dmg = spec.damage * falloff;
      this.damageFighter(f, dmg, impulse, bomb.fromPlayer || bomb.type === 'tnt', false);

      if (bomb.type === 'ice' && f.alive && f.shield <= 0) {
        f.freezeTimer = 4.2;
        f.rig.iceMesh.visible = true;
        this.spawnPopupAt(f.pos, t('frozenPop'), '#7dd3fc');
      } else {
        f.stunTimer = Math.max(f.stunTimer, 0.65 * falloff);
      }
    }

    // Chain-reaction detonations on nearby bombs/TNT!
    for (const other of this.bombs) {
      if (other.exploded || other.id === bomb.id) continue;
      const d = other.pos.distanceTo(pos);
      if (d < spec.blastRadius + 0.7) {
        if (other.type === 'tnt' || other.type === 'land_mine' || d < spec.blastRadius * 0.75) {
          other.fromPlayer = other.fromPlayer || bomb.fromPlayer;
          other.fuseLeft = Math.min(other.fuseLeft ?? 0.08, 0.08);
        } else {
          const push = other.pos.clone().sub(pos).normalize().multiplyScalar(11);
          other.vel.add(push);
          other.vel.y += 5;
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
  ): void {
    if (!f.alive) return;
    if (f.invincibleTimer > 0 && f.isPlayer) return;

    if (byPlayer && !f.isPlayer) {
      f.lastHitByPlayer = true;
    }

    f.vel.add(impulse);
    f.onGround = false;

    if (f.isPlayer) {
      this.waveHurtFlag = true;
    }

    // Shield absorbs damage first (like BombSquad energy shield)
    if (f.shield > 0) {
      f.shield = Math.max(0, f.shield - amount * (isPunch ? 0.85 : 1.0));
      f.rig.shieldMesh.visible = f.shield > 0;
      this.spawnBurstParticles(f.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x60a5fa, 8);
      if (f.isPlayer) this.emitHud();
      return;
    }

    f.hp -= amount;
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

    this.spawnBurstParticles(f.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xff5b45, 18);
    this.scene.remove(f.rig.root);

    if (f.isPlayer) {
      sound.playExplosion('mine');
      this.finishMatch(false);
    } else {
      this.kills++;
      const pts = 100 * f.pointsMult + (fellOffCliff ? 50 : 0);
      this.score += pts;
      this.spawnPopupAt(
        f.pos.clone().setY(Math.max(0.8, f.pos.y)),
        fellOffCliff ? `${t('cliffKill')} +${pts}` : `+${pts}`,
        fellOffCliff ? '#2ce4ff' : '#ffd166',
      );
      this.emitHud();
    }
  }

  // ===== POWERUPS (powerupbox.py) =====

  private nextPowerupType(): PowerupType {
    // powerupbox.py: "If the last one was a curse, make this one a health to provide some hope."
    if (this.lastPowerupType === 'curse') {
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
    const rx = this.arenaDef.radiusX * 0.65;
    const rz = this.arenaDef.radiusZ * 0.65;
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
      this.pendingWaveSpawns.push({ type, delay: 0.4 + idx * 0.65 });
    });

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

  private spawnBot(archetypeId: BotArchetypeId): void {
    const arch = BOT_ARCHETYPES[archetypeId];
    const angle = Math.random() * Math.PI * 2;
    const rx = this.arenaDef.radiusX * 0.78;
    const rz = this.arenaDef.radiusZ * 0.75;
    let sx = Math.cos(angle) * rx;
    let sz = Math.sin(angle) * rz;

    // Ensure bots don't spawn right on top of the player
    if (this.player) {
      const dx = sx - this.player.pos.x;
      const dz = sz - this.player.pos.z;
      if (Math.hypot(dx, dz) < 4.5) {
        sx = -this.player.pos.x * 0.75;
        sz = -this.player.pos.z * 0.75;
      }
    }

    const bot = this.spawnFighter({
      isPlayer: false,
      color: arch.color,
      highlight: arch.highlight,
      style: arch.style,
      pos: new THREE.Vector3(sx, 4.2, sz),
      hp: arch.hp,
      archetype: arch,
    });
    this.bots.push(bot);
  }

  private spawnLastStandBot(): void {
    if (this.bots.length >= 10) return;
    // Escalate rates just like thelaststand.py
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
    this.spawnBot(picked);
  }

  private dropMeteorCluster(): void {
    const count = 1 + Math.floor(Math.random() * 2) + (this.matchElapsed > 25 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() * 2 - 1) * (this.arenaDef.radiusX - 1.2);
      const z = (Math.random() * 2 - 1) * (this.arenaDef.radiusZ - 0.8);
      const dropDir = x > 0 ? -1 : 1;
      const vx = (-2 + Math.random() * 8) * dropDir;
      const vy = -3.2 - Math.random() * 1.6;
      const bomb = this.spawnBomb({
        type: Math.random() < 0.25 ? 'impact' : 'normal',
        owner: null,
        pos: new THREE.Vector3(x, 12.5 + i * 1.4, z),
        vel: new THREE.Vector3(vx, vy, (Math.random() - 0.5) * 2.5),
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
        wave: this.mode === 'meteor_shower' ? Math.floor(this.matchElapsed) : this.wave,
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
      this.menuOrbitAngle += rawDt * 0.22;
      this.camera.position.set(
        Math.sin(this.menuOrbitAngle) * 18,
        13.5,
        Math.cos(this.menuOrbitAngle) * 18,
      );
      this.camera.lookAt(0, 0.2, 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.paused) {
      const dt = rawDt * this.timeScale;
      this.stepSimulation(dt);
      this.updateCamera(rawDt);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number): void {
    if (!this.matchEnded) {
      this.matchElapsed += dt;
      if (this.mode === 'meteor_shower') {
        this.score = Math.floor(this.matchElapsed * 100);
      }
    }

    // Mode spawners
    if (!this.matchEnded) {
      if (this.mode === 'onslaught') {
        this.stepOnslaught(dt);
      } else if (this.mode === 'last_stand') {
        this.stepLastStand(dt);
      } else if (this.mode === 'meteor_shower') {
        this.stepMeteorShower(dt);
      }

      // TNT respawn
      if (this.tntRespawnTimer > 0) {
        this.tntRespawnTimer -= dt;
        if (this.tntRespawnTimer <= 0) {
          this.spawnTntCrate();
        }
      }

      // Powerup drops (onslaught & last_stand)
      if (this.mode !== 'meteor_shower') {
        this.powerupTimer -= dt;
        if (this.powerupTimer <= 0) {
          this.spawnRandomPowerup();
          this.powerupTimer = this.mode === 'last_stand' ? 4.2 : DEFAULT_POWERUP_INTERVAL;
        }
      }
    }

    // Player & Bots update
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

    // Bombs, Powerups, VFX
    this.stepBombs(dt);
    this.stepPowerups(dt);
    this.stepVfx(dt);

    // Periodic HUD refresh
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.1) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private stepOnslaught(dt: number): void {
    // Spawn pending wave bots
    for (let i = this.pendingWaveSpawns.length - 1; i >= 0; i--) {
      this.pendingWaveSpawns[i].delay -= dt;
      if (this.pendingWaveSpawns[i].delay <= 0) {
        this.spawnBot(this.pendingWaveSpawns[i].type);
        this.pendingWaveSpawns.splice(i, 1);
      }
    }

    // Wave clear detection
    if (this.pendingWaveSpawns.length === 0 && this.bots.length === 0) {
      if (this.waveDelayTimer <= 0) {
        this.waveDelayTimer = 2.0;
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
    const baseSpeed = p.heldFighter ? 4.4 : sprinting ? 7.6 : 5.4;

    if (len > 0.08) {
      const nx = mx / Math.max(1, len);
      const nz = mz / Math.max(1, len);
      const accel = p.onGround ? 30 : 12;
      p.vel.x += (nx * baseSpeed - p.vel.x) * Math.min(1, accel * dt);
      p.vel.z += (nz * baseSpeed - p.vel.z) * Math.min(1, accel * dt);
      p.facingAngle = Math.atan2(nx, nz);
    } else if (p.onGround) {
      const drag = Math.exp(-10 * dt);
      p.vel.x *= drag;
      p.vel.z *= drag;
    }
  }

  private stepBotAI(bot: FighterEntity, dt: number): void {
    const arch = bot.archetype;
    if (!arch || !this.player || !this.player.alive) return;
    if (bot.stunTimer > 0 || bot.freezeTimer > 0 || bot.carriedBy) return;

    const toPlayer = this.player.pos.clone().sub(bot.pos);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    const dir = dist > 0.01 ? toPlayer.normalize() : new THREE.Vector3(0, 0, 1);

    // Stay away from falling off arena edges voluntarily
    const edgeFactor = this.arenaEdgeRatio(bot.pos.x, bot.pos.z);
    const moveDir = dir.clone();
    if (edgeFactor > 0.84) {
      const inward = new THREE.Vector3(-bot.pos.x, 0, -bot.pos.z).normalize();
      moveDir.lerp(inward, 0.72).normalize();
    }

    bot.facingAngle = Math.atan2(moveDir.x, moveDir.z);

    // Melee punch when close
    if (dist < 1.85 && bot.punchCooldown <= 0 && Math.random() < arch.punchiness) {
      this.executePunch(bot);
    }

    // Bomb throwing (for Bomber, Trigger, Sticky bots)
    if (arch.throwiness > 0 && dist >= arch.throwDistMin * 0.55 && dist <= arch.throwDistMax + 1.5) {
      bot.aiThrowTimer -= dt * arch.throwRate;
      if (bot.aiThrowTimer <= 0) {
        bot.aiThrowTimer = (1.7 + Math.random() * 1.4) / Math.max(0.5, arch.throwRate);
        const throwDir = dir.clone();
        const power = Math.min(12.5, Math.max(5.5, dist * 1.35));
        this.spawnBomb({
          type: arch.bombType,
          owner: bot,
          pos: bot.pos.clone().add(new THREE.Vector3(throwDir.x * 0.6, 1.35, throwDir.z * 0.6)),
          vel: new THREE.Vector3(throwDir.x * power, 5.2, throwDir.z * power),
        });
        sound.playThrow();
      }
    }

    // Move toward player (unless in preferred throw range for bomber)
    const shouldAdvance = arch.throwiness === 0 || dist > arch.throwDistMin || arch.startCursed;
    if (shouldAdvance && bot.onGround) {
      const targetVx = moveDir.x * arch.speed;
      const targetVz = moveDir.z * arch.speed;
      bot.vel.x += (targetVx - bot.vel.x) * Math.min(1, 10 * dt);
      bot.vel.z += (targetVz - bot.vel.z) * Math.min(1, 10 * dt);
    } else if (bot.onGround) {
      bot.vel.x *= Math.exp(-6 * dt);
      bot.vel.z *= Math.exp(-6 * dt);
    }
  }

  private stepFighterPhysics(f: FighterEntity, dt: number): void {
    // Timers
    if (f.invincibleTimer > 0) f.invincibleTimer -= dt;
    if (f.punchCooldown > 0) f.punchCooldown -= dt;
    if (f.punchAnim > 0) f.punchAnim -= dt;
    if (f.stunTimer > 0) f.stunTimer -= dt;

    if (f.freezeTimer > 0) {
      f.freezeTimer -= dt;
      if (f.freezeTimer <= 0) {
        f.rig.iceMesh.visible = false;
      }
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

    // Curse countdown (5s -> explodes like ExplodeyBot / curse powerup!)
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

    // If carried by another fighter, ride overhead
    if (f.carriedBy && f.carriedBy.alive) {
      f.pos.set(f.carriedBy.pos.x, f.carriedBy.pos.y + 1.85, f.carriedBy.pos.z);
      f.vel.set(0, 0, 0);
      f.rig.root.position.copy(f.pos);
      f.rig.root.rotation.y = f.carriedBy.facingAngle;
      return;
    }

    // Gravity & motion
    f.vel.y -= GRAVITY * dt;
    f.pos.addScaledVector(f.vel, dt);

    // Arena floor collision
    const onArena = this.isOnArena(f.pos.x, f.pos.z);
    if (onArena && f.pos.y <= FLOOR_Y && f.vel.y <= 0 && f.pos.y > -1.3) {
      f.pos.y = FLOOR_Y;
      f.vel.y = 0;
      f.onGround = true;
      if (f.stunTimer > 0) {
        f.vel.x *= Math.exp(-5 * dt);
        f.vel.z *= Math.exp(-5 * dt);
      }
    } else if (!onArena) {
      f.onGround = false;
    }

    // Soft fighter-fighter separation
    const others = f.isPlayer ? this.bots : this.player ? [this.player, ...this.bots] : this.bots;
    for (const o of others) {
      if (o.id === f.id || !o.alive || o.carriedBy) continue;
      const dx = f.pos.x - o.pos.x;
      const dz = f.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01 && d < 0.92 && Math.abs(f.pos.y - o.pos.y) < 1.2) {
        const push = (0.92 - d) * 8 * dt;
        f.pos.x += (dx / d) * push;
        f.pos.z += (dz / d) * push;
      }
    }

    // Cliff fall death
    if (f.pos.y < KILL_Y) {
      this.killFighter(f, true);
      return;
    }

    // Animate character rig
    f.rig.root.position.copy(f.pos);
    f.rig.root.rotation.y = f.facingAngle;
    f.rig.shadow.visible = onArena && f.pos.y >= -0.2;
    f.rig.shadow.position.y = Math.max(0.03, FLOOR_Y - f.pos.y + 0.03);

    const speed = Math.hypot(f.vel.x, f.vel.z);
    if (speed > 0.35 && f.onGround && f.freezeTimer <= 0) {
      f.walkPhase += dt * (8 + speed * 1.4);
      f.rig.leftLeg.position.z = Math.sin(f.walkPhase) * 0.18;
      f.rig.rightLeg.position.z = -Math.sin(f.walkPhase) * 0.18;
      f.rig.body.position.y = Math.abs(Math.sin(f.walkPhase)) * 0.09;
    } else {
      f.rig.leftLeg.position.z = 0;
      f.rig.rightLeg.position.z = 0;
      f.rig.body.position.y = 0;
    }

    if (f.punchAnim > 0) {
      const swing = Math.sin((f.punchAnim / 0.24) * Math.PI);
      f.rig.rightArm.position.z = 0.05 + swing * 0.55;
      f.rig.rightGlove.position.z = 0.22 + swing * 0.55;
    } else if (f.heldBomb || f.heldFighter) {
      f.rig.leftArm.position.y = 1.28;
      f.rig.rightArm.position.y = 1.28;
      f.rig.rightArm.position.z = 0.15;
    } else {
      f.rig.leftArm.position.y = 0.8;
      f.rig.rightArm.position.y = 0.8;
      f.rig.rightArm.position.z = 0.05;
      f.rig.rightGlove.position.z = 0.22;
    }

    // Stunned wobble
    f.rig.body.rotation.z = f.stunTimer > 0 ? Math.sin(performance.now() * 0.03) * 0.35 : 0;
  }

  private stepBombs(dt: number): void {
    const allFighters: FighterEntity[] = [...this.bots];
    if (this.player) allFighters.push(this.player);

    for (const b of this.bombs) {
      if (b.exploded) continue;
      b.age += dt;

      // Arm impact / land_mine after 0.2s (exact bomb.py rule!)
      if (!b.armed && b.age >= 0.2 && !b.heldBy) {
        b.armed = true;
        if (b.type === 'land_mine') sound.playBeep(true);
      }

      // Fuse countdown
      if (b.fuseLeft !== null) {
        b.fuseLeft -= dt;
        if (b.fuseLeft <= 0.7 && !b.warnBeeped && b.type !== 'impact') {
          b.warnBeeped = true;
        }
        if (b.fuseLeft <= 0) {
          this.explodeBomb(b);
          continue;
        }
      }

      // Position update
      if (b.heldBy && b.heldBy.alive) {
        b.pos.set(b.heldBy.pos.x, b.heldBy.pos.y + 1.85, b.heldBy.pos.z);
        b.vel.set(0, 0, 0);
      } else if (b.stuckTo && b.stuckTo.alive) {
        b.pos.copy(b.stuckTo.pos).add(b.stuckOffset);
        b.vel.set(0, 0, 0);
      } else {
        b.vel.y -= GRAVITY * dt;
        b.pos.addScaledVector(b.vel, dt);

        const onArena = this.isOnArena(b.pos.x, b.pos.z);
        const radius = b.type === 'tnt' ? 0.52 : b.type === 'land_mine' ? 0.14 : 0.38;

        if (onArena && b.pos.y <= FLOOR_Y + radius && b.vel.y <= 0 && b.pos.y > -1.2) {
          b.pos.y = FLOOR_Y + radius;
          if (b.type === 'impact' && b.armed) {
            this.explodeBomb(b);
            continue;
          }
          if (b.type === 'sticky') {
            b.vel.set(0, 0, 0);
            sound.playSplat();
          } else {
            b.vel.y = Math.abs(b.vel.y) > 2.2 ? -b.vel.y * 0.42 : 0;
            b.vel.x *= 0.84;
            b.vel.z *= 0.84;
          }
        }

        // Check fighter contact (impact / land_mine / sticky)
        if (!b.heldBy && b.age > 0.16) {
          for (const f of allFighters) {
            if (!f.alive || (f.id === b.ownerId && b.age < 0.45)) continue;
            const d = b.pos.distanceTo(f.pos.clone().add(new THREE.Vector3(0, 0.85, 0)));
            if (d < 0.92) {
              if ((b.type === 'impact' || b.type === 'land_mine') && b.armed) {
                this.explodeBomb(b);
                break;
              } else if (b.type === 'sticky' && !b.stuckTo) {
                b.stuckTo = f;
                b.stuckOffset.set(0, 1.05, 0.35);
                sound.playSplat();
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
        continue;
      }

      b.mesh.position.copy(b.pos);
      if (b.type !== 'land_mine' && b.type !== 'tnt' && !b.stuckTo) {
        b.mesh.rotation.x += b.vel.z * dt * 1.4;
        b.mesh.rotation.z -= b.vel.x * dt * 1.4;
      }

      // Pulse fuse spark or LED
      const spark = b.mesh.getObjectByName('spark') ?? b.mesh.getObjectByName('led');
      if (spark) {
        const pulse = 0.8 + 0.55 * Math.sin(b.age * (b.fuseLeft !== null && b.fuseLeft < 1.0 ? 28 : 14));
        spark.scale.setScalar(b.type === 'impact' ? 0.35 * (0.9 + pulse * 0.15) : 0.12 * pulse);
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
      if (pu.pos.y <= FLOOR_Y + 0.48) {
        pu.pos.y = FLOOR_Y + 0.48;
        pu.vel.y = Math.abs(pu.vel.y) > 1.5 ? -pu.vel.y * 0.38 : 0;
      }

      pu.mesh.position.copy(pu.pos);
      pu.mesh.rotation.y += dt * 1.8;

      // Flash before expiring (powerupbox.py: 5.5s -> 7.0s)
      if (pu.age >= POWERUP_FLASH_TIME) {
        pu.mesh.visible = Math.floor(pu.age * 14) % 2 === 0;
      }

      // Pickup by player
      if (this.player && this.player.alive) {
        const d = pu.pos.distanceTo(this.player.pos.clone().add(new THREE.Vector3(0, 0.75, 0)));
        if (d < 1.15) {
          pu.collected = true;
          this.scene.remove(pu.mesh);
          this.applyPowerup(this.player, pu.type);
        }
      }
    }
    this.powerups = this.powerups.filter((p) => !p.collected);
  }

  private spawnBurstParticles(pos: THREE.Vector3, color: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sharedVfxGeo.sphere, mat.clone());
      m.position.copy(pos);
      this.scene.add(m);
      const speed = 3 + Math.random() * 8;
      const theta = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * 7;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(theta) * speed, up, Math.sin(theta) * speed),
        age: 0,
        maxAge: 0.35 + Math.random() * 0.35,
        scaleStart: 0.8 + Math.random() * 0.7,
        scaleEnd: 0.05,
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
      color: isIce ? 0xbae6fd : 0x111111,
      transparent: true,
      opacity: isIce ? 0.5 : 0.42,
      depthWrite: false,
    });
    const m = new THREE.Mesh(sharedVfxGeo.scorch, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.025, z);
    m.scale.setScalar(radius);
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
      p.vel.y -= GRAVITY * 0.65 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = p.age / p.maxAge;
      const s = p.scaleStart + (p.scaleEnd - p.scaleStart) * frac;
      p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - frac;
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
        (sc.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, fade * 0.42);
      }
    }
  }

  private updateCamera(dt: number): void {
    const targetX = this.player ? this.player.pos.x * 0.34 : 0;
    const targetZ = this.player ? this.player.pos.z * 0.28 : 0;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.01) {
      shakeX = (Math.random() * 2 - 1) * this.cameraShake * 0.7;
      shakeY = (Math.random() * 2 - 1) * this.cameraShake * 0.55;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.4);
    }

    const desiredPos = new THREE.Vector3(targetX + shakeX, 14.2 + shakeY, targetZ + 15.8);
    this.camera.position.lerp(desiredPos, Math.min(1, dt * 6));
    this.camera.lookAt(targetX * 0.65, 0.3, targetZ * 0.55);
  }

  private isOnArena(x: number, z: number): boolean {
    if (this.arenaDef.shape === 'circle') {
      const nx = x / this.arenaDef.radiusX;
      const nz = z / this.arenaDef.radiusZ;
      return nx * nx + nz * nz <= 1.0;
    }
    return Math.abs(x) <= this.arenaDef.radiusX && Math.abs(z) <= this.arenaDef.radiusZ;
  }

  private arenaEdgeRatio(x: number, z: number): number {
    if (this.arenaDef.shape === 'circle') {
      return Math.hypot(x / this.arenaDef.radiusX, z / this.arenaDef.radiusZ);
    }
    return Math.max(Math.abs(x) / this.arenaDef.radiusX, Math.abs(z) / this.arenaDef.radiusZ);
  }

  private spawnPopupAt(worldPos: THREE.Vector3, text: string, color = '#ffd166'): void {
    const projected = worldPos.clone().add(new THREE.Vector3(0, 1.8, 0)).project(this.camera);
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

    const waveVal = this.mode === 'meteor_shower' ? Math.floor(this.matchElapsed) : this.wave;
    const waveLabel = this.mode === 'meteor_shower' ? t('survived') : t('wave');

    this.callbacks.onHudUpdate({
      score: this.score,
      wave: waveVal,
      waveLabel,
      hpPct: p ? Math.max(0, (p.hp / p.maxHp) * 100) : 0,
      shieldPct: p ? Math.max(0, (p.shield / p.maxShield) * 100) : 0,
      bombIcon,
      bombInfo,
      cursedTimer: p?.curseTimer ?? null,
    });
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.renderer.dispose();
  }
}
