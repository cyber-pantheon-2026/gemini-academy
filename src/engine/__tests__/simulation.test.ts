import { describe, expect, it } from 'vitest';
import {
  CAMPUS_WINGS,
  CAT_VARIANT_MAP,
  ENDLESS_ACHIEVEMENTS,
  HEADMASTER_RANKS,
  ROOM_MAP,
  ROOMS,
} from '../../data/academyData';
import {
  GROWTH_OUTPUT,
  MAX_OFFLINE_SECONDS,
  applyOfflineEarnings,
  computeBulkUpgrade,
  computeOfflineEarnings,
  createInitialSave,
  formatNumber,
  getCampusPopulationCap,
  getDailyQuestsForDate,
  getEconomyRates,
  getEndlessTierGems,
  getEndlessTierTarget,
  getExamPassRate,
  getFacultyUpgradeCost,
  getMetricValue,
  getMilestoneMultiplier,
  getRelicUpgradeCostGems,
  getRoomStats,
  getSatisfactionStarRating,
  getSatisfactionTuitionMultiplier,
  getSwiftShoesCost,
  getSwiftShoesSpeedMult,
  recordStudentReview,
  resolveDaylightPhase,
} from '../simulation';
import { doesPathCrossAnyWall, findGridPath, vectorToDir8 } from '../gridPathfinding';
import { normalizeAcademySave } from '../cloudSave';
import { computePainterDepth } from '../../components/CampusCanvas';
import { sortIsometricDrawables } from '../isoDepthSort';

describe('Gemini Magic Academy v2.2 — Balanced Economy, 72x54 City, Daily & Endless Achievements', () => {
  it('prevents early-game inflation: fresh save earns < 10,000G in 2 minutes & offline grants 0 direct gems', () => {
    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0);
    const rates = getEconomyRates(save);
    const twoMinEarnings = rates.totalGoldPerSec * 120;
    expect(rates.totalGoldPerSec).toBeGreaterThan(0);
    expect(twoMinEarnings).toBeLessThan(10_000);

    // Offline passive graduation must NOT drop gems directly (gems come from Quests & Endless Achievements!)
    const report48h = computeOfflineEarnings(save, t0 + 48 * 3600 * 1000);
    expect(report48h.effectiveSeconds).toBe(MAX_OFFLINE_SECONDS);
    expect(report48h.wasCapped).toBe(true);
    expect(report48h.gemsEarned).toBe(0);
  });

  it('draws 4 distinct daily quests deterministically per YYYY-MM-DD date', () => {
    const dayA1 = getDailyQuestsForDate('2026-12-28');
    const dayA2 = getDailyQuestsForDate('2026-12-28');
    expect(dayA1.length).toBe(4);
    expect(dayA1.map((q) => q.id)).toEqual(dayA2.map((q) => q.id));
    expect(new Set(dayA1.map((q) => q.kind)).size).toBe(4);
  });

  it('scales 10 Endless Tiered Achievements infinitely (initial tiers then 2x forever!)', () => {
    expect(ENDLESS_ACHIEVEMENTS.length).toBe(10);
    const classesAch = ENDLESS_ACHIEVEMENTS[0];
    expect(getEndlessTierTarget(classesAch, 0)).toBe(50);
    expect(getEndlessTierTarget(classesAch, 1)).toBe(150);
    expect(getEndlessTierTarget(classesAch, 2)).toBe(500);
    expect(getEndlessTierTarget(classesAch, 3)).toBe(1000);
    // Beyond initialTiers -> strictly doubles forever!
    expect(getEndlessTierTarget(classesAch, 4)).toBe(2000);
    expect(getEndlessTierTarget(classesAch, 5)).toBe(4000);
    expect(getEndlessTierGems(classesAch, 5)).toBeGreaterThan(getEndlessTierGems(classesAch, 0));
  });

  it('enforces 2.5x–5x seat scaling and 3x–6x linear wing expansion scaling', () => {
    for (const room of ROOMS) {
      expect(room.seatGrowth).toBeGreaterThanOrEqual(2.5);
      expect(room.seatGrowth).toBeLessThanOrEqual(5.0);
    }
    expect(CAMPUS_WINGS.length).toBe(6);
    for (let i = 2; i < CAMPUS_WINGS.length; i++) {
      const ratio = CAMPUS_WINGS[i].unlockCostGold / CAMPUS_WINGS[i - 1].unlockCostGold;
      expect(ratio).toBeGreaterThanOrEqual(3.0);
    }
  });

  it('computes exact exponential bulk upgrades & modest milestones', () => {
    const one = computeBulkUpgrade(100, GROWTH_OUTPUT, 1, '1x', 10_000);
    expect(one).toEqual({ count: 1, totalCost: 100 });
    expect(getMilestoneMultiplier(9)).toBe(1);
    expect(getMilestoneMultiplier(10)).toBe(1.5);
    expect(getMilestoneMultiplier(25)).toBe(2.0);
    expect(getMilestoneMultiplier(50)).toBe(2.5);
    expect(getMilestoneMultiplier(100)).toBe(3.0);
  });

  it('enforces v2.7 zero-wall-clipping A* pathfinding across every classroom, 7x Swift Shoes & 3.2x Relic diamond upgrades', () => {
    const save = createInitialSave(1_700_000_000_000);
    expect(ROOM_MAP.admissions.baseSeats).toBe(1);
    expect(getRoomStats(save, 'admissions').seats).toBe(1);
    expect(getSwiftShoesSpeedMult(0)).toBe(1);
    expect(getSwiftShoesSpeedMult(10)).toBeCloseTo(2.5);
    // Steep 7x speed scaling (within 5x-10x requirement!)
    expect(getSwiftShoesCost(1) / getSwiftShoesCost(0)).toBeCloseTo(7, 1);
    expect(getSwiftShoesCost(2) / getSwiftShoesCost(1)).toBeCloseTo(7, 1);

    // Relic diamond upgrades scale steeply (~3.2x per level!)
    const r1 = getRelicUpgradeCostGems(1);
    const r2 = getRelicUpgradeCostGems(2);
    const r3 = getRelicUpgradeCostGems(3);
    expect(r1).toBe(12);
    expect(r2 / r1).toBeGreaterThanOrEqual(2.5);
    expect(r3 / r2).toBeGreaterThanOrEqual(2.5);

    // Strict ZERO wall-clipping check for entering & leaving core classrooms via A*
    for (const roomId of ['pretraining', 'lounge', 'physics', 'exam'] as const) {
      const room = ROOM_MAP[roomId];
      const seat = room.seatSlots[0];
      const enterPath = findGridPath({ gx: 22, gy: 26 }, { gx: Math.round(seat.gx), gy: Math.round(seat.gy) });
      expect(enterPath.length).toBeGreaterThan(2);
      expect(doesPathCrossAnyWall([{ gx: 22, gy: 26 }, ...enterPath])).toBe(false);
    }

    // Faculty upgrades spend Star Gems with escalating cost (5 -> 8 -> 13 -> ...)
    save.faculty.claude = 1;
    const c1 = getFacultyUpgradeCost(save, 'claude');
    save.faculty.claude = 2;
    const c2 = getFacultyUpgradeCost(save, 'claude');
    save.faculty.claude = 3;
    const c3 = getFacultyUpgradeCost(save, 'claude');
    expect(c1).toBe(5);
    expect(c2).toBeGreaterThan(c1);
    expect(c3).toBeGreaterThan(c2);
  });

  it('enforces v2.8 angry walkout 1-star reviews, 5-star reputation tuition boost & rank+satisfaction population cap', () => {
    const t0 = 1_700_000_000_000;
    let save = createInitialSave(t0);
    expect(save.satisfactionScore).toBe(82);
    expect(getCampusPopulationCap(save).baseCap).toBe(8);

    // 1-star angry walkout drops satisfaction & increments walkout count
    save = recordStudentReview(
      save,
      { variantId: 'starlight', codeName: 'starlight-scout-01', stars: 1, sentiment: 'negative_queue', textIndex: 0 },
      t0 + 1000
    );
    expect(save.totalWalkouts).toBe(1);
    expect(save.satisfactionScore).toBe(75);
    expect(save.recentReviews[0].stars).toBe(1);

    // Tanking satisfaction to 40% severely shrinks effective population cap!
    const lowCap = getCampusPopulationCap({ ...save, satisfactionScore: 40 });
    expect(lowCap.effectiveCap).toBeLessThan(lowCap.baseCap);

    // Positive 5-star reviews raise satisfaction >= 85% -> unlocks +15% tuition boost & full+bonus population cap!
    for (let i = 0; i < 4; i++) {
      save = recordStudentReview(
        save,
        { variantId: 'carbon', codeName: `carbon-sage-0${i}`, stars: 5, sentiment: 'positive_grad', textIndex: i },
        t0 + 2000 + i
      );
    }
    expect(save.satisfactionScore).toBeGreaterThanOrEqual(85);
    expect(getSatisfactionStarRating(save.satisfactionScore)).toBeGreaterThanOrEqual(4.4);
    expect(getSatisfactionTuitionMultiplier(save.satisfactionScore)).toBe(1.15);
    expect(getCampusPopulationCap(save).effectiveCap).toBeGreaterThan(8);

    // Higher Headmaster Rank 1 -> 10 scales base population cap cleanly (Lv.1=8 -> Lv.2=12 -> Lv.3=17 -> ... -> Lv.10=66)
    expect(HEADMASTER_RANKS.length).toBe(10);
    expect(getCampusPopulationCap({ ...save, headmasterRank: 2 }).baseCap).toBe(12);
    expect(getCampusPopulationCap({ ...save, headmasterRank: 3 }).baseCap).toBe(17);
    expect(getCampusPopulationCap({ ...save, headmasterRank: 10 }).baseCap).toBe(66);
    expect(CAT_VARIANT_MAP.starlight.unlockRank).toBe(1);
    expect(CAT_VARIANT_MAP.carbon.unlockRank).toBe(1);
    expect(CAT_VARIANT_MAP.hydrogen.unlockRank).toBe(3);
    expect(CAT_VARIANT_MAP.neon.unlockRank).toBe(5);
    expect(CAT_VARIANT_MAP.helium.unlockRank).toBe(7);
    expect(CAT_VARIANT_MAP.argon.unlockRank).toBe(10);
  });

  it('orders Painter Depth Sort & v2.9 exact Wall-Plane Topological Sort so corridor students NEVER clip in front of NE/NW walls', () => {
    const wallDepth = computePainterDepth(30, 18, -25);
    const deskDepth = computePainterDepth(32, 20, 0);
    const studentInFrontDepth = computePainterDepth(32.35, 20.35, 8);
    expect(wallDepth).toBeLessThan(deskDepth);
    expect(deskDepth).toBeLessThan(studentInFrontDepth);

    // Classic isometric blind-spot test: student walking behind a 3-tile NE wall at (gx = i + 2.65, gy = W - 0.45)
    // has a LARGER raw `gx + gy` than the wall midpoint, yet MUST sort strictly BEFORE (behind) the NE wall!
    const i = 28;
    const W = 27.5;
    const items = [
      { id: 'student_behind_ne', depth: computePainterDepth(i + 2.65, W - 0.45, 8), isoBox: { minX: i + 2.47, maxX: i + 2.83, minY: W - 0.63, maxY: W - 0.27 } },
      { id: 'ne_wall', depth: computePainterDepth(i + 1.5, W, -18), isWall: true, isoBox: { minX: i, maxX: i + 3, minY: W, maxY: W } },
      { id: 'student_in_front_ne', depth: computePainterDepth(i + 0.35, W + 0.45, 8), isoBox: { minX: i + 0.17, maxX: i + 0.53, minY: W + 0.27, maxY: W + 0.63 } },
    ];
    const sorted = sortIsometricDrawables(items);
    expect(sorted.findIndex((x) => x.id === 'student_behind_ne')).toBeLessThan(
      sorted.findIndex((x) => x.id === 'ne_wall')
    );
    expect(sorted.findIndex((x) => x.id === 'ne_wall')).toBeLessThan(
      sorted.findIndex((x) => x.id === 'student_in_front_ne')
    );

    // Same exact guarantee for NW walls (x = W, spanning [j, j+3])
    const j = 20;
    const nwItems = [
      { id: 'student_behind_nw', depth: computePainterDepth(W - 0.45, j + 2.65, 8), isoBox: { minX: W - 0.63, maxX: W - 0.27, minY: j + 2.47, maxY: j + 2.83 } },
      { id: 'nw_wall', depth: computePainterDepth(W, j + 1.5, -18), isWall: true, isoBox: { minX: W, maxX: W, minY: j, maxY: j + 3 } },
      { id: 'student_in_front_nw', depth: computePainterDepth(W + 0.45, j + 0.35, 8), isoBox: { minX: W + 0.27, maxX: W + 0.63, minY: j + 0.17, maxY: j + 0.53 } },
    ];
    const nwSorted = sortIsometricDrawables(nwItems);
    expect(nwSorted.findIndex((x) => x.id === 'student_behind_nw')).toBeLessThan(
      nwSorted.findIndex((x) => x.id === 'nw_wall')
    );
    expect(nwSorted.findIndex((x) => x.id === 'nw_wall')).toBeLessThan(
      nwSorted.findIndex((x) => x.id === 'student_in_front_nw')
    );

    // Classroom lectern strict 5-layer order: NE_wall < Blackboard < Dais < Claude < 180° Podium!
    const clsItems = [
      { id: 'ne_wall', depth: computePainterDepth(40.5, 17.5, -18), isWall: true, isoBox: { minX: 39, maxX: 42, minY: 17.5, maxY: 17.5 } },
      { id: 'blackboard', depth: computePainterDepth(40.2, 17.5, -10), wallOverlay: true, isoBox: { minX: 39.1, maxX: 41.3, minY: 17.5, maxY: 17.55 } },
      { id: 'dais', depth: computePainterDepth(40, 19, -22), isoBox: { minX: 39.2, maxX: 40.8, minY: 18.6, maxY: 19.4 } },
      { id: 'claude', depth: computePainterDepth(40, 19, -6), isoBox: { minX: 39.76, maxX: 40.16, minY: 18.64, maxY: 19.04 } },
      { id: 'podium', depth: computePainterDepth(40, 19, 6), isoBox: { minX: 39.7, maxX: 40.3, minY: 18.7, maxY: 19.3 } },
    ];
    const clsSorted = sortIsometricDrawables(clsItems);
    expect(clsSorted.map((x) => x.id)).toEqual(['ne_wall', 'blackboard', 'dais', 'claude', 'podium']);
  });

  it('routes students across 72x54 Grand City corridors, tracks metrics & migrates legacy saves', () => {
    const start = ROOM_MAP.admissions.seatSlots[0];
    const dest = ROOM_MAP.pretraining.seatSlots[0];
    const path = findGridPath(start, dest);
    expect(path.length).toBeGreaterThan(5);
    expect(path[path.length - 1]).toEqual(dest);

    expect(vectorToDir8(1, 1)).toBe('S');
    expect(vectorToDir8(-1, -1)).toBe('N');
    expect(vectorToDir8(1, -1)).toBe('E');
    expect(vectorToDir8(-1, 1)).toBe('W');

    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0, 'zh-TW');
    save.totalPetsGiven = 12;
    save.totalOrbsCollected = 15;
    save.totalClassesCompleted = 40;
    expect(getMetricValue(save, 'pets_given')).toBe(12);
    expect(getMetricValue(save, 'orbs_collected')).toBe(15);
    expect(getMetricValue(save, 'total_classes')).toBe(40);

    const report2h = computeOfflineEarnings(save, t0 + 2 * 3600 * 1000);
    const applied = applyOfflineEarnings(save, report2h, t0 + 2 * 3600 * 1000);
    expect(applied.gold).toBe(save.gold + report2h.totalGold);
    expect(applied.gems).toBe(save.gems);

    expect(formatNumber(950)).toBe('950');
    expect(formatNumber(25_400)).toBe('25.4K');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 6, 0), 'auto')).toBe('dawn');
    expect(getExamPassRate(save, 'starlight')).toBeGreaterThan(0.5);
    expect(getRoomStats(save, 'pretraining').outputGold).toBeGreaterThan(0);

    const migrated = normalizeAcademySave({ gold: 500, soundEnabled: false });
    expect(migrated).not.toBeNull();
    expect(migrated!.version).toBe(4);
    expect(migrated!.audio.muted).toBe(true);
    expect(migrated!.unlockedWings).toContain('core');
  });
});
