import {useMemo, useState} from 'react';
import {Trash2} from 'lucide-react';
import {PredictionLogEntry, SideLabel} from '../types/wingo';

interface HistoryLedgerProps {
  entries: PredictionLogEntry[];
  onRequestClearAll: () => void;
  onDeleteEntry: (id: string) => void;
}

type ResultFilter = 'ALL' | 'WINN' | 'JACK' | 'LOSS';

const FILTERS: ResultFilter[] = ['ALL', 'WINN', 'JACK', 'LOSS'];

function shortPeriod(issue: string): string {
  return issue.length > 6 ? issue.slice(-6) : issue;
}

export function HistoryLedger({
  entries,
  onRequestClearAll,
  onDeleteEntry,
}: HistoryLedgerProps) {
  const [filter, setFilter] = useState<ResultFilter>('ALL');

  const summary = useMemo(() => {
    const settled = entries.filter((e) => e.status !== 'PENDING');
    const wins = settled.filter((e) => e.status === 'WIN' || e.status === 'EXACT').length;
    const jacks = settled.filter((e) => e.status === 'EXACT').length;
    const losses = settled.filter((e) => e.status === 'LOSS').length;
    const rate = settled.length > 0 ? Math.round((wins / settled.length) * 100) : 0;
    return {total: entries.length, wins, jacks, losses, settled: settled.length, rate};
  }, [entries]);

  const visibleEntries = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'ALL') return true;
      if (filter === 'WINN') return e.status === 'WIN' || e.status === 'EXACT';
      if (filter === 'JACK') return e.status === 'EXACT';
      return e.status === filter;
    });
  }, [entries, filter]);

  return (
    <section className="mdt-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-bold tracking-[0.1em] paper-ink-text truncate">
          HISTORY
        </h2>

        <button
          type="button"
          onClick={onRequestClearAll}
          disabled={entries.length === 0}
          className="mdt-btn min-h-[36px] px-3 py-1 rounded-lg bg-[#FFE4E6] hover:bg-[#FDA4AF] text-[#16161A] text-[11px] font-bold tracking-[0.08em] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>CLEAR</span>
        </button>
      </div>

      {/* Compact 4-Tile Stats: WINN · LOSS · JACKS · RATE */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center">
        <div className="paper-card-sm rounded-xl py-2 px-1 bg-[#DCFCE7]">
          <div className="text-[10px] font-bold tracking-[0.06em] text-[#166534]">WINN</div>
          <div className="font-mono text-base sm:text-lg font-bold text-[#16161A] tabular-nums">
            {summary.wins}
          </div>
        </div>
        <div className="paper-card-sm rounded-xl py-2 px-1 bg-[#FFE4E6]">
          <div className="text-[10px] font-bold tracking-[0.06em] text-[#9F1239]">LOSS</div>
          <div className="font-mono text-base sm:text-lg font-bold text-[#16161A] tabular-nums">
            {summary.losses}
          </div>
        </div>
        <div className="paper-card-sm rounded-xl py-2 px-1 bg-[#E0F2FE]">
          <div className="text-[10px] font-bold tracking-[0.06em] text-[#075985]">JACKS</div>
          <div className="font-mono text-base sm:text-lg font-bold text-[#16161A] tabular-nums">
            {summary.jacks}
          </div>
        </div>
        <div className="paper-card-sm rounded-xl py-2 px-1 bg-[#FEF3C7]">
          <div className="text-[10px] font-bold tracking-[0.06em] text-[#92400E]">RATE</div>
          <div className="font-mono text-base sm:text-lg font-bold text-[#16161A] tabular-nums">
            {summary.settled > 0 ? `${summary.rate}%` : '--'}
          </div>
        </div>
      </div>

      {/* Filter Buttons */}
      <div className="grid grid-cols-4 gap-1.5">
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`mdt-btn min-h-[34px] px-1 py-1 rounded-lg text-[11px] font-bold tracking-[0.06em] whitespace-nowrap cursor-pointer ${
                active
                  ? 'mdt-btn-cyan-active'
                  : 'paper-sheet-bg paper-ink-text hover:opacity-85'
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      {/* Zero-Horizontal-Scroll Compact Grid */}
      <div className="border-2 border-[var(--paper-ink)] rounded-xl overflow-hidden paper-sheet-bg shadow-[3px_3px_0px_var(--paper-ink)]">
        <div className="grid items-center paper-tint-bg border-b-2 border-[var(--paper-ink)] px-2 sm:px-3 py-2 text-[10px] sm:text-[11px] font-bold tracking-[0.06em] paper-ink-text grid-cols-[0.9fr_1.15fr_0.95fr_0.8fr_24px]">
          <span>PERIOD</span>
          <span className="text-center">PRED</span>
          <span className="text-center">RESULT</span>
          <span className="text-right">STATUS</span>
          <span aria-hidden="true" />
        </div>

        {visibleEntries.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs font-bold tracking-[0.08em] paper-muted-text">
            NO HISTORY YET.
          </div>
        ) : (
          <div className="divide-y divide-[var(--paper-ink)]/15">
            {visibleEntries.map((row, idx) => {
              const isPredBig = row.predictedSide === SideLabel.BIG;
              const isJack = row.status === 'EXACT';
              const isWin = row.status === 'WIN' || isJack;
              const isPending = row.status === 'PENDING';
              const [n1, n2] = [row.predictedNumber, row.backupNumber].sort((a, b) => a - b);
              const badgeLabel = isPending ? 'WAIT' : isJack ? 'JACK' : isWin ? 'WINN' : 'LOSS';

              return (
                <div
                  key={row.id}
                  className={`grid items-center px-2 sm:px-3 py-2 text-[11px] sm:text-xs font-bold tabular-nums grid-cols-[0.9fr_1.15fr_0.95fr_0.8fr_24px] ${
                    isPending && idx === 0
                      ? 'bg-[#7DD3FC]/25'
                      : idx % 2 === 1
                        ? 'paper-tint-bg/45'
                        : ''
                  }`}
                >
                  <span className="font-mono paper-ink-text truncate">
                    {shortPeriod(row.issueNumber)}
                  </span>

                  <span className="text-center whitespace-nowrap">
                    <span className={isPredBig ? 'text-[#16A34A]' : 'text-[#D97706]'}>
                      {isPredBig ? 'B' : 'S'}
                    </span>
                    <span className="paper-muted-text mx-0.5">·</span>
                    <span className="font-mono paper-ink-text">
                      {n1}/{n2}
                    </span>
                  </span>

                  <span className="text-center whitespace-nowrap font-mono">
                    {isPending ? (
                      <span className="paper-muted-text">--</span>
                    ) : (
                      <>
                        <span
                          className={
                            row.actualSide === SideLabel.BIG
                              ? 'text-[#16A34A]'
                              : 'text-[#D97706]'
                          }
                        >
                          {row.actualSide === SideLabel.BIG ? 'B' : 'S'}
                        </span>
                        <span className="paper-muted-text mx-0.5">·</span>
                        <span className="paper-ink-text">{row.actualNumber}</span>
                      </>
                    )}
                  </span>

                  <span className="text-right whitespace-nowrap">
                    <span
                      className={`inline-block px-1.5 py-0.5 rounded-md border border-[#16161A] text-[10px] leading-tight tracking-[0.04em] text-[#16161A] ${
                        isJack
                          ? 'bg-[#7DD3FC]'
                          : isWin
                            ? 'bg-[#86EFAC]'
                            : isPending
                              ? 'bg-[#FDE68A]'
                              : 'bg-[#FDA4AF]'
                      }`}
                    >
                      {badgeLabel}
                    </span>
                  </span>

                  {isPending ? (
                    <span className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(row.id)}
                      aria-label={`DELETE ${row.issueNumber}`}
                      className="justify-self-end p-0.5 paper-muted-text hover:text-[#FB7185] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
