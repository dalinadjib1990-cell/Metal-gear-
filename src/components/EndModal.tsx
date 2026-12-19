import { Award, Home, Play, RotateCcw, ShoppingBag } from 'lucide-react';
import { MatchResult } from '../types/game';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export function PauseModal({ onResume, onRestart, onExit }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-sm bg-[#070e1c] border border-[#00D4FF]/40 chamfer-card p-6 text-center space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-white">إيقاف مؤقت</h2>
          <p className="text-xs text-slate-400 mt-1">المعركة متوقفة مؤقتاً</p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="chamfer-btn w-full py-3 bg-[#00D4FF] hover:bg-[#3de0ff] text-[#050912] font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>متابعة اللعب</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="chamfer-btn w-full py-2.5 bg-[#0e1a30] border border-white/15 hover:border-[#00D4FF] text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="chamfer-btn w-full py-2.5 bg-[#1b0c14] border border-[#FF2E54]/40 hover:border-[#FF2E54] text-rose-100 font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>القائمة الرئيسية</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  result: MatchResult;
  canNextStage: boolean;
  onRetry: () => void;
  onNextStage: () => void;
  onOpenArmory: () => void;
  onExit: () => void;
}

export function ResultModal({
  result,
  canNextStage,
  onRetry,
  onNextStage,
  onOpenArmory,
  onExit,
}: ResultModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div
        className={`w-full max-w-md bg-[#070e1c] chamfer-card p-6 space-y-5 border ${
          result.victory ? 'border-[#00D4FF]/55' : 'border-[#FF2E54]/55'
        }`}
      >
        <div className="text-center">
          <div
            className={`font-display text-xs tracking-widest uppercase mb-1 ${
              result.victory ? 'text-[#00D4FF]' : 'text-[#FF2E54]'
            }`}
          >
            {result.victory ? 'MISSION COMPLETE' : 'DEFEATED'}
          </div>
          <h2 className="text-3xl font-bold text-white">
            {result.victory ? 'نصر ساحق!' : 'انتهت المواجهة'}
          </h2>
          {result.leveledUp && (
            <div className="mt-2 text-xs font-bold text-amber-300">
              ترقية مستوى! أصبحت الآن المستوى {result.newLevel}
            </div>
          )}
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-[#0b1528] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">النقاط</div>
            <div className="font-mono-num text-lg font-bold text-white">
              {result.score.toLocaleString('en-US')}
            </div>
          </div>
          <div className="bg-[#0b1528] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">القتلى</div>
            <div className="font-mono-num text-lg font-bold text-[#FF2E54]">{result.kills}</div>
          </div>
          <div className="bg-[#0b1528] border border-white/10 p-3">
            <div className="text-[10px] text-slate-400">الدقة</div>
            <div className="font-mono-num text-lg font-bold text-[#00D4FF]">{result.accuracy}%</div>
          </div>
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 bg-[#0b1528] border border-amber-400/30 text-sm">
          <span className="text-slate-300">المكافآت المكتسبة</span>
          <span className="font-mono-num font-bold text-amber-300">
            +{result.creditsEarned} رصيد · +{result.xpEarned} XP
          </span>
        </div>

        {result.newlyUnlockedAchievements.length > 0 && (
          <div className="space-y-1.5">
            {result.newlyUnlockedAchievements.map((ach) => (
              <div
                key={ach.id}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-emerald-500/12 border border-emerald-400/35 text-xs"
              >
                <span className="flex items-center gap-2 font-bold text-emerald-200">
                  <Award className="w-4 h-4" />
                  إنجاز جديد: {ach.titleAr}
                </span>
                <span className="font-mono-num text-amber-300">+{ach.rewardCredits}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          {result.victory && canNextStage && (
            <button
              type="button"
              onClick={onNextStage}
              className="chamfer-btn w-full py-3 bg-[#00D4FF] hover:bg-[#38dfff] text-[#050912] font-bold cursor-pointer"
            >
              المرحلة التالية
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="chamfer-btn w-full py-2.5 bg-[#FF2E54] hover:bg-[#ff496b] text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة اللعب</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenArmory}
              className="chamfer-btn py-2.5 bg-[#0e1a30] border border-white/15 hover:border-amber-400 text-amber-200 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>المتجر</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="chamfer-btn py-2.5 bg-[#0e1a30] border border-white/15 hover:border-white/40 text-slate-200 text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>الرئيسية</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
