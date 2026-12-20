import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { ArmoryModal } from './components/ArmoryModal';
import { CampaignModal } from './components/CampaignModal';
import { PauseModal, ResultModal } from './components/EndModal';
import { GameHUD } from './components/GameHUD';
import { MigrationPlanModal } from './components/MigrationPlanModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  ACHIEVEMENTS,
  CAMPAIGN_STAGES,
  getDailyChallenge,
  getLevelFromXp,
  getTodayDateKey,
  getUpgradeCost,
  WEAPON_ORDER,
  WEAPONS,
} from './data/gameData';
import { getRealisticUpgradeCost, getRealisticWeapon } from './data/realisticWeapons';
import { LaserWarsEngine } from './game/LaserWarsEngine';
import { FirebaseTeamClient } from './net/firebaseTeamClient';
import { MpRoomState, MultiplayerClient } from './net/multiplayerClient';
import {
  AppScreen,
  ArenaId,
  ArDiagnostics,
  GameMode,
  HudSnapshot,
  MatchResult,
  SaveData,
  TeamId,
  TeamRoomState,
  WeaponId,
} from './types/game';
import { addLeaderboardEntry, loadSave, persistSave } from './utils/storage';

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
  totalWaves: 3,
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
  teamMatch: null,
  mode: 'campaign',
  arenaId: 'room',
  stageId: 1,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<LaserWarsEngine | null>(null);
  const saveRef = useRef<SaveData>(loadSave());

  const [save, setSave] = useState<SaveData>(() => saveRef.current);
  const [screen, setScreen] = useState<AppScreen>('title');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showArmory, setShowArmory] = useState(false);
  const [showCampaign, setShowCampaign] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [showMigration, setShowMigration] = useState(false);
  const [arDiagnostics, setArDiagnostics] = useState<ArDiagnostics | null>(null);
  const [mpStatus, setMpStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [mpRoom, setMpRoom] = useState<MpRoomState | null>(null);
  const [mpPlayerId, setMpPlayerId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const mpPlayerIdRef = useRef<string | null>(null);
  const mpPrevPhaseRef = useRef<'lobby' | 'playing' | 'victory' | 'defeat'>('lobby');
  const teamClientRef = useRef<FirebaseTeamClient | null>(null);
  const teamPrevPhaseRef = useRef<'lobby' | 'playing' | 'ended'>('lobby');
  const [teamRoom, setTeamRoom] = useState<TeamRoomState | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamBusy, setTeamBusy] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [lastMatch, setLastMatch] = useState<{
    mode: GameMode;
    arenaId: ArenaId;
    stageId: number;
  }>({ mode: 'campaign', arenaId: save.settings.preferredArena, stageId: 1 });
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSave(next);
      return next;
    });
  }, []);

  const handleMatchEnd = useCallback(
    (summary: {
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
    }) => {
      const accuracy =
        summary.shotsFired > 0
          ? Math.min(100, Math.round((summary.shotsHit / summary.shotsFired) * 100))
          : 0;

      const prevSave = saveRef.current;
      const oldLevel = getLevelFromXp(prevSave.xp).level;

      let creditsEarned = Math.round(summary.score * 0.06) + summary.kills * 8;
      let xpEarned = Math.round(summary.score * 0.05) + summary.kills * 12;

      if (summary.victory) {
        if (summary.mode === 'campaign') {
          const st = CAMPAIGN_STAGES.find((s) => s.id === summary.stageId);
          if (st) {
            creditsEarned += st.rewardCredits;
            xpEarned += st.rewardXp;
          }
        } else if (summary.mode === 'daily') {
          const d = getDailyChallenge();
          if (prevSave.dailyCompletedDate !== d.dateKey) {
            creditsEarned += d.rewardCredits;
            xpEarned += d.rewardXp;
          }
        }
      }

      const newlyUnlockedIds: string[] = [];
      const unlockedSet = new Set(prevSave.achievements);
      const checkAch = (id: string, cond: boolean) => {
        if (cond && !unlockedSet.has(id)) {
          unlockedSet.add(id);
          newlyUnlockedIds.push(id);
        }
      };

      checkAch('first_blood', prevSave.totalKills + summary.kills >= 1);
      checkAch('sharpshooter', summary.shotsFired >= 10 && accuracy >= 65);
      checkAch('combo_5', summary.maxCombo >= 5);
      checkAch('wave_5', summary.mode === 'survival' && summary.waveReached >= 5);
      checkAch('wave_10', summary.mode === 'survival' && summary.waveReached >= 10);
      checkAch('boss_slayer', summary.bossKills > 0);
      checkAch('daily_hero', summary.mode === 'daily' && summary.victory);

      const newlyUnlockedDefs = ACHIEVEMENTS.filter((a) => newlyUnlockedIds.includes(a.id));
      const bonusAchCredits = newlyUnlockedDefs.reduce((sum, a) => sum + a.rewardCredits, 0);
      creditsEarned += bonusAchCredits;

      const nextXp = prevSave.xp + xpEarned;
      const newLevel = getLevelFromXp(nextXp).level;

      updateSave((prev) => {
        const nextCompleted =
          summary.mode === 'campaign' && summary.victory && !prev.completedStages.includes(summary.stageId)
            ? [...prev.completedStages, summary.stageId]
            : prev.completedStages;
        const nextUnlockedStage =
          summary.mode === 'campaign' && summary.victory
            ? Math.min(CAMPAIGN_STAGES.length, Math.max(prev.campaignUnlockedStage, summary.stageId + 1))
            : prev.campaignUnlockedStage;

        return {
          ...prev,
          credits: prev.credits + creditsEarned,
          xp: nextXp,
          campaignUnlockedStage: nextUnlockedStage,
          completedStages: nextCompleted,
          dailyCompletedDate:
            summary.mode === 'daily' && summary.victory
              ? getTodayDateKey()
              : prev.dailyCompletedDate,
          achievements: Array.from(unlockedSet),
          totalKills: prev.totalKills + summary.kills,
          totalBossKills: prev.totalBossKills + summary.bossKills,
          totalShotsFired: prev.totalShotsFired + summary.shotsFired,
          totalShotsHit: prev.totalShotsHit + summary.shotsHit,
          bestSurvivalWave:
            summary.mode === 'survival'
              ? Math.max(prev.bestSurvivalWave, summary.waveReached)
              : prev.bestSurvivalWave,
          bestScore: Math.max(prev.bestScore, summary.score),
          leaderboard: addLeaderboardEntry(prev, {
            mode: summary.mode,
            arenaId: summary.arenaId,
            score: summary.score,
            wave: summary.waveReached,
            kills: summary.kills,
            accuracy,
          }),
        };
      });

      setMatchResult({
        victory: summary.victory,
        mode: summary.mode,
        arenaId: summary.arenaId,
        stageId: summary.stageId,
        score: summary.score,
        waveReached: summary.waveReached,
        kills: summary.kills,
        bossKills: summary.bossKills,
        accuracy,
        crits: summary.crits,
        maxCombo: summary.maxCombo,
        creditsEarned,
        xpEarned,
        newLevel,
        leveledUp: newLevel > oldLevel,
        newlyUnlockedAchievements: newlyUnlockedDefs,
      });
      setScreen(summary.victory ? 'victory' : 'defeat');
    },
    [updateSave],
  );

  // Initialize isolated Three.js engine once
  useEffect(() => {
    soundEngine.muted = saveRef.current.settings.muted;
    const mount = mountRef.current;
    if (!mount) return;

    const mpClient = new MultiplayerClient({
      onStatus: (s) => setMpStatus(s),
      onJoined: (pid, room) => {
        mpPlayerIdRef.current = pid;
        mpPrevPhaseRef.current = room.phase;
        setMpPlayerId(pid);
        setMpRoom(room);
        setMpError(null);
      },
      onRoomState: (room) => {
        setMpRoom(room);
        const prevPhase = mpPrevPhaseRef.current;
        mpPrevPhaseRef.current = room.phase;

        if (room.phase === 'playing' && prevPhase !== 'playing') {
          setShowMultiplayer(false);
          setMatchResult(null);
          setLastMatch({ mode: 'multiplayer', arenaId: room.arenaId, stageId: 1 });
          setScreen('playing');
          const cur = saveRef.current;
          engineRef.current?.startMatch({
            mode: 'multiplayer',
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
        }
        if (room.phase === 'playing') {
          engineRef.current?.syncMultiplayerRoom(room, mpPlayerIdRef.current);
        } else if ((room.phase === 'victory' || room.phase === 'defeat') && prevPhase === 'playing') {
          const me = room.players.find((p) => p.id === mpPlayerIdRef.current);
          handleMatchEnd({
            victory: room.phase === 'victory',
            mode: 'multiplayer',
            arenaId: room.arenaId,
            stageId: 1,
            score: me?.score ?? 0,
            waveReached: room.wave,
            kills: me?.kills ?? 0,
            bossKills: room.phase === 'victory' ? 1 : 0,
            shotsFired: 0,
            shotsHit: 0,
            crits: 0,
            maxCombo: 1,
          });
        }
      },
      onLeft: () => {
        mpPlayerIdRef.current = null;
        mpPrevPhaseRef.current = 'lobby';
        setMpPlayerId(null);
        setMpRoom(null);
      },
      onRemoteFire: (data) => {
        engineRef.current?.spawnRemoteBeam(data.color, data.weaponId, data.end);
      },
      onEnemyKilled: (data) => {
        engineRef.current?.triggerRemoteKill(data.enemyId, data.killerName, data.enemyType);
      },
      onEmpEvent: (data) => {
        if (data.playerId !== mpPlayerIdRef.current) {
          engineRef.current?.triggerRemoteEmp(data.playerName);
        }
      },
      onWaveStarted: (wave) => {
        engineRef.current?.triggerRemoteWaveBanner(`الموجة ${wave}`);
      },
      onWaveCleared: (wave) => {
        engineRef.current?.triggerRemoteWaveBanner(`تم تصفية الموجة ${wave}!`);
      },
      onError: (msg) => setMpError(msg),
    });
    mpClientRef.current = mpClient;

    const teamClient = new FirebaseTeamClient({
      onConnected: () => setTeamError(null),
      onError: (msg) => {
        setTeamBusy(false);
        setTeamError(msg);
      },
      onRoomUpdate: (room) => {
        setTeamBusy(false);
        setTeamRoom(room);
        if (!room) {
          teamPrevPhaseRef.current = 'lobby';
          return;
        }
        const prev = teamPrevPhaseRef.current;
        teamPrevPhaseRef.current = room.phase;

        if (room.phase === 'playing' && prev !== 'playing') {
          setShowMultiplayer(false);
          setMatchResult(null);
          setLastMatch({ mode: 'team_pvp', arenaId: room.arenaId, stageId: 1 });
          setScreen('playing');
          const cur = saveRef.current;
          engineRef.current?.startMatch({
            mode: 'team_pvp',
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
        }
        if (room.phase === 'playing') {
          engineRef.current?.syncTeamRoom(room, teamClient.playerId);
          const me = room.players[teamClient.playerId];
          if (me && !me.alive && me.respawnAt > 0 && Date.now() >= me.respawnAt) {
            void teamClient.respawnSelf();
          }
        } else if (room.phase === 'ended' && prev === 'playing') {
          const me = room.players[teamClient.playerId];
          const won = Boolean(me && room.winnerTeam && me.team === room.winnerTeam);
          handleMatchEnd({
            victory: won,
            mode: 'team_pvp',
            arenaId: room.arenaId,
            stageId: 1,
            score: (me?.kills ?? 0) * 100,
            waveReached: 1,
            kills: me?.kills ?? 0,
            bossKills: 0,
            shotsFired: 0,
            shotsHit: 0,
            crits: 0,
            maxCombo: 1,
          });
        }
      },
    });
    teamClientRef.current = teamClient;

    const engine = new LaserWarsEngine(mount, videoRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMatchEnd: (summary) => handleMatchEnd(summary),
      onCameraError: (msg) => {
        setCameraNotice(msg);
        window.setTimeout(() => setCameraNotice(null), 5000);
      },
      onMpFire: (weaponId, end) => mpClientRef.current?.sendFireVisual(weaponId, end),
      onMpHit: (enemyId, damage, isCrit) => mpClientRef.current?.sendHitEnemy(enemyId, damage, isCrit),
      onMpEmp: () => mpClientRef.current?.sendEmpBlast(),
      onMpHurt: (hp) => mpClientRef.current?.sendPlayerHurt(hp),
      onTeamPose: (x, z, yaw, weaponId) => teamClientRef.current?.pushPose(x, z, yaw, weaponId),
      onTeamHit: (victimId, damage) => void teamClientRef.current?.reportHit(victimId, damage),
    });
    engine.applyArena(saveRef.current.settings.preferredArena);
    engineRef.current = engine;

    return () => {
      teamClient.dispose();
      teamClientRef.current = null;
      mpClient.dispose();
      mpClientRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchEnd]);

  // Escape to pause / resume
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
        if (showCampaign) {
          setShowCampaign(false);
          return;
        }
        if (screen === 'playing') {
          engineRef.current?.pause();
          setScreen('paused');
        } else if (screen === 'paused') {
          engineRef.current?.resume();
          setScreen('playing');
        }
      } else if (e.code === 'Enter' && screen === 'title' && !showArmory && !showCampaign) {
        startGame('campaign', saveRef.current.settings.preferredArena, saveRef.current.campaignUnlockedStage);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Reliable auto-respawn timer for Firebase Team vs Team matches
  useEffect(() => {
    const client = teamClientRef.current;
    if (!teamRoom || teamRoom.phase !== 'playing' || !client) return;
    const me = teamRoom.players[client.playerId];
    if (!me || me.alive || me.respawnAt <= 0) return;
    const delay = Math.max(50, me.respawnAt - Date.now());
    const timer = window.setTimeout(() => {
      void teamClientRef.current?.respawnSelf();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [teamRoom]);

  const startGame = (mode: GameMode, arenaId: ArenaId, stageId: number) => {
    soundEngine.playClick();
    setShowArmory(false);
    setShowCampaign(false);
    setMatchResult(null);
    setLastMatch({ mode, arenaId, stageId });
    setScreen('playing');

    const current = saveRef.current;
    engineRef.current?.startMatch({
      mode,
      arenaId,
      stageId,
      weaponId: current.selectedWeapon,
      unlockedWeapons: current.unlockedWeapons,
      upgrades: current.upgrades,
      activeLoadout: current.activeLoadout,
      realisticWeaponId: current.selectedRealistic,
      unlockedRealistic: current.unlockedRealistic,
      realisticUpgrades: current.realisticUpgrades,
      sensitivity: current.settings.sensitivity,
    });
  };

  const handleStartRealAr = async () => {
    soundEngine.playClick();
    if (!hud.cameraActive) {
      await engineRef.current?.setCameraEnabled(true);
    }
    startGame(
      'campaign',
      CAMPAIGN_STAGES[Math.min(save.campaignUnlockedStage, CAMPAIGN_STAGES.length) - 1].arenaId,
      save.campaignUnlockedStage,
    );
  };

  const handleStartWebXr = async () => {
    soundEngine.playClick();
    startGame(
      'campaign',
      CAMPAIGN_STAGES[Math.min(save.campaignUnlockedStage, CAMPAIGN_STAGES.length) - 1].arenaId,
      save.campaignUnlockedStage,
    );
    const ok = await engineRef.current?.startWebXrSession(document.body);
    if (!ok) {
      await engineRef.current?.setCameraEnabled(true);
    }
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

  const handleBuyWeapon = (wid: WeaponId) => {
    const w = WEAPONS[wid];
    if (saveRef.current.unlockedWeapons.includes(wid) || saveRef.current.credits < w.cost) return;
    soundEngine.playWaveClear();
    updateSave((prev) => {
      const nextUnlocked = [...prev.unlockedWeapons, wid];
      const hasAll = nextUnlocked.length >= WEAPON_ORDER.length;
      const bonus = hasAll && !prev.achievements.includes('arsenal') ? 500 : 0;
      const nextAch =
        hasAll && !prev.achievements.includes('arsenal')
          ? [...prev.achievements, 'arsenal']
          : prev.achievements;
      const next: SaveData = {
        ...prev,
        credits: prev.credits - w.cost + bonus,
        activeLoadout: 'scifi',
        unlockedWeapons: nextUnlocked,
        selectedWeapon: wid,
        achievements: nextAch,
      };
      engineRef.current?.syncInventory(next.unlockedWeapons, next.upgrades, wid);
      return next;
    });
  };

  const handleEquipWeapon = (wid: WeaponId) => {
    if (!saveRef.current.unlockedWeapons.includes(wid)) return;
    soundEngine.playClick();
    updateSave((prev) => {
      const next: SaveData = { ...prev, activeLoadout: 'scifi', selectedWeapon: wid };
      engineRef.current?.syncInventory(next.unlockedWeapons, next.upgrades, wid);
      return next;
    });
  };

  const handleUpgradeWeapon = (wid: WeaponId, stat: 'damage' | 'fireRate' | 'mag') => {
    const key = stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
    const currentLvl = saveRef.current.upgrades[wid][key];
    if (currentLvl >= 3) return;
    const cost = getUpgradeCost(wid, stat, currentLvl);
    if (saveRef.current.credits < cost) return;
    soundEngine.playReload();
    updateSave((prev) => {
      const next: SaveData = {
        ...prev,
        credits: prev.credits - cost,
        upgrades: {
          ...prev.upgrades,
          [wid]: {
            ...prev.upgrades[wid],
            [key]: currentLvl + 1,
          },
        },
      };
      engineRef.current?.syncInventory(next.unlockedWeapons, next.upgrades);
      return next;
    });
  };

  const handleBuyRealisticWeapon = (weaponId: string) => {
    const w = getRealisticWeapon(weaponId);
    const cur = saveRef.current;
    const lvl = getLevelFromXp(cur.xp).level;
    if (cur.unlockedRealistic.includes(w.id) || lvl < w.requiredLevel || cur.credits < w.cost) {
      return;
    }
    soundEngine.playWaveClear();
    updateSave((prev) => {
      const nextUnlocked = [...prev.unlockedRealistic, w.id];
      const nextUpgrades = {
        ...prev.realisticUpgrades,
        [w.id]: prev.realisticUpgrades[w.id] ?? { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      };
      const next: SaveData = {
        ...prev,
        credits: prev.credits - w.cost,
        activeLoadout: 'realistic',
        unlockedRealistic: nextUnlocked,
        selectedRealistic: w.id,
        realisticUpgrades: nextUpgrades,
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
  };

  const handleEquipRealisticWeapon = (weaponId: string) => {
    if (!saveRef.current.unlockedRealistic.includes(weaponId)) return;
    soundEngine.playClick();
    updateSave((prev) => {
      const next: SaveData = {
        ...prev,
        activeLoadout: 'realistic',
        selectedRealistic: weaponId,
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
  };

  const handleUpgradeRealisticWeapon = (weaponId: string, stat: 'damage' | 'fireRate' | 'mag') => {
    const key = stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
    const curUp = saveRef.current.realisticUpgrades[weaponId] ?? {
      damageLevel: 0,
      fireRateLevel: 0,
      magLevel: 0,
    };
    const currentLvl = curUp[key];
    if (currentLvl >= 3) return;
    const cost = getRealisticUpgradeCost(weaponId, stat, currentLvl);
    if (saveRef.current.credits < cost) return;
    soundEngine.playReload();
    updateSave((prev) => {
      const existing = prev.realisticUpgrades[weaponId] ?? {
        damageLevel: 0,
        fireRateLevel: 0,
        magLevel: 0,
      };
      const next: SaveData = {
        ...prev,
        credits: prev.credits - cost,
        realisticUpgrades: {
          ...prev.realisticUpgrades,
          [weaponId]: {
            ...existing,
            [key]: currentLvl + 1,
          },
        },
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
  };

  const handleSelectArenaPref = (arenaId: ArenaId) => {
    soundEngine.playClick();
    engineRef.current?.applyArena(arenaId);
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, preferredArena: arenaId },
    }));
  };

  const handleChangeSensitivity = (val: number) => {
    engineRef.current?.setSensitivity(val);
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, sensitivity: val },
    }));
  };

  const canNextStage =
    lastMatch.mode === 'campaign' && lastMatch.stageId < CAMPAIGN_STAGES.length;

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

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleOverlay
          save={save}
          cameraActive={hud.cameraActive}
          webxrSupported={hud.webxrSupported}
          cameraNotice={cameraNotice}
          onStartRealAr={() => void handleStartRealAr()}
          onStartWebXr={() => void handleStartWebXr()}
          onQuickPlay={() =>
            startGame(
              'campaign',
              CAMPAIGN_STAGES[Math.min(save.campaignUnlockedStage, CAMPAIGN_STAGES.length) - 1].arenaId,
              save.campaignUnlockedStage,
            )
          }
          onOpenCampaign={() => {
            soundEngine.playClick();
            setShowCampaign(true);
          }}
          onOpenArmory={() => {
            soundEngine.playClick();
            setShowArmory(true);
          }}
          onOpenMultiplayer={() => {
            soundEngine.playClick();
            setMpError(null);
            mpClientRef.current?.connect();
            setShowMultiplayer(true);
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

      {/* Active Gameplay HUD */}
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
          onSelectWeapon={(wid) => engineRef.current?.equipWeapon(wid)}
          onSelectRealistic={(rid) => engineRef.current?.equipRealisticWeapon(rid)}
          onCycleWeapon={() => engineRef.current?.cycleWeapon(1)}
          onPause={() => {
            engineRef.current?.pause();
            setScreen('paused');
          }}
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
          mpPlayers={lastMatch.mode === 'multiplayer' ? mpRoom?.players : undefined}
          mpRoomCode={lastMatch.mode === 'multiplayer' ? mpRoom?.code : null}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          onResume={() => {
            engineRef.current?.resume();
            setScreen('playing');
          }}
          onRestart={() => startGame(lastMatch.mode, lastMatch.arenaId, lastMatch.stageId)}
          onExit={() => {
            engineRef.current?.returnToTitle();
            setScreen('title');
          }}
        />
      )}

      {/* Victory / Defeat Modal */}
      {(screen === 'victory' || screen === 'defeat') && matchResult && (
        <ResultModal
          result={matchResult}
          canNextStage={canNextStage}
          onRetry={() => startGame(lastMatch.mode, lastMatch.arenaId, lastMatch.stageId)}
          onNextStage={() => {
            const nextId = Math.min(CAMPAIGN_STAGES.length, lastMatch.stageId + 1);
            const nextStage = CAMPAIGN_STAGES.find((s) => s.id === nextId)!;
            startGame('campaign', nextStage.arenaId, nextStage.id);
          }}
          onOpenArmory={() => {
            setShowArmory(true);
          }}
          onExit={() => {
            engineRef.current?.returnToTitle();
            setScreen('title');
          }}
        />
      )}

      {/* Campaign / Modes / Achievements Modal */}
      {showCampaign && (
        <CampaignModal
          save={save}
          onClose={() => setShowCampaign(false)}
          onStartGame={startGame}
          onSelectArenaPref={handleSelectArenaPref}
          onChangeSensitivity={handleChangeSensitivity}
        />
      )}

      {/* Armory / Shop Modal */}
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

      {/* Real Multiplayer Modal (Firebase Team vs Team + WebSocket Co-op) */}
      {showMultiplayer && (
        <MultiplayerModal
          status={mpStatus}
          room={mpRoom}
          playerId={mpPlayerId}
          error={mpError}
          teamRoom={teamRoom}
          teamPlayerId={teamClientRef.current?.playerId ?? null}
          teamError={teamError}
          teamBusy={teamBusy}
          defaultArena={save.settings.preferredArena}
          onClose={() => setShowMultiplayer(false)}
          onCreateRoom={(name, arenaId) =>
            mpClientRef.current?.createRoom(name, arenaId, saveRef.current.selectedWeapon)
          }
          onJoinRoom={(code, name) =>
            mpClientRef.current?.joinRoom(code, name, saveRef.current.selectedWeapon)
          }
          onLeaveRoom={() => mpClientRef.current?.leaveRoom()}
          onSetArena={(arenaId) => mpClientRef.current?.setArena(arenaId)}
          onStartMatch={() => mpClientRef.current?.startMatch()}
          onCreateTeamRoom={(name, arenaId, team: TeamId) => {
            setTeamError(null);
            setTeamBusy(true);
            void teamClientRef.current?.createRoom(name, arenaId, saveRef.current.selectedWeapon, team);
          }}
          onJoinTeamRoom={(code, name) => {
            setTeamError(null);
            setTeamBusy(true);
            void teamClientRef.current?.joinRoom(code, name, saveRef.current.selectedWeapon);
          }}
          onLeaveTeamRoom={() => void teamClientRef.current?.leaveRoom()}
          onSwitchTeam={(team: TeamId) => void teamClientRef.current?.switchTeam(team)}
          onSetTeamArena={(arenaId) => void teamClientRef.current?.setArena(arenaId)}
          onStartTeamMatch={() => void teamClientRef.current?.startMatch()}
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
