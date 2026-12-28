import { describe, expect, it } from 'vitest';
import { computeTargetLighting, stepVisualLighting } from '../daylightLighting';

describe('daylightLighting — continuous smoothstep & exponential fade', () => {
  it('has zero abrupt jumps across the full 24-hour cycle (every 1-minute step)', () => {
    let prev = computeTargetLighting(0);
    for (let m = 1; m <= 1440; m++) {
      const curr = computeTargetLighting(m % 1440);
      expect(Math.abs(curr.nightAlpha - prev.nightAlpha)).toBeLessThan(0.02);
      expect(Math.abs(curr.duskAlpha - prev.duskAlpha)).toBeLessThan(0.02);
      expect(Math.abs(curr.dawnAlpha - prev.dawnAlpha)).toBeLessThan(0.02);
      expect(Math.abs(curr.lightBoost - prev.lightBoost)).toBeLessThan(0.02);
      expect(Math.abs(curr.skyBottom[0] - prev.skyBottom[0])).toBeLessThan(6);
      prev = curr;
    }
  });

  it('fades smoothly over ~1.5-2.0s when manually switching from Day to Night', () => {
    let cur = computeTargetLighting(720); // Day
    const target = computeTargetLighting(0, 'night'); // Night

    // After 1 frame (16ms), should NOT jump instantaneously to night
    cur = stepVisualLighting(cur, target, 0.016, 2.0);
    expect(cur.nightAlpha).toBeGreaterThan(0.005);
    expect(cur.nightAlpha).toBeLessThan(0.05);

    // After 1.5s (~90 frames), should have smoothly converged >90% toward night
    for (let i = 0; i < 90; i++) {
      cur = stepVisualLighting(cur, target, 1 / 60, 2.0);
    }
    expect(cur.nightAlpha).toBeGreaterThan(target.nightAlpha * 0.92);
    expect(cur.lightBoost).toBeGreaterThan(target.lightBoost * 0.92);
  });
});
