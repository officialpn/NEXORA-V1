export enum WinGoMode {
  S30 = 'WinGo_30S',
  M1 = 'WinGo_1M',
  M3 = 'WinGo_3M',
  M5 = 'WinGo_5M',
}

export enum EngineId {
  CONSENSUS = 'CONSENSUS',
  TREND = 'TREND',
  ANTI_TREND = 'ANTI_TREND',
  MARKOV = 'MARKOV',
  COLD_GAP = 'COLD_GAP',
  SUM_DELTA = 'SUM_DELTA',
}

export enum SideLabel {
  BIG = 'BIG',
  SMALL = 'SMALL',
}

export enum ViewTab {
  LIVE = 'LIVE',
  HISTORY = 'HISTORY',
  ENGINES = 'ENGINES',
  SETTINGS = 'SETTINGS',
}

export interface DrawRecord {
  issueNumber: string;
  number: number;
  color: string;
  size: SideLabel;
  premium: string;
  fetchedAt: number;
}

export interface ApiResponse {
  mode: WinGoMode;
  intervalSeconds: number;
  serviceTime: number;
  fetchedAt: number;
  cachedCount: number;
  error: string | null;
  sourceUrl: string;
  list: DrawRecord[];
}

export interface EngineMeta {
  id: EngineId;
  shortName: string;
  title: string;
  formula: string;
  description: string;
}

export interface PredictionSignal {
  issueNumber: string;
  engineId: EngineId;
  predictedSide: SideLabel;
  predictedNumber: number;
  backupNumber: number;
  thirdNumber: number;
  predictedColor: string;
  bigProbability: number;
  smallProbability: number;
  confidence: number;
  sampleSize: number;
  reasons: string[];
  generatedAt: number;
  ticketCode: string;
}

export interface EngineBacktestStats {
  engineId: EngineId;
  totalTested: number;
  sideWins: number;
  sideLosses: number;
  exactNumberHits: number;
  winRate: number;
  exactRate: number;
  currentStreak: number;
  currentStreakType: 'WIN' | 'LOSS' | 'NONE';
  maxWinStreak: number;
  recentOutcomes: Array<'W' | 'L'>;
}

export interface NumberStat {
  digit: number;
  size: SideLabel;
  color: string;
  count: number;
  percentage: number;
  gap: number;
  isHot: boolean;
  isCold: boolean;
  nextCounts: number[];
  nextBigCount: number;
  nextSmallCount: number;
}

export interface PredictionLogEntry {
  id: string;
  mode: WinGoMode;
  issueNumber: string;
  engineId: EngineId;
  predictedSide: SideLabel;
  predictedNumber: number;
  backupNumber: number;
  predictedColor: string;
  confidence: number;
  unitMultiplier: number;
  ticketCode: string;
  createdAt: number;
  locked: boolean;
  status: 'PENDING' | 'WIN' | 'EXACT' | 'LOSS';
  actualNumber?: number;
  actualSide?: SideLabel;
  actualColor?: string;
}
