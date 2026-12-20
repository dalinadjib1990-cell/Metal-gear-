import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPONS } from '../data/gameData';
import { createContactShadowTexture } from '../game/textures';
import { disposeWeaponLoader, loadShopPreviewModel } from '../game/weaponLoader';
import { WeaponId } from '../types/game';

interface WeaponPreview3DProps {
  weaponId: WeaponId;
}

/**
 * Single reusable WebGL turntable preview rendering the actual GLB/KTX2 weapon model.
 * Uses RoomEnvironment PBR lighting, drag-to-orbit inspection, and software-WebGL pacing.
 */
export function WeaponPreview3D({ weaponId }: WeaponPreview3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const turntableRef = useRef<THREE.Group | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number; rotY: number; rotX: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
    rotY: 0.45,
    rotX: 0.14,
  });
  const activeWidRef = useRef<WeaponId>(weaponId);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize single WebGLRenderer once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth || 360, mount.clientHeight || 260);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      36,
      (mount.clientWidth || 360) / (mount.clientHeight || 260),
      0.1,
      20,
    );
    camera.position.set(0, 0.35, 3.65);
    camera.lookAt(0, 0, 0);

    // 3-point studio rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0b1220, 1.0);
    const key = new THREE.DirectionalLight(0xfff4e6, 2.4);
    key.position.set(3.5, 4.5, 4.0);
    const rim = new THREE.DirectionalLight(WEAPONS[activeWidRef.current].colorHex, 2.0);
    rim.position.set(-4.0, 2.2, -3.0);
    scene.add(hemi, key, rim);
    rimLightRef.current = rim;

    // Grounded contact shadow disc beneath floating turntable
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.0, 1.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.82;
    scene.add(shadowPlane);

    // Subtle circular pedestal ring
    const ringGeo = new THREE.RingGeometry(1.18, 1.24, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00d4ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.81;
    scene.add(ring);

    const turntable = new THREE.Group();
    scene.add(turntable);
    turntableRef.current = turntable;

    const handleResize = () => {
      if (!mount || !rendererRef.current) return;
      const w = mount.clientWidth || 360;
      const h = mount.clientHeight || 260;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 80);
        }
      };
      rafId = window.setTimeout(poll, 5);
    };

    const tick = (now = performance.now()) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!dragRef.current.active) {
        dragRef.current.rotY += dt * 0.58;
      }
      turntable.rotation.y = THREE.MathUtils.damp(turntable.rotation.y, dragRef.current.rotY, 9, dt);
      turntable.rotation.x = THREE.MathUtils.damp(turntable.rotation.x, dragRef.current.rotX, 9, dt);
      turntable.position.y = Math.sin(now * 0.0022) * 0.05;

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(() => tick(performance.now()));
      else rafId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      window.removeEventListener('resize', handleResize);
      disposeWeaponLoader(renderer);
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Swap real GLB model whenever selected weapon changes
  useEffect(() => {
    activeWidRef.current = weaponId;
    const renderer = rendererRef.current;
    const turntable = turntableRef.current;
    if (!renderer || !turntable) return;

    if (rimLightRef.current) {
      rimLightRef.current.color.setHex(WEAPONS[weaponId].colorHex);
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    // Clear previous weapon from turntable
    while (turntable.children.length > 0) {
      turntable.remove(turntable.children[0]);
    }

    loadShopPreviewModel(renderer, weaponId)
      .then(({ group }) => {
        if (cancelled) return;
        turntable.add(group);
        dragRef.current.rotY = 0.55;
        dragRef.current.rotX = 0.14;
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setErrorMsg(`تعذر تحميل النموذج ثلاثي الأبعاد: ${WEAPONS[weaponId].glbUrl}`);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [weaponId]);

  return (
    <div
      className="relative w-full h-56 sm:h-64 bg-[#070f1d] border border-white/10 overflow-hidden select-none cursor-grab active:cursor-grabbing"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 42%, ${WEAPONS[weaponId].color}22 0%, rgba(7,15,29,0.95) 68%)`,
      }}
      onPointerDown={(e) => {
        dragRef.current.active = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.rotY += dx * 0.012;
        dragRef.current.rotX = THREE.MathUtils.clamp(dragRef.current.rotX + dy * 0.008, -0.55, 0.55);
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    >
      <div ref={mountRef} className="w-full h-full" />

      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#070f1d]/75">
          <div className="text-xs font-semibold text-slate-200">جاري تحميل النموذج ثلاثي الأبعاد...</div>
        </div>
      )}

      {errorMsg && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="pointer-events-none absolute bottom-2 left-2.5 text-[10px] text-slate-400">
        اسحب للتدوير · GLB / KTX2 حقيقي
      </div>
    </div>
  );
}
