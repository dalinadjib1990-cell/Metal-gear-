import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { WEAPONS } from '../data/gameData';
import { WeaponId } from '../types/game';
import { createGlowSpriteTexture } from './textures';
import type { WeaponViewBundle } from './models';

export interface WeaponPlacementSpec {
  /** Y rotation (radians) so the weapon barrel points down -Z (camera forward). */
  rotY: number;
  /** Target length (meters) along the barrel axis in FPS view. */
  fpsLength: number;
  /** Offset relative to weaponPivot in FPS camera space. */
  fpsOffset: [number, number, number];
  /** Vertical offset ratio from bbox center to barrel bore for muzzle flash & bolt origin. */
  muzzleHeightRatio: number;
  /** Muzzle flash sprite scale. */
  flashScale: number;
  /** Local-space weapon light color accent. */
  muzzleColorHex: number;
}

/**
 * Verified from fps-weapons-pack-v1.0.0 binary vertex bounds and preview renders:
 *  - laser, shotgun, ion, plasma, tesla (electric), rocket: barrel faces -X -> rotY = -PI/2 aims down -Z
 *  - boss: stock faces -X, giant emerald cannon muzzle faces +X -> rotY = +PI/2 aims down -Z
 */
export const WEAPON_PLACEMENTS: Record<WeaponId, WeaponPlacementSpec> = {
  laser: {
    rotY: -Math.PI / 2,
    fpsLength: 0.78,
    fpsOffset: [0, -0.01, -0.04],
    muzzleHeightRatio: 0.22,
    flashScale: 0.34,
    muzzleColorHex: 0xff4d6d,
  },
  shotgun: {
    rotY: -Math.PI / 2,
    fpsLength: 0.76,
    fpsOffset: [0.01, -0.01, -0.02],
    muzzleHeightRatio: 0.24,
    flashScale: 0.56,
    muzzleColorHex: 0xffcc44,
  },
  ion: {
    rotY: -Math.PI / 2,
    fpsLength: 0.78,
    fpsOffset: [0.01, -0.02, -0.02],
    muzzleHeightRatio: 0.16,
    flashScale: 0.42,
    muzzleColorHex: 0xa855f7,
  },
  plasma: {
    rotY: -Math.PI / 2,
    fpsLength: 0.82,
    fpsOffset: [0.01, -0.02, -0.02],
    muzzleHeightRatio: 0.16,
    flashScale: 0.55,
    muzzleColorHex: 0x00d4ff,
  },
  electric: {
    rotY: -Math.PI / 2,
    fpsLength: 0.8,
    fpsOffset: [0.01, -0.02, -0.02],
    muzzleHeightRatio: 0.16,
    flashScale: 0.46,
    muzzleColorHex: 0x7dd3fc,
  },
  rocket: {
    rotY: -Math.PI / 2,
    fpsLength: 0.9,
    fpsOffset: [0.02, 0.0, -0.03],
    muzzleHeightRatio: 0.12,
    flashScale: 0.72,
    muzzleColorHex: 0xff7a2f,
  },
  boss: {
    rotY: Math.PI / 2,
    fpsLength: 0.88,
    fpsOffset: [0.02, -0.03, -0.06],
    muzzleHeightRatio: 0.04,
    flashScale: 0.82,
    muzzleColorHex: 0x22c55e,
  },
};

interface CachedTemplate {
  model: THREE.Group;
  muzzleLocal: THREE.Vector3;
  size: THREE.Vector3;
}

interface RendererLoaderState {
  ktx2: KTX2Loader;
  gltf: GLTFLoader;
  cache: Map<WeaponId, Promise<CachedTemplate>>;
  glowTex: THREE.CanvasTexture;
}

const loaderByRenderer = new WeakMap<THREE.WebGLRenderer, RendererLoaderState>();

function getRendererLoaderState(renderer: THREE.WebGLRenderer): RendererLoaderState {
  let state = loaderByRenderer.get(renderer);
  if (!state) {
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath('/basis/');
    ktx2.detectSupport(renderer);

    const gltf = new GLTFLoader();
    gltf.setKTX2Loader(ktx2);

    state = {
      ktx2,
      gltf,
      cache: new Map<WeaponId, Promise<CachedTemplate>>(),
      glowTex: createGlowSpriteTexture(),
    };
    loaderByRenderer.set(renderer, state);
  }
  return state;
}

function loadWeaponTemplate(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<CachedTemplate> {
  const state = getRendererLoaderState(renderer);
  const existing = state.cache.get(weaponId);
  if (existing) return existing;

  const cfg = WEAPONS[weaponId];
  const spec = WEAPON_PLACEMENTS[weaponId];

  const promise = new Promise<CachedTemplate>((resolve, reject) => {
    state.gltf.load(
      cfg.glbUrl,
      (gltf) => {
        const raw = gltf.scene;
        const maxAniso = renderer.capabilities.getMaxAnisotropy();

        raw.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return;
          const mesh = child as THREE.Mesh;
          const geo = mesh.geometry;
          // Pack metadata declares normal_attribute: false — compute smooth normals for PBR shading!
          if (!geo.attributes.normal) {
            geo.computeVertexNormals();
          }

          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of materials) {
            const std = mat as THREE.MeshStandardMaterial;
            if (!std) continue;
            std.envMapIntensity = 1.3;
            std.side = THREE.FrontSide;
            if (std.map) {
              std.map.colorSpace = THREE.SRGBColorSpace;
              std.map.anisotropy = maxAniso;
            }
            if (std.roughnessMap) {
              std.roughnessMap.anisotropy = maxAniso;
            }
            if (std.metalnessMap) {
              std.metalnessMap.anisotropy = maxAniso;
            }
            std.needsUpdate = true;
          }

          mesh.castShadow = false;
          mesh.receiveShadow = false;
        });

        // Wrap and rotate so barrel faces straight down -Z
        const rotated = new THREE.Group();
        raw.rotation.y = spec.rotY;
        rotated.add(raw);
        rotated.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(rotated);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        // Center mesh at origin
        raw.position.sub(center);
        rotated.updateMatrixWorld(true);

        // Compute normalized muzzle local position before scaling
        const muzzleLocal = new THREE.Vector3(
          0,
          size.y * spec.muzzleHeightRatio,
          -size.z * 0.5 - 0.05,
        );

        resolve({ model: rotated, muzzleLocal, size });
      },
      undefined,
      (err) => {
        console.error(`[WeaponLoader] Failed to load ${weaponId} (${cfg.glbUrl}):`, err);
        state.cache.delete(weaponId);
        reject(err);
      },
    );
  });

  state.cache.set(weaponId, promise);
  return promise;
}

/**
 * Loads a real GLB weapon configured for First-Person View (barrel facing -Z),
 * complete with muzzle flash sprite and dynamic muzzle light.
 */
export async function loadFpsWeaponBundle(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<WeaponViewBundle> {
  const tpl = await loadWeaponTemplate(renderer, weaponId);
  const spec = WEAPON_PLACEMENTS[weaponId];
  const state = getRendererLoaderState(renderer);

  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const scale = spec.fpsLength / longest;

  const group = new THREE.Group();
  const modelClone = tpl.model.clone(true);
  modelClone.scale.setScalar(scale);
  modelClone.position.set(spec.fpsOffset[0], spec.fpsOffset[1], spec.fpsOffset[2]);
  group.add(modelClone);

  const muzzleLocal = tpl.muzzleLocal
    .clone()
    .multiplyScalar(scale)
    .add(new THREE.Vector3(spec.fpsOffset[0], spec.fpsOffset[1], spec.fpsOffset[2]));

  const flashMat = new THREE.SpriteMaterial({
    map: state.glowTex,
    color: spec.muzzleColorHex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.scale.setScalar(spec.flashScale);
  flashSprite.position.copy(muzzleLocal);
  flashSprite.visible = false;

  const muzzleLight = new THREE.PointLight(spec.muzzleColorHex, 0, 10);
  muzzleLight.position.copy(muzzleLocal);

  // Accent material proxy (kept for WeaponViewBundle compatibility)
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.muzzleColorHex,
    emissive: spec.muzzleColorHex,
    emissiveIntensity: 0.85,
  });

  group.add(flashSprite, muzzleLight);
  return {
    group,
    muzzleLocal,
    flashSprite,
    muzzleLight,
    accentMat,
  };
}

/**
 * Loads a real GLB weapon scaled nicely for the 3D rotating showcase turntable in the Arabic Shop.
 */
export async function loadShopPreviewModel(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<{ group: THREE.Group; radius: number }> {
  const tpl = await loadWeaponTemplate(renderer, weaponId);
  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const targetSize = 2.35;
  const scale = targetSize / longest;

  const group = new THREE.Group();
  const clone = tpl.model.clone(true);
  clone.scale.setScalar(scale);
  // Orient horizontally along X axis so side silhouette reads immediately in the showcase
  clone.rotation.y = Math.PI / 2;
  group.add(clone);

  return { group, radius: targetSize * 0.52 };
}

export function disposeWeaponLoader(renderer: THREE.WebGLRenderer): void {
  const state = loaderByRenderer.get(renderer);
  if (!state) return;
  state.ktx2.dispose();
  state.glowTex.dispose();
  state.cache.clear();
  loaderByRenderer.delete(renderer);
}
