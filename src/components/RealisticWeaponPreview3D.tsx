import { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getRealisticWeapon } from '../data/realisticWeapons';
import { disposeRealisticWeaponLoader, loadRealisticShopModel } from '../game/realisticWeaponLoader';

interface RealisticWeaponPreview3DProps {
  weaponId: string;
}

const MIN_ZOOM = 1.9;
const MAX_ZOOM = 5.6;
const DEFAULT_ZOOM = 3.55;

export function RealisticWeaponPreview3D({ weaponId }: RealisticWeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const holderRef = useRef<THREE.Group | null>(null);
  const rimRef = useRef<THREE.DirectionalLight | null>(null);
  const reqIdRef = useRef(0);

  const stateRef = useRef({
    rotY: 0.35,
    rotX: 0.08,
    zoom: DEFAULT_ZOOM,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoRotate: true,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const applyZoom = (next: number) => {
    stateRef.current.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
  };

  const resetView = () => {
    stateRef.current.rotY = 0.35;
    stateRef.current.rotX = 0.08;
    stateRef.current.zoom = DEFAULT_ZOOM;
    stateRef.current.autoRotate = true;
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const w = host.clientWidth || 440;
    const h = host.clientHeight || 260;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 45);
    camera.position.set(0, 0.32, DEFAULT_ZOOM);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // Warm military tungsten studio lighting
    const hemi = new THREE.HemisphereLight(0xe5e0d4, 0x262e23, 1.05);
    const key = new THREE.DirectionalLight(0xfff1dc, 2.35);
    key.position.set(3.8, 4.6, 3.6);
    const fill = new THREE.DirectionalLight(0x9fb0a0, 0.9);
    fill.position.set(-3.2, 1.8, 2.5);
    const rim = new THREE.DirectionalLight(0xd4a359, 1.65);
    rim.position.set(-3.6, 2.4, -3.5);
    rimRef.current = rim;
    scene.add(hemi, key, fill, rim);

    // Tactical contact shadow disc + brass rangefinder ring
    const discGeo = new THREE.CircleGeometry(1.35, 48);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x050705,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.82;

    const ringGeo = new THREE.RingGeometry(1.16, 1.2, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd4a359,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.81;

    scene.add(disc, ring);

    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftware = /SwiftShader|llvmpipe|softpipe|Software/i.test(gpu);

    let disposed = false;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const s = stateRef.current;
      if (!s.dragging && s.autoRotate) {
        s.rotY += dt * 0.42;
      }
      holder.rotation.y = s.rotY;
      holder.rotation.x = s.rotX;
      holder.position.y = Math.sin(now * 0.0018) * 0.025;

      camera.position.z += (s.zoom - camera.position.z) * Math.min(1, dt * 10);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      if (isSoftware) {
        raf = window.setTimeout(() => {
          if (!disposed) requestAnimationFrame(tick);
        }, 70) as unknown as number;
      } else {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      const nw = host.clientWidth || 440;
      const nh = host.clientHeight || 260;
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
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      disposeRealisticWeaponLoader(renderer);
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      cameraRef.current = null;
      holderRef.current = null;
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    const holder = holderRef.current;
    if (!renderer || !holder) return;

    const myReq = ++reqIdRef.current;
    setLoading(true);
    setError(false);

    const cfg = getRealisticWeapon(weaponId);
    if (rimRef.current) {
      rimRef.current.color.setHex(cfg.colorHex);
    }

    loadRealisticShopModel(renderer, cfg.id)
      .then(({ group }) => {
        if (myReq !== reqIdRef.current || !holderRef.current) return;
        while (holder.children.length > 0) {
          holder.remove(holder.children[0]);
        }
        holder.add(group);
        stateRef.current.rotY = 0.35;
        stateRef.current.rotX = 0.08;
        stateRef.current.zoom = DEFAULT_ZOOM;
        setLoading(false);
      })
      .catch(() => {
        if (myReq !== reqIdRef.current) return;
        setLoading(false);
        setError(true);
      });
  }, [weaponId]);

  const cfg = getRealisticWeapon(weaponId);

  return (
    <div
      className="relative w-full h-56 sm:h-64 border border-[#d4a359]/30 overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #232b22 0%, #121713 62%, #0b0f0c 100%)',
      }}
    >
      {/* Subtle tactical corner reticles */}
      <div className="pointer-events-none absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-[#d4a359]/55" />
      <div className="pointer-events-none absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-[#d4a359]/55" />
      <div className="pointer-events-none absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-[#d4a359]/55" />
      <div className="pointer-events-none absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-[#d4a359]/55" />

      <div
        ref={hostRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onWheel={(e) => {
          e.preventDefault();
          applyZoom(stateRef.current.zoom + e.deltaY * 0.003);
        }}
        onPointerDown={(e) => {
          stateRef.current.dragging = true;
          stateRef.current.autoRotate = false;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!stateRef.current.dragging) return;
          const dx = e.clientX - stateRef.current.lastX;
          const dy = e.clientY - stateRef.current.lastY;
          stateRef.current.lastX = e.clientX;
          stateRef.current.lastY = e.clientY;
          stateRef.current.rotY += dx * 0.011;
          stateRef.current.rotX = Math.max(-0.7, Math.min(0.7, stateRef.current.rotX + dy * 0.008));
        }}
        onPointerUp={(e) => {
          stateRef.current.dragging = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          stateRef.current.dragging = false;
        }}
      />

      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0d120e]/80">
          <div className="text-xs font-semibold text-[#d4a359]">جاري تحميل نموذج OBJ + MTL...</div>
        </div>
      )}

      {error && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0d120e]/90 text-center p-4">
          <div className="text-xs font-bold text-rose-300">تعذر تحميل النموذج ثلاثي الأبعاد</div>
          <div className="text-[10px] text-slate-400 mt-1 font-mono-num">{cfg.objUrl}</div>
        </div>
      )}

      {/* Top-left weapon code badge */}
      <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2 text-[10px] font-mono-num text-[#d4a359]/90 uppercase tracking-wider">
        <span>{cfg.id}</span>
        <span className="text-stone-500">·</span>
        <span>OBJ/MTL</span>
      </div>

      {/* Interactive Zoom / Reset Toolbar */}
      <div className="absolute bottom-2.5 left-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => applyZoom(stateRef.current.zoom - 0.55)}
          aria-label="تكبير"
          title="تكبير"
          className="p-1.5 bg-[#141b15]/90 border border-[#d4a359]/40 text-[#e8d5b0] hover:bg-[#232f24] cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => applyZoom(stateRef.current.zoom + 0.55)}
          aria-label="تصغير"
          title="تصغير"
          className="p-1.5 bg-[#141b15]/90 border border-[#d4a359]/40 text-[#e8d5b0] hover:bg-[#232f24] cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="إعادة ضبط الزاوية"
          title="إعادة ضبط الزاوية"
          className="px-2 py-1 bg-[#141b15]/90 border border-[#d4a359]/40 text-[10px] font-semibold text-[#e8d5b0] hover:bg-[#232f24] cursor-pointer flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>إعادة</span>
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] text-stone-400">
        اسحب للتدوير · عجلة الفأرة للتقريب
      </div>
    </div>
  );
}
