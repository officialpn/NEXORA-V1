import {
  Bell,
  BellOff,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {ENGINE_CATALOG, MODE_OPTIONS} from '../lib/predictionEngine';
import {EngineId, WinGoMode} from '../types/wingo';

export type PaperTheme = 'cream' | 'mint' | 'sky' | 'dark';

interface SettingsPanelProps {
  mode: WinGoMode;
  activeEngine: EngineId;
  theme: PaperTheme;
  soundEnabled: boolean;
  resultPopupEnabled: boolean;
  vibrateEnabled: boolean;
  onSelectMode: (mode: WinGoMode) => void;
  onSelectEngine: (engineId: EngineId) => void;
  onSelectTheme: (theme: PaperTheme) => void;
  onToggleSound: () => void;
  onToggleResultPopup: () => void;
  onToggleVibrate: () => void;
  onRequestReset: () => void;
}

const THEME_OPTIONS: Array<{id: PaperTheme; label: string; swatch: string}> = [
  {id: 'cream', label: 'CREAM', swatch: 'bg-[#FAF3E0]'},
  {id: 'mint', label: 'MINT', swatch: 'bg-[#D1FAE5]'},
  {id: 'sky', label: 'SKY', swatch: 'bg-[#DBEAFE]'},
  {id: 'dark', label: 'DARK', swatch: 'bg-[#262836]'},
];

export function SettingsPanel({
  mode,
  activeEngine,
  theme,
  soundEnabled,
  resultPopupEnabled,
  vibrateEnabled,
  onSelectMode,
  onSelectEngine,
  onSelectTheme,
  onToggleSound,
  onToggleResultPopup,
  onToggleVibrate,
  onRequestReset,
}: SettingsPanelProps) {
  return (
    <section className="mdt-panel rounded-2xl p-5 space-y-6 max-w-[680px] mx-auto">
      <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-dashed border-[var(--paper-ink)]/25">
        <h2 className="text-lg font-bold tracking-[0.1em] paper-ink-text">
          SETTINGS
        </h2>
        <button
          type="button"
          onClick={onRequestReset}
          className="mdt-btn min-h-[36px] px-3 py-1 rounded-xl bg-[#FFE4E6] hover:bg-[#FDA4AF] text-[#16161A] text-xs font-bold tracking-[0.08em] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>RESET</span>
        </button>
      </div>

      {/* Theme Switcher */}
      <div>
        <div className="text-xs font-bold tracking-[0.1em] paper-muted-text mb-2.5">
          THEME
        </div>
        <div className="grid grid-cols-4 gap-2">
          {THEME_OPTIONS.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTheme(t.id)}
                className={`mdt-btn min-h-[46px] px-2 py-2 rounded-xl flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                  active ? 'bg-[#7DD3FC] text-[#16161A]' : 'bg-white text-[#16161A]'
                }`}
              >
                <span
                  className={`h-4 w-8 rounded-full border-2 border-[#16161A] ${t.swatch}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-bold tracking-[0.06em]">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Market */}
      <div>
        <div className="text-xs font-bold tracking-[0.1em] paper-muted-text mb-2.5">
          MARKET
        </div>
        <div className="grid grid-cols-4 gap-2">
          {MODE_OPTIONS.map((opt) => {
            const active = opt.id === mode;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectMode(opt.id)}
                className={`mdt-btn min-h-[42px] px-2 py-2 rounded-xl text-xs font-bold tracking-[0.08em] cursor-pointer ${
                  active ? 'bg-[#7DD3FC] text-[#16161A]' : 'bg-white text-[#16161A]'
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Engine */}
      <div>
        <div className="text-xs font-bold tracking-[0.1em] paper-muted-text mb-2.5">
          ENGINE
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ENGINE_CATALOG.map((eng) => {
            const active = eng.id === activeEngine;
            return (
              <button
                key={eng.id}
                type="button"
                onClick={() => onSelectEngine(eng.id)}
                className={`mdt-btn min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold tracking-[0.06em] truncate cursor-pointer ${
                  active ? 'bg-[#FBBF24] text-[#16161A]' : 'bg-white text-[#16161A]'
                }`}
              >
                {eng.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles */}
      <div className="space-y-2.5 pt-2 border-t-2 border-dashed border-[var(--paper-ink)]/25">
        <div className="paper-card-sm rounded-xl p-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold tracking-[0.1em] paper-ink-text">
            SOUND
          </span>
          <button
            type="button"
            onClick={onToggleSound}
            className={`mdt-btn min-h-[38px] min-w-[78px] px-3 py-1 rounded-xl text-xs font-bold tracking-[0.08em] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              soundEnabled ? 'bg-[#4ADE80] text-[#052212]' : 'bg-[#E4E4E7] text-[#16161A]'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="paper-card-sm rounded-xl p-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold tracking-[0.1em] paper-ink-text">
            RESULT POPUP
          </span>
          <button
            type="button"
            onClick={onToggleResultPopup}
            className={`mdt-btn min-h-[38px] min-w-[78px] px-3 py-1 rounded-xl text-xs font-bold tracking-[0.08em] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              resultPopupEnabled ? 'bg-[#7DD3FC] text-[#0C1824]' : 'bg-[#E4E4E7] text-[#16161A]'
            }`}
          >
            {resultPopupEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>{resultPopupEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <div className="paper-card-sm rounded-xl p-3 flex items-center justify-between gap-3">
          <span className="text-xs font-bold tracking-[0.1em] paper-ink-text">
            VIBRATE
          </span>
          <button
            type="button"
            onClick={onToggleVibrate}
            className={`mdt-btn min-h-[38px] min-w-[78px] px-3 py-1 rounded-xl text-xs font-bold tracking-[0.08em] inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              vibrateEnabled ? 'bg-[#FBBF24] text-[#1F1400]' : 'bg-[#E4E4E7] text-[#16161A]'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{vibrateEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
