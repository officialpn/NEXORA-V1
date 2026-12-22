import {PredictionLogEntry, SideLabel} from '../types/wingo';

interface ResultPopupProps {
  entry: PredictionLogEntry;
  onClose: () => void;
}

export function ResultPopup({entry, onClose}: ResultPopupProps) {
  const isExact = entry.status === 'EXACT';
  const isWin = entry.status === 'WIN' || isExact;
  const headerBg = isExact ? 'bg-[#7DD3FC]' : isWin ? 'bg-[#86EFAC]' : 'bg-[#FDA4AF]';
  const stampText = isExact ? 'JACK' : isWin ? 'WINN' : 'LOSS';
  const shortPeriod =
    entry.issueNumber.length > 6 ? entry.issueNumber.slice(-6) : entry.issueNumber;
  const [n1, n2] = [entry.predictedNumber, entry.backupNumber].sort((a, b) => a - b);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="DRAW RESULT"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="animate-paper-pop neon-ticket rounded-2xl overflow-hidden w-full max-w-[340px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`${headerBg} px-4 py-2.5 border-b-[2.5px] border-[#16161A] flex items-center justify-between text-xs font-bold tracking-[0.1em] text-[#16161A]`}
        >
          <span>RESULT</span>
          <span className="font-mono tabular-nums">#{shortPeriod}</span>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-4">
          <div
            className={`px-7 py-2.5 rounded-2xl border-[3px] border-[#16161A] shadow-[5px_5px_0px_#16161A] text-5xl font-bold leading-none tracking-[0.06em] text-[#16161A] ${headerBg}`}
          >
            {stampText}
          </div>

          <div className="w-full grid grid-cols-2 gap-2.5 text-xs font-bold">
            <div className="paper-card-sm rounded-xl p-2.5 bg-white text-[#16161A]">
              <div className="text-[10px] text-[#52525B]">PRED</div>
              <div className="font-mono text-base mt-0.5 tabular-nums">
                {entry.predictedSide === SideLabel.BIG ? 'B' : 'S'} · {n1}/{n2}
              </div>
            </div>
            <div className="paper-card-sm rounded-xl p-2.5 bg-white text-[#16161A]">
              <div className="text-[10px] text-[#52525B]">ACTUAL</div>
              <div className="font-mono text-base mt-0.5 tabular-nums">
                {entry.actualSide === SideLabel.BIG ? 'B' : 'S'} · {entry.actualNumber}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mdt-btn mdt-btn-solid-cyan w-full min-h-[42px] rounded-xl text-xs font-bold tracking-[0.12em] cursor-pointer"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmPopupProps {
  title: string;
  message: string;
  confirmLabel: string;
  confirmTone?: 'red' | 'amber' | 'cyan';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmPopup({
  title,
  message,
  confirmLabel,
  confirmTone = 'red',
  onConfirm,
  onCancel,
}: ConfirmPopupProps) {
  const toneClass =
    confirmTone === 'amber'
      ? 'bg-[#FBBF24] text-[#1F1400]'
      : confirmTone === 'cyan'
        ? 'bg-[#38BDF8] text-[#08121A]'
        : 'bg-[#FB7185] text-[#16161A]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        className="animate-paper-pop neon-ticket rounded-2xl overflow-hidden w-full max-w-[340px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`${toneClass} px-4 py-2.5 border-b-[2.5px] border-[#16161A] text-xs font-bold tracking-[0.12em]`}
        >
          {title}
        </div>

        <div className="p-5 space-y-5 text-center">
          <p className="text-sm font-bold tracking-[0.06em] paper-ink-text">
            {message}
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="mdt-btn min-h-[42px] rounded-xl bg-white text-[#16161A] text-xs font-bold tracking-[0.1em] cursor-pointer"
            >
              CANCEL
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`mdt-btn min-h-[42px] rounded-xl text-xs font-bold tracking-[0.1em] cursor-pointer ${toneClass}`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
