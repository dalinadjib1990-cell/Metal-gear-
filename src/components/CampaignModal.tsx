import { useState } from 'react';
import { Award, Calendar, Check, Crosshair, Flame, Lock, Play, Trophy, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  ARENAS,
  CAMPAIGN_STAGES,
  getDailyChallenge,
  getTodayDateKey,
} from '../data/gameData';
import { ArenaId, GameMode, SaveData } from '../types/game';

interface CampaignModalProps {
  save: SaveData;
  onClose: () => void;
  onStartGame: (mode: GameMode, arenaId: ArenaId, stageId: number) => void;
  onSelectArenaPref: (arenaId: ArenaId) => void;
  onChangeSensitivity: (val: number) => void;
}

export function CampaignModal({
  save,
  onClose,
  onStartGame,
  onSelectArenaPref,
  onChangeSensitivity,
}: CampaignModalProps) {
  const [tab, setTab] = useState<'modes' | 'records'>('modes');
  const daily = getDailyChallenge();
  const dailyDone = save.dailyCompletedDate === getTodayDateKey();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#070e1c] border border-[#00D4FF]/35 chamfer-card flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold text-white">الأنماط والساحات</h2>
            <div className="flex items-center gap-1 bg-black/40 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setTab('modes')}
                className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                  tab === 'modes' ? 'bg-[#00D4FF] text-[#050912]' : 'text-slate-300 hover:text-white'
                }`}
              >
                أنماط اللعب
              </button>
              <button
                type="button"
                onClick={() => setTab('records')}
                className={`px-3 py-1 text-xs font-bold cursor-pointer ${
                  tab === 'records' ? 'bg-[#00D4FF] text-[#050912]' : 'text-slate-300 hover:text-white'
                }`}
              >
                الإنجازات والترتيب
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-2 text-slate-300 hover:text-white border border-white/15 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="sci-scroll overflow-y-auto p-6 space-y-6">
          {tab === 'modes' ? (
            <>
              {/* Arena Selector */}
              <section>
                <h3 className="text-sm font-bold text-[#00D4FF] mb-2.5">الساحة الافتراضية (عند إيقاف الكاميرا)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['room', 'garden', 'yard'] as ArenaId[]).map((id) => {
                    const a = ARENAS[id];
                    const active = save.settings.preferredArena === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectArenaPref(id)}
                        className={`p-3.5 text-right border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#00D4FF]/15 border-[#00D4FF]'
                            : 'bg-[#0b1528] border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="font-bold text-sm text-white">{a.nameAr}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{a.subtitleAr}</div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Survival & Daily Challenge */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0b1528] border border-[#FF2E54]/40 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[#FF2E54] font-bold">
                      <Flame className="w-4 h-4" />
                      <span>نمط البقاء (Survival)</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      موجات لا نهائية تزداد صعوبة تدريجياً مع زعيم مدرّع كل 5 موجات.
                    </p>
                    <div className="text-xs text-slate-400 mt-2 font-mono-num">
                      أفضل موجة: {save.bestSurvivalWave}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartGame('survival', save.settings.preferredArena, 1)}
                    className="chamfer-btn bg-[#FF2E54] hover:bg-[#ff496c] text-white font-bold py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>دخول البقاء</span>
                  </button>
                </div>

                <div className="bg-[#0b1528] border border-amber-400/40 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-amber-300 font-bold">
                        <Calendar className="w-4 h-4" />
                        <span>التحدي اليومي</span>
                      </div>
                      <span className="font-mono-num text-[11px] text-slate-400">{daily.dateKey}</span>
                    </div>
                    <div className="font-semibold text-sm text-white mt-1">{daily.titleAr}</div>
                    <p className="text-xs text-slate-300 mt-0.5">{daily.descriptionAr}</p>
                    <div className="text-xs text-amber-300 mt-2">
                      {dailyDone ? 'مكتمل اليوم ✓' : `المكافأة: ${daily.rewardCredits} رصيد · ${daily.rewardXp} خبرة`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartGame('daily', daily.arenaId, 1)}
                    className="chamfer-btn bg-amber-400 hover:bg-amber-300 text-[#050912] font-bold py-2.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Crosshair className="w-4 h-4" />
                    <span>{dailyDone ? 'إعادة التحدي' : 'بدء التحدي'}</span>
                  </button>
                </div>
              </section>

              {/* Solo Campaign Stages */}
              <section>
                <h3 className="text-sm font-bold text-[#00D4FF] mb-2.5">الحملة الفردية (Solo Campaign)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {CAMPAIGN_STAGES.map((stage) => {
                    const unlocked = stage.id <= save.campaignUnlockedStage;
                    const completed = save.completedStages.includes(stage.id);
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onStartGame('campaign', stage.arenaId, stage.id)}
                        className={`p-4 text-right border transition-colors flex flex-col justify-between gap-2 ${
                          unlocked
                            ? 'bg-[#0b1528] border-white/15 hover:border-[#00D4FF] cursor-pointer'
                            : 'bg-[#070d18] border-white/5 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-bold text-sm text-white">{stage.nameAr}</span>
                          {!unlocked ? (
                            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : completed ? (
                            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ARENAS[stage.arenaId].nameAr} · {stage.waves} موجات
                          {stage.hasBoss ? ' · زعيم مدرّع' : ''}
                        </div>
                        <div className="font-mono-num text-[11px] text-amber-300">
                          +{stage.rewardCredits} رصيد · +{stage.rewardXp} XP
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Sensitivity & Honest Scope Note */}
              <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-white/10">
                <div className="flex items-center gap-3">
                  <label htmlFor="sens-slider" className="text-xs text-slate-300 whitespace-nowrap">
                    حساسية التصويب
                  </label>
                  <input
                    id="sens-slider"
                    type="range"
                    min="0.5"
                    max="2.0"
                    step="0.1"
                    value={save.settings.sensitivity}
                    onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                    className="w-36 accent-[#00D4FF]"
                  />
                  <span className="font-mono-num text-xs text-[#00D4FF]">
                    {save.settings.sensitivity.toFixed(1)}×
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 max-w-md">
                  ملاحظة تقنية: تعمل هذه النسخة بتقنية WebAR عبر كاميرا المتصفح والجيروسكوب مع لعب جماعي فعلي عبر WebSocket وحفظ محلي. اكتشاف الأسطح الأصلي بعتاد ARCore يتطلب نسخة Android / Unity أصلية.
                </p>
              </section>
            </>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Achievements */}
              <section>
                <div className="flex items-center gap-2 text-amber-300 font-bold mb-3">
                  <Award className="w-4 h-4" />
                  <span>
                    الإنجازات ({save.achievements.length}/{ACHIEVEMENTS.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {ACHIEVEMENTS.map((ach) => {
                    const done = save.achievements.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-3 border flex items-center justify-between gap-3 ${
                          done
                            ? 'bg-emerald-500/10 border-emerald-400/35'
                            : 'bg-[#0b1528] border-white/10'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold text-white">{ach.titleAr}</div>
                          <div className="text-xs text-slate-400">{ach.descAr}</div>
                        </div>
                        <div className="font-mono-num text-xs font-bold shrink-0 text-amber-300">
                          {done ? '✓' : `+${ach.rewardCredits}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Local Leaderboard */}
              <section>
                <div className="flex items-center gap-2 text-[#00D4FF] font-bold mb-3">
                  <Trophy className="w-4 h-4" />
                  <span>أفضل النتائج المحلية</span>
                </div>
                {save.leaderboard.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-[#0b1528] border border-white/10">
                    لم تُسجّل نتائج بعد. ابدأ أول معركة ليظهر ترتيبك هنا!
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {save.leaderboard.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="px-3.5 py-2.5 bg-[#0b1528] border border-white/10 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num font-bold text-[#00D4FF] w-5">
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="font-bold text-white">
                              {entry.mode === 'survival'
                                ? 'البقاء'
                                : entry.mode === 'daily'
                                  ? 'التحدي اليومي'
                                  : 'الحملة'}{' '}
                              · موجة {entry.wave}
                            </div>
                            <div className="text-slate-400">
                              {entry.kills} قتلى · دقة {entry.accuracy}% · {entry.date}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-num font-bold text-sm text-amber-300">
                          {entry.score.toLocaleString('en-US')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
