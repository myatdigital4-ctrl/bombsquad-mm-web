import './styles.css';
import type { User } from '@supabase/supabase-js';
import {
  ARENAS,
  CharacterDef,
  GameMode,
  MapChoice,
  OnslaughtPreset,
  PLAYABLE_CHARACTERS,
  QualityTier,
} from './game/constants';
import { BombSquadEngine, HudSnapshot, MatchResult } from './game/engine';
import { sound } from './game/audio';
import { getLang, Lang, setLang, t } from './i18n/mm';
import {
  BombSquadProgress,
  fetchLeaderboard,
  getCurrentUser,
  getOwnProfile,
  loadBombSquadProgress,
  loadLocalProgress,
  saveBombSquadProgress,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  submitBombSquadScore,
  supabase,
  updateDisplayName,
} from './services/supabase';
import { MultiplayerRoomService, RoomPeer } from './services/multiplayer';

// ===== DOM References =====
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const popupLayer = document.getElementById('popup-layer') as HTMLDivElement;
const menuOverlay = document.getElementById('menu-overlay') as HTMLElement;
const hudStats = document.getElementById('hud-stats') as HTMLDivElement;
const hudScore = document.getElementById('hud-score') as HTMLElement;
const hudWave = document.getElementById('hud-wave') as HTMLElement;
const hudWaveLabel = document.getElementById('hud-wave-label') as HTMLElement;
const hudHpBar = document.getElementById('hud-hp-bar') as HTMLDivElement;
const hudShieldBar = document.getElementById('hud-shield-bar') as HTMLDivElement;
const hudBombIcon = document.getElementById('hud-bomb-icon') as HTMLSpanElement;
const hudBombInfo = document.getElementById('hud-bomb-info') as HTMLElement;

const bannerOverlay = document.getElementById('banner-overlay') as HTMLDivElement;
const bannerTitle = document.getElementById('banner-title') as HTMLDivElement;
const bannerSub = document.getElementById('banner-sub') as HTMLDivElement;
const bossBar = document.getElementById('boss-bar') as HTMLDivElement;
const bossNameEl = document.getElementById('boss-name') as HTMLSpanElement;
const bossHpFill = document.getElementById('boss-hp-fill') as HTMLDivElement;
const bossShieldFill = document.getElementById('boss-shield-fill') as HTMLDivElement;
const buffBar = document.getElementById('buff-bar') as HTMLDivElement;
const killFeed = document.getElementById('kill-feed') as HTMLDivElement;
const emoteBar = document.getElementById('emote-bar') as HTMLDivElement;

const touchControls = document.getElementById('touch-controls') as HTMLDivElement;
const joystickZone = document.getElementById('joystick-zone') as HTMLDivElement;
const joystickKnob = document.getElementById('joystick-knob') as HTMLDivElement;

// Rotate-to-landscape refs
const btnRotateFs = document.getElementById('btn-rotate-fs') as HTMLButtonElement;
const btnRotateDismiss = document.getElementById('btn-rotate-dismiss') as HTMLButtonElement;

// Top bar & lobby dock refs
const ticketsBadge = document.getElementById('tickets-badge') as HTMLButtonElement;
const ticketsCount = document.getElementById('tickets-count') as HTMLElement;
const shopTicketsCount = document.getElementById('shop-tickets-count') as HTMLElement;
const btnAuth = document.getElementById('btn-auth') as HTMLButtonElement;
const authBtnLabel = document.getElementById('auth-btn-label') as HTMLSpanElement;
const btnLeaderboard = document.getElementById('btn-leaderboard') as HTMLButtonElement;
const btnSettings = document.getElementById('btn-settings') as HTMLButtonElement;
const btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;

// Arcade Lobby Plinth & Rail refs
const btnOpenFighters = document.getElementById('btn-open-fighters') as HTMLButtonElement;
const fighterUnlockedCount = document.getElementById('fighter-unlocked-count') as HTMLSpanElement;
const lobbyCharSwatch = document.getElementById('lobby-char-swatch') as HTMLDivElement;
const lobbyCharName = document.getElementById('lobby-char-name') as HTMLElement;

const btnMp = document.getElementById('btn-mp') as HTMLButtonElement;
const mpBtnLabel = document.getElementById('mp-btn-label') as HTMLElement;
const btnLocal2P = document.getElementById('btn-local-2p') as HTMLButtonElement;
const local2PState = document.getElementById('local-2p-state') as HTMLSpanElement;

const btnOpenModes = document.getElementById('btn-open-modes') as HTMLButtonElement;
const lobbyModeEmoji = document.getElementById('lobby-mode-emoji') as HTMLDivElement;
const lobbyModeName = document.getElementById('lobby-mode-name') as HTMLElement;
const lobbyArenaTag = document.getElementById('lobby-arena-tag') as HTMLSpanElement;
const lobbyPresetStepper = document.getElementById('lobby-preset-stepper') as HTMLDivElement;
const btnPresetPrev = document.getElementById('btn-preset-prev') as HTMLButtonElement;
const btnPresetNext = document.getElementById('btn-preset-next') as HTMLButtonElement;
const lobbyPresetLabel = document.getElementById('lobby-preset-label') as HTMLSpanElement;

const modeSelector = document.getElementById('mode-selector') as HTMLDivElement;
const presetRow = document.getElementById('preset-row') as HTMLDivElement;
const presetSelector = document.getElementById('preset-selector') as HTMLDivElement;
const mapSelector = document.getElementById('map-selector') as HTMLDivElement;
const charSelector = document.getElementById('char-selector') as HTMLDivElement;
const menuAccountStatus = document.getElementById('menu-account-status') as HTMLSpanElement;

// Native <dialog> elements (Modern Web Guidance)
const modeDialog = document.getElementById('mode-dialog') as HTMLDialogElement;
const fighterDialog = document.getElementById('fighter-dialog') as HTMLDialogElement;
const settingsDialog = document.getElementById('settings-dialog') as HTMLDialogElement;
const authDialog = document.getElementById('auth-dialog') as HTMLDialogElement;
const leaderboardDialog = document.getElementById('leaderboard-dialog') as HTMLDialogElement;
const helpDialog = document.getElementById('help-dialog') as HTMLDialogElement;
const pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement;
const resultDialog = document.getElementById('result-dialog') as HTMLDialogElement;
const mpDialog = document.getElementById('mp-dialog') as HTMLDialogElement;

// Settings dialog controls
const setLangGroup = document.getElementById('set-lang-group') as HTMLDivElement;
const setQualityGroup = document.getElementById('set-quality-group') as HTMLDivElement;
const setMusicGroup = document.getElementById('set-music-group') as HTMLDivElement;
const setSfxGroup = document.getElementById('set-sfx-group') as HTMLDivElement;
const btnHelp = document.getElementById('btn-help') as HTMLButtonElement;
const btnSettingsFs = document.getElementById('btn-settings-fs') as HTMLButtonElement;

// Auth dialog inner refs
const authLoggedOut = document.getElementById('auth-logged-out') as HTMLDivElement;
const authLoggedIn = document.getElementById('auth-logged-in') as HTMLDivElement;
const authForm = document.getElementById('auth-form') as HTMLFormElement;
const displayNameField = document.getElementById('display-name-field') as HTMLLabelElement;
const authDisplayName = document.getElementById('auth-display-name') as HTMLInputElement;
const authEmail = document.getElementById('auth-email') as HTMLInputElement;
const authPassword = document.getElementById('auth-password') as HTMLInputElement;
const authMessage = document.getElementById('auth-message') as HTMLParagraphElement;
const authSubmitBtn = document.getElementById('auth-submit-btn') as HTMLButtonElement;

const profileForm = document.getElementById('profile-form') as HTMLFormElement;
const profileNameDisplay = document.getElementById('profile-name-display') as HTMLElement;
const profileEmailDisplay = document.getElementById('profile-email-display') as HTMLElement;
const profileNameInput = document.getElementById('profile-name-input') as HTMLInputElement;
const profileMessage = document.getElementById('profile-message') as HTMLParagraphElement;
const btnLogout = document.getElementById('btn-logout') as HTMLButtonElement;

// Leaderboard refs
const lbModeTabs = document.getElementById('lb-mode-tabs') as HTMLDivElement;
const leaderboardList = document.getElementById('leaderboard-list') as HTMLDivElement;

// Multiplayer dialog refs
const mpDisconnectedView = document.getElementById('mp-disconnected-view') as HTMLDivElement;
const mpConnectedView = document.getElementById('mp-connected-view') as HTMLDivElement;
const btnMpCreate = document.getElementById('btn-mp-create') as HTMLButtonElement;
const mpJoinForm = document.getElementById('mp-join-form') as HTMLFormElement;
const mpCodeInput = document.getElementById('mp-code-input') as HTMLInputElement;
const mpRoomCodeDisplay = document.getElementById('mp-room-code-display') as HTMLElement;
const btnMpCopy = document.getElementById('btn-mp-copy') as HTMLButtonElement;
const mpPeersList = document.getElementById('mp-peers-list') as HTMLDivElement;
const mpStatusMsg = document.getElementById('mp-status-msg') as HTMLParagraphElement;
const btnMpStart = document.getElementById('btn-mp-start') as HTMLButtonElement;
const mpWaitingHost = document.getElementById('mp-waiting-host') as HTMLParagraphElement;
const btnMpLeave = document.getElementById('btn-mp-leave') as HTMLButtonElement;

// Pause & Result refs
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
const btnExitMenu = document.getElementById('btn-exit-menu') as HTMLButtonElement;

const resultEmoji = document.getElementById('result-emoji') as HTMLDivElement;
const resultTitle = document.getElementById('result-dialog-title') as HTMLHeadingElement;
const resultSubtitle = document.getElementById('result-subtitle') as HTMLParagraphElement;
const resScore = document.getElementById('res-score') as HTMLElement;
const resWave = document.getElementById('res-wave') as HTMLElement;
const resKills = document.getElementById('res-kills') as HTMLElement;
const resultSyncStatus = document.getElementById('result-sync-status') as HTMLParagraphElement;
const btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;
const btnResultLb = document.getElementById('btn-result-lb') as HTMLButtonElement;
const btnResultMenu = document.getElementById('btn-result-menu') as HTMLButtonElement;

// ===== Mode & Preset Metadata =====
const MODE_META: Record<GameMode, { emoji: string; nameKey: string }> = {
  onslaught: { emoji: '🔥', nameKey: 'modeOnslaught' },
  last_stand: { emoji: '⚡', nameKey: 'modeLastStand' },
  meteor_shower: { emoji: '☄️', nameKey: 'modeMeteor' },
  king_of_the_hill: { emoji: '🚩', nameKey: 'modeKoth' },
  ffa: { emoji: '⚔️', nameKey: 'modeFfa' },
  ctf: { emoji: '🏁', nameKey: 'modeCtf' },
  football: { emoji: '🏈', nameKey: 'modeFootball' },
};

const PRESET_ORDER: OnslaughtPreset[] = ['training', 'rookie', 'pro', 'uber', 'endless'];
const PRESET_KEY: Record<OnslaughtPreset, string> = {
  training: 'presetTraining',
  rookie: 'presetRookie',
  pro: 'presetPro',
  uber: 'presetUber',
  endless: 'presetEndless',
};

const ARENA_EMOJI: Record<string, string> = {
  doom_shroom: '🍄',
  courtyard: '🏰',
  rampage: '🌋',
  bridgit: '🌉',
  lake_frigid: '❄️',
  football_stadium: '🏟️',
};

// ===== App State =====
let selectedMode: GameMode = 'onslaught';
let selectedPreset: OnslaughtPreset = 'training';
let selectedMap: MapChoice = 'auto';
let selectedChar: CharacterDef = PLAYABLE_CHARACTERS[0];
let local2P = false;
let authTabMode: 'login' | 'signup' = 'login';
let lbActiveMode: GameMode = 'onslaught';
let currentUser: User | null = null;
let currentDisplayName = 'BombSquad Player';
let progress: BombSquadProgress = loadLocalProgress();
let bannerTimeout = 0;

// Modern Web Guidance fallback for <dialog closedby="any"> on browsers without closedBy (e.g. Safari)
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e: PointerEvent, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]').forEach((dialog) => {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  });
}

// ===== Phone Landscape + Fullscreen Helper (mmshare.top style) =====
async function enterLandscapeFullscreen(): Promise<void> {
  sound.unlock();
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    // Some mobile browsers (e.g. iOS Safari) disallow requestFullscreen
  }
  try {
    const ori = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    await ori?.lock?.('landscape');
  } catch {
    // Orientation lock may require installed PWA or Android Chrome fullscreen
  }
}

btnRotateFs.addEventListener('click', async () => {
  await enterLandscapeFullscreen();
  // If browser couldn't rotate programmatically, don't trap the player forever
  if (window.innerHeight > window.innerWidth) {
    document.body.classList.add('allow-portrait');
  }
});

btnRotateDismiss.addEventListener('click', () => {
  sound.unlock();
  document.body.classList.add('allow-portrait');
});

window.addEventListener('orientationchange', () => {
  window.setTimeout(() => engine.resize(), 180);
});

// ===== Online Multiplayer Service =====
const mp = new MultiplayerRoomService({
  onPeersChange: renderMpPeers,
  onStartMatch: (payload) => {
    selectedMode = payload.mode;
    selectedPreset = payload.preset;
    selectedMap = payload.mapChoice;
    syncModeSelectorUi();
    if (mpDialog.open) mpDialog.close();
    launchCurrentSelection();
  },
  onRemoteState: (st) => engine.applyRemoteFighterState(st),
  onRemoteBomb: (b) => engine.spawnRemoteBomb(b),
  onEmote: (name, emoji) => engine.showRemoteEmote(name, emoji),
  onStatus: (msg) => {
    mpStatusMsg.className = 'form-msg success';
    mpStatusMsg.textContent = msg;
  },
});

// ===== Initialize 3D Engine =====
const engine = new BombSquadEngine(canvas, {
  onHudUpdate: renderHud,
  onBanner: showBanner,
  onPopup: spawnFloatingPopup,
  onKillFeed: pushKillFeed,
  onLocalStateTick: (st) => {
    if (mp.isConnected()) mp.broadcastState(st);
  },
  onLocalBombThrown: (b) => {
    if (mp.isConnected()) mp.broadcastBomb(b);
  },
  onMatchEnd: handleMatchEnd,
});

function updateTicketsUi(): void {
  const formatted = progress.tickets.toLocaleString();
  ticketsCount.textContent = formatted;
  shopTicketsCount.textContent = formatted;
}

function updateLobbyCharacterRail(): void {
  const hex = `#${selectedChar.color.toString(16).padStart(6, '0')}`;
  const hi = `#${selectedChar.highlight.toString(16).padStart(6, '0')}`;
  lobbyCharSwatch.style.background = `linear-gradient(135deg, ${hex}, ${hi})`;
  lobbyCharSwatch.textContent = selectedChar.emoji;
  lobbyCharName.textContent = getLang() === 'my' ? selectedChar.nameMm : selectedChar.name;
  const unlockedNum = PLAYABLE_CHARACTERS.filter(isCharUnlocked).length;
  fighterUnlockedCount.textContent = `${unlockedNum}/${PLAYABLE_CHARACTERS.length}`;
}

function getEffectiveArenaId(): string {
  if (selectedMap !== 'auto') return selectedMap;
  if (selectedMode === 'last_stand' || selectedMode === 'meteor_shower') return 'rampage';
  if (selectedMode === 'king_of_the_hill') return 'doom_shroom';
  if (selectedMode === 'ffa' || selectedMode === 'ctf') return 'bridgit';
  if (selectedMode === 'football') return 'football_stadium';
  if (selectedPreset === 'rookie' || selectedPreset === 'uber') return 'courtyard';
  return 'doom_shroom';
}

function syncModeSelectorUi(): void {
  modeSelector.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((c) => {
    c.classList.toggle('active', c.dataset.mode === selectedMode);
  });
  presetSelector.querySelectorAll<HTMLButtonElement>('.seg-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.preset === selectedPreset);
  });
  mapSelector.querySelectorAll<HTMLButtonElement>('.arena-pill').forEach((p) => {
    p.classList.toggle('active', p.dataset.map === selectedMap);
  });

  const isOnslaught = selectedMode === 'onslaught';
  presetRow.classList.toggle('hidden', !isOnslaught);
  lobbyPresetStepper.classList.toggle('hidden', !isOnslaught);

  // Update Bottom-Left Arcade Plinth
  const meta = MODE_META[selectedMode];
  btnOpenModes.dataset.modeTheme = selectedMode;
  lobbyModeEmoji.textContent = meta.emoji;
  lobbyModeName.textContent = t(meta.nameKey);
  lobbyPresetLabel.textContent = t(PRESET_KEY[selectedPreset]);

  const arenaId = getEffectiveArenaId();
  const arenaDef = ARENAS[arenaId as keyof typeof ARENAS];
  const arenaEmoji = ARENA_EMOJI[arenaId] ?? '🗺️';
  const arenaLabel = arenaDef ? (getLang() === 'my' ? arenaDef.nameMm : arenaDef.nameEn) : arenaId;
  lobbyArenaTag.textContent = `${arenaEmoji} ${arenaLabel}`;
}

function pushKillFeed(text: string): void {
  const item = document.createElement('div');
  item.className = 'kf-item';
  item.textContent = text;
  killFeed.prepend(item);
  while (killFeed.children.length > 4) {
    killFeed.lastElementChild?.remove();
  }
  window.setTimeout(() => item.remove(), 4200);
}

function renderHud(hud: HudSnapshot): void {
  hudScore.textContent = hud.score.toLocaleString();
  hudWaveLabel.textContent = hud.waveLabel;
  hudWave.textContent =
    hud.waveLabel === t('survived') || hud.waveLabel === t('flagTimer')
      ? `${hud.wave}s`
      : hud.waveLabel === t('ctfGoal')
        ? `${hud.wave}/3`
        : hud.waveLabel === t('footballGoal')
          ? `${hud.wave}/21`
          : hud.waveLabel === t('ffaGoal')
            ? `${hud.wave}/10`
            : String(hud.wave);

  hudHpBar.style.width = `${hud.hpPct}%`;
  hudHpBar.style.backgroundColor =
    hud.hpPct > 55 ? '#38e58d' : hud.hpPct > 25 ? '#facc15' : '#ef4444';
  hudShieldBar.style.width = `${hud.shieldPct}%`;
  hudBombIcon.textContent = hud.bombIcon;
  hudBombInfo.textContent = hud.bombInfo;

  if (hud.boss) {
    bossBar.classList.remove('hidden');
    bossNameEl.textContent = `👑 ${hud.boss.name}`;
    bossHpFill.style.width = `${hud.boss.hpPct}%`;
    bossShieldFill.style.width = `${hud.boss.shieldPct}%`;
  } else {
    bossBar.classList.add('hidden');
  }

  buffBar.innerHTML = '';
  for (const b of hud.buffs) {
    const chip = document.createElement('div');
    chip.className = 'buff-chip';
    chip.innerHTML = `<span>${b.icon}</span><span>${b.secs}s</span><div class="buff-mini-track"><div class="buff-mini-fill" style="width:${Math.max(4, Math.min(100, b.pct))}%;background:${b.color}"></div></div>`;
    buffBar.appendChild(chip);
  }
}

function showBanner(title: string, sub?: string, durationMs = 2000): void {
  window.clearTimeout(bannerTimeout);
  bannerTitle.textContent = title;
  bannerSub.textContent = sub ?? '';
  bannerSub.classList.toggle('hidden', !sub);
  bannerOverlay.classList.remove('hidden');
  bannerTimeout = window.setTimeout(() => {
    bannerOverlay.classList.add('hidden');
  }, durationMs);
}

function spawnFloatingPopup(x: number, y: number, text: string, color = '#ffd166'): void {
  const el = document.createElement('div');
  el.className = 'float-popup';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  popupLayer.appendChild(el);
  window.setTimeout(() => el.remove(), 980);
}

async function handleMatchEnd(result: MatchResult): Promise<void> {
  document.body.classList.remove('playing');
  hudStats.classList.add('hidden');
  btnPause.classList.add('hidden');
  touchControls.classList.add('hidden');
  emoteBar.classList.add('hidden');

  const earnedTickets = Math.max(10, result.kills * 5 + result.wave * 8 + (result.victory ? 50 : 10));
  progress = {
    ...progress,
    tickets: progress.tickets + earnedTickets,
    total_kills: progress.total_kills + result.kills,
    total_wins: progress.total_wins + (result.victory ? 1 : 0),
  };
  updateTicketsUi();
  void saveBombSquadProgress(currentUser, progress);

  resultEmoji.textContent = result.victory ? '🏆' : result.mode === 'meteor_shower' ? '☄️' : '💥';
  resultTitle.textContent = result.victory ? t('victoryTitle') : t('defeatTitle');
  resultSubtitle.textContent =
    result.mode === 'meteor_shower'
      ? t('meteorDoneSub')
      : result.victory
        ? t('victorySub')
        : t('defeatSub');
  resScore.textContent = result.score.toLocaleString();
  resWave.textContent =
    result.mode === 'meteor_shower' ? `${result.wave}s` : String(result.wave);
  resKills.textContent = String(result.kills);

  const ticketNote = ` • +${earnedTickets} 🎟️`;

  if (currentUser) {
    resultSyncStatus.textContent = `${t('syncSaving')}${ticketNote}`;
    if (!resultDialog.open) resultDialog.showModal();
    const res = await submitBombSquadScore({
      user: currentUser,
      displayName: currentDisplayName,
      mode: result.mode,
      preset: result.preset,
      score: result.score,
      wave: result.wave,
      kills: result.kills,
    });
    resultSyncStatus.textContent = res.ok
      ? `${t('syncSaved')}${ticketNote}`
      : `${t('syncError')}: ${res.error ?? ''}${ticketNote}`;
  } else {
    resultSyncStatus.textContent = `${t('syncGuest')}${ticketNote}`;
    if (!resultDialog.open) resultDialog.showModal();
  }
}

// ===== Character Picker Rendering (Starter + Ticket Unlockables) =====
function isCharUnlocked(ch: CharacterDef): boolean {
  return !ch.ticketCost || progress.unlocked_chars.includes(ch.id);
}

function renderCharacterGrid(): void {
  charSelector.innerHTML = '';
  for (const ch of PLAYABLE_CHARACTERS) {
    const unlocked = isCharUnlocked(ch);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `char-card${ch.id === selectedChar.id ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    const hex = `#${ch.color.toString(16).padStart(6, '0')}`;
    const hi = `#${ch.highlight.toString(16).padStart(6, '0')}`;
    const swatch = document.createElement('div');
    swatch.className = 'char-swatch';
    swatch.style.background = `linear-gradient(135deg, ${hex}, ${hi})`;
    swatch.textContent = ch.emoji;

    const label = document.createElement('strong');
    label.textContent = getLang() === 'my' ? ch.nameMm : ch.name;

    btn.append(swatch, label);
    if (!unlocked && ch.ticketCost) {
      const lock = document.createElement('span');
      lock.className = 'lock-tag';
      lock.textContent = `🔒 ${ch.ticketCost}🎟️`;
      btn.appendChild(lock);
    }

    btn.addEventListener('click', () => {
      if (unlocked) {
        selectedChar = ch;
        renderCharacterGrid();
        updateLobbyCharacterRail();
        if (mp.isConnected()) void mp.updateCharacter(ch.id);
        return;
      }
      const cost = ch.ticketCost ?? 100;
      if (progress.tickets < cost) {
        sound.playBeep(true);
        showBanner(t('notEnoughTickets'), `${progress.tickets} / ${cost} 🎟️`, 2200);
        return;
      }
      progress = {
        ...progress,
        tickets: progress.tickets - cost,
        unlocked_chars: Array.from(new Set([...progress.unlocked_chars, ch.id])),
      };
      selectedChar = ch;
      updateTicketsUi();
      renderCharacterGrid();
      updateLobbyCharacterRail();
      void saveBombSquadProgress(currentUser, progress);
      if (mp.isConnected()) void mp.updateCharacter(ch.id);
      sound.playWaveHorn(true);
      showBanner(t('unlockedChar'), `${ch.emoji} ${getLang() === 'my' ? ch.nameMm : ch.name}`, 2200);
    });
    charSelector.appendChild(btn);
  }
  updateLobbyCharacterRail();
}

// ===== Match Lifecycle Controls =====
function launchCurrentSelection(): void {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  [resultDialog, pauseDialog, mpDialog, modeDialog, fighterDialog, settingsDialog].forEach((d) => {
    if (d.open) d.close();
  });

  menuOverlay.classList.add('hidden');
  document.body.classList.add('playing');
  hudStats.classList.remove('hidden');
  btnPause.classList.remove('hidden');
  emoteBar.classList.toggle('hidden', !mp.isConnected());

  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  touchControls.classList.toggle('hidden', !isTouchDevice);

  if (isTouchDevice) {
    try {
      const ori = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      void ori?.lock?.('landscape')?.catch(() => {});
    } catch {
      // ignore
    }
  }

  killFeed.innerHTML = '';
  buffBar.innerHTML = '';
  bossBar.classList.add('hidden');

  engine.startMatch(selectedMode, selectedPreset, selectedChar, selectedMap, local2P);
}

function showMainMenu(): void {
  if (pauseDialog.open) pauseDialog.close();
  if (resultDialog.open) resultDialog.close();
  document.body.classList.remove('playing');
  engine.returnToMenu();
  hudStats.classList.add('hidden');
  btnPause.classList.add('hidden');
  touchControls.classList.add('hidden');
  emoteBar.classList.add('hidden');
  bannerOverlay.classList.add('hidden');
  bossBar.classList.add('hidden');
  buffBar.innerHTML = '';
  killFeed.innerHTML = '';
  menuOverlay.classList.remove('hidden');
  engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
}

// ===== Lobby Dialog Openers & Selectors =====
btnOpenModes.addEventListener('click', () => modeDialog.showModal());
btnOpenFighters.addEventListener('click', () => fighterDialog.showModal());
ticketsBadge.addEventListener('click', () => fighterDialog.showModal());
btnSettings.addEventListener('click', () => {
  syncSettingsDialogUi();
  settingsDialog.showModal();
});

modeSelector.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedMode = card.dataset.mode as GameMode;
    syncModeSelectorUi();
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

presetSelector.querySelectorAll<HTMLButtonElement>('.seg-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedPreset = pill.dataset.preset as OnslaughtPreset;
    syncModeSelectorUi();
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

btnPresetPrev.addEventListener('click', () => {
  const idx = PRESET_ORDER.indexOf(selectedPreset);
  selectedPreset = PRESET_ORDER[(idx - 1 + PRESET_ORDER.length) % PRESET_ORDER.length];
  syncModeSelectorUi();
  engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
});

btnPresetNext.addEventListener('click', () => {
  const idx = PRESET_ORDER.indexOf(selectedPreset);
  selectedPreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
  syncModeSelectorUi();
  engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
});

mapSelector.querySelectorAll<HTMLButtonElement>('.arena-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedMap = pill.dataset.map as MapChoice;
    syncModeSelectorUi();
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

btnLocal2P.addEventListener('click', () => {
  local2P = !local2P;
  btnLocal2P.classList.toggle('active', local2P);
  local2PState.textContent = local2P ? 'ON' : 'OFF';
});

btnPlay.addEventListener('click', launchCurrentSelection);
btnPlayAgain.addEventListener('click', launchCurrentSelection);
btnResultMenu.addEventListener('click', showMainMenu);
btnResultLb.addEventListener('click', () => {
  if (resultDialog.open) resultDialog.close();
  openLeaderboard(selectedMode);
});

// ===== Segmented Arcade Settings (mmshare.top style) =====
function syncSettingsDialogUi(): void {
  const lang = getLang();
  setLangGroup.querySelectorAll<HTMLButtonElement>('[data-set-lang]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setLang === lang);
  });
  const q = engine.getQuality();
  setQualityGroup.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((b) => {
    b.classList.toggle('active', b.dataset.setQuality === q);
  });
  setMusicGroup.querySelectorAll<HTMLButtonElement>('[data-set-music]').forEach((b) => {
    b.classList.toggle('active', (b.dataset.setMusic === 'on') === sound.musicEnabled);
  });
  setSfxGroup.querySelectorAll<HTMLButtonElement>('[data-set-sfx]').forEach((b) => {
    b.classList.toggle('active', (b.dataset.setSfx === 'on') === sound.sfxEnabled);
  });
  btnMusic.textContent = sound.musicEnabled ? '🎵' : '🔕';
  btnSound.textContent = sound.sfxEnabled ? '🔊' : '🔇';
}

setLangGroup.querySelectorAll<HTMLButtonElement>('[data-set-lang]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const next = btn.dataset.setLang as Lang;
    setLang(next);
    renderCharacterGrid();
    syncModeSelectorUi();
    refreshAccountLabels();
    renderMpPeers(mp.getPeers());
    syncSettingsDialogUi();
  });
});

setQualityGroup.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.setQuality(btn.dataset.setQuality as QualityTier);
    syncSettingsDialogUi();
  });
});

setMusicGroup.querySelectorAll<HTMLButtonElement>('[data-set-music]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock();
    sound.setMusicEnabled(btn.dataset.setMusic === 'on');
    syncSettingsDialogUi();
  });
});

setSfxGroup.querySelectorAll<HTMLButtonElement>('[data-set-sfx]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.sfxEnabled = btn.dataset.setSfx === 'on';
    syncSettingsDialogUi();
  });
});

btnMusic.addEventListener('click', () => {
  sound.unlock();
  sound.setMusicEnabled(!sound.musicEnabled);
  syncSettingsDialogUi();
});

btnSound.addEventListener('click', () => {
  sound.sfxEnabled = !sound.sfxEnabled;
  syncSettingsDialogUi();
});

function toggleFullscreen(): void {
  if (!document.fullscreenElement) {
    void enterLandscapeFullscreen();
  } else {
    void document.exitFullscreen?.();
  }
}

btnFullscreen.addEventListener('click', toggleFullscreen);
btnSettingsFs.addEventListener('click', toggleFullscreen);

btnHelp.addEventListener('click', () => {
  if (settingsDialog.open) settingsDialog.close();
  if (engine.isPlaying() && !engine.isPaused()) engine.setPaused(true);
  helpDialog.showModal();
});
helpDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused() && !pauseDialog.open) engine.setPaused(false);
});

// ===== Online Multiplayer UI =====
function renderMpPeers(peers: RoomPeer[]): void {
  const code = mp.getRoomCode();
  const connected = mp.isConnected() && code !== null;
  mpDisconnectedView.classList.toggle('hidden', connected);
  mpConnectedView.classList.toggle('hidden', !connected);
  btnMp.classList.toggle('connected', connected);

  if (!connected) {
    mpBtnLabel.textContent = t('onlineRoom');
    mpPeersList.innerHTML = '';
    return;
  }

  mpBtnLabel.textContent = `${code} (${peers.length})`;
  mpRoomCodeDisplay.textContent = code;
  const isHost = mp.getIsHost();
  btnMpStart.classList.toggle('hidden', !isHost);
  mpWaitingHost.classList.toggle('hidden', isHost);

  mpPeersList.innerHTML = '';
  for (const p of peers) {
    const ch = PLAYABLE_CHARACTERS.find((c) => c.id === p.charId) ?? PLAYABLE_CHARACTERS[0];
    const row = document.createElement('div');
    row.className = 'mp-peer-row';
    const left = document.createElement('span');
    left.textContent = `${ch.emoji} ${p.name}${p.peerId === mp.getPeerId() ? ' (You)' : ''}`;
    const right = document.createElement('span');
    right.textContent = p.isHost ? '👑 Host' : '🎮 Ready';
    row.append(left, right);
    mpPeersList.appendChild(row);
  }
}

btnMp.addEventListener('click', () => {
  mpStatusMsg.textContent = '';
  if (engine.isPlaying() && !engine.isPaused()) engine.setPaused(true);
  mpDialog.showModal();
});
mpDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused() && !pauseDialog.open) engine.setPaused(false);
});

btnMpCreate.addEventListener('click', async () => {
  btnMpCreate.disabled = true;
  mpStatusMsg.textContent = t('loading');
  try {
    const code = await mp.createRoom(currentDisplayName, selectedChar.id);
    mpRoomCodeDisplay.textContent = code;
    renderMpPeers(mp.getPeers());
  } catch (err) {
    mpStatusMsg.className = 'form-msg error';
    mpStatusMsg.textContent = String(err);
  } finally {
    btnMpCreate.disabled = false;
  }
});

mpJoinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = mpCodeInput.value.trim().toUpperCase();
  if (!code) return;
  mpStatusMsg.textContent = t('loading');
  try {
    await mp.joinRoom(code, currentDisplayName, selectedChar.id, false);
    renderMpPeers(mp.getPeers());
  } catch (err) {
    mpStatusMsg.className = 'form-msg error';
    mpStatusMsg.textContent = String(err);
  }
});

btnMpCopy.addEventListener('click', async () => {
  const code = mp.getRoomCode();
  if (!code) return;
  const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(inviteUrl);
    btnMpCopy.textContent = t('copied');
    window.setTimeout(() => {
      btnMpCopy.textContent = t('copyInvite');
    }, 1800);
  } catch {
    mpStatusMsg.textContent = inviteUrl;
  }
});

btnMpStart.addEventListener('click', () => {
  mp.broadcastStart({
    mode: selectedMode,
    preset: selectedPreset,
    mapChoice: selectedMap,
  });
  launchCurrentSelection();
});

btnMpLeave.addEventListener('click', async () => {
  await mp.leaveRoom();
  emoteBar.classList.add('hidden');
  renderMpPeers([]);
});

emoteBar.querySelectorAll<HTMLButtonElement>('.emote-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const emoji = btn.dataset.emote ?? '💣';
    mp.broadcastEmote(emoji);
    engine.showRemoteEmote(currentDisplayName, emoji);
  });
});

// ===== Pause Handling =====
function togglePause(): void {
  if (!engine.isPlaying()) return;
  if (engine.isPaused()) {
    engine.setPaused(false);
    if (pauseDialog.open) pauseDialog.close();
  } else {
    engine.setPaused(true);
    pauseDialog.showModal();
  }
}

btnPause.addEventListener('click', togglePause);
btnResume.addEventListener('click', () => {
  engine.setPaused(false);
  pauseDialog.close();
});
btnRestart.addEventListener('click', launchCurrentSelection);
btnExitMenu.addEventListener('click', showMainMenu);
pauseDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused()) {
    engine.setPaused(false);
  }
});

window.addEventListener('keydown', (e) => {
  if (
    e.code === 'Escape' &&
    engine.isPlaying() &&
    !authDialog.open &&
    !leaderboardDialog.open &&
    !helpDialog.open &&
    !mpDialog.open &&
    !settingsDialog.open
  ) {
    if (!pauseDialog.open) {
      e.preventDefault();
      togglePause();
    }
  }
});

// ===== Mobile Virtual Joystick & Action Pad =====
let joyPointerId: number | null = null;
const JOY_MAX = 40;

function updateJoystickFromEvent(e: PointerEvent): void {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > JOY_MAX) {
    dx = (dx / dist) * JOY_MAX;
    dy = (dy / dist) * JOY_MAX;
  }
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  engine.setJoystick(dx / JOY_MAX, dy / JOY_MAX);
}

joystickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joyPointerId = e.pointerId;
  joystickZone.setPointerCapture(e.pointerId);
  updateJoystickFromEvent(e);
});

joystickZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  updateJoystickFromEvent(e);
});

const resetJoystick = (e: PointerEvent) => {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  joystickKnob.style.transform = 'translate(0px, 0px)';
  engine.setJoystick(0, 0);
};
joystickZone.addEventListener('pointerup', resetJoystick);
joystickZone.addEventListener('pointercancel', resetJoystick);

document.querySelectorAll<HTMLButtonElement>('.act-btn').forEach((btn) => {
  const act = btn.dataset.action as 'bomb' | 'punch' | 'jump' | 'grab';
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.classList.add('pressed');
    engine.triggerTouchAction(act, true);
  });
  const up = () => {
    btn.classList.remove('pressed');
    engine.triggerTouchAction(act, false);
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
});

// ===== Supabase Auth & Profile UI =====
function refreshAccountLabels(): void {
  if (currentUser) {
    authBtnLabel.textContent = currentDisplayName;
    menuAccountStatus.textContent = `${t('loggedInAs')} ${currentDisplayName}`;
    authLoggedOut.classList.add('hidden');
    authLoggedIn.classList.remove('hidden');
    profileNameDisplay.textContent = currentDisplayName;
    profileEmailDisplay.textContent = currentUser.email ?? '';
    profileNameInput.value = currentDisplayName;
  } else {
    authBtnLabel.textContent = t('signIn');
    menuAccountStatus.textContent = t('guestHint');
    authLoggedOut.classList.remove('hidden');
    authLoggedIn.classList.add('hidden');
  }
}

async function syncUserState(user: User | null): Promise<void> {
  currentUser = user;
  if (user) {
    const profile = await getOwnProfile(user.id);
    currentDisplayName =
      profile?.display_name ||
      (user.user_metadata?.display_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'BombSquad Player';
  } else {
    currentDisplayName = 'BombSquad Player';
  }
  progress = await loadBombSquadProgress(user);
  updateTicketsUi();
  renderCharacterGrid();
  refreshAccountLabels();
}

document.querySelectorAll<HTMLButtonElement>('.auth-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    authTabMode = tab.dataset.authTab as 'login' | 'signup';
    document.querySelectorAll('.auth-tab').forEach((el) => el.classList.remove('active'));
    tab.classList.add('active');
    displayNameField.classList.toggle('hidden', authTabMode !== 'signup');
    authSubmitBtn.textContent = authTabMode === 'signup' ? t('signupTab') : t('loginTab');
    authPassword.autocomplete = authTabMode === 'signup' ? 'new-password' : 'current-password';
    authMessage.textContent = '';
    authMessage.className = 'form-msg';
  });
});

btnAuth.addEventListener('click', () => {
  authMessage.textContent = '';
  profileMessage.textContent = '';
  if (engine.isPlaying() && !engine.isPaused()) engine.setPaused(true);
  authDialog.showModal();
});
authDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused() && !pauseDialog.open) engine.setPaused(false);
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authSubmitBtn.disabled = true;
  authMessage.className = 'form-msg';
  authMessage.textContent = t('loading');

  const email = authEmail.value.trim();
  const password = authPassword.value;
  const err =
    authTabMode === 'signup'
      ? await signUpWithEmail(email, password, authDisplayName.value)
      : await signInWithEmail(email, password);

  authSubmitBtn.disabled = false;
  if (err) {
    authMessage.className = 'form-msg error';
    authMessage.textContent = err;
    return;
  }

  authMessage.className = 'form-msg success';
  authMessage.textContent = authTabMode === 'signup' ? t('signupSuccess') : t('loginSuccess');
  const user = await getCurrentUser();
  await syncUserState(user);
  if (user && authTabMode === 'login') {
    window.setTimeout(() => authDialog.close(), 650);
  }
});

profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  profileMessage.className = 'form-msg';
  profileMessage.textContent = t('loading');
  const err = await updateDisplayName(currentUser.id, profileNameInput.value);
  if (err) {
    profileMessage.className = 'form-msg error';
    profileMessage.textContent = err;
    return;
  }
  currentDisplayName = profileNameInput.value.trim();
  refreshAccountLabels();
  profileMessage.className = 'form-msg success';
  profileMessage.textContent = t('profileSaved');
});

btnLogout.addEventListener('click', async () => {
  await signOutUser();
  await syncUserState(null);
  authDialog.close();
});

// ===== Leaderboard UI (with Explicit Error & Retry) =====
async function openLeaderboard(mode: GameMode = selectedMode): Promise<void> {
  lbActiveMode = mode;
  lbModeTabs.querySelectorAll<HTMLButtonElement>('.lb-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lbMode === mode);
  });
  if (engine.isPlaying() && !engine.isPaused()) engine.setPaused(true);
  if (!leaderboardDialog.open) leaderboardDialog.showModal();
  await loadLeaderboardRows(mode);
}

async function loadLeaderboardRows(mode: GameMode): Promise<void> {
  leaderboardList.innerHTML = `<p class="lb-empty">${t('loading')}</p>`;
  const { entries: rows, error } = await fetchLeaderboard(mode);

  if (error) {
    leaderboardList.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'lb-error-box';
    const msg = document.createElement('div');
    msg.textContent = `${t('lbError')} (${error})`;
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'secondary-btn';
    retryBtn.textContent = t('retry');
    retryBtn.addEventListener('click', () => void loadLeaderboardRows(mode));
    box.append(msg, retryBtn);
    leaderboardList.appendChild(box);
    return;
  }

  if (rows.length === 0) {
    leaderboardList.innerHTML = `<p class="lb-empty">${t('lbEmpty')}</p>`;
    return;
  }

  leaderboardList.innerHTML = '';
  rows.forEach((entry, idx) => {
    const row = document.createElement('div');
    const isMine = currentUser && entry.user_id === currentUser.id;
    row.className = `lb-row${idx === 0 ? ' top-1' : ''}${isMine ? ' mine' : ''}`;

    const rank = document.createElement('span');
    rank.className = 'lb-rank';
    rank.textContent = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;

    const name = document.createElement('span');
    name.className = 'lb-name';
    name.textContent = entry.display_name;

    const meta = document.createElement('span');
    meta.className = 'lb-meta';
    meta.textContent =
      mode === 'meteor_shower' || mode === 'king_of_the_hill'
        ? `${entry.wave}s • ${entry.kills} KO`
        : mode === 'ctf'
          ? `${entry.wave}/3 🏁 • ${entry.kills} KO`
          : mode === 'football'
            ? `${entry.wave} pts • ${entry.kills} KO`
            : `${t('wave')} ${entry.wave} • ${entry.kills} KO`;

    const scoreEl = document.createElement('span');
    scoreEl.className = 'lb-score';
    scoreEl.textContent = entry.score.toLocaleString();

    row.append(rank, name, meta, scoreEl);
    leaderboardList.appendChild(row);
  });
}

btnLeaderboard.addEventListener('click', () => openLeaderboard(selectedMode));
leaderboardDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused() && !pauseDialog.open) engine.setPaused(false);
});
lbModeTabs.querySelectorAll<HTMLButtonElement>('.lb-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    lbActiveMode = tab.dataset.lbMode as GameMode;
    lbModeTabs.querySelectorAll('.lb-tab').forEach((b) => b.classList.remove('active'));
    tab.classList.add('active');
    void loadLeaderboardRows(lbActiveMode);
  });
});

// ===== Boot =====
setLang('my');
updateTicketsUi();
renderCharacterGrid();
syncModeSelectorUi();
syncSettingsDialogUi();
void getCurrentUser().then(syncUserState);
supabase.auth.onAuthStateChange((_event, session) => {
  void syncUserState(session?.user ?? null);
});

// Check shareable ?room=XXXX invite link
const urlRoom = new URLSearchParams(window.location.search).get('room');
if (urlRoom && /^[A-Za-z0-9]{3,6}$/.test(urlRoom.trim())) {
  mpCodeInput.value = urlRoom.trim().toUpperCase();
  mpDialog.showModal();
  void mp.joinRoom(urlRoom.trim().toUpperCase(), currentDisplayName, selectedChar.id, false).then(() => {
    renderMpPeers(mp.getPeers());
  });
}

// Register Offline PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
