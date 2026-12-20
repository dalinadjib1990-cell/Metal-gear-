import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { ArmoryModal } from './components/ArmoryModal';
import { PauseModal, ResultModal } from './components/EndModal';
import { GameHUD } from './components/GameHUD';
import { MigrationPlanModal } from './components/MigrationPlanModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleOverlay } from './components/TitleOverlay';
import { getLevelFromXp } from './data/gameData';
import { LaserWarsEngine } from './game/LaserWarsEngine';
import { MatchRewardEntry, MultiplayerClient } from './net/multiplayerClient';
import {
  AppScreen,
  ArenaId,
  ArDiagnostics,
  ConnectionStatus,
  HudSnapshot,
  MatchResult,
  OnlineMatchMode,
  OnlineRoomState,
  SaveData,
  ServerProfilePayload,
  ServerStats,
  TeamId,
  WeaponId,
} from './types/game';
import { loadSave, persistSave } from './utils/storage';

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

const PLAYER_NAME_KEY = 'wd_player_name';

function loadSavedName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY)?.trim().slice(0, 18) || 'مقاتل';
  } catch {
    return 'مقاتل';
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<LaserWarsEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSave());

  const [save, setSave] = useState<SaveData>(() => saveRef.current);
  const [playerName, setPlayerName] = useState<string>(() => loadSavedName());
  const [screen, setScreen] = useState<AppScreen>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showArmory, setShowArmory] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [showMigration, setShowMigration] = useState(false);
  const [arDiagnostics, setArDiagnostics] = useState<ArDiagnostics | null>(null);

  const [mpStatus, setMpStatus] = useState<ConnectionStatus>('connecting');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [serverStats, setServerStats] = useState<ServerStats>({
    onlinePlayers: 0,
    activeRooms: 0,
    queueTdm: 0,
    queueFfa: 0,
  });
  const [mpRoom, setMpRoom] = useState<OnlineRoomState | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const mpPlayerIdRef = useRef<string | null>(null);
  const mpStatusRef = useRef<ConnectionStatus>('connecting');
  const pingMsRef = useRef<number | null>(null);
  const onlineCountRef = useRef<number>(0);

  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [winnerLabel, setWinnerLabel] = useState<string>('');

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  const applyServerProfile = useCallback(
    (profile: ServerProfilePayload) => {
      if (profile.name) {
        setPlayerName(profile.name);
        try {
          window.localStorage.setItem(PLAYER_NAME_KEY, profile.name);
        } catch {
          // ignore
        }
      }
      updateSave((prev) => {
        const next: SaveData = {
          ...prev,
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
        };
        engineRef.current?.syncLoadout({
          activeLoadout: next.activeLoadout,
          unlockedWeapons: next.unlockedWeapons,
          selectedWeapon: next.selectedWeapon,
          upgrades: next.upgrades,
          unlockedRealistic: next.unlockedRealistic,
          selectedRealistic: next.selectedRealistic,
          realisticUpgrades: next.realisticUpgrades,
        });
        return next;
      });
    },
    [updateSave],
  );

  const beginOnlineMatch = useCallback((room: OnlineRoomState) => {
    soundEngine.playWaveClear();
    setShowMultiplayer(false);
    setShowArmory(false);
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
    engineRef.current?.syncOnlineRoom(room, mpPlayerIdRef.current);
  }, []);

  const handleOnlineMatchEnded = useCallback(
    (room: OnlineRoomState, rewards: Record<string, MatchRewardEntry>) => {
      const pid = mpPlayerIdRef.current;
      const me = pid ? room.players.find((p) => p.id === pid) : null;
      const myReward = pid ? rewards[pid] : undefined;
      const won =
        myReward?.won ??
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

      const cur = saveRef.current;
      const newLevel = getLevelFromXp(cur.xp + (myReward?.xpEarned ?? 0)).level;
      const oldLevel = getLevelFromXp(cur.xp).level;
      const shotsFired = engineRef.current ? hud.shotsFired : 0;
      const shotsHit = engineRef.current ? hud.shotsHit : 0;
      const accuracy =
        shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;

      setMatchResult({
        victory: won,
        mode: room.matchMode,
        arenaId: room.arenaId,
        stageId: 1,
        score: me?.score ?? 0,
        waveReached: 1,
        kills: me?.kills ?? 0,
        bossKills: 0,
        accuracy,
        crits: 0,
        maxCombo: 1,
        creditsEarned: myReward?.creditsEarned ?? 0,
        xpEarned: myReward?.xpEarned ?? 0,
        newLevel,
        leveledUp: newLevel > oldLevel,
        newlyUnlockedAchievements: [],
      });
      setScreen(won ? 'victory' : 'defeat');
    },
    [hud.shotsFired, hud.shotsHit],
  );

  // Store latest handlers in refs so Three.js & WS setup runs once cleanly
  const beginOnlineMatchRef = useRef(beginOnlineMatch);
  beginOnlineMatchRef.current = beginOnlineMatch;
  const handleOnlineMatchEndedRef = useRef(handleOnlineMatchEnded);
  handleOnlineMatchEndedRef.current = handleOnlineMatchEnded;

  // Initialize isolated Three.js engine + authoritative WebSocket client once
  useEffect(() => {
    soundEngine.muted = saveRef.current.settings.muted;
    const mount = mountRef.current;
    if (!mount) return;

    const initial = saveRef.current;
    const mpClient = new MultiplayerClient({
      onStatus: (status) => {
        mpStatusRef.current = status;
        setMpStatus(status);
        engineRef.current?.setConnectionInfo(status, pingMsRef.current, onlineCountRef.current);
      },
      onPing: (ms) => {
        pingMsRef.current = ms;
        setPingMs(ms);
        engineRef.current?.setConnectionInfo(mpStatusRef.current, ms, onlineCountRef.current);
      },
      onServerStats: (stats) => {
        onlineCountRef.current = stats.onlinePlayers;
        setServerStats(stats);
        engineRef.current?.setConnectionInfo(mpStatusRef.current, pingMsRef.current, stats.onlinePlayers);
      },
      onAuthed: (pid, profile) => {
        mpPlayerIdRef.current = pid;
        setMpPlayerId(pid);
        setMpError(null);
        applyServerProfile(profile);
      },
      onProfileState: (profile) => {
        applyServerProfile(profile);
      },
      onJoined: (pid, room) => {
        mpPlayerIdRef.current = pid;
        setMpPlayerId(pid);
        setMpRoom(room);
        setMpError(null);
        if (room.phase === 'playing') {
          beginOnlineMatchRef.current(room);
        }
      },
      onRoomState: (room) => {
        setMpRoom(room);
        if (room.phase === 'playing') {
          engineRef.current?.syncOnlineRoom(room, mpPlayerIdRef.current);
        }
      },
      onLeft: () => {
        setMpRoom(null);
        engineRef.current?.syncOnlineRoom(null, mpPlayerIdRef.current);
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
        engineRef.current?.syncOnlineRoom(data.room, mpPlayerIdRef.current);
        engineRef.current?.handlePlayerKilled(
          data.killerId,
          data.victimId,
          data.feedItem.killerName,
          data.feedItem.victimName,
        );
      },
      onPlayerRespawned: (data) => {
        engineRef.current?.handlePlayerRespawned(data.playerId, data.x, data.y, data.z, data.hp);
      },
      onMatchEnded: (data) => {
        setMpRoom(data.room);
        handleOnlineMatchEndedRef.current(data.room, data.rewards);
      },
      onEmpEvent: (data) => {
        if (data.playerId !== mpPlayerIdRef.current) {
          engineRef.current?.triggerRemoteEmpAt(data.x, data.z, data.playerName);
        }
      },
      onError: (msg) => setMpError(msg),
    });

    mpClient.configureAuth(loadSavedName(), {
      name: loadSavedName(),
      credits: initial.credits,
      xp: initial.xp,
      unlockedWeapons: initial.unlockedWeapons,
      selectedWeapon: initial.selectedWeapon,
      upgrades: initial.upgrades,
      activeLoadout: initial.activeLoadout,
      unlockedRealistic: initial.unlockedRealistic,
      selectedRealistic: initial.selectedRealistic,
      realisticUpgrades: initial.realisticUpgrades,
      totalKills: initial.totalKills,
      totalDeaths: 0,
      totalWins: 0,
      totalMatches: 0,
      totalShotsFired: initial.totalShotsFired,
      totalShotsHit: initial.totalShotsHit,
      bestScore: initial.bestScore,
      achievements: initial.achievements,
    });
    mpClientRef.current = mpClient;
    mpClient.connect();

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
    });
    engine.applyArena(initial.settings.preferredArena);
    engineRef.current = engine;

    return () => {
      mpClient.dispose();
      mpClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [applyServerProfile]);

  // Escape opens online match menu (never pauses remote players!)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (showMigration) {
          setShowMigration(false);
          return;
        }
        if (showMultiplayer) {
          setShowMultiplayer(false);
          return;
        }
        if (showArmory) {
          setShowArmory(false);
          return;
        }
        if (screen === 'playing') {
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, showArmory, showMigration, showMultiplayer]);

  const handleUpdateName = (name: string) => {
    const clean = name.trim().slice(0, 18) || 'مقاتل';
    setPlayerName(clean);
    try {
      window.localStorage.setItem(PLAYER_NAME_KEY, clean);
    } catch {
      // ignore
    }
    mpClientRef.current?.updateName(clean);
  };

  const handleQuickMatch = (mode: OnlineMatchMode, arenaId?: ArenaId, name?: string) => {
    soundEngine.playClick();
    setMpError(null);
    mpClientRef.current?.quickMatch(mode, arenaId ?? saveRef.current.settings.preferredArena, name || playerName);
    setShowMultiplayer(true);
  };

  const handleLeaveToTitle = () => {
    mpClientRef.current?.leaveRoom();
    engineRef.current?.returnToTitle();
    setMatchResult(null);
    setScreen('title');
  };

  const handleToggleCamera = async () => {
    soundEngine.playClick();
    const next = !hud.cameraActive;
    const enabled = await engineRef.current?.setCameraEnabled(next);
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, useCamera: Boolean(enabled) },
    }));
  };

  const handleToggleGyro = async () => {
    soundEngine.playClick();
    const next = !hud.gyroActive;
    const enabled = await engineRef.current?.setGyroEnabled(next);
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, useGyro: Boolean(enabled) },
    }));
  };

  const handleToggleMute = () => {
    const nextMuted = !saveRef.current.settings.muted;
    soundEngine.muted = nextMuted;
    if (!nextMuted) soundEngine.playClick();
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, muted: nextMuted },
    }));
  };

  // Shop mutations validated authoritatively on server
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

      {/* Title Screen (Online Multiplayer ONLY — zero solo buttons!) */}
      {screen === 'title' && (
        <TitleOverlay
          save={save}
          cameraActive={hud.cameraActive}
          webxrSupported={hud.webxrSupported}
          cameraNotice={cameraNotice}
          connectionStatus={mpStatus}
          pingMs={pingMs}
          serverStats={serverStats}
          onQuickMatchTdm={() => handleQuickMatch('tdm')}
          onQuickMatchFfa={() => handleQuickMatch('ffa')}
          onOpenMultiplayer={() => {
            soundEngine.playClick();
            setMpError(null);
            mpClientRef.current?.connect();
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
        />
      )}

      {/* Active Online PvP Gameplay HUD */}
      {screen === 'playing' && (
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
          onOpenDiagnostics={() => {
            soundEngine.playClick();
            setArDiagnostics(engineRef.current?.getArDiagnostics() ?? null);
            setShowMigration(true);
          }}
        />
      )}

      {/* Online Match Menu (never freezes other players!) */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => setScreen('playing')}
          onLeaveMatch={handleLeaveToTitle}
        />
      )}

      {/* Online Match Result Modal */}
      {(screen === 'victory' || screen === 'defeat') && matchResult && (
        <ResultModal
          result={matchResult}
          winnerLabel={winnerLabel}
          onFindMatch={() => {
            mpClientRef.current?.leaveRoom();
            engineRef.current?.returnToTitle();
            setMatchResult(null);
            setScreen('title');
            setShowMultiplayer(true);
          }}
          onOpenArmory={() => setShowArmory(true)}
          onExit={handleLeaveToTitle}
        />
      )}

      {/* Armory / Two Independent Shops (Sci-Fi + Realistic), server-validated */}
      {showArmory && (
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

      {/* Online PvP Matchmaking & Private Room Lobby */}
      {showMultiplayer && (
        <MultiplayerModal
          status={mpStatus}
          pingMs={pingMs}
          stats={serverStats}
          room={mpRoom}
          playerId={mpPlayerId}
          defaultName={playerName}
          defaultArena={save.settings.preferredArena}
          error={mpError}
          onClose={() => setShowMultiplayer(false)}
          onUpdateName={handleUpdateName}
          onQuickMatch={(mode, arenaId, name) => handleQuickMatch(mode, arenaId, name)}
          onCreateRoom={(name, mode, arenaId, isPrivate, team?: TeamId) => {
            setMpError(null);
            mpClientRef.current?.createRoom(name, mode, arenaId, isPrivate, team);
          }}
          onJoinRoom={(code, name) => {
            setMpError(null);
            mpClientRef.current?.joinRoom(code, name);
          }}
          onLeaveRoom={() => mpClientRef.current?.leaveRoom()}
          onSwitchTeam={(team: TeamId) => mpClientRef.current?.switchTeam(team)}
          onSetArena={(arenaId: ArenaId) => {
            mpClientRef.current?.setArena(arenaId);
            engineRef.current?.applyArena(arenaId);
          }}
          onSetMode={(mode: OnlineMatchMode) => mpClientRef.current?.setMode(mode)}
          onStartMatch={() => mpClientRef.current?.startMatch()}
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
