import { CheckCircle2, Download, Layers, Smartphone, TriangleAlert, X } from 'lucide-react';
import { CAMPAIGN_STAGES, ENEMY_CONFIG, WEAPONS } from '../data/gameData';

interface MigrationPlanModalProps {
  webxrSupported: boolean;
  cameraActive: boolean;
  onClose: () => void;
}

export function MigrationPlanModal({
  webxrSupported,
  cameraActive,
  onClose,
}: MigrationPlanModalProps) {
  const handleDownloadManifest = () => {
    const manifest = {
      schemaVersion: '1.0.0',
      targetEngine: 'Unity 2022.3 LTS / Unity 6 + AR Foundation 5+ + ARCore XR Plugin',
      packageId: 'com.laserwars.ar',
      exportedAt: new Date().toISOString(),
      reusableAssets: {
        weapons: WEAPONS,
        enemies: ENEMY_CONFIG,
        campaignStages: CAMPAIGN_STAGES,
      },
      requiredNativeModules: [
        'ARSession + ARSessionOrigin / XROrigin',
        'ARPlaneManager (Horizontal + Vertical surfaces)',
        'ARRaycastManager (Floor anchor placement & Laser hit-test)',
        'AROcclusionManager (Depth API for hiding enemies behind real furniture)',
        'ARCameraManager (Environment lighting estimation)',
        'ARAnchorManager (Prevent enemy sliding or floating)',
      ],
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laser_wars_unity_manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="hud-panel chamfer-btn w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#00D4FF]" />
            <h2 className="text-lg font-bold text-white">تقرير الانتقال التقني إلى Unity AR Foundation / ARCore</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-sm text-slate-200 leading-relaxed">
          {/* Honest current device status */}
          <div className="border border-amber-400/40 bg-amber-950/25 p-3.5 rounded-sm space-y-1">
            <div className="flex items-center gap-2 font-bold text-amber-300">
              <TriangleAlert className="w-4 h-4 shrink-0" />
              <span>الحالة الصريحة لنسخة المتصفح الحالية</span>
            </div>
            <p className="text-xs text-slate-200">
              دعم WebXR ARCore على هذا المتصفح:{' '}
              <strong className={webxrSupported ? 'text-emerald-300' : 'text-rose-300'}>
                {webxrSupported ? 'متاح (immersive-ar)' : 'غير متاح في هذا المتصفح'}
              </strong>{' '}
              · الكاميرا الخلفية:{' '}
              <strong className={cameraActive ? 'text-emerald-300' : 'text-slate-300'}>
                {cameraActive ? 'نشطة حالياً' : 'متوقفة'}
              </strong>
              . WebGL و Three.js وحدهما لا يوفّران تتبع ARCore الكامل ولا إخفاء الأعداء خلف الأثاث الحقيقي (Occlusion). هذه النسخة تعمل كإثبات مفهوم حقيقي بالكاميرا المباشرة + WebXR عندما يدعمه الهاتف.
            </p>
          </div>

          {/* Keep vs Move matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-emerald-500/35 bg-emerald-950/15 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>ما نحتفظ به ونعيد استخدامه</span>
              </div>
              <ul className="text-xs space-y-1.5 list-disc list-inside text-slate-200">
                <li>موازنة الأسلحة الأربعة، التطويرات، والأعداء، ونظام الموجات والمراحل.</li>
                <li>خادم اللعب الجماعي الحقيقي (Node/Express + WebSocket) لإدارة الغرف.</li>
                <li>منطق القتال (الذخيرة، التلقيم، EMP، الدرع، الصحة، الإنجازات).</li>
                <li>قواعد الأصوات والتصاميم البصرية وهوية الواجهة الشفافة.</li>
                <li>خطاف استيراد نماذج GLB/GLTF عند نقل المجسمات النهائية إلى Unity.</li>
              </ul>
            </div>

            <div className="border border-[#FF2E54]/40 bg-rose-950/15 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-300">
                <Smartphone className="w-4 h-4" />
                <span>ما يجب نقله إلى Unity + ARCore (لـ APK)</span>
              </div>
              <ul className="text-xs space-y-1.5 list-disc list-inside text-slate-200">
                <li>تتبع 6DOF الحقيقي (ARSession + XROrigin) لمنع الانزلاق أو الطيران.</li>
                <li>اكتشاف الأرضيات والجدران وتثبيت الأعداء عليها بـ ARAnchor.</li>
                <li>إخفاء الأعداء خلف الأثاث الحقيقي عبر Depth API (AROcclusionManager).</li>
                <li>تقدير الإضاءة الطبيعية من الكاميرا (ARCameraManager Light Estimation).</li>
                <li>التصويب الحقيقي على الأسطح بـ ARRaycastManager وبناء ملف APK/AAB.</li>
              </ul>
            </div>
          </div>

          {/* Phased migration roadmap */}
          <div className="space-y-2.5">
            <h3 className="font-bold text-[#00D4FF]">خطة الانتقال على مراحل</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-white mb-1">المرحلة 1 (منجزة هنا)</div>
                وضع الكاميرا الخلفية المباشرة أولاً، ظل الأرض الشفاف (ShadowMaterial)، واجهة AR شفافة، ودعم WebXR Hit-Test مع زر AIM وإطلاق نار باللمس المباشر.
              </div>
              <div className="border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-white mb-1">المرحلة 2 — مشروع Unity الأساسي</div>
                تثبيت Unity LTS + AR Foundation + ARCore XR Plugin، تفعيل الكاميرا الخلفية واكتشاف الأرضيات، ووضع أول Anchor حقيقي.
              </div>
              <div className="border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-white mb-1">المرحلة 3 — الأعداء والأسلحة (GLB/FBX)</div>
                استيراد نماذج الروبوتات والأنيميشن (Walk/Attack/Die) وملف المواصفات JSON المصدر هنا، وربط المسدس بـ AR Raycasting وDepth Occlusion.
              </div>
              <div className="border border-white/10 bg-white/5 p-3">
                <div className="font-bold text-white mb-1">المرحلة 4 — الاختبار وبناء APK</div>
                تصدير Android APK وتجربته فعلياً على هاتف Android داعم لـ ARCore مع ربط اللعب الجماعي بنفس خادم WebSocket.
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5 bg-[#050912]/90">
          <button
            type="button"
            onClick={handleDownloadManifest}
            className="chamfer-btn bg-[#00D4FF] hover:bg-[#3de0ff] text-[#050912] font-bold px-4 py-2 text-xs sm:text-sm flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تصدير مواصفات اللعبة لـ Unity (JSON)</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="hud-panel chamfer-btn px-5 py-2 text-xs sm:text-sm text-slate-200 hover:border-[#00D4FF] cursor-pointer"
          >
            رجوع
          </button>
        </div>
      </div>
    </div>
  );
}
