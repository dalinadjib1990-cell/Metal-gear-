import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ArenaId = 'room' | 'garden' | 'yard';
type EnemyType = 'scout' | 'assault' | 'drone' | 'boss';
type WeaponId = 'laser' | 'shotgun' | 'ion' | 'plasma' | 'electric' | 'rocket' | 'boss';

interface MpPlayer {
  id: string;
  name: string;
  color: string;
  score: number;
  kills: number;
  hp: number;
  alive: boolean;
  weaponId: WeaponId;
  ws: WebSocket;
}

interface MpEnemy {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  angle: number;
  radius: number;
  targetRadius: number;
  y: number;
  speed: number;
  strafeDir: number;
  stunUntil: number;
  scoreValue: number;
}

interface Room {
  code: string;
  arenaId: ArenaId;
  hostId: string;
  phase: 'lobby' | 'playing' | 'victory' | 'defeat';
  wave: number;
  totalWaves: number;
  nextEnemyId: number;
  spawnQueue: EnemyType[];
  spawnTimer: number;
  waveDelayTimer: number;
  enemies: MpEnemy[];
  players: Map<string, MpPlayer>;
  lastActive: number;
}

const PLAYER_COLORS = ['#00D4FF', '#A855F7', '#FACC15', '#34D399'];
const ENEMY_STATS: Record<EnemyType, { hp: number; speed: number; score: number; targetRadius: number }> = {
  scout: { hp: 62, speed: 4.0, score: 120, targetRadius: 7.8 },
  assault: { hp: 150, speed: 2.1, score: 260, targetRadius: 10.5 },
  drone: { hp: 90, speed: 3.4, score: 200, targetRadius: 9.8 },
  boss: { hp: 1650, speed: 1.45, score: 2000, targetRadius: 12.2 },
};

const VALID_ARENAS = new Set<ArenaId>(['room', 'garden', 'yard']);
const VALID_WEAPONS = new Set<WeaponId>([
  'laser',
  'shotgun',
  'ion',
  'plasma',
  'electric',
  'rocket',
  'boss',
]);

const rooms = new Map<string, Room>();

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

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 18) : '';
  return s || 'لاعب';
}

function serializeRoom(room: Room) {
  return {
    code: room.code,
    arenaId: room.arenaId,
    hostId: room.hostId,
    phase: room.phase,
    wave: room.wave,
    totalWaves: room.totalWaves,
    remainingCount: room.enemies.length + room.spawnQueue.length,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      score: p.score,
      kills: p.kills,
      hp: p.hp,
      alive: p.alive,
      weaponId: p.weaponId,
    })),
    enemies: room.enemies.map((e) => ({
      id: e.id,
      type: e.type,
      hp: Math.max(0, Math.round(e.hp)),
      maxHp: e.maxHp,
      angle: Number(e.angle.toFixed(3)),
      radius: Number(e.radius.toFixed(2)),
      y: Number(e.y.toFixed(2)),
      stunned: e.stunUntil > Date.now(),
    })),
  };
}

function broadcastRoom(room: Room, payload: unknown, excludePlayerId?: string): void {
  const raw = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (excludePlayerId && player.id === excludePlayerId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

function queueWave(room: Room, waveNum: number): void {
  room.wave = waveNum;
  const playerFactor = Math.max(1, room.players.size);
  const count = Math.min(20, 3 + waveNum * 2 + (playerFactor - 1) * 2);
  const queue: EnemyType[] = [];
  for (let i = 0; i < count; i++) {
    const r = Math.random();
    if (waveNum >= 3 && r > 0.72) queue.push('assault');
    else if (waveNum >= 2 && r > 0.42) queue.push('drone');
    else queue.push('scout');
  }
  if (waveNum === room.totalWaves) {
    queue.push('boss');
  }
  room.spawnQueue = queue;
  room.spawnTimer = 0.25;
}

function spawnEnemyInRoom(room: Room, type: EnemyType): void {
  const base = ENEMY_STATS[type];
  const playerScale = 1 + Math.max(0, room.players.size - 1) * 0.45;
  const waveScale = 1 + (room.wave - 1) * 0.16;
  const maxHp = Math.round(base.hp * playerScale * waveScale);
  const angle = (Math.random() - 0.5) * Math.PI * 1.3;
  const radius = type === 'boss' ? 17.5 : 15 + Math.random() * 6;
  const y = type === 'drone' ? 2.4 + Math.random() * 1.2 : 0;

  room.enemies.push({
    id: room.nextEnemyId++,
    type,
    hp: maxHp,
    maxHp,
    angle,
    radius,
    targetRadius: base.targetRadius,
    y,
    speed: base.speed,
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    stunUntil: 0,
    scoreValue: base.score,
  });
}

// Authoritative room simulation loop (10Hz tick)
const TICK_SEC = 0.1;
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.players.size === 0 && now - room.lastActive > 60_000) {
      rooms.delete(code);
      continue;
    }
    if (room.phase !== 'playing') continue;

    // Spawn enemies
    if (room.spawnQueue.length > 0 && room.enemies.length < 8) {
      room.spawnTimer -= TICK_SEC;
      if (room.spawnTimer <= 0) {
        const nextType = room.spawnQueue.shift()!;
        spawnEnemyInRoom(room, nextType);
        room.spawnTimer = Math.max(0.45, 1.1 - room.wave * 0.08);
      }
    } else if (room.spawnQueue.length === 0 && room.enemies.length === 0) {
      if (room.wave >= room.totalWaves) {
        room.phase = 'victory';
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        continue;
      }
      if (room.waveDelayTimer <= 0) {
        room.waveDelayTimer = 2.0;
        broadcastRoom(room, { type: 'wave_cleared', wave: room.wave });
      } else {
        room.waveDelayTimer -= TICK_SEC;
        if (room.waveDelayTimer <= 0) {
          queueWave(room, room.wave + 1);
          broadcastRoom(room, { type: 'wave_started', wave: room.wave });
        }
      }
    }

    // Move enemies deterministically on server
    for (const enemy of room.enemies) {
      if (enemy.stunUntil > now) continue;
      if (enemy.radius > enemy.targetRadius) {
        enemy.radius -= enemy.speed * 0.65 * TICK_SEC;
      }
      enemy.angle +=
        enemy.strafeDir * ((enemy.speed * 0.42) / Math.max(4, enemy.radius)) * TICK_SEC;
      if (Math.random() < 0.03) enemy.strafeDir *= -1;
      if (enemy.type === 'drone') {
        enemy.y = 2.5 + Math.sin(now * 0.002 + enemy.id) * 0.45;
      }
    }

    broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
  }
}, 100);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => r.phase === 'lobby' && r.players.size > 0 && r.players.size < 4)
      .map((r) => ({
        code: r.code,
        arenaId: r.arenaId,
        playerCount: r.players.size,
        maxPlayers: 4,
      }));
    res.json({ rooms: publicRooms });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = crypto.randomBytes(6).toString('hex');
    let currentRoomCode: string | null = null;

    const send = (obj: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(obj));
      }
    };

    const leaveCurrentRoom = () => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (room) {
        room.players.delete(playerId);
        room.lastActive = Date.now();
        if (room.players.size === 0) {
          rooms.delete(currentRoomCode);
        } else {
          if (room.hostId === playerId) {
            const first = room.players.keys().next().value;
            if (first) room.hostId = first;
          }
          broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        }
      }
      currentRoomCode = null;
    };

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'create_room') {
        leaveCurrentRoom();
        const code = generateRoomCode();
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        const arenaId: ArenaId = VALID_ARENAS.has(arenaRaw) ? arenaRaw : 'room';
        const weaponRaw = String(msg.weaponId || 'laser') as WeaponId;
        const weaponId: WeaponId = VALID_WEAPONS.has(weaponRaw) ? weaponRaw : 'laser';

        const player: MpPlayer = {
          id: playerId,
          name: sanitizeName(msg.name),
          color: PLAYER_COLORS[0],
          score: 0,
          kills: 0,
          hp: 100,
          alive: true,
          weaponId,
          ws,
        };
        const room: Room = {
          code,
          arenaId,
          hostId: playerId,
          phase: 'lobby',
          wave: 1,
          totalWaves: 4,
          nextEnemyId: 1,
          spawnQueue: [],
          spawnTimer: 0,
          waveDelayTimer: 0,
          enemies: [],
          players: new Map([[playerId, player]]),
          lastActive: Date.now(),
        };
        rooms.set(code, room);
        currentRoomCode = code;
        send({ type: 'joined', playerId, room: serializeRoom(room) });
        return;
      }

      if (type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send({ type: 'error', message: 'رمز الغرفة غير موجود.' });
          return;
        }
        if (room.players.size >= 4) {
          send({ type: 'error', message: 'الغرفة ممتلئة (4/4 لاعبين).' });
          return;
        }
        leaveCurrentRoom();
        const weaponRaw = String(msg.weaponId || 'laser') as WeaponId;
        const weaponId: WeaponId = VALID_WEAPONS.has(weaponRaw) ? weaponRaw : 'laser';
        const usedColors = new Set(Array.from(room.players.values()).map((p) => p.color));
        const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];

        const player: MpPlayer = {
          id: playerId,
          name: sanitizeName(msg.name),
          color,
          score: 0,
          kills: 0,
          hp: 100,
          alive: room.phase === 'lobby',
          weaponId,
          ws,
        };
        room.players.set(playerId, player);
        room.lastActive = Date.now();
        currentRoomCode = code;
        send({ type: 'joined', playerId, room: serializeRoom(room) });
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) }, playerId);
        return;
      }

      if (type === 'leave_room') {
        leaveCurrentRoom();
        send({ type: 'left' });
        return;
      }

      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const player = room.players.get(playerId);
      if (!player) return;
      room.lastActive = Date.now();

      if (type === 'set_arena' && room.hostId === playerId && room.phase === 'lobby') {
        const arenaRaw = String(msg.arenaId || 'room') as ArenaId;
        if (VALID_ARENAS.has(arenaRaw)) {
          room.arenaId = arenaRaw;
          broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        }
        return;
      }

      if ((type === 'start_match' || type === 'restart_match') && room.hostId === playerId) {
        room.phase = 'playing';
        room.enemies = [];
        room.spawnQueue = [];
        room.waveDelayTimer = 0;
        room.nextEnemyId = 1;
        for (const p of room.players.values()) {
          p.score = 0;
          p.kills = 0;
          p.hp = 100;
          p.alive = true;
        }
        queueWave(room, 1);
        broadcastRoom(room, { type: 'wave_started', wave: 1 });
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        return;
      }

      if (type === 'fire_visual' && room.phase === 'playing') {
        const end = Array.isArray(msg.end) ? msg.end.slice(0, 3).map(Number) : [0, 1.5, -10];
        const weaponRaw = String(msg.weaponId || player.weaponId) as WeaponId;
        if (VALID_WEAPONS.has(weaponRaw)) player.weaponId = weaponRaw;
        broadcastRoom(
          room,
          {
            type: 'remote_fire',
            playerId,
            color: player.color,
            weaponId: player.weaponId,
            end,
          },
          playerId,
        );
        return;
      }

      if (type === 'hit_enemy' && room.phase === 'playing' && player.alive) {
        const enemyId = Number(msg.enemyId);
        const rawDmg = Number(msg.damage);
        const isCrit = Boolean(msg.isCrit);
        if (!Number.isFinite(enemyId) || !Number.isFinite(rawDmg)) return;
        const clampedDmg = Math.max(5, Math.min(340, Math.round(rawDmg)));

        const idx = room.enemies.findIndex((e) => e.id === enemyId);
        if (idx === -1) return; // Idempotent guard if already killed by teammate!
        const enemy = room.enemies[idx];
        enemy.hp -= clampedDmg;

        if (enemy.hp <= 0) {
          room.enemies.splice(idx, 1);
          player.kills += 1;
          player.score += enemy.scoreValue;
          broadcastRoom(room, {
            type: 'enemy_killed',
            enemyId,
            killerId: playerId,
            killerName: player.name,
            scoreValue: enemy.scoreValue,
            enemyType: enemy.type,
          });
        } else {
          player.score += isCrit ? 18 : 8;
        }
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        return;
      }

      if (type === 'emp_blast' && room.phase === 'playing' && player.alive) {
        const stunUntil = Date.now() + 2400;
        const dmg = 55;
        for (let i = room.enemies.length - 1; i >= 0; i--) {
          const e = room.enemies[i];
          e.stunUntil = stunUntil;
          e.hp -= dmg;
          if (e.hp <= 0) {
            room.enemies.splice(i, 1);
            player.kills += 1;
            player.score += e.scoreValue;
            broadcastRoom(room, {
              type: 'enemy_killed',
              enemyId: e.id,
              killerId: playerId,
              killerName: player.name,
              scoreValue: e.scoreValue,
              enemyType: e.type,
            });
          }
        }
        broadcastRoom(room, { type: 'emp_event', playerId, playerName: player.name });
        broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        return;
      }

      if (type === 'player_hurt' && room.phase === 'playing' && player.alive) {
        const hp = Number(msg.hp);
        if (Number.isFinite(hp)) {
          player.hp = Math.max(0, Math.min(100, Math.round(hp)));
          if (player.hp <= 0) {
            player.alive = false;
            const anyAlive = Array.from(room.players.values()).some((p) => p.alive);
            if (!anyAlive) {
              room.phase = 'defeat';
            }
          }
          broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Laser Wars AR server listening on http://localhost:${port}`);
  });
}

void startServer();
