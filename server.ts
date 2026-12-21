import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  computeWeaponStats,
  getLevelFromXp,
  getUpgradeCost,
  WEAPON_ORDER,
  WEAPONS,
} from './src/data/gameData.ts';
import {
  computeRealisticStats,
  getRealisticUpgradeCost,
  getRealisticWeapon,
  REALISTIC_WEAPON_MAP,
} from './src/data/realisticWeapons.ts';
import type {
  ArenaId,
  LoadoutMode,
  OnlineKillFeedItem,
  OnlineMatchMode,
  ServerProfilePayload,
  TeamId,
  WeaponId,
  WeaponUpgradeState,
} from './src/types/game.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PROFILES_DIR = path.resolve(__dirname, 'data');
const PROFILES_FILE = path.join(PROFILES_DIR, 'profiles.json');

const VALID_ARENAS = new Set<ArenaId>(['room', 'garden', 'yard']);
const VALID_WEAPONS = new Set<WeaponId>(WEAPON_ORDER);
const VALID_MODES = new Set<OnlineMatchMode>(['tdm', 'ffa']);
const PLAYER_COLORS = ['#00D4FF', '#FF2E54', '#FACC15', '#22C55E', '#A855F7', '#F97316', '#38BDF8', '#FB7185'];
const RECONNECT_GRACE_MS = 30_000;
const RESPAWN_DELAY_MS = 3_000;
const EMP_COOLDOWN_MS = 7_000;
const EMP_RADIUS = 10.5;
const MAX_ROOM_PLAYERS = 8;
const ARENA_RADIUS = 21.2;

interface ServerPlayer {
  token: string;
  id: string;
  name: string;
  color: string;
  team: TeamId;
  ws: WebSocket | null;
  connected: boolean;
  disconnectedAt: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
  loadout: LoadoutMode;
  weaponId: WeaponId;
  realisticWeaponId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  moveSpeed: number;
  respawnAt: number;
  stunUntil: number;
  jammedUntil: number;
  lastFiredMs: number;
  lastShotMs: number;
  lastEmpMs: number;
  shotsFiredMatch: number;
  shotsHitMatch: number;
}

interface Room {
  code: string;
  matchMode: OnlineMatchMode;
  arenaId: ArenaId;
  hostId: string;
  isPrivate: boolean;
  phase: 'lobby' | 'playing' | 'ended';
  scoreLimit: number;
  blueScore: number;
  redScore: number;
  winnerTeam: TeamId | null;
  winnerPlayerId: string | null;
  winnerPlayerName: string | null;
  players: Map<string, ServerPlayer>; // keyed by token
  killFeed: OnlineKillFeedItem[];
  updatedAt: number;
  lastActive: number;
  dirty: boolean;
}

interface ConnectedSocket {
  ws: WebSocket;
  token: string | null;
  roomCode: string | null;
  photoURL: string;
}

// Persistent server-side player profiles store
const profiles = new Map<string, ServerProfilePayload>();
let saveTimer: NodeJS.Timeout | null = null;

function createDefaultProfile(name = 'مقاتل'): ServerProfilePayload {
  return {
    name: sanitizeName(name),
    credits: 600,
    xp: 0,
    unlockedWeapons: ['laser'],
    selectedWeapon: 'laser',
    upgrades: {
      laser: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      shotgun: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      ion: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      plasma: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      electric: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      rocket: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
      boss: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    },
    activeLoadout: 'scifi',
    unlockedRealistic: ['Pistol_1'],
    selectedRealistic: 'Pistol_1',
    realisticUpgrades: {
      Pistol_1: { damageLevel: 0, fireRateLevel: 0, magLevel: 0 },
    },
    totalKills: 0,
    totalDeaths: 0,
    totalWins: 0,
    totalMatches: 0,
    totalShotsFired: 0,
    totalShotsHit: 0,
    bestScore: 0,
    achievements: [],
  };
}

function loadProfilesFromDisk(): void {
  try {
    if (!fs.existsSync(PROFILES_FILE)) return;
    const raw = fs.readFileSync(PROFILES_FILE, 'utf8');
    const obj = JSON.parse(raw) as Record<string, ServerProfilePayload>;
    for (const [token, prof] of Object.entries(obj)) {
      if (token && prof && typeof prof === 'object') {
        profiles.set(token, sanitizeProfile(prof));
      }
    }
    console.log(`[MultiplayerServer] Loaded ${profiles.size} player profiles.`);
  } catch (err) {
    console.error('[MultiplayerServer] Failed to load profiles:', err);
  }
}

function scheduleProfilesSave(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(PROFILES_DIR)) {
        fs.mkdirSync(PROFILES_DIR, { recursive: true });
      }
      const data: Record<string, ServerProfilePayload> = {};
      for (const [k, v] of profiles.entries()) {
        data[k] = v;
      }
      const tmp = `${PROFILES_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
      fs.renameSync(tmp, PROFILES_FILE);
    } catch (err) {
      console.error('[MultiplayerServer] Failed to save profiles:', err);
    }
  }, 400);
}

function clampUpgrade(up?: Partial<WeaponUpgradeState>): WeaponUpgradeState {
  return {
    damageLevel: Math.max(0, Math.min(3, Math.floor(Number(up?.damageLevel) || 0))),
    fireRateLevel: Math.max(0, Math.min(3, Math.floor(Number(up?.fireRateLevel) || 0))),
    magLevel: Math.max(0, Math.min(3, Math.floor(Number(up?.magLevel) || 0))),
  };
}

function sanitizeProfile(raw: Partial<ServerProfilePayload>): ServerProfilePayload {
  const def = createDefaultProfile(raw.name);
  const unlockedWeapons = Array.isArray(raw.unlockedWeapons)
    ? Array.from(new Set(raw.unlockedWeapons.filter((w): w is WeaponId => VALID_WEAPONS.has(w))))
    : def.unlockedWeapons;
  if (!unlockedWeapons.includes('laser')) unlockedWeapons.unshift('laser');

  const selectedWeapon: WeaponId =
    raw.selectedWeapon && unlockedWeapons.includes(raw.selectedWeapon)
      ? raw.selectedWeapon
      : unlockedWeapons[0];

  const upgrades = { ...def.upgrades };
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const wid of WEAPON_ORDER) {
      if (raw.upgrades[wid]) upgrades[wid] = clampUpgrade(raw.upgrades[wid]);
    }
  }

  const unlockedRealistic = Array.isArray(raw.unlockedRealistic)
    ? Array.from(
        new Set(raw.unlockedRealistic.filter((id): id is string => Boolean(REALISTIC_WEAPON_MAP[id]))),
      )
    : def.unlockedRealistic;
  if (!unlockedRealistic.includes('Pistol_1')) unlockedRealistic.unshift('Pistol_1');

  const selectedRealistic =
    raw.selectedRealistic && unlockedRealistic.includes(raw.selectedRealistic)
      ? raw.selectedRealistic
      : unlockedRealistic[0];

  const realisticUpgrades: Record<string, WeaponUpgradeState> = { ...def.realisticUpgrades };
  if (raw.realisticUpgrades && typeof raw.realisticUpgrades === 'object') {
    for (const [id, up] of Object.entries(raw.realisticUpgrades)) {
      if (REALISTIC_WEAPON_MAP[id]) realisticUpgrades[id] = clampUpgrade(up);
    }
  }

  return {
    name: sanitizeName(raw.name),
    credits: Math.max(0, Math.min(1_000_000, Math.floor(Number(raw.credits) || 0))),
    xp: Math.max(0, Math.min(5_000_000, Math.floor(Number(raw.xp) || 0))),
    unlockedWeapons,
    selectedWeapon,
    upgrades,
    activeLoadout: raw.activeLoadout === 'realistic' ? 'realistic' : 'scifi',
    unlockedRealistic,
    selectedRealistic,
    realisticUpgrades,
    totalKills: Math.max(0, Math.floor(Number(raw.totalKills) || 0)),
    totalDeaths: Math.max(0, Math.floor(Number(raw.totalDeaths) || 0)),
    totalWins: Math.max(0, Math.floor(Number(raw.totalWins) || 0)),
    totalMatches: Math.max(0, Math.floor(Number(raw.totalMatches) || 0)),
    totalShotsFired: Math.max(0, Math.floor(Number(raw.totalShotsFired) || 0)),
    totalShotsHit: Math.max(0, Math.floor(Number(raw.totalShotsHit) || 0)),
    bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    achievements: Array.isArray(raw.achievements)
      ? Array.from(new Set(raw.achievements.map((a) => String(a).slice(0, 40)))).slice(0, 30)
      : [],
  };
}

function getOrCreateProfile(
  token: string,
  initialSeed?: Partial<ServerProfilePayload>,
): ServerProfilePayload {
  const existing = profiles.get(token);
  if (existing) {
    if (initialSeed?.name) {
      existing.name = sanitizeName(initialSeed.name);
      scheduleProfilesSave();
    }
    return existing;
  }
  const seeded = initialSeed
    ? sanitizeProfile({
        ...initialSeed,
        // Cap initial one-time client import so tampered localStorage cannot mint absurd balances
        credits: Math.min(50_000, Math.max(0, Number(initialSeed.credits) || 600)),
        xp: Math.min(500_000, Math.max(0, Number(initialSeed.xp) || 0)),
      })
    : createDefaultProfile();
  profiles.set(token, seeded);
  scheduleProfilesSave();
  return seeded;
}

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 18) : '';
  return s || 'مقاتل';
}

function sanitizeToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleaned.length < 8 || cleaned.length > 64) return null;
  return cleaned;
}

function publicPlayerIdFromToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 10);
}

const rooms = new Map<string, Room>();
const activeSockets = new Set<ConnectedSocket>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function pickSpawnPoint(matchMode: OnlineMatchMode, team: TeamId, index: number): [number, number] {
  if (matchMode === 'tdm') {
    const side = team === 'blue' ? -1 : 1;
    const lane = (index % 4) - 1.5;
    return [side * (8.5 + (index % 2) * 1.8), lane * 3.2];
  }
  const angle = (index / MAX_ROOM_PLAYERS) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
  const radius = 9.5 + Math.random() * 3.5;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function serializeRoom(room: Room) {
  return {
    code: room.code,
    matchMode: room.matchMode,
    arenaId: room.arenaId,
    hostId: room.hostId,
    isPrivate: room.isPrivate,
    phase: room.phase,
    scoreLimit: room.scoreLimit,
    blueScore: room.blueScore,
    redScore: room.redScore,
    winnerTeam: room.winnerTeam,
    winnerPlayerId: room.winnerPlayerId,
    winnerPlayerName: room.winnerPlayerName,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      team: p.team,
      connected: p.connected,
      hp: Math.max(0, Math.round(p.hp)),
      maxHp: p.maxHp,
      alive: p.alive,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      loadout: p.loadout,
      weaponId: p.weaponId,
      realisticWeaponId: p.realisticWeaponId,
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      moveSpeed: Number(p.moveSpeed.toFixed(2)),
      respawnAt: p.respawnAt,
      stunUntil: p.stunUntil,
      jammedUntil: p.jammedUntil,
      lastFiredMs: p.lastFiredMs,
    })),
    killFeed: room.killFeed.slice(-6),
    updatedAt: room.updatedAt,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: Room, payload: unknown, excludeToken?: string): void {
  const raw = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (excludeToken && player.token === excludeToken) continue;
    if (player.ws && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

function computeServerStats() {
  let queueTdm = 0;
  let queueFfa = 0;
  for (const room of rooms.values()) {
    if (!room.isPrivate && room.phase === 'lobby' && room.players.size < MAX_ROOM_PLAYERS) {
      if (room.matchMode === 'tdm') queueTdm += room.players.size;
      else queueFfa += room.players.size;
    }
  }
  return {
    onlinePlayers: activeSockets.size,
    activeRooms: rooms.size,
    queueTdm,
    queueFfa,
  };
}

function computeOnlineDirectory() {
  const seen = new Set<string>();
  const list: Array<{
    id: string;
    name: string;
    photoURL: string;
    level: number;
    roomCode: string | null;
    roomPhase: 'lobby' | 'playing' | 'ended' | null;
    team: TeamId | null;
  }> = [];
  for (const client of activeSockets) {
    if (!client.token || client.ws.readyState !== WebSocket.OPEN) continue;
    const id = publicPlayerIdFromToken(client.token);
    if (seen.has(id)) continue;
    seen.add(id);
    const prof = profiles.get(client.token);
    const room = client.roomCode ? rooms.get(client.roomCode) : undefined;
    const rp = room?.players.get(client.token);
    list.push({
      id,
      name: prof?.name || 'مقاتل',
      photoURL: client.photoURL || '',
      level: getLevelFromXp(prof?.xp || 0).level,
      roomCode: room ? room.code : null,
      roomPhase: room ? room.phase : null,
      team: rp ? rp.team : null,
    });
  }
  return list;
}

function broadcastServerStats(): void {
  const statsMsg = JSON.stringify({ type: 'server_stats', stats: computeServerStats() });
  const dirMsg = JSON.stringify({ type: 'online_players', players: computeOnlineDirectory() });
  for (const client of activeSockets) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(statsMsg);
      client.ws.send(dirMsg);
    }
  }
}

function createRoomPlayer(
  token: string,
  ws: WebSocket,
  profile: ServerProfilePayload,
  room: Room,
  preferredTeam?: TeamId,
): ServerPlayer {
  const usedColors = new Set(Array.from(room.players.values()).map((p) => p.color));
  const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];

  let team: TeamId = preferredTeam === 'red' ? 'red' : 'blue';
  if (room.matchMode === 'tdm') {
    const blueCount = Array.from(room.players.values()).filter((p) => p.team === 'blue').length;
    const redCount = Array.from(room.players.values()).filter((p) => p.team === 'red').length;
    if (!preferredTeam) {
      team = blueCount <= redCount ? 'blue' : 'red';
    }
  }

  const [sx, sz] = pickSpawnPoint(room.matchMode, team, room.players.size);
  return {
    token,
    id: publicPlayerIdFromToken(token),
    name: profile.name,
    color,
    team,
    ws,
    connected: true,
    disconnectedAt: 0,
    hp: 100,
    maxHp: 100,
    alive: true,
    kills: 0,
    deaths: 0,
    score: 0,
    loadout: profile.activeLoadout,
    weaponId: profile.selectedWeapon,
    realisticWeaponId: profile.selectedRealistic,
    x: sx,
    y: 0,
    z: sz,
    yaw: 0,
    pitch: 0,
    moveSpeed: 0,
    respawnAt: 0,
    stunUntil: 0,
    jammedUntil: 0,
    lastFiredMs: 0,
    lastShotMs: 0,
    lastEmpMs: 0,
    shotsFiredMatch: 0,
    shotsHitMatch: 0,
  };
}

function removePlayerFromRoom(room: Room, token: string): void {
  const player = room.players.get(token);
  if (!player) return;
  room.players.delete(token);
  room.updatedAt = Date.now();
  room.lastActive = Date.now();

  if (room.players.size === 0) {
    rooms.delete(room.code);
    broadcastServerStats();
    return;
  }

  if (room.hostId === player.id) {
    const next = Array.from(room.players.values()).find((p) => p.connected) ?? Array.from(room.players.values())[0];
    if (next) room.hostId = next.id;
  }
  room.dirty = true;
  broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
  broadcastServerStats();
}

function finishOnlineMatch(room: Room, winnerTeam: TeamId | null, winnerPlayer: ServerPlayer | null): void {
  if (room.phase === 'ended') return;
  room.phase = 'ended';
  room.winnerTeam = winnerTeam;
  room.winnerPlayerId = winnerPlayer ? winnerPlayer.id : null;
  room.winnerPlayerName = winnerPlayer ? winnerPlayer.name : null;
  room.updatedAt = Date.now();

  // Award authoritative server-side progression rewards (XP + credits + stats)
  const rewardMap: Record<string, { creditsEarned: number; xpEarned: number; won: boolean }> = {};
  for (const p of room.players.values()) {
    const prof = profiles.get(p.token);
    const won =
      room.matchMode === 'tdm'
        ? Boolean(winnerTeam && p.team === winnerTeam)
        : Boolean(winnerPlayer && p.id === winnerPlayer.id);
    const creditsEarned = p.kills * 35 + (won ? 180 : 65);
    const xpEarned = p.kills * 45 + (won ? 210 : 80);
    rewardMap[p.id] = { creditsEarned, xpEarned, won };

    if (prof) {
      prof.credits += creditsEarned;
      prof.xp += xpEarned;
      prof.totalKills += p.kills;
      prof.totalDeaths += p.deaths;
      prof.totalMatches += 1;
      if (won) prof.totalWins += 1;
      prof.totalShotsFired += p.shotsFiredMatch;
      prof.totalShotsHit += p.shotsHitMatch;
      prof.bestScore = Math.max(prof.bestScore, p.score);
      if (prof.totalKills >= 1 && !prof.achievements.includes('first_blood')) {
        prof.achievements.push('first_blood');
      }
      sendJson(p.ws, { type: 'profile_state', profile: prof });
    }
  }
  scheduleProfilesSave();

  broadcastRoom(room, {
    type: 'match_ended',
    room: serializeRoom(room),
    rewards: rewardMap,
  });
}

function getValidatedWeaponStats(profile: ServerProfilePayload, loadout: LoadoutMode, weaponId: string) {
  if (loadout === 'realistic') {
    const safeId = profile.unlockedRealistic.includes(weaponId)
      ? weaponId
      : profile.selectedRealistic;
    const cfg = getRealisticWeapon(safeId);
    const up = profile.realisticUpgrades[safeId] ?? { damageLevel: 0, fireRateLevel: 0, magLevel: 0 };
    return {
      loadout: 'realistic' as const,
      id: safeId,
      nameAr: cfg.nameAr,
      color: cfg.color,
      stats: computeRealisticStats(safeId, up),
    };
  }
  const safeId: WeaponId =
    VALID_WEAPONS.has(weaponId as WeaponId) && profile.unlockedWeapons.includes(weaponId as WeaponId)
      ? (weaponId as WeaponId)
      : profile.selectedWeapon;
  const cfg = WEAPONS[safeId];
  const up = profile.upgrades[safeId] ?? { damageLevel: 0, fireRateLevel: 0, magLevel: 0 };
  return {
    loadout: 'scifi' as const,
    id: safeId,
    nameAr: cfg.nameAr,
    color: cfg.color,
    stats: computeWeaponStats(safeId, up),
  };
}

function handleAuthoritativeKill(
  room: Room,
  attacker: ServerPlayer,
  victim: ServerPlayer,
  weaponNameAr: string,
  isCrit: boolean,
): void {
  const now = Date.now();
  victim.hp = 0;
  victim.alive = false;
  victim.deaths += 1;
  victim.respawnAt = now + RESPAWN_DELAY_MS;
  victim.moveSpeed = 0;

  attacker.kills += 1;
  attacker.score += isCrit ? 150 : 100;

  const feedItem: OnlineKillFeedItem = {
    id: `${now}_${crypto.randomInt(1000, 9999)}`,
    killerId: attacker.id,
    killerName: attacker.name,
    killerTeam: room.matchMode === 'tdm' ? attacker.team : null,
    victimId: victim.id,
    victimName: victim.name,
    victimTeam: room.matchMode === 'tdm' ? victim.team : null,
    weaponNameAr,
    isCrit,
    timestamp: now,
  };
  room.killFeed = [...room.killFeed, feedItem].slice(-6);
  room.updatedAt = now;

  if (room.matchMode === 'tdm') {
    if (attacker.team === 'blue') room.blueScore += 1;
    else room.redScore += 1;
  }

  broadcastRoom(room, {
    type: 'player_killed',
    killerId: attacker.id,
    victimId: victim.id,
    feedItem,
    room: serializeRoom(room),
  });

  // Check win condition authoritatively on server
  if (room.matchMode === 'tdm') {
    if (room.blueScore >= room.scoreLimit) {
      finishOnlineMatch(room, 'blue', null);
    } else if (room.redScore >= room.scoreLimit) {
      finishOnlineMatch(room, 'red', null);
    }
  } else if (attacker.kills >= room.scoreLimit) {
    finishOnlineMatch(room, null, attacker);
  }
}

// Authoritative server simulation loop (15Hz state sync, respawn checks, reconnect grace cleanup)
setInterval(() => {
  const now = Date.now();
  let statsChanged = false;

  for (const [code, room] of rooms.entries()) {
    // Cleanup disconnected players after reconnect grace window
    for (const p of Array.from(room.players.values())) {
      if (!p.connected && now - p.disconnectedAt > RECONNECT_GRACE_MS) {
        removePlayerFromRoom(room, p.token);
        statsChanged = true;
      }
    }
    if (!rooms.has(code)) continue;

    // Authoritative respawn timer
    if (room.phase === 'playing') {
      for (const p of room.players.values()) {
        if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
          const idx = Array.from(room.players.values()).indexOf(p);
          const [sx, sz] = pickSpawnPoint(room.matchMode, p.team, idx + crypto.randomInt(0, 4));
          p.alive = true;
          p.hp = p.maxHp;
          p.respawnAt = 0;
          p.stunUntil = 0;
          p.x = sx;
          p.z = sz;
          room.dirty = true;
          broadcastRoom(room, {
            type: 'player_respawned',
            playerId: p.id,
            x: sx,
            y: 0,
            z: sz,
            hp: p.hp,
          });
        }
      }
    }

    if (room.dirty) {
      room.dirty = false;
      room.updatedAt = now;
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
    }

    if (room.players.size === 0 && now - room.lastActive > 60_000) {
      rooms.delete(code);
      statsChanged = true;
    }
  }

  if (statsChanged) broadcastServerStats();
}, 66);

async function startServer() {
  loadProfilesFromDisk();

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ...computeServerStats() });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => !r.isPrivate && r.phase === 'lobby' && r.players.size > 0 && r.players.size < MAX_ROOM_PLAYERS)
      .map((r) => ({
        code: r.code,
        matchMode: r.matchMode,
        arenaId: r.arenaId,
        playerCount: r.players.size,
        maxPlayers: MAX_ROOM_PLAYERS,
      }));
    res.json({ rooms: publicRooms, stats: computeServerStats() });
  });

  app.get('/api/profile/:token', (req, res) => {
    const token = sanitizeToken(req.params.token);
    if (!token) {
      res.status(400).json({ error: 'Invalid player token' });
      return;
    }
    res.json({ profile: getOrCreateProfile(token) });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const sock: ConnectedSocket = { ws, token: null, roomCode: null, photoURL: '' };
    activeSockets.add(sock);
    broadcastServerStats();
    sendJson(ws, { type: 'server_stats', stats: computeServerStats() });

    const leaveCurrentRoom = (immediate = true) => {
      if (!sock.roomCode || !sock.token) return;
      const room = rooms.get(sock.roomCode);
      if (room) {
        const p = room.players.get(sock.token);
        if (p) {
          if (immediate) {
            removePlayerFromRoom(room, sock.token);
          } else {
            p.connected = false;
            p.ws = null;
            p.disconnectedAt = Date.now();
            room.dirty = true;
            broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
          }
        }
      }
      sock.roomCode = null;
    };

    const joinRoomInternal = (room: Room, preferredTeam?: TeamId) => {
      if (!sock.token) {
        sendJson(ws, { type: 'error', message: 'يرجى المزامنة أولاً.' });
        return;
      }
      const profile = getOrCreateProfile(sock.token);
      const existingPlayer = room.players.get(sock.token);

      if (existingPlayer) {
        existingPlayer.ws = ws;
        existingPlayer.connected = true;
        existingPlayer.disconnectedAt = 0;
        existingPlayer.name = profile.name;
        existingPlayer.loadout = profile.activeLoadout;
        existingPlayer.weaponId = profile.selectedWeapon;
        existingPlayer.realisticWeaponId = profile.selectedRealistic;
        sock.roomCode = room.code;
        room.dirty = true;
        sendJson(ws, { type: 'joined', playerId: existingPlayer.id, room: serializeRoom(room) });
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) }, sock.token);
        return;
      }

      if (room.players.size >= MAX_ROOM_PLAYERS) {
        sendJson(ws, { type: 'error', message: `الغرفة ممتلئة (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS}).` });
        return;
      }

      leaveCurrentRoom(true);
      const player = createRoomPlayer(sock.token, ws, profile, room, preferredTeam);
      room.players.set(sock.token, player);
      room.lastActive = Date.now();
      room.updatedAt = Date.now();
      sock.roomCode = room.code;

      sendJson(ws, { type: 'joined', playerId: player.id, room: serializeRoom(room) });
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) }, sock.token);
      broadcastServerStats();
    };

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      // Real RTT latency measurement
      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      // Identify / reconnect player & sync progression safely
      if (type === 'auth' || type === 'profile_sync') {
        const token = sanitizeToken(msg.token);
        if (!token) {
          sendJson(ws, { type: 'error', message: 'معرّف اللاعب غير صالح.' });
          return;
        }
        sock.token = token;
        if (typeof msg.photoURL === 'string' && msg.photoURL.startsWith('https://') && msg.photoURL.length <= 512) {
          sock.photoURL = msg.photoURL;
        }
        const seed =
          msg.initialProfile && typeof msg.initialProfile === 'object'
            ? (msg.initialProfile as Partial<ServerProfilePayload>)
            : undefined;
        const profile = getOrCreateProfile(token, seed);
        if (typeof msg.name === 'string' && msg.name.trim()) {
          profile.name = sanitizeName(msg.name);
          scheduleProfilesSave();
        }
        const playerId = publicPlayerIdFromToken(token);
        sendJson(ws, { type: 'authed', playerId, profile });
        broadcastServerStats();

        // Check if player belongs to an active room for seamless reconnect!
        for (const room of rooms.values()) {
          if (room.players.has(token)) {
            joinRoomInternal(room);
            return;
          }
        }
        return;
      }

      if (!sock.token) {
        sendJson(ws, { type: 'error', message: 'جاري توثيق الاتصال بالخادم — حاول مجدداً.' });
        return;
      }

      const profile = getOrCreateProfile(sock.token);

      // Update display name
      if (type === 'update_name') {
        profile.name = sanitizeName(msg.name);
        scheduleProfilesSave();
        if (sock.roomCode) {
          const room = rooms.get(sock.roomCode);
          const p = room?.players.get(sock.token);
          if (room && p) {
            p.name = profile.name;
            room.dirty = true;
          }
        }
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      // Server-validated Sci-Fi Weapons Shop
      if (type === 'shop_buy_scifi') {
        const wid = String(msg.weaponId || '') as WeaponId;
        if (!VALID_WEAPONS.has(wid)) return;
        if (profile.unlockedWeapons.includes(wid)) return;
        const cfg = WEAPONS[wid];
        if (profile.credits < cfg.cost) {
          sendJson(ws, { type: 'error', message: 'رصيدك غير كافٍ لشراء هذا السلاح.' });
          return;
        }
        profile.credits -= cfg.cost;
        profile.unlockedWeapons.push(wid);
        profile.selectedWeapon = wid;
        profile.activeLoadout = 'scifi';
        if (profile.unlockedWeapons.length >= WEAPON_ORDER.length && !profile.achievements.includes('arsenal')) {
          profile.achievements.push('arsenal');
          profile.credits += 500;
        }
        scheduleProfilesSave();
        syncPlayerEquippedInRoom(sock, profile);
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      if (type === 'shop_equip_scifi') {
        const wid = String(msg.weaponId || '') as WeaponId;
        if (!profile.unlockedWeapons.includes(wid)) return;
        profile.selectedWeapon = wid;
        profile.activeLoadout = 'scifi';
        scheduleProfilesSave();
        syncPlayerEquippedInRoom(sock, profile);
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      if (type === 'shop_upgrade_scifi') {
        const wid = String(msg.weaponId || '') as WeaponId;
        const stat = String(msg.stat || '') as 'damage' | 'fireRate' | 'mag';
        if (!profile.unlockedWeapons.includes(wid)) return;
        if (stat !== 'damage' && stat !== 'fireRate' && stat !== 'mag') return;
        const key = stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
        const curLvl = profile.upgrades[wid][key];
        if (curLvl >= 3) return;
        const cost = getUpgradeCost(wid, stat, curLvl);
        if (profile.credits < cost) return;
        profile.credits -= cost;
        profile.upgrades[wid][key] = curLvl + 1;
        scheduleProfilesSave();
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      // Server-validated Realistic Weapons Shop
      if (type === 'shop_buy_realistic') {
        const rid = String(msg.weaponId || '');
        if (!REALISTIC_WEAPON_MAP[rid] || profile.unlockedRealistic.includes(rid)) return;
        const cfg = getRealisticWeapon(rid);
        const lvl = getLevelFromXp(profile.xp).level;
        if (lvl < cfg.requiredLevel) {
          sendJson(ws, { type: 'error', message: `يتطلب مستوى ${cfg.requiredLevel} لفتح هذا السلاح.` });
          return;
        }
        if (profile.credits < cfg.cost) {
          sendJson(ws, { type: 'error', message: 'رصيدك غير كافٍ لشراء هذا السلاح.' });
          return;
        }
        profile.credits -= cfg.cost;
        profile.unlockedRealistic.push(rid);
        profile.selectedRealistic = rid;
        profile.activeLoadout = 'realistic';
        profile.realisticUpgrades[rid] = profile.realisticUpgrades[rid] ?? {
          damageLevel: 0,
          fireRateLevel: 0,
          magLevel: 0,
        };
        scheduleProfilesSave();
        syncPlayerEquippedInRoom(sock, profile);
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      if (type === 'shop_equip_realistic') {
        const rid = String(msg.weaponId || '');
        if (!profile.unlockedRealistic.includes(rid)) return;
        profile.selectedRealistic = rid;
        profile.activeLoadout = 'realistic';
        scheduleProfilesSave();
        syncPlayerEquippedInRoom(sock, profile);
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      if (type === 'shop_upgrade_realistic') {
        const rid = String(msg.weaponId || '');
        const stat = String(msg.stat || '') as 'damage' | 'fireRate' | 'mag';
        if (!profile.unlockedRealistic.includes(rid)) return;
        if (stat !== 'damage' && stat !== 'fireRate' && stat !== 'mag') return;
        const existing = profile.realisticUpgrades[rid] ?? {
          damageLevel: 0,
          fireRateLevel: 0,
          magLevel: 0,
        };
        const key = stat === 'damage' ? 'damageLevel' : stat === 'fireRate' ? 'fireRateLevel' : 'magLevel';
        const curLvl = existing[key];
        if (curLvl >= 3) return;
        const cost = getRealisticUpgradeCost(rid, stat, curLvl);
        if (profile.credits < cost) return;
        profile.credits -= cost;
        existing[key] = curLvl + 1;
        profile.realisticUpgrades[rid] = existing;
        scheduleProfilesSave();
        sendJson(ws, { type: 'profile_state', profile });
        return;
      }

      // ---- MATCHMAKING & ROOMS ----
      if (type === 'quick_match') {
        const matchMode: OnlineMatchMode = VALID_MODES.has(msg.matchMode as OnlineMatchMode)
          ? (msg.matchMode as OnlineMatchMode)
          : 'tdm';
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        const arenaId: ArenaId = VALID_ARENAS.has(arenaRaw) ? arenaRaw : 'room';
        if (typeof msg.name === 'string' && msg.name.trim()) {
          profile.name = sanitizeName(msg.name);
          scheduleProfilesSave();
        }

        // Find any open public room matching mode (prefer active playing or lobby with players!)
        const candidates = Array.from(rooms.values())
          .filter(
            (r) =>
              !r.isPrivate &&
              r.matchMode === matchMode &&
              r.phase !== 'ended' &&
              r.players.size < MAX_ROOM_PLAYERS,
          )
          .sort((a, b) => b.players.size - a.players.size);

        if (candidates.length > 0) {
          joinRoomInternal(candidates[0]);
          return;
        }

        // Otherwise create a public matchmaking room (real humans only, zero bots!)
        leaveCurrentRoom(true);
        const code = generateRoomCode();
        const hostId = publicPlayerIdFromToken(sock.token);
        const room: Room = {
          code,
          matchMode,
          arenaId,
          hostId,
          isPrivate: false,
          phase: 'lobby',
          scoreLimit: matchMode === 'tdm' ? 15 : 12,
          blueScore: 0,
          redScore: 0,
          winnerTeam: null,
          winnerPlayerId: null,
          winnerPlayerName: null,
          players: new Map(),
          killFeed: [],
          updatedAt: Date.now(),
          lastActive: Date.now(),
          dirty: false,
        };
        rooms.set(code, room);
        joinRoomInternal(room);
        return;
      }

      if (type === 'create_room') {
        const matchMode: OnlineMatchMode = VALID_MODES.has(msg.matchMode as OnlineMatchMode)
          ? (msg.matchMode as OnlineMatchMode)
          : 'tdm';
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        const arenaId: ArenaId = VALID_ARENAS.has(arenaRaw) ? arenaRaw : 'room';
        const isPrivate = msg.isPrivate !== false;
        const preferredTeam: TeamId | undefined =
          msg.team === 'blue' || msg.team === 'red' ? msg.team : undefined;
        if (typeof msg.name === 'string' && msg.name.trim()) {
          profile.name = sanitizeName(msg.name);
          scheduleProfilesSave();
        }

        leaveCurrentRoom(true);
        const code = generateRoomCode();
        const hostId = publicPlayerIdFromToken(sock.token);
        const room: Room = {
          code,
          matchMode,
          arenaId,
          hostId,
          isPrivate,
          phase: 'lobby',
          scoreLimit: matchMode === 'tdm' ? 15 : 12,
          blueScore: 0,
          redScore: 0,
          winnerTeam: null,
          winnerPlayerId: null,
          winnerPlayerName: null,
          players: new Map(),
          killFeed: [],
          updatedAt: Date.now(),
          lastActive: Date.now(),
          dirty: false,
        };
        rooms.set(code, room);
        joinRoomInternal(room, preferredTeam);
        return;
      }

      if (type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'رمز الغرفة غير موجود. تحقق من الرمز أو اختر اللاعب من قائمة المتصلين.' });
          return;
        }
        const preferredTeam: TeamId | undefined =
          msg.team === 'blue' || msg.team === 'red' ? msg.team : undefined;
        if (typeof msg.name === 'string' && msg.name.trim()) {
          profile.name = sanitizeName(msg.name);
          scheduleProfilesSave();
        }
        joinRoomInternal(room, preferredTeam);
        return;
      }

      // Connect directly with another signed-in player as Friend (same team) or Enemy (opposing team)
      if (type === 'invite_player') {
        const targetId = String(msg.targetId || '');
        const relation: 'friend' | 'enemy' = msg.relation === 'enemy' ? 'enemy' : 'friend';
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        const arenaId: ArenaId = VALID_ARENAS.has(arenaRaw) ? arenaRaw : 'room';
        const preferredTeam: TeamId = msg.team === 'red' ? 'red' : 'blue';
        const myId = publicPlayerIdFromToken(sock.token);
        if (!targetId || targetId === myId) return;

        let targetSock: ConnectedSocket | null = null;
        for (const c of activeSockets) {
          if (c.token && publicPlayerIdFromToken(c.token) === targetId && c.ws.readyState === WebSocket.OPEN) {
            targetSock = c;
            break;
          }
        }
        if (!targetSock || !targetSock.token) {
          sendJson(ws, { type: 'error', message: 'اللاعب غير متصل حالياً.' });
          return;
        }

        // Case 1: Target is already in a room -> join directly on same team (friend) or opposing team (enemy)!
        if (targetSock.roomCode) {
          const targetRoom = rooms.get(targetSock.roomCode);
          const targetPlayer = targetRoom?.players.get(targetSock.token);
          if (targetRoom && targetPlayer && targetRoom.players.size < MAX_ROOM_PLAYERS) {
            const desiredTeam: TeamId =
              relation === 'friend' ? targetPlayer.team : targetPlayer.team === 'blue' ? 'red' : 'blue';
            joinRoomInternal(targetRoom, desiredTeam);
            return;
          }
        }

        // Case 2: Target is free -> ensure inviter has a room, then push live invite popup to target!
        let myRoom = sock.roomCode ? rooms.get(sock.roomCode) : undefined;
        let myPlayer = myRoom?.players.get(sock.token);
        if (!myRoom || !myPlayer) {
          const code = generateRoomCode();
          myRoom = {
            code,
            matchMode: 'tdm',
            arenaId,
            hostId: myId,
            isPrivate: true,
            phase: 'lobby',
            scoreLimit: 15,
            blueScore: 0,
            redScore: 0,
            winnerTeam: null,
            winnerPlayerId: null,
            winnerPlayerName: null,
            players: new Map(),
            killFeed: [],
            updatedAt: Date.now(),
            lastActive: Date.now(),
            dirty: false,
          };
          rooms.set(code, myRoom);
          joinRoomInternal(myRoom, preferredTeam);
          myPlayer = myRoom.players.get(sock.token);
        }

        const myTeam = myPlayer?.team ?? preferredTeam;
        const suggestedTeam: TeamId =
          relation === 'friend' ? myTeam : myTeam === 'blue' ? 'red' : 'blue';

        sendJson(targetSock.ws, {
          type: 'room_invite',
          invite: {
            fromId: myId,
            fromName: profile.name,
            fromPhotoURL: sock.photoURL || '',
            roomCode: myRoom.code,
            relation,
            suggestedTeam,
            timestamp: Date.now(),
          },
        });
        const targetProfile = getOrCreateProfile(targetSock.token);
        sendJson(ws, {
          type: 'invite_sent',
          targetName: targetProfile.name,
          roomCode: myRoom.code,
          relation,
        });
        broadcastServerStats();
        return;
      }

      if (type === 'leave_room') {
        leaveCurrentRoom(true);
        sendJson(ws, { type: 'left' });
        broadcastServerStats();
        return;
      }

      // Room-scoped actions below
      if (!sock.roomCode) return;
      const room = rooms.get(sock.roomCode);
      if (!room) return;
      const player = room.players.get(sock.token);
      if (!player) return;
      room.lastActive = Date.now();

      if (type === 'switch_team' && room.matchMode === 'tdm' && room.phase === 'lobby') {
        const nextTeam: TeamId = msg.team === 'red' ? 'red' : 'blue';
        player.team = nextTeam;
        room.dirty = true;
        return;
      }

      if (type === 'set_arena' && room.hostId === player.id && room.phase === 'lobby') {
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        if (VALID_ARENAS.has(arenaRaw)) {
          room.arenaId = arenaRaw;
          room.dirty = true;
        }
        return;
      }

      if (type === 'set_mode' && room.hostId === player.id && room.phase === 'lobby') {
        const modeRaw = String(msg.matchMode || 'tdm') as OnlineMatchMode;
        if (VALID_MODES.has(modeRaw)) {
          room.matchMode = modeRaw;
          room.scoreLimit = modeRaw === 'tdm' ? 15 : 12;
          room.dirty = true;
        }
        return;
      }

      if (type === 'start_match' && room.hostId === player.id) {
        if (room.players.size < 2) {
          sendJson(ws, {
            type: 'error',
            message: 'تحتاج إلى لاعب بشري حقيقي آخر على الأقل لبدء المباراة (تمت إزالة البوتات).',
          });
          return;
        }
        room.phase = 'playing';
        room.blueScore = 0;
        room.redScore = 0;
        room.winnerTeam = null;
        room.winnerPlayerId = null;
        room.winnerPlayerName = null;
        room.killFeed = [];

        let idx = 0;
        for (const p of room.players.values()) {
          const [sx, sz] = pickSpawnPoint(room.matchMode, p.team, idx++);
          p.hp = 100;
          p.alive = true;
          p.kills = 0;
          p.deaths = 0;
          p.score = 0;
          p.x = sx;
          p.z = sz;
          p.respawnAt = 0;
          p.stunUntil = 0;
          p.shotsFiredMatch = 0;
          p.shotsHitMatch = 0;
        }
        room.updatedAt = Date.now();
        broadcastRoom(room, { type: 'match_started', room: serializeRoom(room) });
        broadcastServerStats();
        return;
      }

      // ---- REAL-TIME PLAYER POSE SYNC ----
      if (type === 'player_pose' && room.phase === 'playing') {
        const x = Number(msg.x);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        const pitch = Number(msg.pitch);
        const moveSpeed = Number(msg.moveSpeed);
        if (Number.isFinite(x) && Number.isFinite(z)) {
          const dist = Math.hypot(x, z);
          if (dist > ARENA_RADIUS) {
            player.x = (x / dist) * ARENA_RADIUS;
            player.z = (z / dist) * ARENA_RADIUS;
          } else {
            player.x = x;
            player.z = z;
          }
        }
        if (Number.isFinite(yaw)) player.yaw = yaw;
        if (Number.isFinite(pitch)) player.pitch = Math.max(-1.2, Math.min(1.2, pitch));
        if (Number.isFinite(moveSpeed)) player.moveSpeed = Math.max(0, Math.min(14, moveSpeed));
        room.dirty = true;
        return;
      }

      // ---- AUTHORITATIVE SHOOTING & DAMAGE VALIDATION ----
      if (type === 'shoot' && room.phase === 'playing' && player.alive) {
        const now = Date.now();
        if (player.stunUntil > now) return;

        const reqLoadout: LoadoutMode = msg.loadout === 'realistic' ? 'realistic' : 'scifi';
        const reqWeapon = String(msg.weaponId || (reqLoadout === 'realistic' ? profile.selectedRealistic : profile.selectedWeapon));
        const validated = getValidatedWeaponStats(profile, reqLoadout, reqWeapon);

        // Enforce server-side fire rate cooldown (allowing slight network jitter tolerance)
        const minIntervalMs = Math.max(60, Math.floor((1000 / validated.stats.fireRate) * 0.82));
        if (now - player.lastShotMs < minIntervalMs) return;
        player.lastShotMs = now;
        player.lastFiredMs = now;
        player.shotsFiredMatch += 1;
        room.dirty = true;
        player.loadout = validated.loadout;
        if (validated.loadout === 'realistic') player.realisticWeaponId = validated.id;
        else player.weaponId = validated.id as WeaponId;

        const endRaw = Array.isArray(msg.end) ? msg.end : [0, 1.5, -10];
        const end: [number, number, number] = [
          Number(endRaw[0]) || 0,
          Number(endRaw[1]) || 1.5,
          Number(endRaw[2]) || -10,
        ];

        // Broadcast visual shot beam & muzzle flash to all other players in the room
        broadcastRoom(
          room,
          {
            type: 'remote_shot',
            shooterId: player.id,
            color: validated.color,
            loadout: validated.loadout,
            weaponId: validated.id,
            end,
          },
          sock.token,
        );

        // Validate target hit authoritatively on the server
        const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
        if (!targetId) return;
        const victim = Array.from(room.players.values()).find((p) => p.id === targetId);
        if (!victim || victim.id === player.id || !victim.alive) return;
        if (room.matchMode === 'tdm' && victim.team === player.team) return; // No friendly fire

        // Range & sanity distance validation
        const dist = Math.hypot(victim.x - player.x, victim.z - player.z);
        if (dist > validated.stats.range + 4.5) return;

        // Basic directional aim cone validation using shooter's synchronized yaw
        if (dist > 2.2) {
          const toVx = (victim.x - player.x) / dist;
          const toVz = (victim.z - player.z) / dist;
          const fwdX = -Math.sin(player.yaw);
          const fwdZ = -Math.cos(player.yaw);
          const dot = toVx * fwdX + toVz * fwdZ;
          if (dot < 0.35) return; // Reject blatantly impossible behind-the-back hits
        }

        const isCrit = Boolean(msg.isCrit);
        const pelletMultiplier =
          validated.stats.pellets > 1
            ? Math.max(1, Math.min(validated.stats.pellets, Math.round(Number(msg.pelletsHit) || 1)))
            : 1;
        const rawDamage = validated.stats.damage * pelletMultiplier * (isCrit ? 1.55 : 1);
        const finalDamage = Math.max(5, Math.min(100, Math.round(rawDamage)));

        player.shotsHitMatch += 1;
        victim.hp = Math.max(0, victim.hp - finalDamage);
        room.dirty = true;

        broadcastRoom(room, {
          type: 'player_damaged',
          shooterId: player.id,
          victimId: victim.id,
          damage: finalDamage,
          hp: victim.hp,
          isCrit,
        });

        if (victim.hp <= 0) {
          handleAuthoritativeKill(room, player, victim, validated.nameAr, isCrit);
        }
        return;
      }

      // ---- AUTHORITATIVE EMP SHOCKWAVE (PvP opponents only!) ----
      if (type === 'emp_blast' && room.phase === 'playing' && player.alive) {
        const now = Date.now();
        if (now - player.lastEmpMs < EMP_COOLDOWN_MS) return;
        player.lastEmpMs = now;

        broadcastRoom(room, {
          type: 'emp_event',
          playerId: player.id,
          playerName: player.name,
          x: player.x,
          z: player.z,
        });

        for (const victim of room.players.values()) {
          if (victim.id === player.id || !victim.alive) continue;
          if (room.matchMode === 'tdm' && victim.team === player.team) continue;
          const dist = Math.hypot(victim.x - player.x, victim.z - player.z);
          if (dist <= EMP_RADIUS) {
            victim.stunUntil = now + 2000;
            victim.hp = Math.max(0, victim.hp - 35);
            room.dirty = true;
            broadcastRoom(room, {
              type: 'player_damaged',
              shooterId: player.id,
              victimId: victim.id,
              damage: 35,
              hp: victim.hp,
              isCrit: false,
            });
            if (victim.hp <= 0) {
              handleAuthoritativeKill(room, player, victim, 'نبضة EMP', false);
            }
          }
        }
        return;
      }

      // ---- RADAR JAMMER SYNC ----
      if (type === 'activate_jammer' && room.phase === 'playing' && player.alive) {
        const durMs = Math.max(2000, Math.min(9000, Number(msg.durationMs) || 6000));
        player.jammedUntil = Date.now() + durMs;
        room.dirty = true;
        return;
      }
    });

    ws.on('close', () => {
      activeSockets.delete(sock);
      // Use grace period so mobile network drops can reconnect seamlessly!
      leaveCurrentRoom(false);
      broadcastServerStats();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still calls transport.connect() inside /@vite/client in middleware mode even with hmr/ws disabled.
    // Skip only the dead WS connection while keeping updateStyle, removeStyle, and createHotContext intact.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) return next();
        const patched = result.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR disabled: skip dead Vite WebSocket */',
        );
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('index.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`warrior dezerr Online PvP Server listening on http://localhost:${port}`);
  });
}

function syncPlayerEquippedInRoom(sock: ConnectedSocket, profile: ServerProfilePayload): void {
  if (!sock.roomCode || !sock.token) return;
  const room = rooms.get(sock.roomCode);
  const p = room?.players.get(sock.token);
  if (room && p) {
    p.loadout = profile.activeLoadout;
    p.weaponId = profile.selectedWeapon;
    p.realisticWeaponId = profile.selectedRealistic;
    room.dirty = true;
  }
}

void startServer();
