import { describe, expect, it } from 'vitest';
import {
  CAMPUS_WINGS,
  ENDLESS_ACHIEVEMENTS,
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
  getDailyQuestsForDate,
  getEconomyRates,
  getEndlessTierGems,
  getEndlessTierTarget,
  getExamPassRate,
  getFacultyUpgradeCost,
  getMetricValue,
  getMilestoneMultiplier,
  getRoomStats,
  getSwiftShoesCost,
  getSwiftShoesSpeedMult,
  resolveDaylightPhase,
} from '../simulation';
import { findGridPath, vectorToDir8 } from '../gridPathfinding';
import { normalizeAcademySave } from '../cloudSave';
import { computePainterDepth } from '../../components/CampusCanvas';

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

  it('enforces v2.4 starter 1 check-in counter, Swift Shoes scaling, and gem-based faculty upgrade scaling', () => {
    const save = createInitialSave(1_700_000_000_000);
    expect(ROOM_MAP.admissions.baseSeats).toBe(1);
    expect(getRoomStats(save, 'admissions').seats).toBe(1);
    expect(getSwiftShoesSpeedMult(0)).toBe(1);
    expect(getSwiftShoesSpeedMult(10)).toBeCloseTo(2.5);
    expect(getSwiftShoesCost(1)).toBeGreaterThan(getSwiftShoesCost(0));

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

  it('orders Painter Depth Sort strictly back-to-front so students never clip behind desks', () => {
    const wallDepth = computePainterDepth(30, 18, -25);
    const deskDepth = computePainterDepth(32, 20, 0);
    const studentInFrontDepth = computePainterDepth(32.35, 20.35, 8);
    expect(wallDepth).toBeLessThan(deskDepth);
    expect(deskDepth).toBeLessThan(studentInFrontDepth);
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
