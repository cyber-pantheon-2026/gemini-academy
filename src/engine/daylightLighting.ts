import type { DaylightPhase } from '../types';

export type RgbTuple = [number, number, number];

export interface VisualLightingState {
  skyTop: RgbTuple;
  skyBottom: RgbTuple;
  dawnAlpha: number;
  duskAlpha: number;
  nightAlpha: number;
  vignetteAlpha: number;
  vignetteNightMix: number; // 0 = dusk plum vignette, 1 = deep midnight indigo vignette
  lightBoost: number; // 0..0.72 additive point-light glow intensity
}

const PHASE_PRESETS: Record<DaylightPhase, VisualLightingState> = {
  dawn: {
    skyTop: [36, 20, 71],       // #241447
    skyBottom: [147, 51, 234],  // #9333EA
    dawnAlpha: 0.14,
    duskAlpha: 0,
    nightAlpha: 0.05,
    vignetteAlpha: 0.22,
    vignetteNightMix: 0.2,
    lightBoost: 0.24,
  },
  day: {
    skyTop: [30, 58, 138],      // #1E3A8A
    skyBottom: [59, 130, 246],  // #3B82F6
    dawnAlpha: 0,
    duskAlpha: 0,
    nightAlpha: 0,
    vignetteAlpha: 0,
    vignetteNightMix: 0,
    lightBoost: 0,
  },
  dusk: {
    skyTop: [33, 18, 61],       // #21123D
    skyBottom: [180, 83, 9],    // #B45309
    dawnAlpha: 0,
    duskAlpha: 0.23,
    nightAlpha: 0.06,
    vignetteAlpha: 0.42,
    vignetteNightMix: 0.25,
    lightBoost: 0.38,
  },
  night: {
    skyTop: [7, 7, 20],         // #070714
    skyBottom: [23, 18, 56],    // #171238
    dawnAlpha: 0,
    duskAlpha: 0,
    nightAlpha: 0.44,
    vignetteAlpha: 0.56,
    vignetteNightMix: 1,
    lightBoost: 0.68,
  },
};

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  return [
    lerpNum(a[0], b[0], t),
    lerpNum(a[1], b[1], t),
    lerpNum(a[2], b[2], t),
  ];
}

export function blendLighting(
  a: VisualLightingState,
  b: VisualLightingState,
  t: number
): VisualLightingState {
  return {
    skyTop: lerpRgb(a.skyTop, b.skyTop, t),
    skyBottom: lerpRgb(a.skyBottom, b.skyBottom, t),
    dawnAlpha: lerpNum(a.dawnAlpha, b.dawnAlpha, t),
    duskAlpha: lerpNum(a.duskAlpha, b.duskAlpha, t),
    nightAlpha: lerpNum(a.nightAlpha, b.nightAlpha, t),
    vignetteAlpha: lerpNum(a.vignetteAlpha, b.vignetteAlpha, t),
    vignetteNightMix: lerpNum(a.vignetteNightMix, b.vignetteNightMix, t),
    lightBoost: lerpNum(a.lightBoost, b.lightBoost, t),
  };
}

export function cloneLighting(s: VisualLightingState): VisualLightingState {
  return {
    skyTop: [...s.skyTop] as RgbTuple,
    skyBottom: [...s.skyBottom] as RgbTuple,
    dawnAlpha: s.dawnAlpha,
    duskAlpha: s.duskAlpha,
    nightAlpha: s.nightAlpha,
    vignetteAlpha: s.vignetteAlpha,
    vignetteNightMix: s.vignetteNightMix,
    lightBoost: s.lightBoost,
  };
}

/**
 * Computes continuous smoothstep target lighting across the 24-hour clock (0..1440 min).
 * Zero discrete jumps across Dawn <-> Day <-> Dusk <-> Night!
 */
export function computeTargetLighting(
  minuteOfDay: number,
  lockedPhase?: DaylightPhase | null
): VisualLightingState {
  if (lockedPhase) {
    return cloneLighting(PHASE_PRESETS[lockedPhase]);
  }
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  if (m < 270) {
    // 00:00 - 04:30: Deep Starry Night
    return cloneLighting(PHASE_PRESETS.night);
  }
  if (m < 390) {
    // 04:30 - 06:30: Smooth Night -> Dawn
    return blendLighting(PHASE_PRESETS.night, PHASE_PRESETS.dawn, smoothstep(270, 390, m));
  }
  if (m < 510) {
    // 06:30 - 08:30: Smooth Dawn -> Day
    return blendLighting(PHASE_PRESETS.dawn, PHASE_PRESETS.day, smoothstep(390, 510, m));
  }
  if (m < 990) {
    // 08:30 - 16:30: Bright Daytime
    return cloneLighting(PHASE_PRESETS.day);
  }
  if (m < 1110) {
    // 16:30 - 18:30: Smooth Day -> Golden Dusk
    return blendLighting(PHASE_PRESETS.day, PHASE_PRESETS.dusk, smoothstep(990, 1110, m));
  }
  if (m < 1230) {
    // 18:30 - 20:30: Smooth Dusk -> Starry Night
    return blendLighting(PHASE_PRESETS.dusk, PHASE_PRESETS.night, smoothstep(1110, 1230, m));
  }
  // 20:30 - 24:00: Deep Starry Night
  return cloneLighting(PHASE_PRESETS.night);
}

/**
 * Frame-rate-independent exponential smoothing (`1 - exp(-dt * rate)`).
 * Produces a silky ~1.5-2.0s Fade-In / Fade-Out whenever time advances or user clicks time toggle.
 */
export function stepVisualLighting(
  current: VisualLightingState,
  target: VisualLightingState,
  dt: number,
  rate = 2.0
): VisualLightingState {
  const alpha = 1 - Math.exp(-Math.max(0, dt) * rate);
  return blendLighting(current, target, alpha);
}

export function rgbToCss(rgb: RgbTuple): string {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}
