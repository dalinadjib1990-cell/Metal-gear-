import * as THREE from 'three';
import { ArenaId } from '../types/game';

export interface FloorPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface ArmorPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createArenaFloorPbr(arenaId: ArenaId, maxAnisotropy: number): FloorPbrSet {
  const size = 512;
  const albedo = document.createElement('canvas');
  const bump = document.createElement('canvas');
  const rough = document.createElement('canvas');
  const emis = document.createElement('canvas');
  albedo.width = bump.width = rough.width = emis.width = size;
  albedo.height = bump.height = rough.height = emis.height = size;

  const ac = albedo.getContext('2d')!;
  const bc = bump.getContext('2d')!;
  const rc = rough.getContext('2d')!;
  const ec = emis.getContext('2d')!;

  // Base neutral fill for bump/rough/emissive
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, size, size);
  rc.fillStyle = '#999999';
  rc.fillRect(0, 0, size, size);
  ec.fillStyle = '#000000';
  ec.fillRect(0, 0, size, size);

  if (arenaId === 'room') {
    // High-detail Sci-Fi brushed titanium plating + recessed diamond grating + glowing cyan seams
    ac.fillStyle = '#141e30';
    ac.fillRect(0, 0, size, size);

    const tile = 128;
    for (let x = 0; x < size; x += tile) {
      for (let y = 0; y < size; y += tile) {
        // Beveled panel inset
        ac.fillStyle = '#1a273d';
        ac.fillRect(x + 6, y + 6, tile - 12, tile - 12);
        bc.fillStyle = '#d0d0d0';
        bc.fillRect(x + 6, y + 6, tile - 12, tile - 12);
        rc.fillStyle = '#686868';
        rc.fillRect(x + 8, y + 8, tile - 16, tile - 16);

        // Recessed diagonal grate in alternate tiles
        if (((x + y) / tile) % 2 === 0) {
          ac.fillStyle = '#0e1726';
          ac.fillRect(x + 22, y + 22, tile - 44, tile - 44);
          bc.fillStyle = '#404040';
          bc.fillRect(x + 22, y + 22, tile - 44, tile - 44);
          rc.fillStyle = '#454545';
          rc.fillRect(x + 22, y + 22, tile - 44, tile - 44);

          ac.strokeStyle = '#243652';
          bc.strokeStyle = '#b0b0b0';
          ac.lineWidth = 2;
          bc.lineWidth = 2;
          for (let g = 28; g < tile - 24; g += 12) {
            ac.beginPath();
            ac.moveTo(x + g, y + 22);
            ac.lineTo(x + g, y + tile - 22);
            ac.stroke();
            bc.beginPath();
            bc.moveTo(x + g, y + 22);
            bc.lineTo(x + g, y + tile - 22);
            bc.stroke();
          }
        } else {
          // Corner rivets
          const rivets = [
            [x + 14, y + 14],
            [x + tile - 14, y + 14],
            [x + 14, y + tile - 14],
            [x + tile - 14, y + tile - 14],
          ];
          rivets.forEach(([rx, ry]) => {
            ac.fillStyle = '#334866';
            ac.beginPath();
            ac.arc(rx, ry, 3, 0, Math.PI * 2);
            ac.fill();
            bc.fillStyle = '#ffffff';
            bc.beginPath();
            bc.arc(rx, ry, 3, 0, Math.PI * 2);
            bc.fill();
          });
        }

        // Recessed dark seam
        ac.strokeStyle = '#070d18';
        ac.lineWidth = 4;
        ac.strokeRect(x, y, tile, tile);
        bc.strokeStyle = '#101010';
        bc.lineWidth = 5;
        bc.strokeRect(x, y, tile, tile);

        // Glowing cyan circuit accents at panel intersections
        ec.fillStyle = '#00d4ff';
        ec.fillRect(x + tile / 2 - 14, y + 1, 28, 3);
        ec.fillRect(x + 1, y + tile / 2 - 14, 3, 28);
        ac.fillStyle = '#00c8f5';
        ac.fillRect(x + tile / 2 - 14, y + 1, 28, 3);
        ac.fillRect(x + 1, y + tile / 2 - 14, 3, 28);
      }
    }

    // Brushed metallic micro scratches
    for (let i = 0; i < 2400; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      ac.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
      ac.fillRect(gx, gy, 4 + Math.random() * 6, 1);
      rc.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      rc.fillRect(gx, gy, 3, 1);
    }
  } else if (arenaId === 'garden') {
    // Stylized wet stone courtyard + lush moss grass seams
    ac.fillStyle = '#132820';
    ac.fillRect(0, 0, size, size);
    rc.fillStyle = '#b5b5b5';
    rc.fillRect(0, 0, size, size);

    for (let i = 0; i < 5200; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      const bright = Math.random();
      ac.fillStyle =
        bright > 0.72 ? '#295742' : bright > 0.35 ? '#183d2d' : '#0b2017';
      ac.fillRect(gx, gy, 2 + Math.random() * 3, 3 + Math.random() * 4);
      bc.fillStyle = bright > 0.5 ? '#c4c4c4' : '#585858';
      bc.fillRect(gx, gy, 2, 3);
    }

    // Subtle hexagonal pathway plates
    const step = 128;
    for (let x = 0; x < size; x += step) {
      for (let y = 0; y < size; y += step) {
        ac.fillStyle = 'rgba(34, 52, 54, 0.78)';
        ac.fillRect(x + 10, y + 10, step - 20, step - 20);
        bc.fillStyle = '#e0e0e0';
        bc.fillRect(x + 10, y + 10, step - 20, step - 20);
        rc.fillStyle = '#626262';
        rc.fillRect(x + 12, y + 12, step - 24, step - 24);
        ec.strokeStyle = 'rgba(0, 212, 255, 0.55)';
        ec.lineWidth = 2;
        ec.strokeRect(x + 10, y + 10, step - 20, step - 20);
      }
    }
  } else {
    // Open industrial sector: weathered concrete slabs, asphalt patches & red/amber hazard lines
    ac.fillStyle = '#20212f';
    ac.fillRect(0, 0, size, size);
    rc.fillStyle = '#a8a8a8';
    rc.fillRect(0, 0, size, size);

    for (let x = 0; x < size; x += 256) {
      for (let y = 0; y < size; y += 256) {
        ac.fillStyle = (x + y) % 512 === 0 ? '#27293b' : '#222434';
        ac.fillRect(x + 4, y + 4, 248, 248);
        bc.fillStyle = '#cfcfcf';
        bc.fillRect(x + 4, y + 4, 248, 248);
        ac.strokeStyle = '#0e0f17';
        ac.lineWidth = 6;
        ac.strokeRect(x, y, 256, 256);
        bc.strokeStyle = '#141414';
        bc.lineWidth = 7;
        bc.strokeRect(x, y, 256, 256);
      }
    }

    // Subtle crimson tactical lane dashes
    ec.fillStyle = 'rgba(255, 46, 84, 0.6)';
    ec.fillRect(0, 252, 90, 6);
    ec.fillRect(256, 252, 90, 6);
    ac.fillStyle = '#b91c3a';
    ac.fillRect(0, 252, 90, 6);
    ac.fillRect(256, 252, 90, 6);

    for (let i = 0; i < 4200; i++) {
      const gx = Math.random() * size;
      const gy = Math.random() * size;
      ac.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.12)';
      ac.fillRect(gx, gy, 2 + Math.random() * 2, 2 + Math.random() * 2);
      bc.fillStyle = Math.random() > 0.5 ? '#b0b0b0' : '#4a4a4a';
      bc.fillRect(gx, gy, 2, 2);
    }
  }

  // Daylight look: strip the neon sci-fi palette down to natural concrete / grass / dirt tones
  ac.globalCompositeOperation = 'saturation';
  ac.fillStyle = '#808080';
  ac.fillRect(0, 0, size, size);
  ac.globalCompositeOperation = 'screen';
  ac.fillStyle = arenaId === 'garden' ? '#5f7d45' : arenaId === 'yard' ? '#938a7c' : '#8f8b82';
  ac.fillRect(0, 0, size, size);
  ac.globalCompositeOperation = 'source-over';
  // no glowing seams
  ec.fillStyle = '#000000';
  ec.fillRect(0, 0, size, size);

  const repeat = 12;
  const map = finalizeTex(albedo, true, repeat, repeat, maxAnisotropy);
  const bumpMap = finalizeTex(bump, false, repeat, repeat, maxAnisotropy);
  const roughnessMap = finalizeTex(rough, false, repeat, repeat, maxAnisotropy);
  const emissiveMap = finalizeTex(emis, true, repeat, repeat, maxAnisotropy);

  return {
    map,
    bumpMap,
    roughnessMap,
    emissiveMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}

export function createArmorPbrSet(baseHex: string, accentHex: string): ArmorPbrSet {
  const size = 256;
  const albedo = document.createElement('canvas');
  const bump = document.createElement('canvas');
  const rough = document.createElement('canvas');
  albedo.width = bump.width = rough.width = size;
  albedo.height = bump.height = rough.height = size;

  const ac = albedo.getContext('2d')!;
  const bc = bump.getContext('2d')!;
  const rc = rough.getContext('2d')!;

  ac.fillStyle = baseHex;
  ac.fillRect(0, 0, size, size);
  bc.fillStyle = '#a0a0a0';
  bc.fillRect(0, 0, size, size);
  rc.fillStyle = '#5a5a5a';
  rc.fillRect(0, 0, size, size);

  // Brushed directional grain
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ac.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
    ac.fillRect(x, y, 16 + Math.random() * 20, 1);
  }

  // Armor panel seam lines + rivets
  ac.strokeStyle = 'rgba(0,0,0,0.45)';
  ac.lineWidth = 3;
  bc.strokeStyle = '#202020';
  bc.lineWidth = 4;
  ac.strokeRect(10, 10, size - 20, size - 20);
  bc.strokeRect(10, 10, size - 20, size - 20);
  ac.beginPath();
  ac.moveTo(10, 128);
  ac.lineTo(size - 10, 128);
  ac.stroke();
  bc.beginPath();
  bc.moveTo(10, 128);
  bc.lineTo(size - 10, 128);
  bc.stroke();

  // Warning / tactical stripe band
  ac.fillStyle = accentHex;
  ac.fillRect(14, 198, size - 28, 12);

  // Wear edges
  rc.strokeStyle = '#d0d0d0';
  rc.lineWidth = 4;
  rc.strokeRect(12, 12, size - 24, size - 24);

  // Panel rivets
  const coords = [
    [22, 22], [234, 22], [22, 118], [234, 118],
    [22, 140], [234, 140], [22, 234], [234, 234],
  ];
  for (const [rx, ry] of coords) {
    ac.fillStyle = 'rgba(255,255,255,0.22)';
    ac.beginPath();
    ac.arc(rx, ry, 3, 0, Math.PI * 2);
    ac.fill();
    bc.fillStyle = '#ffffff';
    bc.beginPath();
    bc.arc(rx, ry, 3, 0, Math.PI * 2);
    bc.fill();
  }

  const map = finalizeTex(albedo, true, 1, 1, 4);
  const bumpMap = finalizeTex(bump, false, 1, 1, 4);
  const roughnessMap = finalizeTex(rough, false, 1, 1, 4);
  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createHazardStripeTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f232e';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#f59e0b';
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 40, size);
    ctx.lineTo(i - 64, size);
    ctx.closePath();
    ctx.fill();
  }
  // Scuffing
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3, 3);
  }
  return finalizeTex(c, true, 3, 1, 4);
}

export function createCrateTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#252f42';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#121824';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);
  ctx.strokeStyle = '#3b4b66';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, size - 48, size - 48);
  // Diagonal brace
  ctx.beginPath();
  ctx.moveTo(28, 28);
  ctx.lineTo(size - 28, size - 28);
  ctx.stroke();
  // Stencil accent bar
  ctx.fillStyle = '#00d4ff';
  ctx.fillRect(36, 42, 48, 8);
  ctx.fillStyle = '#ff2e54';
  ctx.fillRect(92, 42, 16, 8);
  return finalizeTex(c, true, 1, 1, 4);
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
