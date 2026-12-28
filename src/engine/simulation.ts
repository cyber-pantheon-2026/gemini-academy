import {
  CAT_VARIANT_MAP,
  DAILY_QUEST_POOL,
  FACULTY_MAP,
  HEADMASTER_RANKS,
  RELIC_MAP,
  ROOMS,
  ROOM_MAP,
  SNACK_RECIPES,
  SNACK_RECIPE_MAP,
} from '../data/academyData';
import type {
  AcademyReview,
  AcademySave,
  BuyMode,
  CatVariantId,
  DailyQuestDef,
  DailyQuestKind,
  DailyQuestState,
  DaylightPhase,
  EndlessAchievementDef,
  FacultyId,
  Locale,
  OfflineEarningsReport,
  RoomId,
  RoomProgress,
  SnackRecipeId,
  TimeOfDayMode,
  TrackableMetric,
} from '../types';

export const MAX_OFFLINE_SECONDS = 24 * 60 * 60;
export const MIN_OFFLINE_POPUP_SECONDS = 60;

// Hardcore balanced exponential cost curves (prevents 2-minute runaway inflation!)
export const GROWTH_OUTPUT = 1.35;
export const GROWTH_SPEED = 1.38;
// v3.2 Steep 4.8x per-level cost curve + hard MAX Lv.10 cap for Quality Boost!
export const GROWTH_EXAM = 4.8;
export const EXAM_QUALITY_MAX_LEVEL = 10;
export const BASE_EXAM_PASS_RATE = 0.88;
export const MIN_EXAM_PASS_RATE = 0.10;
export const MAX_EXAM_PASS_RATE = 0.98;
export const EXAM_MAX_CONSECUTIVE_RETAKES = 2;
export const EXAM_RETAKE_STAMINA_COST = 28;
export const EXAM_MIN_STAMINA_TO_RETAKE = 30;

/**
 * v3.2 Endless Classroom Milestone Star Tier (`0★` -> `1★` @ Lv.10 -> `2★` @ Lv.25 -> `3★` @ Lv.50 -> `4★` @ Lv.100 -> `+1★` every +50 levels).
 */
export function getRoomStarTier(level: number): number {
  if (level < 10) return 0;
  if (level < 25) return 1;
  if (level < 50) return 2;
  if (level < 100) return 3;
  return 4 + Math.floor((level - 100) / 50);
}

/**
 * v3.2.1 Steep Curriculum Difficulty Penalty per Star Tier:
 * 0★: 0% | 1★: -15% | 2★: -32% | 3★: -52% | 4★: -72% | 5★: -92% | 6★+: -20% per extra star!
 */
export function getStarDifficultyPenalty(stars: number): number {
  if (stars <= 0) return 0;
  if (stars === 1) return 0.15;
  if (stars === 2) return 0.32;
  if (stars === 3) return 0.52;
  if (stars === 4) return 0.72;
  if (stars === 5) return 0.92;
  return 0.92 + (stars - 5) * 0.20;
}

export function formatStarBadges(stars: number): string {
  const s = Math.max(0, Math.floor(stars));
  if (s <= 5) {
    return `${'★'.repeat(s)}${'☆'.repeat(5 - s)}`;
  }
  return `★★★★★ +${s - 5}★`;
}

/**
 * Endless milestone multipliers (0★=1.0x, 1★=1.5x, 2★=2.0x, 3★=2.5x, 4★=3.0x, +0.5x per extra star!).
 */
export function getMilestoneMultiplier(level: number): number {
  const stars = getRoomStarTier(level);
  return 1.0 + stars * 0.5;
}

export function getNextMilestone(level: number): {
  target: number;
  mult: number;
  nextStar: number;
  nextStarPenaltyPct: number;
} {
  if (level < 10) return { target: 10, mult: 1.5, nextStar: 1, nextStarPenaltyPct: 15 };
  if (level < 25) return { target: 25, mult: 2.0, nextStar: 2, nextStarPenaltyPct: 17 };
  if (level < 50) return { target: 50, mult: 2.5, nextStar: 3, nextStarPenaltyPct: 20 };
  if (level < 100) return { target: 100, mult: 3.0, nextStar: 4, nextStarPenaltyPct: 20 };
  const extra = Math.floor((level - 100) / 50) + 1;
  return {
    target: 100 + extra * 50,
    mult: 3.0 + extra * 0.5,
    nextStar: 4 + extra,
    nextStarPenaltyPct: 20,
  };
}

export interface ExamFailureResolution {
  action: 'retake' | 'yield_and_rest';
  nextRetakeCount: number;
  nextStamina: number;
}

/**
 * v3.2 Retake & Yield-Seat Rest Loop (prevents infinite seat deadlock on low pass rates!):
 * - If stamina after attempt >= 30 and consecutive retakes < 2 -> stays to retake (`❌ 補考！`).
 * - Otherwise -> immediately yields seat and heads to Dining Hall / Garden Bench to recover!
 */
export function resolveExamFailure(
  stamina: number,
  retakeCount: number,
  maxRetakes = EXAM_MAX_CONSECUTIVE_RETAKES
): ExamFailureResolution {
  const nextStamina = Math.max(0, stamina - EXAM_RETAKE_STAMINA_COST);
  if (retakeCount < maxRetakes && nextStamina >= EXAM_MIN_STAMINA_TO_RETAKE) {
    return {
      action: 'retake',
      nextRetakeCount: retakeCount + 1,
      nextStamina,
    };
  }
  return {
    action: 'yield_and_rest',
    nextRetakeCount: 0,
    nextStamina,
  };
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

export function getLocalDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const SWIFT_SHOES_MAX_LEVEL = 10;
export const STARTER_IQ_MAX_TIER = 10;

// v3.2 Flagship Diamond Tier Upgrade: Starter IQ Breakthrough (Gen-1 -> Gen-2 -> ... -> Gen-11!)
// Steep ~3x gem scaling per generational leap: 50 -> 160 -> 480 -> 1,400 -> 3,800 -> 9,800💎...
const STARTER_IQ_GEM_COSTS = [50, 160, 480, 1_400, 3_800, 9_800, 25_000, 65_000, 165_000, 420_000];

export function getStarterIqUpgradeCostGems(tier: number): number {
  const safeTier = Math.max(0, Math.floor(tier));
  if (safeTier < STARTER_IQ_GEM_COSTS.length) return STARTER_IQ_GEM_COSTS[safeTier];
  const last = STARTER_IQ_GEM_COSTS[STARTER_IQ_GEM_COSTS.length - 1];
  return Math.round(last * Math.pow(2.8, safeTier - STARTER_IQ_GEM_COSTS.length + 1));
}

export function getStarterIqGenLabel(tier: number): string {
  return `Gen-${Math.max(0, Math.floor(tier)) + 1}`;
}

export function getStarterIqBonus(tier: number): number {
  return Math.max(0, Math.floor(tier)) * 35;
}

export function getStarterIqPassBonus(tier: number): number {
  return Math.max(0, Math.floor(tier)) * 0.05;
}

export function getStarterIqTuitionMult(tier: number): number {
  return 1 + Math.max(0, Math.floor(tier)) * 0.20;
}

/** v3.2 Quality Boost gold multiplier (+12% per quality level -> up to x2.08 at MAX Lv.10!). */
export function getQualityGoldMultiplier(examLevel: number): number {
  const clamped = Math.min(EXAM_QUALITY_MAX_LEVEL, Math.max(1, Math.floor(examLevel || 1)));
  return 1 + (clamped - 1) * 0.12;
}

/** v3.2 Student IQ gold multiplier (IQ 100 = 1.0x, IQ 225 = 1.5x, IQ 350 = 2.0x!). */
export function getStudentIqGoldMultiplier(iq: number): number {
  return 1 + Math.max(0, (iq || 100) - 100) / 250;
}

/** v3.2.1 Production Portal linear IQ settlement factor: payout = IQ * 1.5 * globalMult * variantMult! */
export const PRODUCTION_IQ_GOLD_FACTOR = 1.5;

export function getProductionGlobalMultiplier(save: AcademySave, nowMs = Date.now()): number {
  const relics = getRelicBonuses(save);
  const overclockMult = isOverclockActive(save, nowMs) ? 2 : 1;
  return (
    relics.tuitionMult *
    overclockMult *
    getSatisfactionTuitionMultiplier(save.satisfactionScore ?? 82) *
    getHeadmasterOutputMultiplier(save) *
    getAverageVariantOutputMultiplier(save) *
    getStarterIqTuitionMult(save.starterIqTier || 0)
  );
}

/**
 * v3.2.1 Production Portal linear IQ settlement:
 * Strictly proportional to student's final IQ (2x IQ -> 2x payout, 3x IQ -> 3x payout!),
 * independent of production.outputLevel or production.examLevel!
 */
export function computeProductionPayout(
  save: AcademySave,
  studentIq: number,
  variantMult = 1,
  nowMs = Date.now()
): number {
  const safeIq = Math.max(1, Number.isFinite(studentIq) ? studentIq : 100);
  return Math.max(
    1,
    Math.round(safeIq * PRODUCTION_IQ_GOLD_FACTOR * getProductionGlobalMultiplier(save, nowMs) * variantMult)
  );
}

// v2.7 Steep 7x per-level scaling (within 5x-10x target!) for meaningful long-term speed progression
export function getSwiftShoesCost(level: number): number {
  return Math.round(1_500 * Math.pow(7, Math.max(0, level)));
}

export function getSwiftShoesSpeedMult(level: number): number {
  return 1 + Math.max(0, level) * 0.15;
}

// v2.7 Relic Diamond Upgrade Cost: steep 3.2x per level (12 -> 38 -> 123 -> 393 -> 1,258💎)
export function getRelicUpgradeCostGems(currentLevel: number): number {
  return Math.round(12 * Math.pow(3.2, Math.max(0, currentLevel - 1)));
}

export function createFreshDailyState(nowMs = Date.now()): DailyQuestState {
  return {
    dateKey: getLocalDateKey(nowMs),
    classes: 0,
    pets: 0,
    upgrades: 0,
    snacks: 0,
    exams: 0,
    grads: 0,
    claimedIds: [],
  };
}

export function ensureDailyState(save: AcademySave, nowMs = Date.now()): DailyQuestState {
  const today = getLocalDateKey(nowMs);
  if (save.dailyState && save.dailyState.dateKey === today) {
    return save.dailyState;
  }
  return createFreshDailyState(nowMs);
}

/** Deterministically draws 4 distinct daily quests for any YYYY-MM-DD local date. */
export function getDailyQuestsForDate(dateKey: string): DailyQuestDef[] {
  let seed = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    seed ^= dateKey.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const pool = [...DAILY_QUEST_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, 4);
}

export function getDailyQuestProgress(daily: DailyQuestState, kind: DailyQuestKind): number {
  return daily[kind] || 0;
}

export function getSecondsUntilMidnight(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, Math.floor((tomorrow.getTime() - nowMs) / 1000));
}

/** Endless tiered achievement target: uses initialTiers first, then doubles (2x) infinitely! */
export function getEndlessTierTarget(def: EndlessAchievementDef, tier: number): number {
  if (tier < def.initialTiers.length) {
    return def.initialTiers[tier];
  }
  const lastBase = def.initialTiers[def.initialTiers.length - 1];
  const extraSteps = tier - (def.initialTiers.length - 1);
  return Math.round(lastBase * Math.pow(2, extraSteps));
}

export function getEndlessTierGems(def: EndlessAchievementDef, tier: number): number {
  return def.baseGems + tier * def.gemsStep;
}

export function getSatisfactionStarRating(score: number): number {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 80));
  return Number((1.0 + (clamped / 100) * 4.0).toFixed(1));
}

export function getSatisfactionTuitionMultiplier(score: number): number {
  if (score >= 85) return 1.15;
  if (score < 50) return 0.9;
  return 1.0;
}

export function getBasePopulationCapForRank(rank: number): number {
  const table = [0, 8, 12, 17, 22, 28, 34, 41, 48, 56, 66];
  if (rank < table.length) return table[Math.max(1, rank)];
  return 66 + (rank - 10) * 12;
}

export function getCampusPopulationCap(save: AcademySave): {
  baseCap: number;
  nextRankCap: number;
  repFactor: number;
  effectiveCap: number;
  spawnRateMult: number;
} {
  const rank = Math.max(1, save.headmasterRank || 1);
  const baseCap = getBasePopulationCapForRank(rank);
  const nextRankCap = getBasePopulationCapForRank(rank + 1);
  const score = Math.max(0, Math.min(100, save.satisfactionScore ?? 82));

  let repFactor = 1.0;
  if (score >= 85) {
    repFactor = 1.15;
  } else if (score >= 60) {
    repFactor = 0.75 + ((score - 60) / 25) * 0.25;
  } else {
    repFactor = Math.max(0.35, 0.35 + (score / 60) * 0.4);
  }
  const effectiveCap = Math.max(3, Math.round(baseCap * repFactor));
  const spawnRateMult = Math.max(0.45, Math.min(1.25, 0.45 + (score / 100) * 0.8));
  return { baseCap, nextRankCap, repFactor, effectiveCap, spawnRateMult };
}

export function recordStudentReview(
  save: AcademySave,
  input: Omit<AcademyReview, 'id' | 'createdAt'>,
  nowMs = Date.now()
): AcademySave {
  const isNegative = input.stars <= 2;
  const delta = isNegative ? -7 : input.stars >= 5 ? 3 : 1.5;
  const nextScore = Math.max(10, Math.min(100, (save.satisfactionScore ?? 82) + delta));
  const entry: AcademyReview = {
    ...input,
    id: `rev_${nowMs}_${Math.floor(Math.random() * 10000)}`,
    createdAt: nowMs,
  };
  return {
    ...save,
    satisfactionScore: nextScore,
    totalWalkouts: (save.totalWalkouts || 0) + (isNegative ? 1 : 0),
    totalReviewsCount: (save.totalReviewsCount || 0) + 1,
    recentReviews: [entry, ...(save.recentReviews || [])].slice(0, 20),
    updatedAt: nowMs,
  };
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
    version: 4,
    locale,
    createdAt: nowMs,
    updatedAt: nowMs,
    lastSavedAt: nowMs,
    gold: 120,
    gems: 12,
    reputation: 0,
    totalGoldEarned: 120,
    totalGraduates: 0,
    totalExamsPassed: 0,
    totalExamsFailed: 0,
    totalPetsGiven: 0,
    totalOrbsCollected: 0,
    totalClassesCompleted: 0,
    totalUpgradesBought: 0,
    totalSnacksServed: 0,
    maxOfflineSecondsClaimed: 0,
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
    relicLevels: {},
    swiftShoesLevel: 0,
    starterIqTier: 0,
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
    unlockedVariants: ['starlight', 'carbon'],
    variantGraduates: {},
    claimedQuests: [],
    claimedAchievements: [],
    dailyState: createFreshDailyState(nowMs),
    endlessAchievementTiers: {},
    satisfactionScore: 82,
    totalWalkouts: 0,
    totalReviewsCount: 0,
    recentReviews: [],
    introStorySeen: false,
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
    const lvl = Math.max(1, (save.relicLevels || {})[id] || 1);
    tuitionPct += def.tuitionBonusPct * lvl;
    speedPct += def.speedBonusPct * lvl;
    examPct += def.examBonusPct * lvl;
    gemChancePct += def.gemChanceBonusPct * lvl;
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
  // v3.2 Benchmark Exam Hall is a DogFood E2E QA exam hall (NOT a teaching classroom) — strictly no faculty!
  if (ROOM_MAP[roomId]?.kind !== 'training') return null;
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
  qualityPassBonus: number;
  facultyMentorshipBonus: number;
  starTier: number;
  milestoneMult: number;
  assignedFaculty: FacultyId | null;
}

export function getDiningStallCount(save: AcademySave): number {
  const lvl = save.rooms.lounge?.stallLevel ?? 1;
  return Math.max(1, Math.min(4, Math.floor(lvl)));
}

export function getNextDiningStallCost(save: AcademySave): number {
  const current = getDiningStallCount(save);
  if (current >= 4) return 0;
  return Math.round(850 * Math.pow(4.2, current - 1));
}

export function getRoomStats(
  save: AcademySave,
  id: RoomId,
  nowMs = Date.now()
): ComputedRoomStats {
  const def = ROOM_MAP[id];
  const prog = save.rooms[id] ?? { unlocked: false, outputLevel: 1, seatLevel: 1, speedLevel: 1, examLevel: 1 };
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
  const speedFactor = (1 + (spdLvl - 1) * 0.12) * facSpeedMult * relics.speedMult * overclockMult;
  const durationSec = Math.max(1.8, def.baseDurationSec / speedFactor);

  // Gentle linear-per-level output scaling (+22% per level) * modest milestone (1.0x..3.0x)
  const milestoneMult = getMilestoneMultiplier(outLvl);
  const linearLevelMult = 1 + (outLvl - 1) * 0.22;
  const outputGold = Math.max(
    1,
    Math.round(
      def.baseOutputGold *
        linearLevelMult *
        milestoneMult *
        facOutputMult *
        relics.tuitionMult *
        overclockMult *
        getSatisfactionTuitionMultiplier(save.satisfactionScore ?? 82) *
        getHeadmasterOutputMultiplier(save) *
        getAverageVariantOutputMultiplier(save) *
        getStarterIqTuitionMult(save.starterIqTier || 0) *
        getQualityGoldMultiplier(examLvl)
    )
  );

  const clampedExamLvl = Math.min(EXAM_QUALITY_MAX_LEVEL, Math.max(1, examLvl));
  // v3.2.1 Quality Boost capped at MAX Lv.10 (+18% max at Lv.10 -> never offsets 3★-5★ alone!);
  // Faculty mentorship provides +20%..+65% strong rescue for high-star classrooms!
  const qualityPassBonus = (clampedExamLvl - 1) * 0.02;
  const facultyMentorshipBonus = assignedFaculty
    ? Math.min(0.65, 0.20 + facExamBonus * 2.0)
    : 0;
  const examPassContribution = qualityPassBonus + facultyMentorshipBonus;
  const starTier = getRoomStarTier(outLvl);

  return {
    seats,
    maxSeats: def.maxSeats,
    durationSec,
    outputGold,
    examPassContribution,
    qualityPassBonus,
    facultyMentorshipBonus,
    starTier,
    milestoneMult,
    assignedFaculty,
  };
}

/**
 * v3.2 Per-room pass rate (for Inspector breakdown & curriculum strategy).
 */
export function getRoomPassRate(
  save: AcademySave,
  roomId: RoomId,
  variantId?: CatVariantId,
  nowMs = Date.now()
): number {
  if (isExamCharmActive(save, nowMs)) return 1.0;
  const relics = getRelicBonuses(save);
  const stats = getRoomStats(save, roomId, nowMs);
  const penalty = getStarDifficultyPenalty(stats.starTier);

  let pass =
    BASE_EXAM_PASS_RATE -
    penalty +
    stats.examPassContribution +
    getStarterIqPassBonus(save.starterIqTier || 0) +
    relics.examBonus;
  if (variantId && CAT_VARIANT_MAP[variantId]) {
    pass += CAT_VARIANT_MAP[variantId].examAptitudeBonus;
  }
  return Math.max(MIN_EXAM_PASS_RATE, Math.min(MAX_EXAM_PASS_RATE, pass));
}

export interface RoomPassRateBreakdown {
  passRate: number;
  basePct: number;
  penaltyPct: number;
  qualityPct: number;
  facultyPct: number;
  starterIqPct: number;
  relicPct: number;
}

/**
 * v3.2 Transparent per-room pass rate breakdown for Inspector & Campus Analytics Hub!
 */
export function getRoomPassRateBreakdown(
  save: AcademySave,
  roomId: RoomId,
  nowMs = Date.now()
): RoomPassRateBreakdown {
  const relics = getRelicBonuses(save);
  const stats = getRoomStats(save, roomId, nowMs);
  const penalty = getStarDifficultyPenalty(stats.starTier);
  const starterIqBonus = getStarterIqPassBonus(save.starterIqTier || 0);
  const passRate = getRoomPassRate(save, roomId, undefined, nowMs);
  return {
    passRate,
    basePct: Math.round(BASE_EXAM_PASS_RATE * 100),
    penaltyPct: Math.round(penalty * 100),
    qualityPct: Math.round(stats.qualityPassBonus * 100),
    facultyPct: Math.round(stats.facultyMentorshipBonus * 100),
    starterIqPct: Math.round(starterIqBonus * 100),
    relicPct: Math.round(relics.examBonus * 100),
  };
}

/**
 * v3.2 Campus-wide Benchmark Exam Pass Rate:
 * - Starts at 88% (0★) — pure +1 output upgrades NEVER reduce pass rate until crossing a star milestone!
 * - Uses the highest unlocked training/exam curriculum star tier for difficulty penalty.
 * - Rescued by Quality Boost (capped at MAX Lv.10 -> +36% max, insufficient alone at 4★–5★+)
 *   and strategic Faculty Mentorship (+10%..+55% per assigned classroom mentor!).
 */
export function getExamPassRate(
  save: AcademySave,
  variantId?: CatVariantId,
  nowMs = Date.now()
): number {
  if (isExamCharmActive(save, nowMs)) return 1.0;

  const relics = getRelicBonuses(save);
  let highestStars = 0;
  let bestQualityBonus = 0;
  let totalFacultyRescue = 0;

  for (const r of ROOMS) {
    if ((r.kind === 'training' || r.kind === 'exam') && save.rooms[r.id]?.unlocked) {
      const st = getRoomStats(save, r.id, nowMs);
      if (st.starTier > highestStars) highestStars = st.starTier;
      if (st.qualityPassBonus > bestQualityBonus) bestQualityBonus = st.qualityPassBonus;
      // Teaching classroom mentors contribute 85% of their mentorship bonus to campus-wide exam readiness
      if (r.kind === 'training') {
        totalFacultyRescue += st.facultyMentorshipBonus * 0.85;
      }
    }
  }

  const penalty = getStarDifficultyPenalty(highestStars);
  let pass =
    BASE_EXAM_PASS_RATE -
    penalty +
    bestQualityBonus +
    Math.min(0.75, totalFacultyRescue) +
    getStarterIqPassBonus(save.starterIqTier || 0) +
    relics.examBonus;

  if (variantId && CAT_VARIANT_MAP[variantId]) {
    pass += CAT_VARIANT_MAP[variantId].examAptitudeBonus;
  }

  return Math.max(MIN_EXAM_PASS_RATE, Math.min(MAX_EXAM_PASS_RATE, pass));
}

export function getRecipeRevenuePerSec(
  save: AcademySave,
  id: SnackRecipeId,
  nowMs = Date.now()
): number {
  const lvl = save.recipes[id] || 0;
  if (lvl <= 0 || !save.rooms.lounge?.unlocked) return 0;
  const def = SNACK_RECIPE_MAP[id];
  const relics = getRelicBonuses(save);
  const overclockMult = isOverclockActive(save, nowMs) ? 2 : 1;
  const loungeMult = 1 + Math.max(0, (save.rooms.lounge.outputLevel || 1) - 1) * 0.14;
  const assignedLounge = getAssignedFacultyForRoom(save, 'lounge');
  const grokMult =
    assignedLounge === 'grok'
      ? 1 + (save.faculty.grok || 1) * 0.25
      : assignedLounge
        ? 1 + (save.faculty[assignedLounge] || 1) * 0.1
        : 1;
  return (
    def.baseRevenuePerSec *
    (1 + (lvl - 1) * 0.25) *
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
  return Math.round(def.baseUpgradeCost * Math.pow(1.42, lvl - 1));
}

export function getFacultyUpgradeCost(save: AcademySave, id: FacultyId): number {
  const def = FACULTY_MAP[id];
  const lvl = save.faculty[id] || 0;
  if (lvl <= 0) return def.hireCostGems;
  // v2.4: Faculty upgrades spend Star Gems (💎) with steep scaling: 5 -> 8 -> 13 -> 21 -> 34 -> ...
  return Math.round(5 * Math.pow(1.62, lvl - 1));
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
  const arrivalRate = admStats.seats / (admStats.durationSec * 2.4);
  const relics = getRelicBonuses(save);

  let trainingRate = 0;
  let weightedTrainingGold = 0;
  for (const r of ROOMS) {
    if (r.kind !== 'training' || !save.unlockedWings.includes(r.wingId) || !save.rooms[r.id]?.unlocked) {
      continue;
    }
    const st = getRoomStats(save, r.id, nowMs);
    const rate = st.seats / st.durationSec;
    trainingRate += rate;
    weightedTrainingGold += rate * st.outputGold;
  }

  const effectiveTrainRate = Math.min(arrivalRate * 1.4, trainingRate);
  const avgTrainGold = trainingRate > 0 ? weightedTrainingGold / trainingRate : 0;

  const examUnlocked = Boolean(save.rooms.exam?.unlocked);
  const prodUnlocked = Boolean(save.rooms.production?.unlocked);
  const agiUnlocked = save.unlockedWings.includes('agi_spire') && save.rooms.ultra_gate?.unlocked;
  const avgExamPassRate = getExamPassRate(save, undefined, nowMs);
  const examStats = getRoomStats(save, 'exam', nowMs);
  const prodStats = getRoomStats(save, 'production', nowMs);
  const ultraStats = getRoomStats(save, 'ultra_gate', nowMs);

  const graduatesPerSec = examUnlocked
    ? Math.max(
        0.025,
        Math.min(effectiveTrainRate, examStats.seats / examStats.durationSec) *
          avgExamPassRate *
          0.5
      )
    : Math.max(0.025, effectiveTrainRate * 0.4);

  const avgGradIq = 120 + getStarterIqBonus(save.starterIqTier || 0);
  const prodLinearPayout = computeProductionPayout(save, avgGradIq, 1, nowMs);
  const prodBonus = agiUnlocked
    ? ultraStats.outputGold + (prodUnlocked ? prodLinearPayout : 0)
    : (prodUnlocked ? prodLinearPayout : 0) + (examUnlocked ? examStats.outputGold : 16);

  const tuitionGoldPerSec = effectiveTrainRate * avgTrainGold + graduatesPerSec * prodBonus;

  let snackBarGoldPerSec = 0;
  for (const rec of SNACK_RECIPES) {
    snackBarGoldPerSec += getRecipeRevenuePerSec(save, rec.id, nowMs);
  }

  const deepseekBonus =
    (save.faculty.deepseek || 0) > 0 ? (save.faculty.deepseek || 0) * 0.04 : 0;
  const gemChancePerGraduate = Math.min(
    0.75,
    0.16 + deepseekBonus + relics.gemChanceBonus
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
  const offlineFactor = 0.8;
  const graduatesEarned = Math.floor(rates.graduatesPerSec * effectiveSeconds * offlineFactor);
  const tuitionGold = Math.round(rates.tuitionGoldPerSec * effectiveSeconds * offlineFactor);
  const snackBarGold = Math.round(rates.snackBarGoldPerSec * effectiveSeconds * offlineFactor);
  // Gems are earned via Main Quests, Daily Quests & Endless Achievements (no direct graduation gem drops!)
  const gemsEarned = 0;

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
    reputation: save.reputation + report.graduatesEarned,
    totalGoldEarned: save.totalGoldEarned + report.totalGold,
    totalGraduates: save.totalGraduates + report.graduatesEarned,
    totalExamsPassed: save.totalExamsPassed + report.graduatesEarned,
    maxOfflineSecondsClaimed: Math.max(
      save.maxOfflineSecondsClaimed || 0,
      report.effectiveSeconds
    ),
    variantGraduates: nextVariantGrads,
    lastSavedAt: nowMs,
    updatedAt: nowMs,
  };
}

export function getMetricValue(save: AcademySave, metric: TrackableMetric): number {
  switch (metric) {
    case 'graduates':
      return save.totalGraduates;
    case 'exams_passed':
      return save.totalExamsPassed;
    case 'gold_earned':
      return Math.floor(save.totalGoldEarned);
    case 'rooms_unlocked':
      return Object.values(save.rooms).filter((r) => r.unlocked).length;
    case 'wings_unlocked':
      return save.unlockedWings.length;
    case 'recipes_level':
      return Object.values(save.recipes).reduce((acc, lvl) => acc + lvl, 0);
    case 'variants_unlocked':
      return save.unlockedVariants.length;
    case 'faculty_hired':
      return Object.values(save.faculty).filter((lvl) => lvl > 0).length;
    case 'relics_owned':
      return save.ownedRelics.length;
    case 'pets_given':
      return save.totalPetsGiven || 0;
    case 'orbs_collected':
      return save.totalOrbsCollected || 0;
    case 'offline_seconds':
      return save.maxOfflineSecondsClaimed || 0;
    case 'headmaster_rank':
      return save.headmasterRank;
    case 'max_room_seats':
      return Math.max(
        0,
        ...ROOMS.map((r) => (save.rooms[r.id]?.unlocked ? getRoomStats(save, r.id).seats : 0))
      );
    case 'total_classes':
      return save.totalClassesCompleted || 0;
    case 'total_upgrades':
      return save.totalUpgradesBought || 0;
    case 'total_snacks':
      return save.totalSnacksServed || 0;
    case 'total_seats':
      return ROOMS.reduce(
        (acc, r) => (save.rooms[r.id]?.unlocked ? acc + getRoomStats(save, r.id).seats : acc),
        0
      );
    case 'faculty_total_level':
      return Object.values(save.faculty).reduce((acc, lvl) => acc + (lvl || 0), 0);
    case 'rooms_total_level':
      return Object.values(save.rooms).reduce(
        (acc, r) => (r.unlocked ? acc + r.outputLevel + r.seatLevel + r.speedLevel + r.examLevel - 3 : acc),
        0
      );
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
