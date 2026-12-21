import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { tacticalVoice } from './audio/tacticalVoice';
import { ArmoryModal } from './components/ArmoryModal';
import { PauseModal, ResultModal } from './components/EndModal';
import { GameHUD } from './components/GameHUD';
import { LoginScreen } from './components/LoginScreen';
import { MigrationPlanModal } from './components/MigrationPlanModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleOverlay } from './components/TitleOverlay';
import { getLevelFromXp } from './data/gameData';
import { DEFAULT_PROXIMITY_RANGE_M } from './data/tacticalProgression';
import { LaserWarsEngine } from './game/LaserWarsEngine';
import {
  diagnoseFirebaseError,
  ensureInitialConnectionTest,
} from './net/firebaseConfig';
import {
  buyRealisticWeaponCloud,
  buyScifiWeaponCloud,
  equipRealisticWeaponCloud,
  equipScifiWeaponCloud,
  loadOrCreateCloudProfile,
  PlayerCloudProfile,
  recordMatchRewardsCloud,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeAuthState,
  upgradeRealisticWeaponCloud,
  upgradeScifiWeaponCloud,
} from './net/firebaseProfileService';
import { FirebaseTeamClient, RoomPlayerLoadout } from './net/firebaseTeamClient';
import {
  AppScreen,
  ArenaId,
  ArDiagnostics,
  ConnectionStatus,
  HudSnapshot,
  MatchResult,
  OnlineRoomState,
  SaveData,
  TeamId,
  WeaponId,
} from './types/game';
import { createDefaultSave } from './utils/storage';

const PREFS_KEY = 'wd_ui_prefs_v1';

function loadUiPrefs(): SaveData['settings'] {
  const defaults = createDefaultSave().settings;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData['settings']>;
    return {
      muted: Boolean(parsed.muted),
      useCamera: Boolean(parsed.useCamera),
      useGyro: Boolean(parsed.useGyro),
      sensitivity: Math.max(0.5, Math.min(2.0, Number(parsed.sensitivity) || 1.0)),
      preferredArena:
        parsed.preferredArena === 'garden' || parsed.preferredArena === 'yard'
          ? parsed.preferredArena
          : 'room',
      proximityRange: Math.max(
        10,
        Math.min(50, Number(parsed.proximityRange) || DEFAULT_PROXIMITY_RANGE_M),
      ),
    };
  } catch {
    return defaults;
  }
}

function saveUiPrefs(settings: SaveData['settings']): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors for non-account UI prefs
  }
}

function buildSaveFromProfile(profile: PlayerCloudProfile, settings: SaveData['settings']): SaveData {
  const base = createDefaultSave();
  return {
    ...base,
    credits: profile.credits,
    xp: profile.xp,
    unlockedWeapons: profile.unlockedWeapons,
    selectedWeapon: profile.selectedWeapon,
    upgrades: profile.upgrades,
    activeLoadout: profile.activeLoadout,
    unlockedRealistic: profile.unlockedRealistic,
    selectedRealistic: profile.selectedRealistic,
    realisticUpgrades: profile.realisticUpgrades,
    totalKills: profile.totalKills,
    totalShotsFired: profile.totalShotsFired,
    totalShotsHit: profile.totalShotsHit,
    bestScore: profile.bestScore,
    achievements: profile.achievements,
    settings,
  };
}

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  shield: 50,
  maxShield: 50,
  energy: 100,
  maxEnergy: 100,
  empReady: true,
  empCooldown: 0,
  weaponId: 'laser',
  activeLoadout: 'scifi',
  realisticWeaponId: 'Pistol_1',
  activeWeaponNameAr: 'بندقية الليزر',
  activeWeaponColor: '#FF4D6D',
  ammo: 20,
  maxAmmo: 20,
  isReloading: false,
  reloadProgress: 1,
  score: 0,
  wave: 1,
  totalWaves: 1,
  enemiesRemaining: 0,
  combo: 0,
  comboTimer: 0,
  kills: 0,
  shotsFired: 0,
  shotsHit: 0,
  crits: 0,
  elapsedTime: 0,
  hitMarker: 'none',
  hitMarkerSeq: 0,
  damageFlashSeq: 0,
  empFlashSeq: 0,
  waveBanner: null,
  waveBannerSeq: 0,
  boss: null,
  radarBlips: [],
  popups: [],
  cameraActive: false,
  arTrackingMode: 'none',
  webxrSupported: false,
  arSurfaceFound: false,
  arSurfacePlaced: false,
  isAiming: false,
  gyroActive: false,
  pointerLocked: false,
  targetLockedType: null,
  targetLockName: null,
  enemyInFov: false,
  fovThreatLevel: 0,
  auraTargets: [],
  proximityRange: DEFAULT_PROXIMITY_RANGE_M,
  closestEnemyDist: null,
  proximityIntensity: 0,
  enemyBehind: false,
  radarRange: 22,
  radarTier: 1,
  radarJammedByEnemy: false,
  jammerUnlocked: false,
  jammerActive: false,
  jammerActiveSec: 0,
  jammerCooldown: 0,
  jammerUnlockLevel: 3,
  scanUnlocked: false,
  scanActive: false,
  scanActiveSec: 0,
  scanCooldown: 0,
  scanUnlockLevel: 4,
  tacticalVoiceCaption: null,
  tacticalVoiceSeq: 0,
  weaponSwitching: false,
  pingMs: null,
  connectionStatus: 'connecting',
  onlinePlayersCount: 0,
  matchPlayersCount: 0,
  pvpMatch: null,
  teamMatch: null,
  mode: 'tdm',
  arenaId: 'room',
  stageId: 1,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<LaserWarsEngine | null>(null);
  const fbClientRef = useRef<FirebaseTeamClient | null>(null);

  const prefsRef = useRef<SaveData['settings']>(loadUiPrefs());
  const saveRef = useRef<SaveData>(buildSaveFromProfile({
    uid: '',
    displayName: 'مقاتل',
    photoURL: '',
    credits: 0,
    xp: 0,
    unlockedWeapons: ['laser'],
    selectedWeapon: 'laser',
    upgrades: createDefaultSave().upgrades,
    activeLoadout: 'scifi',
    unlockedRealistic: ['Pistol_1'],
    selectedRealistic: 'Pistol_1',
    realisticUpgrades: createDefaultSave().realisticUpgrades,
    totalKills: 0,
    totalDeaths: 0,
    totalWins: 0,
    totalMatches: 0,
    totalShotsFired: 0,
    totalShotsHit: 0,
    bestScore: 0,
    achievements: [],
  }, prefsRef.current));

  // Auth & Cloud Profile state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('مقاتل');
  const [playerPhotoURL, setPlayerPhotoURL] = useState('');
  const [save, setSave] = useState<SaveData>(() => saveRef.current);

  // UI & Room state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedTeam, setSelectedTeam] = useState<TeamId>('blue');
  const [showArmory, setShowArmory] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [mpFocus, setMpFocus] = useState<'create' | 'join'>('create');
  const [showMigration, setShowMigration] = useState(false);
  const [arDiagnostics, setArDiagnostics] = useState<ArDiagnostics | null>(null);

  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [mpRoom, setMpRoom] = useState<OnlineRoomState | null>(null);
  const [mpLoading, setMpLoading] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [winnerLabel, setWinnerLabel] = useState('');

  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;
  const hudRef = useRef<HudSnapshot>(hud);
  hudRef.current = hud;
  const lastPhaseRef = useRef<OnlineRoomState['phase'] | null>(null);
  const matchRewardRecordedRef = useRef<string | null>(null);
  const myPoseRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const respawnTimerRef = useRef<number | null>(null);

  const getCurrentLoadout = useCallback((): RoomPlayerLoadout => {
    const cur = saveRef.current;
    return {
      loadout: cur.activeLoadout,
      weaponId: cur.selectedWeapon,
      realisticWeaponId: cur.selectedRealistic,
      upgrades: cur.upgrades,
      realisticUpgrades: cur.realisticUpgrades,
    };
  }, []);

  const applyCloudProfile = useCallback(
    (profile: PlayerCloudProfile) => {
      setPlayerName(profile.displayName);
      setPlayerPhotoURL(profile.photoURL);
      const next = buildSaveFromProfile(profile, prefsRef.current);
      saveRef.current = next;
      setSave(next);
      engineRef.current?.setPlayerLevel(getLevelFromXp(next.xp).level);
      engineRef.current?.syncLoadout({
        activeLoadout: next.activeLoadout,
        unlockedWeapons: next.unlockedWeapons,
        selectedWeapon: next.selectedWeapon,
        upgrades: next.upgrades,
        unlockedRealistic: next.unlockedRealistic,
        selectedRealistic: next.selectedRealistic,
        realisticUpgrades: next.realisticUpgrades,
      });
      fbClientRef.current?.setLocalLoadout({
        loadout: next.activeLoadout,
        weaponId: next.selectedWeapon,
        realisticWeaponId: next.selectedRealistic,
        upgrades: next.upgrades,
        realisticUpgrades: next.realisticUpgrades,
      });
    },
    [],
  );

  const beginOnlineMatch = useCallback((room: OnlineRoomState) => {
    soundEngine.playWaveClear();
    matchRewardRecordedRef.current = null;
    setShowMultiplayer(false);
    setShowArmory(false);
    setMatchResult(null);
    setWinnerLabel('');
    setScreen('playing');
    const cur = saveRef.current;
    engineRef.current?.startMatch({
      mode: 'tdm',
      arenaId: room.arenaId,
      stageId: 1,
      weaponId: cur.selectedWeapon,
      unlockedWeapons: cur.unlockedWeapons,
      upgrades: cur.upgrades,
      activeLoadout: cur.activeLoadout,
      realisticWeaponId: cur.selectedRealistic,
      unlockedRealistic: cur.unlockedRealistic,
      realisticUpgrades: cur.realisticUpgrades,
      sensitivity: cur.settings.sensitivity,
    });
    engineRef.current?.syncOnlineRoom(room, authUserRef.current?.uid ?? null);
  }, []);

  const handleMatchEnded = useCallback(
    async (room: OnlineRoomState) => {
      const uid = authUserRef.current?.uid ?? null;
      const user = authUserRef.current;
      const key = `${room.code}_${room.blueScore}_${room.redScore}`;
      if (matchRewardRecordedRef.current === key) return;
      matchRewardRecordedRef.current = key;

      const me = uid ? room.players.find((p) => p.id === uid) : null;
      const won = Boolean(me && room.winnerTeam && me.team === room.winnerTeam);
      const label =
        room.winnerTeam === 'blue'
          ? `فاز الفريق الأزرق (${room.blueScore} - ${room.redScore})`
          : `فاز الفريق الأحمر (${room.redScore} - ${room.blueScore})`;
      setWinnerLabel(label);

      const kills = me?.kills ?? 0;
      const deaths = me?.deaths ?? 0;
      const score = me?.score ?? 0;
      const creditsEarned = (won ? 180 : 75) + kills * 25;
      const xpEarned = (won ? 150 : 60) + kills * 30;
      const shotsFired = hudRef.current.shotsFired;
      const shotsHit = hudRef.current.shotsHit;
      const accuracy =
        shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;

      const oldLevel = getLevelFromXp(saveRef.current.xp).level;
      let newLevel = getLevelFromXp(saveRef.current.xp + xpEarned).level;

      if (user) {
        try {
          const updated = await recordMatchRewardsCloud(user, {
            won,
            kills,
            deaths,
            score,
            shotsFired,
            shotsHit,
            creditsEarned,
            xpEarned,
          });
          applyCloudProfile(updated);
          newLevel = getLevelFromXp(updated.xp).level;
        } catch (err) {
          setShopNotice(diagnoseFirebaseError(err));
          window.setTimeout(() => setShopNotice(null), 5000);
        }
      }

      setMatchResult({
        victory: won,
        mode: 'tdm',
        arenaId: room.arenaId,
        stageId: 1,
        score,
        waveReached: 1,
        kills,
        bossKills: 0,
        accuracy,
        crits: 0,
        maxCombo: 1,
        creditsEarned,
        xpEarned,
        newLevel,
        leveledUp: newLevel > oldLevel,
        newlyUnlockedAchievements: [],
      });
      if (won) {
        engineRef.current?.announceVictory();
      }
      setScreen(won ? 'victory' : 'defeat');
    },
    [applyCloudProfile],
  );

  const beginOnlineMatchRef = useRef(beginOnlineMatch);
  beginOnlineMatchRef.current = beginOnlineMatch;
  const handleMatchEndedRef = useRef(handleMatchEnded);
  handleMatchEndedRef.current = handleMatchEnded;

  // Test Firestore connectivity and subscribe to official Google Auth state
  useEffect(() => {
    ensureInitialConnectionTest();
    const unsub = subscribeAuthState(async (user) => {
      setAuthUser(user);
      if (!user) {
        setAuthReady(true);
        return;
      }
      // Immediately reflect Google name & photo even before Firestore resolves
      setPlayerName((user.displayName || user.email?.split('@')[0] || 'مقاتل').slice(0, 24));
      setPlayerPhotoURL(user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : '');
      setAuthLoading(true);
      setAuthError(null);
      try {
        const profile = await loadOrCreateCloudProfile(user);
        applyCloudProfile(profile);
        setMpStatus('connected');
      } catch (err) {
        setAuthError(diagnoseFirebaseError(err));
      } finally {
        setAuthLoading(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [applyCloudProfile]);

  // Initialize Three.js Engine + Firebase Team Client once
  useEffect(() => {
    soundEngine.muted = prefsRef.current.muted;
    const mount = mountRef.current;
    if (!mount) return;

    const fbClient = new FirebaseTeamClient({
      onStatusChange: (status) => {
        setMpStatus(status);
        engineRef.current?.setConnectionInfo(status, null, 0);
      },
      onConnected: () => {
        setMpError(null);
        setMpStatus('connected');
      },
      onRoomUpdate: (room) => {
        setMpRoom(room);
        const uid = authUserRef.current?.uid ?? null;
        if (!room) {
          lastPhaseRef.current = null;
          engineRef.current?.syncOnlineRoom(null, uid);
          return;
        }

        const prevPhase = lastPhaseRef.current;
        lastPhaseRef.current = room.phase;

        engineRef.current?.setConnectionInfo('connected', null, room.players.length);
        if (room.phase === 'playing') {
          if (prevPhase !== 'playing' && screenRef.current !== 'playing') {
            beginOnlineMatchRef.current(room);
          } else {
            engineRef.current?.syncOnlineRoom(room, uid);
          }

          // Schedule automatic respawn for local player if dead
          const me = uid ? room.players.find((p) => p.id === uid) : null;
          if (me && !me.alive && me.respawnAt > 0) {
            const delay = Math.max(100, me.respawnAt - Date.now() + 80);
            if (respawnTimerRef.current) window.clearTimeout(respawnTimerRef.current);
            respawnTimerRef.current = window.setTimeout(() => {
              void fbClientRef.current?.respawnSelf();
            }, delay);
          }
        } else if (room.phase === 'ended' && prevPhase === 'playing') {
          engineRef.current?.syncOnlineRoom(room, uid);
          void handleMatchEndedRef.current(room);
        }
      },
      onRemoteShot: (event) => {
        engineRef.current?.spawnRemoteShot(
          event.shooterId,
          event.color,
          event.loadout,
          event.weaponId,
          event.end,
        );
      },
      onRemoteEmp: (event) => {
        engineRef.current?.triggerRemoteEmpAt(event.x, event.z, event.playerName);
      },
      onKillEvent: (item, room) => {
        engineRef.current?.syncOnlineRoom(room, authUserRef.current?.uid ?? null);
        engineRef.current?.handlePlayerKilled(
          item.killerId,
          item.victimId,
          item.killerName,
          item.victimName,
        );
      },
      onError: (msg) => {
        setMpError(msg);
      },
    });
    fbClientRef.current = fbClient;

    const engine = new LaserWarsEngine(mount, videoRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchEnd: () => {},
      onCameraError: (msg) => {
        setCameraNotice(msg);
        window.setTimeout(() => setCameraNotice(null), 5000);
      },
      onPvpPose: (x, z, yaw, pitch, moveSpeed) => {
        myPoseRef.current = { x, z };
        fbClientRef.current?.pushPose(x, z, yaw, pitch, moveSpeed);
      },
      onPvpShot: (payload) => {
        void fbClientRef.current?.sendShot(payload);
      },
      onPvpEmp: () => {
        void fbClientRef.current?.sendEmp(myPoseRef.current.x, myPoseRef.current.z);
      },
      onPvpJammer: (durationMs) => {
        void fbClientRef.current?.activateJammer(durationMs);
      },
    });
    tacticalVoice.setMuted(prefsRef.current.muted);
    engine.setProximityRange(prefsRef.current.proximityRange ?? DEFAULT_PROXIMITY_RANGE_M);
    engine.setPlayerLevel(getLevelFromXp(saveRef.current.xp).level);
    engine.applyArena(prefsRef.current.preferredArena);
    engineRef.current = engine;

    return () => {
      if (respawnTimerRef.current) window.clearTimeout(respawnTimerRef.current);
      fbClient.dispose();
      fbClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Escape menu handling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (showMigration) setShowMigration(false);
      else if (showMultiplayer) setShowMultiplayer(false);
      else if (showArmory) setShowArmory(false);
      else if (screen === 'playing') setScreen('paused');
      else if (screen === 'paused') setScreen('playing');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, showArmory, showMigration, showMultiplayer]);

  const handleGoogleSignIn = async () => {
    soundEngine.playClick();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogleAccount();
      const profile = await loadOrCreateCloudProfile(user);
      setAuthUser(user);
      applyCloudProfile(profile);
      setMpStatus('connected');
    } catch (err) {
      setAuthError(diagnoseFirebaseError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    await fbClientRef.current?.leaveRoom();
    engineRef.current?.returnToTitle();
    await signOutAccount();
    setMpRoom(null);
    setMatchResult(null);
    setShowMultiplayer(false);
    setShowArmory(false);
    setScreen('title');
  };

  const handleCreateRoom = async (arenaId: ArenaId, team: TeamId) => {
    soundEngine.playClick();
    setMpError(null);
    setMpLoading(true);
    setSelectedTeam(team);
    // ALWAYS open modal so any Firestore error message is immediately visible!
    setShowMultiplayer(true);
    try {
      await fbClientRef.current?.createRoom(arenaId, team, getCurrentLoadout());
    } finally {
      setMpLoading(false);
    }
  };

  const handleJoinRoom = async (code: string, team: TeamId) => {
    soundEngine.playClick();
    setMpError(null);
    setMpLoading(true);
    setSelectedTeam(team);
    try {
      await fbClientRef.current?.joinRoom(code, team, getCurrentLoadout());
    } finally {
      setMpLoading(false);
    }
  };

  const handleLeaveToTitle = () => {
    void fbClientRef.current?.leaveRoom();
    engineRef.current?.returnToTitle();
    setMatchResult(null);
    setMpRoom(null);
    setScreen('title');
  };

  const updateUiPrefs = (patch: Partial<SaveData['settings']>) => {
    const nextPrefs = { ...prefsRef.current, ...patch };
    prefsRef.current = nextPrefs;
    saveUiPrefs(nextPrefs);
    const nextSave = { ...saveRef.current, settings: nextPrefs };
    saveRef.current = nextSave;
    setSave(nextSave);
  };

  const handleToggleCamera = async () => {
    soundEngine.playClick();
    const enabled = await engineRef.current?.setCameraEnabled(!hud.cameraActive);
    updateUiPrefs({ useCamera: Boolean(enabled) });
  };

  const handleToggleGyro = async () => {
    soundEngine.playClick();
    const enabled = await engineRef.current?.setGyroEnabled(!hud.gyroActive);
    updateUiPrefs({ useGyro: Boolean(enabled) });
  };

  const handleToggleMute = () => {
    const nextMuted = !prefsRef.current.muted;
    soundEngine.muted = nextMuted;
    tacticalVoice.setMuted(nextMuted);
    if (!nextMuted) soundEngine.playClick();
    updateUiPrefs({ muted: nextMuted });
  };

  const handleRetryCloudSync = async () => {
    const user = authUserRef.current;
    if (!user) return;
    setAuthError(null);
    try {
      const profile = await loadOrCreateCloudProfile(user);
      applyCloudProfile(profile);
      setMpStatus('connected');
    } catch (err) {
      setAuthError(diagnoseFirebaseError(err));
    }
  };

  // Cloud-validated shop mutations (Firestore transactions)
  const runShopAction = async (fn: (user: User) => Promise<PlayerCloudProfile>) => {
    const user = authUserRef.current;
    if (!user) return;
    try {
      const updated = await fn(user);
      applyCloudProfile(updated);
    } catch (err) {
      setShopNotice(diagnoseFirebaseError(err));
      window.setTimeout(() => setShopNotice(null), 4000);
    }
  };

  const handleBuyWeapon = (wid: WeaponId) => {
    soundEngine.playWaveClear();
    void runShopAction((user) => buyScifiWeaponCloud(user, wid));
  };

  const handleEquipWeapon = (wid: WeaponId) => {
    soundEngine.playClick();
    void runShopAction((user) => equipScifiWeaponCloud(user, wid));
  };

  const handleUpgradeWeapon = (wid: WeaponId, stat: 'damage' | 'fireRate' | 'mag') => {
    soundEngine.playReload();
    void runShopAction((user) => upgradeScifiWeaponCloud(user, wid, stat));
  };

  const handleBuyRealisticWeapon = (weaponId: string) => {
    soundEngine.playWaveClear();
    void runShopAction((user) => buyRealisticWeaponCloud(user, weaponId));
  };

  const handleEquipRealisticWeapon = (weaponId: string) => {
    soundEngine.playClick();
    void runShopAction((user) => equipRealisticWeaponCloud(user, weaponId));
  };

  const handleUpgradeRealisticWeapon = (weaponId: string, stat: 'damage' | 'fireRate' | 'mag') => {
    soundEngine.playReload();
    void runShopAction((user) => upgradeRealisticWeaponCloud(user, weaponId, stat));
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050912]">
      {/* Live Camera Video Layer (WebAR behind transparent Three.js canvas) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`fixed inset-0 w-full h-full object-cover z-0 transition-opacity duration-300 ${
          hud.cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-10" />

      {/* Shop / Cloud error toast */}
      {shopNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-md hud-panel-red chamfer-btn px-4 py-2.5 text-xs text-rose-100 text-center">
          {shopNotice}
        </div>
      )}

      {/* Official Google Sign-In Gate (shown before entering game!) */}
      {!authUser && (
        <LoginScreen
          initializing={!authReady}
          loading={authLoading}
          error={authError}
          onGoogleSignIn={() => void handleGoogleSignIn()}
        />
      )}

      {/* Post-Login Clean Main Menu */}
      {authUser && screen === 'title' && (
        <TitleOverlay
          save={save}
          playerName={playerName}
          playerPhotoURL={playerPhotoURL}
          selectedTeam={selectedTeam}
          cameraActive={hud.cameraActive}
          cameraNotice={cameraNotice}
          cloudError={authError}
          busyAction={mpLoading}
          onRetryCloudSync={() => void handleRetryCloudSync()}
          onSelectTeam={(t) => {
            soundEngine.playClick();
            setSelectedTeam(t);
          }}
          onOpenOnlineMultiplayer={() => {
            soundEngine.playClick();
            setMpError(null);
            setMpFocus('create');
            setShowMultiplayer(true);
          }}
          onCreateRoomNow={() => {
            setMpFocus('create');
            void handleCreateRoom(prefsRef.current.preferredArena, selectedTeam);
          }}
          onOpenJoinByCode={() => {
            soundEngine.playClick();
            setMpError(null);
            setMpFocus('join');
            setShowMultiplayer(true);
          }}
          onOpenArmory={() => {
            soundEngine.playClick();
            setShowArmory(true);
          }}
          onOpenMigrationReport={() => {
            soundEngine.playClick();
            setArDiagnostics(engineRef.current?.getArDiagnostics() ?? null);
            setShowMigration(true);
          }}
          onToggleCamera={() => void handleToggleCamera()}
          onToggleMute={handleToggleMute}
          onSignOut={() => void handleSignOut()}
        />
      )}

      {/* Active Online PvP Gameplay HUD */}
      {authUser && screen === 'playing' && (
        <GameHUD
          hud={hud}
          unlockedWeapons={save.unlockedWeapons}
          unlockedRealistic={save.unlockedRealistic}
          muted={save.settings.muted}
          onFireStart={() => engineRef.current?.setFiring(true)}
          onFireEnd={() => engineRef.current?.setFiring(false)}
          onAimChange={(active) => engineRef.current?.setAiming(active)}
          onReload={() => engineRef.current?.triggerReload()}
          onEmp={() => engineRef.current?.triggerEmp()}
          onSelectWeapon={(wid) => {
            engineRef.current?.equipWeapon(wid);
            void runShopAction((user) => equipScifiWeaponCloud(user, wid));
          }}
          onSelectRealistic={(rid) => {
            engineRef.current?.equipRealisticWeapon(rid);
            void runShopAction((user) => equipRealisticWeaponCloud(user, rid));
          }}
          onCycleWeapon={() => engineRef.current?.cycleWeapon(1)}
          onPause={() => setScreen('paused')}
          onToggleMute={handleToggleMute}
          onToggleCamera={() => void handleToggleCamera()}
          onToggleGyro={() => void handleToggleGyro()}
          onRecenterAr={() => engineRef.current?.recenterArAnchor()}
          onPlaceArAnchor={() => engineRef.current?.placeArArenaAtReticle()}
          onMoveInput={(x, y) => engineRef.current?.setMoveInput(x, y)}
          onDash={() => engineRef.current?.triggerDash()}
          onJammer={() => engineRef.current?.triggerRadarJammer()}
          onScan={() => engineRef.current?.triggerTacticalScan()}
          onSetProximityRange={(meters) => {
            engineRef.current?.setProximityRange(meters);
            updateUiPrefs({ proximityRange: meters });
          }}
          onOpenDiagnostics={() => {
            soundEngine.playClick();
            setArDiagnostics(engineRef.current?.getArDiagnostics() ?? null);
            setShowMigration(true);
          }}
        />
      )}

      {/* Pause Menu */}
      {authUser && screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onLeaveMatch={handleLeaveToTitle}
        />
      )}

      {/* Match Result Modal */}
      {authUser && (screen === 'victory' || screen === 'defeat') && matchResult && (
        <ResultModal
          result={matchResult}
          winnerLabel={winnerLabel}
          onFindMatch={() => {
            void fbClientRef.current?.leaveRoom();
            engineRef.current?.returnToTitle();
            setMatchResult(null);
            setMpRoom(null);
            setScreen('title');
            setShowMultiplayer(true);
          }}
          onOpenArmory={() => setShowArmory(true)}
          onExit={handleLeaveToTitle}
        />
      )}

      {/* Dual Weapon Shops (Sci-Fi + Realistic), synced to Cloud Firestore */}
      {authUser && showArmory && (
        <ArmoryModal
          save={save}
          onClose={() => setShowArmory(false)}
          onBuyWeapon={handleBuyWeapon}
          onEquipWeapon={handleEquipWeapon}
          onUpgradeWeapon={handleUpgradeWeapon}
          onBuyRealisticWeapon={handleBuyRealisticWeapon}
          onEquipRealisticWeapon={handleEquipRealisticWeapon}
          onUpgradeRealisticWeapon={handleUpgradeRealisticWeapon}
        />
      )}

      {/* Firebase Blue vs Red Rooms Lobby */}
      {authUser && showMultiplayer && (
        <MultiplayerModal
          status={mpStatus}
          room={mpRoom}
          playerId={authUser.uid}
          defaultArena={prefsRef.current.preferredArena}
          defaultTeam={selectedTeam}
          initialFocus={mpFocus}
          loading={mpLoading}
          error={mpError}
          onClose={() => setShowMultiplayer(false)}
          onSelectTeam={(t) => setSelectedTeam(t)}
          onCreateRoom={(arenaId, team) => void handleCreateRoom(arenaId, team)}
          onJoinRoom={(code, team) => void handleJoinRoom(code, team)}
          onLeaveRoom={() => void fbClientRef.current?.leaveRoom()}
          onSwitchTeam={(t) => void fbClientRef.current?.switchTeam(t)}
          onSetArena={(arenaId) => {
            updateUiPrefs({ preferredArena: arenaId });
            void fbClientRef.current?.setArena(arenaId);
            engineRef.current?.applyArena(arenaId);
          }}
          onStartMatch={() => {
            setMpLoading(true);
            void fbClientRef.current?.startMatch().finally(() => setMpLoading(false));
          }}
        />
      )}

      {/* Unity AR Foundation / ARCore Verification & Migration Report Modal */}
      {showMigration && (
        <MigrationPlanModal
          diagnostics={arDiagnostics}
          onRefreshDiagnostics={() => setArDiagnostics(engineRef.current?.getArDiagnostics() ?? null)}
          onClose={() => setShowMigration(false)}
        />
      )}
    </div>
  );
}
