import { Download, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="hud-panel chamfer-btn px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-300 hover:border-emerald-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        <span>تثبيت على الهاتف</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="hud-panel chamfer-btn px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-300 hover:border-emerald-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>اختصار على الآيفون</span>
        </button>

        {showIOSGuide && (
          <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="hud-panel chamfer-btn w-full max-w-sm p-5 text-right text-slate-100">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-bold text-white">إضافة warrior dezerr للشاشة الرئيسية</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                1. اضغط على زر <strong className="text-white">المشاركة (Share)</strong> في شريط Safari.
                <br />
                2. اختر <strong className="text-white">إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="chamfer-btn mt-4 w-full bg-[#00D4FF] text-[#050912] font-bold py-2 text-sm cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
