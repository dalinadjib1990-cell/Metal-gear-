import { CheckCircle2, Download, Layers, RefreshCw, Smartphone, TriangleAlert, X, XCircle } from 'lucide-react';
import { CAMPAIGN_STAGES, ENEMY_CONFIG, WEAPONS } from '../data/gameData';
import { ArDiagnostics } from '../types/game';

interface MigrationPlanModalProps {
  diagnostics: ArDiagnostics | null;
  onRefreshDiagnostics: () => void;
  onClose: () => void;
}

type TestStatus = 'verified_runtime' | 'pending_device' | 'failed_unsupported';

interface TestEntry {
  id: string;
  title: string;
  status: TestStatus;
  statusLabel: string;
  detail: string;
}

export function MigrationPlanModal({
  diagnostics,
  onRefreshDiagnostics,
  onClose,
}: MigrationPlanModalProps) {
  const d = diagnostics;

  const test1Passed = Boolean(d && d.cameraStreamActive && d.virtualBgHidden);
  const test2WebxrReady = Boolean(d && d.arTrackingMode === 'webxr' && d.arSurfacePlaced);
  const test5MeshHitVerified = Boolean(
    d && d.strictMeshRaycastInAr && (d.lastRayHitType === 'mesh_hit' || d.lastRayHitType === 'mesh_crit'),
  );

  const tests: TestEntry[] = [
    {
      id: 'TEST 1',
      title: 'الكاميرا الخلفية المباشرة بدون خلفية افتراضية',
      status: test1Passed ? 'verified_runtime' : 'pending_device',
      statusLabel: test1Passed ? 'مؤكد برمجياً الآن' : 'لم يُختبر / الكاميرا مغلقة',
      detail: d
        ? `مسار الكاميرا: ${d.cameraStreamActive ? `نشط (${d.cameraTrackLabel})` : 'غير نشط'} · إخفاء الخلفية الافتراضية: ${d.virtualBgHidden ? 'نعم' : 'لا'} · طبقة الظل الشفافة: ${d.shadowCatcherVisible ? 'مفعّلة' : 'مغلقة'}.`
        : 'اضغط تحديث بعد تشغيل الكاميرا الخلفية.',
    },
    {
      id: 'TEST 2',
      title: 'تثبيت الروبوت على الأرض الحقيقية مع حركة الهاتف (6DOF)',
      status: test2WebxrReady
        ? 'pending_device'
        : d?.webxrSupported
          ? 'pending_device'
          : 'failed_unsupported',
      statusLabel: test2WebxrReady
        ? 'مثبت عبر WebXR — يتطلب اختبار مشي فعلي'
        : d?.webxrSupported
          ? 'WebXR متاح — لم يتم التثبيت بعد'
          : 'فشل في وضع المتصفح العادي (يحتاج WebXR / ARCore)',
      detail:
        d?.arTrackingMode === 'camera_gyro'
          ? 'الجيروسكوب يتتبع الدوران فقط ولا يتتبع الابتعاد أو التحرك داخل الغرفة (لا يوجد 6DOF).'
          : d?.webxrSupported
            ? 'يتطلب تجربة ميدانية بالمشي يميناً ويساراً والابتعاد على هاتف Android فعلي.'
            : 'هذا المتصفح لا يدعم WebXR immersive-ar؛ الثبات المكاني الحقيقي يتطلب Unity AR Foundation + ARCore.',
    },
    {
      id: 'TEST 3',
      title: 'إعادة تشغيل اللعبة واستقرار تثبيت المجسمات (Persistence)',
      status: 'failed_unsupported',
      statusLabel: 'فشل / غير مدعوم في نسخة المتصفح',
      detail:
        'لا توجد مراسٍ سحابية أو دائمة (Cloud/Persistent Anchors) عبر إعادة التشغيل في WebGL/WebXR هنا. يتطلب Unity ARAnchorManager أو ARCore Cloud Anchors.',
    },
    {
      id: 'TEST 4',
      title: 'إخفاء الأعداء خلف الكرسي أو الطاولة (Depth Occlusion)',
      status: 'failed_unsupported',
      statusLabel: 'فشل / غير منفّذ (يتطلب Unity AROcclusionManager)',
      detail: d
        ? `وجود واجهة XRDepthInformation في المتصفح: ${d.webxrDepthApiPresent ? 'نعم (غير مربوطة بـ Shader بعد)' : 'لا'}. الإخفاء الحقيقي خلف الأثاث غير مفعل هنا ويتطلب ARCore Depth API في Unity.`
        : 'الإخفاء الحقيقي خلف الأثاث غير مفعل في نسخة المتصفح.',
    },
    {
      id: 'TEST 5',
      title: 'إصابة الليزر عبر تصادم 3D Mesh حقيقي (بدون لمس وهمي)',
      status: test5MeshHitVerified ? 'verified_runtime' : 'pending_device',
      statusLabel: test5MeshHitVerified
        ? 'تم تسجيل إصابة Mesh حقيقية'
        : 'التصادم الصارم مفعل — بانتظار طلقة تصيب عدواً',
      detail: d
        ? `تعطيل المساعدة الوهمية في AR: نعم (Raycasting صارم على hitMeshes فقط) · آخر نتيجة طلقة: ${d.lastRayHitType}${d.lastRayHitDist !== null ? ` (${d.lastRayHitDist}m)` : ''}.`
        : 'تم تعطيل soft aim assist في وضع AR.',
    },
    {
      id: 'TEST 6',
      title: 'الحركة، الموجات، الذخيرة، الصحة والمؤثرات على هاتف Android حقيقي',
      status: 'pending_device',
      statusLabel: 'لم يُختبر على هاتف Android فعلي',
      detail:
        'منطق الأسلحة والأعداء والموجات يعمل ومجمّع دون أخطاء برمجية، لكن بيئة التطوير هنا لا تحتوي على هاتف Android حقيقي لاختبار اللمس والكاميرا والأداء الميداني.',
    },
  ];

  const handleDownloadManifest = () => {
    const manifest = {
      schemaVersion: '1.1.0',
      targetEngine: 'Unity 2022.3 LTS / Unity 6 + AR Foundation 5+ + ARCore XR Plugin',
      packageId: 'com.laserwars.ar',
      exportedAt: new Date().toISOString(),
      verificationSnapshot: d,
      reusableAssets: {
        weapons: WEAPONS,
        enemies: ENEMY_CONFIG,
        campaignStages: CAMPAIGN_STAGES,
      },
      requiredNativeModules: [
        'ARSession + XROrigin',
        'ARPlaneManager (Horizontal + Vertical surfaces)',
        'ARRaycastManager (Floor anchor placement & Laser hit-test)',
        'AROcclusionManager (Depth API for hiding enemies behind real furniture)',
        'ARCameraManager (Environment lighting estimation)',
        'ARAnchorManager (Persistent anchors preventing drift/sliding)',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="hud-panel chamfer-btn w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden bg-[#060b16]/95">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#00D4FF]" />
            <h2 className="text-base sm:text-lg font-bold text-white">
              تقرير التحقق (TEST 1–7) وخطة الانتقال إلى Unity ARCore
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshDiagnostics}
              className="hud-panel px-2.5 py-1.5 text-xs text-[#00D4FF] hover:border-[#00D4FF] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث القياس</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-sm text-slate-200 leading-relaxed">
          {/* Strict honesty rule banner */}
          <div className="border border-amber-400/45 bg-amber-950/30 p-3 text-xs text-amber-100">
            <strong>قاعدة الصدق التقني:</strong> لا يُعرض أي اختبار على أنه «نجاح» ما لم يُؤكد بقياس فعلي حي. الاختبارات التي تتطلب حساس عمق ARCore أو هاتف Android فعلي أو مراسي دائمة تظهر صراحةً كـ <strong>فشل / غير مدعوم</strong> أو <strong>لم يُختبر على هاتف حقيقي</strong>.
          </div>

          {/* TEST 1-6 Live Matrix */}
          <div className="space-y-2.5">
            {tests.map((t) => {
              const Icon =
                t.status === 'verified_runtime'
                  ? CheckCircle2
                  : t.status === 'failed_unsupported'
                    ? XCircle
                    : TriangleAlert;
              const colorClass =
                t.status === 'verified_runtime'
                  ? 'border-emerald-500/45 bg-emerald-950/20 text-emerald-300'
                  : t.status === 'failed_unsupported'
                    ? 'border-[#FF2E54]/45 bg-rose-950/20 text-rose-300'
                    : 'border-amber-400/40 bg-amber-950/15 text-amber-300';
              return (
                <div key={t.id} className={`border p-3 ${colorClass}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 font-bold text-white text-xs sm:text-sm">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="font-mono-num text-[#00D4FF]">{t.id}</span>
                      <span>{t.title}</span>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 bg-black/40 border border-current/30">
                      {t.statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200">{t.detail}</p>
                </div>
              );
            })}
          </div>

          {/* TEST 7 Summary: Implemented vs Tested vs Failed vs Unity */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
            <div className="border border-emerald-500/35 bg-emerald-950/15 p-3.5 space-y-1.5">
              <div className="font-bold text-emerald-300">TEST 7 — ما تم تنفيذه فعلياً في هذا المشروع</div>
              <ul className="list-disc list-inside space-y-1 text-slate-200">
                <li>نظام الأسلحة الأربعة، التطويرات، الأعداء، الموجات، والصحة والدرع والطاقة.</li>
                <li>خادم WebSocket حقيقي للعب الجماعي.</li>
                <li>الكاميرا الخلفية المباشرة (`getUserMedia`) مع إخفاء الخلفية الافتراضية وأرضية ظل شفافة.</li>
                <li>دعم WebXR (`immersive-ar` + `hit-test`) وRaycast صارم على مجسمات 3D بدون مساعدة وهمية.</li>
                <li>مُصدّر مواصفات JSON لنقل كل قواعد اللعب إلى Unity بدون خسارة أي منطق.</li>
              </ul>
            </div>

            <div className="border border-[#FF2E54]/40 bg-rose-950/15 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-rose-300">
                <Smartphone className="w-4 h-4" />
                <span>TEST 7 — ما يحتاج حتماً إلى Unity ARCore (APK)</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-200">
                <li>إخفاء الأعداء خلف الأثاث الحقيقي (`AROcclusionManager` / Depth API).</li>
                <li>تثبيت مكاني دائم بعد إعادة التشغيل (`ARAnchorManager` / Cloud Anchors).</li>
                <li>تتبع 6DOF كامل مضمون على جميع هواتف ARCore بدون قيود المتصفح.</li>
                <li>تقدير الإضاءة الفيزيائي المباشر من الكاميرا وتصدير Android APK/AAB.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3 bg-[#050912]">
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
