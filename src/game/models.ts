import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ArenaId, EnemyType, WeaponId } from '../types/game';
import {
  createArmorPbrSet,
  createContactShadowTexture,
  createCrateTexture,
  createGlowSpriteTexture,
  createHazardStripeTexture,
} from './textures';

export interface ArenaCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  blocksLos: boolean;
}

export interface CoverNode {
  x: number;
  z: number;
  normalX: number;
  normalZ: number;
}

export interface ArenaData {
  group: THREE.Group;
  colliders: ArenaCollider[];
  coverNodes: CoverNode[];
  wallHitMeshes: THREE.Object3D[];
}

export interface EnemyMeshBundle {
  group: THREE.Group;
  rigRoot: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftHip?: THREE.Group;
  leftKnee?: THREE.Group;
  rightHip?: THREE.Group;
  rightKnee?: THREE.Group;
  leftShoulder?: THREE.Group;
  leftElbow?: THREE.Group;
  rightShoulder?: THREE.Group;
  rightElbow?: THREE.Group;
  rotaryBarrels?: THREE.Object3D[];
  spinner?: THREE.Object3D;
  thrusterSprites: THREE.Sprite[];
  hitMeshes: THREE.Object3D[];
  bodyMaterials: THREE.MeshStandardMaterial[];
  coreMaterial: THREE.MeshStandardMaterial;
  telegraphMaterial: THREE.MeshStandardMaterial;
  shieldMesh?: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  hpBarHolder: THREE.Group;
  hpBarFill: THREE.Mesh;
  baseY: number;
  mixer?: THREE.AnimationMixer;
}

export interface WeaponViewBundle {
  group: THREE.Group;
  muzzleLocal: THREE.Vector3;
  flashSprite: THREE.Sprite;
  muzzleLight: THREE.PointLight;
  accentMat: THREE.MeshStandardMaterial;
  slidePart?: THREE.Object3D;
  coilPart?: THREE.Object3D;
}

// Shared procedural assets to keep memory & draw calls tight
let cachedShadowTex: THREE.CanvasTexture | null = null;
let cachedGlowTex: THREE.CanvasTexture | null = null;
let cachedHazardTex: THREE.CanvasTexture | null = null;
let cachedCrateTex: THREE.CanvasTexture | null = null;
const armorCache = new Map<string, ReturnType<typeof createArmorPbrSet>>();

function getShadowTex() {
  if (!cachedShadowTex) cachedShadowTex = createContactShadowTexture();
  return cachedShadowTex;
}
function getGlowTex() {
  if (!cachedGlowTex) cachedGlowTex = createGlowSpriteTexture();
  return cachedGlowTex;
}
function getHazardTex() {
  if (!cachedHazardTex) cachedHazardTex = createHazardStripeTexture();
  return cachedHazardTex;
}
function getCrateTex() {
  if (!cachedCrateTex) cachedCrateTex = createCrateTexture();
  return cachedCrateTex;
}
function getArmorSet(baseHex: string, accentHex: string) {
  const key = `${baseHex}_${accentHex}`;
  let s = armorCache.get(key);
  if (!s) {
    s = createArmorPbrSet(baseHex, accentHex);
    armorCache.set(key, s);
  }
  return s;
}

function makeBeveledPlate(
  pts: Array<[number, number]>,
  depth: number,
  bevel = 0.04,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

function makeLathePart(profile: Array<[number, number]>, segs = 18): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, segs);
}

function makeHydraulicTube(
  points: Array<[number, number, number]>,
  radius: number,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, 12, radius, 6, false);
}

function makeGlowSprite(colorHex: number, size: number, opacity = 0.85): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTex(),
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size, size, 1);
  return s;
}

function makeHpBar(width: number, yPos: number): { holder: THREE.Group; fill: THREE.Mesh } {
  const holder = new THREE.Group();
  holder.position.set(0, yPos, 0);

  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.13),
    new THREE.MeshBasicMaterial({
      color: 0x050912,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    }),
  );
  const border = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.04, 0.17),
    new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  border.position.z = -0.005;

  const fillGeo = new THREE.PlaneGeometry(width - 0.04, 0.08);
  fillGeo.translate((width - 0.04) / 2, 0, 0);
  const fill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: 0xff2e54, side: THREE.DoubleSide }),
  );
  fill.position.set(-(width - 0.04) / 2, 0, 0.006);

  holder.add(border, bg, fill);
  return { holder, fill };
}

function tagHit(obj: THREE.Object3D, isCrit: boolean): void {
  obj.userData.isCrit = isCrit;
}

// Optional real GLTF/GLB loader for user-supplied custom mech models
const gltfLoader = new GLTFLoader();
export async function loadCustomGlbModel(url: string): Promise<{
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}> {
  return new Promise((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        resolve({ scene: gltf.scene, animations: gltf.animations });
      },
      undefined,
      reject,
    );
  });
}

export function createEnemyModel(type: EnemyType): EnemyMeshBundle {
  const group = new THREE.Group();
  const rigRoot = new THREE.Group();
  const spine = new THREE.Group();
  const head = new THREE.Group();
  group.add(rigRoot);

  const hitMeshes: THREE.Object3D[] = [];
  const bodyMaterials: THREE.MeshStandardMaterial[] = [];
  const thrusterSprites: THREE.Sprite[] = [];
  const rotaryBarrels: THREE.Object3D[] = [];

  const armorBase =
    type === 'scout'
      ? '#2b394f'
      : type === 'assault'
        ? '#353e4e'
        : type === 'drone'
          ? '#243c54'
          : '#1e2233';
  const armorAccent = type === 'drone' ? '#00d4ff' : '#ff2e54';
  const armorPbr = getArmorSet(armorBase, armorAccent);

  const plateMat = new THREE.MeshStandardMaterial({
    map: armorPbr.map,
    bumpMap: armorPbr.bumpMap,
    bumpScale: 0.035,
    roughnessMap: armorPbr.roughnessMap,
    metalness: 0.82,
    roughness: 0.36,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
    metalness: 0.9,
    roughness: 0.55,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x4b586e,
    metalness: 0.92,
    roughness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: type === 'drone' ? 0x00d4ff : 0xff2e54,
    emissive: type === 'drone' ? 0x0099cc : 0xcc1436,
    emissiveIntensity: 1.15,
    metalness: 0.25,
    roughness: 0.2,
  });
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd1d9,
    emissive: type === 'drone' ? 0x00d4ff : 0xff2e54,
    emissiveIntensity: 2.2,
    metalness: 0.1,
    roughness: 0.12,
  });
  const telegraphMaterial = new THREE.MeshStandardMaterial({
    color: 0xffb3c2,
    emissive: 0xff2e54,
    emissiveIntensity: 0.5,
    roughness: 0.18,
    metalness: 0.2,
  });

  bodyMaterials.push(plateMat, frameMat, jointMat, accentMat);

  const muzzlePoint = new THREE.Object3D();
  let leftHip: THREE.Group | undefined;
  let leftKnee: THREE.Group | undefined;
  let rightHip: THREE.Group | undefined;
  let rightKnee: THREE.Group | undefined;
  let leftShoulder: THREE.Group | undefined;
  let leftElbow: THREE.Group | undefined;
  let rightShoulder: THREE.Group | undefined;
  let rightElbow: THREE.Group | undefined;
  let spinner: THREE.Object3D | undefined;
  let shieldMesh: THREE.Mesh | undefined;
  let baseY = 0;
  let hpBarY = 2.4;

  // Ground contact shadow
  const shadowSize = type === 'boss' ? 4.8 : type === 'assault' ? 2.3 : 1.7;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowSize, shadowSize),
    new THREE.MeshBasicMaterial({
      map: getShadowTex(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  if (type === 'drone') {
    // Sculpted aero-combat drone (Valkyrie) with ducted fan turbines & swept wings
    baseY = 2.6;
    shadow.position.y = -baseY + 0.025;
    rigRoot.add(spine);

    const hull = new THREE.Mesh(
      makeLathePart([[0.04, -0.45], [0.28, -0.22], [0.36, 0.05], [0.28, 0.34], [0.06, 0.48]], 16),
      plateMat,
    );
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.12, 1.0, 0.65);
    hull.castShadow = true;

    const wingGeo = makeBeveledPlate(
      [[0, 0.24], [1.15, -0.18], [0.92, -0.36], [0, -0.16]],
      0.06,
      0.02,
    );
    const wingL = new THREE.Mesh(wingGeo, plateMat);
    wingL.rotation.x = Math.PI / 2;
    wingL.scale.x = -1;
    wingL.position.set(-0.62, 0.04, -0.05);
    const wingR = new THREE.Mesh(wingGeo, plateMat);
    wingR.rotation.x = Math.PI / 2;
    wingR.position.set(0.62, 0.04, -0.05);

    const spinGroup = new THREE.Group();
    const ductL = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 18), frameMat);
    ductL.rotation.x = Math.PI / 2;
    ductL.position.set(-0.88, 0.04, 0.02);
    const ductR = ductL.clone();
    ductR.position.x = 0.88;
    const rotorL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.02, 0.07), accentMat);
    rotorL.position.set(-0.88, 0.04, 0.02);
    const rotorR = rotorL.clone();
    rotorR.position.x = 0.88;
    const tL = makeGlowSprite(0x00d4ff, 0.56, 0.75);
    tL.position.set(-0.88, -0.14, 0.02);
    const tR = makeGlowSprite(0x00d4ff, 0.56, 0.75);
    tR.position.set(0.88, -0.14, 0.02);
    thrusterSprites.push(tL, tR);
    spinGroup.add(rotorL, rotorR);
    spinner = spinGroup;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), coreMaterial);
    eye.position.set(0, -0.04, 0.42);
    const eyeGlow = makeGlowSprite(0x00d4ff, 0.65, 0.9);
    eyeGlow.position.copy(eye.position);

    const turret = new THREE.Mesh(
      makeLathePart([[0.05, 0], [0.06, 0.2], [0.038, 0.48]], 10),
      telegraphMaterial,
    );
    turret.rotation.x = Math.PI / 2;
    turret.position.set(0, -0.26, 0.1);
    muzzlePoint.position.set(0, -0.26, 0.58);

    spine.add(hull, wingL, wingR, ductL, ductR, spinGroup, tL, tR, eye, eyeGlow, turret, muzzlePoint);

    tagHit(hull, false);
    tagHit(wingL, false);
    tagHit(wingR, false);
    tagHit(eye, true);
    hitMeshes.push(hull, wingL, wingR, eye);
    hpBarY = 1.05;
  } else {
    // ---- Infantry soldiers: scout = light infantry, assault = heavy infantry, boss = juggernaut ----
    const isBoss = type === 'boss';
    const isHeavy = type === 'assault';
    const k = isBoss ? 2.05 : isHeavy ? 1.08 : 1.0;
    rigRoot.scale.setScalar(k);

    const fabricMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x23262a : isHeavy ? 0x4a4033 : 0x4d5b3a,
      roughness: 0.92,
      metalness: 0.02,
    });
    const vestMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x15171a : isHeavy ? 0x2b2f34 : 0x2f3a28,
      roughness: 0.8,
      metalness: 0.05,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc79a7c, roughness: 0.85, metalness: 0 });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x1b1d20 : isHeavy ? 0x39424b : 0x44513a,
      roughness: 0.6,
      metalness: 0.1,
    });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.9, metalness: 0.05 });
    const gearMat = new THREE.MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.45, metalness: 0.7 });
    const gogglesMat = new THREE.MeshStandardMaterial({ color: 0x0b0f12, roughness: 0.1, metalness: 0.6 });
    bodyMaterials.push(fabricMat, vestMat, skinMat, helmetMat, bootMat, gearMat);

    // cylinder whose axis runs along Z
    const cylZ = (r1: number, r2: number, len: number, seg = 10) => {
      const g = new THREE.CylinderGeometry(r1, r2, len, seg);
      g.rotateX(Math.PI / 2);
      return g;
    };

    // Pelvis, spine and torso with plate-carrier vest
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.22), fabricMat);
    pelvis.position.y = 0.95;
    pelvis.castShadow = true;
    rigRoot.add(pelvis);

    spine.position.set(0, 1.02, 0);
    rigRoot.add(spine);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.24), fabricMat);
    torso.position.y = 0.28;
    torso.castShadow = true;
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.29), vestMat);
    vest.position.y = 0.3;
    vest.castShadow = true;
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.03), gearMat);
    frontPlate.position.set(0, 0.34, 0.155);
    const backPlate = frontPlate.clone();
    backPlate.position.z = -0.155;
    spine.add(torso, vest, frontPlate, backPlate);
    for (let i = -1; i <= 1; i++) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.05), vestMat);
      pouch.position.set(i * 0.12, 0.13, 0.17);
      spine.add(pouch);
    }
    if (isHeavy || isBoss) {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.16), gearMat);
      pack.position.set(0, 0.34, -0.24);
      spine.add(pack);
      for (const side of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.22), vestMat);
        pad.position.set(side * 0.27, 0.56, 0);
        spine.add(pad);
      }
    }

    // Neck + head with combat helmet and goggles
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), skinMat);
    neck.position.set(0, 0.58, 0.01);
    spine.add(neck);

    head.position.set(0, 0.7, 0.02);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), skinMat);
    face.scale.set(0.95, 1.1, 1.0);
    face.castShadow = true;
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      helmetMat,
    );
    helmet.position.y = 0.025;
    helmet.scale.set(1.02, 1.0, 1.12);
    helmet.castShadow = true;
    const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.05), gogglesMat);
    goggles.position.set(0, 0.025, 0.095);
    head.add(face, helmet, goggles);
    if (isBoss) {
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0x220000,
        emissive: 0xff2e54,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.02, 0.02), visorMat);
      slit.position.set(0, 0.03, 0.122);
      head.add(slit);
    }
    spine.add(head);

    // Legs: thigh -> knee -> shin -> boot
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, 0.92, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 4, 8), fabricMat);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      const knee = new THREE.Group();
      knee.position.set(0, -0.44, 0);
      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), gearMat);
      kneePad.position.set(0, 0, 0.07);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 8), fabricMat);
      shin.position.y = -0.2;
      shin.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.27), bootMat);
      boot.position.set(0, -0.4, 0.05);
      knee.add(kneePad, shin, boot);
      hip.add(thigh, knee);
      rigRoot.add(hip);
      tagHit(thigh, false);
      tagHit(shin, false);
      hitMeshes.push(thigh, shin);
      return { hip, knee };
    };
    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);
    leftHip = lLeg.hip;
    leftKnee = lLeg.knee;
    rightHip = rLeg.hip;
    rightKnee = rLeg.knee;

    // Arms holding a rifle (right arm carries the weapon, left arm supports the handguard)
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.26, 0.5, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 4, 8), fabricMat);
      upper.position.y = -0.15;
      upper.castShadow = true;
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.3, 0);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 4, 8), fabricMat);
      fore.rotation.x = Math.PI / 2; // forearm points forward
      fore.position.set(0, 0, 0.14);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), gearMat);
      hand.position.set(0, 0, 0.29);
      elbow.add(fore, hand);
      shoulder.add(upper, elbow);
      spine.add(shoulder);
      return { shoulder, elbow };
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);
    leftShoulder = lArm.shoulder;
    leftElbow = lArm.elbow;
    leftElbow.rotation.y = 0.85; // reach across to the handguard
    rightShoulder = rArm.shoulder;
    rightElbow = rArm.elbow;

    const rifle = new THREE.Group();
    rifle.position.set(-0.12, 0.03, 0);
    const addGun = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      rifle.add(m);
      return m;
    };
    addGun(new THREE.BoxGeometry(0.05, 0.08, 0.34), gearMat, 0, 0.02, 0.25); // receiver
    addGun(new THREE.BoxGeometry(0.055, 0.06, 0.2), bootMat, 0, 0.015, 0.52); // handguard
    addGun(cylZ(0.011, 0.011, 0.18), gearMat, 0, 0.025, 0.72); // barrel
    addGun(cylZ(0.017, 0.017, 0.04), gearMat, 0, 0.025, 0.82); // muzzle brake
    addGun(new THREE.BoxGeometry(0.035, 0.14, 0.06), gearMat, 0, -0.1, 0.3, -0.15); // magazine
    addGun(new THREE.BoxGeometry(0.04, 0.09, 0.18), bootMat, 0, 0.0, 0.04); // stock
    addGun(new THREE.BoxGeometry(0.04, 0.045, 0.1), gearMat, 0, 0.075, 0.3); // optic
    addGun(new THREE.BoxGeometry(0.025, 0.025, 0.05), telegraphMaterial, 0.04, 0.01, 0.55); // laser sight (pulses before firing)
    if (isHeavy || isBoss) {
      addGun(new THREE.BoxGeometry(0.09, 0.1, 0.1), gearMat, 0, -0.09, 0.4); // ammo box (machine gun)
    }
    muzzlePoint.position.set(0, 0.025, 0.86);
    rifle.add(muzzlePoint);
    rightElbow.add(rifle);

    if (isBoss) {
      shieldMesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.6, 2),
        new THREE.MeshBasicMaterial({ color: 0xdfeeff, wireframe: true, transparent: true, opacity: 0.3 }),
      );
      shieldMesh.position.y = 2.0;
      shieldMesh.visible = false;
      group.add(shieldMesh);
    }

    tagHit(torso, false);
    tagHit(vest, false);
    tagHit(pelvis, false);
    tagHit(face, true);
    tagHit(helmet, true);
    hitMeshes.push(torso, vest, pelvis, face, helmet);
    hpBarY = 2.2 * k;
  }

  const bar = makeHpBar(type === 'boss' ? 2.6 : 1.25, hpBarY);
  group.add(bar.holder);

  return {
    group,
    rigRoot,
    spine,
    head,
    leftHip,
    leftKnee,
    rightHip,
    rightKnee,
    leftShoulder,
    leftElbow,
    rightShoulder,
    rightElbow,
    rotaryBarrels,
    spinner,
    thrusterSprites,
    hitMeshes,
    bodyMaterials,
    coreMaterial,
    telegraphMaterial,
    shieldMesh,
    muzzlePoint,
    hpBarHolder: bar.holder,
    hpBarFill: bar.fill,
    baseY,
  };
}

/**
 * First-person weapon models — realistic firearms built from primitives:
 *   laser    -> 9mm pistol
 *   plasma   -> revolving grenade launcher
 *   electric -> compact SMG
 *   sniper   -> bolt-action sniper rifle
 * (the WeaponId keys are kept so the game logic and saved data do not change)
 * Everything stays within local z <= 0.2 so nothing clips the camera near plane.
 */
export function createWeaponViewModel(weaponId: WeaponId): WeaponViewBundle {
  const group = new THREE.Group();

  const steel = new THREE.MeshStandardMaterial({ color: 0x4a4f55, metalness: 0.92, roughness: 0.32 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1b1e22, metalness: 0.85, roughness: 0.42 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.05, roughness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x1b2a3a,
    emissive: 0x0b1c2e,
    emissiveIntensity: 0.7,
    metalness: 0.1,
    roughness: 0.05,
  });
  // Kept for the WeaponViewBundle interface; no glowing parts on real guns
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0d0e10, metalness: 0.5, roughness: 0.6 });

  const box = (w: number, h: number, l: number) => new THREE.BoxGeometry(w, h, l);
  // cylinder whose axis runs along Z (r1 = rear radius, r2 = front radius)
  const cyl = (r1: number, r2: number, len: number, seg = 16) => {
    const g = new THREE.CylinderGeometry(r1, r2, len, seg);
    g.rotateX(Math.PI / 2);
    return g;
  };
  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    parent: THREE.Object3D = group,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    parent.add(m);
    return m;
  };

  let muzzleLocal = new THREE.Vector3(0, 0.05, -0.52);
  let slidePart: THREE.Object3D | undefined;

  if (weaponId === 'laser') {
    // ---- 9mm pistol ----
    const slide = new THREE.Group();
    slide.position.set(0, 0.052, -0.34); // engine animates slide recoil around this rest position
    group.add(slide);
    add(box(0.056, 0.066, 0.5), steel, 0, 0, 0.21, 0, slide);
    add(box(0.02, 0.008, 0.4), darkSteel, 0, 0.036, 0.2, 0, slide); // top rib
    add(box(0.058, 0.022, 0.09), darkSteel, 0, 0.012, 0.16, 0, slide); // ejection port
    for (let i = 0; i < 5; i++) add(box(0.058, 0.05, 0.005), darkSteel, 0, 0, 0.3 + i * 0.016, 0, slide); // rear serrations
    add(box(0.008, 0.014, 0.014), darkSteel, 0, 0.04, -0.02, 0, slide); // front sight
    add(box(0.012, 0.014, 0.016), darkSteel, -0.014, 0.04, 0.43, 0, slide); // rear sight (left)
    add(box(0.012, 0.014, 0.016), darkSteel, 0.014, 0.04, 0.43, 0, slide); // rear sight (right)
    slidePart = slide;

    add(cyl(0.013, 0.013, 0.12), darkSteel, 0, 0.046, -0.44); // barrel
    add(box(0.05, 0.04, 0.44), polymer, 0, 0, -0.1); // frame
    add(box(0.04, 0.012, 0.12), darkSteel, 0, -0.026, -0.22); // accessory rail
    add(box(0.044, 0.01, 0.1), polymer, 0, -0.075, -0.06); // trigger guard (bottom)
    add(box(0.044, 0.05, 0.01), polymer, 0, -0.048, -0.11); // trigger guard (front)
    add(box(0.01, 0.032, 0.012), darkSteel, 0, -0.045, -0.035, -0.3); // trigger
    add(box(0.05, 0.17, 0.07), polymer, 0, -0.095, 0.085, -0.2); // grip
    add(box(0.054, 0.012, 0.078), darkSteel, 0, -0.18, 0.103, -0.2); // magazine base plate
    muzzleLocal = new THREE.Vector3(0, 0.046, -0.52);
  } else if (weaponId === 'plasma') {
    // ---- revolving grenade launcher ----
    add(cyl(0.05, 0.05, 0.56), darkSteel, 0, 0.04, -0.3); // launch tube
    add(cyl(0.058, 0.058, 0.05), steel, 0, 0.04, -0.58); // muzzle ring
    add(cyl(0.082, 0.082, 0.16, 20), steel, 0, 0.0, -0.12); // revolving drum
    for (let i = 0; i < 3; i++) add(cyl(0.085, 0.085, 0.012, 20), darkSteel, 0, 0.0, -0.17 + i * 0.05); // drum bands
    add(box(0.07, 0.1, 0.22), polymer, 0, 0.0, 0.03); // receiver
    add(box(0.03, 0.012, 0.4), darkSteel, 0, 0.1, -0.1); // top rail
    add(box(0.01, 0.05, 0.012), darkSteel, 0, 0.13, 0.04); // ladder sight
    add(box(0.008, 0.03, 0.01), darkSteel, 0, 0.115, -0.5); // front sight post
    add(box(0.045, 0.12, 0.05), polymer, 0, -0.08, -0.27, -0.1); // foregrip
    add(box(0.05, 0.15, 0.07), polymer, 0, -0.1, 0.1, -0.25); // pistol grip
    add(box(0.044, 0.01, 0.1), polymer, 0, -0.058, 0.0); // trigger guard
    add(box(0.01, 0.03, 0.012), darkSteel, 0, -0.04, 0.0, -0.3); // trigger
    muzzleLocal = new THREE.Vector3(0, 0.04, -0.64);
  } else if (weaponId === 'electric') {
    // ---- compact SMG ----
    add(box(0.062, 0.08, 0.34), darkSteel, 0, 0.02, -0.02); // receiver
    add(box(0.04, 0.01, 0.3), steel, 0, 0.065, -0.02); // top cover ridge
    add(box(0.066, 0.07, 0.2), polymer, 0, 0.015, -0.29); // handguard
    for (let i = 0; i < 3; i++) add(box(0.068, 0.02, 0.01), darkSteel, 0, 0.02, -0.25 - i * 0.04); // vents
    add(cyl(0.012, 0.012, 0.16), steel, 0, 0.03, -0.47); // barrel
    add(cyl(0.018, 0.018, 0.04), darkSteel, 0, 0.03, -0.56); // muzzle brake
    add(box(0.008, 0.03, 0.008), darkSteel, 0, 0.085, -0.4); // front sight
    add(box(0.03, 0.02, 0.01), darkSteel, 0, 0.08, 0.1); // rear sight
    add(box(0.04, 0.2, 0.07), darkSteel, 0, -0.14, -0.09, -0.12); // magazine
    add(box(0.05, 0.16, 0.07), polymer, 0, -0.12, 0.1, -0.25); // pistol grip
    add(box(0.044, 0.01, 0.1), polymer, 0, -0.065, 0.0); // trigger guard
    add(box(0.01, 0.03, 0.012), darkSteel, 0, -0.045, 0.0, -0.3); // trigger
    const charging = new THREE.Group();
    charging.position.set(0, 0.04, -0.34); // slidePart rest position used by the engine
    group.add(charging);
    add(box(0.016, 0.014, 0.05), steel, 0.04, 0, 0.34, 0, charging); // charging handle (reciprocates on recoil)
    slidePart = charging;
    muzzleLocal = new THREE.Vector3(0, 0.03, -0.6);
  } else {
    // ---- bolt-action sniper rifle ----
    add(box(0.055, 0.075, 0.34), steel, 0, 0.0, -0.02); // receiver
    add(cyl(0.016, 0.013, 0.8), darkSteel, 0, 0.02, -0.6); // heavy barrel
    add(cyl(0.024, 0.024, 0.06), darkSteel, 0, 0.02, -1.03); // muzzle brake
    add(box(0.05, 0.055, 0.36), polymer, 0, 0.0, -0.4); // handguard
    add(box(0.04, 0.09, 0.2), polymer, 0, -0.01, 0.1); // stock
    add(box(0.036, 0.03, 0.12), polymer, 0, 0.05, 0.1); // cheek riser
    add(cyl(0.034, 0.034, 0.3), darkSteel, 0, 0.115, -0.06); // scope tube
    add(cyl(0.034, 0.046, 0.08), steel, 0, 0.115, -0.25); // objective bell
    add(cyl(0.03, 0.038, 0.05), steel, 0, 0.115, 0.11); // eyepiece
    const lens = add(new THREE.CircleGeometry(0.043, 18), glass, 0, 0.115, -0.292);
    lens.rotation.y = Math.PI;
    add(box(0.03, 0.04, 0.03), darkSteel, 0, 0.07, -0.14); // scope mount (front)
    add(box(0.03, 0.04, 0.03), darkSteel, 0, 0.07, 0.02); // scope mount (rear)
    add(box(0.07, 0.012, 0.012), steel, 0.045, 0.02, 0.07); // bolt handle
    add(new THREE.SphereGeometry(0.015, 10, 8), steel, 0.085, 0.02, 0.07); // bolt knob
    add(box(0.04, 0.1, 0.07), darkSteel, 0, -0.08, -0.04); // magazine
    add(box(0.045, 0.13, 0.06), polymer, 0, -0.09, 0.1, -0.3); // grip
    add(box(0.044, 0.01, 0.1), polymer, 0, -0.045, 0.0); // trigger guard
    add(box(0.008, 0.008, 0.22), darkSteel, -0.03, -0.04, -0.55); // bipod leg (folded)
    add(box(0.008, 0.008, 0.22), darkSteel, 0.03, -0.04, -0.55); // bipod leg (folded)
    muzzleLocal = new THREE.Vector3(0, 0.02, -1.08);
  }

  // Warm powder-flash instead of a coloured energy glow
  const flashColor = 0xffb55a;
  const flashSprite = makeGlowSprite(flashColor, weaponId === 'boss' || weaponId === 'rocket' ? 0.5 : weaponId === 'plasma' ? 0.55 : 0.34, 0.95);
  flashSprite.position.copy(muzzleLocal);
  flashSprite.visible = false;

  const muzzleLight = new THREE.PointLight(flashColor, 0, 9);
  muzzleLight.position.copy(muzzleLocal);
  group.add(flashSprite, muzzleLight);

  return { group, muzzleLocal, flashSprite, muzzleLight, accentMat, slidePart, coilPart: undefined };
}

function addBoxPropWithCollider(
  group: THREE.Group,
  colliders: ArenaCollider[],
  wallHitMeshes: THREE.Object3D[],
  mesh: THREE.Object3D,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  blocksLos = true,
): void {
  mesh.position.set(x, h / 2, z);
  group.add(mesh);
  colliders.push({
    minX: x - w / 2,
    maxX: x + w / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    height: h,
    blocksLos,
  });
  wallHitMeshes.push(mesh);
}

function makeJerseyBarrier(
  width: number,
  mat: THREE.Material,
  hazardMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = makeBeveledPlate(
    [
      [-width / 2, -0.55],
      [width / 2, -0.55],
      [width / 2 - 0.18, 0.55],
      [-width / 2 + 0.18, 0.55],
    ],
    0.72,
    0.06,
  );
  const body = new THREE.Mesh(baseGeo, mat);
  body.castShadow = true;
  body.receiveShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.2, 0.86), hazardMat);
  stripe.position.y = -0.18;

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.45, 0.08, 0.12), glowMat);
  topRail.position.set(0, 0.59, 0);
  g.add(body, stripe, topRail);
  return g;
}

export function buildArenaData(arenaId: ArenaId): ArenaData {
  const group = new THREE.Group();
  const colliders: ArenaCollider[] = [];
  const coverNodes: CoverNode[] = [];
  const wallHitMeshes: THREE.Object3D[] = [];

  const steelPbr = getArmorSet(
    arenaId === 'garden' ? '#6c7a6c' : arenaId === 'yard' ? '#8a6a4a' : '#7a808a',
    '#8a8f96',
  );
  const steelMat = new THREE.MeshStandardMaterial({
    map: steelPbr.map,
    bumpMap: steelPbr.bumpMap,
    bumpScale: 0.04,
    roughnessMap: steelPbr.roughnessMap,
    metalness: 0.68,
    roughness: 0.48,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'garden' ? 0x8c8a82 : 0x9a9a98,
    roughness: 0.85,
    metalness: 0.18,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: getHazardTex(),
    roughness: 0.6,
    metalness: 0.35,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: getCrateTex(),
    roughness: 0.55,
    metalness: 0.42,
  });
  const accentHex = 0xfff0cc; // warm lamp light instead of neon
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });

  // Tactical cover barriers placed strategically around the arena for BOTH player & enemy AI
  const barrierCoords: Array<{ x: number; z: number; rotY: number; w: number }> = [
    { x: -6.5, z: -7.5, rotY: 0, w: 3.8 },
    { x: 6.5, z: -7.5, rotY: 0, w: 3.8 },
    { x: 0, z: -13.5, rotY: 0, w: 4.8 },
    { x: -11.5, z: 0, rotY: Math.PI / 2, w: 4.0 },
    { x: 11.5, z: 0, rotY: Math.PI / 2, w: 4.0 },
    { x: -6.5, z: 8.5, rotY: 0, w: 3.6 },
    { x: 6.5, z: 8.5, rotY: 0, w: 3.6 },
  ];

  barrierCoords.forEach((b) => {
    const barrier = makeJerseyBarrier(b.w, concreteMat, hazardMat, glowMat);
    barrier.rotation.y = b.rotY;
    const isZ = Math.abs(Math.sin(b.rotY)) > 0.5;
    const colW = isZ ? 0.95 : b.w;
    const colD = isZ ? b.w : 0.95;
    addBoxPropWithCollider(group, colliders, wallHitMeshes, barrier, b.x, b.z, colW, 1.15, colD, true);

    // Register tactical cover spots on BOTH sides of every barrier
    if (!isZ) {
      coverNodes.push({ x: b.x, z: b.z - 1.45, normalX: 0, normalZ: 1 });
      coverNodes.push({ x: b.x, z: b.z + 1.45, normalX: 0, normalZ: -1 });
    } else {
      coverNodes.push({ x: b.x - 1.45, z: b.z, normalX: 1, normalZ: 0 });
      coverNodes.push({ x: b.x + 1.45, z: b.z, normalX: -1, normalZ: 0 });
    }
  });

  // Stacked military crates beside cover corridors
  const crateSpots: Array<[number, number, number]> = [
    [-9.2, -7.2, 1.25],
    [9.4, -7.0, 1.25],
    [-8.5, 6.2, 1.1],
    [8.8, 6.4, 1.1],
    [-4.2, -16.5, 1.4],
    [4.2, -16.5, 1.4],
  ];
  crateSpots.forEach(([cx, cz, s], idx) => {
    const stack = new THREE.Group();
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    bottom.castShadow = true;
    bottom.receiveShadow = true;
    stack.add(bottom);
    if (idx % 2 === 0) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(s * 0.78, s * 0.78, s * 0.78), crateMat);
      top.position.set(0.08, s * 0.89, -0.04);
      top.rotation.y = 0.35;
      top.castShadow = true;
      stack.add(top);
    }
    addBoxPropWithCollider(group, colliders, wallHitMeshes, stack, cx, cz, s, s, s, true);
  });

  if (arenaId === 'room') {
    // Rich Indoor Sci-Fi Combat Bay: massive structural columns, overhead steel trusses, server racks, perimeter bulkhead
    const radius = 24;
    const segments = 12;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = Math.sin(a) * radius;
      const z = Math.cos(a) * radius;

      // Perimeter wall panel
      const wall = new THREE.Mesh(new THREE.BoxGeometry(12.8, 9.5, 1.2), steelMat);
      wall.position.set(x, 4.75, z);
      wall.lookAt(0, 4.75, 0);
      wall.receiveShadow = true;
      group.add(wall);
      wallHitMeshes.push(wall);

      // Angled structural column buttress
      const buttress = new THREE.Mesh(
        makeBeveledPlate([[-0.75, -4.75], [0.75, -4.75], [0.45, 4.75], [-0.45, 4.75]], 1.4, 0.08),
        concreteMat,
      );
      buttress.position.set(Math.sin(a) * (radius - 1.1), 4.75, Math.cos(a) * (radius - 1.1));
      buttress.lookAt(0, 4.75, 0);
      buttress.castShadow = true;
      const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 7.6, 0.14), glowMat);
      lightStrip.position.set(Math.sin(a) * (radius - 1.85), 4.3, Math.cos(a) * (radius - 1.85));
      lightStrip.lookAt(0, 4.3, 0);
      group.add(buttress, lightStrip);
    }

    // Overhead steel ceiling ring gantry & downward atmospheric glow sprites
    const gantry = new THREE.Mesh(new THREE.TorusGeometry(14.5, 0.52, 8, 36), concreteMat);
    gantry.rotation.x = Math.PI / 2;
    gantry.position.y = 9.0;
    const gantryGlow = new THREE.Mesh(new THREE.TorusGeometry(14.1, 0.08, 6, 36), glowMat);
    gantryGlow.rotation.x = Math.PI / 2;
    gantryGlow.position.y = 8.65;
    group.add(gantry, gantryGlow);

    // Glowing overhead floodlight beams
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const glow = makeGlowSprite(0xfff0cc, 4.5, 0.12);
      glow.position.set(Math.sin(a) * 14.1, 8.3, Math.cos(a) * 14.1);
      group.add(glow);
    }

    // 4 interior heavy tactical columns
    [[-10.5, -12.5], [10.5, -12.5], [-10.5, 12.5], [10.5, 12.5]].forEach(([px, pz]) => {
      const col = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 9.4, 8), steelMat);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 0.24, 8), glowMat);
      band.position.y = -2.2;
      const bandTop = band.clone();
      bandTop.position.y = 2.0;
      col.add(shaft, band, bandTop);
      addBoxPropWithCollider(group, colliders, wallHitMeshes, col, px, pz, 2.0, 9.4, 2.0, true);
    });

    // Raised holographic central arena ring decal (zero z-fighting offset)
    const centerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.8, 4.05, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
    );
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.y = 0.02;
    group.add(centerRing);
  } else if (arenaId === 'garden') {
    // Night Bio-Dome Garden with organic trees, glowing bio-pillars, and stone retaining walls
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92, metalness: 0.05 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.8, metalness: 0.08 });
    const warmMat = new THREE.MeshStandardMaterial({ color: 0xffe4a0, emissive: 0xffc857, emissiveIntensity: 1.8 });

    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + (i % 2) * 0.09;
      const dist = 20 + (i % 3) * 4.5;
      const tree = new THREE.Group();
      tree.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist);
      const scale = 0.9 + (i % 4) * 0.16;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.8, 8), trunkMat);
      trunk.position.y = 1.4;
      const crown1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), leafMat);
      crown1.position.y = 3.5;
      crown1.scale.set(1.1, 0.85, 1.1);
      const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), leafMat);
      crown2.position.set(0.65, 4.6, 0.3);
      tree.add(trunk, crown1, crown2);
      tree.scale.setScalar(scale);
      group.add(tree);
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = 15.2;
      const bollard = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.8, 8), concreteMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), warmMat);
      bulb.position.y = 1.0;
      const halo = makeGlowSprite(0xffd166, 1.35, 0.55);
      halo.position.y = 1.0;
      bollard.add(post, bulb, halo);
      addBoxPropWithCollider(group, colliders, wallHitMeshes, bollard, Math.sin(a) * r, Math.cos(a) * r, 0.45, 1.8, 0.45, false);
    }
  } else {
    // Industrial Sector: shipping containers, towering radar masts, overhead truss arch, fuel drums
    const drumMat = new THREE.MeshStandardMaterial({ color: 0xb91c3a, roughness: 0.42, metalness: 0.58 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.15;
      const r = 21 + (i % 2) * 3;
      const container = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.8, 2.6), steelMat);
      container.position.set(Math.sin(a) * r, 1.4, Math.cos(a) * r);
      container.lookAt(0, 1.4, 0);
      container.castShadow = true;
      container.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.26, 0.18, 2.66), hazardMat);
      trim.position.set(Math.sin(a) * r, 2.52, Math.cos(a) * r);
      trim.lookAt(0, 2.52, 0);
      group.add(container, trim);
      wallHitMeshes.push(container);
    }

    // Stacked tactical fuel drums
    [[-3.8, -8.2], [3.8, -8.2], [-14.2, -4.5], [14.2, -4.5]].forEach(([dx, dz]) => {
      const cluster = new THREE.Group();
      [[0, 0], [0.68, 0.25], [0.22, -0.65]].forEach(([ox, oz]) => {
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.05, 12), drumMat);
        drum.position.set(ox, 0, oz);
        drum.castShadow = true;
        cluster.add(drum);
      });
      addBoxPropWithCollider(group, colliders, wallHitMeshes, cluster, dx, dz, 1.4, 1.05, 1.4, true);
    });

    // Floodlight towers
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 25.5;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 11, 8), concreteMat);
      mast.position.set(Math.sin(a) * r, 5.5, Math.cos(a) * r);
      const glow = makeGlowSprite(0xfff0cc, 2.8, 0.25);
      glow.position.set(Math.sin(a) * r, 11.2, Math.cos(a) * r);
      group.add(mast, glow);
    }
  }

  return { group, colliders, coverNodes, wallHitMeshes };
}
