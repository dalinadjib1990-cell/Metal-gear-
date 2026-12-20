import * as THREE from 'three';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { getRealisticWeapon } from '../data/realisticWeapons';
import type { WeaponViewBundle } from './models';
import { createGlowSpriteTexture } from './textures';

interface CachedRealisticTemplate {
  model: THREE.Group;
  muzzleLocal: THREE.Vector3;
  size: THREE.Vector3;
}

interface RealisticLoaderState {
  cache: Map<string, Promise<CachedRealisticTemplate>>;
  glowTex: THREE.CanvasTexture;
}

const loaderByRenderer = new WeakMap<THREE.WebGLRenderer, RealisticLoaderState>();

function getState(renderer: THREE.WebGLRenderer): RealisticLoaderState {
  let state = loaderByRenderer.get(renderer);
  if (!state) {
    state = {
      cache: new Map<string, Promise<CachedRealisticTemplate>>(),
      glowTex: createGlowSpriteTexture(),
    };
    loaderByRenderer.set(renderer, state);
  }
  return state;
}

/**
 * Converts Blender-exported MTL MeshPhongMaterial into physically-based MeshStandardMaterial
 * tuned for RoomEnvironment studio lighting (lifting ultra-dark linear Kd values so metals,
 * polymers, and walnut wood read crisply in FPS and Armory views).
 */
function upgradeMtlMaterial(mat: THREE.Material): THREE.MeshStandardMaterial {
  const name = (mat.name || '').toLowerCase();
  const baseColor =
    (mat as THREE.MeshPhongMaterial).color?.clone() ?? new THREE.Color(0x4a4f55);

  if (name.includes('glass')) {
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: 0x3b6e8c,
      metalness: 0.15,
      roughness: 0.08,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.78,
    });
  }

  if (name.includes('lightmetal') || name.includes('chrome')) {
    baseColor.setHex(0xadb5bd);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.5,
    });
  }

  if (name.includes('darkmetal')) {
    baseColor.setHex(0x3a4048);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.88,
      roughness: 0.34,
      envMapIntensity: 1.4,
    });
  }

  if (name.includes('metal')) {
    baseColor.setHex(0x636b76);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.9,
      roughness: 0.28,
      envMapIntensity: 1.45,
    });
  }

  if (name.includes('darkwood')) {
    baseColor.setHex(0x5b3a24);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.06,
      roughness: 0.68,
      envMapIntensity: 0.85,
    });
  }

  if (name.includes('wood')) {
    baseColor.setHex(0x875835);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.06,
      roughness: 0.64,
      envMapIntensity: 0.9,
    });
  }

  if (name.includes('green')) {
    baseColor.setHex(0x4f5d3e);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.14,
      roughness: 0.62,
      envMapIntensity: 0.95,
    });
  }

  if (name.includes('grey')) {
    baseColor.setHex(0x6c757d);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.65,
      roughness: 0.42,
      envMapIntensity: 1.25,
    });
  }

  if (name.includes('black')) {
    baseColor.setHex(0x252a31);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.24,
      roughness: 0.66,
      envMapIntensity: 1.0,
    });
  }

  // Lift very dark generic MTL linear colors (Main / MainDark / MainLight) cleanly
  if (name.includes('maindark')) {
    baseColor.setHex(0x363b42);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.72,
      roughness: 0.38,
      envMapIntensity: 1.35,
    });
  }
  if (name.includes('mainlight')) {
    baseColor.setHex(0x9a8f7b);
    return new THREE.MeshStandardMaterial({
      name: mat.name,
      color: baseColor,
      metalness: 0.35,
      roughness: 0.48,
      envMapIntensity: 1.15,
    });
  }

  const lum = 0.2126 * baseColor.r + 0.7152 * baseColor.g + 0.0722 * baseColor.b;
  if (lum < 0.08) {
    baseColor.setRGB(
      Math.min(1, baseColor.r * 5.2 + 0.1),
      Math.min(1, baseColor.g * 5.2 + 0.1),
      Math.min(1, baseColor.b * 5.2 + 0.1),
    );
  }
  return new THREE.MeshStandardMaterial({
    name: mat.name,
    color: baseColor,
    metalness: 0.55,
    roughness: 0.44,
    envMapIntensity: 1.2,
  });
}

function loadRealisticTemplate(
  renderer: THREE.WebGLRenderer,
  weaponId: string,
): Promise<CachedRealisticTemplate> {
  const state = getState(renderer);
  const cached = state.cache.get(weaponId);
  if (cached) return cached;

  const cfg = getRealisticWeapon(weaponId);

  const promise = new Promise<CachedRealisticTemplate>((resolve, reject) => {
    const mtlLoader = new MTLLoader();
    mtlLoader.setPath('/models/realistic/');
    mtlLoader.load(
      `${cfg.id}.mtl`,
      (materials) => {
        materials.preload();
        const objLoader = new OBJLoader();
        objLoader.setMaterials(materials);
        objLoader.setPath('/models/realistic/');
        objLoader.load(
          `${cfg.id}.obj`,
          (obj) => {
            const matUpgradeCache = new Map<string, THREE.MeshStandardMaterial>();
            obj.traverse((child) => {
              if (!(child as THREE.Mesh).isMesh) return;
              const mesh = child as THREE.Mesh;
              if (!mesh.geometry.attributes.normal) {
                mesh.geometry.computeVertexNormals();
              }
              const convert = (m: THREE.Material) => {
                const key = m.name || m.uuid;
                let std = matUpgradeCache.get(key);
                if (!std) {
                  std = upgradeMtlMaterial(m);
                  matUpgradeCache.set(key, std);
                }
                return std;
              };
              mesh.material = Array.isArray(mesh.material)
                ? mesh.material.map(convert)
                : convert(mesh.material);
              mesh.castShadow = false;
              mesh.receiveShadow = false;
            });

            // All 40 Quaternius OBJ files face +X -> rotate +PI/2 around Y so barrel points down -Z!
            const rotated = new THREE.Group();
            obj.rotation.y = Math.PI / 2;
            rotated.add(obj);
            rotated.updateMatrixWorld(true);

            const box = new THREE.Box3().setFromObject(rotated);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            obj.position.sub(center);
            rotated.updateMatrixWorld(true);

            const muzzleLocal = new THREE.Vector3(
              0,
              size.y * cfg.muzzleHeightRatio,
              -size.z * 0.5 - 0.04,
            );

            resolve({ model: rotated, muzzleLocal, size });
          },
          undefined,
          (err) => {
            console.error(`[RealisticWeaponLoader] OBJ failed for ${cfg.id}:`, err);
            state.cache.delete(weaponId);
            reject(err);
          },
        );
      },
      undefined,
      (err) => {
        console.error(`[RealisticWeaponLoader] MTL failed for ${cfg.id}:`, err);
        state.cache.delete(weaponId);
        reject(err);
      },
    );
  });

  state.cache.set(weaponId, promise);
  return promise;
}

/**
 * Loads a real OBJ+MTL firearm configured for First-Person View (barrel facing -Z),
 * with warm brass powder flash sprite and dynamic muzzle light.
 */
export async function loadRealisticFpsBundle(
  renderer: THREE.WebGLRenderer,
  weaponId: string,
): Promise<WeaponViewBundle> {
  const cfg = getRealisticWeapon(weaponId);
  const tpl = await loadRealisticTemplate(renderer, cfg.id);
  const state = getState(renderer);

  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const scale = cfg.fpsLength / longest;

  const group = new THREE.Group();
  const clone = tpl.model.clone(true);
  clone.scale.setScalar(scale);
  clone.position.set(cfg.fpsOffset[0], cfg.fpsOffset[1], cfg.fpsOffset[2]);
  group.add(clone);

  const muzzleLocal = tpl.muzzleLocal
    .clone()
    .multiplyScalar(scale)
    .add(new THREE.Vector3(cfg.fpsOffset[0], cfg.fpsOffset[1], cfg.fpsOffset[2]));

  // Warm realistic gunpowder muzzle flash
  const flashMat = new THREE.SpriteMaterial({
    map: state.glowTex,
    color: 0xffb964,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.scale.setScalar(cfg.flashScale);
  flashSprite.position.copy(muzzleLocal);
  flashSprite.visible = false;

  const muzzleLight = new THREE.PointLight(0xffb55a, 0, 10);
  muzzleLight.position.copy(muzzleLocal);

  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.colorHex,
    metalness: 0.7,
    roughness: 0.35,
  });

  group.add(flashSprite, muzzleLight);
  return { group, muzzleLocal, flashSprite, muzzleLight, accentMat };
}

/**
 * Loads a real OBJ+MTL firearm scaled for the interactive rotating/zoomable Realistic Armory showcase.
 */
export async function loadRealisticShopModel(
  renderer: THREE.WebGLRenderer,
  weaponId: string,
): Promise<{ group: THREE.Group; radius: number }> {
  const tpl = await loadRealisticTemplate(renderer, weaponId);
  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const targetSize = 2.45;
  const scale = targetSize / longest;

  const group = new THREE.Group();
  const clone = tpl.model.clone(true);
  clone.scale.setScalar(scale);
  // Orient side silhouette horizontally along X axis for instant recognition
  clone.rotation.y = Math.PI / 2;
  group.add(clone);

  return { group, radius: targetSize * 0.52 };
}

export function disposeRealisticWeaponLoader(renderer: THREE.WebGLRenderer): void {
  const state = loaderByRenderer.get(renderer);
  if (!state) return;
  state.glowTex.dispose();
  state.cache.clear();
  loaderByRenderer.delete(renderer);
}
