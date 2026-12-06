import * as THREE from 'three';
import {
  ARENAS,
  ArenaId,
  BOMB_SPECS,
  BombType,
  CharacterDef,
  POWERUP_COLORS,
  PowerupType,
} from './constants';

export interface FighterRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftGlove: THREE.Mesh;
  rightGlove: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  iceMesh: THREE.Mesh;
  curseRing: THREE.Mesh;
  shadow: THREE.Mesh;
}

const sharedGeo = {
  sphere: new THREE.SphereGeometry(1, 18, 14),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  cone: new THREE.ConeGeometry(1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.16, 10, 24),
  shadowDisc: new THREE.CircleGeometry(0.65, 20),
};

const powerupTextureCache = new Map<PowerupType, THREE.CanvasTexture>();
let tntTextureCache: THREE.CanvasTexture | null = null;

function createPowerupTexture(type: PowerupType): THREE.CanvasTexture {
  const cached = powerupTextureCache.get(type);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const info = POWERUP_COLORS[type];
  const hex = `#${info.bg.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 128, 128);

  // Glossy bevel border
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 112, 112);

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(info.emoji, 64, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  powerupTextureCache.set(type, tex);
  return tex;
}

function createTntTexture(): THREE.CanvasTexture {
  if (tntTextureCache) return tntTextureCache;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c26a1b';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#7c3f0d';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(10, 38, 108, 52);

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tntTextureCache = tex;
  return tex;
}

export function createFighterRig(
  color: number,
  highlight: number,
  style: CharacterDef['style'],
  isPlayer = false,
): FighterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const mainMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.42,
    metalness: 0.08,
  });
  const hiMat = new THREE.MeshStandardMaterial({
    color: highlight,
    roughness: 0.35,
    metalness: 0.12,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: style === 'ninja' ? 0x1e293b : 0xfcd5b5,
    roughness: 0.55,
  });

  // Torso (chunky BombSquad clay style)
  const torsoScale = style === 'kronk' ? 1.15 : style === 'mel' ? 1.08 : 0.96;
  const torso = new THREE.Mesh(sharedGeo.sphere, mainMat);
  torso.scale.set(0.42 * torsoScale, 0.48 * torsoScale, 0.38 * torsoScale);
  torso.position.y = 0.72;
  torso.castShadow = true;
  body.add(torso);

  // Belt / sash
  const belt = new THREE.Mesh(sharedGeo.cyl, hiMat);
  belt.scale.set(0.41 * torsoScale, 0.11, 0.39 * torsoScale);
  belt.position.y = 0.58;
  body.add(belt);

  // Head
  const head = new THREE.Mesh(sharedGeo.sphere, skinMat);
  head.scale.set(0.34, 0.36, 0.34);
  head.position.y = 1.32;
  head.castShadow = true;
  body.add(head);

  // Eyes (facing +Z)
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const sx of [-0.11, 0.11]) {
    const eye = new THREE.Mesh(sharedGeo.sphere, eyeWhiteMat);
    eye.scale.set(0.075, 0.09, 0.05);
    eye.position.set(sx, 1.36, 0.29);
    body.add(eye);
    const pupil = new THREE.Mesh(sharedGeo.sphere, pupilMat);
    pupil.scale.set(0.04, 0.045, 0.03);
    pupil.position.set(sx, 1.36, 0.33);
    body.add(pupil);
  }

  // Distinct headgear per BombSquad character archetype
  if (style === 'spaz' || style === 'zoe') {
    const hair = new THREE.Mesh(sharedGeo.cone, hiMat);
    hair.scale.set(0.28, 0.34, 0.28);
    hair.position.set(0, 1.68, -0.02);
    body.add(hair);
  } else if (style === 'kronk') {
    const hornL = new THREE.Mesh(sharedGeo.cone, hiMat);
    hornL.scale.set(0.08, 0.24, 0.08);
    hornL.position.set(-0.24, 1.62, 0);
    hornL.rotation.z = 0.45;
    body.add(hornL);
    const hornR = hornL.clone();
    hornR.position.x = 0.24;
    hornR.rotation.z = -0.45;
    body.add(hornR);
  } else if (style === 'mel') {
    const chefHat = new THREE.Mesh(sharedGeo.cyl, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    chefHat.scale.set(0.3, 0.32, 0.3);
    chefHat.position.set(0, 1.72, 0);
    body.add(chefHat);
  } else if (style === 'ninja') {
    const band = new THREE.Mesh(sharedGeo.torus, hiMat);
    band.scale.set(0.33, 0.33, 0.33);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.46;
    body.add(band);
  } else if (style === 'pirate') {
    const hat = new THREE.Mesh(sharedGeo.box, new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5 }));
    hat.scale.set(0.68, 0.16, 0.44);
    hat.position.set(0, 1.66, 0);
    body.add(hat);
  }

  // Arms
  const leftArm = new THREE.Mesh(sharedGeo.sphere, mainMat);
  leftArm.scale.set(0.15, 0.32, 0.15);
  leftArm.position.set(-0.48 * torsoScale, 0.8, 0.05);
  leftArm.castShadow = true;
  body.add(leftArm);

  const rightArm = new THREE.Mesh(sharedGeo.sphere, mainMat);
  rightArm.scale.set(0.15, 0.32, 0.15);
  rightArm.position.set(0.48 * torsoScale, 0.8, 0.05);
  rightArm.castShadow = true;
  body.add(rightArm);

  // Boxing gloves (hidden unless punch powerup active)
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xff2d20,
    roughness: 0.25,
    metalness: 0.1,
    emissive: 0x660000,
  });
  const leftGlove = new THREE.Mesh(sharedGeo.sphere, gloveMat);
  leftGlove.scale.set(0.24, 0.24, 0.26);
  leftGlove.position.set(-0.52 * torsoScale, 0.68, 0.22);
  leftGlove.visible = false;
  body.add(leftGlove);

  const rightGlove = leftGlove.clone();
  rightGlove.position.x = 0.52 * torsoScale;
  body.add(rightGlove);

  // Legs
  const leftLeg = new THREE.Mesh(sharedGeo.sphere, hiMat);
  leftLeg.scale.set(0.16, 0.25, 0.18);
  leftLeg.position.set(-0.2, 0.24, 0);
  leftLeg.castShadow = true;
  body.add(leftLeg);

  const rightLeg = new THREE.Mesh(sharedGeo.sphere, hiMat);
  rightLeg.scale.set(0.16, 0.25, 0.18);
  rightLeg.position.set(0.2, 0.24, 0);
  rightLeg.castShadow = true;
  body.add(rightLeg);

  // Player ring indicator on ground
  if (isPlayer) {
    const ring = new THREE.Mesh(
      sharedGeo.torus,
      new THREE.MeshBasicMaterial({ color: 0x2ce4ff, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(0.68, 0.68, 0.25);
    ring.position.y = 0.05;
    root.add(ring);
  }

  // Energy Shield bubble (from BombSquad shield powerup)
  const shieldMesh = new THREE.Mesh(
    sharedGeo.sphere,
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
    }),
  );
  shieldMesh.scale.set(0.95, 1.05, 0.95);
  shieldMesh.position.y = 0.92;
  shieldMesh.visible = false;
  body.add(shieldMesh);

  // Ice Freeze block
  const iceMesh = new THREE.Mesh(
    sharedGeo.box,
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.56,
      roughness: 0.12,
    }),
  );
  iceMesh.scale.set(1.25, 1.85, 1.25);
  iceMesh.position.y = 0.92;
  iceMesh.visible = false;
  body.add(iceMesh);

  // Cursed purple aura ring
  const curseRing = new THREE.Mesh(
    sharedGeo.torus,
    new THREE.MeshBasicMaterial({ color: 0xc026d3, transparent: true, opacity: 0.9 }),
  );
  curseRing.rotation.x = Math.PI / 2;
  curseRing.scale.set(0.85, 0.85, 0.45);
  curseRing.position.y = 1.85;
  curseRing.visible = false;
  body.add(curseRing);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    sharedGeo.shadowDisc,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftGlove,
    rightGlove,
    shieldMesh,
    iceMesh,
    curseRing,
    shadow,
  };
}

export function createBombMesh(type: BombType): THREE.Group {
  const group = new THREE.Group();
  const spec = BOMB_SPECS[type];

  if (type === 'tnt') {
    const crate = new THREE.Mesh(
      sharedGeo.box,
      new THREE.MeshStandardMaterial({
        map: createTntTexture(),
        roughness: 0.55,
      }),
    );
    crate.scale.set(1.05, 1.05, 1.05);
    crate.castShadow = true;
    group.add(crate);
    return group;
  }

  if (type === 'land_mine') {
    const disc = new THREE.Mesh(
      sharedGeo.cyl,
      new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.35, metalness: 0.4 }),
    );
    disc.scale.set(0.46, 0.16, 0.46);
    disc.castShadow = true;
    group.add(disc);

    const led = new THREE.Mesh(
      sharedGeo.sphere,
      new THREE.MeshStandardMaterial({
        color: spec.accentColor,
        emissive: spec.accentColor,
        emissiveIntensity: 1.5,
      }),
    );
    led.name = 'led';
    led.scale.set(0.14, 0.1, 0.14);
    led.position.y = 0.11;
    group.add(led);
    return group;
  }

  // Standard / Ice / Sticky / Impact spherical bomb
  const radius = type === 'impact' ? 0.34 : 0.39;
  const ball = new THREE.Mesh(
    sharedGeo.sphere,
    new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: type === 'sticky' ? 0.25 : 0.3,
      metalness: type === 'normal' || type === 'impact' ? 0.45 : 0.15,
      emissive: type === 'ice' ? 0x0284c7 : type === 'sticky' ? 0x166534 : 0x000000,
      emissiveIntensity: 0.35,
    }),
  );
  ball.scale.setScalar(radius);
  ball.castShadow = true;
  group.add(ball);

  if (type === 'impact') {
    // Spiky trigger band
    const band = new THREE.Mesh(
      sharedGeo.torus,
      new THREE.MeshStandardMaterial({
        color: spec.accentColor,
        emissive: spec.accentColor,
        emissiveIntensity: 1.1,
      }),
    );
    band.name = 'led';
    band.scale.set(0.35, 0.35, 0.35);
    group.add(band);
  } else {
    // Fuse + glowing spark tip
    const cap = new THREE.Mesh(
      sharedGeo.cyl,
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 }),
    );
    cap.scale.set(0.1, 0.12, 0.1);
    cap.position.y = radius;
    group.add(cap);

    const spark = new THREE.Mesh(
      sharedGeo.sphere,
      new THREE.MeshBasicMaterial({ color: spec.accentColor }),
    );
    spark.name = 'spark';
    spark.scale.setScalar(0.11);
    spark.position.set(0.06, radius + 0.16, 0);
    group.add(spark);
  }

  return group;
}

export function createPowerupMesh(type: PowerupType): THREE.Group {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    sharedGeo.box,
    new THREE.MeshStandardMaterial({
      map: createPowerupTexture(type),
      roughness: 0.28,
      metalness: 0.1,
    }),
  );
  box.scale.set(0.84, 0.84, 0.84);
  box.castShadow = true;
  group.add(box);
  return group;
}

export function buildArenaGroup(arenaId: ArenaId): THREE.Group {
  const def = ARENAS[arenaId];
  const group = new THREE.Group();

  if (def.shape === 'circle') {
    // Doom Shroom: giant floating mushroom island!
    const topGeo = new THREE.CylinderGeometry(1, 0.94, 1.2, 42);
    const topMat = new THREE.MeshStandardMaterial({
      color: def.topColor,
      roughness: 0.78,
    });
    const top = new THREE.Mesh(topGeo, topMat);
    top.scale.set(def.radiusX, 1, def.radiusZ);
    top.position.y = -0.6;
    top.receiveShadow = true;
    group.add(top);

    // Colorful mushroom rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.06, 12, 48),
      new THREE.MeshStandardMaterial({ color: def.rimColor, roughness: 0.65 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(def.radiusX, def.radiusZ, 1);
    rim.position.y = -0.05;
    group.add(rim);

    // Mushroom stalk underneath
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 2.2, 12, 24),
      new THREE.MeshStandardMaterial({ color: 0xe7d3b7, roughness: 0.85 }),
    );
    stalk.position.y = -7.2;
    group.add(stalk);

    // Decorative glowing mushroom spots on rim
    const spotMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spot = new THREE.Mesh(sharedGeo.cyl, spotMat);
      spot.scale.set(0.65, 0.06, 0.55);
      spot.position.set(Math.cos(a) * (def.radiusX - 1.2), 0.01, Math.sin(a) * (def.radiusZ - 1.2));
      group.add(spot);
    }
  } else {
    // Courtyard or Rampage rectangular floating cliff arena
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(def.radiusX * 2, 1.3, def.radiusZ * 2),
      new THREE.MeshStandardMaterial({ color: def.topColor, roughness: 0.8 }),
    );
    top.position.y = -0.65;
    top.receiveShadow = true;
    group.add(top);

    // Subtle stone grid tile lines on surface
    const tileMat = new THREE.MeshStandardMaterial({
      color: def.rimColor,
      roughness: 0.75,
    });
    const borderThick = 0.45;
    const edgeN = new THREE.Mesh(new THREE.BoxGeometry(def.radiusX * 2 + 0.3, 0.24, borderThick), tileMat);
    edgeN.position.set(0, 0.02, -def.radiusZ);
    group.add(edgeN);
    const edgeS = edgeN.clone();
    edgeS.position.z = def.radiusZ;
    group.add(edgeS);

    // Deep rocky cliff underside
    const cliff = new THREE.Mesh(
      new THREE.BoxGeometry(def.radiusX * 1.82, 10, def.radiusZ * 1.82),
      new THREE.MeshStandardMaterial({ color: def.cliffColor, roughness: 0.92 }),
    );
    cliff.position.y = -6.3;
    group.add(cliff);

    if (arenaId === 'courtyard') {
      // Decorative corner castle pillars
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 1.1), pillarMat);
          p.position.set(sx * (def.radiusX - 0.7), 1.1, sz * (def.radiusZ - 0.7));
          p.castShadow = true;
          group.add(p);
        }
      }
    }
  }

  // Center arena emblem
  const emblem = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 1.9, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    }),
  );
  emblem.rotation.x = -Math.PI / 2;
  emblem.position.y = 0.02;
  group.add(emblem);

  // Ambient floating clouds below island for depth
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0x4c3a7a,
    roughness: 1,
    transparent: true,
    opacity: 0.32,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const dist = 16 + (i % 3) * 4;
    const cloud = new THREE.Mesh(sharedGeo.sphere, cloudMat);
    cloud.scale.set(3.5 + (i % 2) * 1.6, 1.1, 2.4);
    cloud.position.set(Math.cos(a) * dist, -5.5 - (i % 3) * 1.5, Math.sin(a) * dist);
    group.add(cloud);
  }

  return group;
}
