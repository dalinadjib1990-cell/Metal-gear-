import * as THREE from 'three';
import { ArenaId, EnemyType, WeaponId } from '../types/game';
import { createContactShadowTexture } from './textures';

export interface EnemyMeshBundle {
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  bodyMaterials: THREE.MeshStandardMaterial[];
  coreMaterial: THREE.MeshStandardMaterial;
  telegraphMaterial: THREE.MeshStandardMaterial;
  shieldMesh?: THREE.Mesh;
  spinner?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  muzzlePoint: THREE.Object3D;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  baseY: number;
}

export interface WeaponViewBundle {
  group: THREE.Group;
  muzzleLocal: THREE.Vector3;
  flashMesh: THREE.Mesh;
  accentMat: THREE.MeshStandardMaterial;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTex(): THREE.CanvasTexture {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  return sharedShadowTex;
}

function makeHpBar(width: number, yPos: number): { bg: THREE.Mesh; fill: THREE.Mesh; holder: THREE.Group } {
  const holder = new THREE.Group();
  holder.position.set(0, yPos, 0);

  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x050912, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
  );
  const fillGeo = new THREE.PlaneGeometry(width - 0.04, 0.09);
  fillGeo.translate((width - 0.04) / 2, 0, 0);
  const fill = new THREE.Mesh(
    fillGeo,
    new THREE.MeshBasicMaterial({ color: 0xff2e54, side: THREE.DoubleSide }),
  );
  fill.position.set(-(width - 0.04) / 2, 0, 0.008);

  holder.add(bg, fill);
  return { bg, fill, holder };
}

function tagHitbox(obj: THREE.Object3D, isCrit: boolean): void {
  obj.userData.isCrit = isCrit;
}

export function createEnemyModel(type: EnemyType): EnemyMeshBundle {
  const group = new THREE.Group();
  const hitMeshes: THREE.Object3D[] = [];
  const bodyMaterials: THREE.MeshStandardMaterial[] = [];

  const armorDark = new THREE.MeshStandardMaterial({
    color: type === 'boss' ? 0x161925 : 0x1c2536,
    metalness: 0.78,
    roughness: 0.34,
  });
  const armorLight = new THREE.MeshStandardMaterial({
    color: type === 'scout' ? 0x3b4a62 : type === 'assault' ? 0x454e5e : type === 'drone' ? 0x334b63 : 0x2f3348,
    metalness: 0.65,
    roughness: 0.48,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: type === 'drone' ? 0x00d4ff : 0xff2e54,
    emissive: type === 'drone' ? 0x0088bb : 0xaa1133,
    emissiveIntensity: 0.9,
    metalness: 0.3,
    roughness: 0.25,
  });
  const coreMaterial = new THREE.MeshStandardMaterial({
    color: 0xff4568,
    emissive: 0xff2e54,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.2,
  });
  const telegraphMaterial = new THREE.MeshStandardMaterial({
    color: 0xffa8b8,
    emissive: 0xff2e54,
    emissiveIntensity: 0.4,
    roughness: 0.2,
    metalness: 0.2,
  });

  bodyMaterials.push(armorDark, armorLight, trimMat);

  const muzzlePoint = new THREE.Object3D();
  let leftLeg: THREE.Object3D | undefined;
  let rightLeg: THREE.Object3D | undefined;
  let leftArm: THREE.Object3D | undefined;
  let rightArm: THREE.Object3D | undefined;
  let spinner: THREE.Object3D | undefined;
  let shieldMesh: THREE.Mesh | undefined;
  let baseY = 0;
  let hpBarHeight = 2.15;

  // Ground contact shadow
  const shadowSize = type === 'boss' ? 4.4 : type === 'assault' ? 2.1 : 1.5;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowSize, shadowSize),
    new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false, opacity: 0.6 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  if (type === 'scout') {
    // Bipedal fast scout bot (8 parts)
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.38), armorDark);
    pelvis.position.y = 0.82;
    pelvis.castShadow = true;

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.62, 6), armorLight);
    torso.position.y = 1.2;
    torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.42), armorDark);
    head.position.y = 1.66;
    head.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.12), coreMaterial);
    visor.position.set(0, 1.66, 0.2);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.38, 6), trimMat);
    antenna.position.set(0.14, 1.96, -0.08);

    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.2, 0.78, 0);
    const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), armorDark);
    lThigh.position.y = -0.36;
    const lFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.34), armorLight);
    lFoot.position.set(0, -0.73, 0.06);
    leftLegGroup.add(lThigh, lFoot);

    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.2, 0.78, 0);
    const rThigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.16), armorDark);
    rThigh.position.y = -0.36;
    const rFoot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.34), armorLight);
    rFoot.position.set(0, -0.73, 0.06);
    rightLegGroup.add(rThigh, rFoot);

    const blaster = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.56, 8), telegraphMaterial);
    blaster.rotation.x = Math.PI / 2;
    blaster.position.set(0.36, 1.24, 0.28);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.48), trimMat);
    stripe.position.set(0, 1.38, 0);

    muzzlePoint.position.set(0.36, 1.24, 0.58);
    group.add(pelvis, torso, head, visor, antenna, leftLegGroup, rightLegGroup, blaster, stripe, muzzlePoint);

    tagHitbox(torso, false);
    tagHitbox(pelvis, false);
    tagHitbox(head, true);
    tagHitbox(visor, true);
    hitMeshes.push(torso, pelvis, head, visor, blaster);

    leftLeg = leftLegGroup;
    rightLeg = rightLegGroup;
    hpBarHeight = 2.35;
  } else if (type === 'assault') {
    // Heavy armored assault walker (10 parts)
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.28, 0.56), armorDark);
    pelvis.position.y = 0.96;
    pelvis.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.86, 0.74), armorLight);
    torso.position.y = 1.48;
    torso.castShadow = true;

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), coreMaterial);
    core.position.set(0, 1.5, 0.39);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.48), armorDark);
    head.position.y = 2.08;
    head.castShadow = true;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.1), trimMat);
    visor.position.set(0, 2.09, 0.25);

    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.54), armorDark);
    shoulderL.position.set(-0.7, 1.76, 0);
    const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.54), armorDark);
    shoulderR.position.set(0.7, 1.76, 0);

    const lArmGroup = new THREE.Group();
    lArmGroup.position.set(-0.7, 1.55, 0);
    const lGun = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.92, 8), armorDark);
    lGun.rotation.x = Math.PI / 2;
    lGun.position.set(0, -0.1, 0.38);
    const lTip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), telegraphMaterial);
    lTip.rotation.x = Math.PI / 2;
    lTip.position.set(0, -0.1, 0.84);
    lArmGroup.add(lGun, lTip);

    const rArmGroup = new THREE.Group();
    rArmGroup.position.set(0.7, 1.55, 0);
    const rGun = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.92, 8), armorDark);
    rGun.rotation.x = Math.PI / 2;
    rGun.position.set(0, -0.1, 0.38);
    const rTip = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), telegraphMaterial);
    rTip.rotation.x = Math.PI / 2;
    rTip.position.set(0, -0.1, 0.84);
    rArmGroup.add(rGun, rTip);

    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.3, 0.92, 0);
    const ll = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 0.28), armorDark);
    ll.position.y = -0.41;
    const lf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.48), armorLight);
    lf.position.set(0, -0.84, 0.08);
    leftLegGroup.add(ll, lf);

    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.3, 0.92, 0);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 0.28), armorDark);
    rl.position.y = -0.41;
    const rf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.48), armorLight);
    rf.position.set(0, -0.84, 0.08);
    rightLegGroup.add(rl, rf);

    muzzlePoint.position.set(0, 1.45, 0.88);
    group.add(
      pelvis,
      torso,
      core,
      head,
      visor,
      shoulderL,
      shoulderR,
      lArmGroup,
      rArmGroup,
      leftLegGroup,
      rightLegGroup,
      muzzlePoint,
    );

    tagHitbox(torso, false);
    tagHitbox(pelvis, false);
    tagHitbox(head, true);
    tagHitbox(core, true);
    tagHitbox(shoulderL, false);
    tagHitbox(shoulderR, false);
    hitMeshes.push(torso, pelvis, head, core, shoulderL, shoulderR);

    leftLeg = leftLegGroup;
    rightLeg = rightLegGroup;
    leftArm = lArmGroup;
    rightArm = rArmGroup;
    hpBarHeight = 2.7;
  } else if (type === 'drone') {
    // Hovering aerial recon drone (8 parts)
    baseY = 2.5;
    shadow.position.y = -baseY + 0.025;

    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), armorLight);
    hub.scale.set(1.15, 0.72, 1.15);
    hub.castShadow = true;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 12), coreMaterial);
    eye.position.set(0, -0.02, 0.36);

    const spinRing = new THREE.Group();
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.065, 8, 24), armorDark);
    outerRing.rotation.x = Math.PI / 2;
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 6, 24), trimMat);
    glowRing.rotation.x = Math.PI / 2;
    spinRing.add(outerRing, glowRing);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.45), armorLight);
      fin.position.set(Math.sin(a) * 0.65, 0.05, Math.cos(a) * 0.65);
      fin.rotation.y = a;
      spinRing.add(fin);
    }

    const podL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), telegraphMaterial);
    podL.rotation.x = Math.PI / 2;
    podL.position.set(-0.36, -0.22, 0.25);

    const podR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 8), telegraphMaterial);
    podR.rotation.x = Math.PI / 2;
    podR.position.set(0.36, -0.22, 0.25);

    muzzlePoint.position.set(0, -0.22, 0.48);
    group.add(hub, eye, spinRing, podL, podR, muzzlePoint);

    tagHitbox(hub, false);
    tagHitbox(eye, true);
    tagHitbox(outerRing, false);
    hitMeshes.push(hub, eye, outerRing);

    spinner = spinRing;
    hpBarHeight = 0.95;
  } else {
    // Boss Mech dreadnought (12+ parts)
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.5, 1.15), armorDark);
    pelvis.position.y = 1.65;
    pelvis.castShadow = true;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.85, 1.55), armorLight);
    torso.position.y = 2.75;
    torso.castShadow = true;

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.15, 0.3), armorDark);
    chestPlate.position.set(0, 2.75, 0.8);

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 2), coreMaterial);
    core.position.set(0, 2.75, 0.96);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.95), armorDark);
    head.position.y = 3.92;
    head.castShadow = true;

    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.65), trimMat);
    crest.position.set(0, 4.35, 0);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.14), coreMaterial);
    visor.position.set(0, 3.92, 0.48);

    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 1.25), armorDark);
    shoulderL.position.set(-1.55, 3.2, 0);
    const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.92, 1.25), armorDark);
    shoulderR.position.set(1.55, 3.2, 0);

    const lStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.3), trimMat);
    lStripe.position.set(-1.55, 3.62, 0);
    const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 1.3), trimMat);
    rStripe.position.set(1.55, 3.62, 0);

    const lArmGroup = new THREE.Group();
    lArmGroup.position.set(-1.62, 2.65, 0);
    const lBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.85, 10), armorDark);
    lBarrel.rotation.x = Math.PI / 2;
    lBarrel.position.set(0, -0.15, 0.72);
    const lTip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10), telegraphMaterial);
    lTip.rotation.x = Math.PI / 2;
    lTip.position.set(0, -0.15, 1.66);
    lArmGroup.add(lBarrel, lTip);

    const rArmGroup = new THREE.Group();
    rArmGroup.position.set(1.62, 2.65, 0);
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.85, 10), armorDark);
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, -0.15, 0.72);
    const rTip = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10), telegraphMaterial);
    rTip.rotation.x = Math.PI / 2;
    rTip.position.set(0, -0.15, 1.66);
    rArmGroup.add(rBarrel, rTip);

    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.68, 1.55, 0);
    const ll = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.65), armorDark);
    ll.position.y = -0.68;
    const lf = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 1.05), armorLight);
    lf.position.set(0, -1.42, 0.16);
    leftLegGroup.add(ll, lf);

    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.68, 1.55, 0);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.65), armorDark);
    rl.position.y = -0.68;
    const rf = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 1.05), armorLight);
    rf.position.set(0, -1.42, 0.16);
    rightLegGroup.add(rl, rf);

    shieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.65, 1),
      new THREE.MeshBasicMaterial({
        color: 0x00d4ff,
        wireframe: true,
        transparent: true,
        opacity: 0.42,
      }),
    );
    shieldMesh.position.y = 2.45;
    shieldMesh.visible = false;

    muzzlePoint.position.set(0, 2.5, 1.65);
    group.add(
      pelvis,
      torso,
      chestPlate,
      core,
      head,
      crest,
      visor,
      shoulderL,
      shoulderR,
      lStripe,
      rStripe,
      lArmGroup,
      rArmGroup,
      leftLegGroup,
      rightLegGroup,
      shieldMesh,
      muzzlePoint,
    );

    tagHitbox(torso, false);
    tagHitbox(pelvis, false);
    tagHitbox(chestPlate, false);
    tagHitbox(head, true);
    tagHitbox(core, true);
    tagHitbox(visor, true);
    tagHitbox(shoulderL, false);
    tagHitbox(shoulderR, false);
    hitMeshes.push(torso, pelvis, chestPlate, head, core, visor, shoulderL, shoulderR);

    leftLeg = leftLegGroup;
    rightLeg = rightLegGroup;
    leftArm = lArmGroup;
    rightArm = rArmGroup;
    hpBarHeight = 5.1;
  }

  const bar = makeHpBar(type === 'boss' ? 2.4 : 1.15, hpBarHeight);
  group.add(bar.holder);

  return {
    group,
    hitMeshes,
    bodyMaterials,
    coreMaterial,
    telegraphMaterial,
    shieldMesh,
    spinner,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    muzzlePoint,
    hpBarBg: bar.bg,
    hpBarFill: bar.fill,
    baseY,
  };
}

export function createWeaponViewModel(weaponId: WeaponId): WeaponViewBundle {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1e2736,
    metalness: 0.85,
    roughness: 0.28,
  });
  const matteMat = new THREE.MeshStandardMaterial({
    color: 0x0f1624,
    metalness: 0.35,
    roughness: 0.65,
  });

  const colorMap: Record<WeaponId, number> = {
    laser: 0x00d4ff,
    plasma: 0xa855f7,
    electric: 0xfacc15,
    sniper: 0xff2e54,
  };
  const accentColor = colorMap[weaponId];
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.5,
    metalness: 0.3,
    roughness: 0.2,
  });

  let muzzleLocal = new THREE.Vector3(0, 0.04, -0.78);

  if (weaponId === 'laser') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), metalMat);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), matteMat);
    grip.position.set(0, -0.14, 0.16);
    grip.rotation.x = 0.24;
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.42), accentMat);
    railTop.position.set(0, 0.085, -0.05);
    const barrelL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.32), metalMat);
    barrelL.position.set(-0.045, 0.02, -0.38);
    const barrelR = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.32), metalMat);
    barrelR.position.set(0.045, 0.02, -0.38);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.34), accentMat);
    core.position.set(0, 0.02, -0.36);
    const sight = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 16), accentMat);
    sight.position.set(0, 0.135, 0.08);
    group.add(body, grip, railTop, barrelL, barrelR, core, sight);
    muzzleLocal = new THREE.Vector3(0, 0.02, -0.58);
  } else if (weaponId === 'plasma') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.52, 8), metalMat);
    body.rotation.x = Math.PI / 2;
    const chamber = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), accentMat);
    chamber.position.set(0, 0.04, -0.06);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.38), matteMat);
    hood.position.set(0, 0.11, -0.14);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.18, 12), metalMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.02, -0.36);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.015, 8, 16), accentMat);
    ring.position.set(0, 0.02, -0.44);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.11), matteMat);
    grip.position.set(0, -0.15, 0.14);
    grip.rotation.x = 0.22;
    group.add(body, chamber, hood, muzzle, ring, grip);
    muzzleLocal = new THREE.Vector3(0, 0.02, -0.48);
  } else if (weaponId === 'electric') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.5), metalMat);
    const prongL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.44, 6), metalMat);
    prongL.rotation.x = Math.PI / 2;
    prongL.position.set(-0.055, 0.03, -0.36);
    const prongR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.44, 6), metalMat);
    prongR.rotation.x = Math.PI / 2;
    prongR.position.set(0.055, 0.03, -0.36);
    const coil1 = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 16), accentMat);
    coil1.position.set(0, 0.03, -0.26);
    const coil2 = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.011, 6, 16), accentMat);
    coil2.position.set(0, 0.03, -0.39);
    const coil3 = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.01, 6, 16), accentMat);
    coil3.position.set(0, 0.03, -0.5);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.18), matteMat);
    pack.position.set(0, -0.05, 0.12);
    group.add(body, prongL, prongR, coil1, coil2, coil3, pack);
    muzzleLocal = new THREE.Vector3(0, 0.03, -0.58);
  } else {
    // Sniper Laser
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.68), metalMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.72, 8), matteMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.58);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.018, 0.65), accentMat);
    rail.position.set(0, 0.075, -0.52);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.34, 12), metalMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.135, -0.02);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), accentMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.135, -0.19);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.11), matteMat);
    grip.position.set(0, -0.14, 0.18);
    grip.rotation.x = 0.25;
    group.add(body, barrel, rail, scope, lens, grip);
    muzzleLocal = new THREE.Vector3(0, 0.03, -0.96);
  }

  const flashMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.12, 0),
    new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.9 }),
  );
  flashMesh.position.copy(muzzleLocal);
  flashMesh.visible = false;
  group.add(flashMesh);

  return { group, muzzleLocal, flashMesh, accentMat };
}

export function buildArenaProps(arenaId: ArenaId): THREE.Group {
  const props = new THREE.Group();

  const coverMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'garden' ? 0x26352e : arenaId === 'yard' ? 0x2c2b3b : 0x1a263b,
    metalness: arenaId === 'garden' ? 0.15 : 0.6,
    roughness: arenaId === 'garden' ? 0.85 : 0.45,
  });
  const trimColor = arenaId === 'yard' ? 0xff2e54 : 0x00d4ff;
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    emissive: trimColor,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });

  if (arenaId === 'room') {
    // Indoor tactical pillars & light arches forming a sci-fi room perimeter
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0e1a2e, metalness: 0.4, roughness: 0.65 });
    const radius = 26;
    const pillars = 12;
    for (let i = 0; i < pillars; i++) {
      const angle = (i / pillars) * Math.PI * 2;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.5, 1.4), wallMat);
      pillar.position.set(x, 4.25, z);
      pillar.lookAt(0, 4.25, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;

      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 7.6, 0.14), trimMat);
      strip.position.set(Math.sin(angle) * (radius - 0.72), 4.0, Math.cos(angle) * (radius - 0.72));
      props.add(pillar, strip);
    }

    // Perimeter low rail walls
    const railRing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.12, 8, 48), trimMat);
    railRing.rotation.x = Math.PI / 2;
    railRing.position.y = 0.25;
    props.add(railRing);

    // Tactical low cover barricades
    const coverAngles = [0.4, 1.35, 2.35, 3.6, 4.7, 5.6];
    coverAngles.forEach((a, idx) => {
      const r = idx % 2 === 0 ? 11.5 : 15;
      const block = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.7), coverMat);
      block.position.set(Math.sin(a) * r, 0.525, Math.cos(a) * r);
      block.lookAt(0, 0.525, 0);
      block.castShadow = true;
      block.receiveShadow = true;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.74), trimMat);
      cap.position.set(Math.sin(a) * r, 1.08, Math.cos(a) * r);
      cap.lookAt(0, 1.08, 0);
      props.add(block, cap);
    });
  } else if (arenaId === 'garden') {
    // Night garden: stylized low-poly trees, glowing pathway bollards, rock clusters
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92, metalness: 0.05 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x174434, roughness: 0.85, metalness: 0.05 });
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffc857, emissiveIntensity: 1.4 });

    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2 + (i % 2) * 0.08;
      const dist = 20 + (i % 3) * 5.5;
      const tree = new THREE.Group();
      tree.position.set(Math.sin(angle) * dist, 0, Math.cos(angle) * dist);
      const scale = 0.85 + (i % 4) * 0.16;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), trunkMat);
      trunk.position.y = 1.1;
      const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.9, 7), leafMat);
      crown1.position.y = 3.1;
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.2, 7), leafMat);
      crown2.position.y = 4.6;
      tree.add(trunk, crown1, crown2);
      tree.scale.setScalar(scale);
      props.add(tree);
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = 13.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.5, 6), coverMat);
      post.position.set(Math.sin(a) * r, 0.75, Math.cos(a) * r);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lampGlow);
      lantern.position.set(Math.sin(a) * r, 1.58, Math.cos(a) * r);
      props.add(post, lantern);
    }
  } else {
    // Open industrial sector: containers, beacons, angled barriers
    const containerMat = new THREE.MeshStandardMaterial({ color: 0x24263b, metalness: 0.55, roughness: 0.5 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const r = 21 + (i % 2) * 3.5;
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.6, 2.4), containerMat);
      box.position.set(Math.sin(a) * r, 1.3, Math.cos(a) * r);
      box.lookAt(0, 1.3, 0);
      box.castShadow = true;
      box.receiveShadow = true;

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.54, 0.18, 2.44), trimMat);
      stripe.position.set(Math.sin(a) * r, 2.35, Math.cos(a) * r);
      stripe.lookAt(0, 2.35, 0);
      props.add(box, stripe);
    }

    // Tall warning beacons
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = 27;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 9, 6), coverMat);
      mast.position.set(Math.sin(a) * r, 4.5, Math.cos(a) * r);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), trimMat);
      bulb.position.set(Math.sin(a) * r, 9.1, Math.cos(a) * r);
      props.add(mast, bulb);
    }
  }

  return props;
}
