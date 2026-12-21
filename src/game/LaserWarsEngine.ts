import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENAS,
  CAMPAIGN_STAGES,
  computeWeaponStats,
  ENEMY_CONFIG,
  getDailyChallenge,
  WEAPON_ORDER,
  WEAPONS,
} from '../data/gameData';
import { computeRealisticStats, getRealisticWeapon } from '../data/realisticWeapons';
import { soundEngine, type GunKind } from '../audio/soundEngine';
import { HandsRig, type HandsStyle } from './handsRig';
import { TacticalCallout, tacticalVoice } from '../audio/tacticalVoice';
import { DEFAULT_PROXIMITY_RANGE_M, getTacticalAbilitiesForLevel } from '../data/tacticalProgression';
import {
  ArenaId,
  ArDiagnostics,
  ArTrackingMode,
  ComputedWeaponStats,
  ConnectionStatus,
  EnemyType,
  FloatingPopup,
  GameMode,
  HudSnapshot,
  LoadoutMode,
  OnlinePlayerState,
  OnlineRoomState,
  RadarBlip,
  ScreenAuraTarget,
  TeamId,
  WeaponId,
  WeaponUpgradeState,
} from '../types/game';
import {
  ArenaCollider,
  buildArenaData,
  CoverNode,
  createEnemyModel,
  EnemyMeshBundle,
  WeaponViewBundle,
} from './models';
import { disposeWeaponLoader, loadFpsWeaponBundle, loadShopWeaponModel } from './weaponLoader';
import { disposeRealisticWeaponLoader, loadRealisticFpsBundle, loadRealisticShopModel } from './realisticWeaponLoader';
import { createArenaFloorPbr, FloorPbrSet } from './textures';

type EnemyAiState = 'advance' | 'seek_cover' | 'in_cover' | 'peek_shoot' | 'flank' | 'dying';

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
  staggerRemaining: number;
  dodgeCooldown: number;
  dodgeVel: THREE.Vector3;
  aiState: EnemyAiState;
  stateTimer: number;
  targetCover: CoverNode | null;
  crouchAmount: number;
  walkCycle: number;
  strafeDir: number;
  bobPhase: number;
  shieldTriggered: boolean;
  shieldRemaining: number;
  deathTimer: number;
  dead: boolean;
}

interface MovingLaserBolt {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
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

interface RemoteAvatar {
  id: string;
  bundle: EnemyMeshBundle;
  nameSprite: THREE.Sprite;
  nameText: string;
  team: TeamId;
  color: string;
  loadout: LoadoutMode;
  weaponId: WeaponId;
  realisticWeaponId: string;
  mountedWeaponKey: string;
  mountedWeaponObj: THREE.Object3D | null;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  moveSpeed: number;
  alive: boolean;
  connected: boolean;
  hp: number;
  maxHp: number;
  walkCycle: number;
  hitFlashRemaining: number;
  deathTimer: number;
  stunUntil: number;
  jammedUntil: number;
  lastFiredMs: number;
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
  onPvpPose?: (x: number, z: number, yaw: number, pitch: number, moveSpeed: number) => void;
  onPvpShot?: (payload: {
    loadout: LoadoutMode;
    weaponId: string;
    targetPlayerId?: string | null;
    isCrit?: boolean;
    pelletsHit?: number;
    end: [number, number, number];
  }) => void;
  onPvpEmp?: () => void;
  onPvpJammer?: (durationMs: number) => void;
}

export interface StartMatchOptions {
  mode: GameMode;
  arenaId: ArenaId;
  stageId: number;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  upgrades: Record<WeaponId, WeaponUpgradeState>;
  activeLoadout?: LoadoutMode;
  realisticWeaponId?: string;
  unlockedRealistic?: string[];
  realisticUpgrades?: Record<string, WeaponUpgradeState>;
  sensitivity: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

const IS_TOUCH_DEVICE =
  typeof window !== 'undefined' &&
  (('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));

function handsStyleFor(category: string): HandsStyle {
  switch (category) {
    case 'pistol':
    case 'revolver':
    case 'smg':
    case 'bullpup':
    case 'shotgun':
    case 'sniper':
      return category;
    default:
      return 'rifle';
  }
}

function gunKindFor(category: string): GunKind {
  switch (category) {
    case 'pistol':
      return 'pistol';
    case 'revolver':
      return 'revolver';
    case 'smg':
      return 'smg';
    case 'shotgun':
      return 'shotgun';
    case 'sniper':
      return 'sniper';
    default:
      return 'rifle';
  }
}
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
  private worldGroup: THREE.Group;
  private floorMesh: THREE.Mesh;
  private shadowCatcherMesh: THREE.Mesh;
  private xrReticle: THREE.Mesh;
  private floorPbr: FloorPbrSet | null = null;
  private arenaGroup: THREE.Group | null = null;
  private arenaColliders: ArenaCollider[] = [];
  private coverNodes: CoverNode[] = [];
  private wallHitMeshes: THREE.Object3D[] = [];
  private envTexture: THREE.Texture | null = null;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private raycaster = new THREE.Raycaster();
  private rafId = 0;
  private isDisposed = false;
  private lastTime = 0;
  private hudEmitTimer = 0;

  // Effect pools
  private bolts: MovingLaserBolt[] = [];
  private arcs: LightningArc[] = [];
  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private enemyBolts: EnemyBolt[] = [];
  private particleGeo = new THREE.OctahedronGeometry(0.11, 0);
  private shellGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.028, 6);
  private magDropGeo = new THREE.BoxGeometry(0.03, 0.09, 0.05);
  // unit cylinder shared by every tracer (scaled per shot) - avoids allocating geometry on each trigger pull
  private unitBoltGeo = new THREE.CylinderGeometry(0.45, 1, 1, 6);
  private hands: HandsRig;
  private reloadTotal = 1.4;
  private boltGeo = new THREE.SphereGeometry(0.2, 8, 8);
  private boltMat = new THREE.MeshBasicMaterial({ color: 0xff2e54 });

  // Title showcase
  private showcaseGroup = new THREE.Group();
  private showcaseActive = true;

  // Match state (ONLINE MULTIPLAYER ONLY — zero bots)
  private phase: 'title' | 'playing' | 'paused' | 'ended' = 'title';
  private mode: GameMode = 'tdm';
  private arenaId: ArenaId = 'room';
  private stageId = 1;
  private totalWaves = 1;
  private wave = 1;
  private enemyMult = 1;
  private speedBoost = 1;
  private stageHasBoss = false;
  private waveSpawnQueue: EnemyType[] = [];
  private spawnTimer = 0;
  private waveDelayTimer = 0;

  private enemies: ActiveEnemy[] = [];
  private nextEnemyId = 1;

  // Player FPS state (true 3D movement!)
  private playerPos = new THREE.Vector3(0, 1.68, 4.5);
  private moveInput = new THREE.Vector2(0, 0); // virtual joystick (x=right, y=forward)
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = new THREE.Vector2(0, 0);
  private walkBobPhase = 0;

  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private sensitivity = 1.0;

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
    shotgun: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    ion: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    plasma: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    electric: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    rocket: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    boss: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
  };
  private weaponViews = new Map<WeaponId, WeaponViewBundle>();

  // Separate Realistic Armory (Quaternius OBJ+MTL) runtime state
  private activeLoadout: LoadoutMode = 'scifi';
  private realisticWeaponId = 'Pistol_1';
  private unlockedRealistic: string[] = ['Pistol_1'];
  private realisticUpgrades: Record<string, WeaponUpgradeState> = {
    Pistol_1: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
  };
  private realisticWeaponViews = new Map<string, WeaponViewBundle>();
  private realisticLoadingIds = new Set<string>();

  private currentWeaponView: WeaponViewBundle | null = null;
  private ammo = 22;
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private weaponRecoil = 0;
  private weaponBobTime = 0;

  // Light War-style 6-axis weapon spring physics & phone rotation inertia
  private recoilPosZ = 0;
  private recoilVelZ = 0;
  private recoilPitch = 0;
  private recoilVelPitch = 0;
  private recoilYaw = 0;
  private recoilVelYaw = 0;
  private recoilRoll = 0;
  private recoilVelRoll = 0;
  private swayLagX = 0;
  private swayLagY = 0;
  private swayBankRoll = 0;
  private prevYaw = 0;
  private prevPitch = 0;
  private gyroGamma = 0;
  private gyroBaseGamma: number | null = null;

  // Smooth holster-swap-raise weapon switch animation
  private pendingWeaponId: WeaponId | null = null;
  private pendingRealisticId: string | null = null;
  private pendingLoadout: LoadoutMode | null = null;
  private weaponSwitchTimer = 0;
  private weaponSwitchPhase: 'none' | 'drop' | 'raise' = 'none';

  // Red camera-view enemy threat lighting
  private threatLight: THREE.PointLight | null = null;
  private enemyInFov = false;
  private fovThreatLevel = 0;
  private _frustum = new THREE.Frustum();
  private _projScreenMatrix = new THREE.Matrix4();

  // Authoritative Online PvP Multiplayer state (real human players only)
  private onlineRoom: OnlineRoomState | null = null;
  private myPlayerId: string | null = null;
  private myAlive = true;
  private myDeaths = 0;
  private myTeam: TeamId = 'blue';
  private onlinePlayers = new Map<string, RemoteAvatar>();
  private poseSendTimer = 0;

  // AI Tactical Systems (Progression, Proximity, LOS Radar, Jamming, 3D Aura, Pilot Voice)
  private playerLevel = 1;
  private proximityRange = DEFAULT_PROXIMITY_RANGE_M;
  private jammerActiveUntil = 0;
  private jammerCooldown = 0;
  private scanActiveUntil = 0;
  private scanCooldown = 0;
  private auraTargets: ScreenAuraTarget[] = [];
  private tacticalBlips: RadarBlip[] = [];
  private closestEnemyDist: number | null = null;
  private proximityIntensity = 0;
  private enemyBehind = false;
  private radarJammedByEnemy = false;
  private wasJammedByEnemy = false;
  private lastDetectedEnemyCount = 0;
  private lastVibrationMs = 0;
  private lastMyHpSeen = 100;
  private prevAllyHpTotal = -1;
  private tacticalVoiceCaption: string | null = null;
  private tacticalVoiceSeq = 0;
  private tacticalCaptionClearAt = 0;
  private _auraVecHead = new THREE.Vector3();
  private _auraVecFoot = new THREE.Vector3();
  private _losRaycaster = new THREE.Raycaster();
  private _losDir = new THREE.Vector3();
  private pingMs: number | null = null;
  private connectionStatus: ConnectionStatus = 'connecting';
  private onlinePlayersCount = 0;

  // Stats & feedback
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

  // Inputs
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

  // Camera & WebXR AR state
  private cameraStream: MediaStream | null = null;
  private cameraActive = false;
  private arTrackingMode: ArTrackingMode = 'none';
  private webxrSupported = false;
  private xrSession: XRSession | null = null;
  private xrHitTestSource: XRHitTestSource | null = null;
  private xrLocalSpace: XRReferenceSpace | null = null;
  private arSurfaceFound = false;
  private arSurfacePlaced = false;
  private isAiming = false;
  private lastAimNdc = new THREE.Vector2(0, 0);
  private customRayActive = false;
  private lastRayHitType: 'none' | 'mesh_hit' | 'mesh_crit' | 'miss' = 'none';
  private lastRayHitDist: number | null = null;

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
      // MSAA is very expensive on phones; the lower pixel ratio below already keeps edges clean enough
      antialias: !this.isSoftwareGl && !IS_TOUCH_DEVICE,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, IS_TOUCH_DEVICE ? 1.5 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = IS_TOUCH_DEVICE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    this.renderer.setClearColor(0x050912, 1);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.scene = new THREE.Scene();

    // Studio metallic reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(70, width / height, 0.1, 180);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.copy(this.playerPos);

    // Weapon viewmodel rig attached to FPS camera
    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0.32, -0.26, -0.44);
    this.camera.add(this.weaponPivot);
    this.hands = new HandsRig();
    this.weaponPivot.add(this.hands.group);
    // Subtle crimson alert reflection light on gun metal when an enemy enters camera FOV
    this.threatLight = new THREE.PointLight(0xff1e3c, 0, 2.8);
    this.threatLight.position.set(-0.22, 0.25, -0.35);
    this.camera.add(this.threatLight);
    this.scene.add(this.camera);

    // 3-point Sci-Fi studio lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x4b9eff, 0x0f172a, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xeef6ff, 2.1);
    this.keyLight.position.set(14, 26, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = IS_TOUCH_DEVICE ? 512 : 1024;
    this.keyLight.shadow.mapSize.width = shadowRes;
    this.keyLight.shadow.mapSize.height = shadowRes;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    const d = 26;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x00d4ff, 1.35);
    this.rimLight.position.set(-16, 10, -18);
    this.scene.add(this.rimLight);

    // World anchor group (locks to detected floor plane in WebXR AR)
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Ground plane with full PBR maps (visible only in virtual 3D fallback)
    this.floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(36, 64),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.65,
        metalness: 0.35,
        bumpScale: 0.04,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.5,
      }),
    );
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Transparent shadow-catcher ground plane for real-camera & WebXR AR grounding
    this.shadowCatcherMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 48),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.44 }),
    );
    this.shadowCatcherMesh.rotation.x = -Math.PI / 2;
    this.shadowCatcherMesh.position.y = 0.005;
    this.shadowCatcherMesh.receiveShadow = true;
    this.shadowCatcherMesh.visible = false;
    this.worldGroup.add(this.shadowCatcherMesh);

    // WebXR surface hit-test placement reticle
    const reticleGeo = new THREE.RingGeometry(0.22, 0.3, 36).rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.xrReticle = new THREE.Mesh(reticleGeo, reticleMat);
    this.xrReticle.matrixAutoUpdate = false;
    this.xrReticle.visible = false;
    this.scene.add(this.xrReticle);

    // Load all 7 real GLB weapons from fps-weapons-pack-v1.0.0 via GLTFLoader + KTX2Loader
    this.loadAllRealWeapons();

    this.applyArena('room');
    this.setupTitleShowcase();
    void this.probeWebXrSupport();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private async probeWebXrSupport(): Promise<void> {
    const xr = (navigator as unknown as { xr?: XRSystem }).xr;
    if (!xr || typeof xr.isSessionSupported !== 'function') {
      this.webxrSupported = false;
      this.emitHud();
      return;
    }
    try {
      this.webxrSupported = await xr.isSessionSupported('immersive-ar');
    } catch {
      this.webxrSupported = false;
    }
    this.emitHud();
  }

  private setupTitleShowcase(): void {
    this.clearShowcase();
    this.showcaseActive = true;
    this.weaponPivot.visible = false;

    const scout = createEnemyModel('scout');
    scout.group.position.set(-3.2, 0, -5.8);
    scout.group.rotation.y = 0.42;

    const assault = createEnemyModel('assault');
    assault.group.position.set(0.2, 0, -7.8);
    assault.group.rotation.y = -0.08;

    const drone = createEnemyModel('drone');
    drone.group.position.set(3.4, 2.75, -5.5);
    drone.group.rotation.y = -0.45;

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

    this.floorPbr?.dispose();
    this.floorPbr = createArenaFloorPbr(
      arenaId,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    floorMat.map = this.floorPbr.map;
    floorMat.bumpMap = this.floorPbr.bumpMap;
    floorMat.roughnessMap = this.floorPbr.roughnessMap;
    floorMat.emissiveMap = this.floorPbr.emissiveMap;
    floorMat.emissiveIntensity = 0;
    floorMat.needsUpdate = true;

    this.keyLight.color.setHex(cfg.keyLightColor);
    this.keyLight.intensity = cfg.keyLightIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.accentColor);

    if (this.arenaGroup) {
      this.scene.remove(this.arenaGroup);
      this.arenaGroup = null;
    }
    const arenaData = buildArenaData(arenaId);
    this.arenaGroup = arenaData.group;
    this.arenaColliders = arenaData.colliders;
    this.coverNodes = arenaData.coverNodes;
    this.wallHitMeshes = arenaData.wallHitMeshes;
    this.scene.add(this.arenaGroup);

    this.syncCameraVisualMode();
  }

  private syncCameraVisualMode(): void {
    const cfg = ARENAS[this.arenaId];
    const inAr = this.cameraActive || this.arTrackingMode === 'webxr';
    if (inAr) {
      this.renderer.setClearColor(0x000000, 0);
      this.scene.background = null;
      this.scene.fog = null;
      this.floorMesh.visible = false;
      this.shadowCatcherMesh.visible = true;
      if (this.arenaGroup) this.arenaGroup.visible = false;
      // Neutral indoor/daylight balance so PBR mechs match live camera feed
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0x6b7280);
      this.hemiLight.intensity = 1.15;
      this.keyLight.color.setHex(0xfff8ec);
      this.keyLight.intensity = 1.9;
      this.rimLight.intensity = 0.6;
    } else {
      this.renderer.setClearColor(cfg.fogColor, 1);
      this.scene.background = new THREE.Color(cfg.fogColor);
      this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
      this.floorMesh.visible = true;
      this.shadowCatcherMesh.visible = false;
      if (this.arenaGroup) this.arenaGroup.visible = true;
      this.hemiLight.color.setHex(cfg.hemiSky);
      this.hemiLight.groundColor.setHex(cfg.hemiGround);
      this.hemiLight.intensity = cfg.hemiIntensity;
      this.keyLight.color.setHex(cfg.keyLightColor);
      this.keyLight.intensity = cfg.keyLightIntensity;
      this.rimLight.intensity = 1.35;
    }
  }

  public async startWebXrSession(domOverlayEl?: HTMLElement | null): Promise<boolean> {
    const xr = (navigator as unknown as { xr?: XRSystem }).xr;
    if (!xr || !this.webxrSupported) {
      this.callbacks.onCameraError('جهازك أو المتصفح لا يدعم WebXR؛ سيتم استخدام وضع الكاميرا الخلفية + الجيروسكوب.');
      return false;
    }
    try {
      this.stopCamera();
      const sessionInit: XRSessionInit = {
        requiredFeatures: ['local-floor', 'hit-test'],
        optionalFeatures: domOverlayEl
          ? ['dom-overlay', 'light-estimation']
          : ['light-estimation'],
        ...(domOverlayEl ? { domOverlay: { root: domOverlayEl } } : {}),
      };
      const session = await xr.requestSession('immersive-ar', sessionInit);
      this.xrSession = session;
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local-floor');
      await this.renderer.xr.setSession(session);

      this.arTrackingMode = 'webxr';
      this.cameraActive = true;
      this.arSurfaceFound = false;
      this.arSurfacePlaced = false;
      this.xrReticle.visible = false;

      const viewerSpace = await session.requestReferenceSpace('viewer');
      this.xrLocalSpace = await session.requestReferenceSpace('local-floor');
      this.xrHitTestSource = (await session.requestHitTestSource?.({ space: viewerSpace })) ?? null;

      session.addEventListener('end', () => {
        this.xrHitTestSource = null;
        this.xrLocalSpace = null;
        this.xrSession = null;
        this.renderer.xr.setAnimationLoop(null);
        this.renderer.xr.enabled = false;
        this.xrReticle.visible = false;
        this.arTrackingMode = 'none';
        this.cameraActive = false;
        this.arSurfaceFound = false;
        this.arSurfacePlaced = false;
        this.worldGroup.position.set(0, 0, 0);
        this.syncCameraVisualMode();
        this.emitHud();
        this.scheduleNextFrame();
      });

      this.syncCameraVisualMode();
      cancelAnimationFrame(this.rafId);
      window.clearTimeout(this.rafId);
      this.renderer.setAnimationLoop((time, frame) => this.tickXr(time, frame));
      this.emitHud();
      return true;
    } catch {
      this.callbacks.onCameraError('تعذر بدء جلسة WebXR ARCore على هذا الجهاز. تم التبديل إلى الكاميرا الخلفية المباشرة.');
      return false;
    }
  }

  public async stopWebXrSession(): Promise<void> {
    if (this.xrSession) {
      await this.xrSession.end().catch(() => {});
    }
  }

  public placeArArenaAtReticle(): boolean {
    if (this.arTrackingMode !== 'webxr' || !this.arSurfaceFound) return false;
    const p = _vec3A;
    p.setFromMatrixPosition(this.xrReticle.matrix);
    this.worldGroup.position.copy(p);
    this.arSurfacePlaced = true;
    this.xrReticle.visible = false;
    soundEngine.playWaveClear();
    this.triggerWaveBanner('تم تثبيت ساحة القتال على الأرض الحقيقية!');
    this.emitHud();
    return true;
  }

  public setAiming(active: boolean): void {
    this.isAiming = active;
    this.emitHud();
  }

  public fireAtScreenPoint(clientX: number, clientY: number): void {
    if (this.phase !== 'playing') return;
    if (this.arTrackingMode === 'webxr' && !this.arSurfacePlaced) {
      this.placeArArenaAtReticle();
      return;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.lastAimNdc.set(nx, ny);
    this.customRayActive = true;
    this.tryFire();
    this.customRayActive = false;
  }

  public getArDiagnostics(): ArDiagnostics {
    const stream = this.cameraStream;
    const videoTrack = stream?.getVideoTracks()[0];
    const cameraStreamActive = Boolean(videoTrack && videoTrack.readyState === 'live');
    const virtualBgHidden =
      this.scene.background === null &&
      !this.floorMesh.visible &&
      (!this.arenaGroup || !this.arenaGroup.visible);
    return {
      cameraStreamActive,
      cameraTrackLabel: videoTrack?.label || 'none',
      virtualBgHidden,
      shadowCatcherVisible: this.shadowCatcherMesh.visible,
      webxrSupported: this.webxrSupported,
      webxrDepthApiPresent: typeof window !== 'undefined' && 'XRDepthInformation' in window,
      depthOcclusionActive: false, // Not implemented in WebGL pass-through; requires Unity AROcclusionManager or active depth shader
      arTrackingMode: this.arTrackingMode,
      arSurfaceFound: this.arSurfaceFound,
      arSurfacePlaced: this.arSurfacePlaced,
      gyroAvailable: typeof DeviceOrientationEvent !== 'undefined',
      gyroActive: this.gyroActive,
      strictMeshRaycastInAr: true,
      enemiesLive: Array.from(this.onlinePlayers.values()).filter((p) => p.alive).length,
      lastRayHitType: this.lastRayHitType,
      lastRayHitDist: this.lastRayHitDist,
      persistentAnchorsSupported: false, // Requires native ARCore Cloud Anchors / persistent anchors
    };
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
      if (this.arTrackingMode !== 'webxr') {
        this.arTrackingMode = 'camera_gyro';
      }
      this.syncCameraVisualMode();
      // Auto-enable gyroscope when entering real camera pass-through mode on mobile
      if (!this.gyroActive && typeof DeviceOrientationEvent !== 'undefined') {
        void this.setGyroEnabled(true);
      }
      this.emitHud();
      return true;
    } catch {
      this.cameraActive = false;
      if (this.arTrackingMode !== 'webxr') this.arTrackingMode = 'none';
      this.syncCameraVisualMode();
      this.callbacks.onCameraError('تعذر تشغيل الكاميرا (تحقق من الأذونات). تعمل اللعبة في وضع العرض الافتراضي.');
      this.emitHud();
      return false;
    }
  }

  private stopCamera(): void {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach((t) => t.stop());
      this.cameraStream = null;
    }
    if (this.videoEl) this.videoEl.srcObject = null;
    this.cameraActive = false;
    if (this.arTrackingMode === 'camera_gyro') {
      this.arTrackingMode = 'none';
    }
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

  public setMoveInput(x: number, y: number): void {
    this.moveInput.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  public setStrafe(dir: number): void {
    this.moveInput.x = THREE.MathUtils.clamp(dir, -1, 1);
  }

  public triggerDash(): void {
    if (this.phase !== 'playing' || this.dashCooldown > 0) return;
    const dx = this.moveInput.x || (this.heldKeys.has('KeyD') ? 1 : 0) - (this.heldKeys.has('KeyA') ? 1 : 0);
    const dy = this.moveInput.y || (this.heldKeys.has('KeyW') ? 1 : 0) - (this.heldKeys.has('KeyS') ? 1 : 0);
    if (Math.hypot(dx, dy) > 0.1) {
      this.dashDir.set(dx, dy).normalize();
    } else {
      this.dashDir.set(0, -1); // quick back-dash dodge!
    }
    this.dashTimer = 0.2;
    this.dashCooldown = 1.4;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
    soundEngine.playClick();
  }

  public recenterArAnchor(): void {
    this.gyroBaseAlpha = null;
    this.gyroBaseBeta = null;
    this.targetYaw = 0;
    this.targetPitch = 0.02;
    soundEngine.playClick();
    this.triggerWaveBanner('تم تثبيت اتجاه ساحة المعركة');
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
    if (opts.activeLoadout) this.activeLoadout = opts.activeLoadout;
    if (opts.unlockedRealistic && opts.unlockedRealistic.length > 0) {
      this.unlockedRealistic = opts.unlockedRealistic.slice();
    }
    if (opts.realisticWeaponId) {
      this.realisticWeaponId = opts.realisticWeaponId;
    }
    if (opts.realisticUpgrades) {
      this.realisticUpgrades = { ...opts.realisticUpgrades };
    }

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

    this.playerPos.set(0, 1.68, 4.8);
    this.moveInput.set(0, 0);
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.yaw = 0;
    this.pitch = 0.02;
    this.prevYaw = 0;
    this.prevPitch = 0.02;
    this.targetYaw = 0;
    this.targetPitch = 0.02;
    this.recoilPosZ = 0;
    this.recoilVelZ = 0;
    this.recoilPitch = 0;
    this.recoilVelPitch = 0;
    this.recoilYaw = 0;
    this.recoilVelYaw = 0;
    this.recoilRoll = 0;
    this.recoilVelRoll = 0;
    this.swayLagX = 0;
    this.swayLagY = 0;
    this.swayBankRoll = 0;
    this.gyroBaseGamma = null;
    this.weaponSwitchPhase = 'none';
    this.pendingWeaponId = null;
    this.pendingRealisticId = null;
    this.pendingLoadout = null;
    this.enemyInFov = false;
    this.fovThreatLevel = 0;
    this.camera.position.copy(this.playerPos);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.weaponPivot.visible = true;

    this.weaponId = opts.weaponId;
    this.equipActiveWeaponVisual();
    const startStats = this.getActiveWeaponStats();
    this.ammo = startStats.magSize;
    this.myAlive = true;
    this.myDeaths = 0;
    this.phase = 'playing';
    if (opts.mode === 'tdm') {
      this.triggerWaveBanner('فريق ضد فريق (TDM) — لاعبون حقيقيون فقط');
    } else if (opts.mode === 'ffa') {
      this.triggerWaveBanner('الكل ضد الكل (FFA) — لاعبون حقيقيون فقط');
    } else {
      this.triggerWaveBanner('ساحة القتال المباشرة أونلاين');
    }
    this.emitHud();
  }

  public setConnectionInfo(
    status: ConnectionStatus,
    pingMs: number | null,
    onlineCount: number,
  ): void {
    this.connectionStatus = status;
    this.pingMs = pingMs;
    this.onlinePlayersCount = onlineCount;
    if (this.phase === 'title' || this.phase === 'paused') {
      this.emitHud();
    }
  }

  private createNameplateSprite(name: string, colorHex: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(5, 9, 18, 0.72)';
      ctx.fillRect(16, 12, 224, 40);
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(16, 12, 224, 40);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 26px "Cairo", "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.slice(0, 14), 128, 33);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.4, 0.35, 1);
    sprite.position.set(0, 2.38, 0);
    return sprite;
  }

  private mountRemoteWeapon(avatar: RemoteAvatar, loadout: LoadoutMode, weaponId: WeaponId, realisticId: string): void {
    const key = loadout === 'realistic' ? `r:${realisticId}` : `s:${weaponId}`;
    if (avatar.mountedWeaponKey === key) return;
    avatar.mountedWeaponKey = key;

    const rightElbow = avatar.bundle.rightElbow;
    if (!rightElbow) return;

    // Hide the built-in placeholder rifle mesh while keeping muzzlePoint visible
    rightElbow.children.forEach((child) => {
      if (child instanceof THREE.Group && child !== avatar.mountedWeaponObj) {
        child.visible = false;
      }
    });
    avatar.bundle.muzzlePoint.position.set(0, 0.04, 0.72);
    rightElbow.add(avatar.bundle.muzzlePoint);

    const applyLoaded = (group: THREE.Group, targetLen: number) => {
      if (avatar.mountedWeaponKey !== key || this.isDisposed) return;
      if (avatar.mountedWeaponObj) {
        rightElbow.remove(avatar.mountedWeaponObj);
        avatar.mountedWeaponObj = null;
      }
      // shop weapon models orient horizontally along +X; rotate -PI/2 so barrel points down +Z (soldier forward)
      const holder = new THREE.Group();
      group.rotation.y = -Math.PI / 2;
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const longest = Math.max(size.x, size.y, size.z, 0.001);
      const scale = targetLen / longest;
      group.scale.multiplyScalar(scale);
      holder.add(group);
      holder.position.set(-0.08, 0.05, 0.34);
      rightElbow.add(holder);
      avatar.mountedWeaponObj = holder;
    };

    if (loadout === 'realistic') {
      loadRealisticShopModel(this.renderer, realisticId)
        .then(({ group }) => applyLoaded(group, 0.78))
        .catch(() => {});
    } else {
      loadShopWeaponModel(this.renderer, weaponId)
        .then(({ group }) => applyLoaded(group, 0.8))
        .catch(() => {});
    }
  }

  private applyAvatarTint(avatar: RemoteAvatar, p: OnlinePlayerState, isTdm: boolean): void {
    const tintStr = isTdm ? (p.team === 'blue' ? '#00B4FF' : '#FF2E54') : p.color;
    const tintHex = new THREE.Color(tintStr).getHex();
    for (const m of avatar.bundle.bodyMaterials) {
      m.color.setHex(tintHex);
      m.emissive.setHex(tintHex);
      m.emissiveIntensity = 0.24;
    }
    avatar.bundle.telegraphMaterial.color.setHex(tintHex);
    avatar.bundle.telegraphMaterial.emissive.setHex(tintHex);
    avatar.bundle.hitMeshes.forEach((hm) => {
      hm.userData.onlinePlayerId = p.id;
      hm.userData.onlineTeam = p.team;
    });
    if (avatar.nameText !== p.name || avatar.color !== tintStr) {
      avatar.bundle.group.remove(avatar.nameSprite);
      (avatar.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
      (avatar.nameSprite.material as THREE.SpriteMaterial).dispose();
      avatar.nameSprite = this.createNameplateSprite(p.name, tintStr);
      avatar.bundle.group.add(avatar.nameSprite);
      avatar.nameText = p.name;
      avatar.color = tintStr;
    }
  }

  public syncOnlineRoom(room: OnlineRoomState | null, myPlayerId: string | null): void {
    this.onlineRoom = room;
    this.myPlayerId = myPlayerId;
    if (!room) return;

    const isTdm = room.matchMode === 'tdm';
    const me = myPlayerId ? room.players.find((p) => p.id === myPlayerId) : null;
    if (me) {
      this.hp = me.hp;
      this.maxHp = me.maxHp || 100;
      this.kills = me.kills;
      this.myDeaths = me.deaths;
      this.score = me.score;
      this.myTeam = me.team;
      this.myAlive = me.alive;
    }

    const incomingIds = new Set(room.players.map((p) => p.id));
    for (const [pid, avatar] of this.onlinePlayers.entries()) {
      if (!incomingIds.has(pid) || pid === myPlayerId) {
        this.worldGroup.remove(avatar.bundle.group);
        (avatar.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
        (avatar.nameSprite.material as THREE.SpriteMaterial).dispose();
        this.onlinePlayers.delete(pid);
      }
    }

    for (const p of room.players) {
      if (p.id === myPlayerId) continue;
      let avatar = this.onlinePlayers.get(p.id);
      const tintStr = isTdm ? (p.team === 'blue' ? '#00B4FF' : '#FF2E54') : p.color;
      if (!avatar) {
        const bundle = createEnemyModel('assault');
        const nameSprite = this.createNameplateSprite(p.name, tintStr);
        bundle.group.add(nameSprite);
        bundle.hpBarHolder.position.y = 2.08;
        bundle.group.position.set(p.x, p.y, p.z);
        this.worldGroup.add(bundle.group);
        avatar = {
          id: p.id,
          bundle,
          nameSprite,
          nameText: p.name,
          team: p.team,
          color: tintStr,
          loadout: p.loadout,
          weaponId: p.weaponId,
          realisticWeaponId: p.realisticWeaponId,
          mountedWeaponKey: '',
          mountedWeaponObj: null,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetYaw: p.yaw,
          targetPitch: p.pitch,
          moveSpeed: p.moveSpeed,
          alive: p.alive,
          connected: p.connected,
          hp: p.hp,
          maxHp: p.maxHp || 100,
          walkCycle: Math.random() * Math.PI * 2,
          hitFlashRemaining: 0,
          deathTimer: 0,
          stunUntil: p.stunUntil,
          jammedUntil: p.jammedUntil ?? 0,
          lastFiredMs: p.lastFiredMs ?? 0,
        };
        this.onlinePlayers.set(p.id, avatar);
        this.applyAvatarTint(avatar, p, isTdm);
        this.mountRemoteWeapon(avatar, p.loadout, p.weaponId, p.realisticWeaponId);
      } else {
        const wasAlive = avatar.alive;
        avatar.targetPos.set(p.x, p.y, p.z);
        avatar.targetYaw = p.yaw;
        avatar.targetPitch = p.pitch;
        avatar.moveSpeed = p.moveSpeed;
        avatar.alive = p.alive;
        avatar.connected = p.connected;
        avatar.hp = p.hp;
        avatar.maxHp = p.maxHp || 100;
        avatar.team = p.team;
        avatar.loadout = p.loadout;
        avatar.weaponId = p.weaponId;
        avatar.realisticWeaponId = p.realisticWeaponId;
        avatar.stunUntil = p.stunUntil;
        avatar.jammedUntil = p.jammedUntil ?? 0;
        avatar.lastFiredMs = p.lastFiredMs ?? 0;
        if (wasAlive && !p.alive) {
          avatar.deathTimer = 1.1;
        } else if (!wasAlive && p.alive) {
          avatar.deathTimer = 0;
          avatar.bundle.rigRoot.rotation.x = 0;
          avatar.bundle.rigRoot.position.y = 0;
          avatar.bundle.group.position.set(p.x, p.y, p.z);
          avatar.bundle.group.visible = true;
        }
        this.applyAvatarTint(avatar, p, isTdm);
        this.mountRemoteWeapon(avatar, p.loadout, p.weaponId, p.realisticWeaponId);
        avatar.bundle.hpBarFill.scale.x = Math.max(0.01, p.hp / (p.maxHp || 100));
        avatar.bundle.hpBarHolder.visible = p.alive;
      }
    }
  }

  public setPlayerLevel(level: number): void {
    this.playerLevel = Math.max(1, Math.floor(level || 1));
  }

  public setProximityRange(meters: number): void {
    this.proximityRange = Math.max(10, Math.min(50, Math.round(meters || DEFAULT_PROXIMITY_RANGE_M)));
  }

  private emitTacticalCallout(callout: TacticalCallout, force = false): void {
    if (tacticalVoice.speak(callout, force)) {
      this.tacticalVoiceCaption = callout;
      this.tacticalVoiceSeq += 1;
      this.tacticalCaptionClearAt = Date.now() + 2800;
    }
  }

  public announceVictory(): void {
    this.emitTacticalCallout('Victory!', true);
  }

  public triggerRadarJammer(): void {
    if (this.phase !== 'playing' || !this.myAlive) return;
    const cfg = getTacticalAbilitiesForLevel(this.playerLevel);
    if (!cfg.jammerUnlocked || this.jammerCooldown > 0) return;
    const now = Date.now();
    const durMs = cfg.jammerDurationSec * 1000;
    this.jammerActiveUntil = now + durMs;
    this.jammerCooldown = cfg.jammerCooldownSec;
    tacticalVoice.playRadarInterference();
    this.callbacks.onPvpJammer?.(durMs);
    this.spawnFloatingBanner('تم تفعيل تشويش الرادار');
  }

  public triggerTacticalScan(): void {
    if (this.phase !== 'playing' || !this.myAlive) return;
    const cfg = getTacticalAbilitiesForLevel(this.playerLevel);
    if (!cfg.scanUnlocked || this.scanCooldown > 0) return;
    this.scanActiveUntil = Date.now() + cfg.scanDurationSec * 1000;
    this.scanCooldown = cfg.scanCooldownSec;
    soundEngine.playWaveClear();
    this.spawnFloatingBanner('تم تفعيل المسح التكتيكي');
  }

  private spawnFloatingBanner(text: string): void {
    this.waveBanner = text;
    this.waveBannerSeq += 1;
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    if (this.wallHitMeshes.length === 0) return true;
    const dist = from.distanceTo(to);
    if (dist < 1.2) return true;
    this._losDir.subVectors(to, from).normalize();
    this._losRaycaster.set(from, this._losDir);
    this._losRaycaster.far = dist - 0.35;
    const hits = this._losRaycaster.intersectObjects(this.wallHitMeshes, true);
    return hits.length === 0;
  }

  public spawnRemoteShot(
    shooterId: string,
    colorStr: string,
    loadout: LoadoutMode,
    weaponId: string,
    end: [number, number, number],
  ): void {
    const avatar = this.onlinePlayers.get(shooterId);
    const start = new THREE.Vector3();
    if (avatar) {
      avatar.bundle.muzzlePoint.getWorldPosition(start);
    } else {
      start.set(0, 1.5, -5);
    }
    const target = new THREE.Vector3(end[0], end[1], end[2]);
    const colorHex = new THREE.Color(colorStr).getHex();
    const radius =
      loadout === 'realistic'
        ? 0.028
        : weaponId === 'rocket' || weaponId === 'boss'
          ? 0.095
          : weaponId === 'plasma'
            ? 0.085
            : weaponId === 'ion'
              ? 0.055
              : 0.036;
    this.spawnMovingBolt(start, target, colorHex, radius, 0.12);
    soundEngine.playEnemyShot(this.computePan(start));
  }

  public handlePlayerDamaged(data: {
    shooterId: string;
    victimId: string;
    damage: number;
    hp: number;
    isCrit: boolean;
  }): void {
    if (data.victimId === this.myPlayerId) {
      this.hp = Math.max(0, data.hp);
      this.shieldRegenDelay = 3.2;
      this.damageFlashSeq += 1;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
      soundEngine.playPlayerHurt();
      return;
    }

    const avatar = this.onlinePlayers.get(data.victimId);
    if (avatar) {
      avatar.hp = Math.max(0, data.hp);
      avatar.hitFlashRemaining = 0.1;
      avatar.bundle.hpBarFill.scale.x = Math.max(0.01, avatar.hp / (avatar.maxHp || 100));
      if (data.shooterId === this.myPlayerId) {
        this.shotsHit += 1;
        if (data.isCrit) this.crits += 1;
        this.hitMarker = data.hp <= 0 ? 'kill' : data.isCrit ? 'crit' : 'hit';
        this.hitMarkerSeq += 1;
        soundEngine.playHit(data.isCrit, this.computePan(avatar.bundle.group.position));
        const screen = this.projectToScreen(avatar.bundle.group.position, 2.0);
        if (screen) {
          this.popups.push({
            id: this.nextPopupId++,
            text: data.isCrit ? `${data.damage}!` : `${data.damage}`,
            x: screen.x + (Math.random() - 0.5) * 3,
            y: screen.y,
            color: data.isCrit ? '#FACC15' : '#FFFFFF',
            isCrit: data.isCrit,
            life: 0.72,
          });
          if (this.popups.length > 14) this.popups.shift();
        }
      }
    }
  }

  public handlePlayerKilled(killerId: string, victimId: string, killerName: string, victimName: string): void {
    if (victimId === this.myPlayerId) {
      this.myAlive = false;
      this.hp = 0;
      this.isFiringHeld = false;
      this.triggerWaveBanner(`أُقصيت بواسطة ${killerName}`);
      soundEngine.playExplosion(false);
    } else {
      const avatar = this.onlinePlayers.get(victimId);
      if (avatar) {
        avatar.alive = false;
        avatar.deathTimer = 1.1;
        const pos = avatar.bundle.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
        this.spawnBurst(pos, 0xff2e54, 20);
        this.spawnShockRing(pos, 0xff2e54, 3.0, 0.35);
        soundEngine.playExplosion(false, this.computePan(pos));
      }
      if (killerId === this.myPlayerId) {
        this.hitstopTimer = 0.032;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.16);
        this.energy = Math.min(this.maxEnergy, this.energy + 18);
        this.popups.push({
          id: this.nextPopupId++,
          text: `إقصاء ${victimName}`,
          x: 50,
          y: 34,
          color: '#00D4FF',
          isCrit: true,
          life: 1.0,
        });
      }
    }
  }

  public handlePlayerRespawned(playerId: string, x: number, y: number, z: number, hp: number): void {
    if (playerId === this.myPlayerId) {
      this.myAlive = true;
      this.hp = hp;
      this.shield = this.maxShield;
      this.playerPos.set(x, 1.68, z);
      this.camera.position.set(x, 1.68, z);
      this.ammo = this.getActiveWeaponStats().magSize;
      this.isReloading = false;
      this.triggerWaveBanner('عدت إلى المعركة!');
      return;
    }
    const avatar = this.onlinePlayers.get(playerId);
    if (avatar) {
      avatar.alive = true;
      avatar.hp = hp;
      avatar.deathTimer = 0;
      avatar.targetPos.set(x, y, z);
      avatar.bundle.group.position.set(x, y, z);
      avatar.bundle.rigRoot.rotation.x = 0;
      avatar.bundle.rigRoot.position.y = 0;
      avatar.bundle.group.visible = true;
      avatar.bundle.hpBarHolder.visible = true;
      avatar.bundle.hpBarFill.scale.x = 1;
    }
  }

  public triggerRemoteEmpAt(x: number, z: number, playerName: string): void {
    this.empFlashSeq += 1;
    soundEngine.playEmp();
    this.spawnShockRing(new THREE.Vector3(x, 0.18, z), 0x00d4ff, 21, 0.65);
    this.triggerWaveBanner(`نبضة EMP من ${playerName}`);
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
        // Ignore in sandboxed iframe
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

  private getActiveWeaponStats(): ComputedWeaponStats {
    if (this.activeLoadout === 'realistic') {
      return computeRealisticStats(
        this.realisticWeaponId,
        this.realisticUpgrades[this.realisticWeaponId],
      );
    }
    return computeWeaponStats(this.weaponId, this.upgrades[this.weaponId]);
  }

  private getActiveWeaponColorHex(): number {
    if (this.activeLoadout === 'realistic') {
      return getRealisticWeapon(this.realisticWeaponId).colorHex;
    }
    return WEAPONS[this.weaponId].colorHex;
  }

  private getActiveWeaponColor(): string {
    if (this.activeLoadout === 'realistic') {
      return getRealisticWeapon(this.realisticWeaponId).color;
    }
    return WEAPONS[this.weaponId].color;
  }

  private getActiveWeaponNameAr(): string {
    if (this.activeLoadout === 'realistic') {
      return getRealisticWeapon(this.realisticWeaponId).nameAr;
    }
    return WEAPONS[this.weaponId].nameAr;
  }

  private ensureRealisticWeaponLoaded(id: string): void {
    if (this.realisticWeaponViews.has(id) || this.realisticLoadingIds.has(id)) return;
    this.realisticLoadingIds.add(id);
    loadRealisticFpsBundle(this.renderer, id)
      .then((bundle) => {
        this.realisticLoadingIds.delete(id);
        if (this.isDisposed) return;
        const prev = this.realisticWeaponViews.get(id);
        if (prev) {
          this.weaponPivot.remove(prev.group);
        }
        const shouldShow =
          this.activeLoadout === 'realistic' && this.realisticWeaponId === id;
        bundle.group.visible = shouldShow;
        this.weaponPivot.add(bundle.group);
        this.realisticWeaponViews.set(id, bundle);
        if (shouldShow) {
          this.currentWeaponView = bundle;
        }
      })
      .catch((err) => {
        this.realisticLoadingIds.delete(id);
        console.error(`[LaserWarsEngine] Failed to load realistic weapon "${id}":`, err);
      });
  }

  private loadAllRealWeapons(): void {
    for (const wid of WEAPON_ORDER) {
      loadFpsWeaponBundle(this.renderer, wid)
        .then((bundle) => {
          if (this.isDisposed) return;
          const prev = this.weaponViews.get(wid);
          if (prev) {
            this.weaponPivot.remove(prev.group);
          }
          const shouldShow = this.activeLoadout === 'scifi' && wid === this.weaponId;
          bundle.group.visible = shouldShow;
          this.weaponPivot.add(bundle.group);
          this.weaponViews.set(wid, bundle);
          if (shouldShow) {
            this.currentWeaponView = bundle;
          }
        })
        .catch((err) => {
          console.error(`[LaserWarsEngine] Failed to load real GLB weapon "${wid}":`, err);
        });
    }
    // Preload starter realistic weapon silently for fast switching
    this.ensureRealisticWeaponLoaded(this.realisticWeaponId);
  }

  public syncLoadout(opts: {
    activeLoadout: LoadoutMode;
    unlockedWeapons: WeaponId[];
    selectedWeapon: WeaponId;
    upgrades: Record<WeaponId, WeaponUpgradeState>;
    unlockedRealistic: string[];
    selectedRealistic: string;
    realisticUpgrades: Record<string, WeaponUpgradeState>;
  }): void {
    this.activeLoadout = opts.activeLoadout;
    this.unlockedWeapons = opts.unlockedWeapons.slice();
    this.upgrades = opts.upgrades;
    this.weaponId = opts.unlockedWeapons.includes(opts.selectedWeapon)
      ? opts.selectedWeapon
      : opts.unlockedWeapons[0] ?? 'laser';

    this.unlockedRealistic = opts.unlockedRealistic.length > 0
      ? opts.unlockedRealistic.slice()
      : ['Pistol_1'];
    this.realisticWeaponId = this.unlockedRealistic.includes(opts.selectedRealistic)
      ? opts.selectedRealistic
      : this.unlockedRealistic[0];
    this.realisticUpgrades = { ...opts.realisticUpgrades };

    this.pendingWeaponId = null;
    this.pendingRealisticId = null;
    this.pendingLoadout = null;
    this.weaponSwitchPhase = 'none';
    this.isReloading = false;
    this.reloadTimer = 0;

    this.equipActiveWeaponVisual();
    this.ammo = this.getActiveWeaponStats().magSize;
    this.emitHud();
  }

  public syncInventory(
    unlockedWeapons: WeaponId[],
    upgrades: Record<WeaponId, WeaponUpgradeState>,
    equipId?: WeaponId,
  ): void {
    this.unlockedWeapons = unlockedWeapons.slice();
    this.upgrades = upgrades;
    if (equipId && unlockedWeapons.includes(equipId)) {
      this.activeLoadout = 'scifi';
      this.weaponId = equipId;
      this.pendingWeaponId = null;
      this.pendingRealisticId = null;
      this.pendingLoadout = null;
      this.weaponSwitchPhase = 'none';
      this.equipActiveWeaponVisual();
      const stats = this.getActiveWeaponStats();
      this.ammo = stats.magSize;
      this.isReloading = false;
      this.reloadTimer = 0;
    } else if (!this.unlockedWeapons.includes(this.weaponId) && this.unlockedWeapons.length > 0) {
      this.weaponId = this.unlockedWeapons[0];
      this.equipActiveWeaponVisual();
    }
    this.emitHud();
  }

  private equipActiveWeaponVisual(): void {
    const showSciFi = this.activeLoadout === 'scifi';
    this.weaponViews.forEach((v, id) => {
      v.group.visible = showSciFi && id === this.weaponId;
    });
    this.realisticWeaponViews.forEach((v, id) => {
      v.group.visible = !showSciFi && id === this.realisticWeaponId;
    });
    if (showSciFi) {
      this.currentWeaponView = this.weaponViews.get(this.weaponId) ?? null;
    } else {
      this.ensureRealisticWeaponLoaded(this.realisticWeaponId);
      this.currentWeaponView = this.realisticWeaponViews.get(this.realisticWeaponId) ?? null;
    }
    if (showSciFi) {
      this.hands.disable();
    } else {
      const hc = getRealisticWeapon(this.realisticWeaponId);
      this.hands.configure(handsStyleFor(hc.category), hc.fpsLength);
    }
  }

  public equipWeapon(wid: WeaponId): void {
    if (!this.unlockedWeapons.includes(wid)) return;
    if (this.activeLoadout === 'scifi' && wid === this.weaponId && this.weaponSwitchPhase === 'none') return;
    // Start crisp holster-drop-swap-raise animation
    this.pendingLoadout = 'scifi';
    this.pendingWeaponId = wid;
    this.pendingRealisticId = null;
    this.weaponSwitchPhase = 'drop';
    soundEngine.playDraw();
    this.weaponSwitchTimer = 0.14;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.28;
    soundEngine.playClick();
    this.emitHud();
  }

  public equipRealisticWeapon(weaponId: string): void {
    if (!this.unlockedRealistic.includes(weaponId)) return;
    if (this.activeLoadout === 'realistic' && weaponId === this.realisticWeaponId && this.weaponSwitchPhase === 'none') {
      return;
    }
    this.ensureRealisticWeaponLoaded(weaponId);
    this.pendingLoadout = 'realistic';
    this.pendingRealisticId = weaponId;
    this.pendingWeaponId = null;
    this.weaponSwitchPhase = 'drop';
    soundEngine.playDraw();
    this.weaponSwitchTimer = 0.14;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.28;
    soundEngine.playClick();
    this.emitHud();
  }

  public cycleWeapon(dir: 1 | -1 = 1): void {
    if (this.activeLoadout === 'realistic') {
      if (this.unlockedRealistic.length <= 1) return;
      const idx = Math.max(0, this.unlockedRealistic.indexOf(this.realisticWeaponId));
      const next = (idx + dir + this.unlockedRealistic.length) % this.unlockedRealistic.length;
      this.equipRealisticWeapon(this.unlockedRealistic[next]);
      return;
    }
    if (this.unlockedWeapons.length <= 1) return;
    const idx = this.unlockedWeapons.indexOf(this.weaponId);
    const next = (idx + dir + this.unlockedWeapons.length) % this.unlockedWeapons.length;
    this.equipWeapon(this.unlockedWeapons[next]);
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
    const stats = this.getActiveWeaponStats();
    if (this.ammo >= stats.magSize) return;
    this.isReloading = true;
    this.reloadTimer = stats.reloadTime;
    this.reloadTotal = Math.max(0.5, stats.reloadTime);
    soundEngine.playReloadKind(
      this.activeLoadout === 'realistic' ? gunKindFor(getRealisticWeapon(this.realisticWeaponId).category) : 'generic',
      this.reloadTotal,
    );
    this.emitHud();
  }

  public triggerEmp(): void {
    if (this.phase !== 'playing' || !this.myAlive) return;
    if (this.energy < 50 || this.empCooldown > 0) return;

    this.energy -= 50;
    this.empCooldown = 7.0;
    this.empFlashSeq += 1;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
    soundEngine.playEmp();

    this.spawnShockRing(new THREE.Vector3(this.playerPos.x, 0.18, this.playerPos.z), 0x00d4ff, 21, 0.65);
    this.callbacks.onPvpEmp?.();
    this.emitHud();
  }

  private startWave(waveNum: number): void {
    this.wave = waveNum;
    const queue: EnemyType[] = [];
    const baseCount = Math.min(18, 3 + waveNum * 2);

    for (let i = 0; i < baseCount; i++) {
      const r = Math.random();
      if (waveNum >= 3 && r > 0.7) queue.push('assault');
      else if (waveNum >= 2 && r > 0.4) queue.push('drone');
      else queue.push('scout');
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
    this.spawnTimer = 0.35;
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

    // Spawn around real room perimeter in AR mode so robots feel physically present
    const inAr = this.cameraActive || this.arTrackingMode === 'webxr';
    const angle = (Math.random() - 0.5) * Math.PI * (inAr ? 1.15 : 1.4);
    const radius = inAr
      ? (type === 'boss' ? 8.5 : 4.8 + Math.random() * 4.5)
      : (type === 'boss' ? 16.5 : 14 + Math.random() * 6);
    const y = type === 'drone' ? (inAr ? 1.65 + Math.random() * 0.75 : 2.6 + Math.random() * 1.2) : 0;
    const sx = THREE.MathUtils.clamp(Math.sin(angle) * radius, inAr ? -10 : -19, inAr ? 10 : 19);
    const sz = THREE.MathUtils.clamp(-Math.cos(angle) * radius, inAr ? -11 : -19, inAr ? -2.8 : 14);

    if (inAr) {
      bundle.group.scale.setScalar(type === 'boss' ? 0.62 : 0.72);
    }
    bundle.group.position.set(sx, y, sz);
    this.worldGroup.add(bundle.group);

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
      fireCooldown: 1.2 + Math.random() * 1.6,
      windupRemaining: 0,
      stunRemaining: 0,
      slowRemaining: 0,
      hitFlashRemaining: 0,
      staggerRemaining: 0,
      dodgeCooldown: 1.2 + Math.random() * 1.6,
      dodgeVel: new THREE.Vector3(),
      aiState: type === 'assault' && this.coverNodes.length > 0 ? 'seek_cover' : 'advance',
      stateTimer: 2.0 + Math.random() * 2.0,
      targetCover: null,
      crouchAmount: 0,
      walkCycle: Math.random() * Math.PI * 2,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      bobPhase: Math.random() * Math.PI * 2,
      shieldTriggered: false,
      shieldRemaining: 0,
      deathTimer: 0,
      dead: false,
    });
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number): void {
    // Keep inside circular arena boundary
    const dist = Math.hypot(pos.x, pos.z);
    const maxR = 21.6 - radius;
    if (dist > maxR && dist > 0.001) {
      pos.x = (pos.x / dist) * maxR;
      pos.z = (pos.z / dist) * maxR;
    }

    // Slide against AABB obstacles
    for (const c of this.arenaColliders) {
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const d = Math.sqrt(distSq);
        if (d > 0.0001) {
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          pos.z += radius;
        }
      }
    }
  }

  private tryFire(): void {
    if (this.phase !== 'playing' || !this.myAlive || this.isReloading || this.fireCooldown > 0) return;
    const isRealistic = this.activeLoadout === 'realistic';
    const rCfg = isRealistic ? getRealisticWeapon(this.realisticWeaponId) : null;
    const colorHex = this.getActiveWeaponColorHex();
    const stats = this.getActiveWeaponStats();

    if (this.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (stats.energyPerShot > 0 && this.energy < stats.energyPerShot) {
      soundEngine.playClick();
      this.fireCooldown = 0.25;
      return;
    }

    this.ammo -= 1;
    this.energy = Math.max(0, this.energy - stats.energyPerShot);
    this.fireCooldown = 1 / stats.fireRate;
    this.shotsFired += 1;
    this.muzzleFlashTimer = isRealistic ? 0.06 : 0.075;
    this.weaponRecoil = Math.min(0.24, this.weaponRecoil + stats.recoil * 1.9);
    // Multi-axis spring kick impulse tailored per gun (Light War feel!)
    const aimScale = this.isAiming ? 0.58 : 1;
    const kickMult = isRealistic
      ? rCfg!.category === 'sniper'
        ? 2.65
        : rCfg!.category === 'shotgun'
          ? 2.2
          : rCfg!.category === 'revolver'
            ? 1.9
            : rCfg!.category === 'assault' || rCfg!.category === 'bullpup'
              ? 1.45
              : 1.2
      : this.weaponId === 'boss'
        ? 2.65
        : this.weaponId === 'rocket'
          ? 2.45
          : this.weaponId === 'shotgun'
            ? 2.15
            : this.weaponId === 'plasma'
              ? 1.85
              : this.weaponId === 'ion'
                ? 1.45
                : this.weaponId === 'electric'
                  ? 1.1
                  : 1.2;
    this.recoilVelZ += stats.recoil * 18 * kickMult * aimScale;
    this.recoilVelPitch += stats.recoil * 26 * kickMult * aimScale;
    this.recoilVelYaw += (Math.random() - 0.5) * stats.recoil * 12 * kickMult * aimScale;
    this.recoilVelRoll += (Math.random() > 0.5 ? 1 : -1) * stats.recoil * 14 * kickMult * aimScale;
    this.shakeIntensity = Math.max(this.shakeIntensity, stats.recoil * 1.9 * aimScale);

    // Subtle crisp tactile vibration on Android phones
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (isRealistic) {
        if (rCfg!.category === 'sniper') navigator.vibrate([55, 22, 30]);
        else if (rCfg!.category === 'shotgun') navigator.vibrate([46, 18, 24]);
        else if (rCfg!.category === 'revolver') navigator.vibrate([38, 15, 20]);
        else navigator.vibrate(18);
      } else {
        if (this.weaponId === 'boss' || this.weaponId === 'rocket') navigator.vibrate([58, 22, 34]);
        else if (this.weaponId === 'shotgun') navigator.vibrate([44, 18, 22]);
        else if (this.weaponId === 'plasma') navigator.vibrate([36, 15, 20]);
        else if (this.weaponId === 'electric') navigator.vibrate(14);
        else navigator.vibrate(20);
      }
    }

    if (this.currentWeaponView) {
      this.currentWeaponView.flashSprite.visible = true;
      this.currentWeaponView.flashSprite.material.rotation = Math.random() * Math.PI * 2;
      this.currentWeaponView.muzzleLight.intensity = isRealistic
        ? rCfg!.category === 'sniper' || rCfg!.category === 'shotgun'
          ? 9.5
          : 6.5
        : this.weaponId === 'boss' || this.weaponId === 'rocket'
          ? 10.5
          : 7.5;
    }

    // Preserve Claude's exact synthesized audio engine without modifying soundEngine.ts
    const soundWeaponId: WeaponId = isRealistic
      ? rCfg!.soundProfile
      : this.weaponId === 'laser'
        ? 'laser'
        : this.weaponId === 'electric' || this.weaponId === 'ion'
          ? 'electric'
          : this.weaponId === 'plasma' || this.weaponId === 'shotgun'
            ? 'plasma'
            : 'boss';
    if (isRealistic) {
      const cat = rCfg!.category;
      soundEngine.playGunshot(gunKindFor(cat));
      if (cat === 'pistol' || cat === 'smg' || cat === 'assault' || cat === 'bullpup') this.spawnCasing();
      if (cat === 'shotgun' || cat === 'sniper') {
        this.hands.triggerCycle();
        soundEngine.playRack(cat === 'shotgun' ? 0.3 : 0.42, cat === 'shotgun' ? 'pump' : 'bolt');
      }
    } else {
      soundEngine.playWeaponFire(soundWeaponId);
    }

    const muzzleWorld = _vec3A;
    if (this.currentWeaponView) {
      muzzleWorld.copy(this.currentWeaponView.muzzleLocal);
      this.currentWeaponView.group.localToWorld(muzzleWorld);
    } else {
      muzzleWorld.copy(this.camera.position);
    }

    // Gather live opposing human player hitboxes ONLY (zero AI bots)
    const inAr = this.cameraActive || this.arTrackingMode === 'webxr';
    const activeCam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    const baseAimNdc = this.customRayActive ? this.lastAimNdc : _centerNdc;

    const isTdm = this.onlineRoom?.matchMode === 'tdm';
    const pvpHitMeshes: THREE.Object3D[] = [];
    for (const avatar of this.onlinePlayers.values()) {
      if (!avatar.alive) continue;
      if (isTdm && avatar.team === this.myTeam) continue;
      pvpHitMeshes.push(...avatar.bundle.hitMeshes);
    }

    const pelletCount = Math.max(1, stats.pellets);
    const spreadScale = this.isAiming ? 0.65 : 1;
    let firstBeamEnd = new THREE.Vector3(0, 1.5, -10);
    let bestTargetId: string | null = null;
    let bestIsCrit = false;
    const pelletsByPlayer = new Map<string, { count: number; isCrit: boolean }>();

    const boltRadius = isRealistic
      ? rCfg!.category === 'sniper'
        ? 0.048
        : rCfg!.category === 'shotgun'
          ? 0.022
          : 0.026
      : this.weaponId === 'boss'
        ? 0.13
        : this.weaponId === 'rocket'
          ? 0.14
          : this.weaponId === 'plasma'
            ? 0.11
            : this.weaponId === 'ion'
              ? 0.068
              : this.weaponId === 'electric'
                ? 0.052
                : this.weaponId === 'shotgun'
                  ? 0.028
                  : 0.042;
    const boltLife = isRealistic
      ? rCfg!.category === 'sniper'
        ? 0.14
        : 0.09
      : this.weaponId === 'boss' || this.weaponId === 'rocket'
        ? 0.22
        : this.weaponId === 'ion'
          ? 0.16
          : 0.11;

    for (let pelletIdx = 0; pelletIdx < pelletCount; pelletIdx += 1) {
      const jitterNdc =
        pelletCount > 1 && pelletIdx > 0
          ? new THREE.Vector2(
              baseAimNdc.x + (Math.random() - 0.5) * 2 * stats.spread * spreadScale * 1.4,
              baseAimNdc.y + (Math.random() - 0.5) * 2 * stats.spread * spreadScale * 1.4,
            )
          : baseAimNdc;

      this.raycaster.setFromCamera(jitterNdc, activeCam);
      const wallHits = !inAr
        ? this.raycaster.intersectObjects(this.wallHitMeshes, true)
        : [];
      const maxHitDist = wallHits.length > 0 ? Math.min(stats.range, wallHits[0].distance) : stats.range;

      const hits = this.raycaster.intersectObjects(pvpHitMeshes, false);
      let hitPvpPlayer: { id: string; point: THREE.Vector3; isCrit: boolean; dist: number } | null = null;

      for (const h of hits) {
        if (h.distance > maxHitDist + 0.15) continue;
        const pid = h.object.userData.onlinePlayerId as string | undefined;
        if (pid) {
          hitPvpPlayer = {
            id: pid,
            point: h.point.clone(),
            isCrit: Boolean(h.object.userData.isCrit),
            dist: h.distance,
          };
          break;
        }
      }

      if (pelletIdx === 0) {
        if (hitPvpPlayer) {
          this.lastRayHitType = hitPvpPlayer.isCrit ? 'mesh_crit' : 'mesh_hit';
          this.lastRayHitDist = Number(hitPvpPlayer.dist.toFixed(2));
        } else {
          this.lastRayHitType = 'miss';
          this.lastRayHitDist = null;
        }
      }

      const shotDir = _vec3B.copy(this.raycaster.ray.direction);
      let beamEnd = this.raycaster.ray.origin
        .clone()
        .add(shotDir.multiplyScalar(maxHitDist));

      if (hitPvpPlayer) {
        beamEnd = hitPvpPlayer.point.clone();
        this.spawnBurst(hitPvpPlayer.point, colorHex, hitPvpPlayer.isCrit ? 12 : 7);
        const cur = pelletsByPlayer.get(hitPvpPlayer.id) ?? { count: 0, isCrit: false };
        cur.count += 1;
        cur.isCrit = cur.isCrit || hitPvpPlayer.isCrit;
        pelletsByPlayer.set(hitPvpPlayer.id, cur);
        if (!bestTargetId) {
          bestTargetId = hitPvpPlayer.id;
          bestIsCrit = cur.isCrit;
        } else if (bestTargetId === hitPvpPlayer.id && cur.isCrit) {
          bestIsCrit = true;
        }
      } else if (wallHits.length > 0) {
        beamEnd = wallHits[0].point.clone();
        this.spawnBurst(beamEnd, 0xffe4b5, pelletCount > 1 ? 3 : 6);
        if (stats.splashRadius > 0) {
          this.spawnShockRing(beamEnd, colorHex, stats.splashRadius * 1.15, 0.36);
          soundEngine.playExplosion(this.weaponId === 'boss' || this.weaponId === 'rocket');
        }
      }

      if (pelletIdx === 0) {
        firstBeamEnd = beamEnd.clone();
      }

      this.spawnMovingBolt(
        muzzleWorld.clone(),
        beamEnd,
        colorHex,
        boltRadius,
        boltLife,
      );
    }

    // Send shot to authoritative server (damage & kill validation happens strictly on server!)
    const hitInfo = bestTargetId ? pelletsByPlayer.get(bestTargetId) : undefined;
    this.callbacks.onPvpShot?.({
      loadout: this.activeLoadout,
      weaponId: isRealistic ? this.realisticWeaponId : this.weaponId,
      targetPlayerId: bestTargetId,
      isCrit: hitInfo ? hitInfo.isCrit : bestIsCrit,
      pelletsHit: hitInfo ? hitInfo.count : 0,
      end: [
        Number(firstBeamEnd.x.toFixed(2)),
        Number(firstBeamEnd.y.toFixed(2)),
        Number(firstBeamEnd.z.toFixed(2)),
      ],
    });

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
      .filter((e) => !e.dead && e.aiState !== 'dying' && e.id !== originEnemy.id)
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
      tPos.y += target.type === 'drone' ? 0 : 1.35;
      this.spawnLightningArc(prev, tPos, colorHex);
      target.slowRemaining = 1.6;
      this.damageEnemy(target, chainDamage, false, true, false);
      prev = tPos;
    }
  }

  private triggerEnemyDodge(enemy: ActiveEnemy): void {
    enemy.dodgeCooldown = enemy.type === 'scout' ? 1.8 : 2.8;
    const toPlayer = _vec3A.copy(this.playerPos).sub(enemy.bundle.group.position);
    const right = new THREE.Vector3(-toPlayer.z, 0, toPlayer.x).normalize();
    const dir = Math.random() > 0.5 ? 1 : -1;
    enemy.dodgeVel.copy(right).multiplyScalar(dir * (enemy.type === 'scout' ? 11 : 7.5));
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    amount: number,
    isCrit: boolean,
    isSplashOrEmp: boolean,
    updateMarker: boolean,
  ): void {
    if (enemy.dead || enemy.aiState === 'dying') return;

    const finalDmg = enemy.shieldRemaining > 0 ? Math.max(4, Math.round(amount * 0.4)) : amount;
    enemy.hitFlashRemaining = 0.085;
    enemy.staggerRemaining = enemy.type === 'boss' ? 0.09 : 0.22;

    enemy.hp -= finalDmg;

    if (enemy.type === 'boss' && !enemy.shieldTriggered && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.shieldTriggered = true;
      enemy.shieldRemaining = 5.0;
      if (enemy.bundle.shieldMesh) enemy.bundle.shieldMesh.visible = true;
      this.triggerWaveBanner('تفعيل درع الزعيم — استمر بالإطلاق!');
    }

    const pan = this.computePan(enemy.bundle.group.position);
    if (!isSplashOrEmp) soundEngine.playHit(isCrit, pan);
    if (isCrit) this.crits += 1;

    const screen = this.projectToScreen(enemy.bundle.group.position, enemy.type === 'boss' ? 3.2 : 1.8);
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
    enemy.aiState = 'dying';
    enemy.deathTimer = enemy.type === 'boss' ? 1.4 : 0.78;
    enemy.bundle.hpBarHolder.visible = false;

    const cfg = ENEMY_CONFIG[enemy.type];
    const isBoss = enemy.type === 'boss';
    this.kills += 1;
    if (isBoss) this.bossKills += 1;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = 4.2;

    const mult = 1 + Math.min(2.5, (this.combo - 1) * 0.15);
    this.score += Math.round(cfg.score * mult);
    this.energy = Math.min(this.maxEnergy, this.energy + (isBoss ? 40 : 12));

    this.hitstopTimer = isBoss ? 0.08 : 0.032;
    this.shakeIntensity = Math.max(this.shakeIntensity, isBoss ? 0.55 : 0.16);

    const pos = enemy.bundle.group.position.clone();
    pos.y += isBoss ? 2.4 : enemy.type === 'drone' ? 0 : 1.15;
    this.spawnBurst(pos, isBoss ? 0xff2e54 : 0x00d4ff, isBoss ? 36 : 18);
    this.spawnShockRing(pos, 0xff2e54, isBoss ? 8 : 3.2, isBoss ? 0.65 : 0.35);
    soundEngine.playExplosion(isBoss, pan);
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
    return { x: ((v.x + 1) / 2) * 100, y: ((-v.y + 1) / 2) * 100 };
  }

  private spawnMovingBolt(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    radius: number,
    duration: number,
  ): void {
    const segLen = Math.min(3.8, start.distanceTo(end));
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.98 });
    const mesh = new THREE.Mesh(this.unitBoltGeo, mat);
    mesh.scale.set(radius, segLen, radius);
    const dir = end.clone().sub(start).normalize();
    _quatA.setFromUnitVectors(_up, dir);
    mesh.quaternion.copy(_quatA);
    mesh.position.copy(start);
    this.scene.add(mesh);
    this.bolts.push({ mesh, start, end, progress: 0, duration });
  }

  private spawnLightningArc(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const points: THREE.Vector3[] = [];
    const segs = 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = start.clone().lerp(end, t);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 0.75;
        p.y += (Math.random() - 0.5) * 0.75;
        p.z += (Math.random() - 0.5) * 0.75;
      }
      points.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.arcs.push({ line, life: 0.16, maxLife: 0.16 });
  }

  /** Short-lived physical debris (brass, magazines) that flies, spins and falls. */
  private spawnDebris(
    geo: THREE.BufferGeometry,
    colorHex: number,
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    life: number,
    scale = 1,
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life, maxLife: life, scale });
  }

  /** Ejected brass flying out to the right of the weapon. */
  private spawnCasing(): void {
    if (!this.currentWeaponView) return;
    const pos = _vec3B.set(0.03, 0.025, 0.0);
    this.currentWeaponView.group.localToWorld(pos);
    const right = _vec3C.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const vel = new THREE.Vector3()
      .copy(right)
      .multiplyScalar(1.5 + Math.random() * 0.9)
      .add(new THREE.Vector3(0, 1.8 + Math.random() * 0.8, 0))
      .addScaledVector(_vec3A.set(0, 0, 1).applyQuaternion(this.camera.quaternion), 0.4);
    this.spawnDebris(this.shellGeo, 0xd9a441, pos, vel, 0.9);
  }

  private spawnRevolverCasings(): void {
    if (!this.currentWeaponView) return;
    const base = this.currentWeaponView.group.localToWorld(_vec3B.set(0, -0.02, 0)).clone();
    for (let i = 0; i < 5; i++) {
      const vel = new THREE.Vector3((Math.random() - 0.5) * 0.8, -0.6 - Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
      this.spawnDebris(this.shellGeo, 0xd9a441, base, vel, 0.9);
    }
  }

  /** The old magazine falls out of the weapon when it is released during a reload. */
  private spawnDroppedMag(): void {
    const local = this.hands.leftHandLocal(_vec3B);
    this.weaponPivot.localToWorld(local);
    const vel = new THREE.Vector3(-0.3, -0.8, 0.3).applyQuaternion(this.camera.quaternion);
    this.spawnDebris(this.magDropGeo, 0x1c1f22, local.clone(), vel, 0.8);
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
      const speed = 2.8 + Math.random() * 9.5;
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.45,
        (Math.random() - 0.5) * 2,
      )
        .normalize()
        .multiplyScalar(speed);
      const scale = 0.6 + Math.random() * 1.15;
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.4 + Math.random() * 0.25, maxLife: 0.65, scale });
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
    target.y -= 0.14;
    const dir = target.sub(origin).normalize();
    const speed = enemy.type === 'boss' ? 18 : 14;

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
    for (const e of this.enemies) this.worldGroup.remove(e.bundle.group);
    this.enemies = [];
    for (const b of this.bolts) {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.bolts = [];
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
    for (const avatar of this.onlinePlayers.values()) {
      this.worldGroup.remove(avatar.bundle.group);
      (avatar.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
      (avatar.nameSprite.material as THREE.SpriteMaterial).dispose();
    }
    this.onlinePlayers.clear();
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

  private tickXr(time: number, frame?: XRFrame): void {
    if (this.isDisposed) return;
    const rawDt = (time - this.lastTime) / 1000;
    this.lastTime = time;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (frame && this.xrHitTestSource && this.xrLocalSpace && !this.arSurfacePlaced) {
      const hitResults = frame.getHitTestResults(this.xrHitTestSource);
      if (hitResults.length > 0) {
        const pose = hitResults[0].getPose(this.xrLocalSpace);
        if (pose) {
          this.xrReticle.visible = true;
          this.xrReticle.matrix.fromArray(pose.transform.matrix);
          if (!this.arSurfaceFound) {
            this.arSurfaceFound = true;
            this.emitHud();
          }
        }
      } else if (this.arSurfaceFound) {
        this.arSurfaceFound = false;
        this.xrReticle.visible = false;
        this.emitHud();
      }
    }

    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
      else this.updatePlaying(dt, time / 1000);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private tick(): void {
    if (this.isDisposed || this.arTrackingMode === 'webxr') return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.showcaseActive) {
      this.updateShowcase(now / 1000, dt);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
      else this.updatePlaying(dt, now / 1000);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private animateMechLimbs(bundle: EnemyMeshBundle, cycle: number, moveSpeed: number, time: number): void {
    const swing = Math.min(1, moveSpeed * 0.35);
    if (bundle.leftHip && bundle.rightHip && bundle.leftKnee && bundle.rightKnee) {
      const lAngle = Math.sin(cycle) * 0.55 * swing;
      const rAngle = -Math.sin(cycle) * 0.55 * swing;
      bundle.leftHip.rotation.x = lAngle;
      bundle.rightHip.rotation.x = rAngle;
      bundle.leftKnee.rotation.x = Math.max(0, -Math.cos(cycle) * 0.55 * swing);
      bundle.rightKnee.rotation.x = Math.max(0, Math.cos(cycle) * 0.55 * swing);
    }
    if (bundle.leftShoulder && bundle.rightShoulder) {
      bundle.leftShoulder.rotation.x = -Math.sin(cycle) * 0.25 * swing;
      bundle.rightShoulder.rotation.x = Math.sin(cycle) * 0.12 * swing;
    }
    if (bundle.rotaryBarrels && bundle.rotaryBarrels.length > 0) {
      const spinSpeed = moveSpeed > 0.5 ? 6 : 12;
      for (const r of bundle.rotaryBarrels) r.rotation.z += 0.016 * spinSpeed;
    }
    if (bundle.spinner) {
      bundle.spinner.rotation.y += 0.14;
    }
    for (let i = 0; i < bundle.thrusterSprites.length; i++) {
      const base = 0.42 + Math.sin(time * 24 + i) * 0.08;
      bundle.thrusterSprites[i].scale.set(base, base * 1.15, 1);
    }
  }

  private updateShowcase(time: number, dt: number): void {
    this.camera.position.set(
      Math.sin(time * 0.24) * 2.8,
      2.1 + Math.sin(time * 0.45) * 0.14,
      1.6 + Math.cos(time * 0.24) * 0.85,
    );
    this.camera.lookAt(0, 1.5, -6.8);

    const { scout, assault, drone } = this.showcaseGroup.userData as {
      scout?: EnemyMeshBundle;
      assault?: EnemyMeshBundle;
      drone?: EnemyMeshBundle;
    };
    if (scout) {
      scout.group.rotation.y = 0.42 + Math.sin(time * 0.8) * 0.18;
      this.animateMechLimbs(scout, time * 4.5, 1.5, time);
    }
    if (assault) {
      assault.group.rotation.y = -0.08 + Math.sin(time * 0.45) * 0.14;
      this.animateMechLimbs(assault, time * 2.2, 0.7, time);
    }
    if (drone) {
      drone.group.position.y = 2.75 + Math.sin(time * 2.4) * 0.28;
      if (drone.spinner) drone.spinner.rotation.y += dt * 7.5;
      drone.spine.rotation.z = Math.sin(time * 1.4) * 0.1;
    }
  }

  private findBestCoverNode(enemyPos: THREE.Vector3): CoverNode | null {
    if (this.coverNodes.length === 0) return null;
    let best: CoverNode | null = null;
    let bestScore = -Infinity;
    for (const node of this.coverNodes) {
      // Pick cover node on opposite side of barrier relative to player
      const toPlayerX = this.playerPos.x - node.x;
      const toPlayerZ = this.playerPos.z - node.z;
      const dot = toPlayerX * node.normalX + toPlayerZ * node.normalZ;
      const distPlayer = Math.hypot(toPlayerX, toPlayerZ);
      const distEnemy = Math.hypot(enemyPos.x - node.x, enemyPos.z - node.z);
      if (distPlayer < 5.5 || dot > 0) continue; // Ensure barrier sits between enemy and player
      const score = -distEnemy + (distPlayer > 8 && distPlayer < 16 ? 5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }

  private updatePlaying(dt: number, time: number): void {
    this.elapsedTime += dt;

    // Arrow keys rotate camera smoothly; WASD moves player in 3D space!
    const lookSpeed = 2.0 * this.sensitivity;
    if (this.heldKeys.has('ArrowLeft')) this.targetYaw += lookSpeed * dt;
    if (this.heldKeys.has('ArrowRight')) this.targetYaw -= lookSpeed * dt;
    if (this.heldKeys.has('ArrowUp')) this.targetPitch += lookSpeed * 0.72 * dt;
    if (this.heldKeys.has('ArrowDown')) this.targetPitch -= lookSpeed * 0.72 * dt;

    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -0.78, 0.85);
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 18, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 18, dt);

    // True 3D FPS movement (WASD + virtual joystick + Dash)
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    let ix = this.moveInput.x;
    let iy = this.moveInput.y;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('KeyC')) ix += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('KeyZ')) ix -= 1;
    if (this.heldKeys.has('KeyW')) iy += 1;
    if (this.heldKeys.has('KeyS')) iy -= 1;

    let moveMag = Math.hypot(ix, iy);
    if (moveMag > 1) {
      ix /= moveMag;
      iy /= moveMag;
      moveMag = 1;
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      ix = this.dashDir.x;
      iy = this.dashDir.y;
      moveMag = 2.8;
    }

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const moveSpeed = 6.2;
    this.playerPos.x += (rightX * ix + forwardX * iy) * moveSpeed * dt * (this.dashTimer > 0 ? 2.4 : 1);
    this.playerPos.z += (rightZ * ix + forwardZ * iy) * moveSpeed * dt * (this.dashTimer > 0 ? 2.4 : 1);
    if (!this.cameraActive) {
      this.resolveCollisions(this.playerPos, 0.72);
    }

    if (moveMag > 0.1) this.walkBobPhase += dt * (this.dashTimer > 0 ? 18 : 10.5);

    // Camera shake + subtle walk bob
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.15;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.15;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    } else {
      this.shakeIntensity = 0;
    }
    // In WebXR, ARCore controls the camera pose physically — do not overwrite it!
    const bobY = moveMag > 0.1 ? Math.sin(this.walkBobPhase) * 0.045 : 0;
    if (this.arTrackingMode !== 'webxr') {
      this.camera.position.set(this.playerPos.x, 1.68 + bobY, this.playerPos.z);
      this.camera.rotation.set(
        this.pitch + shakeY + this.recoilPitch * (this.isAiming ? 0.12 : 0.22),
        this.yaw + shakeX,
        -ix * 0.02,
      );
      const targetFov = this.isAiming ? 48 : 70;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
        this.camera.updateProjectionMatrix();
      }
    } else {
      // Allow joystick/WASD to subtly shift the anchored room when testing without walking
      this.worldGroup.position.x -= (rightX * ix + forwardX * iy) * moveSpeed * dt * 0.45;
      this.worldGroup.position.z -= (rightZ * ix + forwardZ * iy) * moveSpeed * dt * 0.45;
    }

    // Energy & Shield regen + Tactical Ability Cooldowns
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 9.5);
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.jammerCooldown > 0) this.jammerCooldown = Math.max(0, this.jammerCooldown - dt);
    if (this.scanCooldown > 0) this.scanCooldown = Math.max(0, this.scanCooldown - dt);
    if (this.shieldRegenDelay > 0) this.shieldRegenDelay -= dt;
    else if (this.shield < this.maxShield) this.shield = Math.min(this.maxShield, this.shield + dt * 8.5);

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    // Weapon cooldown / reload / auto-fire
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const stats = this.getActiveWeaponStats();
        this.ammo = stats.magSize;
      }
    } else if (this.isFiringHeld && this.fireCooldown <= 0) {
      this.tryFire();
    }

    // 6-axis Light War spring-damper weapon physics (recoil kick, phone tilt/roll, angular inertia!)
    this.weaponBobTime += dt * (moveMag > 0.1 ? 2.4 : 1);
    this.weaponRecoil = THREE.MathUtils.damp(this.weaponRecoil, 0, 15, dt);

    // Angular rotation velocity from phone gyro / touch drag / mouse look
    const dyaw = (this.yaw - this.prevYaw) / Math.max(0.008, dt);
    const dpitch = (this.pitch - this.prevPitch) / Math.max(0.008, dt);
    this.prevYaw = this.yaw;
    this.prevPitch = this.pitch;

    const targetLagX = THREE.MathUtils.clamp(dyaw * 0.018, -0.095, 0.095);
    const targetLagY = THREE.MathUtils.clamp(-dpitch * 0.016, -0.065, 0.065);
    const targetBank = THREE.MathUtils.clamp(
      -dyaw * 0.055 + ix * -0.08 + THREE.MathUtils.degToRad(this.gyroGamma) * 0.35,
      -0.28,
      0.28,
    );
    this.swayLagX = THREE.MathUtils.damp(this.swayLagX, targetLagX, 9.5, dt);
    this.swayLagY = THREE.MathUtils.damp(this.swayLagY, targetLagY, 9.5, dt);
    this.swayBankRoll = THREE.MathUtils.damp(this.swayBankRoll, targetBank, 8.5, dt);

    // Damped spring integration for realistic muzzle climb, kickback, & shake recovery
    const stiffness = 195;
    const damping = 18;
    const stepSpring = (pos: number, vel: number) => {
      const acc = -stiffness * pos - damping * vel;
      const nVel = vel + acc * dt;
      return { pos: pos + nVel * dt, vel: nVel };
    };
    const sz = stepSpring(this.recoilPosZ, this.recoilVelZ);
    this.recoilPosZ = THREE.MathUtils.clamp(sz.pos, -0.06, 0.22);
    this.recoilVelZ = sz.vel;
    const sp = stepSpring(this.recoilPitch, this.recoilVelPitch);
    this.recoilPitch = THREE.MathUtils.clamp(sp.pos, -0.1, 0.38);
    this.recoilVelPitch = sp.vel;
    const sy = stepSpring(this.recoilYaw, this.recoilVelYaw);
    this.recoilYaw = THREE.MathUtils.clamp(sy.pos, -0.18, 0.18);
    this.recoilVelYaw = sy.vel;
    const sr = stepSpring(this.recoilRoll, this.recoilVelRoll);
    this.recoilRoll = THREE.MathUtils.clamp(sr.pos, -0.22, 0.22);
    this.recoilVelRoll = sr.vel;

    // Smooth holster-drop-swap-raise weapon switch animation
    let switchDropY = 0;
    let switchRoll = 0;
    if (this.weaponSwitchPhase === 'drop') {
      this.weaponSwitchTimer -= dt;
      const t = 1 - Math.max(0, this.weaponSwitchTimer / 0.14);
      switchDropY = -0.34 * t * t;
      switchRoll = 0.42 * t;
      if (this.weaponSwitchTimer <= 0 && (this.pendingWeaponId || this.pendingRealisticId)) {
        if (this.pendingLoadout === 'realistic' && this.pendingRealisticId) {
          this.activeLoadout = 'realistic';
          this.realisticWeaponId = this.pendingRealisticId;
        } else if (this.pendingWeaponId) {
          this.activeLoadout = 'scifi';
          this.weaponId = this.pendingWeaponId;
        }
        this.equipActiveWeaponVisual();
        const wStats = this.getActiveWeaponStats();
        this.ammo = wStats.magSize;
        this.pendingWeaponId = null;
        this.pendingRealisticId = null;
        this.pendingLoadout = null;
        this.weaponSwitchPhase = 'raise';
        this.weaponSwitchTimer = 0.18;
      }
    } else if (this.weaponSwitchPhase === 'raise') {
      this.weaponSwitchTimer -= dt;
      const t = Math.max(0, this.weaponSwitchTimer / 0.18);
      switchDropY = -0.34 * t * t;
      switchRoll = -0.28 * t;
      if (this.weaponSwitchTimer <= 0) {
        this.weaponSwitchPhase = 'none';
      }
    }

    // Hands + reload pose (realistic weapons) or the simple tilt (sci-fi weapons)
    let reloadTilt = 0;
    let hpX = 0, hpY = 0, hpZ = 0, hrX = 0, hrY = 0, hrZ = 0;
    if (this.hands.active) {
      const rp = this.isReloading ? 1 - Math.max(0, this.reloadTimer) / this.reloadTotal : -1;
      const events = this.hands.update(dt, rp);
      for (const ev of events) {
        if (ev === 'dropMag') this.spawnDroppedMag();
        else if (ev === 'ejectCasings') this.spawnRevolverCasings();
      }
      const hp = this.hands.pose;
      hpX = hp.px; hpY = hp.py; hpZ = hp.pz; hrX = hp.rx; hrY = hp.ry; hrZ = hp.rz;
    } else {
      reloadTilt = this.isReloading ? Math.sin(Math.min(1, this.reloadTimer) * Math.PI) * 0.58 : 0;
    }
    const aimX = this.isAiming ? 0.02 : 0.32;
    const aimY = this.isAiming ? -0.18 : -0.235;
    const aimZ = this.isAiming ? -0.34 : -0.44;
    const swayScale = this.isAiming ? 0.32 : 1;
    // slow breathing makes the weapon feel alive even when standing still
    const breath = Math.sin(this.weaponBobTime * 1.3) * 0.0028 * swayScale;
    this.weaponPivot.position.set(
      aimX + hpX + this.swayLagX * swayScale + Math.sin(this.weaponBobTime * 2.2) * (moveMag > 0.1 ? 0.014 : 0.004) * swayScale,
      aimY + hpY + breath + this.swayLagY * swayScale + Math.cos(this.weaponBobTime * 4.4) * (moveMag > 0.1 ? 0.012 : 0.004) * swayScale - reloadTilt * 0.16 + switchDropY,
      aimZ + hpZ + this.recoilPosZ,
    );
    this.weaponPivot.rotation.set(
      this.recoilPitch + hrX - reloadTilt * 0.55 + this.swayLagY * 0.9 * swayScale + breath * 2,
      this.recoilYaw + hrY - this.swayLagX * 1.15 * swayScale,
      this.swayBankRoll * swayScale + this.recoilRoll + hrZ + reloadTilt * 0.25 + switchRoll,
    );

    if (this.currentWeaponView) {
      if (this.currentWeaponView.coilPart) {
        this.currentWeaponView.coilPart.rotation.z += dt * 3.8;
      }
      if (this.currentWeaponView.slidePart) {
        this.currentWeaponView.slidePart.position.z = THREE.MathUtils.damp(
          this.currentWeaponView.slidePart.position.z,
          -0.34 + Math.max(this.weaponRecoil * 0.28, this.recoilPosZ * 0.55),
          22,
          dt,
        );
      }
      this.currentWeaponView.muzzleLight.intensity = THREE.MathUtils.damp(
        this.currentWeaponView.muzzleLight.intensity,
        0,
        28,
        dt,
      );
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0 && this.currentWeaponView) {
        this.currentWeaponView.flashSprite.visible = false;
      }
    }

    // Smooth real remote human player avatars & push local pose to authoritative WebSocket server (15Hz)
    this.poseSendTimer += dt;
    if (this.poseSendTimer >= 0.066) {
      this.poseSendTimer = 0;
      const curMoveSpeed = this.myAlive ? moveMag * moveSpeed : 0;
      this.callbacks.onPvpPose?.(
        Number(this.playerPos.x.toFixed(2)),
        Number(this.playerPos.z.toFixed(2)),
        Number(this.yaw.toFixed(3)),
        Number(this.pitch.toFixed(3)),
        Number(curMoveSpeed.toFixed(2)),
      );
    }

    for (const avatar of this.onlinePlayers.values()) {
      if (!avatar.alive) {
        if (avatar.deathTimer > 0) {
          avatar.deathTimer -= dt;
          avatar.bundle.rigRoot.rotation.x = THREE.MathUtils.damp(
            avatar.bundle.rigRoot.rotation.x,
            -Math.PI / 2.2,
            6,
            dt,
          );
          avatar.bundle.rigRoot.position.y = THREE.MathUtils.damp(
            avatar.bundle.rigRoot.position.y,
            -0.3,
            6,
            dt,
          );
        } else {
          avatar.bundle.group.visible = false;
        }
        continue;
      }

      avatar.bundle.group.visible = true;
      avatar.bundle.rigRoot.rotation.x = THREE.MathUtils.damp(avatar.bundle.rigRoot.rotation.x, 0, 10, dt);
      avatar.bundle.rigRoot.position.y = THREE.MathUtils.damp(avatar.bundle.rigRoot.position.y, 0, 10, dt);

      const p = avatar.bundle.group.position;
      const prevX = p.x;
      const prevZ = p.z;
      p.x = THREE.MathUtils.damp(p.x, avatar.targetPos.x, 12, dt);
      p.z = THREE.MathUtils.damp(p.z, avatar.targetPos.z, 12, dt);
      const desiredRotY = avatar.targetYaw + Math.PI;
      avatar.bundle.group.rotation.y = THREE.MathUtils.damp(
        avatar.bundle.group.rotation.y,
        desiredRotY,
        14,
        dt,
      );

      if (avatar.hitFlashRemaining > 0) {
        avatar.hitFlashRemaining -= dt;
        const flashOn = avatar.hitFlashRemaining > 0;
        const baseHex = new THREE.Color(avatar.color).getHex();
        for (const m of avatar.bundle.bodyMaterials) {
          m.emissive.setHex(flashOn ? 0xffffff : baseHex);
          m.emissiveIntensity = flashOn ? 0.85 : 0.24;
        }
      }

      if (avatar.stunUntil > Date.now()) {
        avatar.bundle.rigRoot.rotation.z = Math.sin(time * 30) * 0.08;
      } else {
        avatar.bundle.rigRoot.rotation.z = 0;
      }

      const spd = Math.max(
        avatar.moveSpeed,
        Math.hypot(p.x - prevX, p.z - prevZ) / Math.max(0.01, dt),
      );
      avatar.walkCycle += dt * Math.max(2.2, spd * 2.1);
      this.animateMechLimbs(avatar.bundle, avatar.walkCycle, spd, time);
      avatar.bundle.hpBarHolder.lookAt(this.camera.position);
      avatar.nameSprite.material.opacity = avatar.connected ? 0.96 : 0.45;
    }

    // Update enemies with articulated animations, cover AI, hit stagger, & death collapse!
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      // Death collapse animation
      if (enemy.aiState === 'dying') {
        enemy.deathTimer -= dt;
        enemy.bundle.rigRoot.rotation.x = THREE.MathUtils.damp(enemy.bundle.rigRoot.rotation.x, -Math.PI / 2.2, 6, dt);
        enemy.bundle.rigRoot.position.y = THREE.MathUtils.damp(enemy.bundle.rigRoot.position.y, -0.3, 6, dt);
        if (Math.random() < dt * 10) {
          this.spawnBurst(enemy.bundle.group.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xff2e54, 3);
        }
        if (enemy.deathTimer <= 0) {
          this.worldGroup.remove(enemy.bundle.group);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      enemy.bobPhase += dt * (enemy.type === 'drone' ? 3.2 : 4.2);

      // Hit flash
      if (enemy.hitFlashRemaining > 0) {
        enemy.hitFlashRemaining -= dt;
        for (const m of enemy.bundle.bodyMaterials) {
          m.emissive.setHex(enemy.hitFlashRemaining > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = enemy.hitFlashRemaining > 0 ? 0.72 : 0;
        }
      }

      // Hit stagger torso kick
      if (enemy.staggerRemaining > 0) {
        enemy.staggerRemaining -= dt;
        enemy.bundle.spine.rotation.x = THREE.MathUtils.damp(enemy.bundle.spine.rotation.x, -0.28, 20, dt);
      } else {
        enemy.bundle.spine.rotation.x = THREE.MathUtils.damp(enemy.bundle.spine.rotation.x, 0, 10, dt);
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
        enemy.bundle.rigRoot.rotation.z = Math.sin(time * 30) * 0.08;
        continue;
      } else {
        enemy.bundle.rigRoot.rotation.z = 0;
      }

      let moveSpeedNow = 0;
      const pos = enemy.bundle.group.position;

      if (this.mode === 'multiplayer') {
        const tx = (enemy.bundle.group.userData.serverX as number) ?? pos.x;
        const ty = (enemy.bundle.group.userData.serverY as number) ?? pos.y;
        const tz = (enemy.bundle.group.userData.serverZ as number) ?? pos.z;
        const prevX = pos.x;
        const prevZ = pos.z;
        pos.x = THREE.MathUtils.damp(pos.x, tx, 8, dt);
        pos.y = THREE.MathUtils.damp(pos.y, ty, 8, dt);
        pos.z = THREE.MathUtils.damp(pos.z, tz, 8, dt);
        moveSpeedNow = Math.hypot(pos.x - prevX, pos.z - prevZ) / Math.max(0.01, dt);
        enemy.bundle.group.lookAt(this.playerPos.x, pos.y, this.playerPos.z);
      } else {
        const speedFactor = enemy.slowRemaining > 0 ? 0.45 : 1;
        const effSpeed = enemy.speed * speedFactor;
        enemy.stateTimer -= dt;

        const toPx = this.playerPos.x - pos.x;
        const toPz = this.playerPos.z - pos.z;
        const distPlayer = Math.hypot(toPx, toPz);
        const dirPx = distPlayer > 0.01 ? toPx / distPlayer : 0;
        const dirPz = distPlayer > 0.01 ? toPz / distPlayer : -1;
        const rightPx = -dirPz;
        const rightPz = dirPx;

        if (enemy.type === 'drone') {
          // Aerial swoop strafing & altitude bob
          const desired = 9.5;
          const push = distPlayer > desired + 2 ? 0.65 : distPlayer < desired - 2 ? -0.55 : 0;
          pos.x += (dirPx * push + rightPx * enemy.strafeDir * 0.85) * effSpeed * dt + enemy.dodgeVel.x * dt;
          pos.z += (dirPz * push + rightPz * enemy.strafeDir * 0.85) * effSpeed * dt + enemy.dodgeVel.z * dt;
          pos.y = 2.6 + Math.sin(enemy.bobPhase) * 0.45;
          moveSpeedNow = effSpeed;
          if (enemy.stateTimer <= 0) {
            enemy.strafeDir *= -1;
            enemy.stateTimer = 1.8 + Math.random() * 1.6;
          }
          enemy.bundle.spine.rotation.z = -enemy.strafeDir * 0.18;
        } else {
          // Grounded tactical AI state machine (seek real cover, hide, peek, flank!)
          if (enemy.aiState === 'seek_cover') {
            if (!enemy.targetCover) enemy.targetCover = this.findBestCoverNode(pos);
            if (!enemy.targetCover || enemy.stateTimer <= 0) {
              enemy.aiState = 'flank';
              enemy.stateTimer = 2.5;
            } else {
              const cx = enemy.targetCover.x - pos.x;
              const cz = enemy.targetCover.z - pos.z;
              const cd = Math.hypot(cx, cz);
              if (cd < 0.75) {
                enemy.aiState = 'in_cover';
                enemy.stateTimer = 1.35 + Math.random() * 0.9;
              } else {
                pos.x += (cx / cd) * effSpeed * dt;
                pos.z += (cz / cd) * effSpeed * dt;
                moveSpeedNow = effSpeed;
              }
            }
          } else if (enemy.aiState === 'in_cover') {
            enemy.crouchAmount = THREE.MathUtils.damp(enemy.crouchAmount, 0.35, 8, dt);
            if (enemy.stateTimer <= 0) {
              enemy.aiState = 'peek_shoot';
              enemy.stateTimer = 1.9 + Math.random() * 0.8;
              enemy.windupRemaining = enemy.windupTime;
            }
          } else if (enemy.aiState === 'peek_shoot') {
            enemy.crouchAmount = THREE.MathUtils.damp(enemy.crouchAmount, 0, 10, dt);
            if (enemy.stateTimer <= 0) {
              enemy.aiState = Math.random() > 0.45 && this.coverNodes.length > 0 ? 'seek_cover' : 'flank';
              enemy.targetCover = null;
              enemy.stateTimer = 2.2 + Math.random() * 1.4;
            }
          } else {
            // advance or flank
            enemy.crouchAmount = THREE.MathUtils.damp(enemy.crouchAmount, 0, 10, dt);
            const desiredDist = enemy.type === 'boss' ? 11.5 : enemy.type === 'assault' ? 10 : 7.5;
            const fwd = distPlayer > desiredDist ? 0.78 : distPlayer < desiredDist - 2 ? -0.4 : 0;
            pos.x += (dirPx * fwd + rightPx * enemy.strafeDir * 0.65) * effSpeed * dt + enemy.dodgeVel.x * dt;
            pos.z += (dirPz * fwd + rightPz * enemy.strafeDir * 0.65) * effSpeed * dt + enemy.dodgeVel.z * dt;
            moveSpeedNow = effSpeed * (Math.abs(fwd) + 0.6);
            if (enemy.stateTimer <= 0) {
              if (enemy.type === 'assault' && this.coverNodes.length > 0 && Math.random() > 0.4) {
                enemy.aiState = 'seek_cover';
                enemy.targetCover = null;
              } else {
                enemy.strafeDir *= -1;
              }
              enemy.stateTimer = 2.2 + Math.random() * 1.6;
            }
          }
          enemy.bundle.rigRoot.position.y = -enemy.crouchAmount;
          this.resolveCollisions(pos, enemy.type === 'boss' ? 1.35 : 0.7);
          enemy.bundle.group.lookAt(this.playerPos.x, pos.y, this.playerPos.z);
        }

        enemy.dodgeVel.multiplyScalar(Math.exp(-8 * dt));
      }

      enemy.walkCycle += dt * Math.max(2.5, moveSpeedNow * 2.4);
      this.animateMechLimbs(enemy.bundle, enemy.walkCycle, moveSpeedNow, time);

      enemy.bundle.hpBarHolder.lookAt(this.camera.position);
      enemy.bundle.hpBarFill.scale.x = Math.max(0.01, enemy.hp / enemy.maxHp);

      // Telegraph & shoot
      if (enemy.windupRemaining > 0) {
        enemy.windupRemaining -= dt;
        const pulse = 0.8 + Math.sin(time * 28) * 1.25;
        enemy.bundle.telegraphMaterial.emissiveIntensity = 1.6 + pulse;
        if (enemy.windupRemaining <= 0) {
          enemy.bundle.telegraphMaterial.emissiveIntensity = 0.5;
          this.fireEnemyBolt(enemy);
          enemy.fireCooldown = enemy.fireInterval * (0.85 + Math.random() * 0.3);
        }
      } else if (enemy.aiState !== 'in_cover') {
        enemy.fireCooldown -= dt;
        if (enemy.fireCooldown <= 0) {
          enemy.windupRemaining = enemy.windupTime;
        }
      }
    }

    // Update enemy projectiles (blocked by real cover walls!)
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const bolt = this.enemyBolts[i];
      bolt.mesh.position.addScaledVector(bolt.vel, dt);
      bolt.life -= dt;

      let blockedByWall = false;
      if (!this.cameraActive) {
        for (const c of this.arenaColliders) {
          if (
            bolt.mesh.position.x >= c.minX &&
            bolt.mesh.position.x <= c.maxX &&
            bolt.mesh.position.z >= c.minZ &&
            bolt.mesh.position.z <= c.maxZ &&
            bolt.mesh.position.y <= c.height
          ) {
            blockedByWall = true;
            this.spawnBurst(bolt.mesh.position, 0xff2e54, 4);
            break;
          }
        }
      }

      if (blockedByWall) {
        this.scene.remove(bolt.mesh);
        this.enemyBolts.splice(i, 1);
      } else if (bolt.mesh.position.distanceTo(this.camera.position) < 0.85) {
        this.damagePlayer(bolt.damage);
        this.scene.remove(bolt.mesh);
        this.enemyBolts.splice(i, 1);
      } else if (bolt.life <= 0) {
        this.scene.remove(bolt.mesh);
        this.enemyBolts.splice(i, 1);
      }
    }

    // Update moving laser bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.progress += dt / b.duration;
      if (b.progress >= 1) {
        this.scene.remove(b.mesh);
          (b.mesh.material as THREE.Material).dispose();
        this.bolts.splice(i, 1);
      } else {
        b.mesh.position.lerpVectors(b.start, b.end, b.progress);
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
      p.vel.y -= 13 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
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

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].life -= dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }

    // Reticle lock-on check + Red Camera-FOV Opponent Threat Detection! (Real human players only)
    const lockCam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    this.raycaster.setFromCamera(_centerNdc, lockCam);
    const isTdmMode = this.onlineRoom?.matchMode === 'tdm';
    const oppAvatars = Array.from(this.onlinePlayers.values()).filter(
      (a) => a.alive && (!isTdmMode || a.team !== this.myTeam),
    );
    const oppMeshes = oppAvatars.flatMap((a) => a.bundle.hitMeshes);

    const lockHits = this.raycaster.intersectObjects(oppMeshes, false);
    if (lockHits.length > 0) {
      const hitObj = lockHits[0].object;
      const found = oppAvatars.find((a) => a.bundle.hitMeshes.includes(hitObj));
      if (found) {
        this.targetLockedType = 'assault';
        this.targetLockName = `${found.nameText} (خصم)`;
      } else {
        this.targetLockedType = null;
        this.targetLockName = null;
      }
    } else {
      this.targetLockedType = null;
      this.targetLockName = null;
    }

    lockCam.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(lockCam.projectionMatrix, lockCam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    const nowMs = Date.now();
    const tacCfg = getTacticalAbilitiesForLevel(this.playerLevel);
    const scanActive = nowMs < this.scanActiveUntil;
    const allLiveAvatars = Array.from(this.onlinePlayers.values()).filter((a) => a.alive);

    let maxThreat = 0;
    let closestEnemy: number | null = null;
    let anyEnemyBehind = false;
    let jammedByNearbyEnemy = false;
    let detectedEnemyCount = 0;
    let allyHpSum = 0;

    const nextAuras: ScreenAuraTarget[] = [];
    const nextBlips: RadarBlip[] = [];
    const probePos = _vec3C;

    for (let idx = 0; idx < allLiveAvatars.length; idx++) {
      const a = allLiveAvatars[idx];
      const isEnemy = !isTdmMode || a.team !== this.myTeam;
      a.bundle.group.getWorldPosition(probePos);
      probePos.y += 1.0;

      const dist = lockCam.position.distanceTo(probePos);
      const local = _vec3B.copy(a.bundle.group.position);
      this.camera.worldToLocal(local);
      const relAngle = Math.atan2(local.x, -local.z);
      const isBehind = local.z > 0.3;

      if (!isEnemy) {
        allyHpSum += a.hp;
        // Blue allies always visible on tactical radar
        nextBlips.push({
          id: idx + 1,
          angle: relAngle,
          distNorm: Math.min(1, dist / tacCfg.radarRangeMeters),
          distance: Math.round(dist),
          type: 'assault',
          charging: false,
          team: a.team,
          detectedBy: 'ally',
          behind: isBehind,
        });
      } else {
        const enemyJammed = a.jammedUntil > nowMs;
        if (enemyJammed && dist <= tacCfg.radarRangeMeters * 1.15) {
          jammedByNearbyEnemy = true;
        }

        const inFrustum = this._frustum.containsPoint(probePos);
        const hasLos = inFrustum || dist <= tacCfg.radarRangeMeters ? this.hasLineOfSight(lockCam.position, probePos) : false;
        const firedRecently = nowMs - (a.lastFiredMs || 0) < 2600;
        const inProximity = dist <= this.proximityRange;

        // Track closest proximity threat (even if behind player!)
        if (inProximity && !enemyJammed) {
          if (closestEnemy === null || dist < closestEnemy) closestEnemy = dist;
          if (isBehind && dist <= Math.min(20, this.proximityRange)) anyEnemyBehind = true;
        }

        // FOV Red threat light (only when enemy is in camera frustum and not behind a wall)
        if (inFrustum && hasLos) {
          const closeness = THREE.MathUtils.clamp(1.2 - dist / 18, 0.42, 1);
          if (closeness > maxThreat) maxThreat = closeness;
        }

        // Anti-wallhack Tactical Radar detection rule:
        // Enemies NEVER appear through walls unless firing recently, very close (<8m), or Tactical Pulse Scan is active!
        let detectedBy: 'los' | 'proximity' | 'firing' | 'scan' | null = null;
        if (!enemyJammed) {
          if (scanActive && dist <= tacCfg.radarRangeMeters * 1.25) detectedBy = 'scan';
          else if (firedRecently && dist <= tacCfg.radarRangeMeters * 1.25) detectedBy = 'firing';
          else if (hasLos && dist <= tacCfg.radarRangeMeters) detectedBy = 'los';
          else if (dist <= 8 && inProximity) detectedBy = 'proximity';
        }

        if (detectedBy) {
          detectedEnemyCount += 1;
          nextBlips.push({
            id: idx + 1,
            angle: relAngle,
            distNorm: Math.min(1, dist / tacCfg.radarRangeMeters),
            distance: Math.round(dist),
            type: 'assault',
            charging: firedRecently || detectedBy === 'scan',
            team: a.team,
            detectedBy,
            behind: isBehind,
          });
        }
      }

      // 3D-Projected Virtual Player Aura / Bounding Box (Red for visible enemies, Blue for allies)
      if (this._frustum.containsPoint(probePos) && dist <= 38) {
        const hasLosForAura = !isEnemy || scanActive || this.hasLineOfSight(lockCam.position, probePos);
        if (hasLosForAura) {
          this._auraVecHead.copy(a.bundle.group.position);
          this._auraVecHead.y += 2.05;
          this._auraVecFoot.copy(a.bundle.group.position);
          this._auraVecFoot.y += 0.08;
          this._auraVecHead.project(lockCam);
          this._auraVecFoot.project(lockCam);
          const inFront = this._auraVecHead.z < 1 && this._auraVecFoot.z < 1;
          if (inFront) {
            const topY = (1 - this._auraVecHead.y) * 50;
            const botY = (1 - this._auraVecFoot.y) * 50;
            const hPct = Math.max(6, Math.min(68, botY - topY));
            const wPct = Math.max(4, Math.min(42, hPct * 0.56));
            const cxPct = (this._auraVecHead.x + 1) * 50;
            nextAuras.push({
              id: a.id,
              name: a.nameText,
              team: a.team,
              isEnemy,
              xPct: cxPct - wPct * 0.5,
              yPct: topY,
              wPct,
              hPct,
              distance: Math.round(dist),
              hpPct: Math.max(0, Math.min(100, (a.hp / (a.maxHp || 100)) * 100)),
              visible: true,
            });
          }
        }
      }
    }

    this.auraTargets = nextAuras;
    this.tacticalBlips = nextBlips;
    this.closestEnemyDist = closestEnemy !== null ? Math.round(closestEnemy) : null;
    this.enemyBehind = anyEnemyBehind;
    this.radarJammedByEnemy = jammedByNearbyEnemy;

    const targetProx =
      closestEnemy !== null
        ? THREE.MathUtils.clamp(1 - closestEnemy / Math.max(10, this.proximityRange), 0.12, 1)
        : 0;
    this.proximityIntensity = THREE.MathUtils.damp(this.proximityIntensity, targetProx, 7, dt);

    // Dynamic Android haptic vibration scaling with enemy proximity
    if (
      this.phase === 'playing' &&
      closestEnemy !== null &&
      closestEnemy <= Math.min(16, this.proximityRange) &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      const vibInterval = closestEnemy <= 7 ? 650 : 1400;
      if (nowMs - this.lastVibrationMs > vibInterval) {
        this.lastVibrationMs = nowMs;
        try {
          navigator.vibrate(closestEnemy <= 7 ? 55 : 28);
        } catch {
          // ignore unsupported vibration errors
        }
      }
    }

    // Automatic English AI Tactical Pilot Voice Callouts (event-driven, zero mic input)
    if (this.phase === 'playing' && this.myAlive) {
      if (jammedByNearbyEnemy && !this.wasJammedByEnemy) {
        tacticalVoice.playRadarInterference();
        this.emitTacticalCallout('Radar interference detected!');
      } else if (detectedEnemyCount >= 2 && this.lastDetectedEnemyCount < 2) {
        this.emitTacticalCallout('Multiple enemies detected!');
      } else if (anyEnemyBehind) {
        this.emitTacticalCallout('Enemy behind you!');
      } else if (closestEnemy !== null && closestEnemy <= 12) {
        this.emitTacticalCallout('Enemy is close!');
      } else if (detectedEnemyCount > 0 && this.lastDetectedEnemyCount === 0) {
        this.emitTacticalCallout('Enemy detected!');
      } else if (detectedEnemyCount === 0 && this.lastDetectedEnemyCount > 0) {
        this.emitTacticalCallout('Target lost!');
      } else if (
        this.hp < this.lastMyHpSeen ||
        (this.prevAllyHpTotal >= 0 && allyHpSum < this.prevAllyHpTotal - 8)
      ) {
        this.emitTacticalCallout('Your team is under attack!');
      }
    }
    this.wasJammedByEnemy = jammedByNearbyEnemy;
    this.lastDetectedEnemyCount = detectedEnemyCount;
    this.lastMyHpSeen = this.hp;
    this.prevAllyHpTotal = allyHpSum;

    if (this.tacticalVoiceCaption && nowMs > this.tacticalCaptionClearAt) {
      this.tacticalVoiceCaption = null;
    }

    this.enemyInFov = maxThreat > 0;
    this.fovThreatLevel = THREE.MathUtils.damp(this.fovThreatLevel, maxThreat, 10, dt);
    if (this.threatLight) {
      const pulse = this.enemyInFov ? 0.72 + Math.sin(time * 9.5) * 0.28 : 0;
      this.threatLight.intensity = this.fovThreatLevel * 3.6 * pulse;
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const stats = this.getActiveWeaponStats();
    const isTdm = this.onlineRoom?.matchMode === 'tdm';
    const liveAvatars = Array.from(this.onlinePlayers.values()).filter((a) => a.alive);
    const tacCfg = getTacticalAbilitiesForLevel(this.playerLevel);
    const nowMs = Date.now();
    const radarBlips: RadarBlip[] = this.tacticalBlips;

    const sortedPlayers = this.onlineRoom
      ? [...this.onlineRoom.players].sort((a, b) => b.kills - a.kills || b.score - a.score)
      : [];
    const leader = sortedPlayers[0] ?? null;
    const meState = this.onlineRoom && this.myPlayerId
      ? this.onlineRoom.players.find((p) => p.id === this.myPlayerId) ?? null
      : null;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      energy: Math.round(this.energy),
      maxEnergy: this.maxEnergy,
      empReady: this.energy >= 50 && this.empCooldown <= 0 && this.myAlive,
      empCooldown: Number(this.empCooldown.toFixed(1)),
      weaponId: this.weaponId,
      activeLoadout: this.activeLoadout,
      realisticWeaponId: this.realisticWeaponId,
      activeWeaponNameAr: this.getActiveWeaponNameAr(),
      activeWeaponColor: this.getActiveWeaponColor(),
      ammo: this.ammo,
      maxAmmo: stats.magSize,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - Math.max(0, this.reloadTimer / stats.reloadTime) : 1,
      score: this.score,
      wave: this.wave,
      totalWaves: this.totalWaves,
      enemiesRemaining: liveAvatars.filter((a) => !isTdm || a.team !== this.myTeam).length,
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
      boss: null,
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
      arTrackingMode: this.arTrackingMode,
      webxrSupported: this.webxrSupported,
      arSurfaceFound: this.arSurfaceFound,
      arSurfacePlaced: this.arSurfacePlaced,
      isAiming: this.isAiming,
      gyroActive: this.gyroActive,
      pointerLocked: this.pointerLocked,
      targetLockedType: this.targetLockedType,
      targetLockName: this.targetLockName,
      enemyInFov: this.enemyInFov,
      fovThreatLevel: Number(this.fovThreatLevel.toFixed(2)),
      auraTargets: this.auraTargets,
      proximityRange: this.proximityRange,
      closestEnemyDist: this.closestEnemyDist,
      proximityIntensity: Number(this.proximityIntensity.toFixed(2)),
      enemyBehind: this.enemyBehind,
      radarRange: tacCfg.radarRangeMeters,
      radarTier: tacCfg.radarTier,
      radarJammedByEnemy: this.radarJammedByEnemy,
      jammerUnlocked: tacCfg.jammerUnlocked,
      jammerActive: nowMs < this.jammerActiveUntil,
      jammerActiveSec:
        nowMs < this.jammerActiveUntil
          ? Number(((this.jammerActiveUntil - nowMs) / 1000).toFixed(1))
          : 0,
      jammerCooldown: Number(this.jammerCooldown.toFixed(1)),
      jammerUnlockLevel: tacCfg.jammerUnlockLevel,
      scanUnlocked: tacCfg.scanUnlocked,
      scanActive: nowMs < this.scanActiveUntil,
      scanActiveSec:
        nowMs < this.scanActiveUntil
          ? Number(((this.scanActiveUntil - nowMs) / 1000).toFixed(1))
          : 0,
      scanCooldown: Number(this.scanCooldown.toFixed(1)),
      scanUnlockLevel: tacCfg.scanUnlockLevel,
      tacticalVoiceCaption: this.tacticalVoiceCaption,
      tacticalVoiceSeq: this.tacticalVoiceSeq,
      weaponSwitching: this.weaponSwitchPhase !== 'none',
      pingMs: this.pingMs,
      connectionStatus: this.connectionStatus,
      onlinePlayersCount: this.onlinePlayersCount,
      matchPlayersCount: this.onlineRoom ? this.onlineRoom.players.length : 0,
      pvpMatch: this.onlineRoom
        ? {
            roomCode: this.onlineRoom.code,
            matchMode: this.onlineRoom.matchMode,
            myTeam: this.myTeam,
            blueScore: this.onlineRoom.blueScore,
            redScore: this.onlineRoom.redScore,
            myKills: meState?.kills ?? this.kills,
            myDeaths: meState?.deaths ?? this.myDeaths,
            scoreLimit: this.onlineRoom.scoreLimit,
            respawnSec:
              meState && !meState.alive && meState.respawnAt > 0
                ? Math.max(0, Math.ceil((meState.respawnAt - Date.now()) / 1000))
                : 0,
            leaderName: leader?.name ?? '',
            leaderKills: leader?.kills ?? 0,
            killFeed: this.onlineRoom.killFeed ?? [],
          }
        : null,
      teamMatch: null,
      mode: this.mode,
      arenaId: this.arenaId,
      stageId: this.stageId,
    });
  }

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
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.triggerDash();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyE' || e.code === 'KeyQ') {
      this.triggerEmp();
    } else if (e.code.startsWith('Digit')) {
      const idx = Number(e.code.slice(5)) - 1;
      if (this.activeLoadout === 'realistic') {
        if (idx >= 0 && idx < this.unlockedRealistic.length && idx < 7) {
          this.equipRealisticWeapon(this.unlockedRealistic[idx]);
        }
      } else if (idx >= 0 && idx < WEAPON_ORDER.length) {
        this.equipWeapon(WEAPON_ORDER[idx]);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === 'Space') this.setFiring(false);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.moveInput.set(0, 0);
    this.isFiringHeld = false;
    this.isDragging = false;
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    if (this.arTrackingMode === 'webxr' && !this.arSurfacePlaced) {
      this.placeArArenaAtReticle();
      return;
    }
    // In real camera/AR touch mode, tapping straight onto an enemy shoots a raycast laser at it!
    if (e.pointerType === 'touch' && this.cameraActive) {
      this.isDragging = true;
      this.dragPointerId = e.pointerId;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.fireAtScreenPoint(e.clientX, e.clientY);
      return;
    }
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
    const scale = 0.0044 * this.sensitivity;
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
      this.targetYaw -= dx * scale * 1.15;
      this.targetPitch -= dy * scale * 1.15;
    } else if (e.pointerType === 'mouse') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      this.targetYaw = THREE.MathUtils.damp(this.targetYaw, -nx * 1.35 * this.sensitivity, 12, 0.05);
      this.targetPitch = THREE.MathUtils.damp(this.targetPitch, -ny * 0.52 * this.sensitivity, 12, 0.05);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.dragPointerId === e.pointerId) {
      this.isDragging = false;
      this.dragPointerId = null;
    }
    if (e.pointerType === 'mouse') this.setFiring(false);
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
      this.gyroBaseGamma = e.gamma ?? 0;
      return;
    }
    let dAlpha = e.alpha - this.gyroBaseAlpha;
    if (dAlpha > 180) dAlpha -= 360;
    if (dAlpha < -180) dAlpha += 360;
    const dBeta = e.beta - this.gyroBaseBeta;
    const rawGamma = (e.gamma ?? 0) - (this.gyroBaseGamma ?? 0);
    this.gyroGamma = THREE.MathUtils.clamp(rawGamma, -35, 35);
    this.targetYaw = THREE.MathUtils.degToRad(dAlpha) * 1.05 * this.sensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      THREE.MathUtils.degToRad(dBeta) * 0.9 * this.sensitivity,
      -0.78,
      0.85,
    );
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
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
    window.addEventListener('wheel', this.onWheel, { passive: true });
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
    void this.stopWebXrSession();
    this.stopCamera();

    const canvas = this.renderer.domElement;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('deviceorientation', this.onDeviceOrientation);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearCombatEntities();
    disposeWeaponLoader(this.renderer);
    disposeRealisticWeaponLoader(this.renderer);
    this.floorPbr?.dispose();
    this.envTexture?.dispose();
    this.particleGeo.dispose();
    this.shellGeo.dispose();
    this.unitBoltGeo.dispose();
    this.magDropGeo.dispose();
    this.hands.dispose();
    this.boltGeo.dispose();
    this.boltMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
