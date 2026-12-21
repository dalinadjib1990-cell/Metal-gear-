import { AlertCircle, Check, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

interface LoginScreenProps {
  loading: boolean;
  initializing: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
}

export function LoginScreen({
  loading,
  initializing,
  error,
  onGoogleSignIn,
}: LoginScreenProps) {
  const [copiedHost, setCopiedHost] = useState(false);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const showDomainHelper = Boolean(error && error.includes('Authorized domains') && currentHost);

  const handleCopyHost = () => {
    if (!currentHost) return;
    void navigator.clipboard?.writeText(currentHost);
    setCopiedHost(true);
    window.setTimeout(() => setCopiedHost(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto bg-[#050912]">
      {/* Full-bleed background cover with clean fallback */}
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_20%,#0b213a_0%,#050912_70%)]">
        <img
          src="/assets/aistudio/file_00000000d0ec81f48876f3447397a3ed_d659e745.png"
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover object-[50%_26%]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050912] via-[#050912]/72 to-[#050912]/55" />
      </div>

      {/* Centered Auth Card */}
      <div className="relative z-10 w-full max-w-md hud-panel chamfer-card p-6 sm:p-8 flex flex-col items-center text-center gap-5 border border-[#00D4FF]/45 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <img
          src="/pwa-192x192.png"
          alt="warrior dezerr"
          className="w-20 h-20 rounded-2xl border-2 border-[#00D4FF]/70 object-cover shadow-[0_0_24px_rgba(0,212,255,0.35)]"
        />

        <div className="space-y-1.5">
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-wider text-white"
            style={{ fontFamily: 'Chakra Petch, sans-serif' }}
          >
            WARRIOR <span className="text-[#00D4FF]">DEZERR</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            سجّل الدخول بحساب Google للعب الجماعي عبر الإنترنت وحفظ مستواك ورصيدك وأسلحتك بأمان في السحابة.
          </p>
        </div>

        {/* Error Box */}
        {error && (
          <div className="w-full bg-[#2a0c16]/95 border border-[#FF2E54]/70 px-3.5 py-3 text-right space-y-2">
            <div className="flex items-start gap-2 text-xs text-rose-100 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-[#FF2E54] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {showDomainHelper && (
              <div className="flex items-center justify-between gap-2 bg-black/40 px-2.5 py-1.5 border border-white/10">
                <span className="font-mono-num text-[11px] text-amber-200 truncate" dir="ltr">
                  {currentHost}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHost}
                  className="text-[11px] text-[#00D4FF] hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedHost ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedHost ? 'تم النسخ' : 'نسخ النطاق'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Primary Google Sign-In Button */}
        {initializing ? (
          <div className="w-full py-3.5 flex items-center justify-center gap-2 text-sm text-slate-300 border border-white/10 bg-[#0b1528]/80">
            <Loader2 className="w-4 h-4 animate-spin text-[#00D4FF]" />
            <span>جاري التحقق من جلسة الدخول...</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={onGoogleSignIn}
            className="w-full py-3.5 px-5 bg-white hover:bg-slate-100 active:scale-[0.99] disabled:opacity-60 text-[#1f1f1f] font-bold text-sm sm:text-base rounded-md flex items-center justify-center gap-3 shadow-[0_6px_24px_rgba(255,255,255,0.2)] transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-[#1f1f1f]" />
                <span>جاري تسجيل الدخول...</span>
              </>
            ) : (
              <>
                {/* Official Google G Mark */}
                <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>الدخول باستخدام Google</span>
              </>
            )}
          </button>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>دخول رسمي وآمن عبر Firebase بدون كلمة مرور إضافية</span>
        </div>
      </div>
    </div>
  );
}
