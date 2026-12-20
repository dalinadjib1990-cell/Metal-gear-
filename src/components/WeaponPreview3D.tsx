import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS } from '../data/gameData';
import { disposeWeaponLoader, loadShopWeaponModel } from '../game/weaponLoader';
import { WeaponId } from '../types/game';

interface WeaponPreview3DProps {
  weaponId: WeaponId;
}

export function WeaponPreview3D({ weaponId }: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rotRef = useRef({ y: 0.45, x: 0.08, dragging: false, lastX: 0, lastY: 0, auto: true });
  const reqIdRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const w = host.clientWidth || 420;
    const h = host.clientHeight || 240;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 0.32, 3.65);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.0);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(3.5, 4.5, 4);
    const rim = new THREE.DirectionalLight(0x00d4ff, 1.4);
    rim.position.set(-4, 2, -3);
    rimLightRef.current = rim;
    scene.add(hemi, key, rim);

    // Subtle glowing pedestal ring
    const ringGeo = new THREE.RingGeometry(1.05, 1.12, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.85;
    scene.add(ring);

    const holder = new THREE.Group();
    scene.add(holder);
    modelHolderRef.current = holder;

    const probe = renderer.getContext();
    const dbg = probe.getExtension('WEBGL_debug_renderer_info');
    const gpuName = dbg ? String(probe.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software/i.test(gpuName);

    let disposed = false;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!rotRef.current.dragging && rotRef.current.auto) {
        rotRef.current.y += dt * 0.55;
      }
      holder.rotation.y = rotRef.current.y;
      holder.rotation.x = rotRef.current.x;
      holder.position.y = Math.sin(now * 0.0022) * 0.04;

      renderer.render(scene, camera);
      if (isSoftware) {
        raf = window.setTimeout(() => {
          if (!disposed) requestAnimationFrame(tick);
        }, 65) as unknown as number;
      } else {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      const nw = host.clientWidth || 420;
      const nh = host.clientHeight || 240;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(host);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(raf);
      ro.disconnect();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      disposeWeaponLoader(renderer);
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      modelHolderRef.current = null;
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    const holder = modelHolderRef.current;
    if (!renderer || !holder) return;

    const myReq = ++reqIdRef.current;
    setLoading(true);
    setLoadFailed(false);

    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(WEAPONS[weaponId].colorHex);
    }

    loadShopWeaponModel(renderer, weaponId)
      .then(({ group }) => {
        if (myReq !== reqIdRef.current || !modelHolderRef.current) return;
        while (holder.children.length > 0) {
          holder.remove(holder.children[0]);
        }
        holder.add(group);
        rotRef.current.y = 0.45;
        rotRef.current.x = 0.08;
        setLoading(false);
      })
      .catch(() => {
        if (myReq !== reqIdRef.current) return;
        setLoading(false);
        setLoadFailed(true);
      });
  }, [weaponId]);

  const w = WEAPONS[weaponId];

  return (
    <div className="relative w-full h-56 sm:h-64 bg-[#050a16] border border-[#00D4FF]/25 overflow-hidden select-none">
      <div
        ref={hostRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={(e) => {
          rotRef.current.dragging = true;
          rotRef.current.auto = false;
          rotRef.current.lastX = e.clientX;
          rotRef.current.lastY = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!rotRef.current.dragging) return;
          const dx = e.clientX - rotRef.current.lastX;
          const dy = e.clientY - rotRef.current.lastY;
          rotRef.current.lastX = e.clientX;
          rotRef.current.lastY = e.clientY;
          rotRef.current.y += dx * 0.011;
          rotRef.current.x = Math.max(-0.65, Math.min(0.65, rotRef.current.x + dy * 0.008));
        }}
        onPointerUp={(e) => {
          rotRef.current.dragging = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          rotRef.current.dragging = false;
        }}
      />

      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#050a16]/75">
          <div className="text-xs font-semibold text-[#00D4FF]">جاري تحميل النموذج ثلاثي الأبعاد...</div>
        </div>
      )}

      {loadFailed && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#050a16]/85 p-3">
          <img src={w.previewUrl} alt={w.nameAr} className="max-h-40 object-contain opacity-90" />
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2 right-2.5 text-[10px] text-slate-400">
        اسحب للتدوير · GLB 3D
      </div>
    </div>
  );
}
