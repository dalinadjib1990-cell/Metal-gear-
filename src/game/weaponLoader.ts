import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { WEAPONS } from '../data/gameData';
import type { WeaponId } from '../types/game';
import type { WeaponViewBundle } from './models';
import { createGlowSpriteTexture } from './textures';

interface CachedSciFiTemplate {
  model: THREE.Group;
  muzzleLocal: THREE.Vector3;
  size: THREE.Vector3;
}

interface SciFiLoaderState {
  gltfLoader: GLTFLoader;
  ktx2Loader: KTX2Loader;
  cache: Map<WeaponId, Promise<CachedSciFiTemplate>>;
  glowTex: THREE.CanvasTexture;
}

const loaderByRenderer = new WeakMap<THREE.WebGLRenderer, SciFiLoaderState>();

const FPS_CONFIG: Record<
  WeaponId,
  { length: number; offset: [number, number, number]; muzzleY: number; flashScale: number; rotY: number }
> = {
  laser: { length: 0.78, offset: [0.0, -0.02, -0.02], muzzleY: 0.14, flashScale: 0.34, rotY: -Math.PI / 2 },
  shotgun: { length: 0.82, offset: [0.0, -0.02, -0.03], muzzleY: 0.14, flashScale: 0.5, rotY: -Math.PI / 2 },
  ion: { length: 0.88, offset: [0.0, -0.02, -0.02], muzzleY: 0.16, flashScale: 0.42, rotY: -Math.PI / 2 },
  plasma: { length: 0.86, offset: [0.0, -0.02, -0.02], muzzleY: 0.12, flashScale: 0.52, rotY: -Math.PI / 2 },
  electric: { length: 0.84, offset: [0.0, -0.02, -0.02], muzzleY: 0.14, flashScale: 0.46, rotY: -Math.PI / 2 },
  rocket: { length: 0.96, offset: [0.02, -0.01, -0.04], muzzleY: 0.12, flashScale: 0.62, rotY: -Math.PI / 2 },
  boss: { length: 0.98, offset: [0.02, -0.02, -0.04], muzzleY: 0.12, flashScale: 0.64, rotY: Math.PI / 2 },
};

function getState(renderer: THREE.WebGLRenderer): SciFiLoaderState {
  let state = loaderByRenderer.get(renderer);
  if (!state) {
    const ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('/basis/');
    ktx2Loader.detectSupport(renderer);

    const gltfLoader = new GLTFLoader();
    gltfLoader.setKTX2Loader(ktx2Loader);

    state = {
      gltfLoader,
      ktx2Loader,
      cache: new Map<WeaponId, Promise<CachedSciFiTemplate>>(),
      glowTex: createGlowSpriteTexture(),
    };
    loaderByRenderer.set(renderer, state);
  }
  return state;
}

function loadWeaponTemplate(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<CachedSciFiTemplate> {
  const state = getState(renderer);
  const existing = state.cache.get(weaponId);
  if (existing) return existing;

  const cfg = WEAPONS[weaponId];
  const fpsCfg = FPS_CONFIG[weaponId];

  const promise = new Promise<CachedSciFiTemplate>((resolve, reject) => {
    state.gltfLoader.load(
      cfg.glbUrl,
      (gltf) => {
        const raw = gltf.scene;
        raw.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return;
          const mesh = child as THREE.Mesh;
          if (!mesh.geometry.attributes.normal) {
            mesh.geometry.computeVertexNormals();
          }
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && 'envMapIntensity' in m) {
              (m as THREE.MeshStandardMaterial).envMapIntensity = 1.25;
            }
          });
        });

        // Orient barrel straight down -Z (camera forward); boss.glb faces +X, others -X
        const rotated = new THREE.Group();
        raw.rotation.y = fpsCfg.rotY;
        rotated.add(raw);
        rotated.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(rotated);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        raw.position.sub(center);
        rotated.updateMatrixWorld(true);

        const muzzleLocal = new THREE.Vector3(0, size.y * fpsCfg.muzzleY, -size.z * 0.5 - 0.04);
        resolve({ model: rotated, muzzleLocal, size });
      },
      undefined,
      (err) => {
        console.error(`[WeaponLoader] Failed to load GLB for ${weaponId}:`, err);
        state.cache.delete(weaponId);
        reject(err);
      },
    );
  });

  state.cache.set(weaponId, promise);
  return promise;
}

export async function loadFpsWeaponBundle(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<WeaponViewBundle> {
  const cfg = WEAPONS[weaponId];
  const fpsCfg = FPS_CONFIG[weaponId];
  const tpl = await loadWeaponTemplate(renderer, weaponId);
  const state = getState(renderer);

  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const scale = fpsCfg.length / longest;

  const group = new THREE.Group();
  const clone = tpl.model.clone(true);
  clone.scale.setScalar(scale);
  clone.position.set(fpsCfg.offset[0], fpsCfg.offset[1], fpsCfg.offset[2]);
  group.add(clone);

  const muzzleLocal = tpl.muzzleLocal
    .clone()
    .multiplyScalar(scale)
    .add(new THREE.Vector3(fpsCfg.offset[0], fpsCfg.offset[1], fpsCfg.offset[2]));

  const flashMat = new THREE.SpriteMaterial({
    map: state.glowTex,
    color: cfg.colorHex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.scale.setScalar(fpsCfg.flashScale);
  flashSprite.position.copy(muzzleLocal);
  flashSprite.visible = false;

  const muzzleLight = new THREE.PointLight(cfg.colorHex, 0, 10);
  muzzleLight.position.copy(muzzleLocal);

  const accentMat = new THREE.MeshStandardMaterial({
    color: cfg.colorHex,
    emissive: cfg.colorHex,
    emissiveIntensity: 0.6,
    metalness: 0.65,
    roughness: 0.28,
  });

  group.add(flashSprite, muzzleLight);
  return { group, muzzleLocal, flashSprite, muzzleLight, accentMat };
}

export async function loadShopWeaponModel(
  renderer: THREE.WebGLRenderer,
  weaponId: WeaponId,
): Promise<{ group: THREE.Group; radius: number }> {
  const tpl = await loadWeaponTemplate(renderer, weaponId);
  const longest = Math.max(tpl.size.x, tpl.size.y, tpl.size.z, 0.001);
  const targetSize = 2.4;
  const scale = targetSize / longest;

  const group = new THREE.Group();
  const clone = tpl.model.clone(true);
  clone.scale.setScalar(scale);
  clone.rotation.y = Math.PI / 2;
  group.add(clone);

  return { group, radius: targetSize * 0.52 };
}

export function disposeWeaponLoader(renderer: THREE.WebGLRenderer): void {
  const state = loaderByRenderer.get(renderer);
  if (!state) return;
  state.glowTex.dispose();
  state.ktx2Loader.dispose();
  state.cache.clear();
  loaderByRenderer.delete(renderer);
}
