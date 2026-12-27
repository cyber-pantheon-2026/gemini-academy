import {
  CAT_VARIANT_MAP,
  FACULTY_MAP,
  HEADMASTER_RANKS,
  RELIC_MAP,
  ROOMS,
  ROOM_MAP,
  SNACK_RECIPES,
  SNACK_RECIPE_MAP,
} from '../data/academyData';
import type {
  AcademySave,
  BuyMode,
  CatVariantId,
  DaylightPhase,
  FacultyId,
  Locale,
  OfflineEarningsReport,
  QuestDef,
  RoomId,
  RoomProgress,
  SnackRecipeId,
  TimeOfDayMode,
} from '../types';

export const MAX_OFFLINE_SECONDS = 24 * 60 * 60;
export const MIN_OFFLINE_POPUP_SECONDS = 60;

export const GROWTH_OUTPUT = 1.20;
export const GROWTH_SPEED = 1.24;
export const GROWTH_EXAM = 1.28;
export const GROWTH_SEAT = 1.68;

export function getMilestoneMultiplier(level: number): number {
  let mult = 1;
  if (level >= 10) mult *= 2;
  if (level >= 25) mult *= 3;
  if (level >= 50) mult *= 5;
  if (level >= 100) mult *= 10;
  return mult;
}

export function getNextMilestone(level: number): { target: number; mult: number } | null {
  if (level < 10) return { target: 10, mult: 2 };
  if (level < 25) return { target: 25, mult: 3 };
  if (level < 50) return { target: 50, mult: 5 };
  if (level < 100) return { target: 100, mult: 10 };
  return null;
}

export function computeBulkUpgrade(
  baseCost: number,
  growth: number,
  currentLevel: number,
  mode: BuyMode,
  availableGold: number,
  maxLevel = 999
): { count: number; totalCost: number } {
  const safeLevel = Math.max(1, currentLevel);
  const remainingCap = Math.max(0, maxLevel - safeLevel);
  if (remainingCap <= 0) return { count: 0, totalCost: 0 };

  const firstCost = baseCost * Math.pow(growth, safeLevel - 1);

  if (mode === '1x') {
    return { count: 1, totalCost: Math.round(firstCost) };
  }

  if (mode === '10x') {
    const n = Math.min(10, remainingCap);
    const total = firstCost * ((Math.pow(growth, n) - 1) / (growth - 1));
    return { count: n, totalCost: Math.round(total) };
  }

  if (availableGold < firstCost) {
    return { count: 1, totalCost: Math.round(firstCost) };
  }
  const rawMax = Math.floor(
    Math.log((availableGold * (growth - 1)) / firstCost + 1) / Math.log(growth)
  );
  const n = Math.max(1, Math.min(remainingCap, rawMax));
  const total = firstCost * ((Math.pow(growth, n) - 1) / (growth - 1));
  return { count: n, totalCost: Math.round(total) };
}

export function createInitialSave(nowMs = Date.now(), locale: Locale = 'zh-TW'): AcademySave {
  const rooms = {} as Record<RoomId, RoomProgress>;
  for (const r of ROOMS) {
    const startUnlocked = r.wingId === 'core' && r.unlockCostGold === 0;
    rooms[r.id] = {
      unlocked: startUnlocked,
      outputLevel: startUnlocked ? 1 : 0,
      seatLevel: startUnlocked ? 1 : 0,
      speedLevel: startUnlocked ? 1 : 0,
      examLevel: startUnlocked ? 1 : 0,
    };
  }

  return {
    version: 3,
    locale,
    createdAt: nowMs,
    updatedAt: nowMs,
    lastSavedAt: nowMs,
    gold: 280,
    gems: 16,
    reputation: 0,
    totalGoldEarned: 280,
    totalGraduates: 0,
    totalExamsPassed: 0,
    totalExamsFailed: 0,
    headmasterRank: 1,
    buyMode: '1x',
    timeMode: 'auto',
    audio: {
      bgmVolume: 0.45,
      sfxVolume: 0.65,
      muted: false,
      playMode: 'order',
      currentTrackIndex: 0,
    },
    unlockedWings: ['core'],
    ownedRelics: [],
    overclockUntil: 0,
    examCharmUntil: 0,
    rooms,
    faculty: {
      claude: 0,
      chatgpt: 0,
      grok: 0,
      deepseek: 0,
    },
    facultyAssignments: {
      claude: null,
      chatgpt: null,
      grok: null,
      deepseek: null,
    },
    recipes: {
      starlight_ramen: 1,
      dried_fish_chowder: 0,
      plasma_boba: 0,
      carbon_espresso: 0,
    },
    unlockedVariants: ['starlight', 'carbon', 'hydrogen', 'neon'],
    variantGraduates: {},
    claimedQuests: [],
  };
}

export function resolveDaylightPhase(nowDate: Date, mode: TimeOfDayMode): DaylightPhase {
  if (mode !== 'auto') return mode;
  const hour = nowDate.getHours();
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export function getRelicBonuses(save: AcademySave) {
  let tuitionPct = 0;
  let speedPct = 0;
  let examPct = 0;
  let gemChancePct = 0;
  for (const id of save.ownedRelics || []) {
    const def = RELIC_MAP[id];
    if (!def) continue;
    tuitionPct += def.tuitionBonusPct;
    speedPct += def.speedBonusPct;
    examPct += def.examBonusPct;
    gemChancePct += def.gemChanceBonusPct;
  }
  return {
    tuitionMult: 1 + tuitionPct / 100,
    speedMult: 1 + speedPct / 100,
    examBonus: examPct / 100,
    gemChanceBonus: gemChancePct / 100,
  };
}

export function isOverclockActive(save: AcademySave, nowMs = Date.now()): boolean {
  return (save.overclockUntil || 0) > nowMs;
}

export function isExamCharmActive(save: AcademySave, nowMs = Date.now()): boolean {
  return (save.examCharmUntil || 0) > nowMs;
}

export function getAssignedFacultyForRoom(save: AcademySave, roomId: RoomId): FacultyId | null {
  for (const id of Object.keys(save.facultyAssignments) as FacultyId[]) {
    if ((save.faculty[id] || 0) > 0 && save.facultyAssignments[id] === roomId) {
      return id;
    }
  }
  return null;
}

export function getHeadmasterOutputMultiplier(save: AcademySave): number {
  const rankDef =
    HEADMASTER_RANKS.find((r) => r.rank === save.headmasterRank) ?? HEADMASTER_RANKS[0];
  return 1 + rankDef.outputBonusPct / 100;
}

export function getAverageVariantOutputMultiplier(save: AcademySave): number {
  const list = save.unlockedVariants.length > 0 ? save.unlockedVariants : (['starlight'] as CatVariantId[]);
  const sum = list.reduce((acc, id) => acc + (CAT_VARIANT_MAP[id]?.outputMultiplier ?? 1), 0);
  return sum / list.length;
}

export interface ComputedRoomStats {
  seats: number;
  maxSeats: number;
  durationSec: number;
  outputGold: number;
  examPassContribution: number;
  milestoneMult: number;
  assignedFaculty: FacultyId | null;
}

export function getRoomStats(
  save: AcademySave,
  id: RoomId,
  nowMs = Date.now()
): ComputedRoomStats {
  const def = ROOM_MAP[id];
  const prog = save.rooms[id];
  const outLvl = Math.max(1, prog.outputLevel || 1);
  const seatLvl = Math.max(1, prog.seatLevel || 1);
  const spdLvl = Math.max(1, prog.speedLevel || 1);
  const examLvl = Math.max(1, prog.examLevel || 1);

  const relics = getRelicBonuses(save);
  const overclockMult = isOverclockActive(save, nowMs) ? 2 : 1;

  const assignedFaculty = getAssignedFacultyForRoom(save, id);
  let facSpeedMult = 1;
  let facOutputMult = 1;
  let facExamBonus = 0;

  if (assignedFaculty) {
    const fDef = FACULTY_MAP[assignedFaculty];
    const fLvl = save.faculty[assignedFaculty] || 1;
    const specialtyMult = fDef.specialtyRoom === id ? 1.5 : 1.0;
    facSpeedMult += fLvl * fDef.speedBonusPerLevel * specialtyMult;
    facOutputMult += fLvl * fDef.outputBonusPerLevel * specialtyMult;
    facExamBonus += fLvl * fDef.examBonusPerLevel * specialtyMult;
  }

  const seats = Math.min(def.maxSeats, def.baseSeats + (seatLvl - 1));
  const speedFactor = (1 + (spdLvl - 1) * 0.14) * facSpeedMult * relics.speedMult * overclockMult;
  const durationSec = Math.max(0.9, def.baseDurationSec / speedFactor);

  const milestoneMult = getMilestoneMultiplier(outLvl);
  const outputGold = Math.round(
    def.baseOutputGold *
      Math.pow(1.18, outLvl - 1) *
      milestoneMult *
      facOutputMult *
      relics.tuitionMult *
      overclockMult *
      getHeadmasterOutputMultiplier(save) *
      getAverageVariantOutputMultiplier(save)
  );

  const examPassContribution =
    def.baseExamBonus + (examLvl - 1) * 0.025 + facExamBonus;

  return {
    seats,
    maxSeats: def.maxSeats,
    durationSec,
    outputGold,
    examPassContribution,
    milestoneMult,
    assignedFaculty,
  };
}

export function getExamPassRate(
  save: AcademySave,
  variantId?: CatVariantId,
  nowMs = Date.now()
): number {
  if (isExamCharmActive(save, nowMs)) return 1.0;

  const relics = getRelicBonuses(save);
  let pass = 0.44 + relics.examBonus;
  const examStats = getRoomStats(save, 'exam', nowMs);
  pass += examStats.examPassContribution;

  for (const r of ROOMS) {
    if (r.kind === 'training' && save.rooms[r.id].unlocked) {
      pass += getRoomStats(save, r.id, nowMs).examPassContribution * 0.45;
    }
  }

  if (save.headmasterRank >= 3) pass += 0.05;
  if (variantId && CAT_VARIANT_MAP[variantId]) {
    pass += CAT_VARIANT_MAP[variantId].examAptitudeBonus;
  }

  return Math.max(0.35, Math.min(0.98, pass));
}

export function getRecipeRevenuePerSec(
  save: AcademySave,
  id: SnackRecipeId,
  nowMs = Date.now()
): number {
  const lvl = save.recipes[id] || 0;
  if (lvl <= 0 || !save.rooms.lounge.unlocked) return 0;
  const def = SNACK_RECIPE_MAP[id];
  const relics = getRelicBonuses(save);
  const overclockMult = isOverclockActive(save, nowMs) ? 2 : 1;
  const loungeMult = 1 + Math.max(0, save.rooms.lounge.outputLevel - 1) * 0.18;
  const assignedLounge = getAssignedFacultyForRoom(save, 'lounge');
  const grokMult =
    assignedLounge === 'grok'
      ? 1 + (save.faculty.grok || 1) * 0.3
      : assignedLounge
        ? 1 + (save.faculty[assignedLounge] || 1) * 0.12
        : 1;
  return (
    def.baseRevenuePerSec *
    Math.pow(1.25, lvl - 1) *
    loungeMult *
    grokMult *
    relics.tuitionMult *
    overclockMult
  );
}

export function getRecipeUpgradeCost(save: AcademySave, id: SnackRecipeId): number {
  const def = SNACK_RECIPE_MAP[id];
  const lvl = save.recipes[id] || 0;
  if (lvl <= 0) return def.unlockCostGold;
  return Math.round(def.baseUpgradeCost * Math.pow(1.32, lvl - 1));
}

export function getFacultyUpgradeCost(save: AcademySave, id: FacultyId): number {
  const def = FACULTY_MAP[id];
  const lvl = save.faculty[id] || 0;
  if (lvl <= 0) return def.hireCostGems;
  return Math.round(def.baseUpgradeCostGold * Math.pow(1.48, lvl - 1));
}

export interface EconomyRates {
  graduatesPerSec: number;
  graduatesPerMin: number;
  tuitionGoldPerSec: number;
  snackBarGoldPerSec: number;
  totalGoldPerSec: number;
  avgExamPassRate: number;
  gemChancePerGraduate: number;
}

export function getEconomyRates(save: AcademySave, nowMs = Date.now()): EconomyRates {
  const admStats = getRoomStats(save, 'admissions', nowMs);
  const arrivalRate = admStats.seats / (admStats.durationSec * 2.0);
  const relics = getRelicBonuses(save);

  let trainingRate = 0;
  let weightedTrainingGold = 0;
  for (const r of ROOMS) {
    if (r.kind !== 'training' || !save.rooms[r.id].unlocked) continue;
    const st = getRoomStats(save, r.id, nowMs);
    const rate = st.seats / st.durationSec;
    trainingRate += rate;
    weightedTrainingGold += rate * st.outputGold;
  }

  const effectiveTrainRate = Math.min(arrivalRate * 1.4, trainingRate);
  const avgTrainGold = trainingRate > 0 ? weightedTrainingGold / trainingRate : 0;

  const northUnlocked = save.unlockedWings.includes('north_sanctum');
  const avgExamPassRate = getExamPassRate(save, undefined, nowMs);
  const examStats = getRoomStats(save, 'exam', nowMs);
  const prodStats = getRoomStats(save, 'production', nowMs);

  const graduatesPerSec = northUnlocked
    ? Math.max(
        0.05,
        Math.min(effectiveTrainRate, examStats.seats / examStats.durationSec) *
          avgExamPassRate *
          0.55
      )
    : Math.max(0.04, effectiveTrainRate * 0.45);

  const prodBonus = northUnlocked ? (prodStats.outputGold + examStats.outputGold) * 1.4 : 42;
  const tuitionGoldPerSec = effectiveTrainRate * avgTrainGold + graduatesPerSec * prodBonus;

  let snackBarGoldPerSec = 0;
  for (const rec of SNACK_RECIPES) {
    snackBarGoldPerSec += getRecipeRevenuePerSec(save, rec.id, nowMs);
  }

  const deepseekBonus =
    (save.faculty.deepseek || 0) > 0 ? (save.faculty.deepseek || 0) * 0.05 : 0;
  const gemChancePerGraduate = Math.min(
    0.85,
    0.22 + deepseekBonus + relics.gemChanceBonus
  );

  return {
    graduatesPerSec,
    graduatesPerMin: graduatesPerSec * 60,
    tuitionGoldPerSec,
    snackBarGoldPerSec,
    totalGoldPerSec: tuitionGoldPerSec + snackBarGoldPerSec,
    avgExamPassRate,
    gemChancePerGraduate,
  };
}

export function computeOfflineEarnings(
  save: AcademySave,
  nowMs = Date.now()
): OfflineEarningsReport {
  const rawElapsed = Math.max(0, Math.floor((nowMs - save.lastSavedAt) / 1000));
  const effectiveSeconds = Math.min(rawElapsed, MAX_OFFLINE_SECONDS);
  const wasCapped = rawElapsed > MAX_OFFLINE_SECONDS;

  if (effectiveSeconds <= 0) {
    return {
      elapsedSeconds: 0,
      effectiveSeconds: 0,
      wasCapped: false,
      graduatesEarned: 0,
      tuitionGold: 0,
      snackBarGold: 0,
      totalGold: 0,
      gemsEarned: 0,
    };
  }

  const rates = getEconomyRates(save, nowMs);
  const offlineFactor = 0.85;
  const graduatesEarned = Math.floor(rates.graduatesPerSec * effectiveSeconds * offlineFactor);
  const tuitionGold = Math.round(rates.tuitionGoldPerSec * effectiveSeconds * offlineFactor);
  const snackBarGold = Math.round(rates.snackBarGoldPerSec * effectiveSeconds * offlineFactor);
  const gemsEarned = Math.floor(graduatesEarned * rates.gemChancePerGraduate);

  return {
    elapsedSeconds: rawElapsed,
    effectiveSeconds,
    wasCapped,
    graduatesEarned,
    tuitionGold,
    snackBarGold,
    totalGold: tuitionGold + snackBarGold,
    gemsEarned,
  };
}

export function applyOfflineEarnings(
  save: AcademySave,
  report: OfflineEarningsReport,
  nowMs = Date.now()
): AcademySave {
  const nextVariantGrads = { ...save.variantGraduates };
  if (report.graduatesEarned > 0 && save.unlockedVariants.length > 0) {
    const perVariant = Math.floor(report.graduatesEarned / save.unlockedVariants.length);
    const rem = report.graduatesEarned % save.unlockedVariants.length;
    save.unlockedVariants.forEach((v, idx) => {
      nextVariantGrads[v] = (nextVariantGrads[v] || 0) + perVariant + (idx < rem ? 1 : 0);
    });
  }

  return {
    ...save,
    gold: save.gold + report.totalGold,
    gems: save.gems + report.gemsEarned,
    reputation: save.reputation + report.graduatesEarned * 2,
    totalGoldEarned: save.totalGoldEarned + report.totalGold,
    totalGraduates: save.totalGraduates + report.graduatesEarned,
    totalExamsPassed: save.totalExamsPassed + report.graduatesEarned,
    variantGraduates: nextVariantGrads,
    lastSavedAt: nowMs,
    updatedAt: nowMs,
  };
}

export function getQuestProgressValue(save: AcademySave, quest: QuestDef): number {
  switch (quest.metric) {
    case 'graduates':
      return save.totalGraduates;
    case 'exams_passed':
      return save.totalExamsPassed;
    case 'gold_earned':
      return Math.floor(save.totalGoldEarned);
    case 'rooms_unlocked':
      return Object.values(save.rooms).filter((r) => r.unlocked).length;
    case 'recipes_level':
      return Object.values(save.recipes).reduce((acc, lvl) => acc + lvl, 0);
    case 'variants_unlocked':
      return save.unlockedVariants.length;
  }
}

export function getNextHeadmasterRank(save: AcademySave) {
  return HEADMASTER_RANKS.find((r) => r.rank === save.headmasterRank + 1) ?? null;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e18) return `${(n / 1e18).toFixed(2)}Qi`;
  if (abs >= 1e15) return `${(n / 1e15).toFixed(2)}Qa`;
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return Math.floor(n).toLocaleString();
}

export function formatDuration(seconds: number, locale: Locale): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (locale === 'en') {
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }
  if (locale === 'ja') {
    if (hrs > 0) return `${hrs}時間${mins}分`;
    if (mins > 0) return `${mins}分${secs}秒`;
    return `${secs}秒`;
  }
  if (hrs > 0) return `${hrs} 小時 ${mins} 分`;
  if (mins > 0) return `${mins} 分 ${secs} 秒`;
  return `${secs} 秒`;
}
