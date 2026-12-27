import { describe, expect, it } from 'vitest';
import {
  GROWTH_OUTPUT,
  MAX_OFFLINE_SECONDS,
  applyOfflineEarnings,
  computeBulkUpgrade,
  computeOfflineEarnings,
  createInitialSave,
  formatNumber,
  getEconomyRates,
  getExamPassRate,
  getMilestoneMultiplier,
  getRoomStats,
  resolveDaylightPhase,
} from '../simulation';
import { findGridPath, vectorToDir8 } from '../gridPathfinding';
import { normalizeAcademySave } from '../cloudSave';

describe('Gemini Magic Academy v2.0 — Cutaway Grid, Exponential Economy & Exam Engine', () => {
  it('computes exact exponential bulk upgrades (1x / 10x / MAX) and milestone multipliers', () => {
    const one = computeBulkUpgrade(100, GROWTH_OUTPUT, 1, '1x', 10_000);
    expect(one).toEqual({ count: 1, totalCost: 100 });

    const ten = computeBulkUpgrade(100, GROWTH_OUTPUT, 1, '10x', 100_000);
    expect(ten.count).toBe(10);
    // Geometric sum: 100 * (1.2^10 - 1) / 0.2 ≈ 2595.87
    expect(ten.totalCost).toBe(2596);

    const maxBuy = computeBulkUpgrade(100, GROWTH_OUTPUT, 1, 'MAX', 400);
    // 100 + 120 + 144 = 364 <= 400 (3 upgrades)
    expect(maxBuy.count).toBe(3);
    expect(maxBuy.totalCost).toBe(364);

    // Milestones: Lv10=2x, Lv25=6x, Lv50=30x, Lv100=300x
    expect(getMilestoneMultiplier(9)).toBe(1);
    expect(getMilestoneMultiplier(10)).toBe(2);
    expect(getMilestoneMultiplier(25)).toBe(6);
    expect(getMilestoneMultiplier(50)).toBe(30);
    expect(getMilestoneMultiplier(100)).toBe(300);
  });

  it('formats huge exponential numbers cleanly across K / M / B / T / Qa / Qi', () => {
    expect(formatNumber(950)).toBe('950');
    expect(formatNumber(25_400)).toBe('25.4K');
    expect(formatNumber(3_450_000)).toBe('3.45M');
    expect(formatNumber(7_890_000_000)).toBe('7.89B');
    expect(formatNumber(1.25e12)).toBe('1.25T');
    expect(formatNumber(4.5e15)).toBe('4.50Qa');
    expect(formatNumber(9.1e18)).toBe('9.10Qi');
  });

  it('routes students through corridors and doorways with A* pathfinding and maps all 8 directions', () => {
    // Route from Admissions seat (9, 13) to Exam Hall seat (10, 4) across 32x24 Grand Campus
    const path = findGridPath({ gx: 9, gy: 13 }, { gx: 10, gy: 4 });
    expect(path.length).toBeGreaterThan(10);
    expect(path[path.length - 1]).toEqual({ gx: 10, gy: 4 });
    // Must traverse main East-West corridor (gy = 16 or 17) and North corridor (gy = 8 or 9)
    expect(path.some((pt) => pt.gy === 16 || pt.gy === 17)).toBe(true);
    expect(path.some((pt) => pt.gy === 8 || pt.gy === 9)).toBe(true);

    // Verify 8-direction vector mapping
    expect(vectorToDir8(1, 1)).toBe('S');
    expect(vectorToDir8(-1, -1)).toBe('N');
    expect(vectorToDir8(1, -1)).toBe('E');
    expect(vectorToDir8(-1, 1)).toBe('W');
    expect(vectorToDir8(1, 0)).toBe('SE');
    expect(vectorToDir8(0, 1)).toBe('SW');
    expect(vectorToDir8(-1, 0)).toBe('NW');
    expect(vectorToDir8(0, -1)).toBe('NE');
  });

  it('applies Arcane Shop Relics & Timed Boosts (Overclock 2x & Exam Pass Charm 100%)', () => {
    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0);
    const baseStats = getRoomStats(save, 'pretraining', t0);

    // Buy Starlight Fountain (+25% tuition) & Compute Obelisk (+20% speed)
    save.ownedRelics = ['starlight_fountain', 'compute_obelisk'];
    const relicStats = getRoomStats(save, 'pretraining', t0);
    expect(relicStats.outputGold).toBeGreaterThan(baseStats.outputGold);
    expect(relicStats.durationSec).toBeLessThan(baseStats.durationSec);

    // Activate GPU Overclock 2x & Guaranteed Exam Charm
    save.overclockUntil = t0 + 300_000;
    save.examCharmUntil = t0 + 180_000;
    const boostedStats = getRoomStats(save, 'pretraining', t0);
    expect(boostedStats.outputGold).toBeGreaterThanOrEqual(relicStats.outputGold * 1.9);
    expect(getExamPassRate(save, 'starlight', t0)).toBe(1.0);
  });

  it('scales Benchmark Exam pass rate and room output with Faculty assignment & upgrades', () => {
    const save = createInitialSave(1_700_000_000_000);
    const basePass = getExamPassRate(save, 'starlight');
    const baseExamStats = getRoomStats(save, 'exam');

    // Hire DeepSeek & assign to Exam Hall (specialty!) + upgrade exam room
    save.faculty.deepseek = 3;
    save.facultyAssignments.deepseek = 'exam';
    save.rooms.exam.examLevel = 5;
    save.rooms.exam.outputLevel = 10;

    const boostedPass = getExamPassRate(save, 'starlight');
    const boostedExamStats = getRoomStats(save, 'exam');

    expect(boostedPass).toBeGreaterThan(basePass);
    expect(boostedPass).toBeLessThanOrEqual(0.98);
    expect(boostedExamStats.assignedFaculty).toBe('deepseek');
    expect(boostedExamStats.milestoneMult).toBe(2);
    expect(boostedExamStats.outputGold).toBeGreaterThan(baseExamStats.outputGold * 5);
  });

  it('computes real-world offline earnings with 24h cap & migrates v1 saves cleanly', () => {
    const t0 = 1_700_000_000_000;
    const save = createInitialSave(t0, 'zh-TW');
    const rates = getEconomyRates(save);
    expect(rates.totalGoldPerSec).toBeGreaterThan(0);

    const report2h = computeOfflineEarnings(save, t0 + 2 * 3600 * 1000);
    expect(report2h.effectiveSeconds).toBe(7200);
    expect(report2h.wasCapped).toBe(false);
    expect(report2h.totalGold).toBeGreaterThan(0);

    const report48h = computeOfflineEarnings(save, t0 + 48 * 3600 * 1000);
    expect(report48h.effectiveSeconds).toBe(MAX_OFFLINE_SECONDS);
    expect(report48h.wasCapped).toBe(true);

    const applied = applyOfflineEarnings(save, report2h, t0 + 7200 * 1000);
    expect(applied.gold).toBe(save.gold + report2h.totalGold);
    expect(applied.totalGraduates).toBe(report2h.graduatesEarned);

    // Daylight clock
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 6, 0), 'auto')).toBe('dawn');
    expect(resolveDaylightPhase(new Date(2026, 0, 1, 22, 0), 'auto')).toBe('night');

    // Backward-compatible v1 -> v3 migration
    const migrated = normalizeAcademySave({ gold: 500, soundEnabled: false });
    expect(migrated).not.toBeNull();
    expect(migrated!.version).toBe(3);
    expect(migrated!.audio.muted).toBe(true);
    expect(migrated!.unlockedWings).toContain('core');
    expect(migrated!.rooms.pretraining.unlocked).toBe(true);
  });
});
