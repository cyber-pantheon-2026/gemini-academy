import { describe, expect, it } from 'vitest';
import {
  MAX_OFFLINE_SECONDS,
  applyOfflineEarnings,
  computeOfflineEarnings,
  createInitialSave,
  getEconomyRates,
  getFacilityStats,
  resolveDaylightPhase,
} from '../simulation';
import { normalizeAcademySave } from '../cloudSave';

describe('Gemini Magic Academy — Real-World Clock & Tycoon Engine', () => {
  it('initializes with all 4 canonical Gemini founding houses unlocked', () => {
    const save = createInitialSave(1_700_000_000_000, 'zh-TW');
    expect(save.unlockedVariants).toEqual(['starlight', 'carbon', 'hydrogen', 'neon']);
    expect(save.facilities.gate.unlocked).toBe(true);
    expect(save.facilities.class_elements.unlocked).toBe(true);
    expect(save.facilities.arch.unlocked).toBe(true);
  });

  it('computes real-world offline earnings accurately using Date.now() delta and enforces 24h cap', () => {
    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0, 'zh-TW');
    // Unlock snackbar so both tuition and snack bar revenue accrue offline
    save.facilities.snackbar = { unlocked: true, level: 2, seatLevel: 1, speedLevel: 1 };

    // 2 hours away
    const twoHoursReport = computeOfflineEarnings(save, t0 + 2 * 3600 * 1000);
    expect(twoHoursReport.elapsedSeconds).toBe(7200);
    expect(twoHoursReport.effectiveSeconds).toBe(7200);
    expect(twoHoursReport.wasCapped).toBe(false);
    expect(twoHoursReport.graduatesEarned).toBeGreaterThan(0);
    expect(twoHoursReport.tuitionGold).toBeGreaterThan(0);
    expect(twoHoursReport.snackBarGold).toBeGreaterThan(0);
    expect(twoHoursReport.totalGold).toBe(
      twoHoursReport.tuitionGold + twoHoursReport.snackBarGold
    );

    // 48 hours away -> must cap at 24h (86400s)
    const fortyEightHoursReport = computeOfflineEarnings(save, t0 + 48 * 3600 * 1000);
    expect(fortyEightHoursReport.elapsedSeconds).toBe(48 * 3600);
    expect(fortyEightHoursReport.effectiveSeconds).toBe(MAX_OFFLINE_SECONDS);
    expect(fortyEightHoursReport.wasCapped).toBe(true);

    // Apply offline report updates gold, gems, graduates & lastSavedAt
    const updated = applyOfflineEarnings(save, twoHoursReport, t0 + 7200 * 1000);
    expect(updated.gold).toBe(save.gold + twoHoursReport.totalGold);
    expect(updated.totalGraduates).toBe(twoHoursReport.graduatesEarned);
    expect(updated.lastSavedAt).toBe(t0 + 7200 * 1000);
  });

  it('resolves daylight phases from real local clock or locked manual override', () => {
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 6, 30), 'auto')).toBe('dawn');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 13, 0), 'auto')).toBe('day');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 18, 15), 'auto')).toBe('dusk');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 23, 0), 'auto')).toBe('night');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 13, 0), 'night')).toBe('night');
  });

  it('scales facility throughput and income when upgrading seats, speed, and faculty', () => {
    const save = createInitialSave(1_700_000_000_000);
    const baseRates = getEconomyRates(save);
    const baseStats = getFacilityStats(save, 'class_elements');

    save.facilities.class_elements.level = 3;
    save.facilities.class_elements.seatLevel = 3;
    save.faculty.claude = 2;
    save.faculty.chatgpt = 2;

    const upgradedStats = getFacilityStats(save, 'class_elements');
    const upgradedRates = getEconomyRates(save);

    expect(upgradedStats.seats).toBeGreaterThan(baseStats.seats);
    expect(upgradedStats.durationSec).toBeLessThan(baseStats.durationSec);
    expect(upgradedRates.totalGoldPerSec).toBeGreaterThan(baseRates.totalGoldPerSec);
  });

  it('normalizes legacy or partial saves cleanly without crashing', () => {
    const normalized = normalizeAcademySave({
      gold: 999,
      facilities: {
        gate: { unlocked: true, level: 2, seatLevel: 1, speedLevel: 1 },
      },
    });
    expect(normalized).not.toBeNull();
    expect(normalized!.gold).toBe(999);
    expect(normalized!.facilities.arch.unlocked).toBe(true);
    expect(normalized!.unlockedVariants).toHaveLength(4);
  });
});
