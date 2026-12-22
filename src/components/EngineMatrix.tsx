import {ENGINE_CATALOG} from '../lib/predictionEngine';
import {EngineBacktestStats, EngineId, PredictionSignal, SideLabel} from '../types/wingo';

interface EngineMatrixProps {
  activeEngine: EngineId;
  allStats: Record<EngineId, EngineBacktestStats>;
  allSignals: Record<EngineId, PredictionSignal>;
  onSelectEngine: (engineId: EngineId) => void;
}

export function EngineMatrix({
  activeEngine,
  allStats,
  allSignals,
  onSelectEngine,
}: EngineMatrixProps) {
  const bestEngineId = [...ENGINE_CATALOG]
    .sort(
      (a, b) =>
        allStats[b.id].winRate - allStats[a.id].winRate ||
        allStats[b.id].exactNumberHits - allStats[a.id].exactNumberHits,
    )[0]?.id;

  return (
    <section className="space-y-3.5">
      <h2 className="text-lg font-bold tracking-[0.1em] paper-ink-text px-0.5">
        ENGINES
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {ENGINE_CATALOG.map((meta) => {
          const stat = allStats[meta.id];
          const sig = allSignals[meta.id];
          const isActive = activeEngine === meta.id;
          const isBest = bestEngineId === meta.id && stat.totalTested > 0;
          const isBig = sig.predictedSide === SideLabel.BIG;
          const [n1, n2] = [sig.predictedNumber, sig.backupNumber].sort((a, b) => a - b);

          return (
            <div
              key={meta.id}
              className={`rounded-2xl border-[2.5px] border-[var(--paper-ink)] shadow-[4px_4px_0px_var(--paper-ink)] p-4 flex flex-col justify-between gap-3.5 ${
                isActive ? 'bg-[#E0F2FE] text-[#16161A]' : 'paper-sheet-bg paper-ink-text'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold tracking-[0.08em]">
                    {meta.shortName}
                  </div>
                  {isBest && (
                    <span className="text-[11px] font-bold tracking-[0.08em] text-[#16A34A] shrink-0">
                      TOP
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between pt-2 border-t-2 border-dashed border-current/20">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-2xl font-bold tracking-[0.06em] ${
                        isBig ? 'text-[#16A34A]' : 'text-[#D97706]'
                      }`}
                    >
                      {sig.predictedSide}
                    </span>
                    <span className="font-mono text-base font-bold tabular-nums">
                      {n1} · {n2}
                    </span>
                  </div>
                  <div className="font-mono text-xs font-bold tabular-nums opacity-75">
                    {stat.totalTested > 0 ? `${stat.winRate}%` : '--'}
                  </div>
                </div>

                <div className="h-2.5 w-full bg-white border-2 border-[#16161A] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      stat.winRate >= 55
                        ? 'bg-[#4ADE80]'
                        : stat.winRate >= 45
                          ? 'bg-[#38BDF8]'
                          : 'bg-[#FB7185]'
                    }`}
                    style={{width: `${stat.winRate}%`}}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectEngine(meta.id)}
                className={`mdt-btn w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold tracking-[0.1em] cursor-pointer ${
                  isActive
                    ? 'mdt-btn-solid-amber'
                    : 'bg-white text-[#16161A] hover:bg-[#7DD3FC]'
                }`}
              >
                {isActive ? 'ACTIVE' : 'USE'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
