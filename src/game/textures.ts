import * as THREE from 'three';
import { ArenaId } from '../types/game';

export function createArenaFloorTexture(arenaId: ArenaId, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (arenaId === 'room') {
    // Sleek dark tactical floor tiles with subtle electric cyan seams
    ctx.fillStyle = '#0c1626';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(0, 212, 255, 0.14)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Subtle diagonal brushed lines inside tiles
    ctx.fillStyle = 'rgba(18, 36, 62, 0.55)';
    for (let x = 0; x < size; x += 128) {
      for (let y = 0; y < size; y += 128) {
        ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.fillStyle = 'rgba(0, 212, 255, 0.35)';
        ctx.fillRect(x + 8, y + 8, 8, 2);
        ctx.fillRect(x + 8, y + 8, 2, 8);
        ctx.fillStyle = 'rgba(18, 36, 62, 0.55)';
      }
    }

    // Micro grain
    for (let i = 0; i < 1800; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  } else if (arenaId === 'garden') {
    // Night garden grass + stone stepping pattern
    ctx.fillStyle = '#0d231a';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 4200; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      const bright = Math.random();
      ctx.fillStyle =
        bright > 0.7 ? 'rgba(42, 92, 66, 0.35)' : bright > 0.3 ? 'rgba(18, 52, 36, 0.45)' : 'rgba(6, 18, 12, 0.5)';
      ctx.fillRect(gx, gy, 2 + Math.random() * 2, 3 + Math.random() * 3);
    }

    // Subtle AR tracking grid overlay so spatial depth stays readable
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= size; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else {
    // Open industrial sector: weathered concrete + hazard stripes accent
    ctx.fillStyle = '#181826';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#202033';
    ctx.fillRect(4, 4, 248, 248);
    ctx.fillRect(260, 260, 248, 248);

    ctx.strokeStyle = 'rgba(255, 46, 84, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    for (let i = 0; i < 2800; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(gx, gy, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createArmorStripeTexture(accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1b2434';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 210, size, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(16, 16, size - 32, 4);
  ctx.fillRect(16, 120, size - 32, 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
