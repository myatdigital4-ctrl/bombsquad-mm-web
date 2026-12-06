import * as THREE from 'three';
import {
  ARENAS,
  ArenaId,
  BOMB_SPECS,
  BombType,
  CharacterDef,
  PowerupType,
} from './constants';
import {
  getBridgePlanksTexture,
  getCharacterFaceTexture,
  getCourtyardTexture,
  getDoomShroomTexture,
  getFootballStadiumTexture,
  getLakeFrigidTexture,
  getMeadowGrassTexture,
  getPowerupBoxTexture,
  getRampageTexture,
  getSkyDomeTexture,
  getTntCrateTexture,
} from './textures';

export interface FighterRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftGlove: THREE.Mesh;
  rightGlove: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  iceMesh: THREE.Mesh;
  curseRing: THREE.Mesh;
  dizzyRing: THREE.Group;
  bossCrown: THREE.Group;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  shadow: THREE.Mesh;
}

const sharedGeo = {
  sphere: new THREE.SphereGeometry(1, 18, 14),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  cone: new THREE.ConeGeometry(1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.16, 10, 24),
  shadowDisc: new THREE.CircleGeometry(0.68, 20),
  star: new THREE.OctahedronGeometry(0.11, 0),
};

const outlineMat = new THREE.MeshBasicMaterial({
  color: 0x161224,
  side: THREE.BackSide,
});

/** Adds a crisp cartoon inverted-hull ink outline to a mesh (matching stylized toon-3D look) */
function addOutline(mesh: THREE.Mesh, thickness = 1.075): THREE.Mesh {
  const hull = new THREE.Mesh(mesh.geometry, outlineMat);
  hull.scale.setScalar(thickness);
  mesh.add(hull);
  return mesh;
}

function toonMat(color: number, roughness = 0.48, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.06,
    emissive,
    emissiveIntensity,
  });
}

const sharedGeoSet = new Set<THREE.BufferGeometry>(Object.values(sharedGeo));

/** Safely disposes non-shared geometries & materials to prevent WebGL GPU memory leaks */
export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && !sharedGeoSet.has(child.geometry)) {
        child.geometry.dispose();
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m && m !== outlineMat) {
          m.dispose();
        }
      }
    }
  });
}

export function createFighterRig(
  color: number,
  highlight: number,
  style: CharacterDef['style'],
  isPlayer = false,
  ringColor = 0x2ce4ff,
): FighterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinHex =
    style === 'bear'
      ? '#8b5a2b'
      : style === 'frosty' || style === 'bones'
        ? '#f8fafc'
        : style === 'cyborg'
          ? '#64748b'
          : style === 'ninja'
            ? '#1e293b'
            : '#fbd3b0';

  const mainMat = toonMat(color, 0.42);
  const hiMat = toonMat(highlight, 0.36);
  const pantsMat = toonMat(style === 'mel' ? 0x64748b : style === 'frosty' ? 0xe2e8f0 : 0x5c3a21, 0.55);
  const shoeMat = toonMat(0x272030, 0.5);
  const skinMat = toonMat(parseInt(skinHex.slice(1), 16), 0.55);

  // Body proportions per BombSquad archetype
  const wScale = style === 'kronk' ? 1.18 : style === 'mel' || style === 'bear' ? 1.14 : style === 'zoe' ? 0.9 : 1.0;

  // Pelvis / Shorts
  const pelvis = addOutline(new THREE.Mesh(sharedGeo.sphere, pantsMat), 1.08);
  pelvis.scale.set(0.38 * wScale, 0.28, 0.34 * wScale);
  pelvis.position.y = 0.48;
  pelvis.castShadow = true;
  body.add(pelvis);

  // Torso / Vest
  const torso = addOutline(new THREE.Mesh(sharedGeo.sphere, mainMat), 1.07);
  torso.scale.set(0.42 * wScale, 0.44 * (style === 'kronk' ? 1.08 : 1.0), 0.36 * wScale);
  torso.position.y = 0.78;
  torso.castShadow = true;
  body.add(torso);

  // Belt / Vest trim
  const belt = addOutline(new THREE.Mesh(sharedGeo.cyl, hiMat), 1.06);
  belt.scale.set(0.41 * wScale, 0.1, 0.37 * wScale);
  belt.position.y = 0.58;
  body.add(belt);

  // Expressive painted Head (UV aligned so front face looks toward +Z)
  const faceTex = getCharacterFaceTexture(style, skinHex);
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.48, metalness: 0.04 });
  const head = addOutline(new THREE.Mesh(sharedGeo.sphere, headMat), 1.07);
  head.scale.set(0.38, 0.4, 0.38);
  head.position.y = 1.34;
  head.rotation.y = -Math.PI / 2; // Align UV center (x=0.5) to face +Z
  head.castShadow = true;
  body.add(head);

  // Signature BombSquad headgear & accessories!
  if (style === 'spaz') {
    // Red headband + spiky dark hair
    const band = addOutline(new THREE.Mesh(sharedGeo.torus, toonMat(0xef4444, 0.4)), 1.08);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.37, 0.37, 0.32);
    band.position.y = 1.48;
    body.add(band);

    const hairMat = toonMat(0x1f2937, 0.5);
    for (const [hx, hz, rz] of [
      [-0.14, -0.02, 0.25],
      [0, 0.02, 0],
      [0.14, -0.02, -0.25],
      [0, -0.14, 0],
    ]) {
      const spike = addOutline(new THREE.Mesh(sharedGeo.cone, hairMat), 1.1);
      spike.scale.set(0.11, 0.28, 0.11);
      spike.position.set(hx, 1.72, hz);
      spike.rotation.z = rz;
      body.add(spike);
    }
  } else if (style === 'kronk') {
    // Viking iron helmet + curved ivory horns + fur pauldrons
    const helm = addOutline(
      new THREE.Mesh(new THREE.SphereGeometry(0.41, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), toonMat(0x94a3b8, 0.32)),
      1.07,
    );
    helm.position.y = 1.38;
    body.add(helm);
    const hornMat = toonMat(0xfef3c7, 0.4);
    for (const sx of [-1, 1]) {
      const horn = addOutline(new THREE.Mesh(sharedGeo.cone, hornMat), 1.1);
      horn.scale.set(0.09, 0.32, 0.09);
      horn.position.set(sx * 0.38, 1.66, 0.02);
      horn.rotation.z = -sx * 0.65;
      body.add(horn);
    }
  } else if (style === 'zoe') {
    // Punk hair tuft + glowing goggles
    const tuft = addOutline(new THREE.Mesh(sharedGeo.cone, hiMat), 1.1);
    tuft.scale.set(0.24, 0.38, 0.26);
    tuft.position.set(0, 1.75, -0.06);
    tuft.rotation.x = -0.35;
    body.add(tuft);
  } else if (style === 'mel') {
    // Iconic tall pleated Chef Toque + red neckerchief
    const hatBase = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0xffffff, 0.4)), 1.07);
    hatBase.scale.set(0.32, 0.24, 0.32);
    hatBase.position.y = 1.68;
    body.add(hatBase);
    const puff = addOutline(new THREE.Mesh(sharedGeo.sphere, toonMat(0xffffff, 0.4)), 1.06);
    puff.scale.set(0.4, 0.24, 0.38);
    puff.position.y = 1.88;
    body.add(puff);
    const scarf = addOutline(new THREE.Mesh(sharedGeo.torus, toonMat(0xef4444, 0.4)), 1.08);
    scarf.rotation.x = Math.PI / 2;
    scarf.scale.set(0.32, 0.32, 0.4);
    scarf.position.y = 1.02;
    body.add(scarf);
  } else if (style === 'ninja') {
    // Ninja hood band + katana hilt on back
    const band = addOutline(new THREE.Mesh(sharedGeo.torus, hiMat), 1.08);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.38, 0.38, 0.28);
    band.position.y = 1.5;
    body.add(band);
    const sword = addOutline(new THREE.Mesh(sharedGeo.box, toonMat(0x0f172a, 0.3)), 1.12);
    sword.scale.set(0.08, 0.9, 0.08);
    sword.position.set(0.12, 0.95, -0.38);
    sword.rotation.z = -0.5;
    body.add(sword);
  } else if (style === 'pirate') {
    // Pirate tricorne captain hat
    const brim = addOutline(new THREE.Mesh(sharedGeo.box, toonMat(0x1e1b4b, 0.5)), 1.07);
    brim.scale.set(0.86, 0.14, 0.56);
    brim.position.set(0, 1.65, 0);
    body.add(brim);
    const crown = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x1e1b4b, 0.5)), 1.07);
    crown.scale.set(0.32, 0.24, 0.32);
    crown.position.set(0, 1.78, 0);
    body.add(crown);
  } else if (style === 'bear') {
    // Grizzly bear round ears
    for (const sx of [-0.28, 0.28]) {
      const ear = addOutline(new THREE.Mesh(sharedGeo.sphere, mainMat), 1.1);
      ear.scale.setScalar(0.14);
      ear.position.set(sx, 1.66, 0);
      body.add(ear);
    }
  } else if (style === 'frosty') {
    // Snowman carrot nose + classic black top hat
    const carrot = addOutline(new THREE.Mesh(sharedGeo.cone, toonMat(0xf97316, 0.4)), 1.12);
    carrot.scale.set(0.07, 0.28, 0.07);
    carrot.rotation.x = Math.PI / 2;
    carrot.position.set(0, 1.32, 0.45);
    body.add(carrot);
    const brim = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x1e293b, 0.45)), 1.08);
    brim.scale.set(0.46, 0.06, 0.46);
    brim.position.y = 1.68;
    body.add(brim);
    const top = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x1e293b, 0.45)), 1.08);
    top.scale.set(0.28, 0.34, 0.28);
    top.position.y = 1.86;
    body.add(top);
  } else if (style === 'cyborg') {
    // B-9000 antenna + glowing core chest plate
    const ant = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x94a3b8, 0.3)), 1.15);
    ant.scale.set(0.04, 0.35, 0.04);
    ant.position.set(0, 1.82, 0);
    body.add(ant);
    const tip = new THREE.Mesh(sharedGeo.sphere, toonMat(0x22d3ee, 0.1, 0x22d3ee, 1.5));
    tip.scale.setScalar(0.09);
    tip.position.set(0, 2.02, 0);
    body.add(tip);
  } else if (style === 'wizard') {
    // Grumbledorf pointy blue wizard hat with golden brim
    const brim = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x312e81, 0.45)), 1.07);
    brim.scale.set(0.54, 0.06, 0.54);
    brim.position.y = 1.66;
    body.add(brim);
    const cone = addOutline(new THREE.Mesh(sharedGeo.cone, toonMat(0x4338ca, 0.45)), 1.06);
    cone.scale.set(0.36, 0.68, 0.36);
    cone.position.set(0, 2.0, -0.04);
    cone.rotation.x = -0.18;
    body.add(cone);
  } else if (style === 'santa') {
    // Classic red Santa hat + fluffy white trim & pom-pom
    const trim = addOutline(new THREE.Mesh(sharedGeo.torus, toonMat(0xffffff, 0.5)), 1.08);
    trim.rotation.x = Math.PI / 2;
    trim.scale.set(0.36, 0.36, 0.42);
    trim.position.y = 1.64;
    body.add(trim);
    const cap = addOutline(new THREE.Mesh(sharedGeo.cone, toonMat(0xdc2626, 0.45)), 1.06);
    cap.scale.set(0.35, 0.56, 0.35);
    cap.position.set(0, 1.92, -0.05);
    cap.rotation.x = -0.25;
    body.add(cap);
    const pom = addOutline(new THREE.Mesh(sharedGeo.sphere, toonMat(0xffffff, 0.5)), 1.1);
    pom.scale.setScalar(0.12);
    pom.position.set(0, 2.18, -0.18);
    body.add(pom);
  } else if (style === 'pixie') {
    // Glowing translucent fairy wings on back!
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.72,
    });
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(sharedGeo.sphere, wingMat);
      wing.scale.set(0.45, 0.22, 0.06);
      wing.position.set(sx * 0.45, 0.96, -0.34);
      wing.rotation.z = sx * 0.35;
      wing.rotation.y = -sx * 0.35;
      body.add(wing);
    }
  }

  // Articulated Arms (pivoting at shoulder!)
  const makeArm = (side: -1 | 1): { group: THREE.Group; glove: THREE.Mesh } => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.46 * wScale, 0.96, 0);
    const armMesh = addOutline(new THREE.Mesh(sharedGeo.sphere, style === 'spaz' ? skinMat : mainMat), 1.1);
    armMesh.scale.set(0.14, 0.3, 0.14);
    armMesh.position.set(0, -0.18, 0.05);
    armMesh.castShadow = true;
    pivot.add(armMesh);

    const hand = addOutline(new THREE.Mesh(sharedGeo.sphere, skinMat), 1.12);
    hand.scale.setScalar(0.13);
    hand.position.set(0, -0.4, 0.1);
    pivot.add(hand);

    // Big glossy red Boxing Glove (hidden unless punch powerup active)
    const glove = addOutline(new THREE.Mesh(sharedGeo.sphere, toonMat(0xff2020, 0.22, 0x550000, 0.4)), 1.08);
    glove.scale.set(0.24, 0.24, 0.28);
    glove.position.set(0, -0.42, 0.18);
    glove.visible = false;
    pivot.add(glove);

    body.add(pivot);
    return { group: pivot, glove };
  };

  const leftA = makeArm(-1);
  const rightA = makeArm(1);

  // Articulated Legs + Sneakers
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.2, 0.42, 0);
    const leg = addOutline(new THREE.Mesh(sharedGeo.sphere, pantsMat), 1.1);
    leg.scale.set(0.14, 0.22, 0.14);
    leg.position.set(0, -0.16, 0);
    leg.castShadow = true;
    pivot.add(leg);

    const shoe = addOutline(new THREE.Mesh(sharedGeo.box, shoeMat), 1.1);
    shoe.scale.set(0.2, 0.13, 0.3);
    shoe.position.set(0, -0.34, 0.06);
    pivot.add(shoe);

    body.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Glowing Player Ring on ground (Cyan P1 / Magenta P2 / Emerald Online Ally!)
  if (isPlayer) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.84, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
  }

  // Energy Shield Bubble
  const shieldMesh = new THREE.Mesh(
    sharedGeo.sphere,
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
    }),
  );
  shieldMesh.scale.set(1.02, 1.12, 1.02);
  shieldMesh.position.y = 0.95;
  shieldMesh.visible = false;
  body.add(shieldMesh);

  // Crystal Ice Block when frozen
  const iceMesh = addOutline(
    new THREE.Mesh(
      sharedGeo.box,
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.58,
        roughness: 0.1,
      }),
    ),
    1.04,
  );
  iceMesh.scale.set(1.3, 1.95, 1.3);
  iceMesh.position.y = 0.95;
  iceMesh.visible = false;
  body.add(iceMesh);

  // Cursed Purple Halo
  const curseRing = new THREE.Mesh(
    sharedGeo.torus,
    new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.95 }),
  );
  curseRing.rotation.x = Math.PI / 2;
  curseRing.scale.set(0.86, 0.86, 0.4);
  curseRing.position.y = 1.98;
  curseRing.visible = false;
  body.add(curseRing);

  // Orbiting Dizzy Stars when stunned!
  const dizzyRing = new THREE.Group();
  dizzyRing.position.y = 1.95;
  dizzyRing.visible = false;
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const s = new THREE.Mesh(sharedGeo.star, starMat);
    s.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
    dizzyRing.add(s);
  }
  body.add(dizzyRing);

  // Golden Boss Crown (visible on Giant Boss Bots!)
  const bossCrown = new THREE.Group();
  bossCrown.position.y = 1.98;
  bossCrown.visible = false;
  const goldMat = toonMat(0xfacc15, 0.2, 0xd97706, 0.45);
  const crownBand = addOutline(new THREE.Mesh(sharedGeo.cyl, goldMat), 1.08);
  crownBand.scale.set(0.34, 0.14, 0.34);
  bossCrown.add(crownBand);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const tip = addOutline(new THREE.Mesh(sharedGeo.cone, goldMat), 1.12);
    tip.scale.set(0.08, 0.22, 0.08);
    tip.position.set(Math.cos(a) * 0.26, 0.16, Math.sin(a) * 0.26);
    bossCrown.add(tip);
  }
  body.add(bossCrown);

  // Floating 3D Health Bar (shown on damaged bots)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = 2.28;
  hpBarGroup.visible = false;
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.08, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
  );
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBg, hpBarFill);
  root.add(hpBarGroup);

  // Crisp soft contact shadow
  const shadow = new THREE.Mesh(
    sharedGeo.shadowDisc,
    new THREE.MeshBasicMaterial({ color: 0x0b1220, transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  return {
    root,
    body,
    leftArm: leftA.group,
    rightArm: rightA.group,
    leftLeg,
    rightLeg,
    leftGlove: leftA.glove,
    rightGlove: rightA.glove,
    shieldMesh,
    iceMesh,
    curseRing,
    dizzyRing,
    bossCrown,
    hpBarGroup,
    hpBarFill,
    shadow,
  };
}

export function createBombMesh(type: BombType): THREE.Group {
  const group = new THREE.Group();
  const spec = BOMB_SPECS[type];

  if (type === 'tnt') {
    const crate = addOutline(
      new THREE.Mesh(sharedGeo.box, new THREE.MeshStandardMaterial({ map: getTntCrateTexture(), roughness: 0.5 })),
      1.055,
    );
    crate.scale.set(1.08, 1.08, 1.08);
    crate.castShadow = true;
    group.add(crate);
    return group;
  }

  if (type === 'land_mine') {
    const disc = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(spec.color, 0.32)), 1.08);
    disc.scale.set(0.48, 0.16, 0.48);
    disc.castShadow = true;
    group.add(disc);

    const led = new THREE.Mesh(sharedGeo.sphere, toonMat(spec.accentColor, 0.2, spec.accentColor, 1.6));
    led.name = 'led';
    led.scale.set(0.15, 0.11, 0.15);
    led.position.y = 0.12;
    group.add(led);

    const proxRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 24),
      new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    proxRing.rotation.x = -Math.PI / 2;
    proxRing.position.y = -0.06;
    group.add(proxRing);
    return group;
  }

  // Spherical bombs (normal, ice, sticky, impact) with glossy specular & toon outline
  const radius = type === 'impact' ? 0.36 : 0.43;
  const ball = addOutline(
    new THREE.Mesh(
      sharedGeo.sphere,
      new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: type === 'sticky' ? 0.2 : 0.26,
        metalness: type === 'normal' || type === 'impact' ? 0.35 : 0.12,
        emissive: type === 'ice' ? 0x0284c7 : type === 'sticky' ? 0x16a34a : 0x000000,
        emissiveIntensity: type === 'sticky' || type === 'ice' ? 0.42 : 0,
      }),
    ),
    1.08,
  );
  ball.scale.setScalar(radius);
  ball.castShadow = true;
  group.add(ball);

  if (type === 'impact') {
    const band = addOutline(new THREE.Mesh(sharedGeo.torus, toonMat(spec.accentColor, 0.2, spec.accentColor, 1.3)), 1.08);
    band.name = 'led';
    band.scale.set(0.36, 0.36, 0.36);
    group.add(band);
  } else {
    // Brass fuse collar + shrinking rope fuse + bright starburst spark
    const cap = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0xb45309, 0.35)), 1.12);
    cap.scale.set(0.13, 0.13, 0.13);
    cap.position.y = radius;
    group.add(cap);

    const fuse = new THREE.Mesh(sharedGeo.cyl, toonMat(0xd6b07a, 0.8));
    fuse.name = 'fuse';
    fuse.scale.set(0.045, 0.26, 0.045);
    fuse.position.set(0.05, radius + 0.14, 0);
    fuse.rotation.z = -0.35;
    group.add(fuse);

    const spark = new THREE.Mesh(sharedGeo.star, new THREE.MeshBasicMaterial({ color: spec.accentColor }));
    spark.name = 'spark';
    spark.scale.setScalar(1.3);
    spark.position.set(0.11, radius + 0.27, 0);
    group.add(spark);
  }

  return group;
}

export function createPowerupMesh(type: PowerupType): THREE.Group {
  const group = new THREE.Group();
  const box = addOutline(
    new THREE.Mesh(
      sharedGeo.box,
      new THREE.MeshStandardMaterial({
        map: getPowerupBoxTexture(type),
        roughness: 0.22,
        metalness: 0.08,
        emissive: 0x222222,
        emissiveIntensity: 0.2,
      }),
    ),
    1.06,
  );
  box.scale.set(0.92, 0.92, 0.92);
  box.castShadow = true;
  group.add(box);
  return group;
}

/** Authentic BombSquad Spawner Portal (spawner.py red pulsing beacon + ring!) */
export function createSpawnerPortal(): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.05, 32),
    new THREE.MeshBasicMaterial({ color: 0xff2d55, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'ring';
  g.add(ring);

  const core = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x2a0815, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
  );
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.05;
  g.add(core);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.95, 2.2, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xff4d6d,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 1.1;
  beam.name = 'beam';
  g.add(beam);

  return g;
}

/** King of the Hill 3D waving flag & glowing capture stand (kingofthehill.py) */
export function createKothFlag(): {
  group: THREE.Group;
  cloth: THREE.Mesh;
  zoneRing: THREE.Mesh;
} {
  const group = new THREE.Group();

  const stand = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x94a3b8, 0.4)), 1.08);
  stand.scale.set(0.45, 0.14, 0.45);
  stand.position.y = 0.07;
  group.add(stand);

  const pole = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0xe2e8f0, 0.3)), 1.15);
  pole.scale.set(0.06, 2.6, 0.06);
  pole.position.y = 1.3;
  pole.castShadow = true;
  group.add(pole);

  const finial = addOutline(new THREE.Mesh(sharedGeo.sphere, toonMat(0xfacc15, 0.25)), 1.1);
  finial.scale.setScalar(0.14);
  finial.position.y = 2.64;
  group.add(finial);

  const cloth = addOutline(
    new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.07),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x334155, emissiveIntensity: 0.25, roughness: 0.45 }),
    ),
    1.06,
  );
  cloth.position.set(0.6, 2.15, 0);
  cloth.castShadow = true;
  group.add(cloth);

  const zoneRing = new THREE.Mesh(
    new THREE.RingGeometry(2.35, 2.75, 42),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
  );
  zoneRing.rotation.x = -Math.PI / 2;
  zoneRing.position.y = 0.04;
  group.add(zoneRing);

  return { group, cloth, zoneRing };
}

/** Portable Team Flag / Football Flag (capturetheflag.py & football.py) */
export function createTeamFlagMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const pole = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0xf1f5f9, 0.3)), 1.15);
  pole.scale.set(0.055, 2.0, 0.055);
  pole.position.y = 1.0;
  g.add(pole);

  const cloth = addOutline(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.62, 0.06),
      toonMat(colorHex, 0.4, colorHex, 0.35),
    ),
    1.07,
  );
  cloth.position.set(0.48, 1.65, 0);
  cloth.name = 'cloth';
  g.add(cloth);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.85, 24),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.04;
  g.add(baseRing);

  return g;
}

/** Stylized lush toon tree for arena background scenery */
function createStylizedTree(scale = 1): THREE.Group {
  const t = new THREE.Group();
  const trunk = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x8b5a2b, 0.85)), 1.06);
  trunk.scale.set(0.55, 2.4, 0.55);
  trunk.position.y = 1.2;
  t.add(trunk);

  const foliageMat = toonMat(0x4ade80, 0.65);
  const foliageDark = toonMat(0x22c55e, 0.7);
  for (const [fx, fy, fz, r, dark] of [
    [0, 3.1, 0, 1.55, false],
    [-0.95, 2.45, 0.4, 1.05, true],
    [0.95, 2.55, -0.3, 1.1, true],
    [0.15, 3.9, 0.2, 0.95, false],
  ] as const) {
    const puff = addOutline(new THREE.Mesh(sharedGeo.sphere, dark ? foliageDark : foliageMat), 1.05);
    puff.scale.setScalar(r);
    puff.position.set(fx, fy, fz);
    t.add(puff);
  }
  t.scale.setScalar(scale);
  return t;
}

/** Giant red-orange spotted decorative mushroom for Doom Shroom scenery */
function createGiantMushroom(scale = 1): THREE.Group {
  const m = new THREE.Group();
  const stem = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0xfef3c7, 0.7)), 1.06);
  stem.scale.set(0.55, 2.1, 0.55);
  stem.position.y = 1.05;
  m.add(stem);

  const cap = addOutline(
    new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      toonMat(0xea580c, 0.5),
    ),
    1.05,
  );
  cap.position.y = 1.75;
  m.add(cap);

  const spotMat = toonMat(0xfffbeb, 0.4);
  for (const [sx, sy, sz, r] of [
    [0.7, 2.7, 0.8, 0.34],
    [-0.85, 2.5, 0.7, 0.28],
    [0.1, 3.3, 0.3, 0.32],
    [-0.4, 2.8, -0.9, 0.3],
    [0.9, 2.4, -0.6, 0.26],
  ]) {
    const sp = new THREE.Mesh(sharedGeo.sphere, spotMat);
    sp.scale.set(r, r * 0.55, r);
    sp.position.set(sx, sy, sz);
    m.add(sp);
  }

  m.scale.setScalar(scale);
  return m;
}

/** Stylized snow-dusted winter pine tree for Lake Frigid */
function createSnowPine(scale = 1): THREE.Group {
  const t = new THREE.Group();
  const trunk = addOutline(new THREE.Mesh(sharedGeo.cyl, toonMat(0x6b4226, 0.85)), 1.08);
  trunk.scale.set(0.45, 1.8, 0.45);
  trunk.position.y = 0.9;
  t.add(trunk);

  const pineMat = toonMat(0x166534, 0.72);
  const snowMat = toonMat(0xf8fafc, 0.5);
  for (const [y, r, h] of [
    [2.1, 1.85, 2.0],
    [3.3, 1.45, 1.8],
    [4.4, 1.0, 1.5],
  ]) {
    const cone = addOutline(new THREE.Mesh(sharedGeo.cone, pineMat), 1.04);
    cone.scale.set(r, h, r);
    cone.position.y = y;
    t.add(cone);
    const cap = new THREE.Mesh(sharedGeo.cone, snowMat);
    cap.scale.set(r * 0.65, h * 0.48, r * 0.65);
    cap.position.y = y + h * 0.3;
    t.add(cap);
  }
  t.scale.setScalar(scale);
  return t;
}

/** Builds a rich sunlit 3D arena + painted sky dome + background scenery */
export function buildArenaGroup(arenaId: ArenaId): THREE.Group {
  const def = ARENAS[arenaId];
  const group = new THREE.Group();

  // Sunlit Painted Sky Dome (with clouds + mountain horizon)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(85, 28, 18),
    new THREE.MeshBasicMaterial({ map: getSkyDomeTexture(def.skyTheme), side: THREE.BackSide, fog: false }),
  );
  group.add(skyDome);

  if (arenaId === 'doom_shroom') {
    // Giant mossy floating Doom Shroom cap!
    const topGeo = new THREE.CylinderGeometry(1, 0.96, 1.35, 48);
    const topMat = new THREE.MeshStandardMaterial({
      map: getDoomShroomTexture(),
      roughness: 0.76,
    });
    const top = new THREE.Mesh(topGeo, topMat);
    top.scale.set(def.radiusX, 1, def.radiusZ);
    top.position.y = -0.675;
    top.receiveShadow = true;
    group.add(top);

    // Thick rounded red-orange spotted cap rim
    const rim = addOutline(
      new THREE.Mesh(new THREE.TorusGeometry(1, 0.085, 14, 52), toonMat(0xd94e1f, 0.55)),
      1.03,
    );
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(def.radiusX, def.radiusZ, 1);
    rim.position.y = -0.38;
    group.add(rim);

    // Cream mushroom gill ring + sturdy stalk below
    const gills = new THREE.Mesh(
      new THREE.CylinderGeometry(def.radiusX * 0.85, 4.4, 2.2, 32),
      toonMat(0xebd4b0, 0.85),
    );
    gills.position.y = -2.2;
    group.add(gills);

    const stalk = addOutline(
      new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.0, 14, 26), toonMat(0xf5e6c8, 0.82)),
      1.03,
    );
    stalk.position.y = -9.5;
    group.add(stalk);

    // Surrounding stylized trees & giant spotted mushrooms (matching preview!)
    const scenery: Array<{ type: 'tree' | 'shroom'; x: number; y: number; z: number; s: number }> = [
      { type: 'tree', x: -11.5, y: -3.2, z: -9.5, s: 1.55 },
      { type: 'tree', x: 11.2, y: -3.0, z: -9.8, s: 1.65 },
      { type: 'tree', x: -15.2, y: -5.5, z: 3.5, s: 1.4 },
      { type: 'tree', x: 15.0, y: -5.2, z: 4.0, s: 1.45 },
      { type: 'shroom', x: -9.8, y: -2.4, z: -11.4, s: 1.3 },
      { type: 'shroom', x: -13.2, y: -3.8, z: -7.0, s: 0.9 },
      { type: 'shroom', x: 10.6, y: -2.6, z: -8.6, s: 1.25 },
      { type: 'shroom', x: 13.8, y: -4.2, z: -4.0, s: 0.95 },
    ];
    for (const sc of scenery) {
      const obj = sc.type === 'tree' ? createStylizedTree(sc.s) : createGiantMushroom(sc.s);
      obj.position.set(sc.x, sc.y, sc.z);
      group.add(obj);
    }
  } else if (arenaId === 'courtyard') {
    // Sunlit medieval cobblestone courtyard
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(def.radiusX * 2, 1.4, def.radiusZ * 2),
      new THREE.MeshStandardMaterial({ map: getCourtyardTexture(), roughness: 0.78 }),
    );
    top.position.y = -0.7;
    top.receiveShadow = true;
    group.add(top);

    // Stone cliff foundation
    const cliff = addOutline(
      new THREE.Mesh(new THREE.BoxGeometry(def.radiusX * 1.9, 12, def.radiusZ * 1.9), toonMat(0x64748b, 0.9)),
      1.015,
    );
    cliff.position.y = -7.3;
    group.add(cliff);

    // Medieval corner stone sniper turrets + golden torches + red banners
    const stoneMat = toonMat(0x94a3b8, 0.75);
    const bannerMat = toonMat(0xdc2626, 0.6);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const tower = addOutline(new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.0, 1.8), stoneMat), 1.04);
        tower.position.set(sx * (def.radiusX - 0.6), 1.5, sz * (def.radiusZ - 0.6));
        tower.castShadow = true;
        group.add(tower);

        // Glowing torch flame atop corner turrets
        const flame = new THREE.Mesh(sharedGeo.sphere, toonMat(0xffb830, 0.1, 0xff6b00, 1.8));
        flame.scale.set(0.28, 0.42, 0.28);
        flame.position.set(sx * (def.radiusX - 0.6), 3.35, sz * (def.radiusZ - 0.6));
        group.add(flame);

        if (sz < 0) {
          const banner = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), bannerMat), 1.06);
          banner.position.set(sx * (def.radiusX - 0.6), 1.6, sz * (def.radiusZ - 1.55));
          group.add(banner);
        }
      }
    }

    // Scenic castle walls & alpine trees around courtyard
    for (const [tx, tz] of [
      [-15, -10],
      [15, -10],
      [-16, 2],
      [16, 2],
    ]) {
      const tr = createStylizedTree(1.4);
      tr.position.set(tx, -4.5, tz);
      group.add(tr);
    }
  } else if (arenaId === 'rampage') {
    // Rampage golden canyon ledge with timber deck & guardrails
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(def.radiusX * 2, 1.4, def.radiusZ * 2),
      new THREE.MeshStandardMaterial({ map: getRampageTexture(), roughness: 0.78 }),
    );
    top.position.y = -0.7;
    top.receiveShadow = true;
    group.add(top);

    const cliff = addOutline(
      new THREE.Mesh(new THREE.BoxGeometry(def.radiusX * 1.86, 12, def.radiusZ * 1.84), toonMat(0x7c3f1d, 0.92)),
      1.015,
    );
    cliff.position.y = -7.3;
    group.add(cliff);

    // Timber corner posts & guard posts
    const woodMat = toonMat(0x78350f, 0.8);
    for (const px of [-def.radiusX + 0.5, 0, def.radiusX - 0.5]) {
      const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.2, 0.42), woodMat), 1.08);
      post.position.set(px, 0.6, -def.radiusZ + 0.2);
      post.castShadow = true;
      group.add(post);
    }

    // Distant canyon mesa rocks below
    const rockMat = toonMat(0xb45309, 0.9);
    for (const [rx, ry, rz, sx, sy, sz] of [
      [-15, -7, -11, 5.5, 9, 4.5],
      [15, -6.5, -10, 6.0, 10, 4.5],
      [0, -10, -16, 12, 8, 5],
    ]) {
      const mesa = addOutline(new THREE.Mesh(sharedGeo.box, rockMat), 1.02);
      mesa.scale.set(sx, sy, sz);
      mesa.position.set(rx, ry, rz);
      group.add(mesa);
    }
  } else if (arenaId === 'bridgit') {
    // Bridgit: Two lush grassy islands joined by a narrow wooden suspension bridge!
    const grassMat = new THREE.MeshStandardMaterial({ map: getMeadowGrassTexture(), roughness: 0.78 });
    const dirtMat = toonMat(0x7c4a26, 0.9);
    const islandW = def.radiusX - (def.islandStartX ?? 4.4);
    const islandCenter = (def.islandStartX ?? 4.4) + islandW * 0.5;
    for (const side of [-1, 1]) {
      const top = addOutline(new THREE.Mesh(new THREE.BoxGeometry(islandW, 1.35, def.radiusZ * 2), grassMat), 1.015);
      top.position.set(side * islandCenter, -0.675, 0);
      top.receiveShadow = true;
      group.add(top);

      const base = new THREE.Mesh(new THREE.BoxGeometry(islandW * 0.88, 11, def.radiusZ * 1.8), dirtMat);
      base.position.set(side * islandCenter, -6.8, 0);
      group.add(base);

      const tr = createStylizedTree(1.25);
      tr.position.set(side * (def.radiusX + 2.2), -2.8, -6.5);
      group.add(tr);
    }

    // Center narrow timber bridge
    const bridgeW = (def.islandStartX ?? 4.4) * 2 + 0.6;
    const bridgeD = (def.bridgeHalfZ ?? 2.35) * 2;
    const bridge = addOutline(
      new THREE.Mesh(
        new THREE.BoxGeometry(bridgeW, 0.75, bridgeD),
        new THREE.MeshStandardMaterial({ map: getBridgePlanksTexture(), roughness: 0.72 }),
      ),
      1.02,
    );
    bridge.position.set(0, -0.375, 0);
    bridge.receiveShadow = true;
    group.add(bridge);

    // Bridge side wooden posts & rope rails
    const postMat = toonMat(0x78350f, 0.8);
    for (const px of [-3.8, -1.3, 1.3, 3.8]) {
      for (const sz of [-1, 1]) {
        const post = addOutline(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 0.28), postMat), 1.08);
        post.position.set(px, 0.45, sz * ((def.bridgeHalfZ ?? 2.35) - 0.15));
        post.castShadow = true;
        group.add(post);
      }
    }
  } else if (arenaId === 'lake_frigid') {
    // Lake Frigid: Sparkling low-friction icy lake surrounded by snowy mountains & pine trees!
    const iceTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.95, 1.3, 48),
      new THREE.MeshStandardMaterial({
        map: getLakeFrigidTexture(),
        roughness: 0.16,
        metalness: 0.14,
      }),
    );
    iceTop.scale.set(def.radiusX, 1, def.radiusZ);
    iceTop.position.y = -0.65;
    iceTop.receiveShadow = true;
    group.add(iceTop);

    // Crisp snowy rim bank
    const snowRim = addOutline(
      new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 12, 48), toonMat(0xf8fafc, 0.55)),
      1.03,
    );
    snowRim.rotation.x = Math.PI / 2;
    snowRim.scale.set(def.radiusX, def.radiusZ, 1);
    snowRim.position.y = -0.25;
    group.add(snowRim);

    const iceShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(def.radiusX * 0.85, 5.0, 12, 28),
      toonMat(0x38bdf8, 0.5),
    );
    iceShelf.position.y = -7.2;
    group.add(iceShelf);

    for (const [px, py, pz, s] of [
      [-11.8, -3.2, -9.2, 1.35],
      [11.8, -3.0, -9.5, 1.4],
      [-14.5, -5.0, 2.8, 1.2],
      [14.5, -4.8, 3.2, 1.25],
    ]) {
      const pine = createSnowPine(s);
      pine.position.set(px, py, pz);
      group.add(pine);
    }
  } else if (arenaId === 'football_stadium') {
    // Football Stadium (maps.py): Sunlit green striped pitch + bleachers + golden goalposts!
    const pitch = new THREE.Mesh(
      new THREE.BoxGeometry(def.radiusX * 2, 1.3, def.radiusZ * 2),
      new THREE.MeshStandardMaterial({ map: getFootballStadiumTexture(), roughness: 0.72 }),
    );
    pitch.position.y = -0.65;
    pitch.receiveShadow = true;
    group.add(pitch);

    // Concrete stadium walls & terraced bleachers on North side
    const wallMat = toonMat(0x475569, 0.8);
    const northBleacher = addOutline(new THREE.Mesh(new THREE.BoxGeometry(def.radiusX * 2 + 1.2, 2.4, 2.2), wallMat), 1.015);
    northBleacher.position.set(0, 1.1, -def.radiusZ - 1.1);
    group.add(northBleacher);

    // Golden Football Goalposts at both end zones!
    const goalMat = toonMat(0xfacc15, 0.25);
    for (const side of [-1, 1]) {
      const gx = side * (def.radiusX - 0.35);
      const stem = addOutline(new THREE.Mesh(sharedGeo.cyl, goalMat), 1.12);
      stem.scale.set(0.1, 1.4, 0.1);
      stem.position.set(gx, 0.7, 0);
      group.add(stem);

      const crossbar = addOutline(new THREE.Mesh(sharedGeo.cyl, goalMat), 1.12);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.scale.set(0.08, 2.8, 0.08);
      crossbar.position.set(gx, 1.4, 0);
      group.add(crossbar);

      for (const gz of [-1.4, 1.4]) {
        const up = addOutline(new THREE.Mesh(sharedGeo.cyl, goalMat), 1.12);
        up.scale.set(0.08, 2.2, 0.08);
        up.position.set(gx, 2.5, gz);
        group.add(up);
      }
    }
  }

  // Soft sunlit floating clouds around the sky valley
  const cloudMat = new THREE.MeshStandardMaterial({
    color: def.skyTheme === 'sunset' ? 0xfed7aa : 0xffffff,
    roughness: 0.95,
    transparent: true,
    opacity: 0.72,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const dist = 22 + (i % 3) * 5;
    const cloud = new THREE.Mesh(sharedGeo.sphere, cloudMat);
    cloud.scale.set(4.5 + (i % 2) * 1.8, 1.3, 2.8);
    cloud.position.set(Math.cos(a) * dist, -5.5 + (i % 3) * 2.2, Math.sin(a) * dist);
    group.add(cloud);
  }

  return group;
}
