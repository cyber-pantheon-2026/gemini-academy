import { describe, expect, it } from 'vitest';
import {
  BASE_EXAM_PASS_RATE,
  EXAM_QUALITY_MAX_LEVEL,
  GROWTH_EXAM,
  MIN_EXAM_PASS_RATE,
  computeBulkUpgrade,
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

    // 1★ (Lv.10): 88% - 8% = 80%
    save.rooms.pretraining.outputLevel = 10;
    expect(getRoomStarTier(10)).toBe(1);
    expect(getStarDifficultyPenalty(1)).toBeCloseTo(0.08, 4);
    expect(getExamPassRate(save)).toBeCloseTo(0.80, 4);

    // 2★ (Lv.25): 88% - 20% = 68%
    save.rooms.pretraining.outputLevel = 25;
    expect(getRoomStarTier(25)).toBe(2);
    expect(getExamPassRate(save)).toBeCloseTo(0.68, 4);

    // 3★ (Lv.50): 88% - 36% = 52%
    save.rooms.pretraining.outputLevel = 50;
    expect(getRoomStarTier(50)).toBe(3);
    expect(getExamPassRate(save)).toBeCloseTo(0.52, 4);

    // 4★ (Lv.100): 88% - 58% = 30%
    save.rooms.pretraining.outputLevel = 100;
    expect(getRoomStarTier(100)).toBe(4);
    expect(getExamPassRate(save)).toBeCloseTo(0.30, 4);

    // 5★ (Lv.150): 88% - 78% = 10% floor!
    save.rooms.pretraining.outputLevel = 150;
    expect(getRoomStarTier(150)).toBe(5);
    expect(getExamPassRate(save)).toBeCloseTo(MIN_EXAM_PASS_RATE, 4);
  });

  it('enforces steep 4.8x cost & MAX Lv.10 cap on Exam Quality (+36% max, insufficient alone at 5★)', () => {
    expect(GROWTH_EXAM).toBeGreaterThanOrEqual(4.0);
    expect(EXAM_QUALITY_MAX_LEVEL).toBe(10);

    // Cannot buy past MAX Lv.10
    const atCap = computeBulkUpgrade(100, GROWTH_EXAM, 10, '10x', 1e18, EXAM_QUALITY_MAX_LEVEL);
    expect(atCap.count).toBe(0);

    // At 5★, even MAX Lv.10 quality (+36%) only brings pass rate to 46% (still hard without Faculty!)
    const save = createInitialSave(1_000_000);
    save.rooms.pretraining.outputLevel = 150; // 5★ (-78%)
    save.rooms.pretraining.examLevel = 10; // MAX (+36%)
    expect(getExamPassRate(save)).toBeCloseTo(0.46, 4);

    // Benchmark Exam Hall strictly prohibits faculty assignment!
    save.rooms.exam.unlocked = true;
    save.faculty.deepseek = 4;
    save.facultyAssignments.deepseek = 'exam';
    expect(getAssignedFacultyForRoom(save, 'exam')).toBeNull();

    // Assigning & upgrading Faculty to a teaching classroom rescues 5★ pass rate strongly!
    save.facultyAssignments.deepseek = 'pretraining';
    expect(getAssignedFacultyForRoom(save, 'pretraining')).toBe('deepseek');
    const rescuedRate = getExamPassRate(save);
    expect(rescuedRate).toBeGreaterThan(0.85);

    // Quality level & Student IQ directly amplify gold earnings!
    expect(getQualityGoldMultiplier(1)).toBeCloseTo(1.0, 4);
    expect(getQualityGoldMultiplier(10)).toBeCloseTo(2.08, 4);
    expect(getStudentIqGoldMultiplier(100)).toBeCloseTo(1.0, 4);
    expect(getStudentIqGoldMultiplier(225)).toBeCloseTo(1.5, 4);

    // Transparent pass rate breakdown matches room pass rate
    const bd = getRoomPassRateBreakdown(save, 'pretraining');
    expect(bd.basePct).toBe(88);
    expect(bd.penaltyPct).toBe(78);
    expect(bd.qualityPct).toBe(36);
    expect(bd.facultyPct).toBeGreaterThan(30);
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
});
