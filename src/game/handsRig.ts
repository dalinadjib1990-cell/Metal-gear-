import * as THREE from 'three';

/**
 * First-person gloved hands that hold the realistic weapons and play a full reload:
 * magazine release -> pull out (old magazine drops) -> fetch new one -> insert -> charge,
 * shotgun shell-by-shell loading + pump, bolt-action cycling and revolver speed-loading.
 *
 * Everything lives in the weapon pivot's local space (x right, y up, -z = barrel direction),
 * so the hands inherit all recoil / sway / switch animation of the weapon for free.
 */

export type HandsStyle = 'pistol' | 'revolver' | 'smg' | 'rifle' | 'bullpup' | 'shotgun' | 'sniper';
export type HandsEvent = 'dropMag' | 'ejectCasings';

type Pose = [number, number, number, number, number, number]; // weapon offset: px, py, pz, rx, ry, rz
type Prop = 'mag' | 'shell' | 'loader' | null;

interface Key {
  t: number;
  l: string; // left-hand anchor
  r: string; // right-hand anchor
  w: string; // weapon pose name
  prop?: Prop;
  ev?: HandsEvent;
}

const POSES: Record<string, Pose> = {
  n: [0, 0, 0, 0, 0, 0],
  mag: [-0.03, 0.07, 0.03, 0.18, 0.1, -0.42],
  slap: [-0.03, 0.07, 0.045, 0.2, 0.1, -0.4],
  rack: [0, 0.03, 0.012, 0.1, 0, -0.1],
  revOut: [-0.05, 0.07, 0.03, 0.08, 0.15, -0.5],
  revUp: [-0.03, 0.09, 0.03, 0.75, 0.1, -0.35],
  sgLoad: [-0.02, 0.08, 0.04, 0.35, 0.05, -0.55],
  sgPump: [0, 0.02, 0.01, 0.05, 0, 0],
  bolt: [0.02, 0.03, 0.01, 0.05, -0.05, 0.12],
};

const MAG_KEYS: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.1, l: 'fore', r: 'grip', w: 'mag' },
  { t: 0.2, l: 'magwell', r: 'grip', w: 'mag' },
  { t: 0.3, l: 'magDown', r: 'grip', w: 'mag', ev: 'dropMag' },
  { t: 0.38, l: 'pouch', r: 'grip', w: 'mag' },
  { t: 0.45, l: 'pouchHi', r: 'grip', w: 'mag', prop: 'mag' },
  { t: 0.52, l: 'magwell', r: 'grip', w: 'mag', prop: 'mag' },
  { t: 0.58, l: 'magwell', r: 'grip', w: 'slap', prop: null },
  { t: 0.68, l: 'magwell', r: 'grip', w: 'mag' },
  { t: 0.74, l: 'charge', r: 'grip', w: 'rack' },
  { t: 0.8, l: 'chargePull', r: 'grip', w: 'rack' },
  { t: 0.86, l: 'charge', r: 'grip', w: 'rack' },
  { t: 0.93, l: 'fore', r: 'grip', w: 'n' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];

const SHELL_KEYS: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.04, l: 'ammo', r: 'grip', w: 'sgLoad', prop: 'shell' },
  { t: 0.14, l: 'port', r: 'grip', w: 'sgLoad', prop: null },
  { t: 0.2, l: 'ammo', r: 'grip', w: 'sgLoad', prop: 'shell' },
  { t: 0.3, l: 'port', r: 'grip', w: 'sgLoad', prop: null },
  { t: 0.36, l: 'ammo', r: 'grip', w: 'sgLoad', prop: 'shell' },
  { t: 0.46, l: 'port', r: 'grip', w: 'sgLoad', prop: null },
  { t: 0.56, l: 'port', r: 'grip', w: 'sgLoad' },
  { t: 0.62, l: 'fore', r: 'grip', w: 'sgPump' },
  { t: 0.72, l: 'pumpBack', r: 'grip', w: 'sgPump' },
  { t: 0.84, l: 'fore', r: 'grip', w: 'sgPump' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];

const BOLT_KEYS: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.08, l: 'fore', r: 'grip', w: 'bolt' },
  { t: 0.12, l: 'fore', r: 'bolt', w: 'bolt' },
  { t: 0.2, l: 'fore', r: 'boltUp', w: 'bolt' },
  { t: 0.28, l: 'fore', r: 'boltBack', w: 'bolt' },
  { t: 0.36, l: 'pouch', r: 'boltBack', w: 'mag' },
  { t: 0.44, l: 'pouchHi', r: 'boltBack', w: 'mag', prop: 'mag' },
  { t: 0.5, l: 'magwell', r: 'boltBack', w: 'mag', prop: 'mag' },
  { t: 0.56, l: 'magwell', r: 'boltBack', w: 'slap', prop: null },
  { t: 0.64, l: 'fore', r: 'boltBack', w: 'bolt' },
  { t: 0.7, l: 'fore', r: 'boltFwdUp', w: 'bolt' },
  { t: 0.78, l: 'fore', r: 'bolt', w: 'bolt' },
  { t: 0.88, l: 'fore', r: 'grip', w: 'n' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];

const REVOLVER_KEYS: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.08, l: 'cyl', r: 'grip', w: 'revOut' },
  { t: 0.2, l: 'cylOut', r: 'grip', w: 'revOut' },
  { t: 0.34, l: 'cylOut', r: 'grip', w: 'revUp', ev: 'ejectCasings' },
  { t: 0.5, l: 'cylOut', r: 'grip', w: 'revOut' },
  { t: 0.56, l: 'pouch', r: 'grip', w: 'revOut' },
  { t: 0.62, l: 'pouchHi', r: 'grip', w: 'revOut', prop: 'loader' },
  { t: 0.72, l: 'cyl', r: 'grip', w: 'revOut', prop: 'loader' },
  { t: 0.76, l: 'cylOut', r: 'grip', w: 'revOut', prop: 'loader' },
  { t: 0.8, l: 'cyl', r: 'grip', w: 'revOut', prop: null },
  { t: 0.9, l: 'fore', r: 'grip', w: 'n' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];

// Short animations between shots (pump-action and bolt-action)
const PUMP_CYCLE: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.25, l: 'fore', r: 'grip', w: 'sgPump' },
  { t: 0.5, l: 'pumpBack', r: 'grip', w: 'sgPump' },
  { t: 0.8, l: 'fore', r: 'grip', w: 'sgPump' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];
const BOLT_CYCLE: Key[] = [
  { t: 0.0, l: 'fore', r: 'grip', w: 'n' },
  { t: 0.15, l: 'fore', r: 'bolt', w: 'bolt' },
  { t: 0.3, l: 'fore', r: 'boltUp', w: 'bolt' },
  { t: 0.5, l: 'fore', r: 'boltBack', w: 'bolt' },
  { t: 0.7, l: 'fore', r: 'boltFwdUp', w: 'bolt' },
  { t: 0.85, l: 'fore', r: 'bolt', w: 'bolt' },
  { t: 1.0, l: 'fore', r: 'grip', w: 'n' },
];

const smooth = (u: number) => u * u * (3 - 2 * u);
const NO_EVENTS: HandsEvent[] = [];

export class HandsRig {
  public readonly group = new THREE.Group();
  /** Weapon offset requested by the current animation (added to the pivot by the engine). */
  public readonly pose = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };
  public active = false;
  public style: HandsStyle = 'pistol';

  private readonly leftHand: THREE.Group;
  private readonly rightHand: THREE.Group;
  private readonly props: Record<'mag' | 'shell' | 'loader', THREE.Object3D>;
  private anchors = new Map<string, THREE.Vector3>();
  private keys: Key[] = MAG_KEYS;
  private cycleKeys: Key[] | null = null;
  private cycleT = 1;
  private prevP = -1;
  private time = 0;
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly mats: THREE.Material[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];

  constructor() {
    const glove = this.track(new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.82, metalness: 0.08 }));
    const plate = this.track(new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.5, metalness: 0.45 }));
    const sleeve = this.track(new THREE.MeshStandardMaterial({ color: 0x3b4533, roughness: 0.95, metalness: 0 }));
    const cuff = this.track(new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.8, metalness: 0.1 }));

    this.leftHand = this.buildHand(-1, glove, plate, sleeve, cuff);
    this.rightHand = this.buildHand(1, glove, plate, sleeve, cuff);
    this.group.add(this.leftHand, this.rightHand);

    const magMat = this.track(new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.55, metalness: 0.6 }));
    const redMat = this.track(new THREE.MeshStandardMaterial({ color: 0xa8281f, roughness: 0.6, metalness: 0.1 }));
    const brassMat = this.track(new THREE.MeshStandardMaterial({ color: 0xc9983f, roughness: 0.35, metalness: 0.85 }));
    const steelMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.3, metalness: 0.9 }));

    const mag = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.03, 0.1, 0.055)), magMat);
    mag.position.set(0, 0.07, 0);

    const shell = new THREE.Group();
    const shellBody = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8)), redMat);
    const shellBase = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.0125, 0.0125, 0.018, 8)), brassMat);
    shellBase.position.y = -0.032;
    shell.add(shellBody, shellBase);
    shell.position.set(0, 0.05, 0);

    const loader = new THREE.Mesh(this.trackG(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 10)), steelMat);
    loader.position.set(0, 0.05, 0);

    mag.visible = shell.visible = loader.visible = false;
    this.leftHand.add(mag, shell, loader);
    this.props = { mag, shell, loader };

    this.group.visible = false;
  }

  private track<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private trackG<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private buildHand(
    side: 1 | -1,
    glove: THREE.Material,
    plate: THREE.Material,
    sleeve: THREE.Material,
    cuff: THREE.Material,
  ): THREE.Group {
    const g = new THREE.Group();

    // fist wrapped around a grip
    const fist = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.066, 0.05, 0.08)), glove);
    g.add(fist);
    const back = new THREE.Mesh(this.trackG(new THREE.BoxGeometry(0.058, 0.014, 0.05)), plate);
    back.position.set(0, 0.028, 0.004);
    g.add(back);

    // four knuckles
    const knuckleGeo = this.trackG(new THREE.SphereGeometry(0.0115, 8, 6));
    for (let i = 0; i < 4; i++) {
      const k = new THREE.Mesh(knuckleGeo, glove);
      k.position.set(0, 0.022, -0.036 + i * 0.019);
      g.add(k);
    }

    // thumb along the weapon
    const thumb = new THREE.Mesh(this.trackG(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8)), glove);
    thumb.rotation.x = Math.PI / 2;
    thumb.position.set(-side * 0.034, 0.018, -0.045);
    g.add(thumb);

    // wrist cuff + forearm sleeve running back toward the player
    const arm = new THREE.Group();
    const dir = side === 1 ? new THREE.Vector3(0.28, -0.45, 0.85) : new THREE.Vector3(-0.4, -0.45, 0.8);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
    const cuffMesh = new THREE.Mesh(this.trackG(this.cylZ(0.037, 0.04, 0.06)), cuff);
    cuffMesh.position.z = 0.05;
    const sleeveMesh = new THREE.Mesh(this.trackG(this.cylZ(0.04, 0.05, 0.4)), sleeve);
    sleeveMesh.position.z = 0.28;
    arm.add(cuffMesh, sleeveMesh);
    g.add(arm);

    return g;
  }

  private cylZ(r1: number, r2: number, len: number): THREE.CylinderGeometry {
    const geo = new THREE.CylinderGeometry(r1, r2, len, 10);
    geo.rotateX(Math.PI / 2);
    return geo;
  }

  /** Set up the hands for a weapon of length `L` (metres in the weapon pivot space). */
  public configure(style: HandsStyle, L: number): void {
    this.style = style;
    this.active = true;
    this.group.visible = true;
    this.cycleKeys = null;
    this.cycleT = 1;
    this.prevP = -1;

    const A = (x: number, y: number, z: number) => new THREE.Vector3(x * L, y * L, z * L);
    const a = new Map<string, THREE.Vector3>();
    const set = (n: string, v: THREE.Vector3) => a.set(n, v);

    // shared off-weapon points (metres)
    set('pouch', new THREE.Vector3(-0.15, -0.27, 0.08));
    set('pouchHi', new THREE.Vector3(-0.1, -0.13, 0.05));
    set('ammo', new THREE.Vector3(-0.14, -0.25, 0.07));

    switch (style) {
      case 'pistol':
        set('grip', A(0, -0.13, 0.2));
        set('fore', A(-0.06, -0.15, 0.13));
        set('magwell', A(0, -0.3, 0.2));
        set('charge', A(0, 0.04, 0.12));
        set('chargePull', A(0, 0.04, 0.22));
        this.keys = MAG_KEYS;
        break;
      case 'revolver':
        set('grip', A(0, -0.13, 0.2));
        set('fore', A(-0.06, -0.15, 0.13));
        set('cyl', A(-0.03, -0.04, 0.0));
        set('cylOut', A(-0.12, -0.06, -0.02));
        this.keys = REVOLVER_KEYS;
        break;
      case 'smg':
        set('grip', A(0, -0.12, 0.2));
        set('fore', A(0, -0.09, -0.2));
        set('magwell', A(0, -0.22, -0.02));
        set('charge', A(0, 0.06, 0.12));
        set('chargePull', A(0, 0.06, 0.2));
        this.keys = MAG_KEYS;
        break;
      case 'bullpup':
        set('grip', A(0, -0.1, 0.0));
        set('fore', A(0, -0.07, -0.25));
        set('magwell', A(0, -0.17, 0.2));
        set('charge', A(0, 0.09, -0.1));
        set('chargePull', A(0, 0.09, 0.0));
        this.keys = MAG_KEYS;
        break;
      case 'shotgun':
        set('grip', A(0, -0.1, 0.18));
        set('fore', A(0, -0.07, -0.2));
        set('pumpBack', A(0, -0.07, -0.1));
        set('port', A(0, -0.08, 0.04));
        this.keys = SHELL_KEYS;
        this.cycleKeys = null;
        break;
      case 'sniper': {
        set('grip', A(0, -0.09, 0.17));
        set('fore', A(0, -0.07, -0.15));
        set('magwell', A(0, -0.15, 0.02));
        const bolt = A(0, 0.0, 0.07);
        bolt.x = 0.055 * Math.max(0.6, L);
        set('bolt', bolt);
        set('boltUp', bolt.clone().add(new THREE.Vector3(0.01, 0.035, 0)));
        set('boltBack', bolt.clone().add(new THREE.Vector3(0.01, 0.035, 0.09 * Math.max(0.6, L))));
        set('boltFwdUp', bolt.clone().add(new THREE.Vector3(0.01, 0.035, 0)));
        this.keys = BOLT_KEYS;
        break;
      }
      default: // assault rifle
        set('grip', A(0, -0.11, 0.16));
        set('fore', A(0, -0.07, -0.2));
        set('magwell', A(0, -0.2, 0.02));
        set('charge', A(0, 0.08, 0.06));
        set('chargePull', A(0, 0.08, 0.14));
        this.keys = MAG_KEYS;
    }
    // derived points
    const mw = a.get('magwell');
    if (mw) a.set('magDown', mw.clone().add(new THREE.Vector3(0, -0.14, 0.01)));
    this.anchors = a;

    const s = THREE.MathUtils.clamp(L / 0.62, 0.78, 1.2);
    this.leftHand.scale.setScalar(s);
    this.rightHand.scale.setScalar(s);
    this.snapToRest();
  }

  public disable(): void {
    this.active = false;
    this.group.visible = false;
    this.pose.px = this.pose.py = this.pose.pz = this.pose.rx = this.pose.ry = this.pose.rz = 0;
  }

  /** Start the short between-shot animation (shotgun pump / sniper bolt). */
  public triggerCycle(): void {
    if (!this.active) return;
    if (this.style === 'shotgun') {
      this.cycleKeys = PUMP_CYCLE;
      this.cycleT = 0;
    } else if (this.style === 'sniper') {
      this.cycleKeys = BOLT_CYCLE;
      this.cycleT = 0;
    }
  }

  private snapToRest(): void {
    const fore = this.anchors.get('fore');
    const grip = this.anchors.get('grip');
    if (fore) this.leftHand.position.copy(fore);
    if (grip) this.rightHand.position.copy(grip);
  }

  private sample(keys: Key[], p: number): { prop: Prop } {
    let i = 0;
    while (i < keys.length - 2 && p > keys[i + 1].t) i++;
    const k0 = keys[i];
    const k1 = keys[i + 1];
    const span = Math.max(0.0001, k1.t - k0.t);
    const u = smooth(THREE.MathUtils.clamp((p - k0.t) / span, 0, 1));

    const l0 = this.anchors.get(k0.l);
    const l1 = this.anchors.get(k1.l);
    const r0 = this.anchors.get(k0.r);
    const r1 = this.anchors.get(k1.r);
    if (l0 && l1) this.leftHand.position.copy(this.tmpA.copy(l0).lerp(l1, u));
    if (r0 && r1) this.rightHand.position.copy(this.tmpB.copy(r0).lerp(r1, u));

    const w0 = POSES[k0.w] ?? POSES.n;
    const w1 = POSES[k1.w] ?? POSES.n;
    this.pose.px = w0[0] + (w1[0] - w0[0]) * u;
    this.pose.py = w0[1] + (w1[1] - w0[1]) * u;
    this.pose.pz = w0[2] + (w1[2] - w0[2]) * u;
    this.pose.rx = w0[3] + (w1[3] - w0[3]) * u;
    this.pose.ry = w0[4] + (w1[4] - w0[4]) * u;
    this.pose.rz = w0[5] + (w1[5] - w0[5]) * u;
    return { prop: k0.prop ?? null };
  }

  private setProp(prop: Prop): void {
    this.props.mag.visible = prop === 'mag';
    this.props.shell.visible = prop === 'shell';
    this.props.loader.visible = prop === 'loader';
  }

  /** Where the left hand is right now, in weapon-pivot space (used to spawn the dropped magazine). */
  public leftHandLocal(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.leftHand.position);
  }

  /**
   * @param reloadP reload progress 0..1, or a negative number when not reloading
   * @returns animation events that happened during this step
   */
  public update(dt: number, reloadP: number): HandsEvent[] {
    if (!this.active) return NO_EVENTS;
    this.time += dt;
    let events = NO_EVENTS;

    if (reloadP >= 0) {
      this.cycleT = 1;
      const p = Math.min(1, reloadP);
      const res = this.sample(this.keys, p);
      this.setProp(res.prop);
      for (const k of this.keys) {
        if (k.ev && this.prevP < k.t && p >= k.t) {
          if (events === NO_EVENTS) events = [];
          events.push(k.ev);
        }
      }
      this.prevP = p;
    } else {
      this.prevP = -1;
      this.setProp(null);
      if (this.cycleKeys && this.cycleT < 1) {
        this.cycleT = Math.min(1, this.cycleT + dt / (this.style === 'sniper' ? 0.7 : 0.5));
        this.sample(this.cycleKeys, this.cycleT);
        if (this.cycleT >= 1) this.cycleKeys = null;
      } else {
        // idle: hands rest on the weapon with a faint breathing tremor
        const fore = this.anchors.get('fore');
        const grip = this.anchors.get('grip');
        const tremor = Math.sin(this.time * 1.7) * 0.0015;
        if (fore) this.leftHand.position.set(fore.x, fore.y + tremor, fore.z);
        if (grip) this.rightHand.position.set(grip.x, grip.y - tremor, grip.z);
        this.pose.px = this.pose.py = this.pose.pz = this.pose.rx = this.pose.ry = this.pose.rz = 0;
      }
    }
    return events;
  }

  public dispose(): void {
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
  }
}
