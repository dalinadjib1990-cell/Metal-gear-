export type WeaponId = 'laser' | 'shotgun' | 'ion' | 'plasma' | 'electric' | 'rocket' | 'boss';

export type LoadoutMode = 'scifi' | 'realistic';

export type EnemyType = 'scout' | 'assault' | 'drone' | 'boss';

export type GameMode = 'campaign' | 'survival' | 'daily' | 'multiplayer' | 'team_pvp';

export type TeamId = 'blue' | 'red';

export interface TeamPlayerState {
  id: string;
  name: string;
  team: TeamId;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  respawnAt: number;
  lastSeenMs: number;
}

export interface TeamKillFeedItem {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  timestamp: number;
}

export interface TeamRoomState {
  code: string;
  arenaId: ArenaId;
  hostId: string;
  phase: 'lobby' | 'playing' | 'ended';
  scoreLimit: number;
  blueScore: number;
  redScore: number;
  winnerTeam: TeamId | null;
  players: Record<string, TeamPlayerState>;
  killFeed: TeamKillFeedItem[];
  updatedAt: number;
}

export type ArenaId = 'room' | 'garden' | 'yard';

export type AppScreen = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export interface WeaponConfig {
  id: WeaponId;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  typeAr: string;
  glbUrl: string;
  previewUrl: string;
  cost: number;
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  energyPerShot: number;
  range: number;
  pellets: number;
  spread: number; // radians cone half-angle
  splashRadius: number;
  chainCount: number;
  piercing: boolean;
  recoil: number;
  color: string;
  colorHex: number;
}

export interface WeaponUpgradeState {
  damageLevel: number; // 0..3
  fireRateLevel: number; // 0..3
  magLevel: number; // 0..3
}

export interface ComputedWeaponStats {
  damage: number;
  fireRate: number;
  magSize: number;
  reloadTime: number;
  energyPerShot: number;
  range: number;
  pellets: number;
  spread: number;
  splashRadius: number;
  chainCount: number;
  piercing: boolean;
  recoil: number;
}

export interface ArenaConfig {
  id: ArenaId;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  skyTop: string;
  skyBottom: string;
  fogColor: number;
  fogDensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  accentColor: number;
}

export interface CampaignStage {
  id: number;
  nameAr: string;
  arenaId: ArenaId;
  waves: number;
  enemyMultiplier: number;
  hasBoss: boolean;
  rewardCredits: number;
  rewardXp: number;
}

export interface DailyChallenge {
  dateKey: string;
  titleAr: string;
  descriptionAr: string;
  arenaId: ArenaId;
  forcedWeapon: WeaponId | null;
  waves: number;
  rewardCredits: number;
  rewardXp: number;
  enemySpeedBoost: number;
  enemyHpBoost: number;
}

export interface AchievementDef {
  id: string;
  titleAr: string;
  descAr: string;
  rewardCredits: number;
}

export interface LeaderboardEntry {
  id: string;
  mode: GameMode;
  arenaId: ArenaId;
  score: number;
  wave: number;
  kills: number;
  accuracy: number;
  date: string;
}

export interface SaveData {
  credits: number;
  xp: number;
  unlockedWeapons: WeaponId[];
  selectedWeapon: WeaponId;
  upgrades: Record<WeaponId, WeaponUpgradeState>;
  // Separate Realistic Armory (Quaternius Ultimate Gun Pack OBJ/MTL) inventory
  activeLoadout: LoadoutMode;
  unlockedRealistic: string[];
  selectedRealistic: string;
  realisticUpgrades: Record<string, WeaponUpgradeState>;
  campaignUnlockedStage: number; // 1..5
  completedStages: number[];
  dailyCompletedDate: string | null;
  achievements: string[];
  totalKills: number;
  totalBossKills: number;
  totalShotsFired: number;
  totalShotsHit: number;
  bestSurvivalWave: number;
  bestScore: number;
  leaderboard: LeaderboardEntry[];
  settings: {
    muted: boolean;
    useCamera: boolean;
    useGyro: boolean;
    sensitivity: number; // 0.5..2.0
    preferredArena: ArenaId;
  };
}

export interface FloatingPopup {
  id: number;
  text: string;
  x: number; // screen %
  y: number; // screen %
  color: string;
  isCrit: boolean;
}

export interface RadarBlip {
  id: number;
  angle: number; // radians relative to camera forward (0 = ahead, +right, -left)
  distNorm: number; // 0..1
  type: EnemyType;
  charging: boolean;
}

export type ArTrackingMode = 'none' | 'camera_gyro' | 'webxr';

export interface ArDiagnostics {
  cameraStreamActive: boolean;
  cameraTrackLabel: string;
  virtualBgHidden: boolean;
  shadowCatcherVisible: boolean;
  webxrSupported: boolean;
  webxrDepthApiPresent: boolean;
  depthOcclusionActive: boolean;
  arTrackingMode: ArTrackingMode;
  arSurfaceFound: boolean;
  arSurfacePlaced: boolean;
  gyroAvailable: boolean;
  gyroActive: boolean;
  strictMeshRaycastInAr: boolean;
  enemiesLive: number;
  lastRayHitType: 'none' | 'mesh_hit' | 'mesh_crit' | 'miss';
  lastRayHitDist: number | null;
  persistentAnchorsSupported: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  energy: number;
  maxEnergy: number;
  empReady: boolean;
  empCooldown: number;
  weaponId: WeaponId;
  activeLoadout: LoadoutMode;
  realisticWeaponId: string;
  activeWeaponNameAr: string;
  activeWeaponColor: string;
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  score: number;
  wave: number;
  totalWaves: number;
  enemiesRemaining: number;
  combo: number;
  comboTimer: number; // 0..1
  kills: number;
  shotsFired: number;
  shotsHit: number;
  crits: number;
  elapsedTime: number;
  hitMarker: 'none' | 'hit' | 'crit' | 'kill';
  hitMarkerSeq: number;
  damageFlashSeq: number;
  empFlashSeq: number;
  waveBanner: string | null;
  waveBannerSeq: number;
  boss: {
    nameAr: string;
    hp: number;
    maxHp: number;
    shieldActive: boolean;
  } | null;
  radarBlips: RadarBlip[];
  popups: FloatingPopup[];
  cameraActive: boolean;
  arTrackingMode: ArTrackingMode;
  webxrSupported: boolean;
  arSurfaceFound: boolean;
  arSurfacePlaced: boolean;
  isAiming: boolean;
  gyroActive: boolean;
  pointerLocked: boolean;
  targetLockedType: EnemyType | null;
  targetLockName: string | null;
  enemyInFov: boolean;
  fovThreatLevel: number; // 0..1 intensity for red camera-edge threat lighting
  weaponSwitching: boolean;
  teamMatch?: {
    roomCode: string;
    myTeam: TeamId;
    blueScore: number;
    redScore: number;
    scoreLimit: number;
    respawnSec: number;
    killFeed: TeamKillFeedItem[];
  } | null;
  mode: GameMode;
  arenaId: ArenaId;
  stageId: number;
}

export interface MatchResult {
  victory: boolean;
  mode: GameMode;
  arenaId: ArenaId;
  stageId: number;
  score: number;
  waveReached: number;
  kills: number;
  bossKills: number;
  accuracy: number;
  crits: number;
  maxCombo: number;
  creditsEarned: number;
  xpEarned: number;
  newLevel: number;
  leveledUp: boolean;
  newlyUnlockedAchievements: AchievementDef[];
}
