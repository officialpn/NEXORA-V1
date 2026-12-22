import {
  DrawRecord,
  EngineBacktestStats,
  EngineId,
  EngineMeta,
  NumberStat,
  PredictionLogEntry,
  PredictionSignal,
  SideLabel,
  WinGoMode,
} from '../types/wingo';

export const MODE_OPTIONS: Array<{
  id: WinGoMode;
  label: string;
  shortLabel: string;
  seconds: number;
}> = [
  {id: WinGoMode.S30, label: 'WINGO 30S', shortLabel: '30S', seconds: 30},
  {id: WinGoMode.M1, label: 'WINGO 1M', shortLabel: '1M', seconds: 60},
  {id: WinGoMode.M3, label: 'WINGO 3M', shortLabel: '3M', seconds: 180},
  {id: WinGoMode.M5, label: 'WINGO 5M', shortLabel: '5M', seconds: 300},
];

export const ENGINE_CATALOG: EngineMeta[] = [
  {
    id: EngineId.CONSENSUS,
    shortName: 'CONSENSUS',
    title: 'CONSENSUS MDT',
    formula: 'WEIGHTED 5-ENGINE ENSEMBLE',
    description: 'COMBINES TREND, REVERSION, MARKOV, GAP, AND SUM DELTA SCORES.',
  },
  {
    id: EngineId.TREND,
    shortName: 'TREND',
    title: 'TREND FOLLOW',
    formula: 'EMA MOMENTUM + STREAK',
    description: 'FOLLOWS SHORT-TERM BIG/SMALL MOMENTUM AND DOMINANT SIDE RUNS.',
  },
  {
    id: EngineId.ANTI_TREND,
    shortName: 'ANTI-TREND',
    title: 'ANTI-TREND',
    formula: 'MEAN REVERSION FLIP',
    description: 'COUNTERS STREAKS OF 3+ AND OVER-REPRESENTED BIG/SMALL RATIOS.',
  },
  {
    id: EngineId.MARKOV,
    shortName: 'MARKOV',
    title: 'MARKOV CHAIN',
    formula: '1ST & 2ND ORDER TRANSITION',
    description: 'TRACKS WHAT ACTUALLY FOLLOWED THE LATEST DRAW OUTCOMES.',
  },
  {
    id: EngineId.COLD_GAP,
    shortName: 'COLD GAP',
    title: 'COLD GAP',
    formula: 'DROUGHT + ABSENCE WEIGHT',
    description: 'TARGETS THE LONGEST ABSENT SIDE AND HIGHEST-GAP NUMBERS.',
  },
  {
    id: EngineId.SUM_DELTA,
    shortName: 'SUM DELTA',
    title: 'SUM DELTA',
    formula: 'MOD-10 ISSUE + DIGIT MIRROR',
    description: 'APPLIES MODULAR SUM OF PREVIOUS DIGITS AND ISSUE TAIL DIGIT.',
  },
];

export function getColorForNumber(num: number): string {
  if (num === 0) return 'red,violet';
  if (num === 5) return 'green,violet';
  return num % 2 === 0 ? 'red' : 'green';
}

export function getSideForNumber(num: number): SideLabel {
  return num >= 5 ? SideLabel.BIG : SideLabel.SMALL;
}

export function computeNextIssueNumber(latestIssue: string): string {
  try {
    return (BigInt(latestIssue) + 1n).toString();
  } catch {
    const parsed = Number(latestIssue);
    return Number.isFinite(parsed) ? String(parsed + 1) : latestIssue;
  }
}

export function buildTicketCode(issueNumber: string, engineId: EngineId, num: number): string {
  const tail = issueNumber.slice(-5);
  const tag = engineId.slice(0, 3);
  return `TX-${tag}-${tail}-${num}`;
}

export function getSideStreak(drawsNewestFirst: DrawRecord[]): {
  side: SideLabel;
  length: number;
} {
  if (drawsNewestFirst.length === 0) {
    return {side: SideLabel.BIG, length: 0};
  }
  const firstSide = drawsNewestFirst[0].size;
  let length = 1;
  for (let i = 1; i < drawsNewestFirst.length; i++) {
    if (drawsNewestFirst[i].size === firstSide) {
      length++;
    } else {
      break;
    }
  }
  return {side: firstSide, length};
}

export function getColorStreak(drawsNewestFirst: DrawRecord[]): {
  color: string;
  length: number;
} {
  if (drawsNewestFirst.length === 0) {
    return {color: 'GREEN', length: 0};
  }
  const primary = drawsNewestFirst[0].color.includes('green') ? 'GREEN' : 'RED';
  let length = 1;
  for (let i = 1; i < drawsNewestFirst.length; i++) {
    const current = drawsNewestFirst[i].color.includes('green') ? 'GREEN' : 'RED';
    if (current === primary) {
      length++;
    } else {
      break;
    }
  }
  return {color: primary, length};
}

function clampProb(value: number): number {
  return Math.max(12, Math.min(88, Math.round(value)));
}

function deterministicPhase(issueNumber: string, digit: number, latestNum: number, prevNum: number): number {
  let tail = 0;
  for (let i = Math.max(0, issueNumber.length - 6); i < issueNumber.length; i++) {
    tail = (tail * 31 + (issueNumber.charCodeAt(i) - 48)) % 997;
  }
  const hash = (tail * 17 + digit * 53 + latestNum * 29 + prevNum * 13) % 100;
  return hash / 100; // 0.00 - 0.99
}

function scoreCandidatesForSide(
  candidates: number[],
  baseScores: number[],
  drawsNewestFirst: DrawRecord[],
  issueNumber: string,
): number[] {
  const n = drawsNewestFirst.length;
  const lastNum = n > 0 ? drawsNewestFirst[0].number : 0;
  const prevNum = n > 1 ? drawsNewestFirst[1].number : lastNum;

  const maxBase = Math.max(...candidates.map((d) => baseScores[d]), 1);
  const minBase = Math.min(...candidates.map((d) => baseScores[d]), 0);
  const spread = Math.max(0.5, maxBase - minBase);

  return candidates.map((d) => {
    // Normalize base engine score to 0..10 so no single drought metric locks forever
    let score = ((baseScores[d] - minBase) / spread) * 6.0;

    if (n > 0) {
      let gap = n;
      for (let i = 0; i < n; i++) {
        if (drawsNewestFirst[i].number === d) {
          gap = i;
          break;
        }
      }
      // Smooth bell-curve gap bonus (sweet spot 3-8 draws; prevents permanent stuck drought lock)
      if (gap >= 3 && gap <= 8) {
        score += 1.4;
      } else if (gap === 2 || gap === 9 || gap === 10) {
        score += 0.6;
      } else if (gap === 0) {
        // Strong immediate repeat damping on the digit that just appeared
        score -= 2.0;
      } else if (gap > 10) {
        // Gentle cap instead of runaway bonus so stuck cold digits don't repeat endlessly
        score += 0.35;
      }
    }

    // Dynamic period-aware tie-breaker so close candidates rotate cleanly every draw
    const phase = deterministicPhase(issueNumber, d, lastNum, prevNum);
    score += phase * 3.2;

    return score;
  });
}

function rankNumbersForSide(
  side: SideLabel,
  scores: number[],
  drawsNewestFirst: DrawRecord[],
  nextIssue: string,
  prevPickedNums: Set<number> = new Set(),
): {primary: number; backup: number; third: number} {
  const candidates = side === SideLabel.BIG ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4];
  const scoredList = scoreCandidatesForSide(candidates, scores, drawsNewestFirst, nextIssue);

  const smartScores: Record<number, number> = {};
  candidates.forEach((d, idx) => {
    let val = scoredList[idx];
    // Apply cooldown penalty to digits picked in the immediately preceding prediction
    if (prevPickedNums.has(d)) {
      val -= 3.8;
    }
    smartScores[d] = val;
  });

  const sorted = [...candidates].sort((a, b) => smartScores[b] - smartScores[a] || a - b);
  const primary = sorted[0];

  // Pick a distinct complementary partner favoring different color when competitive
  const primaryColor = getColorForNumber(primary).split(',')[0];
  let backup = sorted[1];
  for (let i = 1; i < sorted.length; i++) {
    const candidate = sorted[i];
    const candColor = getColorForNumber(candidate).split(',')[0];
    if (candColor !== primaryColor && smartScores[sorted[1]] - smartScores[candidate] <= 1.2) {
      backup = candidate;
      break;
    }
  }

  const third = sorted.find((d) => d !== primary && d !== backup) ?? sorted[2];
  return {primary, backup, third};
}

function computeRawScores(
  draws: DrawRecord[],
  engineId: EngineId,
  nextIssue: string,
): {bigScore: number; numberScores: number[]; reasons: string[]} {
  // draws[0] is newest
  const n = draws.length;
  const numScores = new Array<number>(10).fill(1);
  const reasons: string[] = [];

  if (n === 0) {
    return {
      bigScore: 50,
      numberScores: numScores,
      reasons: ['WAITING FOR LIVE API DRAWS'],
    };
  }

  const latest = draws[0];
  const prev = draws[1] ?? latest;
  const counts = new Array<number>(10).fill(0);
  const gaps = new Array<number>(10).fill(n);

  for (let i = 0; i < n; i++) {
    const d = draws[i].number;
    counts[d]++;
    if (gaps[d] === n) {
      gaps[d] = i;
    }
  }

  const streak = getSideStreak(draws);
  const last5 = draws.slice(0, Math.min(5, n));
  const last5Big = last5.filter((d) => d.size === SideLabel.BIG).length;
  const last10 = draws.slice(0, Math.min(10, n));
  const last10Big = last10.filter((d) => d.size === SideLabel.BIG).length;
  const totalBig = draws.filter((d) => d.size === SideLabel.BIG).length;
  const bigRatio = (totalBig / n) * 100;

  // Build transition counts from oldest -> newest
  const sideAfterSide: Record<SideLabel, {BIG: number; SMALL: number}> = {
    [SideLabel.BIG]: {BIG: 0, SMALL: 0},
    [SideLabel.SMALL]: {BIG: 0, SMALL: 0},
  };
  const numAfterNum: number[][] = Array.from({length: 10}, () => new Array<number>(10).fill(0));
  const numAfterSide: Record<SideLabel, number[]> = {
    [SideLabel.BIG]: new Array<number>(10).fill(0),
    [SideLabel.SMALL]: new Array<number>(10).fill(0),
  };

  for (let i = n - 1; i >= 1; i--) {
    const cur = draws[i];
    const nxt = draws[i - 1];
    sideAfterSide[cur.size][nxt.size]++;
    numAfterNum[cur.number][nxt.number]++;
    numAfterSide[cur.size][nxt.number]++;
  }

  // Pair transition (2nd order)
  let pairBig = 0;
  let pairSmall = 0;
  if (n >= 4) {
    const s2 = draws[1].size;
    const s1 = draws[0].size;
    for (let i = n - 1; i >= 2; i--) {
      if (draws[i].size === s2 && draws[i - 1].size === s1) {
        if (draws[i - 2].size === SideLabel.BIG) pairBig++;
        else pairSmall++;
      }
    }
  }

  if (engineId === EngineId.TREND) {
    let emaBig = 0;
    let emaWeight = 0;
    const limit = Math.min(n, 10);
    for (let i = 0; i < limit; i++) {
      const w = Math.pow(0.76, i);
      emaWeight += w;
      if (draws[i].size === SideLabel.BIG) emaBig += w;
    }
    const emaPct = emaWeight > 0 ? (emaBig / emaWeight) * 100 : 50;
    const streakPush = streak.side === SideLabel.BIG ? Math.min(18, streak.length * 4) : -Math.min(18, streak.length * 4);
    const bigScore = clampProb(emaPct * 0.72 + 50 * 0.28 + streakPush * 0.45);

    for (let d = 0; d < 10; d++) {
      const recentFreq = draws.slice(0, Math.min(12, n)).filter((x) => x.number === d).length;
      numScores[d] = recentFreq * 2.5 + (counts[d] / n) * 4 + (d === latest.number ? 0.5 : 0);
    }

    reasons.push(`STREAK: ${streak.length}X ${streak.side}`);
    reasons.push(`LAST ${last5.length} DRAWS: ${last5Big} BIG / ${last5.length - last5Big} SMALL`);
    reasons.push(`EMA MOMENTUM INDEX: ${Math.round(emaPct)}% BIG`);
    return {bigScore, numberScores: numScores, reasons};
  }

  if (engineId === EngineId.ANTI_TREND) {
    const imbalance = 50 - bigRatio; // positive when SMALL has been overdrawn
    const last5Bias = (last5.length - last5Big * 2) * 5;
    let flipBoost = 0;
    if (streak.length >= 2) {
      flipBoost = streak.side === SideLabel.BIG ? -Math.min(24, streak.length * 7) : Math.min(24, streak.length * 7);
    }
    const bigScore = clampProb(50 + imbalance * 0.7 + last5Bias * 0.5 + flipBoost);

    for (let d = 0; d < 10; d++) {
      const expected = n / 10;
      const deficit = Math.max(0, expected - counts[d]);
      numScores[d] = deficit * 2.2 + gaps[d] * 0.45;
    }

    reasons.push(`OVERALL RATIO: ${Math.round(bigRatio)}% BIG / ${Math.round(100 - bigRatio)}% SMALL`);
    reasons.push(
      streak.length >= 2
        ? `REVERSION TRIGGER ON ${streak.length}X ${streak.side} RUN`
        : `BALANCE DRIFT FAVORING ${bigScore >= 50 ? 'BIG' : 'SMALL'}`,
    );
    reasons.push(`LAST ${last10.length}: ${last10Big} BIG VS ${last10.length - last10Big} SMALL`);
    return {bigScore, numberScores: numScores, reasons};
  }

  if (engineId === EngineId.MARKOV) {
    const t1 = sideAfterSide[latest.size];
    const t1Total = t1.BIG + t1.SMALL;
    const t1Pct = t1Total > 0 ? (t1.BIG / t1Total) * 100 : 50;

    const pTotal = pairBig + pairSmall;
    const pPct = pTotal > 0 ? (pairBig / pTotal) * 100 : t1Pct;

    const bigScore = clampProb(t1Pct * 0.45 + pPct * 0.55);

    const row = numAfterNum[latest.number];
    const sideRow = numAfterSide[latest.size];
    for (let d = 0; d < 10; d++) {
      numScores[d] = row[d] * 4 + sideRow[d] * 0.9 + (d === (latest.number + 3) % 10 ? 0.2 : 0);
    }

    reasons.push(`AFTER ${latest.size}: ${t1.BIG} BIG / ${t1.SMALL} SMALL`);
    reasons.push(
      pTotal > 0
        ? `2-STEP (${prev.size}→${latest.size}): ${pairBig}B / ${pairSmall}S`
        : `TRANSITION FALLBACK FROM #${latest.number}`,
    );
    reasons.push(`HISTORY DEPTH: ${n} DRAWS ANALYZED`);
    return {bigScore, numberScores: numScores, reasons};
  }

  if (engineId === EngineId.COLD_GAP) {
    let lastBigGap = n;
    let lastSmallGap = n;
    for (let i = 0; i < n; i++) {
      if (draws[i].size === SideLabel.BIG && lastBigGap === n) lastBigGap = i;
      if (draws[i].size === SideLabel.SMALL && lastSmallGap === n) lastSmallGap = i;
    }
    const maxBigNumGap = Math.max(...[5, 6, 7, 8, 9].map((d) => gaps[d]));
    const maxSmallNumGap = Math.max(...[0, 1, 2, 3, 4].map((d) => gaps[d]));
    const avgBigGap = [5, 6, 7, 8, 9].reduce((acc, d) => acc + gaps[d], 0) / 5;
    const avgSmallGap = [0, 1, 2, 3, 4].reduce((acc, d) => acc + gaps[d], 0) / 5;

    const sideDiff = (lastBigGap - lastSmallGap) * 6;
    const avgDiff = (avgBigGap - avgSmallGap) * 4.5;
    const bigScore = clampProb(50 + sideDiff + avgDiff);

    for (let d = 0; d < 10; d++) {
      numScores[d] = gaps[d] * 1.8 + Math.max(0, n / 10 - counts[d]) * 1.4;
    }

    reasons.push(`AVG BIG GAP: ${avgBigGap.toFixed(1)} · SMALL GAP: ${avgSmallGap.toFixed(1)}`);
    reasons.push(`MAX DROUGHT: BIG ${maxBigNumGap}R / SMALL ${maxSmallNumGap}R`);
    const coldest = gaps
      .map((g, d) => ({d, g}))
      .sort((a, b) => b.g - a.g)
      .slice(0, 2)
      .map((x) => `#${x.d}(${x.g})`)
      .join(' ');
    reasons.push(`COLDEST DIGITS: ${coldest}`);
    return {bigScore, numberScores: numScores, reasons};
  }

  if (engineId === EngineId.SUM_DELTA) {
    const third = draws[2] ?? prev;
    const issueTail = Number(nextIssue.slice(-1)) || 0;
    const issuePrevTail = Number(nextIssue.slice(-2, -1)) || 0;
    const deltaA = (latest.number + prev.number + issueTail) % 10;
    const deltaB = Math.abs(latest.number * 2 - third.number + issuePrevTail) % 10;
    const mirror = (9 - latest.number + 10) % 10;
    const sum3 = (latest.number + prev.number + third.number) % 10;

    const voteBig =
      (deltaA >= 5 ? 1 : -1) * 12 +
      (deltaB >= 5 ? 1 : -1) * 9 +
      (mirror >= 5 ? 1 : -1) * 8 +
      (sum3 >= 5 ? 1 : -1) * 7;

    const bigScore = clampProb(50 + voteBig);
    numScores[deltaA] += 5;
    numScores[deltaB] += 3.8;
    numScores[mirror] += 2.6;
    numScores[sum3] += 2.2;
    for (let d = 0; d < 10; d++) {
      numScores[d] += gaps[d] * 0.12;
    }

    reasons.push(`DELTA SEED (${latest.number}+${prev.number}+${issueTail}) MOD 10 = #${deltaA}`);
    reasons.push(`MIRROR OF #${latest.number} = #${mirror} · 3-SUM MOD 10 = #${sum3}`);
    reasons.push(`SECONDARY VECTOR #${deltaB} (${deltaB >= 5 ? 'BIG' : 'SMALL'})`);
    return {bigScore, numberScores: numScores, reasons};
  }

  // CONSENSUS ensemble combining all 5 base engines
  const weights: Array<{id: EngineId; w: number}> = [
    {id: EngineId.TREND, w: 0.2},
    {id: EngineId.ANTI_TREND, w: 0.24},
    {id: EngineId.MARKOV, w: 0.24},
    {id: EngineId.COLD_GAP, w: 0.18},
    {id: EngineId.SUM_DELTA, w: 0.14},
  ];

  let weightedBig = 0;
  let totalWeight = 0;
  let bigVotes = 0;
  let smallVotes = 0;
  const combinedNums = new Array<number>(10).fill(0);

  for (const {id, w} of weights) {
    const res = computeRawScores(draws, id, nextIssue);
    weightedBig += res.bigScore * w;
    totalWeight += w;
    if (res.bigScore >= 50) bigVotes++;
    else smallVotes++;
    const maxVal = Math.max(...res.numberScores, 1);
    for (let d = 0; d < 10; d++) {
      combinedNums[d] += (res.numberScores[d] / maxVal) * w * 10;
    }
  }

  const bigScore = clampProb(weightedBig / totalWeight);
  const consensusSide = bigScore >= 50 ? 'BIG' : 'SMALL';
  reasons.push(`ENGINE VOTE: ${bigVotes} BIG / ${smallVotes} SMALL`);
  reasons.push(`WEIGHTED SCORE: ${bigScore}% BIG · ${100 - bigScore}% SMALL`);
  reasons.push(`CURRENT STREAK: ${streak.length}X ${streak.side} ON #${latest.number}`);
  return {bigScore, numberScores: combinedNums, reasons};
}

export function generatePrediction(
  drawsNewestFirst: DrawRecord[],
  engineId: EngineId,
  sampleWindow: number | 'ALL',
  targetIssueOverride?: string,
): PredictionSignal {
  const sliced =
    sampleWindow === 'ALL'
      ? drawsNewestFirst
      : drawsNewestFirst.slice(0, Math.max(1, sampleWindow));

  const issueNumber =
    targetIssueOverride ||
    (drawsNewestFirst.length > 0
      ? computeNextIssueNumber(drawsNewestFirst[0].issueNumber)
      : 'PENDING');

  const {bigScore, numberScores, reasons} = computeRawScores(sliced, engineId, issueNumber);
  const predictedSide = bigScore >= 50 ? SideLabel.BIG : SideLabel.SMALL;
  const smallScore = 100 - bigScore;

  // Detect the previous 2 rounds' pairs so numbers stay varied even across B/S flips
  const prevPickedNums = new Set<number>();
  if (sliced.length >= 2) {
    const prevDraws = sliced.slice(1);
    const prevIssue = sliced[0].issueNumber;
    const prevRes = computeRawScores(prevDraws, engineId, prevIssue);
    const prevSide = prevRes.bigScore >= 50 ? SideLabel.BIG : SideLabel.SMALL;
    const prevRanked = rankNumbersForSide(prevSide, prevRes.numberScores, prevDraws, prevIssue);
    prevPickedNums.add(prevRanked.primary);
    prevPickedNums.add(prevRanked.backup);
  }
  if (sliced.length >= 3) {
    const prev2Draws = sliced.slice(2);
    const prev2Issue = sliced[1].issueNumber;
    const prev2Res = computeRawScores(prev2Draws, engineId, prev2Issue);
    const prev2Side = prev2Res.bigScore >= 50 ? SideLabel.BIG : SideLabel.SMALL;
    const prev2Ranked = rankNumbersForSide(prev2Side, prev2Res.numberScores, prev2Draws, prev2Issue);
    prevPickedNums.add(prev2Ranked.primary);
  }

  const {primary, backup, third} = rankNumbersForSide(
    predictedSide,
    numberScores,
    sliced,
    issueNumber,
    prevPickedNums,
  );
  const confidence = Math.max(51, Math.min(89, Math.max(bigScore, smallScore)));

  return {
    issueNumber,
    engineId,
    predictedSide,
    predictedNumber: primary,
    backupNumber: backup,
    thirdNumber: third,
    predictedColor: getColorForNumber(primary),
    bigProbability: bigScore,
    smallProbability: smallScore,
    confidence,
    sampleSize: sliced.length,
    reasons,
    generatedAt: Date.now(),
    ticketCode: buildTicketCode(issueNumber, engineId, primary),
  };
}

export function backtestEngine(
  drawsNewestFirst: DrawRecord[],
  engineId: EngineId,
  sampleWindow: number | 'ALL',
): EngineBacktestStats {
  // Need at least 4 draws to start evaluating historical predictions
  const minContext = 3;
  const maxTests = Math.min(Math.max(0, drawsNewestFirst.length - minContext), 60);

  let sideWins = 0;
  let sideLosses = 0;
  let exactNumberHits = 0;
  let maxWinStreak = 0;
  let runningWin = 0;
  const outcomesNewestFirst: Array<'W' | 'L'> = [];

  for (let i = 0; i < maxTests; i++) {
    const actual = drawsNewestFirst[i];
    const priorDraws = drawsNewestFirst.slice(i + 1);
    const pred = generatePrediction(priorDraws, engineId, sampleWindow, actual.issueNumber);
    const isSideWin = pred.predictedSide === actual.size;
    if (isSideWin) {
      sideWins++;
      outcomesNewestFirst.push('W');
    } else {
      sideLosses++;
      outcomesNewestFirst.push('L');
    }
    if (pred.predictedNumber === actual.number) {
      exactNumberHits++;
    }
  }

  // Compute maxWinStreak chronologically
  for (let i = outcomesNewestFirst.length - 1; i >= 0; i--) {
    if (outcomesNewestFirst[i] === 'W') {
      runningWin++;
      if (runningWin > maxWinStreak) maxWinStreak = runningWin;
    } else {
      runningWin = 0;
    }
  }

  let currentStreak = 0;
  let currentStreakType: 'WIN' | 'LOSS' | 'NONE' = 'NONE';
  if (outcomesNewestFirst.length > 0) {
    const first = outcomesNewestFirst[0];
    currentStreakType = first === 'W' ? 'WIN' : 'LOSS';
    for (const o of outcomesNewestFirst) {
      if (o === first) currentStreak++;
      else break;
    }
  }

  const totalTested = sideWins + sideLosses;
  return {
    engineId,
    totalTested,
    sideWins,
    sideLosses,
    exactNumberHits,
    winRate: totalTested > 0 ? Math.round((sideWins / totalTested) * 100) : 0,
    exactRate: totalTested > 0 ? Math.round((exactNumberHits / totalTested) * 100) : 0,
    currentStreak,
    currentStreakType,
    maxWinStreak,
    recentOutcomes: outcomesNewestFirst.slice(0, 12),
  };
}

export function computeNumberStats(drawsNewestFirst: DrawRecord[]): NumberStat[] {
  const n = drawsNewestFirst.length;
  const counts = new Array<number>(10).fill(0);
  const gaps = new Array<number>(10).fill(n);
  const nextCounts = Array.from({length: 10}, () => new Array<number>(10).fill(0));
  const nextBig = new Array<number>(10).fill(0);
  const nextSmall = new Array<number>(10).fill(0);

  for (let i = 0; i < n; i++) {
    const d = drawsNewestFirst[i].number;
    counts[d]++;
    if (gaps[d] === n) gaps[d] = i;
  }

  for (let i = n - 1; i >= 1; i--) {
    const cur = drawsNewestFirst[i].number;
    const nxt = drawsNewestFirst[i - 1].number;
    nextCounts[cur][nxt]++;
    if (nxt >= 5) nextBig[cur]++;
    else nextSmall[cur]++;
  }

  const avg = n / 10;
  return Array.from({length: 10}, (_, digit) => ({
    digit,
    size: getSideForNumber(digit),
    color: getColorForNumber(digit),
    count: counts[digit],
    percentage: n > 0 ? Math.round((counts[digit] / n) * 100) : 0,
    gap: gaps[digit],
    isHot: n >= 5 && counts[digit] >= avg + 1,
    isCold: n >= 5 && (counts[digit] === 0 || gaps[digit] >= Math.max(8, Math.round(n * 0.45))),
    nextCounts: nextCounts[digit],
    nextBigCount: nextBig[digit],
    nextSmallCount: nextSmall[digit],
  }));
}

export function settleLogEntries(
  entries: PredictionLogEntry[],
  drawsNewestFirst: DrawRecord[],
): PredictionLogEntry[] {
  const byIssue = new Map<string, DrawRecord>();
  for (const d of drawsNewestFirst) {
    byIssue.set(d.issueNumber, d);
  }

  let changed = false;
  const next = entries.map((entry) => {
    if (entry.status !== 'PENDING') return entry;
    const actual = byIssue.get(entry.issueNumber);
    if (!actual) return entry;
    changed = true;
    const exactMatch =
      entry.predictedNumber === actual.number || entry.backupNumber === actual.number;
    const sideMatch = entry.predictedSide === actual.size;
    return {
      ...entry,
      status: exactMatch ? 'EXACT' : sideMatch ? 'WIN' : 'LOSS',
      actualNumber: actual.number,
      actualSide: actual.size,
      actualColor: actual.color,
    } as PredictionLogEntry;
  });

  return changed ? next : entries;
}

export function buildMergedHistory(
  logs: PredictionLogEntry[],
  drawsNewestFirst: DrawRecord[],
  mode: WinGoMode,
  engineId: EngineId,
  sampleWindow: number | 'ALL',
  unitMultiplier: number,
): PredictionLogEntry[] {
  const modeLogs = logs.filter((l) => l.mode === mode);
  const byIssue = new Map<string, PredictionLogEntry>();
  for (const entry of modeLogs) {
    if (!byIssue.has(entry.issueNumber)) {
      byIssue.set(entry.issueNumber, entry);
    }
  }

  // Fill in any real API draws missing a live entry using strictly prior draws
  const maxBackfill = Math.min(Math.max(0, drawsNewestFirst.length - 3), 25);
  for (let i = 0; i < maxBackfill; i++) {
    const actual = drawsNewestFirst[i];
    if (byIssue.has(actual.issueNumber)) continue;
    const prior = drawsNewestFirst.slice(i + 1);
    const pred = generatePrediction(prior, engineId, sampleWindow, actual.issueNumber);
    const exactMatch =
      pred.predictedNumber === actual.number || pred.backupNumber === actual.number;
    const sideMatch = pred.predictedSide === actual.size;
    byIssue.set(actual.issueNumber, {
      id: `auto_${mode}_${actual.issueNumber}_${engineId}`,
      mode,
      issueNumber: actual.issueNumber,
      engineId,
      predictedSide: pred.predictedSide,
      predictedNumber: pred.predictedNumber,
      backupNumber: pred.backupNumber,
      predictedColor: pred.predictedColor,
      confidence: pred.confidence,
      unitMultiplier,
      ticketCode: pred.ticketCode,
      createdAt: actual.fetchedAt,
      locked: false,
      status: exactMatch ? 'EXACT' : sideMatch ? 'WIN' : 'LOSS',
      actualNumber: actual.number,
      actualSide: actual.size,
      actualColor: actual.color,
    });
  }

  return Array.from(byIssue.values()).sort((a, b) =>
    a.issueNumber === b.issueNumber ? 0 : a.issueNumber > b.issueNumber ? -1 : 1,
  );
}

export function exportHistoryToCsv(mode: WinGoMode, draws: DrawRecord[]): void {
  const header = ['ISSUE_NUMBER', 'NUMBER', 'SIZE', 'COLOR', 'MODE'];
  const rows = draws.map((d) => [
    d.issueNumber,
    String(d.number),
    d.size,
    d.color.toUpperCase(),
    mode,
  ]);
  const csv = [header, ...rows].map((row) => row.join(',')).join('\n');
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${mode}_HISTORY_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
