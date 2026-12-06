import * as THREE from 'three';
import { CharacterDef, POWERUP_COLORS, PowerupType } from './constants';

const texCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalize(key: string, canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  texCache.set(key, tex);
  return tex;
}

/** Lush painterly Doom Shroom cap grass & mossy spot texture */
export function getDoomShroomTexture(): THREE.CanvasTexture {
  const key = 'arena_doom_shroom';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  // Rich radial grass/moss gradient
  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#6ed465');
  grad.addColorStop(0.55, '#4eb850');
  grad.addColorStop(0.84, '#3a9b47');
  grad.addColorStop(0.92, '#d95d2b');
  grad.addColorStop(1, '#a93b1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Painterly grass tufts & dappled light patches
  for (let i = 0; i < 420; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 218;
    const x = 256 + Math.cos(a) * r;
    const y = 256 + Math.sin(a) * r;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(170, 245, 130, 0.24)' : 'rgba(28, 95, 42, 0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + Math.random() * 10, 3 + Math.random() * 7, Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle concentric combat rings in center
  ctx.strokeStyle = 'rgba(255, 250, 210, 0.22)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(256, 256, 70, 0, Math.PI * 2);
  ctx.stroke();

  // Cream mushroom cap spots around outer orange edge
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = 256 + Math.cos(a) * 234;
    const y = 256 + Math.sin(a) * 234;
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 11, a + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 60, 15, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  return finalize(key, c);
}

/** Sunlit medieval sandstone cobblestone floor for Courtyard */
export function getCourtyardTexture(): THREE.CanvasTexture {
  const key = 'arena_courtyard';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 8;
  const cw = 512 / cols;
  const ch = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const offset = (r % 2) * (cw * 0.5);
      const x = ((col * cw + offset) % 512) - 4;
      const y = r * ch;
      const shade = 152 + ((r * 19 + col * 37) % 36);
      const warm = 8 + ((r * 11 + col * 13) % 14);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.6)}, ${shade - 4})`;
      ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
      // Top-left sunlit bevel highlight
      ctx.fillStyle = 'rgba(255, 250, 235, 0.22)';
      ctx.fillRect(x + 3, y + 3, cw - 6, 4);
      // Mortar shadow
      ctx.strokeStyle = 'rgba(55, 62, 74, 0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
    }
  }

  // Moss patches in corners of tiles
  for (let i = 0; i < 75; i++) {
    ctx.fillStyle = 'rgba(72, 138, 70, 0.25)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 9, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalize(key, c, 2, 2);
}

/** Sunlit canyon rock & wooden bridge planks for Rampage */
export function getRampageTexture(): THREE.CanvasTexture {
  const key = 'arena_rampage';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#c78b52');
  grad.addColorStop(0.5, '#b67841');
  grad.addColorStop(1, '#9d6032');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal wooden timber deck planks in middle strip
  ctx.fillStyle = '#8b572a';
  ctx.fillRect(0, 140, 512, 232);
  for (let y = 140; y < 372; y += 29) {
    ctx.fillStyle = y % 58 === 0 ? '#a16635' : '#8e572b';
    ctx.fillRect(0, y + 2, 512, 25);
    ctx.strokeStyle = 'rgba(50, 24, 8, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
    // Plank nail bolts
    ctx.fillStyle = '#3f2818';
    for (let nx = 32; nx < 512; nx += 128) {
      ctx.beginPath();
      ctx.arc(nx, y + 14, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Painted red/white danger stripe along north & south cliff edges
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#ef4444' : '#fef3c7';
    ctx.fillRect(x, 8, 32, 16);
    ctx.fillRect(x, 488, 32, 16);
  }

  // Rock grain speckles
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,230,190,0.16)' : 'rgba(60,25,8,0.16)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 5, 5);
  }

  return finalize(key, c);
}

/** Painted sky dome gradient + fluffy sunlit clouds */
export function getSkyDomeTexture(theme: 'alpine' | 'castle' | 'sunset' | 'winter'): THREE.CanvasTexture {
  const key = `sky_${theme}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (theme === 'alpine') {
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.42, '#7dd3fc');
    grad.addColorStop(0.62, '#d8f5e5');
    grad.addColorStop(0.76, '#65a38d');
    grad.addColorStop(1, '#274c5b');
  } else if (theme === 'castle') {
    grad.addColorStop(0, '#4f8ef7');
    grad.addColorStop(0.44, '#93c5fd');
    grad.addColorStop(0.64, '#fef3c7');
    grad.addColorStop(0.78, '#7c8ea6');
    grad.addColorStop(1, '#334155');
  } else if (theme === 'winter') {
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(0.45, '#bae6fd');
    grad.addColorStop(0.66, '#f0f9ff');
    grad.addColorStop(0.8, '#94c5e8');
    grad.addColorStop(1, '#476b8c');
  } else {
    grad.addColorStop(0, '#4338ca');
    grad.addColorStop(0.32, '#db2777');
    grad.addColorStop(0.55, '#fb923c');
    grad.addColorStop(0.68, '#fde68a');
    grad.addColorStop(0.82, '#7c2d12');
    grad.addColorStop(1, '#291512');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Soft stylized clouds across upper sky
  ctx.fillStyle = theme === 'sunset' ? 'rgba(255, 224, 180, 0.5)' : 'rgba(255, 255, 255, 0.65)';
  for (let i = 0; i < 16; i++) {
    const cx = (i / 16) * 512 + Math.random() * 24;
    const cy = 48 + Math.random() * 68;
    const rx = 24 + Math.random() * 34;
    const ry = 8 + Math.random() * 11;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant mountain silhouette band at horizon
  ctx.fillStyle = theme === 'sunset' ? 'rgba(90, 28, 30, 0.55)' : 'rgba(52, 92, 118, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, 175);
  for (let x = 0; x <= 512; x += 32) {
    const h = 138 + Math.sin(x * 0.04) * 18 + Math.cos(x * 0.09) * 10;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(512, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  return finalize(key, c);
}

/** Expressive painted face texture for BombSquad characters */
export function getCharacterFaceTexture(style: CharacterDef['style'], skinHex: string): THREE.CanvasTexture {
  const key = `face_${style}_${skinHex}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  // Rosy cheeks
  if (style !== 'ninja' && style !== 'bear') {
    ctx.fillStyle = 'rgba(255, 115, 115, 0.32)';
    ctx.beginPath();
    ctx.ellipse(76, 150, 20, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(180, 150, 20, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ninja face mask band
  if (style === 'ninja') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fcd5b5';
    ctx.beginPath();
    ctx.roundRect(52, 90, 152, 54, 22);
    ctx.fill();
  } else if (style === 'cyborg') {
    // Glowing cyan visor for B-9000!
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(44, 88, 168, 56, 16);
    ctx.fill();
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(62, 108, 132, 18);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(88, 166, 80, 10);
    return finalize(key, c);
  } else if (style === 'bones') {
    // Classic BombSquad Bones skull face!
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(96, 118, 25, 0, Math.PI * 2);
    ctx.arc(160, 118, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(96, 118, 7, 0, Math.PI * 2);
    ctx.arc(160, 118, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(92, 164, 72, 18);
    ctx.fillStyle = '#f8fafc';
    for (let tx = 100; tx < 160; tx += 14) ctx.fillRect(tx, 166, 8, 14);
    return finalize(key, c);
  }

  // Expressive eyes
  const eyeY = 118;
  for (const ex of [96, 160]) {
    if (style === 'pirate' && ex === 160) {
      // Pirate eyepatch + strap
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(40, 82);
      ctx.lineTo(220, 134);
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 26, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Pupil
    ctx.fillStyle = style === 'ninja' ? '#38bdf8' : '#0f172a';
    ctx.beginPath();
    ctx.arc(ex + (ex < 128 ? 3 : -3), eyeY + 2, 11, 0, Math.PI * 2);
    ctx.fill();
    // Catchlight glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 5, eyeY - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = style === 'frosty' ? '#334155' : style === 'kronk' ? '#78350f' : '#1e293b';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const angry = style === 'kronk' || style === 'ninja' || style === 'pirate';
  ctx.beginPath();
  ctx.moveTo(74, angry ? 84 : 86);
  ctx.lineTo(118, angry ? 96 : 82);
  ctx.moveTo(182, angry ? 84 : 86);
  ctx.lineTo(138, angry ? 96 : 82);
  ctx.stroke();

  // Mouth / Mustache / Beard
  if (style === 'mel') {
    // Jolly chef mustache
    ctx.fillStyle = '#5c3317';
    ctx.beginPath();
    ctx.ellipse(106, 160, 26, 11, -0.25, 0, Math.PI * 2);
    ctx.ellipse(150, 160, 26, 11, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'kronk') {
    // Viking bushy beard
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(128, 178, 52, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(102, 162, 52, 14);
  } else if (style === 'ninja') {
    // Covered by ninja hood
  } else if (style === 'bear') {
    ctx.fillStyle = '#e7c39c';
    ctx.beginPath();
    ctx.ellipse(128, 158, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(128, 148, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'wizard' || style === 'santa') {
    // Fluffy white wizard/Santa beard
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(128, 184, 56, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(128, 160, 13, 0, Math.PI);
    ctx.fill();
  } else if (style === 'frosty') {
    // Coal smile dots
    ctx.fillStyle = '#1e293b';
    for (const [mx, my] of [
      [100, 164],
      [114, 172],
      [128, 175],
      [142, 172],
      [156, 164],
    ]) {
      ctx.beginPath();
      ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Classic BombSquad big grin!
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(128, 158, 28, 0.1, Math.PI - 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(105, 158, 46, 10);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  return finalize(key, c);
}

/** High-contrast stylized BombSquad Powerup Box texture */
export function getPowerupBoxTexture(type: PowerupType): THREE.CanvasTexture {
  const key = `pu_${type}`;
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);
  const info = POWERUP_COLORS[type];
  const hex = `#${info.bg.toString(16).padStart(6, '0')}`;

  // Vibrant radial glossy base
  const g = ctx.createRadialGradient(100, 90, 20, 128, 128, 170);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.18, hex);
  g.addColorStop(1, '#111827');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Heavy cartoon frame + corner bolts
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 18;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 248);

  // Center medallion
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.beginPath();
  ctx.arc(128, 128, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.font = 'bold 104px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.emoji, 128, 136);

  return finalize(key, c);
}

/** High-detail wooden plank TNT crate texture */
export function getTntCrateTexture(): THREE.CanvasTexture {
  const key = 'crate_tnt';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  // Wood planks
  ctx.fillStyle = '#c87528';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#d88635' : '#b86820';
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = '#6b3710';
    ctx.fillRect(0, y + 30, 256, 2);
  }

  // Diagonal reinforcement beam + heavy wood border
  ctx.strokeStyle = '#7c3f0d';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 234, 234);
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 250, 250);

  // Bold red TNT banner
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(18, 78, 220, 100);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 78, 220, 100);

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 76px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 128, 132);

  // Corner iron rivets
  ctx.fillStyle = '#334155';
  for (const [rx, ry] of [
    [22, 22],
    [234, 22],
    [22, 234],
    [234, 234],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalize(key, c);
}

/** Sunlit striped green Football Stadium pitch with Blue & Red End Zones (maps.py) */
export function getFootballStadiumTexture(): THREE.CanvasTexture {
  const key = 'arena_football_stadium';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 256);

  // Striped stadium turf
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#4ec253' : '#3ea945';
    ctx.fillRect(x, 0, 32, 256);
  }

  // Blue Left End Zone & Red Right End Zone
  ctx.fillStyle = 'rgba(37, 99, 235, 0.72)';
  ctx.fillRect(0, 0, 64, 256);
  ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
  ctx.fillRect(448, 0, 64, 256);

  // Crisp white yard lines & center circle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);
  for (const x of [64, 128, 192, 256, 320, 384, 448]) {
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, 252);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(256, 128, 42, 0, Math.PI * 2);
  ctx.stroke();

  return finalize(key, c);
}
export function getLakeFrigidTexture(): THREE.CanvasTexture {
  const key = 'arena_lake_frigid';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0, '#e0f7ff');
  grad.addColorStop(0.62, '#bae6fd');
  grad.addColorStop(0.84, '#7dd3fc');
  grad.addColorStop(0.92, '#f8fafc');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 24; i++) {
    const x1 = 90 + Math.random() * 330;
    const y1 = 90 + Math.random() * 330;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + (Math.random() - 0.5) * 90, y1 + (Math.random() - 0.5) * 90);
    ctx.stroke();
  }

  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 5, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalize(key, c);
}

/** Clean lush alpine meadow grass texture for Bridgit islands */
export function getMeadowGrassTexture(): THREE.CanvasTexture {
  const key = 'arena_meadow_grass';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(512, 512);

  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#6ed465');
  grad.addColorStop(0.5, '#52be55');
  grad.addColorStop(1, '#3da148');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 380; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(180, 248, 138, 0.25)' : 'rgba(26, 94, 42, 0.2)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 512, Math.random() * 512, 5 + Math.random() * 11, 3 + Math.random() * 7, Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dirt stone border frame around island edges
  ctx.strokeStyle = 'rgba(138, 92, 52, 0.55)';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 492, 492);

  return finalize(key, c);
}

/** Wooden suspension bridge planks for Bridgit */
export function getBridgePlanksTexture(): THREE.CanvasTexture {
  const key = 'arena_bridge_planks';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#9c6230';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 24) {
    ctx.fillStyle = x % 48 === 0 ? '#b0723b' : '#965d2d';
    ctx.fillRect(x + 2, 0, 20, 256);
    ctx.fillStyle = '#4a260a';
    ctx.fillRect(x, 0, 2, 256);
  }
  return finalize(key, c, 2, 1);
}

/** Soft painted radial explosion scorch / frost decal */
export function getScorchTexture(isIce: boolean): THREE.CanvasTexture {
  const key = isIce ? 'scorch_ice' : 'scorch_fire';
  if (texCache.has(key)) return texCache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);

  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  if (isIce) {
    grad.addColorStop(0, 'rgba(224, 248, 255, 0.85)');
    grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.45)');
    grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
  } else {
    grad.addColorStop(0, 'rgba(22, 14, 10, 0.68)');
    grad.addColorStop(0.45, 'rgba(35, 22, 14, 0.36)');
    grad.addColorStop(0.75, 'rgba(60, 32, 14, 0.12)');
    grad.addColorStop(1, 'rgba(20, 14, 10, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.2;
    const len = 72 + Math.random() * 44;
    ctx.strokeStyle = isIce ? 'rgba(255,255,255,0.42)' : 'rgba(22,14,10,0.28)';
    ctx.lineWidth = 4 + Math.random() * 5;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len);
    ctx.stroke();
  }

  return finalize(key, c);
}
