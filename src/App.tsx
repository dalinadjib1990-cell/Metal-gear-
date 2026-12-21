import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Shield, Swords, User as UserIcon, X } from 'lucide-react';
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
import { diagnoseFirebaseError } from './net/firebaseConfig';
import {
  signInWithGoogleAccount,
  signOutAccount,
  subscribeAuthState,
} from './net/firebaseProfileService';
import { MatchRewardEntry, MultiplayerClient } from './net/multiplayerClient';
import {
  AppScreen,
  ArenaId,
  ArDiagnostics,
  ConnectionStatus,
  HudSnapshot,
  MatchResult,
  OnlineDirectoryPlayer,
  OnlineRoomState,
  RoomInviteEvent,
  SaveData,
  ServerProfilePayload,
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

function buildSaveFromServerProfile(
  profile: ServerProfilePayload,
  settings: SaveData['settings'],
): SaveData {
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

function makeGoogleToken(uid: string): string {
  const sanitized = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 58);
  return `g_${sanitized}`;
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
  const mpClientRef = useRef<MultiplayerClient | null>(null);

  const prefsRef = useRef<SaveData['settings']>(loadUiPrefs());
  const saveRef = useRef<SaveData>({
    ...createDefaultSave(),
    settings: prefsRef.current,
  });

  // Google Auth state (Firebase Auth)
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('مقاتل');
  const [playerPhotoURL, setPlayerPhotoURL] = useState('');
  const [save, setSave] = useState<SaveData>(() => saveRef.current);

  // Live Multiplayer Server state
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [mpPing, setMpPing] = useState<number | null>(null);
  const [mpRoom, setMpRoom] = useState<OnlineRoomState | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlineDirectoryPlayer[]>([]);
  const [roomInvite, setRoomInvite] = useState<RoomInviteEvent | null>(null);
  const [mpLoading, setMpLoading] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpNotice, setMpNotice] = useState<string | null>(null);

  // UI state
  const [screen, setScreen] = useState<AppScreen>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedTeam, setSelectedTeam] = useState<TeamId>('blue');
  const [showArmory, setShowArmory] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [mpFocus, setMpFocus] = useState<'create' | 'join'>('create');
  const [showMigration, setShowMigration] = useState(false);
  const [arDiagnostics, setArDiagnostics] = useState<ArDiagnostics | null>(null);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [winnerLabel, setWinnerLabel] = useState('');

  const myPlayerIdRef = useRef<string | null>(null);
  myPlayerIdRef.current = myPlayerId;
  const playerNameRef = useRef<string>(playerName);
  playerNameRef.current = playerName;
  const screenRef = useRef<AppScreen>(screen);
  screenRef.current = screen;
  const hudRef = useRef<HudSnapshot>(hud);
  hudRef.current = hud;
  const mpStatusRef = useRef<ConnectionStatus>(mpStatus);
  mpStatusRef.current = mpStatus;
  const mpPingRef = useRef<number | null>(mpPing);
  mpPingRef.current = mpPing;
  const onlineCountRef = useRef<number>(0);
  const noticeTimerRef = useRef<number | null>(null);

  const showTempNotice = useCallback((text: string) => {
    setMpNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setMpNotice(null), 4000);
  }, []);

  const applyServerProfile = useCallback((profile: ServerProfilePayload) => {
    if (profile.name) {
      setPlayerName(profile.name);
      playerNameRef.current = profile.name;
    }
    const next = buildSaveFromServerProfile(profile, prefsRef.current);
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
  }, []);

  const beginOnlineMatch = useCallback((room: OnlineRoomState) => {
    soundEngine.playWaveClear();
    setMpLoading(false);
    setShowMultiplayer(false);
    setShowArmory(false);
    setRoomInvite(null);
    setMatchResult(null);
    setWinnerLabel('');
    setScreen('playing');
    const cur = saveRef.current;
    engineRef.current?.startMatch({
      mode: room.matchMode,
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
    engineRef.current?.syncOnlineRoom(room, myPlayerIdRef.current);
  }, []);

  const handleServerMatchEnded = useCallback(
    (room: OnlineRoomState, rewards: Record<string, MatchRewardEntry>) => {
      const pid = myPlayerIdRef.current;
      const me = pid ? room.players.find((p) => p.id === pid) : null;
      const reward = pid ? rewards[pid] : undefined;
      const won =
        reward?.won ??
        (room.matchMode === 'tdm'
          ? Boolean(me && room.winnerTeam && me.team === room.winnerTeam)
          : Boolean(me && room.winnerPlayerId && me.id === room.winnerPlayerId));

      const label =
        room.matchMode === 'tdm'
          ? room.winnerTeam === 'blue'
            ? `فاز الفريق الأزرق (${room.blueScore} - ${room.redScore})`
            : `فاز الفريق الأحمر (${room.redScore} - ${room.blueScore})`
          : `الفائز: ${room.winnerPlayerName || '—'}`;
      setWinnerLabel(label);

      const kills = me?.kills ?? 0;
      const score = me?.score ?? 0;
      const creditsEarned = reward?.creditsEarned ?? (won ? 180 : 75) + kills * 25;
      const xpEarned = reward?.xpEarned ?? (won ? 150 : 60) + kills * 30;
      const shotsFired = hudRef.current.shotsFired;
      const shotsHit = hudRef.current.shotsHit;
      const accuracy =
        shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
      const oldLevel = getLevelFromXp(saveRef.current.xp).level;
      const newLevel = getLevelFromXp(saveRef.current.xp + xpEarned).level;

      setMatchResult({
        victory: won,
        mode: room.matchMode,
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
    [],
  );

  const beginOnlineMatchRef = useRef(beginOnlineMatch);
  beginOnlineMatchRef.current = beginOnlineMatch;
  const handleServerMatchEndedRef = useRef(handleServerMatchEnded);
  handleServerMatchEndedRef.current = handleServerMatchEnded;
  const applyServerProfileRef = useRef(applyServerProfile);
  applyServerProfileRef.current = applyServerProfile;

  // Subscribe to official Firebase Google Sign-In state
  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      if (user) {
        const displayName = (user.displayName || user.email?.split('@')[0] || 'مقاتل').slice(0, 24);
        const photo = user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : '';
        setPlayerName(displayName);
        playerNameRef.current = displayName;
        setPlayerPhotoURL(photo);
      } else {
        setMyPlayerId(null);
        myPlayerIdRef.current = null;
        setMpRoom(null);
        setOnlinePlayers([]);
        setRoomInvite(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Initialize Three.js Engine once
  useEffect(() => {
    soundEngine.muted = prefsRef.current.muted;
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new LaserWarsEngine(mount, videoRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchEnd: () => {},
      onCameraError: (msg) => {
        setCameraNotice(msg);
        window.setTimeout(() => setCameraNotice(null), 5000);
      },
      onPvpPose: (x, z, yaw, pitch, moveSpeed) => {
        mpClientRef.current?.sendPose(x, z, yaw, pitch, moveSpeed);
      },
      onPvpShot: (payload) => {
        mpClientRef.current?.sendShoot(payload);
      },
      onPvpEmp: () => {
        mpClientRef.current?.sendEmp();
      },
      onPvpJammer: (durationMs) => {
        mpClientRef.current?.sendJammer(durationMs);
      },
    });
    tacticalVoice.setMuted(prefsRef.current.muted);
    engine.setProximityRange(prefsRef.current.proximityRange ?? DEFAULT_PROXIMITY_RANGE_M);
    engine.setPlayerLevel(getLevelFromXp(saveRef.current.xp).level);
    engine.applyArena(prefsRef.current.preferredArena);
    engineRef.current = engine;

    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Connect live authoritative multiplayer server ONLY while signed in with Google
  useEffect(() => {
    if (!authUser) {
      if (mpClientRef.current) {
        mpClientRef.current.leaveRoom();
        mpClientRef.current.dispose();
        mpClientRef.current = null;
      }
      return;
    }

    const displayName = (authUser.displayName || authUser.email?.split('@')[0] || 'مقاتل').slice(0, 24);
    const photo = authUser.photoURL && authUser.photoURL.startsWith('https://') ? authUser.photoURL : '';
    const googleToken = makeGoogleToken(authUser.uid);

    const client = new MultiplayerClient({
      onStatus: (status) => {
        setMpStatus(status);
        mpStatusRef.current = status;
        engineRef.current?.setConnectionInfo(status, mpPingRef.current, onlineCountRef.current);
      },
      onPing: (pingMs) => {
        setMpPing(pingMs);
        mpPingRef.current = pingMs;
        engineRef.current?.setConnectionInfo(mpStatusRef.current, pingMs, onlineCountRef.current);
      },
      onServerStats: (stats) => {
        onlineCountRef.current = stats.onlinePlayers;
        engineRef.current?.setConnectionInfo(mpStatusRef.current, mpPingRef.current, stats.onlinePlayers);
      },
      onOnlinePlayers: (players) => {
        setOnlinePlayers(players);
        onlineCountRef.current = players.length;
        engineRef.current?.setConnectionInfo(mpStatusRef.current, mpPingRef.current, players.length);
      },
      onRoomInvite: (invite) => {
        soundEngine.playWaveClear();
        setRoomInvite(invite);
      },
      onInviteSent: ({ targetName, roomCode, relation }) => {
        const relLabel = relation === 'friend' ? 'كصديق' : 'كخصم';
        showTempNotice(`تم إرسال دعوة ${relLabel} إلى ${targetName} (غرفة #${roomCode})`);
      },
      onAuthed: (pid, profile) => {
        setMyPlayerId(pid);
        myPlayerIdRef.current = pid;
        setMpError(null);
        applyServerProfileRef.current(profile);
      },
      onProfileState: (profile) => {
        applyServerProfileRef.current(profile);
      },
      onJoined: (pid, room) => {
        setMyPlayerId(pid);
        myPlayerIdRef.current = pid;
        setMpRoom(room);
        setMpLoading(false);
        setMpError(null);
        if (room.phase === 'playing') {
          beginOnlineMatchRef.current(room);
        } else {
          engineRef.current?.syncOnlineRoom(room, pid);
        }
      },
      onRoomState: (room) => {
        setMpRoom(room);
        if (room.phase === 'playing' && screenRef.current === 'playing') {
          engineRef.current?.syncOnlineRoom(room, myPlayerIdRef.current);
        } else if (room.phase === 'playing' && screenRef.current === 'title') {
          beginOnlineMatchRef.current(room);
        } else {
          engineRef.current?.syncOnlineRoom(room, myPlayerIdRef.current);
        }
      },
      onLeft: () => {
        setMpRoom(null);
        engineRef.current?.syncOnlineRoom(null, myPlayerIdRef.current);
      },
      onMatchStarted: (room) => {
        setMpRoom(room);
        beginOnlineMatchRef.current(room);
      },
      onRemoteShot: (data) => {
        engineRef.current?.spawnRemoteShot(
          data.shooterId,
          data.color,
          data.loadout,
          data.weaponId,
          data.end,
        );
      },
      onPlayerDamaged: (data) => {
        engineRef.current?.handlePlayerDamaged(data);
      },
      onPlayerKilled: (data) => {
        setMpRoom(data.room);
        engineRef.current?.syncOnlineRoom(data.room, myPlayerIdRef.current);
        engineRef.current?.handlePlayerKilled(
          data.killerId,
          data.victimId,
          data.feedItem.killerName,
          data.feedItem.victimName,
        );
      },
      onPlayerRespawned: (data) => {
        engineRef.current?.handlePlayerRespawned(
          data.playerId,
          data.x,
          data.y,
          data.z,
          data.hp,
        );
      },
      onMatchEnded: ({ room, rewards }) => {
        setMpRoom(room);
        engineRef.current?.syncOnlineRoom(room, myPlayerIdRef.current);
        handleServerMatchEndedRef.current(room, rewards);
      },
      onEmpEvent: (data) => {
        engineRef.current?.triggerRemoteEmpAt(data.x, data.z, data.playerName);
      },
      onError: (msg) => {
        setMpLoading(false);
        setMpError(msg);
        setShopNotice(msg);
        window.setTimeout(() => setShopNotice(null), 4000);
      },
    });

    client.configureAuth(displayName, undefined, googleToken, photo);
    client.connect();
    mpClientRef.current = client;

    return () => {
      client.dispose();
      if (mpClientRef.current === client) {
        mpClientRef.current = null;
      }
    };
  }, [authUser, showTempNotice]);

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
      setAuthUser(user);
    } catch (err) {
      setAuthError(diagnoseFirebaseError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    mpClientRef.current?.leaveRoom();
    mpClientRef.current?.dispose();
    mpClientRef.current = null;
    engineRef.current?.returnToTitle();
    await signOutAccount();
    setMpRoom(null);
    setOnlinePlayers([]);
    setRoomInvite(null);
    setMatchResult(null);
    setShowMultiplayer(false);
    setShowArmory(false);
    setScreen('title');
  };

  const handleCreateRoom = (arenaId: ArenaId, team: TeamId) => {
    soundEngine.playClick();
    setMpError(null);
    setMpLoading(true);
    setSelectedTeam(team);
    setShowMultiplayer(true);
    mpClientRef.current?.createRoom(playerNameRef.current, 'tdm', arenaId, true, team);
  };

  const handleJoinRoom = (code: string, team: TeamId) => {
    soundEngine.playClick();
    setMpError(null);
    setMpLoading(true);
    setSelectedTeam(team);
    mpClientRef.current?.joinRoom(code, playerNameRef.current, team);
  };

  const handleInvitePlayer = (
    targetId: string,
    relation: 'friend' | 'enemy',
    arenaId: ArenaId,
    team: TeamId,
  ) => {
    soundEngine.playClick();
    setMpError(null);
    setSelectedTeam(team);
    mpClientRef.current?.invitePlayer(targetId, relation, arenaId, team);
  };

  const handleAcceptInvite = (invite: RoomInviteEvent) => {
    soundEngine.playClick();
    setRoomInvite(null);
    setMpError(null);
    setMpLoading(true);
    setSelectedTeam(invite.suggestedTeam);
    setShowMultiplayer(true);
    mpClientRef.current?.joinRoom(invite.roomCode, playerNameRef.current, invite.suggestedTeam);
  };

  const handleLeaveToTitle = () => {
    mpClientRef.current?.leaveRoom();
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

  // Server-validated dual-shop mutations
  const handleBuyWeapon = (wid: WeaponId) => {
    soundEngine.playWaveClear();
    mpClientRef.current?.buyScifi(wid);
  };

  const handleEquipWeapon = (wid: WeaponId) => {
    soundEngine.playClick();
    mpClientRef.current?.equipScifi(wid);
  };

  const handleUpgradeWeapon = (wid: WeaponId, stat: 'damage' | 'fireRate' | 'mag') => {
    soundEngine.playReload();
    mpClientRef.current?.upgradeScifi(wid, stat);
  };

  const handleBuyRealisticWeapon = (weaponId: string) => {
    soundEngine.playWaveClear();
    mpClientRef.current?.buyRealistic(weaponId);
  };

  const handleEquipRealisticWeapon = (weaponId: string) => {
    soundEngine.playClick();
    mpClientRef.current?.equipRealistic(weaponId);
  };

  const handleUpgradeRealisticWeapon = (weaponId: string, stat: 'damage' | 'fireRate' | 'mag') => {
    soundEngine.playReload();
    mpClientRef.current?.upgradeRealistic(weaponId, stat);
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

      {/* Error / Action Notice Toast */}
      {shopNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-[92vw] sm:max-w-md hud-panel-red chamfer-btn px-4 py-2.5 text-xs text-rose-100 text-center">
          {shopNotice}
        </div>
      )}

      {/* Floating Real-Time Room Invite Popup (visible anywhere!) */}
      {authUser && roomInvite && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] w-[94vw] max-w-md bg-[#071022]/96 border border-[#00D4FF]/80 chamfer-card p-3 shadow-[0_10px_40px_rgba(0,0,0,0.75)]">
          <div className="flex items-start gap-2.5">
            {roomInvite.fromPhotoURL ? (
              <img
                src={roomInvite.fromPhotoURL}
                alt={roomInvite.fromName}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full border border-[#00D4FF]/70 object-cover shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full border border-[#00D4FF]/70 bg-[#0b1b33] flex items-center justify-center shrink-0">
                <UserIcon className="w-5 h-5 text-[#00D4FF]" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs sm:text-sm font-bold text-white leading-snug">
                <span>{roomInvite.fromName}</span>{' '}
                <span className="text-slate-300 font-normal">يدعوك للعب</span>{' '}
                <span
                  className={
                    roomInvite.relation === 'friend' ? 'text-sky-300' : 'text-rose-300'
                  }
                >
                  {roomInvite.relation === 'friend'
                    ? 'كصديق (نفس الفريق)'
                    : 'كخصم (الفريق المقابل)'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono-num">
                رمز الغرفة: <span className="text-[#00D4FF] font-bold">#{roomInvite.roomCode}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRoomInvite(null)}
              aria-label="إغلاق الدعوة"
              className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5">
            <button
              type="button"
              onClick={() => handleAcceptInvite(roomInvite)}
              className={`chamfer-btn py-2 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer ${
                roomInvite.relation === 'friend'
                  ? 'bg-sky-500 hover:bg-sky-400'
                  : 'bg-[#FF2E54] hover:bg-[#ff496b]'
              }`}
            >
              {roomInvite.relation === 'friend' ? (
                <Shield className="w-3.5 h-3.5" />
              ) : (
                <Swords className="w-3.5 h-3.5" />
              )}
              <span>قبول والدخول</span>
            </button>
            <button
              type="button"
              onClick={() => setRoomInvite(null)}
              className="chamfer-btn py-2 border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
            >
              رفض
            </button>
          </div>
        </div>
      )}

      {/* Official Google Sign-In Gate */}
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
          cloudError={null}
          busyAction={mpLoading}
          onRetryCloudSync={() => mpClientRef.current?.connect()}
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
            handleCreateRoom(prefsRef.current.preferredArena, selectedTeam);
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
            mpClientRef.current?.equipScifi(wid);
          }}
          onSelectRealistic={(rid) => {
            engineRef.current?.equipRealisticWeapon(rid);
            mpClientRef.current?.equipRealistic(rid);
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
            mpClientRef.current?.leaveRoom();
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

      {/* Dual Weapon Shops (Sci-Fi + Realistic), server-validated */}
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

      {/* Live Online Rooms Lobby & Signed-In Players Directory */}
      {authUser && showMultiplayer && (
        <MultiplayerModal
          status={mpStatus}
          pingMs={mpPing}
          room={mpRoom}
          playerId={myPlayerId}
          onlinePlayers={onlinePlayers}
          defaultArena={prefsRef.current.preferredArena}
          defaultTeam={selectedTeam}
          initialFocus={mpFocus}
          loading={mpLoading}
          error={mpError}
          notice={mpNotice}
          onClose={() => setShowMultiplayer(false)}
          onSelectTeam={(t) => setSelectedTeam(t)}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onInvitePlayer={handleInvitePlayer}
          onLeaveRoom={() => mpClientRef.current?.leaveRoom()}
          onSwitchTeam={(t) => mpClientRef.current?.switchTeam(t)}
          onSetArena={(arenaId) => {
            updateUiPrefs({ preferredArena: arenaId });
            mpClientRef.current?.setArena(arenaId);
            engineRef.current?.applyArena(arenaId);
          }}
          onStartMatch={() => {
            setMpLoading(true);
            mpClientRef.current?.startMatch();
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
