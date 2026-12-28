import { describe, expect, it } from 'vitest';
import {
  BASE_EXAM_PASS_RATE,
  EXAM_QUALITY_MAX_LEVEL,
  GROWTH_EXAM,
  MIN_EXAM_PASS_RATE,
  computeBulkUpgrade,
  computeProductionPayout,
  createInitialSave,
  getAssignedFacultyForRoom,
  getExamPassRate,
  getQualityGoldMultiplier,
  getRoomPassRate,
  getRoomPassRateBreakdown,
  getRoomStarTier,
  getRoomStats,
  getStarDifficultyPenalty,
  getStarterIqBonus,
  getStarterIqPassBonus,
  getStarterIqTuitionMult,
  getStarterIqUpgradeCostGems,
  getStudentIqGoldMultiplier,
  resolveExamFailure,
} from '../simulation';

describe('v3.2 Strategy Mechanics — Star Difficulty Curve, Quality Cap, Faculty Rescue, Retake/Yield & Starter IQ Gems', () => {
  it('starts at 88% (0★) and NEVER lowers pass rate on pure +1 output upgrades below Lv.10', () => {
    const save = createInitialSave(1_000_000);
    expect(getRoomStarTier(1)).toBe(0);
    expect(getExamPassRate(save)).toBeCloseTo(BASE_EXAM_PASS_RATE, 4);
    expect(getRoomPassRate(save, 'pretraining')).toBeCloseTo(0.88, 4);

    // Upgrade outputLevel to 9 (still 0★) -> pass rate MUST stay 88%!
    save.rooms.pretraining.outputLevel = 9;
    expect(getRoomStarTier(9)).toBe(0);
    expect(getExamPassRate(save)).toBeCloseTo(0.88, 4);
    expect(getRoomPassRate(save, 'pretraining')).toBeCloseTo(0.88, 4);
  });

  it('applies steep cliff-like difficulty penalties at 1★ -> 5★+ down to 10% floor', () => {
    const save = createInitialSave(1_000_000);

    // 1★ (Lv.10): 88% - 15% = 73%
    save.rooms.pretraining.outputLevel = 10;
    expect(getRoomStarTier(10)).toBe(1);
    expect(getStarDifficultyPenalty(1)).toBeCloseTo(0.15, 4);
    expect(getExamPassRate(save)).toBeCloseTo(0.73, 4);

    // 2★ (Lv.25): 88% - 32% = 56%
    save.rooms.pretraining.outputLevel = 25;
    expect(getRoomStarTier(25)).toBe(2);
    expect(getExamPassRate(save)).toBeCloseTo(0.56, 4);

    // 3★ (Lv.50): 88% - 52% = 36%
    save.rooms.pretraining.outputLevel = 50;
    expect(getRoomStarTier(50)).toBe(3);
    expect(getExamPassRate(save)).toBeCloseTo(0.36, 4);

    // 4★ (Lv.100): 88% - 72% = 16%
    save.rooms.pretraining.outputLevel = 100;
    expect(getRoomStarTier(100)).toBe(4);
    expect(getExamPassRate(save)).toBeCloseTo(0.16, 4);

    // 5★ (Lv.150): 88% - 92% -> 10% floor!
    save.rooms.pretraining.outputLevel = 150;
    expect(getRoomStarTier(150)).toBe(5);
    expect(getExamPassRate(save)).toBeCloseTo(MIN_EXAM_PASS_RATE, 4);
  });

  it('enforces steep 4.8x cost & MAX Lv.10 cap (+18% max) so 5★ + MAX quality + NO faculty stays in 10%-30% danger zone', () => {
    expect(GROWTH_EXAM).toBeGreaterThanOrEqual(4.0);
    expect(EXAM_QUALITY_MAX_LEVEL).toBe(10);

    // Cannot buy past MAX Lv.10
    const atCap = computeBulkUpgrade(100, GROWTH_EXAM, 10, '10x', 1e18, EXAM_QUALITY_MAX_LEVEL);
    expect(atCap.count).toBe(0);

    // At 5★, even MAX Lv.10 quality (+18%) with NO faculty yields 88 - 92 + 18 = 14% (strictly in 10%-30%!)
    const save = createInitialSave(1_000_000);
    save.rooms.pretraining.outputLevel = 150; // 5★ (-92%)
    save.rooms.pretraining.examLevel = 10; // MAX (+18%)
    const fiveStarNoFaculty = getExamPassRate(save);
    expect(fiveStarNoFaculty).toBeCloseTo(0.14, 4);
    expect(fiveStarNoFaculty).toBeGreaterThanOrEqual(0.10);
    expect(fiveStarNoFaculty).toBeLessThanOrEqual(0.30);

    // Benchmark Exam Hall strictly prohibits faculty assignment!
    save.rooms.exam.unlocked = true;
    save.faculty.deepseek = 5;
    save.facultyAssignments.deepseek = 'exam';
    expect(getAssignedFacultyForRoom(save, 'exam')).toBeNull();

    // Assigning & upgrading Faculty to a teaching classroom rescues 5★ pass rate strongly (>68% campus / 79% room)!
    save.facultyAssignments.deepseek = 'pretraining';
    expect(getAssignedFacultyForRoom(save, 'pretraining')).toBe('deepseek');
    const rescuedRoomRate = getRoomPassRate(save, 'pretraining');
    expect(rescuedRoomRate).toBeGreaterThanOrEqual(0.75);

    // Quality level & Student IQ directly amplify gold earnings!
    expect(getQualityGoldMultiplier(1)).toBeCloseTo(1.0, 4);
    expect(getQualityGoldMultiplier(10)).toBeCloseTo(2.08, 4);
    expect(getStudentIqGoldMultiplier(100)).toBeCloseTo(1.0, 4);
    expect(getStudentIqGoldMultiplier(225)).toBeCloseTo(1.5, 4);

    // Transparent pass rate breakdown matches room pass rate
    const bd = getRoomPassRateBreakdown(save, 'pretraining');
    expect(bd.basePct).toBe(88);
    expect(bd.penaltyPct).toBe(92);
    expect(bd.qualityPct).toBe(18);
    expect(bd.facultyPct).toBeGreaterThanOrEqual(60);
  });

  it('retakes up to 2 times while stamina holds, then yields seat to rest (prevents permanent lock)', () => {
    // 1st fail at 100 stamina -> retake 1/2 (stamina 72)
    const r1 = resolveExamFailure(100, 0);
    expect(r1.action).toBe('retake');
    expect(r1.nextRetakeCount).toBe(1);
    expect(r1.nextStamina).toBe(72);

    // 2nd fail at 72 stamina -> retake 2/2 (stamina 44)
    const r2 = resolveExamFailure(r1.nextStamina, r1.nextRetakeCount);
    expect(r2.action).toBe('retake');
    expect(r2.nextRetakeCount).toBe(2);
    expect(r2.nextStamina).toBe(44);

    // 3rd fail (retake limit reached!) -> yield_and_rest immediately!
    const r3 = resolveExamFailure(r2.nextStamina, r2.nextRetakeCount);
    expect(r3.action).toBe('yield_and_rest');
    expect(r3.nextRetakeCount).toBe(0);

    // Low stamina fail even on first attempt -> yield_and_rest immediately!
    const lowStam = resolveExamFailure(40, 0);
    expect(lowStam.action).toBe('yield_and_rest');
  });

  it('scales Freshman Starter IQ Breakthrough steeply in Gems and boosts IQ, Pass Rate & Tuition', () => {
    expect(getStarterIqUpgradeCostGems(0)).toBe(50);
    expect(getStarterIqUpgradeCostGems(1)).toBe(160);
    expect(getStarterIqUpgradeCostGems(2)).toBe(480);
    expect(getStarterIqUpgradeCostGems(3)).toBe(1400);
    expect(getStarterIqUpgradeCostGems(4)).toBe(3800);
    expect(getStarterIqUpgradeCostGems(5)).toBe(9800);

    expect(getStarterIqBonus(2)).toBe(70);
    expect(getStarterIqPassBonus(2)).toBeCloseTo(0.10, 4);
    expect(getStarterIqTuitionMult(2)).toBeCloseTo(1.40, 4);

    const save = createInitialSave(1_000_000);
    save.rooms.pretraining.outputLevel = 100; // 4★ (30%)
    const baseOutput = getRoomStats(save, 'pretraining').outputGold;
    const basePass = getExamPassRate(save);

    save.starterIqTier = 2; // Gen-3 (+70 IQ, +10% pass, +40% tuition)
    const upgradedOutput = getRoomStats(save, 'pretraining').outputGold;
    const upgradedPass = getExamPassRate(save);

    expect(upgradedPass).toBeCloseTo(basePass + 0.10, 4);
    expect(upgradedOutput).toBeGreaterThan(baseOutput * 1.35);
  });

  it('settles Production Portal gold strictly linearly by student final IQ (2x IQ = 2x payout, 3x IQ = 3x payout)', () => {
    const save = createInitialSave(1_000_000);
    save.rooms.production.unlocked = true;

    const p100 = computeProductionPayout(save, 100);
    const p200 = computeProductionPayout(save, 200);
    const p300 = computeProductionPayout(save, 300);

    expect(p200).toBe(p100 * 2);
    expect(p300).toBe(p100 * 3);

    // Changing production.outputLevel or examLevel MUST NOT alter the linear IQ payout!
    save.rooms.production.outputLevel = 99;
    save.rooms.production.examLevel = 10;
    expect(computeProductionPayout(save, 100)).toBe(p100);
    expect(computeProductionPayout(save, 300)).toBe(p300);
  });
});
