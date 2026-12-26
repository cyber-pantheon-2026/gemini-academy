import {
  ACADEMY_QUESTS,
  CAT_VARIANT_MAP,
  FACILITIES,
  FACILITY_MAP,
  FACULTY_MAP,
  HEADMASTER_RANKS,
  SNACK_RECIPES,
  SNACK_RECIPE_MAP,
} from '../data/academyData';
import type {
  AcademySave,
  CatVariantId,
  DaylightPhase,
  FacilityId,
  FacilityProgress,
  FacultyId,
  Locale,
  OfflineEarningsReport,
  QuestDef,
  SnackRecipeId,
  TimeOfDayMode,
} from '../types';

export const MAX_OFFLINE_SECONDS = 24 * 60 * 60; // 24 hours cap
export const MIN_OFFLINE_POPUP_SECONDS = 60; // Show welcome-back modal if >= 60s away

export function createInitialSave(nowMs = Date.now(), locale: Locale = 'zh-TW'): AcademySave {
  const facilities = {} as Record<FacilityId, FacilityProgress>;
  for (const fac of FACILITIES) {
    const startUnlocked = fac.unlockCostGold === 0;
    facilities[fac.id] = {
      unlocked: startUnlocked,
      level: startUnlocked ? 1 : 0,
      seatLevel: startUnlocked ? 1 : 0,
      speedLevel: startUnlocked ? 1 : 0,
    };
  }

  return {
    version: 1,
    locale,
    createdAt: nowMs,
    updatedAt: nowMs,
    lastSavedAt: nowMs,
    gold: 180,
    gems: 12,
    totalGoldEarned: 180,
    totalGraduates: 0,
    headmasterRank: 1,
    timeMode: 'auto',
    soundEnabled: true,
    facilities,
    faculty: {
      claude: 0,
      chatgpt: 0,
      grok: 0,
      deepseek: 0,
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

export function getFacultyMultiplier(
  save: AcademySave,
  kind: 'teach_speed' | 'tuition' | 'snack_revenue' | 'gem_chance'
): number {
  let bonus = 0;
  for (const id of Object.keys(save.faculty) as FacultyId[]) {
    const lvl = save.faculty[id] || 0;
    if (lvl <= 0) continue;
    const def = FACULTY_MAP[id];
    if (def.bonusKind === kind) {
      bonus += lvl * def.bonusPerLevel;
    }
  }
  return kind === 'gem_chance' ? bonus : 1 + bonus;
}

export function getHeadmasterTuitionMultiplier(save: AcademySave): number {
  const rankDef =
    HEADMASTER_RANKS.find((r) => r.rank === save.headmasterRank) ?? HEADMASTER_RANKS[0];
  return 1 + rankDef.tuitionBonusPct / 100;
}

export function getAverageVariantMultiplier(save: AcademySave): number {
  const list = save.unlockedVariants.length > 0 ? save.unlockedVariants : (['starlight'] as CatVariantId[]);
  const sum = list.reduce((acc, id) => acc + (CAT_VARIANT_MAP[id]?.tuitionMultiplier ?? 1), 0);
  return sum / list.length;
}

export interface ComputedFacilityStats {
  seats: number;
  durationSec: number;
  tuitionGold: number;
  upgradeCostGold: number;
  seatUpgradeCostGold: number;
  speedUpgradeCostGold: number;
  queueCapacity: number;
}

export function getFacilityStats(save: AcademySave, id: FacilityId): ComputedFacilityStats {
  const def = FACILITY_MAP[id];
  const prog = save.facilities[id];
  const lvl = Math.max(1, prog.level || 1);
  const seatLvl = Math.max(1, prog.seatLevel || 1);
  const speedLvl = Math.max(1, prog.speedLevel || 1);

  const teachSpeedMult = getFacultyMultiplier(save, 'teach_speed');
  const tuitionMult =
    getFacultyMultiplier(save, 'tuition') *
    getHeadmasterTuitionMultiplier(save) *
    getAverageVariantMultiplier(save);

  const seats = def.baseSeats + (seatLvl - 1);
  const speedFactor = (1 + (speedLvl - 1) * 0.16) * teachSpeedMult;
  const durationSec = Math.max(1.2, def.baseDurationSec / speedFactor);
  const tuitionGold = Math.round(def.baseTuitionGold * Math.pow(1.26, lvl - 1) * tuitionMult);

  const upgradeCostGold = Math.round(def.baseUpgradeCost * Math.pow(1.48, lvl - 1));
  const seatUpgradeCostGold = Math.round(def.baseUpgradeCost * 1.35 * Math.pow(1.68, seatLvl - 1));
  const speedUpgradeCostGold = Math.round(def.baseUpgradeCost * 1.15 * Math.pow(1.52, speedLvl - 1));

  return {
    seats,
    durationSec,
    tuitionGold,
    upgradeCostGold,
    seatUpgradeCostGold,
    speedUpgradeCostGold,
    queueCapacity: seats + 4,
  };
}

export function getRecipeRevenuePerSec(save: AcademySave, id: SnackRecipeId): number {
  const lvl = save.recipes[id] || 0;
  if (lvl <= 0) return 0;
  const def = SNACK_RECIPE_MAP[id];
  const snackBarUnlocked = save.facilities.snackbar.unlocked;
  if (!snackBarUnlocked) return 0;
  const snackLevelMult = 1 + Math.max(0, save.facilities.snackbar.level - 1) * 0.22;
  const chefMult = getFacultyMultiplier(save, 'snack_revenue');
  return def.baseRevenuePerSec * Math.pow(1.32, lvl - 1) * snackLevelMult * chefMult;
}

export function getRecipeUpgradeCost(save: AcademySave, id: SnackRecipeId): number {
  const def = SNACK_RECIPE_MAP[id];
  const lvl = save.recipes[id] || 0;
  if (lvl <= 0) return def.unlockCostGold;
  return Math.round(def.baseUpgradeCost * Math.pow(1.52, lvl - 1));
}

export function getFacultyUpgradeCost(save: AcademySave, id: FacultyId): number {
  const def = FACULTY_MAP[id];
  const lvl = save.faculty[id] || 0;
  if (lvl <= 0) return def.hireCostGems;
  return Math.round(def.baseUpgradeCostGold * Math.pow(1.62, lvl - 1));
}

export interface EconomyRates {
  graduatesPerSec: number;
  graduatesPerMin: number;
  tuitionGoldPerSec: number;
  snackBarGoldPerSec: number;
  totalGoldPerSec: number;
  gemChancePerGraduate: number;
  gemsPerHour: number;
}

export function getEconomyRates(save: AcademySave): EconomyRates {
  const gateStats = getFacilityStats(save, 'gate');
  const arrivalRatePerSec = gateStats.seats / (gateStats.durationSec * 2.2);

  let classroomThroughput = 0;
  let weightedTuitionSum = 0;

  for (const fac of FACILITIES) {
    if (fac.kind !== 'classroom') continue;
    if (!save.facilities[fac.id].unlocked) continue;
    const st = getFacilityStats(save, fac.id);
    const rate = st.seats / st.durationSec;
    classroomThroughput += rate;
    weightedTuitionSum += rate * st.tuitionGold;
  }

  const effectiveClassRate = Math.min(arrivalRatePerSec * 1.35, classroomThroughput);
  const avgClassTuition = classroomThroughput > 0 ? weightedTuitionSum / classroomThroughput : 0;

  const archStats = getFacilityStats(save, 'arch');
  const dormBonus = save.facilities.dorm.unlocked
    ? getFacilityStats(save, 'dorm').tuitionGold * 0.45
    : 0;

  const graduatesPerSec = Math.max(0.03, effectiveClassRate * 0.42);
  const tuitionGoldPerSec =
    effectiveClassRate * avgClassTuition + graduatesPerSec * (archStats.tuitionGold + dormBonus);

  let snackBarGoldPerSec = 0;
  for (const rec of SNACK_RECIPES) {
    snackBarGoldPerSec += getRecipeRevenuePerSec(save, rec.id);
  }

  const gemChancePerGraduate = Math.min(
    0.75,
    0.18 + getFacultyMultiplier(save, 'gem_chance')
  );

  return {
    graduatesPerSec,
    graduatesPerMin: graduatesPerSec * 60,
    tuitionGoldPerSec,
    snackBarGoldPerSec,
    totalGoldPerSec: tuitionGoldPerSec + snackBarGoldPerSec,
    gemChancePerGraduate,
    gemsPerHour: graduatesPerSec * 3600 * gemChancePerGraduate,
  };
}

/**
 * Computes real-world offline idle earnings strictly using Date.now() delta,
 * capped at MAX_OFFLINE_SECONDS (24 hours).
 */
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

  const rates = getEconomyRates(save);
  // Offline efficiency: 85% of live campus throughput for balanced tycoon progression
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
    totalGoldEarned: save.totalGoldEarned + report.totalGold,
    totalGraduates: save.totalGraduates + report.graduatesEarned,
    variantGraduates: nextVariantGrads,
    lastSavedAt: nowMs,
    updatedAt: nowMs,
  };
}

export function getQuestProgressValue(save: AcademySave, quest: QuestDef): number {
  switch (quest.metric) {
    case 'graduates':
      return save.totalGraduates;
    case 'gold_earned':
      return Math.floor(save.totalGoldEarned);
    case 'facilities_unlocked':
      return Object.values(save.facilities).filter((f) => f.unlocked).length;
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
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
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
