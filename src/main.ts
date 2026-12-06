import './styles.css';
import type { User } from '@supabase/supabase-js';
import {
  CharacterDef,
  GameMode,
  MapChoice,
  OnslaughtPreset,
  PLAYABLE_CHARACTERS,
  QualityTier,
} from './game/constants';
import { BombSquadEngine, HudSnapshot, MatchResult } from './game/engine';
import { sound } from './game/audio';
import { getLang, setLang, t } from './i18n/mm';
import {
  fetchLeaderboard,
  getCurrentUser,
  getOwnProfile,
  signInWithEmail,
  signOutUser,
  signUpWithEmail,
  submitBombSquadScore,
  supabase,
  updateDisplayName,
} from './services/supabase';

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

const touchControls = document.getElementById('touch-controls') as HTMLDivElement;
const joystickZone = document.getElementById('joystick-zone') as HTMLDivElement;
const joystickKnob = document.getElementById('joystick-knob') as HTMLDivElement;

const btnLang = document.getElementById('btn-lang') as HTMLButtonElement;
const btnQuality = document.getElementById('btn-quality') as HTMLButtonElement;
const btnMusic = document.getElementById('btn-music') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement;
const btnLeaderboard = document.getElementById('btn-leaderboard') as HTMLButtonElement;
const btnHelp = document.getElementById('btn-help') as HTMLButtonElement;
const btnAuth = document.getElementById('btn-auth') as HTMLButtonElement;
const authBtnLabel = document.getElementById('auth-btn-label') as HTMLSpanElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;

const modeSelector = document.getElementById('mode-selector') as HTMLDivElement;
const presetRow = document.getElementById('preset-row') as HTMLDivElement;
const presetSelector = document.getElementById('preset-selector') as HTMLDivElement;
const mapSelector = document.getElementById('map-selector') as HTMLDivElement;
const charSelector = document.getElementById('char-selector') as HTMLDivElement;
const menuAccountStatus = document.getElementById('menu-account-status') as HTMLSpanElement;

// Native <dialog> elements (Modern Web Guidance)
const authDialog = document.getElementById('auth-dialog') as HTMLDialogElement;
const leaderboardDialog = document.getElementById('leaderboard-dialog') as HTMLDialogElement;
const helpDialog = document.getElementById('help-dialog') as HTMLDialogElement;
const pauseDialog = document.getElementById('pause-dialog') as HTMLDialogElement;
const resultDialog = document.getElementById('result-dialog') as HTMLDialogElement;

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

// ===== App State =====
let selectedMode: GameMode = 'onslaught';
let selectedPreset: OnslaughtPreset = 'training';
let selectedMap: MapChoice = 'auto';
let selectedChar: CharacterDef = PLAYABLE_CHARACTERS[0];
let authTabMode: 'login' | 'signup' = 'login';
let lbActiveMode: GameMode = 'onslaught';
let currentUser: User | null = null;
let currentDisplayName = 'BombSquad Player';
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

// ===== Initialize 3D Engine =====
const engine = new BombSquadEngine(canvas, {
  onHudUpdate: renderHud,
  onBanner: showBanner,
  onPopup: spawnFloatingPopup,
  onKillFeed: pushKillFeed,
  onMatchEnd: handleMatchEnd,
});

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
      : String(hud.wave);
  hudHpBar.style.width = `${hud.hpPct}%`;
  hudShieldBar.style.width = `${hud.shieldPct}%`;
  hudBombIcon.textContent = hud.bombIcon;
  hudBombInfo.textContent = hud.bombInfo;

  // Active Boss HP Bar
  if (hud.boss) {
    bossBar.classList.remove('hidden');
    bossNameEl.textContent = `👑 ${hud.boss.name}`;
    bossHpFill.style.width = `${hud.boss.hpPct}%`;
    bossShieldFill.style.width = `${hud.boss.shieldPct}%`;
  } else {
    bossBar.classList.add('hidden');
  }

  // Active Powerup Buff Chips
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

  if (currentUser) {
    resultSyncStatus.textContent = t('syncSaving');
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
      ? t('syncSaved')
      : `${t('syncError')}: ${res.error ?? ''}`;
  } else {
    resultSyncStatus.textContent = t('syncGuest');
    if (!resultDialog.open) resultDialog.showModal();
  }
}

// ===== Character Picker Rendering =====
function renderCharacterGrid(): void {
  charSelector.innerHTML = '';
  for (const ch of PLAYABLE_CHARACTERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `char-card${ch.id === selectedChar.id ? ' active' : ''}`;
    const hex = `#${ch.color.toString(16).padStart(6, '0')}`;
    const hi = `#${ch.highlight.toString(16).padStart(6, '0')}`;
    const swatch = document.createElement('div');
    swatch.className = 'char-swatch';
    swatch.style.background = `linear-gradient(135deg, ${hex}, ${hi})`;
    swatch.textContent = ch.emoji;

    const label = document.createElement('strong');
    label.textContent = getLang() === 'my' ? ch.nameMm : ch.name;

    btn.append(swatch, label);
    btn.addEventListener('click', () => {
      selectedChar = ch;
      renderCharacterGrid();
    });
    charSelector.appendChild(btn);
  }
}

// ===== Match Lifecycle Controls =====
function launchCurrentSelection(): void {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (resultDialog.open) resultDialog.close();
  if (pauseDialog.open) pauseDialog.close();
  menuOverlay.classList.add('hidden');
  document.body.classList.add('playing');
  hudStats.classList.remove('hidden');
  btnPause.classList.remove('hidden');

  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  touchControls.classList.toggle('hidden', !isTouchDevice);
  killFeed.innerHTML = '';
  buffBar.innerHTML = '';
  bossBar.classList.add('hidden');

  engine.startMatch(selectedMode, selectedPreset, selectedChar, selectedMap);
}

function showMainMenu(): void {
  if (pauseDialog.open) pauseDialog.close();
  if (resultDialog.open) resultDialog.close();
  document.body.classList.remove('playing');
  engine.returnToMenu();
  hudStats.classList.add('hidden');
  btnPause.classList.add('hidden');
  touchControls.classList.add('hidden');
  bannerOverlay.classList.add('hidden');
  bossBar.classList.add('hidden');
  buffBar.innerHTML = '';
  killFeed.innerHTML = '';
  menuOverlay.classList.remove('hidden');
  engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
}

// ===== Mode, Preset & Map Selectors =====
modeSelector.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedMode = card.dataset.mode as GameMode;
    modeSelector.querySelectorAll('.mode-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    presetRow.classList.toggle('hidden', selectedMode !== 'onslaught');
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

presetSelector.querySelectorAll<HTMLButtonElement>('.preset-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedPreset = pill.dataset.preset as OnslaughtPreset;
    presetSelector.querySelectorAll('.preset-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

mapSelector.querySelectorAll<HTMLButtonElement>('.preset-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    selectedMap = pill.dataset.map as MapChoice;
    mapSelector.querySelectorAll('.preset-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    engine.previewArenaForMode(selectedMode, selectedPreset, selectedMap);
  });
});

btnPlay.addEventListener('click', launchCurrentSelection);
btnPlayAgain.addEventListener('click', launchCurrentSelection);
btnResultMenu.addEventListener('click', showMainMenu);
btnResultLb.addEventListener('click', () => {
  if (resultDialog.open) resultDialog.close();
  openLeaderboard(selectedMode);
});

// Pause handling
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
  if (e.code === 'Escape' && engine.isPlaying() && !authDialog.open && !leaderboardDialog.open && !helpDialog.open) {
    if (!pauseDialog.open) {
      e.preventDefault();
      togglePause();
    }
  }
});

// Language, Quality, Music, Sound & Fullscreen Toggles
btnLang.addEventListener('click', () => {
  const next = getLang() === 'my' ? 'en' : 'my';
  setLang(next);
  btnLang.textContent = next === 'my' ? 'မြန်မာ' : 'EN';
  renderCharacterGrid();
  refreshAccountLabels();
});

const qualityCycle: QualityTier[] = ['high', 'medium', 'low'];
const qualityLabels: Record<QualityTier, string> = { high: 'HD', medium: 'MD', low: 'LD' };
btnQuality.addEventListener('click', () => {
  const idx = qualityCycle.indexOf(engine.getQuality());
  const next = qualityCycle[(idx + 1) % qualityCycle.length];
  engine.setQuality(next);
  btnQuality.textContent = qualityLabels[next];
});

btnMusic.addEventListener('click', () => {
  sound.unlock();
  sound.setMusicEnabled(!sound.musicEnabled);
  btnMusic.textContent = sound.musicEnabled ? '🎵' : '🔕';
});

btnSound.addEventListener('click', () => {
  sound.sfxEnabled = !sound.sfxEnabled;
  btnSound.textContent = sound.sfxEnabled ? '🔊' : '🔇';
});

btnFullscreen.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    void document.documentElement.requestFullscreen?.();
  } else {
    void document.exitFullscreen?.();
  }
});

btnHelp.addEventListener('click', () => {
  if (engine.isPlaying() && !engine.isPaused()) engine.setPaused(true);
  helpDialog.showModal();
});
helpDialog.addEventListener('close', () => {
  if (engine.isPlaying() && engine.isPaused() && !pauseDialog.open) engine.setPaused(false);
});

// ===== Mobile Virtual Joystick & Action Pad =====
let joyPointerId: number | null = null;
const JOY_MAX = 42;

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
    menuAccountStatus.textContent = `${t('loggedInAs')} ${currentDisplayName} (${currentUser.email ?? ''})`;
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

// ===== Leaderboard UI =====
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
  const rows = await fetchLeaderboard(mode);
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
renderCharacterGrid();
void getCurrentUser().then(syncUserState);
supabase.auth.onAuthStateChange((_event, session) => {
  void syncUserState(session?.user ?? null);
});
