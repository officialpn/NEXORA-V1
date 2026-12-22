import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Cpu, History, Home, Settings} from 'lucide-react';
import {EngineMatrix} from './components/EngineMatrix';
import {HistoryLedger} from './components/HistoryLedger';
import {ConfirmPopup, ResultPopup} from './components/PaperModal';
import {PaperTheme, SettingsPanel} from './components/SettingsPanel';
import {TicketCard} from './components/TicketCard';
import {
  backtestEngine,
  ENGINE_CATALOG,
  generatePrediction,
  MODE_OPTIONS,
  settleLogEntries,
} from './lib/predictionEngine';
import {playTone} from './lib/sound';
import {
  ApiResponse,
  DrawRecord,
  EngineBacktestStats,
  EngineId,
  PredictionLogEntry,
  PredictionSignal,
  ViewTab,
  WinGoMode,
} from './types/wingo';

const STORAGE_DRAWS_PREFIX = 'mdt_wingo_draws_v1_';
const STORAGE_LOGS_KEY = 'mdt_wingo_logs_v1';
const STORAGE_PREFS_KEY = 'nexora_prefs_v1';
const MAX_STORED_DRAWS = 300;
const FIXED_SAMPLE_WINDOW = 20;

const BOTTOM_NAV_ITEMS: Array<{
  id: ViewTab;
  label: string;
  activeBg: string;
  Icon: typeof Home;
}> = [
  {id: ViewTab.LIVE, label: 'HOME', activeBg: 'bg-[#7DD3FC]', Icon: Home},
  {id: ViewTab.HISTORY, label: 'HISTORY', activeBg: 'bg-[#FDE68A]', Icon: History},
  {id: ViewTab.ENGINES, label: 'ENGINES', activeBg: 'bg-[#86EFAC]', Icon: Cpu},
  {id: ViewTab.SETTINGS, label: 'SETTINGS', activeBg: 'bg-[#FDA4AF]', Icon: Settings},
];

function mergeDraws(existing: DrawRecord[], incoming: DrawRecord[]): DrawRecord[] {
  const byIssue = new Map<string, DrawRecord>();
  for (const d of existing) byIssue.set(d.issueNumber, d);
  for (const d of incoming) byIssue.set(d.issueNumber, d);
  return Array.from(byIssue.values())
    .sort((a, b) => (a.issueNumber === b.issueNumber ? 0 : a.issueNumber > b.issueNumber ? -1 : 1))
    .slice(0, MAX_STORED_DRAWS);
}

function loadStoredDraws(mode: WinGoMode): DrawRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_DRAWS_PREFIX + mode);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DrawRecord[]) : [];
  } catch {
    return [];
  }
}

interface StoredPrefs {
  mode: WinGoMode;
  activeEngine: EngineId;
  theme: PaperTheme;
  soundEnabled: boolean;
  resultPopupEnabled: boolean;
  vibrateEnabled: boolean;
}

const DEFAULT_PREFS: StoredPrefs = {
  mode: WinGoMode.M1,
  activeEngine: EngineId.CONSENSUS,
  theme: 'cream',
  soundEnabled: true,
  resultPopupEnabled: true,
  vibrateEnabled: true,
};

function loadStoredPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      mode: Object.values(WinGoMode).includes(parsed.mode as WinGoMode)
        ? (parsed.mode as WinGoMode)
        : DEFAULT_PREFS.mode,
      activeEngine: Object.values(EngineId).includes(parsed.activeEngine as EngineId)
        ? (parsed.activeEngine as EngineId)
        : DEFAULT_PREFS.activeEngine,
      theme:
        parsed.theme === 'cream' ||
        parsed.theme === 'mint' ||
        parsed.theme === 'sky' ||
        parsed.theme === 'dark'
          ? parsed.theme
          : DEFAULT_PREFS.theme,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : DEFAULT_PREFS.soundEnabled,
      resultPopupEnabled:
        typeof parsed.resultPopupEnabled === 'boolean'
          ? parsed.resultPopupEnabled
          : DEFAULT_PREFS.resultPopupEnabled,
      vibrateEnabled:
        typeof parsed.vibrateEnabled === 'boolean'
          ? parsed.vibrateEnabled
          : DEFAULT_PREFS.vibrateEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function getSmoothSecondsLeft(intervalSeconds: number): number {
  const nowSec = Math.floor(Date.now() / 1000);
  return intervalSeconds - 1 - (nowSec % intervalSeconds);
}

function triggerHaptic(enabled: boolean, pattern: number | number[] = 25): void {
  if (!enabled) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore unsupported browsers
  }
}

export default function App() {
  const initialPrefs = useMemo(() => loadStoredPrefs(), []);

  const [mode, setMode] = useState<WinGoMode>(initialPrefs.mode);
  const [activeEngine, setActiveEngine] = useState<EngineId>(initialPrefs.activeEngine);
  const [theme, setTheme] = useState<PaperTheme>(initialPrefs.theme);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialPrefs.soundEnabled);
  const [resultPopupEnabled, setResultPopupEnabled] = useState<boolean>(
    initialPrefs.resultPopupEnabled,
  );
  const [vibrateEnabled, setVibrateEnabled] = useState<boolean>(initialPrefs.vibrateEnabled);
  const [activeTab, setActiveTab] = useState<ViewTab>(ViewTab.LIVE);

  const [drawsByMode, setDrawsByMode] = useState<Record<WinGoMode, DrawRecord[]>>(() => ({
    [WinGoMode.S30]: loadStoredDraws(WinGoMode.S30),
    [WinGoMode.M1]: loadStoredDraws(WinGoMode.M1),
    [WinGoMode.M3]: loadStoredDraws(WinGoMode.M3),
    [WinGoMode.M5]: loadStoredDraws(WinGoMode.M5),
  }));

  const [logs, setLogs] = useState<PredictionLogEntry[]>([]);
  const [toast, setToast] = useState<{text: string; tone: 'info' | 'warn'} | null>(null);
  const [resultPopupEntry, setResultPopupEntry] = useState<PredictionLogEntry | null>(null);
  const [confirmAction, setConfirmAction] = useState<'clear_history' | 'reset_settings' | null>(
    null,
  );
  const [clockText, setClockText] = useState<string>(() => formatClock(Date.now()));

  const intervalSeconds = useMemo(
    () => MODE_OPTIONS.find((m) => m.id === mode)?.seconds ?? 60,
    [mode],
  );

  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    getSmoothSecondsLeft(intervalSeconds),
  );

  const lastIssueRef = useRef<Record<string, string>>({});
  const lastBucketRef = useRef<number>(-1);
  const toastTimerRef = useRef<number | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const clearedIssuesRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((text: string, tone: 'info' | 'warn' = 'info') => {
    setToast({text, tone});
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2000);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    try {
      const prefs: StoredPrefs = {
        mode,
        activeEngine,
        theme,
        soundEnabled,
        resultPopupEnabled,
        vibrateEnabled,
      };
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [mode, activeEngine, theme, soundEnabled, resultPopupEnabled, vibrateEnabled]);

  const currentDraws = drawsByMode[mode];

  const fetchModeData = useCallback(
    async (targetMode: WinGoMode, force = false) => {
      try {
        const res = await fetch(`/api/wingo/${targetMode}${force ? '?force=1' : ''}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const payload = (await res.json()) as ApiResponse;
        if (payload.error && payload.list.length === 0) {
          showToast(payload.error.toUpperCase(), 'warn');
        }

        const incoming = Array.isArray(payload.list) ? payload.list : [];
        if (incoming.length > 0) {
          const newestIssue = incoming[0].issueNumber;
          const prevIssue = lastIssueRef.current[targetMode];
          if (prevIssue && newestIssue !== prevIssue) {
            if (soundEnabled) playTone('draw');
            triggerHaptic(vibrateEnabled, 30);
          }
          lastIssueRef.current[targetMode] = newestIssue;

          setDrawsByMode((prev) => {
            const merged = mergeDraws(prev[targetMode], incoming);
            try {
              localStorage.setItem(STORAGE_DRAWS_PREFIX + targetMode, JSON.stringify(merged));
            } catch {
              // ignore
            }
            return {...prev, [targetMode]: merged};
          });

          setLogs((prev) => {
            const prevPending = new Map(
              prev.filter((p) => p.status === 'PENDING').map((p) => [p.id, p]),
            );
            const settled = settleLogEntries(prev, incoming);
            if (hasHydratedRef.current) {
              const newlySettled = settled.find(
                (entry) =>
                  entry.mode === targetMode &&
                  entry.status !== 'PENDING' &&
                  prevPending.has(entry.id),
              );
              if (newlySettled) {
                if (resultPopupEnabled) {
                  setResultPopupEntry(newlySettled);
                }
                if (
                  soundEnabled &&
                  (newlySettled.status === 'WIN' || newlySettled.status === 'EXACT')
                ) {
                  playTone('win');
                }
                triggerHaptic(
                  vibrateEnabled,
                  newlySettled.status === 'LOSS' ? [40, 40] : [35, 30, 50],
                );
              }
            }
            return settled;
          });
        }
        hasHydratedRef.current = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'CONNECTION FAILED';
        showToast(`API ERROR: ${msg.toUpperCase()}`, 'warn');
      }
    },
    [soundEnabled, resultPopupEnabled, vibrateEnabled, showToast],
  );

  useEffect(() => {
    lastBucketRef.current = Math.floor(Date.now() / 1000 / intervalSeconds);
    void fetchModeData(mode, true);
  }, [mode, intervalSeconds, fetchModeData]);

  // Smooth monotonic wall-clock timer
  useEffect(() => {
    let timers: number[] = [];

    const tick = () => {
      const now = Date.now();
      const nowSec = Math.floor(now / 1000);
      const bucket = Math.floor(nowSec / intervalSeconds);
      const rem = intervalSeconds - 1 - (nowSec % intervalSeconds);

      setClockText(formatClock(now));
      setSecondsLeft(rem);

      if (lastBucketRef.current !== -1 && bucket !== lastBucketRef.current) {
        lastBucketRef.current = bucket;
        timers.forEach((id) => window.clearTimeout(id));
        timers = [
          window.setTimeout(() => void fetchModeData(mode, true), 1500),
          window.setTimeout(() => void fetchModeData(mode, true), 4500),
          window.setTimeout(() => void fetchModeData(mode, true), 9000),
        ];
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => {
      window.clearInterval(id);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [intervalSeconds, mode, fetchModeData]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void fetchModeData(mode, false);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [mode, fetchModeData]);

  const allSignals = useMemo(() => {
    const out = {} as Record<EngineId, PredictionSignal>;
    for (const eng of ENGINE_CATALOG) {
      out[eng.id] = generatePrediction(currentDraws, eng.id, FIXED_SAMPLE_WINDOW);
    }
    return out;
  }, [currentDraws]);

  const allStats = useMemo(() => {
    const out = {} as Record<EngineId, EngineBacktestStats>;
    for (const eng of ENGINE_CATALOG) {
      out[eng.id] = backtestEngine(currentDraws, eng.id, FIXED_SAMPLE_WINDOW);
    }
    return out;
  }, [currentDraws]);

  const activeSignal = allSignals[activeEngine];
  const activeEngineMeta =
    ENGINE_CATALOG.find((e) => e.id === activeEngine) ?? ENGINE_CATALOG[0];

  const modeHistory = useMemo(
    () =>
      logs
        .filter((item) => item.mode === mode)
        .sort((a, b) =>
          a.issueNumber === b.issueNumber ? 0 : a.issueNumber > b.issueNumber ? -1 : 1,
        ),
    [logs, mode],
  );

  useEffect(() => {
    if (activeSignal.issueNumber === 'PENDING') return;
    const entryId = `${mode}_${activeSignal.issueNumber}`;
    if (clearedIssuesRef.current.has(entryId)) return;

    setLogs((prev) => {
      const existingIdx = prev.findIndex((p) => p.id === entryId);
      if (existingIdx !== -1) {
        const existing = prev[existingIdx];
        // Only update in place while still PENDING/WAIT (e.g. user switched engine)
        if (
          existing.status === 'PENDING' &&
          (existing.engineId !== activeEngine ||
            existing.predictedSide !== activeSignal.predictedSide ||
            existing.predictedNumber !== activeSignal.predictedNumber ||
            existing.backupNumber !== activeSignal.backupNumber)
        ) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...existing,
            engineId: activeEngine,
            predictedSide: activeSignal.predictedSide,
            predictedNumber: activeSignal.predictedNumber,
            backupNumber: activeSignal.backupNumber,
            predictedColor: activeSignal.predictedColor,
            confidence: activeSignal.confidence,
            ticketCode: activeSignal.ticketCode,
          };
          return updated;
        }
        return prev;
      }

      const entry: PredictionLogEntry = {
        id: entryId,
        mode,
        issueNumber: activeSignal.issueNumber,
        engineId: activeEngine,
        predictedSide: activeSignal.predictedSide,
        predictedNumber: activeSignal.predictedNumber,
        backupNumber: activeSignal.backupNumber,
        predictedColor: activeSignal.predictedColor,
        confidence: activeSignal.confidence,
        unitMultiplier: 1,
        ticketCode: activeSignal.ticketCode,
        createdAt: Date.now(),
        locked: false,
        status: 'PENDING',
      };
      return [entry, ...prev].slice(0, 200);
    });
  }, [
    mode,
    activeSignal.issueNumber,
    activeEngine,
    activeSignal.predictedSide,
    activeSignal.predictedNumber,
    activeSignal.backupNumber,
    activeSignal.predictedColor,
    activeSignal.confidence,
    activeSignal.ticketCode,
  ]);

  const handleCycleEngine = useCallback(() => {
    const idx = ENGINE_CATALOG.findIndex((e) => e.id === activeEngine);
    const next = ENGINE_CATALOG[(idx + 1) % ENGINE_CATALOG.length];
    setActiveEngine(next.id);
    if (soundEnabled) playTone('click');
    triggerHaptic(vibrateEnabled, 20);
    showToast(`ENGINE: ${next.shortName}`);
  }, [activeEngine, soundEnabled, vibrateEnabled, showToast]);

  const handleSelectEngine = useCallback(
    (eng: EngineId) => {
      setActiveEngine(eng);
      if (soundEnabled) playTone('click');
      triggerHaptic(vibrateEnabled, 20);
      const meta = ENGINE_CATALOG.find((e) => e.id === eng);
      if (meta) showToast(`ENGINE: ${meta.shortName}`);
    },
    [soundEnabled, vibrateEnabled, showToast],
  );

  const handleConfirmClearHistory = useCallback(() => {
    const activeEntryId =
      activeSignal.issueNumber !== 'PENDING' ? `${mode}_${activeSignal.issueNumber}` : null;

    if (activeEntryId) {
      clearedIssuesRef.current.delete(activeEntryId);
    }

    setLogs((prev) => {
      const otherModes = prev.filter((item) => item.mode !== mode);
      if (!activeEntryId) return otherModes;

      const currentActiveRow: PredictionLogEntry = {
        id: activeEntryId,
        mode,
        issueNumber: activeSignal.issueNumber,
        engineId: activeEngine,
        predictedSide: activeSignal.predictedSide,
        predictedNumber: activeSignal.predictedNumber,
        backupNumber: activeSignal.backupNumber,
        predictedColor: activeSignal.predictedColor,
        confidence: activeSignal.confidence,
        unitMultiplier: 1,
        ticketCode: activeSignal.ticketCode,
        createdAt: Date.now(),
        locked: false,
        status: 'PENDING',
      };
      return [currentActiveRow, ...otherModes];
    });
    try {
      localStorage.removeItem(STORAGE_LOGS_KEY);
    } catch {
      // ignore
    }
    setConfirmAction(null);
    if (soundEnabled) playTone('click');
    triggerHaptic(vibrateEnabled, 30);
    showToast('HISTORY CLEARED');
  }, [mode, activeEngine, activeSignal, soundEnabled, vibrateEnabled, showToast]);

  const handleConfirmResetSettings = useCallback(() => {
    setMode(DEFAULT_PREFS.mode);
    setActiveEngine(DEFAULT_PREFS.activeEngine);
    setTheme(DEFAULT_PREFS.theme);
    setSoundEnabled(DEFAULT_PREFS.soundEnabled);
    setResultPopupEnabled(DEFAULT_PREFS.resultPopupEnabled);
    setVibrateEnabled(DEFAULT_PREFS.vibrateEnabled);
    setConfirmAction(null);
    if (DEFAULT_PREFS.soundEnabled) playTone('click');
    triggerHaptic(DEFAULT_PREFS.vibrateEnabled, 30);
    showToast('RESET DONE');
  }, [showToast]);

  const handleDeleteEntry = useCallback(
    (id: string) => {
      setLogs((prev) => prev.filter((item) => item.id !== id || item.status === 'PENDING'));
      showToast('DELETED');
    },
    [showToast],
  );

  const switchTab = useCallback(
    (tab: ViewTab) => {
      setActiveTab(tab);
      if (soundEnabled) playTone('click');
      triggerHaptic(vibrateEnabled, 15);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [soundEnabled, vibrateEnabled],
  );

  return (
    <div className="mdt-grid-bg min-h-screen flex flex-col paper-ink-text">
      {/* Top Bar: NEXORA Wordmark + Small Live Clock */}
      <header className="sticky top-0 z-30 paper-topbar">
        <div className="max-w-[1040px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => switchTab(ViewTab.LIVE)}
            className="text-xl sm:text-2xl font-bold tracking-[0.16em] paper-ink-text whitespace-nowrap shrink-0 cursor-pointer"
          >
            NEXORA
          </button>

          <div
            aria-label="CURRENT TIME"
            className="px-2.5 py-1 rounded-lg border-2 border-[var(--paper-ink)] paper-tint-bg font-mono text-xs font-bold tracking-wider paper-ink-text tabular-nums whitespace-nowrap shrink-0"
          >
            {clockText}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1040px] w-full mx-auto px-3.5 sm:px-5 pt-4 pb-24 space-y-4">
        {activeTab === ViewTab.LIVE && (
          <div className="max-w-[520px] w-full mx-auto space-y-4 pt-2 sm:pt-4">
            <div className="grid grid-cols-4 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const active = opt.id === mode;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMode(opt.id);
                      if (soundEnabled) playTone('click');
                      triggerHaptic(vibrateEnabled, 18);
                      showToast(`MARKET: ${opt.shortLabel}`);
                    }}
                    className={`mdt-btn min-h-[42px] px-1 py-1.5 rounded-xl text-xs font-bold tracking-[0.08em] whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#7DD3FC] text-[#16161A]'
                        : 'bg-white text-[#16161A] hover:bg-[#F3E9CF]'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <TicketCard
              mode={mode}
              signal={activeSignal}
              engineMeta={activeEngineMeta}
              secondsLeft={secondsLeft}
              intervalSeconds={intervalSeconds}
              onCycleEngine={handleCycleEngine}
            />
          </div>
        )}

        {activeTab === ViewTab.HISTORY && (
          <HistoryLedger
            entries={modeHistory}
            onRequestClearAll={() => setConfirmAction('clear_history')}
            onDeleteEntry={handleDeleteEntry}
          />
        )}

        {activeTab === ViewTab.ENGINES && (
          <EngineMatrix
            activeEngine={activeEngine}
            allStats={allStats}
            allSignals={allSignals}
            onSelectEngine={(eng) => {
              handleSelectEngine(eng);
              switchTab(ViewTab.LIVE);
            }}
          />
        )}

        {activeTab === ViewTab.SETTINGS && (
          <SettingsPanel
            mode={mode}
            activeEngine={activeEngine}
            theme={theme}
            soundEnabled={soundEnabled}
            resultPopupEnabled={resultPopupEnabled}
            vibrateEnabled={vibrateEnabled}
            onSelectMode={(m) => {
              setMode(m);
              if (soundEnabled) playTone('click');
              triggerHaptic(vibrateEnabled, 18);
              showToast(`MARKET: ${m.replace('WinGo_', '')}`);
            }}
            onSelectEngine={handleSelectEngine}
            onSelectTheme={(nextTheme) => {
              setTheme(nextTheme);
              if (soundEnabled) playTone('click');
              triggerHaptic(vibrateEnabled, 18);
              showToast(`THEME: ${nextTheme.toUpperCase()}`);
            }}
            onToggleSound={() => {
              setSoundEnabled((v) => {
                const next = !v;
                if (next) playTone('click');
                showToast(`SOUND: ${next ? 'ON' : 'OFF'}`);
                return next;
              });
            }}
            onToggleResultPopup={() => {
              setResultPopupEnabled((v) => {
                const next = !v;
                if (soundEnabled) playTone('click');
                showToast(`POPUP: ${next ? 'ON' : 'OFF'}`);
                return next;
              });
            }}
            onToggleVibrate={() => {
              setVibrateEnabled((v) => {
                const next = !v;
                if (next) triggerHaptic(true, 25);
                showToast(`VIBRATE: ${next ? 'ON' : 'OFF'}`);
                return next;
              });
            }}
            onRequestReset={() => setConfirmAction('reset_settings')}
          />
        )}
      </main>

      {/* Floating Cartoon Paper Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
        >
          <div
            className={`animate-paper-pop px-4 py-2 rounded-xl border-2 border-[#16161A] shadow-[3px_3px_0px_#16161A] text-xs font-bold tracking-[0.1em] text-[#16161A] whitespace-nowrap ${
              toast.tone === 'warn' ? 'bg-[#FDA4AF]' : 'bg-[#FDE68A]'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Result Popup (WINN / JACK / LOSS) */}
      {resultPopupEntry && (
        <ResultPopup
          entry={resultPopupEntry}
          onClose={() => setResultPopupEntry(null)}
        />
      )}

      {/* Confirmation Popups */}
      {confirmAction === 'clear_history' && (
        <ConfirmPopup
          title="CLEAR HISTORY"
          message="DELETE ALL SAVED HISTORY?"
          confirmLabel="CLEAR"
          confirmTone="red"
          onConfirm={handleConfirmClearHistory}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {confirmAction === 'reset_settings' && (
        <ConfirmPopup
          title="RESET SETTINGS"
          message="RESET ALL SETTINGS TO DEFAULT?"
          confirmLabel="RESET"
          confirmTone="amber"
          onConfirm={handleConfirmResetSettings}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {/* Fixed Bottom Navigation */}
      <nav
        aria-label="BOTTOM NAVIGATION"
        className="paper-bottom-nav fixed bottom-0 inset-x-0 z-40"
      >
        <div className="max-w-[640px] mx-auto px-3 py-2 grid grid-cols-4 gap-2">
          {BOTTOM_NAV_ITEMS.map(({id, label, activeBg, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                className={`mdt-btn min-h-[48px] px-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active
                    ? `${activeBg} text-[#16161A] -translate-y-0.5`
                    : 'bg-white text-[#52525B] hover:text-[#16161A]'
                }`}
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.5} />
                <span className="text-[10px] sm:text-[11px] font-bold tracking-[0.06em] whitespace-nowrap leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
