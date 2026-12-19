import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENAS,
  CAMPAIGN_STAGES,
  computeWeaponStats,
  ENEMY_CONFIG,
  getDailyChallenge,
  WEAPONS,
} from '../data/gameData';
import { soundEngine } from '../audio/soundEngine';
import {
  ArenaId,
  EnemyType,
  FloatingPopup,
  GameMode,
  HudSnapshot,
  RadarBlip,
  WeaponId,
  WeaponUpgradeState,
} from '../types/game';
import { MpRoomState } from '../net/multiplayerClient';
import {
  buildArenaProps,
  createEnemyModel,
  createWeaponViewModel,
  EnemyMeshBundle,
  WeaponViewBundle,
} from './models';
import { createArenaFloorTexture } from './textures';

interface ActiveEnemy {
  id: number;
  type: EnemyType;
  bundle: EnemyMeshBundle;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  fireInterval: number;
  windupTime: number;
  fireCooldown: number;
  windupRemaining: number;
  stunRemaining: number;
  slowRemaining: number;
  hitFlashRemaining: number;
  dodgeCooldown: number;
  dodgeVel: THREE.Vector3;
  angle: number;
  radius: number;
  targetRadius: number;
  strafeDir: number;
  bobPhase: number;
  shieldTriggered: boolean;
  shieldRemaining: number;
  dead: boolean;
}

interface LaserBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface LightningArc {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface EnemyBolt {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  damage: number;
  life: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (summary: {
    victory: boolean;
    mode: GameMode;
    arenaId: ArenaId;
    stageId: number;
    score: number;
    waveReached: number;
    kills: number;
    bossKills: number;
    shotsFired: number;
    shotsHit: number;
    crits: number;
    maxCombo: number;
  }) => void;
  onCameraError: (message: string) => void;
  onMpFire?: (weaponId: WeaponId, end: [number, number, number]) => void;
  onMpHit?: (enemyId: number, damage: number, isCrit: boolean) => void;
  onMpEmp?: () => void;
  onMpHurt?: (hp: number) => void;
}

export interface StartMatchOptions {
  mode: GameMode;
  arenaId: ArenaId;
  stageId: number;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  upgrades: Record<WeaponId, WeaponUpgradeState>;
  sensitivity: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _centerNdc = new THREE.Vector2(0, 0);

export class LaserWarsEngine {
  private container: HTMLElement;
  private videoEl: HTMLVideoElement | null;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private weaponPivot: THREE.Group;
  private floorMesh: THREE.Mesh;
  private arenaProps: THREE.Group | null = null;
  private envTexture: THREE.Texture | null = null;
  private floorTexture: THREE.CanvasTexture | null = null;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private raycaster = new THREE.Raycaster();
  private rafId = 0;
  private isDisposed = false;
  private lastTime = 0;
  private hudEmitTimer = 0;

  // Shared effect pools
  private beams: LaserBeam[] = [];
  private arcs: LightningArc[] = [];
  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private enemyBolts: EnemyBolt[] = [];
  private particleGeo = new THREE.OctahedronGeometry(0.11, 0);
  private boltGeo = new THREE.SphereGeometry(0.22, 8, 8);
  private boltMat = new THREE.MeshBasicMaterial({ color: 0xff2e54 });

  // Showcase enemies on title screen
  private showcaseGroup = new THREE.Group();
  private showcaseActive = true;

  // Game state
  private phase: 'title' | 'playing' | 'paused' | 'ended' = 'title';
  private mode: GameMode = 'campaign';
  private arenaId: ArenaId = 'room';
  private stageId = 1;
  private totalWaves = 3;
  private wave = 1;
  private enemyMult = 1;
  private speedBoost = 1;
  private stageHasBoss = false;
  private waveSpawnQueue: EnemyType[] = [];
  private spawnTimer = 0;
  private waveDelayTimer = 0;

  private enemies: ActiveEnemy[] = [];
  private nextEnemyId = 1;

  // Player state
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private sensitivity = 1.0;
  private strafeOffset = 0;
  private strafeTarget = 0;
  private strafeInput = 0;

  private hp = 100;
  private maxHp = 100;
  private shield = 50;
  private maxShield = 50;
  private shieldRegenDelay = 0;
  private energy = 100;
  private maxEnergy = 100;
  private empCooldown = 0;

  private weaponId: WeaponId = 'laser';
  private unlockedWeapons: WeaponId[] = ['laser'];
  private upgrades: Record<WeaponId, WeaponUpgradeState> = {
    laser: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    plasma: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    electric: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    sniper: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
  };
  private weaponViews = new Map<WeaponId, WeaponViewBundle>();
  private currentWeaponView: WeaponViewBundle | null = null;
  private ammo = 20;
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private weaponRecoil = 0;
  private weaponBobTime = 0;

  // Stats & juice
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private kills = 0;
  private bossKills = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private crits = 0;
  private elapsedTime = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hitMarker: 'none' | 'hit' | 'crit' | 'kill' = 'none';
  private hitMarkerSeq = 0;
  private damageFlashSeq = 0;
  private empFlashSeq = 0;
  private waveBanner: string | null = null;
  private waveBannerSeq = 0;
  private popups: Array<FloatingPopup & { life: number }> = [];
  private nextPopupId = 1;
  private targetLockedType: EnemyType | null = null;
  private targetLockName: string | null = null;

  // Input state
  private heldKeys = new Set<string>();
  private isFiringHeld = false;
  private isDragging = false;
  private dragPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;
  private pointerLocked = false;
  private gyroActive = false;
  private gyroBaseAlpha: number | null = null;
  private gyroBaseBeta: number | null = null;

  // Camera AR state
  private cameraStream: MediaStream | null = null;
  private cameraActive = false;

  constructor(
    container: HTMLElement,
    videoEl: HTMLVideoElement | null,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.videoEl = videoEl;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.setClearColor(0x050912, 1);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();

    // Studio reflection map (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, width / height, 0.1, 180);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.65, 0);

    // Weapon viewmodel rig attached to camera
    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0.32, -0.28, -0.44);
    this.camera.add(this.weaponPivot);
    this.scene.add(this.camera);

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0x3b82f6, 0x0f172a, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xdbeeff, 1.9);
    this.keyLight.position.set(12, 24, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x00d4ff, 1.05);
    this.rimLight.position.set(-14, 10, -18);
    this.scene.add(this.rimLight);

    // Ground plane
    this.floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(46, 64),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.18,
      }),
    );
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Prebuild weapon views
    (['laser', 'plasma', 'electric', 'sniper'] as WeaponId[]).forEach((wid) => {
      const view = createWeaponViewModel(wid);
      view.group.visible = false;
      this.weaponPivot.add(view.group);
      this.weaponViews.set(wid, view);
    });
    this.equipWeaponVisual('laser');

    // Initial arena & title showcase
    this.applyArena('room');
    this.setupTitleShowcase();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private setupTitleShowcase(): void {
    this.clearShowcase();
    this.showcaseActive = true;
    this.weaponPivot.visible = false;

    const scout = createEnemyModel('scout');
    scout.group.position.set(-2.9, 0, -6.2);
    scout.group.rotation.y = 0.45;

    const assault = createEnemyModel('assault');
    assault.group.position.set(0.2, 0, -7.8);
    assault.group.rotation.y = -0.1;

    const drone = createEnemyModel('drone');
    drone.group.position.set(3.2, 2.7, -5.8);
    drone.group.rotation.y = -0.5;

    this.showcaseGroup.userData = { scout, assault, drone };
    this.showcaseGroup.add(scout.group, assault.group, drone.group);
    this.scene.add(this.showcaseGroup);
  }

  private clearShowcase(): void {
    this.showcaseActive = false;
    this.scene.remove(this.showcaseGroup);
    while (this.showcaseGroup.children.length > 0) {
      this.showcaseGroup.remove(this.showcaseGroup.children[0]);
    }
  }

  public applyArena(arenaId: ArenaId): void {
    this.arenaId = arenaId;
    const cfg = ARENAS[arenaId];

    if (this.floorTexture) {
      this.floorTexture.dispose();
    }
    this.floorTexture = createArenaFloorTexture(
      arenaId,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    floorMat.map = this.floorTexture;
    floorMat.needsUpdate = true;

    this.keyLight.color.setHex(cfg.keyLightColor);
    this.keyLight.intensity = cfg.keyLightIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.accentColor);

    if (this.arenaProps) {
      this.scene.remove(this.arenaProps);
      this.arenaProps = null;
    }
    this.arenaProps = buildArenaProps(arenaId);
    this.scene.add(this.arenaProps);

    this.syncCameraVisualMode();
  }

  private syncCameraVisualMode(): void {
    const cfg = ARENAS[this.arenaId];
    if (this.cameraActive) {
      // Transparent WebGL overlay over live rear camera feed
      this.renderer.setClearColor(0x000000, 0);
      this.scene.background = null;
      this.scene.fog = null;
      this.floorMesh.visible = false;
      if (this.arenaProps) this.arenaProps.visible = false;
    } else {
      this.renderer.setClearColor(cfg.fogColor, 1);
      this.scene.background = new THREE.Color(cfg.fogColor);
      this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
      this.floorMesh.visible = true;
      if (this.arenaProps) this.arenaProps.visible = true;
    }
  }

  public async setCameraEnabled(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      this.stopCamera();
      return false;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onCameraError('المتصفح لا يدعم الوصول للكاميرا الحقيقية؛ تم التبديل للساحة الافتراضية.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      this.cameraStream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play().catch(() => {});
      }
      this.cameraActive = true;
      this.syncCameraVisualMode();
      this.emitHud();
      return true;
    } catch {
      this.cameraActive = false;
      this.syncCameraVisualMode();
      this.callbacks.onCameraError('تعذر تشغيل الكاميرا (تحقق من الأذونات أو عدم وجود كاميرا). ستعمل اللعبة في الساحة ثلاثية الأبعاد.');
      this.emitHud();
      return false;
    }
  }

  private stopCamera(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.cameraActive = false;
    this.syncCameraVisualMode();
    this.emitHud();
  }

  public async setGyroEnabled(enabled: boolean): Promise<boolean> {
    if (!enabled) {
      this.gyroActive = false;
      this.gyroBaseAlpha = null;
      this.gyroBaseBeta = null;
      this.emitHud();
      return false;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          this.gyroActive = false;
          this.emitHud();
          return false;
        }
      } catch {
        this.gyroActive = false;
        this.emitHud();
        return false;
      }
    }
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.gyroActive = true;
    this.emitHud();
    return true;
  }

  public setSensitivity(val: number): void {
    this.sensitivity = THREE.MathUtils.clamp(val, 0.4, 2.2);
  }

  public startMatch(opts: StartMatchOptions): void {
    soundEngine.unlock();
    this.clearShowcase();
    this.clearCombatEntities();

    this.mode = opts.mode;
    this.stageId = opts.stageId;
    this.unlockedWeapons = opts.unlockedWeapons;
    this.upgrades = opts.upgrades;
    this.sensitivity = opts.sensitivity;
    this.weaponId = opts.weaponId;

    this.applyArena(opts.arenaId);

    if (opts.mode === 'campaign') {
      const stage = CAMPAIGN_STAGES.find((s) => s.id === opts.stageId) ?? CAMPAIGN_STAGES[0];
      this.totalWaves = stage.waves;
      this.enemyMult = stage.enemyMultiplier;
      this.speedBoost = 1;
      this.stageHasBoss = stage.hasBoss;
    } else if (opts.mode === 'daily') {
      const daily = getDailyChallenge();
      this.totalWaves = daily.waves;
      this.enemyMult = daily.enemyHpBoost;
      this.speedBoost = daily.enemySpeedBoost;
      this.stageHasBoss = false;
    } else if (opts.mode === 'multiplayer') {
      this.totalWaves = 4;
      this.enemyMult = 1;
      this.speedBoost = 1;
      this.stageHasBoss = true;
    } else {
      // Survival endless
      this.totalWaves = 999;
      this.enemyMult = 0.92;
      this.speedBoost = 1;
      this.stageHasBoss = false;
    }

    this.wave = 1;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.crits = 0;
    this.elapsedTime = 0;
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.shieldRegenDelay = 0;
    this.energy = this.maxEnergy;
    this.empCooldown = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.popups = [];

    this.yaw = 0;
    this.pitch = 0.02;
    this.targetYaw = 0;
    this.targetPitch = 0.02;
    this.camera.position.set(0, 1.65, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.weaponPivot.visible = true;

    this.strafeOffset = 0;
    this.strafeTarget = 0;
    this.strafeInput = 0;
    this.equipWeapon(opts.weaponId);
    this.phase = 'playing';
    if (opts.mode !== 'multiplayer') {
      this.startWave(1);
    } else {
      this.triggerWaveBanner('معركة جماعية — الموجة 1');
    }
    this.emitHud();
  }

  public setStrafe(dir: number): void {
    this.strafeInput = Math.max(-1, Math.min(1, dir));
  }

  public recenterArAnchor(): void {
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.targetYaw = 0;
    this.targetPitch = 0.02;
    this.strafeTarget = 0;
    soundEngine.playClick();
    this.triggerWaveBanner('تم تثبيت اتجاه ساحة المعركة');
  }

  public syncMultiplayerRoom(room: MpRoomState, myPlayerId: string | null): void {
    if (this.mode !== 'multiplayer') return;
    this.wave = room.wave;
    this.totalWaves = room.totalWaves;
    const me = myPlayerId ? room.players.find((p) => p.id === myPlayerId) : null;
    if (me) {
      this.score = me.score;
      this.kills = me.kills;
      this.hp = me.hp;
    }

    const incomingIds = new Set(room.enemies.map((e) => e.id));
    // Remove enemies no longer on server
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!incomingIds.has(this.enemies[i].id)) {
        this.scene.remove(this.enemies[i].bundle.group);
        this.enemies.splice(i, 1);
      }
    }

    // Add/Update authoritative enemies (idempotent)
    for (const se of room.enemies) {
      let local = this.enemies.find((e) => e.id === se.id);
      if (!local) {
        const cfg = ENEMY_CONFIG[se.type];
        const bundle = createEnemyModel(se.type);
        bundle.group.position.set(
          Math.sin(se.angle) * se.radius,
          se.y,
          -Math.cos(se.angle) * se.radius,
        );
        this.scene.add(bundle.group);
        local = {
          id: se.id,
          type: se.type,
          bundle,
          hp: se.hp,
          maxHp: se.maxHp,
          speed: cfg.speed,
          damage: cfg.damage,
          fireInterval: cfg.fireInterval,
          windupTime: cfg.windupTime,
          fireCooldown: 2.0 + Math.random() * 1.5,
          windupRemaining: 0,
          stunRemaining: se.stunned ? 1.5 : 0,
          slowRemaining: 0,
          hitFlashRemaining: 0,
          dodgeCooldown: 99,
          dodgeVel: new THREE.Vector3(),
          angle: se.angle,
          radius: se.radius,
          targetRadius: se.radius,
          strafeDir: 1,
          bobPhase: Math.random() * Math.PI * 2,
          shieldTriggered: false,
          shieldRemaining: 0,
          dead: false,
        };
        this.enemies.push(local);
      } else {
        local.hp = se.hp;
        local.maxHp = se.maxHp;
        local.angle = se.angle;
        local.radius = se.radius;
        local.bundle.group.userData.serverY = se.y;
        local.stunRemaining = se.stunned ? Math.max(local.stunRemaining, 0.35) : 0;
      }
    }
  }

  public spawnRemoteBeam(colorStr: string, weaponId: WeaponId, end: [number, number, number]): void {
    const start = new THREE.Vector3(Math.random() > 0.5 ? 2.4 : -2.4, 1.45, 0.6);
    const target = new THREE.Vector3(end[0], end[1], end[2]);
    const colorHex = new THREE.Color(colorStr).getHex();
    const radius = weaponId === 'plasma' ? 0.085 : weaponId === 'sniper' ? 0.055 : 0.032;
    this.spawnBeam(start, target, colorHex, radius, 0.14);
  }

  public triggerRemoteEmp(playerName: string): void {
    this.empFlashSeq += 1;
    soundEngine.playEmp();
    this.spawnShockRing(new THREE.Vector3(0, 0.15, -2), 0x00d4ff, 26, 0.65);
    this.triggerWaveBanner(`نبضة EMP من ${playerName}`);
  }

  public triggerRemoteKill(enemyId: number, killerName: string, enemyType: EnemyType): void {
    const idx = this.enemies.findIndex((e) => e.id === enemyId);
    if (idx !== -1) {
      const e = this.enemies[idx];
      const pos = e.bundle.group.position.clone();
      pos.y += enemyType === 'boss' ? 2.2 : enemyType === 'drone' ? 0 : 1.1;
      this.spawnBurst(pos, enemyType === 'boss' ? 0xff2e54 : 0x00d4ff, enemyType === 'boss' ? 32 : 16);
      this.spawnShockRing(pos, 0xff2e54, enemyType === 'boss' ? 7 : 3, 0.4);
      soundEngine.playExplosion(enemyType === 'boss', this.computePan(pos));
      this.scene.remove(e.bundle.group);
      this.enemies.splice(idx, 1);
    }
    if (killerName) {
      this.popups.push({
        id: this.nextPopupId++,
        text: `${killerName} +`,
        x: 50 + (Math.random() - 0.5) * 14,
        y: 34,
        color: '#00D4FF',
        isCrit: false,
        life: 0.9,
      });
    }
  }

  public triggerRemoteWaveBanner(text: string): void {
    this.triggerWaveBanner(text);
    soundEngine.playWaveClear();
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.isFiringHeld = false;
    this.releasePointerLock();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastTime = performance.now();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.isFiringHeld = false;
    this.releasePointerLock();
    this.clearCombatEntities();
    this.setupTitleShowcase();
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing') return;
    const el = this.renderer.domElement;
    if (typeof el.requestPointerLock === 'function') {
      try {
        void el.requestPointerLock();
      } catch {
        // Ignore in restricted iframe
      }
    }
  }

  private releasePointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  private equipWeaponVisual(wid: WeaponId): void {
    this.weaponViews.forEach((v, id) => {
      v.group.visible = id === wid;
    });
    this.currentWeaponView = this.weaponViews.get(wid) ?? null;
  }

  public equipWeapon(wid: WeaponId): void {
    if (!this.unlockedWeapons.includes(wid)) return;
    this.weaponId = wid;
    this.equipWeaponVisual(wid);
    const stats = computeWeaponStats(wid, this.upgrades[wid]);
    this.ammo = stats.magSize;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.15;
    soundEngine.playClick();
    this.emitHud();
  }

  public setFiring(active: boolean): void {
    this.isFiringHeld = active;
    if (active && this.phase === 'playing') {
      soundEngine.unlock();
      this.tryFire();
    }
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.isReloading) return;
    const stats = computeWeaponStats(this.weaponId, this.upgrades[this.weaponId]);
    if (this.ammo >= stats.magSize) return;
    this.isReloading = true;
    this.reloadTimer = stats.reloadTime;
    soundEngine.playReload();
    this.emitHud();
  }

  public triggerEmp(): void {
    if (this.phase !== 'playing') return;
    if (this.energy < 50 || this.empCooldown > 0) return;

    this.energy -= 50;
    this.empCooldown = 7.0;
    this.empFlashSeq += 1;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
    soundEngine.playEmp();

    this.spawnShockRing(new THREE.Vector3(0, 0.15, -2), 0x00d4ff, 26, 0.65);

    if (this.mode === 'multiplayer') {
      this.callbacks.onMpEmp?.();
      this.emitHud();
      return;
    }

    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      enemy.stunRemaining = 2.4;
      enemy.windupRemaining = 0;
      enemy.bundle.telegraphMaterial.emissiveIntensity = 0.4;
      this.damageEnemy(enemy, Math.round(55 + this.wave * 6), false, true, false);
    }
    this.emitHud();
  }

  private startWave(waveNum: number): void {
    this.wave = waveNum;
    const queue: EnemyType[] = [];
    const baseCount = Math.min(18, 3 + waveNum * 2);

    for (let i = 0; i < baseCount; i++) {
      const r = Math.random();
      if (waveNum >= 3 && r > 0.72) {
        queue.push('assault');
      } else if (waveNum >= 2 && r > 0.4) {
        queue.push('drone');
      } else {
        queue.push('scout');
      }
    }

    const spawnBossNow =
      (this.mode === 'campaign' && this.stageHasBoss && waveNum === this.totalWaves) ||
      (this.mode === 'survival' && waveNum % 5 === 0);

    if (spawnBossNow) {
      queue.push('boss');
      soundEngine.playBossAlarm();
      this.triggerWaveBanner(`تحذير — الزعيم المدرّع | الموجة ${waveNum}`);
    } else {
      this.triggerWaveBanner(`الموجة ${waveNum}`);
    }

    this.waveSpawnQueue = queue;
    this.spawnTimer = 0.4;
  }

  private triggerWaveBanner(text: string): void {
    this.waveBanner = text;
    this.waveBannerSeq += 1;
  }

  private spawnEnemy(type: EnemyType): void {
    const cfg = ENEMY_CONFIG[type];
    const bundle = createEnemyModel(type);
    const waveScale = 1 + (this.wave - 1) * 0.14;
    const maxHp = Math.round(cfg.baseHp * this.enemyMult * waveScale);

    // Spawn mostly inside forward arc so action feels responsive immediately
    const angle = (Math.random() - 0.5) * Math.PI * 1.15;
    const radius = type === 'boss' ? 17 : 15 + Math.random() * 8;
    const y = type === 'drone' ? 2.4 + Math.random() * 1.4 : 0;

    bundle.group.position.set(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);
    this.scene.add(bundle.group);

    this.enemies.push({
      id: this.nextEnemyId++,
      type,
      bundle,
      hp: maxHp,
      maxHp,
      speed: cfg.speed * this.speedBoost,
      damage: Math.round(cfg.damage * (1 + (this.wave - 1) * 0.08)),
      fireInterval: Math.max(1.5, cfg.fireInterval / (1 + (this.wave - 1) * 0.04)),
      windupTime: cfg.windupTime,
      fireCooldown: 1.3 + Math.random() * 1.6,
      windupRemaining: 0,
      stunRemaining: 0,
      slowRemaining: 0,
      hitFlashRemaining: 0,
      dodgeCooldown: 1.4 + Math.random() * 1.8,
      dodgeVel: new THREE.Vector3(),
      angle,
      radius,
      targetRadius: type === 'boss' ? 11.5 : type === 'assault' ? 10 : type === 'drone' ? 9.5 : 7.5,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      bobPhase: Math.random() * Math.PI * 2,
      shieldTriggered: false,
      shieldRemaining: 0,
      dead: false,
    });
  }

  private tryFire(): void {
    if (this.phase !== 'playing' || this.isReloading || this.fireCooldown > 0) return;
    const cfg = WEAPONS[this.weaponId];
    const stats = computeWeaponStats(this.weaponId, this.upgrades[this.weaponId]);

    if (this.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (stats.energyPerShot > 0 && this.energy < stats.energyPerShot) {
      // Auto-switch to Laser Gun? No, just notify with subtle click and slight cooldown
      soundEngine.playClick();
      this.fireCooldown = 0.25;
      return;
    }

    this.ammo -= 1;
    this.energy = Math.max(0, this.energy - stats.energyPerShot);
    this.fireCooldown = 1 / stats.fireRate;
    this.shotsFired += 1;
    this.muzzleFlashTimer = 0.065;
    this.weaponRecoil = Math.min(0.22, this.weaponRecoil + stats.recoil * 1.8);
    this.shakeIntensity = Math.max(this.shakeIntensity, stats.recoil * 1.4);

    if (this.currentWeaponView) {
      this.currentWeaponView.flashMesh.visible = true;
      this.currentWeaponView.flashMesh.rotation.z = Math.random() * Math.PI;
    }

    soundEngine.playWeaponFire(this.weaponId);

    // Muzzle world origin for laser beam visual
    const muzzleWorld = _vec3A;
    if (this.currentWeaponView) {
      muzzleWorld.copy(this.currentWeaponView.muzzleLocal);
      this.currentWeaponView.group.localToWorld(muzzleWorld);
    } else {
      muzzleWorld.copy(this.camera.position);
    }

    // Raycast from screen center
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    const liveHitMeshes: THREE.Object3D[] = [];
    const meshToEnemy = new Map<THREE.Object3D, ActiveEnemy>();
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      for (const m of enemy.bundle.hitMeshes) {
        liveHitMeshes.push(m);
        meshToEnemy.set(m, enemy);
      }
    }

    const hits = this.raycaster.intersectObjects(liveHitMeshes, false);

    // Forgiving proximity aim assist (makes mobile touch FPS feel great)
    let hitEnemyList: Array<{ enemy: ActiveEnemy; point: THREE.Vector3; isCrit: boolean }> = [];
    if (hits.length > 0) {
      const seen = new Set<number>();
      for (const h of hits) {
        if (h.distance > stats.range) continue;
        const enemy = meshToEnemy.get(h.object);
        if (!enemy || seen.has(enemy.id)) continue;
        seen.add(enemy.id);
        hitEnemyList.push({
          enemy,
          point: h.point.clone(),
          isCrit: Boolean(h.object.userData.isCrit),
        });
        if (!stats.piercing) break;
      }
    } else {
      // Soft cone assist for tiny fast drones/scouts
      const camDir = _vec3B;
      this.camera.getWorldDirection(camDir);
      let bestEnemy: ActiveEnemy | null = null;
      let bestAngle = 0.045;
      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        const ePos = _vec3C.copy(enemy.bundle.group.position);
        ePos.y += enemy.type === 'boss' ? 2.4 : enemy.type === 'drone' ? 0 : 1.3;
        const toE = ePos.sub(this.camera.position);
        const dist = toE.length();
        if (dist > stats.range) continue;
        toE.normalize();
        const dot = Math.max(-1, Math.min(1, toE.dot(camDir)));
        const angle = Math.acos(dot);
        if (angle < bestAngle) {
          bestAngle = angle;
          bestEnemy = enemy;
        }
      }
      if (bestEnemy) {
        const pt = bestEnemy.bundle.group.position.clone();
        pt.y += bestEnemy.type === 'boss' ? 2.4 : bestEnemy.type === 'drone' ? 0 : 1.3;
        hitEnemyList.push({ enemy: bestEnemy, point: pt, isCrit: false });
      }
    }

    // Trigger dodge reaction for near-misses
    if (hitEnemyList.length === 0) {
      const camDir = _vec3B;
      this.camera.getWorldDirection(camDir);
      for (const enemy of this.enemies) {
        if (enemy.dead || enemy.type === 'boss' || enemy.dodgeCooldown > 0) continue;
        const toE = _vec3C.copy(enemy.bundle.group.position).sub(this.camera.position).normalize();
        if (toE.dot(camDir) > 0.94) {
          this.triggerEnemyDodge(enemy);
        }
      }
    }

    // Beam endpoint
    let beamEnd = this.camera.position
      .clone()
      .add(this.camera.getWorldDirection(_vec3B).multiplyScalar(stats.range * 0.72));

    if (hitEnemyList.length > 0) {
      beamEnd = hitEnemyList[hitEnemyList.length - 1].point.clone();
      this.shotsHit += 1;

      for (const entry of hitEnemyList) {
        const dmg = entry.isCrit ? Math.round(stats.damage * 1.9) : stats.damage;
        this.damageEnemy(entry.enemy, dmg, entry.isCrit, false, true);
        this.spawnBurst(entry.point, cfg.colorHex, entry.isCrit ? 12 : 7);

        // Electric chain lightning
        if (stats.chainCount > 0) {
          this.triggerChainLightning(entry.enemy, entry.point, Math.round(stats.damage * 0.58), stats.chainCount, cfg.colorHex);
        }

        // Plasma splash
        if (stats.splashRadius > 0) {
          this.spawnShockRing(entry.point, cfg.colorHex, stats.splashRadius * 1.25, 0.35);
          for (const other of this.enemies) {
            if (other.dead || other.id === entry.enemy.id) continue;
            if (other.bundle.group.position.distanceTo(entry.point) <= stats.splashRadius) {
              this.damageEnemy(other, Math.round(stats.damage * 0.55), false, true, false);
            }
          }
        }
      }
    }

    const beamRadius =
      this.weaponId === 'plasma' ? 0.095 : this.weaponId === 'sniper' ? 0.065 : this.weaponId === 'electric' ? 0.045 : 0.032;
    this.spawnBeam(muzzleWorld.clone(), beamEnd, cfg.colorHex, beamRadius, this.weaponId === 'sniper' ? 0.22 : 0.1);

    if (this.mode === 'multiplayer') {
      this.callbacks.onMpFire?.(this.weaponId, [
        Number(beamEnd.x.toFixed(2)),
        Number(beamEnd.y.toFixed(2)),
        Number(beamEnd.z.toFixed(2)),
      ]);
    }

    if (this.ammo === 0) {
      this.triggerReload();
    }
  }

  private triggerChainLightning(
    originEnemy: ActiveEnemy,
    originPoint: THREE.Vector3,
    chainDamage: number,
    count: number,
    colorHex: number,
  ): void {
    const candidates = this.enemies
      .filter((e) => !e.dead && e.id !== originEnemy.id)
      .sort(
        (a, b) =>
          a.bundle.group.position.distanceTo(originPoint) -
          b.bundle.group.position.distanceTo(originPoint),
      )
      .slice(0, count);

    let prev = originPoint.clone();
    for (const target of candidates) {
      if (target.bundle.group.position.distanceTo(prev) > 12) continue;
      const tPos = target.bundle.group.position.clone();
      tPos.y += target.type === 'drone' ? 0 : 1.3;
      this.spawnLightningArc(prev, tPos, colorHex);
      target.slowRemaining = 1.6;
      this.damageEnemy(target, chainDamage, false, true, false);
      prev = tPos;
    }
  }

  private triggerEnemyDodge(enemy: ActiveEnemy): void {
    enemy.dodgeCooldown = enemy.type === 'scout' ? 2.1 : 3.2;
    const right = new THREE.Vector3(Math.cos(enemy.angle), 0, Math.sin(enemy.angle));
    const dir = Math.random() > 0.5 ? 1 : -1;
    enemy.dodgeVel.copy(right).multiplyScalar(dir * (enemy.type === 'scout' ? 9.5 : 6.5));
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    amount: number,
    isCrit: boolean,
    isSplashOrEmp: boolean,
    updateMarker: boolean,
  ): void {
    if (enemy.dead) return;

    // Boss shield absorbs 60% damage while active
    const finalDmg = enemy.shieldRemaining > 0 ? Math.max(4, Math.round(amount * 0.4)) : amount;
    enemy.hitFlashRemaining = 0.085;

    if (this.mode === 'multiplayer') {
      this.callbacks.onMpHit?.(enemy.id, finalDmg, isCrit);
      const pan = this.computePan(enemy.bundle.group.position);
      if (!isSplashOrEmp) soundEngine.playHit(isCrit, pan);
      if (isCrit) this.crits += 1;
      const screen = this.projectToScreen(enemy.bundle.group.position, enemy.type === 'boss' ? 3.2 : 1.7);
      if (screen) {
        this.popups.push({
          id: this.nextPopupId++,
          text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
          x: screen.x + (Math.random() - 0.5) * 4,
          y: screen.y,
          color: isCrit ? '#FACC15' : '#FFFFFF',
          isCrit,
          life: 0.72,
        });
      }
      if (updateMarker) {
        this.hitMarker = isCrit ? 'crit' : 'hit';
        this.hitMarkerSeq += 1;
      }
      return;
    }

    enemy.hp -= finalDmg;

    // Trigger boss shield phase once at 50% HP
    if (enemy.type === 'boss' && !enemy.shieldTriggered && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.shieldTriggered = true;
      enemy.shieldRemaining = 5.0;
      if (enemy.bundle.shieldMesh) enemy.bundle.shieldMesh.visible = true;
      this.triggerWaveBanner('تفعيل درع الزعيم — استمر بالإطلاق!');
    }

    // Stereo pan relative to camera
    const pan = this.computePan(enemy.bundle.group.position);
    if (!isSplashOrEmp) {
      soundEngine.playHit(isCrit, pan);
    }

    if (isCrit) {
      this.crits += 1;
    }

    const screen = this.projectToScreen(enemy.bundle.group.position, enemy.type === 'boss' ? 3.2 : 1.7);
    if (screen) {
      this.popups.push({
        id: this.nextPopupId++,
        text: isCrit ? `${finalDmg}!` : `${finalDmg}`,
        x: screen.x + (Math.random() - 0.5) * 4,
        y: screen.y,
        color: isCrit ? '#FACC15' : isSplashOrEmp ? '#00D4FF' : '#FFFFFF',
        isCrit,
        life: 0.72,
      });
      if (this.popups.length > 14) this.popups.shift();
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, pan);
      if (updateMarker) {
        this.hitMarker = 'kill';
        this.hitMarkerSeq += 1;
      }
    } else if (updateMarker) {
      this.hitMarker = isCrit ? 'crit' : 'hit';
      this.hitMarkerSeq += 1;
    }
  }

  private killEnemy(enemy: ActiveEnemy, pan: number): void {
    enemy.dead = true;
    const cfg = ENEMY_CONFIG[enemy.type];
    const isBoss = enemy.type === 'boss';

    this.kills += 1;
    if (isBoss) this.bossKills += 1;

    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 4.2;

    const mult = 1 + Math.min(2.5, (this.combo - 1) * 0.15);
    this.score += Math.round(cfg.score * mult);
    this.energy = Math.min(this.maxEnergy, this.energy + (isBoss ? 40 : 10));

    // Tactile hitstop & shake
    this.hitstopTimer = isBoss ? 0.08 : 0.032;
    this.shakeIntensity = Math.max(this.shakeIntensity, isBoss ? 0.5 : 0.14);

    const pos = enemy.bundle.group.position.clone();
    pos.y += isBoss ? 2.2 : enemy.type === 'drone' ? 0 : 1.1;
    this.spawnBurst(pos, isBoss ? 0xff2e54 : 0x00d4ff, isBoss ? 36 : 18);
    this.spawnShockRing(pos, 0xff2e54, isBoss ? 8 : 3.2, isBoss ? 0.65 : 0.35);
    soundEngine.playExplosion(isBoss, pan);

    this.scene.remove(enemy.bundle.group);
    this.enemies = this.enemies.filter((e) => e.id !== enemy.id);
  }

  private computePan(worldPos: THREE.Vector3): number {
    const local = _vec3C.copy(worldPos);
    this.camera.worldToLocal(local);
    return Math.max(-1, Math.min(1, local.x / 10));
  }

  private projectToScreen(pos: THREE.Vector3, yOffset: number): { x: number; y: number } | null {
    const v = _vec3C.copy(pos);
    v.y += yOffset;
    v.project(this.camera);
    if (v.z > 1) return null;
    return {
      x: ((v.x + 1) / 2) * 100,
      y: ((-v.y + 1) / 2) * 100,
    };
  }

  private spawnBeam(start: THREE.Vector3, end: THREE.Vector3, colorHex: number, radius: number, life: number): void {
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(radius * 0.6, radius, dist, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    const dir = end.clone().sub(start).normalize();
    _quatA.setFromUnitVectors(_up, dir);
    mesh.quaternion.copy(_quatA);
    this.scene.add(mesh);
    this.beams.push({ mesh, life, maxLife: life });
  }

  private spawnLightningArc(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const points: THREE.Vector3[] = [];
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = start.clone().lerp(end, t);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 0.7;
        p.y += (Math.random() - 0.5) * 0.7;
        p.z += (Math.random() - 0.5) * 0.7;
      }
      points.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.arcs.push({ line, life: 0.16, maxLife: 0.16 });
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      const speed = 2.5 + Math.random() * 8.5;
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4,
        (Math.random() - 0.5) * 2,
      )
        .normalize()
        .multiplyScalar(speed);
      const scale = 0.65 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.42 + Math.random() * 0.25, maxLife: 0.65, scale });
    }
  }

  private spawnShockRing(origin: THREE.Vector3, colorHex: number, maxScale: number, life: number): void {
    const geo = new THREE.RingGeometry(0.72, 1.0, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(origin);
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    this.rings.push({ mesh, life, maxLife: life, maxScale });
  }

  private fireEnemyBolt(enemy: ActiveEnemy): void {
    const origin = _vec3A;
    enemy.bundle.muzzlePoint.getWorldPosition(origin);
    const target = this.camera.position.clone();
    target.y -= 0.15;
    const dir = target.sub(origin).normalize();
    const speed = enemy.type === 'boss' ? 17 : 13.5;

    const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
    mesh.position.copy(origin);
    if (enemy.type === 'boss') mesh.scale.setScalar(1.65);
    this.scene.add(mesh);
    this.enemyBolts.push({
      mesh,
      vel: dir.multiplyScalar(speed),
      damage: enemy.damage,
      life: 3.5,
    });
    soundEngine.playEnemyShot(this.computePan(origin));
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== 'playing') return;
    this.shieldRegenDelay = 3.2;
    this.damageFlashSeq += 1;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    soundEngine.playPlayerHurt();

    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);

    if (this.mode === 'multiplayer') {
      this.callbacks.onMpHurt?.(this.hp);
      return;
    }

    if (this.hp <= 0) {
      this.finishMatch(false);
    }
  }

  private finishMatch(victory: boolean): void {
    this.phase = 'ended';
    this.isFiringHeld = false;
    this.releasePointerLock();
    if (victory) soundEngine.playWaveClear();
    this.callbacks.onMatchEnd({
      victory,
      mode: this.mode,
      arenaId: this.arenaId,
      stageId: this.stageId,
      score: this.score,
      waveReached: this.wave,
      kills: this.kills,
      bossKills: this.bossKills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      crits: this.crits,
      maxCombo: this.maxCombo,
    });
    this.emitHud();
  }

  private clearCombatEntities(): void {
    for (const e of this.enemies) this.scene.remove(e.bundle.group);
    this.enemies = [];
    for (const b of this.beams) {
      this.scene.remove(b.mesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
    }
    this.beams = [];
    for (const a of this.arcs) {
      this.scene.remove(a.line);
      a.line.geometry.dispose();
      (a.line.material as THREE.Material).dispose();
    }
    this.arcs = [];
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings = [];
    for (const bolt of this.enemyBolts) {
      this.scene.remove(bolt.mesh);
    }
    this.enemyBolts = [];
  }

  private scheduleNextFrame(): void {
    if (this.isDisposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.isDisposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.showcaseActive) {
      this.updateShowcase(now / 1000, dt);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.updatePlaying(dt, now / 1000);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateShowcase(time: number, dt: number): void {
    // Smooth dramatic camera orbit around the hovering robots on the title screen
    this.camera.position.set(Math.sin(time * 0.22) * 2.2, 2.0 + Math.sin(time * 0.4) * 0.14, Math.cos(time * 0.22) * 0.9);
    this.camera.lookAt(0, 1.45, -7.2);

    const { scout, assault, drone } = this.showcaseGroup.userData as {
      scout?: EnemyMeshBundle;
      assault?: EnemyMeshBundle;
      drone?: EnemyMeshBundle;
    };
    if (scout) {
      scout.group.position.y = Math.sin(time * 2.1) * 0.04;
      scout.group.rotation.y = 0.45 + Math.sin(time * 0.7) * 0.15;
    }
    if (assault) {
      assault.group.rotation.y = -0.1 + Math.sin(time * 0.45) * 0.12;
      if (assault.leftArm) assault.leftArm.rotation.x = Math.sin(time * 1.2) * 0.08;
      if (assault.rightArm) assault.rightArm.rotation.x = -Math.sin(time * 1.2) * 0.08;
    }
    if (drone) {
      drone.group.position.y = 2.7 + Math.sin(time * 2.4) * 0.28;
      if (drone.spinner) drone.spinner.rotation.y += dt * 4.5;
    }
  }

  private updatePlaying(dt: number, time: number): void {
    this.elapsedTime += dt;

    // Keyboard look support (Arrows or A/D)
    const lookSpeed = 1.9 * this.sensitivity;
    if (this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA')) this.targetYaw += lookSpeed * dt;
    if (this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD')) this.targetYaw -= lookSpeed * dt;
    if (this.heldKeys.has('ArrowUp') || this.heldKeys.has('KeyW')) this.targetPitch += lookSpeed * 0.72 * dt;
    if (this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyS')) this.targetPitch -= lookSpeed * 0.72 * dt;

    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -0.78, 0.85);
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 18, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 18, dt);

    // Camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.16;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.16;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    } else {
      this.shakeIntensity = 0;
    }
    this.camera.rotation.set(this.pitch + shakeY, this.yaw + shakeX, 0);

    // Lateral dodge strafing (phone touch buttons or Z/C keys)
    const strafeKey = (this.heldKeys.has('KeyC') ? 1 : 0) - (this.heldKeys.has('KeyZ') ? 1 : 0);
    const activeStrafe = this.strafeInput !== 0 ? this.strafeInput : strafeKey;
    if (activeStrafe !== 0) {
      this.strafeTarget = THREE.MathUtils.clamp(this.strafeTarget + activeStrafe * 4.5 * dt, -2.8, 2.8);
    }
    this.strafeOffset = THREE.MathUtils.damp(this.strafeOffset, this.strafeTarget, 10, dt);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    this.camera.position.set(rightX * this.strafeOffset, 1.65, rightZ * this.strafeOffset);

    // Energy & Shield regen
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 9.5);
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.shieldRegenDelay > 0) {
      this.shieldRegenDelay -= dt;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + dt * 8.5);
    }

    // Combo decay
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    // Cooldowns & auto-fire
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const stats = computeWeaponStats(this.weaponId, this.upgrades[this.weaponId]);
        this.ammo = stats.magSize;
      }
    } else if (this.isFiringHeld && this.fireCooldown <= 0) {
      this.tryFire();
    }

    // Weapon animation (bob, recoil, reload tilt, muzzle flash)
    this.weaponBobTime += dt;
    this.weaponRecoil = THREE.MathUtils.damp(this.weaponRecoil, 0, 14, dt);
    const reloadTilt = this.isReloading ? Math.sin(Math.min(1, this.reloadTimer) * Math.PI) * 0.55 : 0;
    this.weaponPivot.position.set(
      0.32 + Math.sin(this.weaponBobTime * 1.4) * 0.008,
      -0.28 + Math.cos(this.weaponBobTime * 2.8) * 0.007 - reloadTilt * 0.14,
      -0.44 + this.weaponRecoil * 0.25,
    );
    this.weaponPivot.rotation.set(this.weaponRecoil * 0.85 - reloadTilt * 0.5, 0, reloadTilt * 0.25);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0 && this.currentWeaponView) {
        this.currentWeaponView.flashMesh.visible = false;
      }
    }

    // Wave spawning (single-player only; server drives multiplayer waves)
    if (this.mode !== 'multiplayer') {
      if (this.waveSpawnQueue.length > 0 && this.enemies.length < 7) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const nextType = this.waveSpawnQueue.shift()!;
          this.spawnEnemy(nextType);
          this.spawnTimer = Math.max(0.55, 1.4 - this.wave * 0.06);
        }
      } else if (this.waveSpawnQueue.length === 0 && this.enemies.length === 0) {
        if (this.waveDelayTimer <= 0) {
          if (this.mode !== 'survival' && this.wave >= this.totalWaves) {
            this.finishMatch(true);
            return;
          }
          soundEngine.playWaveClear();
          this.waveDelayTimer = 1.9;
          this.hp = Math.min(this.maxHp, this.hp + 15);
        } else {
          this.waveDelayTimer -= dt;
          if (this.waveDelayTimer <= 0) {
            this.startWave(this.wave + 1);
          }
        }
      }
    }

    // Update enemies
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      enemy.bobPhase += dt * (enemy.type === 'drone' ? 3.2 : 4.2);

      if (enemy.hitFlashRemaining > 0) {
        enemy.hitFlashRemaining -= dt;
        for (const m of enemy.bundle.bodyMaterials) {
          m.emissive.setHex(enemy.hitFlashRemaining > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = enemy.hitFlashRemaining > 0 ? 0.65 : 0;
        }
      }

      if (enemy.shieldRemaining > 0) {
        enemy.shieldRemaining -= dt;
        if (enemy.bundle.shieldMesh) {
          enemy.bundle.shieldMesh.rotation.y += dt * 1.4;
          if (enemy.shieldRemaining <= 0) enemy.bundle.shieldMesh.visible = false;
        }
      }

      if (enemy.dodgeCooldown > 0) enemy.dodgeCooldown -= dt;
      if (enemy.slowRemaining > 0) enemy.slowRemaining -= dt;

      if (enemy.stunRemaining > 0) {
        enemy.stunRemaining -= dt;
        enemy.bundle.group.rotation.z = Math.sin(time * 28) * 0.06;
        continue;
      } else {
        enemy.bundle.group.rotation.z = 0;
      }

      if (this.mode === 'multiplayer') {
        const tx = Math.sin(enemy.angle) * enemy.radius;
        const tz = -Math.cos(enemy.angle) * enemy.radius;
        const ty =
          typeof enemy.bundle.group.userData.serverY === 'number'
            ? (enemy.bundle.group.userData.serverY as number)
            : enemy.type === 'drone'
              ? 2.45 + Math.sin(enemy.bobPhase) * 0.42
              : 0;
        enemy.bundle.group.position.x = THREE.MathUtils.damp(enemy.bundle.group.position.x, tx, 8, dt);
        enemy.bundle.group.position.y = THREE.MathUtils.damp(enemy.bundle.group.position.y, ty, 8, dt);
        enemy.bundle.group.position.z = THREE.MathUtils.damp(enemy.bundle.group.position.z, tz, 8, dt);
        enemy.bundle.group.lookAt(0, enemy.bundle.group.position.y, 0);
      } else {
        const speedFactor = enemy.slowRemaining > 0 ? 0.45 : 1;
        // Approach target radius & strafe around player
        if (enemy.radius > enemy.targetRadius) {
          enemy.radius -= enemy.speed * speedFactor * 0.72 * dt;
        }
        enemy.angle += enemy.strafeDir * ((enemy.speed * speedFactor * 0.45) / Math.max(4, enemy.radius)) * dt;
        if (Math.random() < dt * 0.32) enemy.strafeDir *= -1;

        const x = Math.sin(enemy.angle) * enemy.radius + enemy.dodgeVel.x * dt;
        const z = -Math.cos(enemy.angle) * enemy.radius + enemy.dodgeVel.z * dt;
        enemy.angle = Math.atan2(x, -z);
        enemy.radius = Math.max(5.5, Math.min(24, Math.hypot(x, z)));
        enemy.dodgeVel.multiplyScalar(Math.exp(-8 * dt));

        const y = enemy.type === 'drone' ? 2.45 + Math.sin(enemy.bobPhase) * 0.42 : 0;
        enemy.bundle.group.position.set(x, y, z);
        enemy.bundle.group.lookAt(0, y, 0);
      }

      // Walk/spin limb animations
      if (enemy.bundle.leftLeg && enemy.bundle.rightLeg) {
        enemy.bundle.leftLeg.rotation.x = Math.sin(enemy.bobPhase * 1.4) * 0.35;
        enemy.bundle.rightLeg.rotation.x = -Math.sin(enemy.bobPhase * 1.4) * 0.35;
      }
      if (enemy.bundle.spinner) {
        enemy.bundle.spinner.rotation.y += dt * 6;
      }

      // HP bar always faces camera
      enemy.bundle.hpBarBg.parent?.lookAt(this.camera.position);
      const hpRatio = Math.max(0.01, enemy.hp / enemy.maxHp);
      enemy.bundle.hpBarFill.scale.x = hpRatio;

      // Telegraph windup & attack
      if (enemy.windupRemaining > 0) {
        enemy.windupRemaining -= dt;
        const pulse = 0.8 + Math.sin(time * 28) * 1.2;
        enemy.bundle.telegraphMaterial.emissiveIntensity = 1.6 + pulse;
        if (enemy.windupRemaining <= 0) {
          enemy.bundle.telegraphMaterial.emissiveIntensity = 0.4;
          this.fireEnemyBolt(enemy);
          enemy.fireCooldown = enemy.fireInterval * (0.85 + Math.random() * 0.3);
        }
      } else {
        enemy.fireCooldown -= dt;
        if (enemy.fireCooldown <= 0) {
          enemy.windupRemaining = enemy.windupTime;
        }
      }
    }

    // Update enemy projectiles
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const bolt = this.enemyBolts[i];
      bolt.mesh.position.addScaledVector(bolt.vel, dt);
      bolt.life -= dt;
      if (bolt.mesh.position.distanceTo(this.camera.position) < 0.85) {
        this.damagePlayer(bolt.damage);
        this.scene.remove(bolt.mesh);
        this.enemyBolts.splice(i, 1);
      } else if (bolt.life <= 0) {
        this.scene.remove(bolt.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }

    // Update beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.life / b.maxLife);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }

    // Update lightning arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.life -= dt;
      (a.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, a.life / a.maxLife);
      if (a.life <= 0) {
        this.scene.remove(a.line);
        a.line.geometry.dispose();
        (a.line.material as THREE.Material).dispose();
        this.arcs.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 6;
      p.mesh.rotation.y += dt * 4;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.scale * ratio);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }

    // Update shock rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const prog = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.3 + prog * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - prog);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }

    // Update popups lifetime
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].life -= dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }

    // Check reticle lock-on
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    const meshes = this.enemies.flatMap((e) => e.bundle.hitMeshes);
    const lockHits = this.raycaster.intersectObjects(meshes, false);
    if (lockHits.length > 0) {
      const hitObj = lockHits[0].object;
      const found = this.enemies.find((e) => e.bundle.hitMeshes.includes(hitObj));
      this.targetLockedType = found ? found.type : null;
      this.targetLockName = found ? ENEMY_CONFIG[found.type].nameAr : null;
    } else {
      this.targetLockedType = null;
      this.targetLockName = null;
    }

    // Throttled HUD snapshot push (~20Hz so React stays ultra light)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const stats = computeWeaponStats(this.weaponId, this.upgrades[this.weaponId]);
    const bossEnemy = this.enemies.find((e) => e.type === 'boss' && !e.dead);

    const radarBlips: RadarBlip[] = this.enemies.map((e) => {
      const local = _vec3C.copy(e.bundle.group.position);
      this.camera.worldToLocal(local);
      const relAngle = Math.atan2(local.x, -local.z);
      const distNorm = Math.min(1, Math.hypot(local.x, local.z) / 26);
      return {
        id: e.id,
        angle: relAngle,
        distNorm,
        type: e.type,
        charging: e.windupRemaining > 0,
      };
    });

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      energy: Math.round(this.energy),
      maxEnergy: this.maxEnergy,
      empReady: this.energy >= 50 && this.empCooldown <= 0,
      empCooldown: Number(this.empCooldown.toFixed(1)),
      weaponId: this.weaponId,
      ammo: this.ammo,
      maxAmmo: stats.magSize,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading
        ? 1 - Math.max(0, this.reloadTimer / stats.reloadTime)
        : 1,
      score: this.score,
      wave: this.wave,
      totalWaves: this.totalWaves,
      enemiesRemaining: this.enemies.length + this.waveSpawnQueue.length,
      combo: this.combo,
      comboTimer: this.combo > 0 ? Math.max(0, this.comboTimer / 4.2) : 0,
      kills: this.kills,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      crits: this.crits,
      elapsedTime: this.elapsedTime,
      hitMarker: this.hitMarker,
      hitMarkerSeq: this.hitMarkerSeq,
      damageFlashSeq: this.damageFlashSeq,
      empFlashSeq: this.empFlashSeq,
      waveBanner: this.waveBanner,
      waveBannerSeq: this.waveBannerSeq,
      boss: bossEnemy
        ? {
            nameAr: ENEMY_CONFIG.boss.nameAr,
            hp: Math.max(0, Math.round(bossEnemy.hp)),
            maxHp: bossEnemy.maxHp,
            shieldActive: bossEnemy.shieldRemaining > 0,
          }
        : null,
      radarBlips,
      popups: this.popups.map(({ id, text, x, y, color, isCrit }) => ({
        id,
        text,
        x,
        y,
        color,
        isCrit,
      })),
      cameraActive: this.cameraActive,
      gyroActive: this.gyroActive,
      pointerLocked: this.pointerLocked,
      targetLockedType: this.targetLockedType,
      targetLockName: this.targetLockName,
      mode: this.mode,
      arenaId: this.arenaId,
      stageId: this.stageId,
    });
  }

  // Event listeners
  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.heldKeys.add(e.code);
    if (this.phase !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.setFiring(true);
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyE' || e.code === 'KeyQ') {
      this.triggerEmp();
    } else if (e.code === 'Digit1') {
      this.equipWeapon('laser');
    } else if (e.code === 'Digit2') {
      this.equipWeapon('plasma');
    } else if (e.code === 'Digit3') {
      this.equipWeapon('electric');
    } else if (e.code === 'Digit4') {
      this.equipWeapon('sniper');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === 'Space') this.setFiring(false);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.isFiringHeld = false;
    this.isDragging = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    this.isDragging = true;
    this.dragPointerId = e.pointerId;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    if (e.pointerType === 'mouse' && e.button === 0) {
      this.setFiring(true);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    const scale = 0.0042 * this.sensitivity;
    if (this.pointerLocked) {
      this.targetYaw -= e.movementX * scale * 0.72;
      this.targetPitch -= e.movementY * scale * 0.72;
      return;
    }
    if (this.isDragging && this.dragPointerId === e.pointerId) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.targetYaw -= dx * scale * 1.1;
      this.targetPitch -= dy * scale * 1.1;
    } else if (e.pointerType === 'mouse') {
      // Smooth slight mouse-follow feel even without pointer lock
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      this.targetYaw = THREE.MathUtils.damp(this.targetYaw, -nx * 1.15 * this.sensitivity, 12, 0.05);
      this.targetPitch = THREE.MathUtils.damp(this.targetPitch, -ny * 0.45 * this.sensitivity, 12, 0.05);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.dragPointerId === e.pointerId) {
      this.isDragging = false;
      this.dragPointerId = null;
    }
    if (e.pointerType === 'mouse') {
      this.setFiring(false);
    }
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (!this.gyroActive || this.phase !== 'playing') return;
    if (e.alpha === null || e.beta === null) return;
    if (this.gyroBaseAlpha === null || this.gyroBaseBeta === null) {
      this.gyroBaseAlpha = e.alpha;
      this.gyroBaseBeta = e.beta;
      return;
    }
    let dAlpha = e.alpha - this.gyroBaseAlpha;
    if (dAlpha > 180) dAlpha -= 360;
    if (dAlpha < -180) dAlpha += 360;
    const dBeta = e.beta - this.gyroBaseBeta;
    this.targetYaw = THREE.MathUtils.degToRad(dAlpha) * 1.05 * this.sensitivity;
    this.targetPitch = THREE.MathUtils.clamp(THREE.MathUtils.degToRad(dBeta) * 0.9 * this.sensitivity, -0.78, 0.85);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('deviceorientation', this.onDeviceOrientation);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    this.stopCamera();

    const canvas = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearCombatEntities();
    this.floorTexture?.dispose();
    this.envTexture?.dispose();
    this.particleGeo.dispose();
    this.boltGeo.dispose();
    this.boltMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
