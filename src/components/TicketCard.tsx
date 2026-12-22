import {EngineMeta, PredictionSignal, SideLabel, WinGoMode} from '../types/wingo';

interface TicketCardProps {
  mode: WinGoMode;
  signal: PredictionSignal;
  engineMeta: EngineMeta;
  secondsLeft: number;
  intervalSeconds: number;
  onCycleEngine: () => void;
}

function getBallClasses(num: number): string {
  if (num === 0) {
    return 'bg-[#FB7185] border-[#16161A] text-[#16161A] shadow-[4px_4px_0px_#16161A] ring-2 ring-inset ring-[#C084FC]';
  }
  if (num === 5) {
    return 'bg-[#4ADE80] border-[#16161A] text-[#16161A] shadow-[4px_4px_0px_#16161A] ring-2 ring-inset ring-[#C084FC]';
  }
  if (num % 2 === 0) {
    return 'bg-[#FB7185] border-[#16161A] text-[#16161A] shadow-[4px_4px_0px_#16161A]';
  }
  return 'bg-[#4ADE80] border-[#16161A] text-[#16161A] shadow-[4px_4px_0px_#16161A]';
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TicketCard({
  mode,
  signal,
  engineMeta,
  secondsLeft,
  intervalSeconds,
  onCycleEngine,
}: TicketCardProps) {
  const isBig = signal.predictedSide === SideLabel.BIG;
  const timerUrgent = secondsLeft <= 5;
  const timerPct = Math.max(0, Math.min(100, (secondsLeft / Math.max(1, intervalSeconds)) * 100));
  const shortMode = mode.replace('WinGo_', '');
  const [firstNum, secondNum] = [signal.predictedNumber, signal.backupNumber].sort(
    (a, b) => a - b,
  );

  return (
    <section
      aria-label="LIVE PREDICTION"
      className={`neon-ticket ${isBig ? 'neon-ticket-big' : 'neon-ticket-small'} rounded-2xl overflow-hidden max-w-[520px] w-full mx-auto`}
    >
      {/* Top Band */}
      <div
        className={`px-5 py-2.5 border-b-[2.5px] border-[#16161A] flex items-center justify-between gap-2 ${
          isBig ? 'bg-[#86EFAC]' : 'bg-[#FDE68A]'
        }`}
      >
        <span className="text-xs font-bold tracking-[0.12em] text-[#16161A]">
          WINGO {shortMode}
        </span>
        <button
          type="button"
          onClick={onCycleEngine}
          className="text-xs font-bold tracking-[0.1em] text-[#16161A] underline decoration-2 underline-offset-2 cursor-pointer"
        >
          {engineMeta.shortName}
        </button>
      </div>

      {/* Period & Smooth Countdown */}
      <div className="px-5 pt-5 pb-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-[0.12em] paper-muted-text">
              PERIOD
            </div>
            <div className="font-mono text-base sm:text-lg font-bold tracking-wider paper-ink-text tabular-nums truncate">
              {signal.issueNumber}
            </div>
          </div>

          <div
            className={`px-3 py-1 rounded-xl border-2 border-[#16161A] shadow-[2px_2px_0px_#16161A] font-mono text-xl sm:text-2xl font-bold tabular-nums shrink-0 ${
              timerUrgent ? 'bg-[#FB7185] text-[#16161A]' : 'bg-[#7DD3FC] text-[#16161A]'
            }`}
          >
            {formatTimer(secondsLeft)}
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white border-2 border-[#16161A]">
          <div
            className={`h-full origin-left ${
              timerUrgent ? 'bg-[#FB7185]' : isBig ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'
            }`}
            style={{
              transform: `scaleX(${timerPct / 100})`,
              transition: secondsLeft === intervalSeconds - 1 ? 'none' : 'transform 260ms linear',
            }}
          />
        </div>
      </div>

      {/* Perforated Paper Tear Line */}
      <div className="ticket-perforation" />

      {/* Center Prediction: BIG / SMALL + 2 Smart Numbers (smaller first) */}
      <div className="px-5 py-9 flex flex-col items-center text-center gap-7">
        <div
          className={`px-9 py-3.5 rounded-2xl border-[3px] border-[#16161A] shadow-[6px_6px_0px_#16161A] text-5xl sm:text-6xl font-bold leading-none tracking-[0.06em] text-[#16161A] ${
            isBig ? 'bg-[#4ADE80]' : 'bg-[#FBBF24]'
          }`}
        >
          {signal.predictedSide}
        </div>

        <div className="flex items-center justify-center gap-7">
          <div
            className={`h-22 w-22 sm:h-24 sm:w-24 rounded-full border-[3px] flex items-center justify-center font-mono text-4xl sm:text-5xl font-bold tabular-nums ${getBallClasses(
              firstNum,
            )}`}
          >
            {firstNum}
          </div>

          <div
            className={`h-22 w-22 sm:h-24 sm:w-24 rounded-full border-[3px] flex items-center justify-center font-mono text-4xl sm:text-5xl font-bold tabular-nums ${getBallClasses(
              secondNum,
            )}`}
          >
            {secondNum}
          </div>
        </div>
      </div>
    </section>
  );
}
