import React, { useEffect, useRef } from 'react';
import {
  ARCANE_RELICS,
  CAMPUS_WINGS,
  CAT_VARIANT_MAP,
  FACULTY_MAP,
  GRID_H,
  GRID_W,
  ROOMS,
  ROOM_MAP,
} from '../data/academyData';
import {
  CROSSROADS_PLAZAS,
  findGridPath,
  isDoorwayTile,
  isDoubleDoorRoom,
  isInsideCrossroadsPlaza,
  isSolidWallTile,
  isWalkableTile,
  vectorToDir8,
} from '../engine/gridPathfinding';
import {
  computeTargetLighting,
  rgbToCss,
  stepVisualLighting,
  type VisualLightingState,
} from '../engine/daylightLighting';
import { sortIsometricDrawables, type IsoBox } from '../engine/isoDepthSort';
import { allocateFifoSeat, countSeatHolders } from '../engine/queueFifo';
import {
  computeProductionPayout,
  formatNumber,
  getAssignedFacultyForRoom,
  getCampusPopulationCap,
  getDiningStallCount,
  getExamPassRate,
  getRelicBonuses,
  getRoomStats,
  getStarterIqBonus,
  getStudentIqGoldMultiplier,
  getSwiftShoesSpeedMult,
  isOverclockActive,
  resolveExamFailure,
} from '../engine/simulation';
import { spriteAnimator } from '../engine/spriteAnimator';
import { pickText } from '../i18n';
import type {
  AcademyReview,
  AcademySave,
  CatVariantId,
  CollectibleOrb,
  DaylightPhase,
  DebugOverlayFlags,
  FloatingPopup,
  InspectedCharacter,
  Locale,
  RoomDef,
  RoomId,
  StaffId,
  StudentAgent,
  VfxParticle,
  WingId,
} from '../types';

function getRoomWoodTileKey(roomId: RoomId): 'wood_oak' | 'wood_walnut' | 'wood_mahogany' {
  if (roomId === 'admissions' || roomId === 'lounge' || roomId === 'festival_plaza') {
    return 'wood_oak';
  }
  if (
    roomId === 'physics' ||
    roomId === 'robotics' ||
    roomId === 'rlhf' ||
    roomId === 'context_lib' ||
    roomId === 'exam'
  ) {
    return 'wood_mahogany';
  }
  return 'wood_walnut';
}

function createRadialGlowSprite(innerColor: string, midColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 64);
  return c;
}

const WARM_GLOW_SPRITE = createRadialGlowSprite('rgba(255, 224, 145, 0.92)', 'rgba(255, 168, 76, 0.36)');
const STAR_GLOW_SPRITE = createRadialGlowSprite('rgba(165, 228, 255, 0.88)', 'rgba(139, 92, 246, 0.34)');

const DINING_STALL_SLOTS: Array<{ gx: number; gy: number; chef: StaffId }> = [
  { gx: 27.2, gy: 30.0, chef: 'minimax' },
  { gx: 41.5, gy: 30.0, chef: 'doubao' },
  { gx: 31.2, gy: 30.0, chef: 'kimi' },
  { gx: 38.2, gy: 30.0, chef: 'qwen' },
];

// Clean, non-overlapping interactive Foyer & Crossroads Mini-Plaza benches tucked inside recessed alcoves (ZERO benches in corridors!)
const CAMPUS_BENCH_SPOTS: Array<{ id: string; gx: number; gy: number; faceDir: StudentAgent['dir'] }> = [
  { id: 'foyer_n', gx: 15.8, gy: 23.2, faceDir: 'SE' },
  { id: 'foyer_s', gx: 15.8, gy: 29.8, faceDir: 'NE' },
  { id: 'plaza_1_ne', gx: 23.1, gy: 24.7, faceDir: 'SW' },
  { id: 'plaza_2_ne', gx: 49.1, gy: 24.7, faceDir: 'SW' },
  { id: 'plaza_2_sw', gx: 45.9, gy: 28.3, faceDir: 'NE' },
];

export const MIN_ZOOM = 0.22;
export const MAX_ZOOM = 3.2;

export interface CameraZoomCommand {
  kind: 'in' | 'out' | 'reset';
  seq: number;
}

interface CampusCanvasProps {
  save: AcademySave;
  locale: Locale;
  daylight: DaylightPhase;
  minuteOfDay?: number;
  debugOverlays?: DebugOverlayFlags;
  selectedRoomId: RoomId | null;
  petPulse: { studentId: number; seq: number } | null;
  surgeSeq: number;
  resetSeq: number;
  zoomCmd: CameraZoomCommand | null;
  followStudentId?: number | null;
  focusStudentReq?: {
    studentId?: number;
    codeName: string;
    outcome?: 'active' | 'graduated' | 'rage_quit';
    seq: number;
  } | null;
  onStopFollow?: () => void;
  onFocusStudentMissing?: (codeName: string, outcome?: 'active' | 'graduated' | 'rage_quit') => void;
  onSelectRoom: (id: RoomId) => void;
  onSelectLockedWing: (wingId: WingId) => void;
  onInspectCharacter: (char: InspectedCharacter) => void;
  onCollectOrb: (gold: number, gems: number, label: string) => void;
  onTrainingComplete: (gold: number) => void;
  onExamResult: (passed: boolean, gold: number) => void;
  onProductionDeploy: (variantId: CatVariantId, gold: number, earnedGem: boolean) => void;
  onSnackServed: (gold: number) => void;
  onStudentReview?: (review: Omit<AcademyReview, 'id' | 'createdAt'>) => void;
  onCongestionChange?: (congestedIds: RoomId[]) => void;
  onQueueStatsChange?: (counts: Partial<Record<RoomId, number>>, campusPop: number) => void;
}

const TILE_W = 56;
const TILE_H = 28;
const FOREST_PAD = 4; // Trimmed excessive NW empty grass so Forest Boulevard reaches the map edge cleanly!
const CHUNK_SIZE = 1024;

const AGENT_ROLES = [
  'scout', 'weaver', 'runner', 'sage', 'coder', 'spark', 'alchemist', 'oracle', 'bard', 'warden',
];

function makeAgentCodename(variantId: CatVariantId, idNum: number): string {
  const role = AGENT_ROLES[idNum % AGENT_ROLES.length];
  return `${variantId}-${role}-${String(idNum).padStart(2, '0')}`;
}

export function gridToIso(gx: number, gy: number): { x: number; y: number } {
  return {
    x: (gx - gy) * (TILE_W / 2),
    y: (gx + gy) * (TILE_H / 2),
  };
}

export function isoToGrid(wx: number, wy: number): { gx: number; gy: number } {
  const gx = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
  const gy = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
  return { gx, gy };
}

/**
 * Unified Painter's Algorithm depth key.
 * Strictly orders walls (-20), props (0), relics (+2), trees (+3), faculty (+5), orbs (+6), students (+8).
 */
export function computePainterDepth(gx: number, gy: number, layerBias = 0): number {
  return (gx + gy) * 100 + layerBias;
}

/**
 * Deterministic outdoor forest & garden props surrounding all 4 sides of the 72x54 Castle!
 */
interface ForestDecorItem {
  gx: number;
  gy: number;
  kind: 'magic_tree_1' | 'magic_tree_2' | 'hedge_flower' | 'lamp';
}

function buildOutdoorForest(): ForestDecorItem[] {
  const items: ForestDecorItem[] = [];
  const isInsideMainCastle = (gx: number, gy: number) =>
    (gx >= 20 && gx <= GRID_W - 2 && gy >= 1 && gy <= GRID_H - 2) ||
    (gx >= 13 && gx <= 21 && gy >= 21 && gy <= 32);
  // Exclude the two independent Front Courtyard Landmarks (production NE: 3..12,14..25 & exam SW: 3..12,28..39) + 1-tile garden walk border
  const isInsideCourtyardLandmark = (gx: number, gy: number) =>
    (gx >= 2 && gx <= 13 && gy >= 13 && gy <= 26) ||
    (gx >= 2 && gx <= 13 && gy >= 27 && gy <= 40);
  const isOnForestRoad = (gx: number, gy: number) => gx >= 0 && gx <= 14 && gy >= 25 && gy <= 28;

  // Curated warm glowing street lamps lining the halved 2-tile Grand Entrance Boulevard!
  for (const lx of [2, 6, 11]) {
    items.push({ gx: lx, gy: 25.1, kind: 'lamp' });
    items.push({ gx: lx, gy: 27.9, kind: 'lamp' });
  }

  for (let gy = -FOREST_PAD; gy <= GRID_H + FOREST_PAD; gy += 2) {
    for (let gx = 0; gx <= GRID_W + FOREST_PAD; gx += 2) {
      if (isInsideMainCastle(gx, gy) || isInsideCourtyardLandmark(gx, gy) || isOnForestRoad(gx, gy)) continue;
      const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
      const nearFrontCourtyard = gx >= 1 && gx <= 19 && gy >= 10 && gy <= 42;
      const nearBorder =
        gx >= 0 && gx <= GRID_W + 1 && gy >= -2 && gy <= GRID_H + 1;
      if (nearFrontCourtyard) {
        if (hash < 0.34) {
          items.push({ gx: gx + 0.25, gy: gy - 0.2, kind: hash < 0.18 ? 'magic_tree_1' : 'magic_tree_2' });
        } else if (hash < 0.62) {
          items.push({ gx, gy, kind: 'hedge_flower' });
        } else if (hash < 0.78) {
          items.push({ gx, gy, kind: 'lamp' });
        }
      } else if (nearBorder) {
        if ((gx + gy) % 4 === 0) {
          items.push({ gx, gy, kind: 'hedge_flower' });
        } else if (hash < 0.25) {
          items.push({ gx, gy, kind: 'lamp' });
        }
      } else if (hash < 0.58) {
        items.push({
          gx: gx + (hash > 0.3 ? 0.4 : -0.3),
          gy: gy + (hash > 0.45 ? 0.3 : -0.3),
          kind: hash < 0.28 ? 'magic_tree_1' : hash < 0.48 ? 'magic_tree_2' : 'hedge_flower',
        });
      }
    }
  }
  return items;
}

const OUTDOOR_FOREST = buildOutdoorForest();

const SKY_BACKDROPS: Record<
  DaylightPhase,
  { top: string; bottom: string; starAlpha: number; lawnA: string; lawnB: string; glowAlpha: number }
> = {
  dawn: { top: '#241447', bottom: '#9333EA', starAlpha: 0.4, lawnA: '#3A7D56', lawnB: '#316E4B', glowAlpha: 0.28 },
  day: { top: '#1E3A8A', bottom: '#3B82F6', starAlpha: 0.08, lawnA: '#43A047', lawnB: '#388E3C', glowAlpha: 0.1 },
  dusk: { top: '#21123D', bottom: '#B45309', starAlpha: 0.5, lawnA: '#3F6212', lawnB: '#365314', glowAlpha: 0.45 },
  night: { top: '#070714', bottom: '#171238', starAlpha: 0.9, lawnA: '#17383E', lawnB: '#122D33', glowAlpha: 0.72 },
};

/**
 * v4.2.1 TRUE ZERO-SEAM "Texture Connect" Pattern Builder:
 * Tiles an isometric tile sprite onto a fundamental TILE_W x TILE_H (56x28) repeating rectangle
 * with 1.09x overdraw so the 2px dark diamond perimeter rim inside PNG sprites is 100% trimmed away!
 * Result: 100% seamless continuous wood planks, star carpet, stone, and grass with ZERO diamond grid lines!
 */
const SEAMLESS_PATTERN_CACHE = new WeakMap<HTMLImageElement, CanvasPattern | null>();
function getSeamlessTilePattern(
  ctx: CanvasRenderingContext2D,
  tileKey?: string
): CanvasPattern | null {
  if (!tileKey) return null;
  const img = spriteAnimator.getTileImage(tileKey);
  if (!img || !img.complete || img.naturalWidth <= 0) return null;
  if (SEAMLESS_PATTERN_CACHE.has(img)) {
    return SEAMLESS_PATTERN_CACHE.get(img) ?? null;
  }
  const patCanvas = document.createElement('canvas');
  patCanvas.width = TILE_W;
  patCanvas.height = TILE_H;
  const pctx = patCanvas.getContext('2d');
  if (!pctx) return null;
  // Overdraw at 1.09x to completely trim away any 2px dark diamond border baked in the source PNG
  const ow = TILE_W * 1.09;
  const oh = TILE_H * 1.09;
  const offsets: Array<[number, number]> = [
    [0, 0],
    [-TILE_W / 2, -TILE_H / 2],
    [TILE_W / 2, -TILE_H / 2],
    [-TILE_W / 2, TILE_H / 2],
    [TILE_W / 2, TILE_H / 2],
  ];
  for (const [ox, oy] of offsets) {
    pctx.drawImage(img, TILE_W / 2 + ox - ow / 2, TILE_H / 2 + oy - oh / 2, ow, oh);
  }
  const pat = ctx.createPattern(patCanvas, 'repeat');
  SEAMLESS_PATTERN_CACHE.set(img, pat);
  return pat;
}

function drawIsoTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  fill: string,
  _stroke?: string,
  tileKey?: string
) {
  const c = gridToIso(gx, gy);
  const pat = getSeamlessTilePattern(ctx, tileKey);
  ctx.beginPath();
  // Expand diamond by 0.65px in screen space to prevent any 1px subpixel AA hairline between adjacent tiles!
  ctx.moveTo(c.x, c.y - TILE_H / 2 - 0.65);
  ctx.lineTo(c.x + TILE_W / 2 + 1.1, c.y);
  ctx.lineTo(c.x, c.y + TILE_H / 2 + 0.65);
  ctx.lineTo(c.x - TILE_W / 2 - 1.1, c.y);
  ctx.closePath();
  ctx.fillStyle = pat ?? fill;
  ctx.fill();
}

export const CampusCanvas: React.FC<CampusCanvasProps> = ({
  save,
  locale,
  daylight,
  minuteOfDay = 480,
  debugOverlays,
  selectedRoomId,
  petPulse,
  surgeSeq,
  resetSeq,
  zoomCmd,
  followStudentId = null,
  focusStudentReq = null,
  onStopFollow,
  onFocusStudentMissing,
  onSelectRoom,
  onSelectLockedWing,
  onInspectCharacter,
  onCollectOrb,
  onTrainingComplete,
  onExamResult,
  onProductionDeploy,
  onSnackServed,
  onStudentReview,
  onCongestionChange,
  onQueueStatsChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef(save);
  const localeRef = useRef(locale);
  const daylightRef = useRef(daylight);
  const minuteOfDayRef = useRef(minuteOfDay);
  const visualLightingRef = useRef<VisualLightingState>(
    computeTargetLighting(minuteOfDay, save.timeMode === 'auto' ? null : save.timeMode)
  );
  const debugOverlaysRef = useRef<DebugOverlayFlags | undefined>(debugOverlays);
  const selectedRef = useRef(selectedRoomId);
  const hoveredRoomRef = useRef<RoomId | null>(null);
  const trainCbRef = useRef(onTrainingComplete);
  const examCbRef = useRef(onExamResult);
  const prodCbRef = useRef(onProductionDeploy);
  const snackCbRef = useRef(onSnackServed);
  const orbCbRef = useRef(onCollectOrb);
  const reviewCbRef = useRef(onStudentReview);
  const congestionCbRef = useRef(onCongestionChange);
  const queueStatsCbRef = useRef(onQueueStatsChange);
  const followIdRef = useRef<number | null>(followStudentId);
  const stopFollowCbRef = useRef(onStopFollow);
  const focusMissingCbRef = useRef(onFocusStudentMissing);
  const inspectCbRef = useRef(onInspectCharacter);

  saveRef.current = save;
  localeRef.current = locale;
  daylightRef.current = daylight;
  minuteOfDayRef.current = minuteOfDay;
  debugOverlaysRef.current = debugOverlays;
  selectedRef.current = selectedRoomId;
  trainCbRef.current = onTrainingComplete;
  examCbRef.current = onExamResult;
  prodCbRef.current = onProductionDeploy;
  snackCbRef.current = onSnackServed;
  orbCbRef.current = onCollectOrb;
  reviewCbRef.current = onStudentReview;
  congestionCbRef.current = onCongestionChange;
  queueStatsCbRef.current = onQueueStatsChange;
  followIdRef.current = followStudentId;
  stopFollowCbRef.current = onStopFollow;
  focusMissingCbRef.current = onFocusStudentMissing;
  inspectCbRef.current = onInspectCharacter;

  // Camera starts focused warmly on the Core Hall (gx=35, gy=26.5) with zoom = 0.92!
  const defaultFocusIso = gridToIso(35, 26.5);
  const camRef = useRef({
    worldX: defaultFocusIso.x,
    worldY: defaultFocusIso.y,
    zoom: 0.92,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

  // External HUD Zoom buttons (+ / - / Fit)
  useEffect(() => {
    if (!zoomCmd) return;
    const cam = camRef.current;
    if (zoomCmd.kind === 'in') {
      cam.zoom = Math.min(MAX_ZOOM, cam.zoom * 1.28);
    } else if (zoomCmd.kind === 'out') {
      cam.zoom = Math.max(MIN_ZOOM, cam.zoom / 1.28);
    } else {
      const f = gridToIso(35, 26.5);
      cam.worldX = f.x;
      cam.worldY = f.y;
      cam.zoom = 0.92;
    }
  }, [zoomCmd]);

  const studentsRef = useRef<StudentAgent[]>([]);
  const orbsRef = useRef<CollectibleOrb[]>([]);
  const particlesRef = useRef<VfxParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const nextIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const snackTimerRef = useRef(0);
  const orbTimerRef = useRef(0);

  const spawnBurst = (
    gx: number,
    gy: number,
    kind: VfxParticle['kind'],
    color: string,
    count = 10
  ) => {
    const p = gridToIso(gx, gy);
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.45;
      const spd =
        kind === 'pillar' || kind === 'ring'
          ? 6
          : kind === 'smoke'
            ? 14 + Math.random() * 24
            : kind === 'bolt'
              ? 42 + Math.random() * 52
              : 24 + Math.random() * 40;
      particlesRef.current.push({
        x: p.x + (kind === 'smoke' ? (Math.random() - 0.5) * 14 : 0),
        y: p.y - 16 + (kind === 'smoke' ? (Math.random() - 0.5) * 8 : 0),
        vx: Math.cos(ang) * spd,
        vy:
          kind === 'ring'
            ? -22
            : Math.sin(ang) * spd - (kind === 'coin' || kind === 'heart' || kind === 'confetti' ? 38 : kind === 'smoke' ? 24 : 18),
        size:
          kind === 'pillar'
            ? 24
            : kind === 'ring'
              ? 12
              : kind === 'smoke'
                ? 9 + Math.random() * 7
                : kind === 'star4'
                  ? 5 + Math.random() * 4
                  : kind === 'bolt'
                    ? 10 + Math.random() * 8
                    : 4 + Math.random() * 3,
        color,
        age: 0,
        maxAge:
          kind === 'pillar'
            ? 0.95
            : kind === 'smoke'
              ? 0.95 + Math.random() * 0.45
              : kind === 'ring'
                ? 0.85
                : 0.72 + Math.random() * 0.48,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        kind,
      });
    }
    if (particlesRef.current.length > 260) {
      particlesRef.current.splice(0, particlesRef.current.length - 260);
    }
  };

  // Full New Game / Reset cleanup: wipe every old student, orb, particle & popup cleanly!
  useEffect(() => {
    if (resetSeq <= 0) return;
    studentsRef.current = [];
    orbsRef.current = [];
    particlesRef.current = [];
    popupsRef.current = [];
    spawnTimerRef.current = 0;
    snackTimerRef.current = 0;
    orbTimerRef.current = 0;
    const f = gridToIso(35, 26.5);
    camRef.current.worldX = f.x;
    camRef.current.worldY = f.y;
    camRef.current.zoom = 0.92;
  }, [resetSeq]);

  useEffect(() => {
    if (!petPulse) return;
    const st = studentsRef.current.find((s) => s.id === petPulse.studentId);
    if (st) {
      st.petBoostSec = 15;
      st.stamina = Math.min(100, st.stamina + 25);
      spawnBurst(st.gx, st.gy, 'heart', '#FB7299', 12);
      popupsRef.current.push({
        id: nextIdRef.current++,
        gx: st.gx,
        gy: st.gy - 0.6,
        text: '💖 2× BOOST!',
        color: '#F472B6',
        age: 0,
      });
      if (reviewCbRef.current && Math.random() < 0.45) {
        reviewCbRef.current({
          studentId: st.id,
          variantId: st.variantId,
          codeName: st.codeName,
          stars: 5,
          sentiment: 'positive_pet',
          textIndex: Math.floor(Math.random() * 3),
          roomId: st.roomId,
          outcome: 'active',
        });
      }
    }
  }, [petPulse]);

  useEffect(() => {
    if (surgeSeq <= 0) return;
    for (const st of studentsRef.current.slice(0, 6)) {
      spawnBurst(st.gx, st.gy, 'coin', '#FDE047', 10);
      st.hasWizardHat = true;
    }
  }, [surgeSeq]);

  // v2.9 Click-Review Jump & Camera Follow Focus Handler!
  useEffect(() => {
    if (!focusStudentReq) return;
    const found = studentsRef.current.find(
      (s) =>
        (focusStudentReq.studentId != null && s.id === focusStudentReq.studentId) ||
        s.codeName === focusStudentReq.codeName
    );
    if (!found) {
      if (stopFollowCbRef.current) stopFollowCbRef.current();
      if (focusMissingCbRef.current) {
        focusMissingCbRef.current(focusStudentReq.codeName, focusStudentReq.outcome);
      }
      return;
    }
    const iso = gridToIso(found.gx, found.gy);
    camRef.current.worldX = iso.x;
    camRef.current.worldY = iso.y;
    camRef.current.zoom = Math.max(camRef.current.zoom, 1.35);
    const impatiencePct =
      found.stage === 'queuing'
        ? Math.min(100, Math.round((Math.max(0, (found.waitSec || 0) - 7) / 58) * 100))
        : 0;
    inspectCbRef.current({
      kind: 'student',
      id: found.id,
      codeName: found.codeName,
      variantId: found.variantId,
      roomId: found.roomId,
      stage: found.stage,
      stamina: Math.round(found.stamina),
      iq: found.iq,
      impatiencePct,
      progress: found.progress,
      petBoosted: found.petBoostSec > 0,
      isSleeping: Boolean(found.isSleeping),
      diningPhase: found.diningPhase,
      hasWizardHat: Boolean(found.hasWizardHat),
      isAngryWalkout: Boolean(found.isAngryWalkout),
      benchId: found.benchId,
    });
  }, [focusStudentReq]);

  const prevStarterIqTierRef = useRef<number>(save.starterIqTier || 0);
  useEffect(() => {
    const nextTier = save.starterIqTier || 0;
    const prevTier = prevStarterIqTierRef.current;
    if (nextTier > prevTier) {
      const deltaIq = getStarterIqBonus(nextTier) - getStarterIqBonus(prevTier);
      for (const st of studentsRef.current) {
        st.iq += deltaIq;
      }
      prevStarterIqTierRef.current = nextTier;
    } else if (nextTier < prevTier) {
      prevStarterIqTierRef.current = nextTier;
    }
  }, [save.starterIqTier]);

  useEffect(() => {
    spriteAnimator.loadAll();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let lastTime = performance.now();

    const addPopup = (gx: number, gy: number, text: string, color: string) => {
      popupsRef.current.push({
        id: nextIdRef.current++,
        gx,
        gy,
        text,
        color,
        age: 0,
      });
      if (popupsRef.current.length > 36) popupsRef.current.shift();
    };

    const pickTrainingRoom = (s: AcademySave): RoomId => {
      const unlocked = ROOMS.filter(
        (r) =>
          r.kind === 'training' &&
          s.unlockedWings.includes(r.wingId) &&
          s.rooms[r.id]?.unlocked
      );
      if (unlocked.length === 0) return 'pretraining';
      let best = unlocked[0];
      let bestLoad = Infinity;
      for (const r of unlocked) {
        const count = studentsRef.current.filter((st) => st.roomId === r.id).length;
        const cap = getRoomStats(s, r.id).seats;
        const load = count / Math.max(1, cap);
        if (load < bestLoad) {
          bestLoad = load;
          best = r;
        }
      }
      return best.id;
    };

    const routeStudentToRoom = (
      st: StudentAgent,
      roomId: RoomId,
      s: AcademySave,
      fromQueueHead = false
    ) => {
      const room = ROOM_MAP[roomId];
      const stats = getRoomStats(s, roomId);
      // v2.6 Arcane Dining Hall: EACH dining table seats 2 Gemini cats (left & right bench)!
      const isDoubleBench = room.id === 'lounge';
      const maxSlots = Math.min(stats.seats, room.seatSlots.length);
      const cap = isDoubleBench ? maxSlots * 2 : maxSlots;

      // v3.1.1 Strict FIFO Seat Allocator: blocks newcomers from jumping ahead of waiting queue peers
      // and guarantees walking + active seat occupancy match 1:1 with zero deadlocks!
      const freeIdx = allocateFifoSeat(studentsRef.current, st.id, roomId, cap, fromQueueHead);

      st.roomId = roomId;
      st.progress = 0;
      st.durationSec = stats.durationSec;
      st.isSleeping = false;
      st.sleepSec = 0;
      st.sleepTargetSec = 0;
      st.sleptThisClass = false;
      st.benchId = undefined;

      if (freeIdx === -1) {
        // Room full -> route straight into an ordered non-overlapping physical queue slot!
        const qPeers = studentsRef.current.filter(
          (o) => o.id !== st.id && o.roomId === roomId && o.stage === 'queuing'
        );
        const qIdx = qPeers.length;
        const qSlot = getRoomQueueSlot(room, qIdx, maxSlots);
        st.seatIndex = -1;
        st.queueSlotIndex = qIdx;
        st.waitSec = 0;
        st.stage = 'queuing';
        st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: Math.round(qSlot.gx), gy: Math.round(qSlot.gy) });
        return;
      }

      st.seatIndex = freeIdx;
      st.queueSlotIndex = undefined;
      st.waitSec = 0;

      if (isDoubleBench) {
        // Full Dining Flow: walk to one of the active Kitchen Soup Stalls (1..4 upgradeable!) -> order -> sit at double-bench table!
        st.benchSide = (freeIdx % 2) as 0 | 1;
        st.diningPhase = 'ordering';
        st.orderProgress = 0;
        const activeStallCount = getDiningStallCount(s);
        const chosenStall = DINING_STALL_SLOTS[freeIdx % activeStallCount];
        const stallTarget = { gx: chosenStall.gx, gy: chosenStall.gy + 0.9 };
        const gridPath = findGridPath({ gx: st.gx, gy: st.gy }, { gx: Math.round(stallTarget.gx), gy: Math.round(stallTarget.gy) });
        if (gridPath.length > 0) gridPath[gridPath.length - 1] = stallTarget;
        else gridPath.push(stallTarget);
        st.path = gridPath;
        st.stage = 'walking';
        return;
      }

      const seat = room.seatSlots[freeIdx % room.seatSlots.length];
      const standTarget =
        room.kind === 'admissions'
          ? { gx: seat.gx, gy: seat.gy + 0.75 }
          : { gx: seat.gx + 0.35, gy: seat.gy + 0.35 };
      const gridPath = findGridPath({ gx: st.gx, gy: st.gy }, { gx: Math.round(seat.gx), gy: Math.round(standTarget.gy) });
      if (gridPath.length > 0) {
        gridPath[gridPath.length - 1] = standTarget;
      } else {
        gridPath.push(standTarget);
      }
      st.path = gridPath;
      st.stage = 'walking';
    };

    // Strict 1-tile-per-student non-overlapping physical queue slots (1.05 tile spacing!)
    const getRoomQueueSlot = (
      room: RoomDef,
      queueIndex: number,
      activeSeats = 1
    ): { gx: number; gy: number; faceDir: StudentAgent['dir'] } => {
      if (room.kind === 'admissions') {
        // v4.0 Single-Hub Master Queue: Queue #0 stands at central hall hub monitoring ALL 1..4 counters
        // simultaneously and dispatches immediately to WHICHEVER counter frees up first!
        const hubX = (room.rect.x1 + room.rect.x2) / 2 - 0.5; // 28.0 central hall axis
        const maxDepth = 3;
        const row = queueIndex % maxDepth;
        const colWrap = Math.floor(queueIndex / maxDepth);
        const sideOffset = colWrap === 0 ? 0 : colWrap % 2 === 1 ? -Math.ceil(colWrap / 2) * 1.15 : Math.ceil(colWrap / 2) * 1.15;
        const clampedX = Math.max(room.rect.x1 + 0.8, Math.min(room.rect.x2 - 0.8, hubX + sideOffset));
        const clampedY = Math.min(room.rect.y2 - 0.45, 21.15 + row * 0.85);
        return {
          gx: clampedX,
          gy: clampedY,
          faceDir: 'NE',
        };
      }
      const isSouthDoor = room.door.gy >= room.rect.y2;
      const outY = isSouthDoor ? room.door.gy + 1.0 : room.door.gy - 1.0;
      const rowOffset = Math.floor(queueIndex / 5);
      const colOffset = queueIndex % 5;
      return {
        gx: room.door.gx - 1.05 * colOffset,
        gy: outY + (isSouthDoor ? 1.05 * rowOffset : -1.05 * rowOffset),
        faceDir: isSouthDoor ? 'N' : 'S',
      };
    };

    // Seed 4 initial freshmen using ONLY unlocked starter breeds (Starlight & Carbon at Lv.1!)
    if (studentsRef.current.length === 0) {
      const unlockedPool = saveRef.current.unlockedVariants.length > 0 ? saveRef.current.unlockedVariants : (['starlight', 'carbon'] as CatVariantId[]);
      const starters: CatVariantId[] = [0, 1, 2, 3].map((idx) => unlockedPool[idx % unlockedPool.length]);
      starters.forEach((v, i) => {
        const startPt = { gx: 8 + i * 2.5, gy: 26.5 };
        const idNum = nextIdRef.current++;
        const st: StudentAgent = {
          id: idNum,
          codeName: makeAgentCodename(v, idNum),
          variantId: v,
          gx: startPt.gx,
          gy: startPt.gy,
          dir: 'E',
          walkCycle: i * 0.25,
          path: [],
          roomId: 'admissions',
          seatIndex: 0,
          stage: 'walking',
          completedCourses: 0,
          stamina: 95,
          iq: 110 + ((i * 9) % 35) + getStarterIqBonus(saveRef.current.starterIqTier || 0),
          petBoostSec: 0,
          progress: 0,
          durationSec: 6.5,
          waitSec: 0,
          hasWizardHat: false,
        };
        routeStudentToRoom(st, 'admissions', saveRef.current);
        studentsRef.current.push(st);
      });
    }

    // Offscreen 1024x1024 Static Terrain Chunk Cache (cuts zoomed-out floor drawImage calls from ~4,800 -> <= 12 per frame!)
    interface TerrainChunk {
      cx: number;
      cy: number;
      canvas: HTMLCanvasElement;
    }
    let cachedChunks: TerrainChunk[] = [];
    let cachedTerrainKey = '';
    let tileVersion = 0;
    const unsubTile = spriteAnimator.onTileLoaded(() => {
      tileVersion += 1;
    });

    const bakeTerrainChunks = (s: AcademySave, dl: DaylightPhase) => {
      const skyNow = SKY_BACKDROPS[dl];
      const map = new Map<string, { cx: number; cy: number; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }>();

      const getChunk = (wx: number, wy: number) => {
        const cx = Math.floor(wx / CHUNK_SIZE);
        const cy = Math.floor(wy / CHUNK_SIZE);
        const k = `${cx},${cy}`;
        let entry = map.get(k);
        if (!entry) {
          const c = document.createElement('canvas');
          c.width = CHUNK_SIZE;
          c.height = CHUNK_SIZE;
          const cctx = c.getContext('2d')!;
          cctx.translate(-cx * CHUNK_SIZE, -cy * CHUNK_SIZE);
          entry = { cx, cy, canvas: c, ctx: cctx };
          map.set(k, entry);
        }
        return entry;
      };

      for (let gy = -FOREST_PAD; gy <= GRID_H + FOREST_PAD; gy++) {
        for (let gx = 0; gx <= GRID_W + FOREST_PAD; gx++) {
          const p = gridToIso(gx, gy);
          // Determine tile style once during baking (v4.2.1 Tight 2-Tile Corridors + Zero-Seam Texture Connect!)
          const isForestBoulevard = gy >= 26 && gy <= 27 && gx >= 0 && gx <= 13;
          const isGrandFoyerCarpet = gy >= 26 && gy <= 27 && gx >= 14 && gx <= 20;
          const isGrandFoyerFloor = gx >= 14 && gx <= 20 && gy >= 22 && gy <= 31;
          const isInsideCastleFootprint = gx >= 21 && gx <= 71 && gy >= 2 && gy <= 51;
          const isPlazaTile = isInsideCrossroadsPlaza(gx, gy);
          const isSolidWall = isSolidWallTile(gx, gy);
          const isDoorway = isDoorwayTile(gx, gy);
          const isCastleCorridor =
            !isSolidWall &&
            (isGrandFoyerCarpet ||
              isPlazaTile ||
              (isInsideCastleFootprint &&
                ((gy >= 26 && gy <= 27) ||
                  (gy >= 15 && gy <= 16) ||
                  (gy >= 37 && gy <= 38) ||
                  (gx >= 21 && gx <= 22) ||
                  (gx >= 47 && gx <= 48))));

          let fill = (gx + gy) % 2 === 0 ? skyNow.lawnA : skyNow.lawnB;
          let stroke: string | undefined = undefined;
          let tileKey: string | undefined = 'meadow_grass';

          if (isSolidWall) {
            // v4.2 3x Subgrid: solid walls occupy only a sleek 1/3-tile sub-strip, so the surrounding 2/3-tile ground
            // shows continuous interior wood (on shared dividers) or corridor star carpet / grass (on exterior walls) — ZERO bulky 1-tile black slabs!
            const leftRoom = ROOMS.find(
              (r) => gx - 1 >= r.rect.x1 && gx - 1 <= r.rect.x2 && gy >= r.rect.y1 && gy <= r.rect.y2
            );
            const rightRoom = ROOMS.find(
              (r) => gx + 1 >= r.rect.x1 && gx + 1 <= r.rect.x2 && gy >= r.rect.y1 && gy <= r.rect.y2
            );
            if (leftRoom && rightRoom) {
              const woodKey = getRoomWoodTileKey(leftRoom.id);
              fill = leftRoom.floorA;
              tileKey = spriteAnimator.getTileImage(woodKey) ? woodKey : 'stone_floor';
            } else if (isInsideCastleFootprint) {
              fill = '#581C87';
              stroke = 'rgba(253,224,71,0.14)';
              tileKey = 'star_carpet';
            } else {
              fill = (gx + gy) % 2 === 0 ? skyNow.lawnA : skyNow.lawnB;
              tileKey = 'meadow_grass';
            }
          } else if (isDoorway) {
            fill = '#6B5E52';
            stroke = 'rgba(253,224,71,0.12)';
            tileKey = 'stone_floor';
          } else if (isCastleCorridor) {
            fill = '#581C87';
            stroke = 'rgba(253,224,71,0.14)';
            tileKey = 'star_carpet';
          } else {
            const room = ROOMS.find(
              (r) => gx >= r.rect.x1 && gx <= r.rect.x2 && gy >= r.rect.y1 && gy <= r.rect.y2
            );
            if (room) {
              const wingUnlocked = s.unlockedWings.includes(room.wingId);
              const isRoomActive = wingUnlocked && Boolean(s.rooms[room.id]?.unlocked);
              fill = !isRoomActive ? '#1C173B' : (gx + gy) % 2 === 0 ? room.floorA : room.floorB;
              stroke = 'rgba(255,255,255,0.06)';
              const woodKey = getRoomWoodTileKey(room.id);
              tileKey = spriteAnimator.getTileImage(woodKey)
                ? woodKey
                : room.kind === 'training'
                  ? 'lab_rune'
                  : room.kind === 'production'
                    ? 'star_carpet'
                    : 'stone_floor';
            } else if (isForestBoulevard || isGrandFoyerFloor || isInsideCastleFootprint) {
              fill = '#6B5E52';
              stroke = 'rgba(253,224,71,0.08)';
              tileKey = 'stone_floor';
            }
          }

          // Draw tile into every chunk its 56x28 bounding box touches (seamless chunk borders!)
          const xMin = Math.floor((p.x - TILE_W / 2) / CHUNK_SIZE);
          const xMax = Math.floor((p.x + TILE_W / 2) / CHUNK_SIZE);
          const yMin = Math.floor((p.y - TILE_H / 2) / CHUNK_SIZE);
          const yMax = Math.floor((p.y + TILE_H / 2) / CHUNK_SIZE);
          for (let cy = yMin; cy <= yMax; cy++) {
            for (let cx = xMin; cx <= xMax; cx++) {
              const ch = getChunk(cx * CHUNK_SIZE + 1, cy * CHUNK_SIZE + 1);
              drawIsoTile(ch.ctx, gx, gy, fill, stroke, tileKey);
            }
          }
        }
      }

      cachedChunks = Array.from(map.values()).map(({ cx, cy, canvas: c }) => ({ cx, cy, canvas: c }));
    };

    const resize = () => {
      // Cap DPR at 1.5 for rock-solid 60 FPS even on 2x/3x Retina displays when zoomed out!
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(300, Math.floor(rect.width * dpr));
      canvas.height = Math.max(300, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      const nowSec = now / 1000;
      const s = saveRef.current;
      const cam = camRef.current;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const lockedPhase = s.timeMode === 'auto' ? null : s.timeMode;
      const targetLighting = computeTargetLighting(minuteOfDayRef.current, lockedPhase);
      visualLightingRef.current = stepVisualLighting(visualLightingRef.current, targetLighting, dt, 2.0);
      const visLight = visualLightingRef.current;
      const relics = getRelicBonuses(s);
      const overclock = isOverclockActive(s) ? 1.5 : 1;

      // 1. Spawn new students governed by Headmaster Rank Base Cap × Satisfaction Reputation Factor!
      const admStats = getRoomStats(s, 'admissions');
      const popCap = getCampusPopulationCap(s);
      const spawnInterval = Math.max(2.2, (admStats.durationSec * 0.65) / popCap.spawnRateMult);
      spawnTimerRef.current += dt;
      const maxAgents = popCap.effectiveCap;

      if (spawnTimerRef.current >= spawnInterval && studentsRef.current.length < maxAgents) {
        spawnTimerRef.current = 0;
        const variants = s.unlockedVariants.length > 0 ? s.unlockedVariants : (['starlight'] as CatVariantId[]);
        const variantId = variants[Math.floor(Math.random() * variants.length)];
        const idNum = nextIdRef.current++;
        const st: StudentAgent = {
          id: idNum,
          codeName: makeAgentCodename(variantId, idNum),
          variantId,
          gx: 0.2,
          gy: 26.5,
          dir: 'E',
          walkCycle: 0,
          path: [],
          roomId: 'admissions',
          seatIndex: 0,
          stage: 'walking',
          completedCourses: 0,
          stamina: 100,
          iq: 105 + Math.floor(Math.random() * 55) + getStarterIqBonus(s.starterIqTier || 0),
          petBoostSec: 0,
          progress: 0,
          durationSec: admStats.durationSec,
          waitSec: 0,
          hasWizardHat: false,
        };
        routeStudentToRoom(st, 'admissions', s);
        studentsRef.current.push(st);
        // Door attendant warmly greets incoming freshmen at the Grand Entrance Foyer!
        if (Math.random() < 0.65) {
          spawnBurst(15.2, 25.4, 'heart', '#FB7299', 4);
        }
      }

      // 2. Floating yellow-ring collectibles permanently removed in v2.4 for clean immersion!
      orbsRef.current = [];

      // 3. Snack Bar periodic visual revenue (balanced!)
      if (s.rooms.lounge?.unlocked) {
        snackTimerRef.current += dt;
        if (snackTimerRef.current >= 4.2) {
          snackTimerRef.current = 0;
          const loungeStats = getRoomStats(s, 'lounge');
          const earned = Math.max(3, Math.round(loungeStats.outputGold * 0.45));
          snackCbRef.current(earned);
          const lRoom = ROOM_MAP.lounge;
          addPopup(lRoom.lectern.gx, lRoom.lectern.gy - 2, `+${formatNumber(earned)}G 🍜`, '#FDE047');
        }
      }

      // 4. Update all students
      const activeInRoom: Partial<Record<RoomId, number>> = {};
      const queuedInRoom: Partial<Record<RoomId, number>> = {};
      for (const st of studentsRef.current) {
        if (st.stage === 'training' || st.stage === 'examining' || st.stage === 'resting' || st.stage === 'deploying') {
          activeInRoom[st.roomId] = (activeInRoom[st.roomId] || 0) + 1;
        } else if (st.stage === 'queuing' && st.path.length === 0 && (st.waitSec || 0) > 0) {
          // ONLY count cats physically standing & waiting inside the room's queue line (NEVER cats still walking on the forest road!)
          queuedInRoom[st.roomId] = (queuedInRoom[st.roomId] || 0) + 1;
        }
      }

      const nextStudents: StudentAgent[] = [];
      for (const st of studentsRef.current) {
        if (st.petBoostSec > 0) st.petBoostSec = Math.max(0, st.petBoostSec - dt);
        if (st.wakeFlashSec && st.wakeFlashSec > 0) st.wakeFlashSec = Math.max(0, st.wakeFlashSec - dt);
        const personalBoost = st.petBoostSec > 0 ? 1.8 : 1;

        if (st.stage === 'walking' || st.stage === 'leaving') {
          const wp = st.path[0];
          if (wp) {
            const dx = wp.gx - st.gx;
            const dy = wp.gy - st.gy;
            const dist = Math.hypot(dx, dy);
            // v2.4 Relaxed base walking pace (~0.95 tiles/sec) upgraded via Arcane Shop Swift Shoes!
            const shoesMult = getSwiftShoesSpeedMult(s.swiftShoesLevel || 0);
            const speed = 0.95 * shoesMult * relics.speedMult * overclock * personalBoost;
            st.dir = vectorToDir8(dx, dy);
            st.walkCycle += dt * personalBoost;
            if (dist <= speed * dt) {
              st.gx = wp.gx;
              st.gy = wp.gy;
              st.path.shift();
            } else {
              st.gx += (dx / dist) * speed * dt;
              st.gy += (dy / dist) * speed * dt;
            }
            nextStudents.push(st);
            continue;
          }

          if (st.stage === 'leaving') continue;

          if (st.benchId) {
            const bench = CAMPUS_BENCH_SPOTS.find((b) => b.id === st.benchId);
            st.stage = 'resting';
            st.progress = 0;
            st.waitSec = 0;
            st.queueSlotIndex = undefined;
            st.durationSec = 4.8;
            if (bench) st.dir = bench.faceDir;
            nextStudents.push(st);
            continue;
          }

          const room = ROOM_MAP[st.roomId];
          const baseSeats = getRoomStats(s, st.roomId).seats;
          const cap = room.id === 'lounge' ? baseSeats * 2 : baseSeats;

          // v3.1.1 A walking student who already holds a reserved seatIndex >= 0 enters immediately!
          let assignedSeat = st.seatIndex;
          if (assignedSeat < 0) {
            assignedSeat = allocateFifoSeat(studentsRef.current, st.id, st.roomId, cap, false);
          }

          if (assignedSeat >= 0) {
            st.seatIndex = assignedSeat;
            st.progress = 0;
            st.waitSec = 0;
            st.queueSlotIndex = undefined;
            st.durationSec = getRoomStats(s, st.roomId).durationSec;
            if (room.kind === 'exam') st.stage = 'examining';
            else if (room.kind === 'lounge') st.stage = 'resting';
            else if (room.kind === 'production') st.stage = 'deploying';
            else st.stage = 'training';
          } else {
            const qIdx = queuedInRoom[st.roomId] || 0;
            queuedInRoom[st.roomId] = qIdx + 1;
            st.seatIndex = -1;
            st.stage = 'queuing';
            st.waitSec = 0;
            st.queueSlotIndex = qIdx;
          }
          nextStudents.push(st);
          continue;
        }

        if (st.stage === 'queuing') {
          const room = ROOM_MAP[st.roomId];
          const baseSeats = getRoomStats(s, st.roomId).seats;
          const cap = room.id === 'lounge' ? baseSeats * 2 : baseSeats;
          const seatOccupied = countSeatHolders(studentsRef.current, st.roomId);
          const qPeers = studentsRef.current.filter((o) => o.stage === 'queuing' && o.roomId === st.roomId);
          const mySlotIdx = Math.max(0, qPeers.findIndex((o) => o.id === st.id));
          st.queueSlotIndex = mySlotIdx;
          const slot = getRoomQueueSlot(room, mySlotIdx, baseSeats);

          if (seatOccupied < cap && mySlotIdx === 0) {
            st.waitSec = 0;
            st.queueSlotIndex = undefined;
            routeStudentToRoom(st, st.roomId, s, true);
            nextStudents.push(st);
            continue;
          }

          // Follow A* path strictly to physical queue slot (ZERO wall clipping!)
          const qSpeed = 0.95 * getSwiftShoesSpeedMult(s.swiftShoesLevel || 0) * personalBoost;
          if (st.path.length > 0) {
            const wp = st.path[0];
            const dx = wp.gx - st.gx;
            const dy = wp.gy - st.gy;
            const dist = Math.hypot(dx, dy);
            st.dir = vectorToDir8(dx, dy);
            st.walkCycle += dt * personalBoost;
            if (dist <= qSpeed * dt) {
              st.gx = wp.gx;
              st.gy = wp.gy;
              st.path.shift();
            } else {
              st.gx += (dx / dist) * qSpeed * dt;
              st.gy += (dy / dist) * qSpeed * dt;
            }
          } else {
            const dx = slot.gx - st.gx;
            const dy = slot.gy - st.gy;
            const dist = Math.hypot(dx, dy);
            if (dist > 0.45) {
              // Re-plan via A* if queue shifted forward
              st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: Math.round(slot.gx), gy: Math.round(slot.gy) });
              if (st.path.length > 0) st.path[st.path.length - 1] = { gx: slot.gx, gy: slot.gy };
            } else if (dist > 0.06) {
              st.dir = vectorToDir8(dx, dy);
              st.walkCycle += dt * personalBoost;
              st.gx += (dx / dist) * Math.min(dist, qSpeed * dt);
              st.gy += (dy / dist) * Math.min(dist, qSpeed * dt);
            } else {
              st.gx = slot.gx;
              st.gy = slot.gy;
              st.dir = slot.faceDir;
              st.waitSec = (st.waitSec || 0) + dt;
              // v2.9 Slow Impatience with 7s Grace Period (65s total queuing -> ~3.6x more patient!)
              if (st.waitSec >= 65) {
                spawnBurst(st.gx, st.gy, 'bolt', '#EF4444', 6);
                addPopup(st.gx, st.gy - 0.8, '💢 1★', '#FB7185');
                if (reviewCbRef.current) {
                  reviewCbRef.current({
                    studentId: st.id,
                    variantId: st.variantId,
                    codeName: st.codeName,
                    stars: 1,
                    sentiment: 'negative_queue',
                    textIndex: Math.floor(Math.random() * 5),
                    roomId: st.roomId,
                    outcome: 'rage_quit',
                  });
                }
                st.stage = 'leaving';
                st.isAngryWalkout = true;
                st.waitSec = 0;
                st.queueSlotIndex = undefined;
                st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 1, gy: 26.5 });
              }
            }
          }
          nextStudents.push(st);
          continue;
        }

        // Dining Hall 2-Step Flow: ordering at Kitchen Stall (~1.5s) -> walk to double-bench Dining Table -> eat Ramen!
        if (st.stage === 'resting' && st.roomId === 'lounge' && st.diningPhase === 'ordering') {
          const stallSpeedMult = 1 + (getDiningStallCount(s) - 1) * 0.25;
          st.orderProgress = (st.orderProgress || 0) + (dt * stallSpeedMult) / 1.5;
          if (st.orderProgress >= 1) {
            st.diningPhase = 'eating';
            const room = ROOM_MAP.lounge;
            const tableIdx = Math.floor(Math.max(0, st.seatIndex) / 2) % room.seatSlots.length;
            const table = room.seatSlots[tableIdx];
            const side = st.benchSide === 1 ? 1 : 0;
            // Left & right benches straddling the enlarged 1.35x Dining Table (ZERO overlap!)
            const benchTarget =
              side === 0
                ? { gx: table.gx - 0.55, gy: table.gy + 0.4 }
                : { gx: table.gx + 0.55, gy: table.gy + 0.4 };
            const walkToTable = findGridPath({ gx: st.gx, gy: st.gy }, { gx: Math.round(table.gx), gy: Math.round(table.gy) });
            if (walkToTable.length > 0) walkToTable[walkToTable.length - 1] = benchTarget;
            else walkToTable.push(benchTarget);
            st.path = walkToTable;
            st.stage = 'walking';
            addPopup(st.gx, st.gy - 0.6, '🍜', '#FDE047');
          }
          nextStudents.push(st);
          continue;
        }

        // Classroom Slacking / Sleeping Mechanic (~8% chance per class, 20-60s auto-wake, plus Player/Faculty early wake!)
        const roomDefNow = ROOM_MAP[st.roomId];
        if (st.stage === 'training' && roomDefNow.kind === 'training') {
          if (st.isSleeping) {
            st.sleepSec = (st.sleepSec || 0) + dt;
            if (Math.random() < dt * 1.5) {
              spawnBurst(st.gx, st.gy, 'zzz', '#FDE047', 1);
            }
            // Natural self-wake after 20-60 seconds so students NEVER stay stuck asleep forever!
            const targetSleep = st.sleepTargetSec || 35;
            if (st.sleepSec >= targetSleep) {
              st.isSleeping = false;
              st.sleepSec = 0;
              addPopup(st.gx, st.gy - 0.6, '👀', '#CBD5E1');
              nextStudents.push(st);
              continue;
            }
            // Assigned Professor automatically wakes sleeping cats faster at higher levels!
            const facId = getAssignedFacultyForRoom(s, st.roomId);
            if (facId) {
              const facLvl = s.faculty[facId] || 1;
              const autoWakeSec = Math.max(2.2, 8.5 - facLvl * 1.1);
              if (st.sleepSec >= autoWakeSec) {
                st.isSleeping = false;
                st.sleepSec = 0;
                st.wakeFlashSec = 0.9;
                spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 8);
                addPopup(st.gx, st.gy - 0.7, '✨ 導師叫醒!', '#38BDF8');
              }
            }
            nextStudents.push(st);
            continue;
          } else if (
            !st.sleptThisClass &&
            st.petBoostSec <= 0 &&
            st.progress > 0.2 &&
            st.progress < 0.75 &&
            Math.random() < dt * 0.011
          ) {
            // Balanced ~8% chance per class to doze off for 20-60 seconds
            st.isSleeping = true;
            st.sleptThisClass = true;
            st.sleepSec = 0;
            st.sleepTargetSec = 20 + Math.random() * 40;
            spawnBurst(st.gx, st.gy, 'zzz', '#FDE047', 2);
            nextStudents.push(st);
            continue;
          }
        }

        st.walkCycle += dt * personalBoost;
        st.progress += (dt * personalBoost) / Math.max(1.5, st.durationSec);
        if (st.stage === 'training' && Math.random() < dt * 2.2) {
          spawnBurst(st.gx, st.gy, 'star4', CAT_VARIANT_MAP[st.variantId]?.palette[0] ?? '#38BDF8', 2);
          if (Math.random() < 0.25) {
            spawnBurst(st.gx, st.gy, 'ring', '#FDE047', 1);
          }
        } else if (st.stage === 'resting' && Math.random() < dt * 1.2) {
          spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 1);
        }

        if (st.progress >= 1) {
          const roomStats = getRoomStats(s, st.roomId);
          const vMult = CAT_VARIANT_MAP[st.variantId]?.outputMultiplier ?? 1;
          const examUnlocked = Boolean(s.rooms.exam?.unlocked);
          const prodUnlocked = Boolean(s.rooms.production?.unlocked);
          const agiUnlocked = s.unlockedWings.includes('agi_spire') && s.rooms.ultra_gate?.unlocked;

          if (st.stage === 'training') {
            const currentRoomDef = ROOM_MAP[st.roomId];
            if (currentRoomDef.kind === 'admissions') {
              // Freshmen finish registration at Admissions Counter -> Starlight permit VFX -> natural split!
              const regGold = Math.max(2, Math.round(roomStats.outputGold * vMult));
              trainCbRef.current(regGold);
              spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 8);
              addPopup(st.gx, st.gy - 0.6, `✨ +${formatNumber(regGold)}G`, '#38BDF8');
              // Natural campus flow: 24% relax on a free Courtyard/Plaza bench, else Dining Hall or Class!
              const freeBench =
                Math.random() < 0.24
                  ? CAMPUS_BENCH_SPOTS.find(
                      (b) => !studentsRef.current.some((o) => o.id !== st.id && o.benchId === b.id)
                    )
                  : undefined;
              if (freeBench) {
                st.benchId = freeBench.id;
                st.seatIndex = -1;
                st.stage = 'walking';
                st.progress = 0;
                st.durationSec = 4.8;
                const bPath = findGridPath(
                  { gx: st.gx, gy: st.gy },
                  { gx: Math.round(freeBench.gx), gy: Math.round(freeBench.gy) }
                );
                if (bPath.length > 0) bPath[bPath.length - 1] = { gx: freeBench.gx, gy: freeBench.gy };
                else bPath.push({ gx: freeBench.gx, gy: freeBench.gy });
                st.path = bPath;
              } else {
                const goLoungeFirst = Boolean(s.rooms.lounge?.unlocked) && Math.random() < 0.35;
                routeStudentToRoom(st, goLoungeFirst ? 'lounge' : pickTrainingRoom(s), s);
              }
            } else {
              const iqGoldMult = getStudentIqGoldMultiplier(st.iq);
              const gold = Math.max(1, Math.round(roomStats.outputGold * vMult * iqGoldMult));
              st.stamina = Math.max(25, st.stamina - 22);
              st.iq = Math.min(600, st.iq + 5);
              trainCbRef.current(gold);
              addPopup(st.gx, st.gy - 0.5, `+${formatNumber(gold)}G`, '#FACC15');
              st.completedCourses += 1;

              if (examUnlocked) {
                routeStudentToRoom(st, 'exam', s);
              } else if (prodUnlocked) {
                routeStudentToRoom(st, 'production', s);
              } else {
                st.hasWizardHat = true;
                const starterGradGold = Math.max(6, Math.round(14 * vMult * relics.tuitionMult));
                prodCbRef.current(st.variantId, starterGradGold, false);
                spawnBurst(st.gx, st.gy, 'pillar', '#FDE047', 1);
                spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 8);
                spawnBurst(st.gx, st.gy, 'confetti', '#FB7299', 10);
                addPopup(
                  st.gx,
                  st.gy - 0.8,
                  `🎓 +${formatNumber(starterGradGold)}G`,
                  '#FDE047'
                );
                if (reviewCbRef.current && Math.random() < 0.45) {
                  reviewCbRef.current({
                    studentId: st.id,
                    variantId: st.variantId,
                    codeName: st.codeName,
                    stars: 5,
                    sentiment: 'positive_grad',
                    textIndex: Math.floor(Math.random() * 4),
                    roomId: st.roomId,
                    outcome: 'graduated',
                  });
                }
                st.stage = 'leaving';
                st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 1, gy: 26.5 });
              }
            }
          } else if (st.stage === 'examining') {
            const passRate = getExamPassRate(s, st.variantId);
            const passed = Math.random() < passRate;
            const iqGoldMult = getStudentIqGoldMultiplier(st.iq);
            const examGold = passed ? Math.round(roomStats.outputGold * vMult * iqGoldMult) : 0;
            examCbRef.current(passed, examGold);

            if (passed) {
              st.examResult = 'pass';
              st.retakeCount = 0;
              spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 12);
              spawnBurst(st.gx, st.gy, 'ring', '#4ADE80', 2);
              addPopup(st.gx, st.gy - 0.8, `PASS! ✨ +${formatNumber(examGold)}G`, '#4ADE80');
              if (agiUnlocked) {
                routeStudentToRoom(st, 'ultra_gate', s);
              } else if (prodUnlocked) {
                routeStudentToRoom(st, 'production', s);
              } else {
                st.hasWizardHat = true;
                prodCbRef.current(st.variantId, Math.max(20, examGold), false);
                st.stage = 'leaving';
                st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 1, gy: 26.5 });
              }
            } else {
              // v3.2 Retake & Yield-Seat Rest Loop (zero permanent seat lock on low pass rates!)
              st.examResult = 'fail';
              spawnBurst(st.gx, st.gy, 'smoke', '#581C87', 8);
              spawnBurst(st.gx, st.gy, 'bolt', '#FB7185', 6);
              const res = resolveExamFailure(st.stamina, st.retakeCount || 0);
              st.stamina = res.nextStamina;
              st.retakeCount = res.nextRetakeCount;
              const loc = localeRef.current;

              if (res.action === 'retake') {
                st.progress = 0;
                st.stage = 'examining';
                const retakeTxt =
                  loc === 'zh-TW'
                    ? `❌ 補考！(${res.nextRetakeCount}/2)`
                    : loc === 'ja'
                      ? `❌ 再試験！(${res.nextRetakeCount}/2)`
                      : `❌ RETAKE! (${res.nextRetakeCount}/2)`;
                addPopup(st.gx, st.gy - 0.85, retakeTxt, '#FB7185');
              } else {
                // Consecutive retakes exhausted or stamina depleted -> immediately YIELD seat & go rest!
                st.seatIndex = -1;
                const yieldTxt =
                  loc === 'zh-TW'
                    ? '😮‍💨 讓位休息'
                    : loc === 'ja'
                      ? '😮‍💨 席を譲って休憩'
                      : '😮‍💨 YIELD & REST';
                addPopup(st.gx, st.gy - 0.85, yieldTxt, '#F59E0B');

                const freeBench =
                  !s.rooms.lounge?.unlocked || Math.random() < 0.35
                    ? CAMPUS_BENCH_SPOTS.find(
                        (b) => !studentsRef.current.some((o) => o.id !== st.id && o.benchId === b.id)
                      )
                    : undefined;
                if (freeBench) {
                  st.benchId = freeBench.id;
                  st.stage = 'walking';
                  st.progress = 0;
                  st.durationSec = 4.8;
                  const bPath = findGridPath(
                    { gx: st.gx, gy: st.gy },
                    { gx: Math.round(freeBench.gx), gy: Math.round(freeBench.gy) }
                  );
                  if (bPath.length > 0) bPath[bPath.length - 1] = { gx: freeBench.gx, gy: freeBench.gy };
                  else bPath.push({ gx: freeBench.gx, gy: freeBench.gy });
                  st.path = bPath;
                } else {
                  routeStudentToRoom(st, 'lounge', s);
                }
              }
            }
          } else if (st.stage === 'resting') {
            if (st.benchId) {
              st.benchId = undefined;
              st.stamina = Math.min(100, st.stamina + 35);
              addPopup(st.gx, st.gy - 0.5, '🪑 +35% HP', '#34D399');
              routeStudentToRoom(st, pickTrainingRoom(s), s);
            } else {
              st.stamina = 100;
              addPopup(st.gx, st.gy - 0.5, '⚡ +100% HP', '#38BDF8');
              if (reviewCbRef.current && Math.random() < 0.35) {
                reviewCbRef.current({
                  studentId: st.id,
                  variantId: st.variantId,
                  codeName: st.codeName,
                  stars: 5,
                  sentiment: 'positive_dining',
                  textIndex: Math.floor(Math.random() * 3),
                  roomId: 'lounge',
                  outcome: 'active',
                });
              }
              routeStudentToRoom(st, st.completedCourses > 0 && examUnlocked ? 'exam' : pickTrainingRoom(s), s);
            }
          } else if (st.stage === 'deploying') {
            st.hasWizardHat = true;
            // v3.2.1 Production Portal settles strictly linearly by student final IQ!
            const prodGold = computeProductionPayout(
              s,
              st.iq,
              vMult * (st.roomId === 'ultra_gate' ? 2.0 : 1.0)
            );
            prodCbRef.current(st.variantId, prodGold, false);
            spawnBurst(st.gx, st.gy, 'pillar', '#FDE047', 1);
            spawnBurst(st.gx, st.gy, 'star4', '#38BDF8', 10);
            spawnBurst(st.gx, st.gy, 'confetti', '#F472B6', 14);
            spawnBurst(st.gx, st.gy, 'coin', '#FACC15', 8);
            addPopup(
              st.gx,
              st.gy - 0.9,
              `🚀 PROD! +${formatNumber(prodGold)}G`,
              '#FDE047'
            );
            st.stage = 'leaving';
            st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 1, gy: 26.5 });
          }
        }
        nextStudents.push(st);
      }
      studentsRef.current = nextStudents;

      particlesRef.current = particlesRef.current
        .map((pt) => ({
          ...pt,
          x: pt.x + pt.vx * dt,
          y: pt.y + pt.vy * dt,
          vy: pt.kind === 'coin' || pt.kind === 'confetti' ? pt.vy + 95 * dt : pt.vy,
          rot: (pt.rot ?? 0) + (pt.vRot ?? 0) * dt,
          age: pt.age + dt,
        }))
        .filter((pt) => pt.age < pt.maxAge);

      popupsRef.current = popupsRef.current
        .map((p) => ({ ...p, age: p.age + dt }))
        .filter((p) => p.age < 1.9);

      // Strict v2.6 Congestion Alert Threshold: ONLY trigger red '!' if ANY single lane has >= 3 queuing cats!
      const isRoomCongested = (room: RoomDef): boolean => {
        const totalQ = queuedInRoom[room.id] || 0;
        if (totalQ < 3) return false;
        if (room.kind === 'admissions') {
          const lanes = Math.max(1, getRoomStats(s, room.id).seats);
          return Math.ceil(totalQ / lanes) >= 3;
        }
        return totalQ >= 3;
      };

      if (Math.floor(now / 600) !== Math.floor((now - dt * 1000) / 600)) {
        if (congestionCbRef.current) {
          congestionCbRef.current(ROOMS.filter((r) => isRoomCongested(r)).map((r) => r.id));
        }
        if (queueStatsCbRef.current) {
          queueStatsCbRef.current({ ...queuedInRoom }, studentsRef.current.length);
        }
      }

      // Smooth Follow Camera Lerp (automatically unlocks if student leaves the map!)
      if (followIdRef.current != null && !cam.dragging) {
        const targetSt = studentsRef.current.find((st) => st.id === followIdRef.current);
        if (targetSt) {
          const tp = gridToIso(targetSt.gx, targetSt.gy);
          const alpha = Math.min(1, dt * 6.5);
          cam.worldX += (tp.x - cam.worldX) * alpha;
          cam.worldY += (tp.y - cam.worldY) * alpha;
        } else if (stopFollowCbRef.current) {
          stopFollowCbRef.current();
        }
      }

      // ── RENDER 72x54 GRAND MEDIEVAL CITY WITH VIEWPORT FRUSTUM CULLING & PAINTER SORT ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, rgbToCss(visLight.skyTop));
      skyGrad.addColorStop(1, rgbToCss(visLight.skyBottom));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Compute visible world-space bounding box for Frustum Culling!
      const halfW = (width / 2) / cam.zoom + 160;
      const halfH = (height / 2) / cam.zoom + 160;
      const viewMinX = cam.worldX - halfW;
      const viewMaxX = cam.worldX + halfW;
      const viewMinY = cam.worldY - halfH;
      const viewMaxY = cam.worldY + halfH;
      const isIsoVisible = (ix: number, iy: number, pad = 90) =>
        ix >= viewMinX - pad && ix <= viewMaxX + pad && iy >= viewMinY - pad && iy <= viewMaxY + pad;

      // 1. ULTRA-FAST OFFSCREEN BAKED TERRAIN CHUNKS (<= 12 drawImage calls even at 0.22x full zoom -> 60 FPS!)
      // Keep base terrain baked cleanly at crisp daylight palette so smooth post-processing handles 100% of Day/Night fades without 1-frame snap!
      const terrainKey = `${s.unlockedWings.join(',')}|${Object.values(s.rooms)
        .map((r) => (r.unlocked ? '1' : '0'))
        .join('')}|${tileVersion}`;
      if (terrainKey !== cachedTerrainKey || cachedChunks.length === 0) {
        bakeTerrainChunks(s, 'day');
        cachedTerrainKey = terrainKey;
      }

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.worldX, -cam.worldY);

      for (const ch of cachedChunks) {
        const x0 = ch.cx * CHUNK_SIZE;
        const y0 = ch.cy * CHUNK_SIZE;
        if (x0 + CHUNK_SIZE < viewMinX || x0 > viewMaxX || y0 + CHUNK_SIZE < viewMinY || y0 > viewMaxY) {
          continue;
        }
        ctx.drawImage(ch.canvas, x0, y0);
      }

      // Subtle selected/hovered room floor outline overlay
      const highlightRoomId = selectedRef.current ?? hoveredRoomRef.current;
      if (highlightRoomId) {
        const hr = ROOM_MAP[highlightRoomId];
        if (hr && s.unlockedWings.includes(hr.wingId)) {
          const p0 = gridToIso(hr.rect.x1 - 0.5, hr.rect.y1 - 0.5);
          const p1 = gridToIso(hr.rect.x2 + 0.5, hr.rect.y1 - 0.5);
          const p2 = gridToIso(hr.rect.x2 + 0.5, hr.rect.y2 + 0.5);
          const p3 = gridToIso(hr.rect.x1 - 0.5, hr.rect.y2 + 0.5);
          ctx.save();
          ctx.strokeStyle = selectedRef.current === highlightRoomId ? 'rgba(253,224,71,0.85)' : 'rgba(253,224,71,0.42)';
          ctx.lineWidth = selectedRef.current === highlightRoomId ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. UNIFIED PAINTER'S ALGORITHM + EXACT WALL-PLANE TOPOLOGICAL DEPTH-SORT QUEUE
      type Drawable = { depth: number; isoBox?: IsoBox; isWall?: boolean; wallOverlay?: boolean; draw: () => void };
      const drawables: Drawable[] = [];
      // v4.0 Tracks students currently rendered via unified Desk+Chair+Seated Gemini sprite (hides standalone sprite -> ZERO double chairs!)
      const seatedAtUnifiedDeskIds = new Set<number>();

      // v4.0 Hades-Inspired 2D Directional Soft Shadow Vector driven smoothly by 24h Sun/Moon arc!
      const mNow = ((minuteOfDayRef.current % 1440) + 1440) % 1440;
      const sunNorm = Math.max(0, Math.min(1, (mNow - 360) / 720)); // 0 at 06:00 -> 0.5 at 12:00 -> 1 at 18:00
      const sunDirX = (sunNorm - 0.5) * 2.0; // -1 (morning long west shadow) -> 0 (noon) -> +1 (evening east shadow)
      const shadowStretch = 1.0 + Math.abs(sunDirX) * 0.75;
      const shadowOpacity = Math.max(0.16, 0.34 - visLight.nightAlpha * 0.25);
      const drawSoftDirectionalShadow = (
        sx: number,
        sy: number,
        rx: number,
        ry: number,
        castScale = 1.0
      ) => {
        ctx.save();
        // Directional cast shadow (Hades-style soft layered ellipse)
        const offX = sunDirX * rx * 0.55 * castScale;
        const offY = ry * 0.28 * castScale;
        ctx.fillStyle = `rgba(12, 10, 32, ${(shadowOpacity * 0.62).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sx + offX, sy + offY, rx * shadowStretch * 0.95, ry * 0.88, sunDirX * 0.14, 0, Math.PI * 2);
        ctx.fill();
        // Grounded ambient-occlusion contact shadow directly underfoot
        ctx.fillStyle = `rgba(10, 8, 28, ${(shadowOpacity * 0.92).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, rx * 0.78, ry * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // 2a. Outdoor Lush Magic Forest Trees, Hedges & Ornate Hand-Painted Street Lamps (ZERO primitive Canvas geometry!)
      const streetLampImg =
        spriteAnimator.getArchImage('prop_street_lamp') ??
        spriteAnimator.getPropImage('street_lamp') ??
        spriteAnimator.getArchImage('prop_magic_lamp');
      for (const dec of OUTDOOR_FOREST) {
        const p = gridToIso(dec.gx, dec.gy);
        if (!isIsoVisible(p.x, p.y, 110)) continue;
        drawables.push({
          depth: computePainterDepth(dec.gx, dec.gy, 3),
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            if (dec.kind === 'lamp') {
              if (streetLampImg) {
                const w = 36;
                const h =
                  streetLampImg.naturalWidth > 0
                    ? w * (streetLampImg.naturalHeight / streetLampImg.naturalWidth)
                    : 60;
                spriteAnimator.drawPropShadow(ctx, streetLampImg, 0, 6, w, h, sunDirX, shadowOpacity);
                ctx.drawImage(streetLampImg, -w / 2, -h + 10, w, h);
              }
            } else {
              const img = spriteAnimator.getPropImage(dec.kind);
              if (img) {
                const sz = dec.kind === 'hedge_flower' ? 52 : 96;
                spriteAnimator.drawPropShadow(ctx, img, 0, 10, sz, sz, sunDirX, shadowOpacity * 0.95);
                ctx.drawImage(img, -sz / 2, -sz + 14, sz, sz);
              }
            }
            ctx.restore();
          },
        });
      }

      // 2a-bis. GRAND ENTRANCE FOYER (v2.9 Majestic Magical Landmarks: Golden Gemini Statue, Floating Crystal Obelisk, Benches & Potted Plants!)
      {
        const foyerArchImg = spriteAnimator.getArchImage('prop_foyer_arch');
        const potted1 = spriteAnimator.getArchImage('prop_potted_plant') ?? spriteAnimator.getPropImage('hedge_flower');
        const potted2 = spriteAnimator.getArchImage('prop_potted_plant_2') ?? potted1;
        const potted3 = spriteAnimator.getArchImage('prop_potted_plant_3') ?? potted1;
        const pillarImg = spriteAnimator.getArchImage('prop_pillar_outdoor') ?? spriteAnimator.getArchImage('prop_pillar');
        const benchImg = spriteAnimator.getPropImage('plaza_bench') ?? spriteAnimator.getArchImage('prop_plaza_bench');
        const statueImg = spriteAnimator.getPropImage('golden_statue') ?? spriteAnimator.getArchImage('prop_golden_statue');
        const crystalBaseImg = spriteAnimator.getArchImage('prop_crystal_base') ?? spriteAnimator.getPropImage('crystal_base');
        const crystalGemImg = spriteAnimator.getArchImage('prop_crystal_gem') ?? spriteAnimator.getPropImage('crystal_gem');
        const obeliskImg = spriteAnimator.getPropImage('crystal_obelisk') ?? spriteAnimator.getArchImage('prop_crystal_obelisk');

        // Grand Isometric 2:1 Perpendicular Stone Archway at Foyer Entrance (gx=14, gy=26.5)
        const archP = gridToIso(14, 26.5);
        if (isIsoVisible(archP.x, archP.y, 180)) {
          drawables.push({
            depth: computePainterDepth(14, 26.5, 2),
            draw: () => {
              if (foyerArchImg) {
                const aw = 164;
                const ah = 164;
                ctx.drawImage(
                  foyerArchImg,
                  archP.x - aw * (120 / 256),
                  archP.y - ah * (225 / 256),
                  aw,
                  ah
                );
              }
            },
          });
        }

        // Foyer Corner Pillars
        const foyerPillars: Array<[number, number]> = [
          [14, 22],
          [20, 22],
          [14, 31],
          [20, 31],
        ];
        if (pillarImg) {
          for (const [pgx, pgy] of foyerPillars) {
            const pt = gridToIso(pgx, pgy);
            if (!isIsoVisible(pt.x, pt.y, 100)) continue;
            drawables.push({
              depth: computePainterDepth(pgx, pgy, -6),
              draw: () => {
                const pw = 42;
                const ph = 90.6;
                spriteAnimator.drawPropShadow(ctx, pillarImg, pt.x, pt.y + 4, pw, ph, sunDirX, shadowOpacity);
                ctx.drawImage(pillarImg, pt.x - pw / 2, pt.y - 84.65, pw, ph);
              },
            });
          }
        }

        const foyerProps: Array<{
          gx: number;
          gy: number;
          img: HTMLImageElement | null;
          sz: number;
          bias?: number;
          bob?: boolean;
        }> = [
          { gx: 15.2, gy: 22.8, img: potted1, sz: 40 },
          { gx: 19.6, gy: 22.8, img: potted2, sz: 40 },
          { gx: 15.2, gy: 30.2, img: potted2, sz: 40 },
          { gx: 19.6, gy: 30.2, img: potted3, sz: 40 },
          { gx: 10, gy: 25.1, img: potted1, sz: 38 },
          { gx: 10, gy: 27.9, img: potted2, sz: 38 },
          { gx: 6, gy: 25.1, img: potted3, sz: 38 },
          { gx: 6, gy: 27.9, img: potted1, sz: 38 },
          { gx: 15.8, gy: 23.2, img: benchImg, sz: 52 },
          { gx: 15.8, gy: 29.8, img: benchImg, sz: 52 },
          { gx: 17.6, gy: 23.2, img: statueImg, sz: 78, bias: 2 },
        ];
        {
          const pt = gridToIso(17.6, 29.8);
          if (isIsoVisible(pt.x, pt.y, 120)) {
            if (crystalBaseImg && crystalGemImg) {
              const floatY = Math.sin(nowSec * 2.4) * 5.0;
              drawables.push({
                depth: computePainterDepth(17.6, 29.8, 2),
                draw: () => {
                  const w = 52;
                  const h = 104;
                  const dx = pt.x - w / 2;
                  const dy = pt.y - h * (244 / 256);
                  spriteAnimator.drawPropShadow(ctx, crystalBaseImg, pt.x, pt.y + 3, w, h, sunDirX, shadowOpacity);
                  ctx.drawImage(crystalGemImg, dx, dy + floatY, w, h);
                  ctx.drawImage(crystalBaseImg, dx, dy, w, h);
                },
              });
            } else if (obeliskImg) {
              drawables.push({
                depth: computePainterDepth(17.6, 29.8, 2),
                draw: () => {
                  const w = 74;
                  const h = obeliskImg.naturalWidth > 0 ? w * (obeliskImg.naturalHeight / obeliskImg.naturalWidth) : 74;
                  ctx.drawImage(obeliskImg, pt.x - w / 2, pt.y - h + 14, w, h);
                },
              });
            }
          }
        }
        for (const fp of foyerProps) {
          if (!fp.img) continue;
          const pt = gridToIso(fp.gx, fp.gy);
          if (!isIsoVisible(pt.x, pt.y, 110)) continue;
          const img = fp.img;
          const w = fp.sz;
          const h = img.naturalWidth > 0 ? w * (img.naturalHeight / img.naturalWidth) : w;
          const hoverY = fp.bob ? Math.sin(nowSec * 2.4) * 4.5 : 0;
          drawables.push({
            depth: computePainterDepth(fp.gx, fp.gy, fp.bias ?? 0),
            draw: () => {
              spriteAnimator.drawPropShadow(ctx, img, pt.x, pt.y + 10, w, h, sunDirX, shadowOpacity);
              if (fp.bob) {
                ctx.save();
                ctx.fillStyle = 'rgba(139, 92, 246, 0.28)';
                ctx.beginPath();
                ctx.ellipse(pt.x, pt.y + 4, 18, 8, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }
              ctx.drawImage(img, pt.x - w / 2, pt.y - h + 14 + hoverY, w, h);
            },
          });
        }

        const attendants: Array<{ gx: number; gy: number; staff: StaffId; dir: StudentAgent['dir'] }> = [
          { gx: 15.2, gy: 25.2, staff: 'kimi', dir: 'W' },
          { gx: 15.2, gy: 27.8, staff: 'qwen', dir: 'NW' },
        ];
        const hasFreshmanNearArch = studentsRef.current.some((st) => Math.hypot(st.gx - 14.5, st.gy - 26.5) < 3.2);
        for (const att of attendants) {
          const ap = gridToIso(att.gx, att.gy);
          if (!isIsoVisible(ap.x, ap.y, 80)) continue;
          drawables.push({
            depth: computePainterDepth(att.gx, att.gy, 6),
            draw: () => {
              ctx.save();
              ctx.translate(ap.x, ap.y);
              ctx.fillStyle = 'rgba(10, 8, 28, 0.32)';
              ctx.beginPath();
              ctx.ellipse(0, 3, 11, 5.5, 0, 0, Math.PI * 2);
              ctx.fill();
              spriteAnimator.drawStaff(ctx, att.staff, att.dir, nowSec, hasFreshmanNearArch, 44);
              ctx.restore();
            },
          });
        }
      }

      // Deduplicated corner pillars across shared 1/3-tile subgrid wall corners (v4.2 3x Subgrid!)
      const placedCornerPillars = new Set<string>();
      const hasRoomInteriorAt = (tx: number, ty: number) =>
        ROOMS.some((r) => tx >= r.rect.x1 && tx <= r.rect.x2 && ty >= r.rect.y1 && ty <= r.rect.y2);

      // 2b. v4.2 3x Subgrid Solid Masonry Walls (exact 1/3-tile thickness = 9.33px cap height -> 100% 1:1 lock with prop_pillar_solid!)
      for (const room of ROOMS) {
        const wingUnlocked = s.unlockedWings.includes(room.wingId);
        const prog = s.rooms[room.id];
        const isActive = wingUnlocked && Boolean(prog?.unlocked);
        const stats = getRoomStats(s, room.id);

        const wallStoneNE = spriteAnimator.getArchImage('wall_stone_ne');
        const wallStoneNW = spriteAnimator.getArchImage('wall_stone_nw');
        const wallWinNE = spriteAnimator.getArchImage('wall_window_ne');
        const wallWinNW = spriteAnimator.getArchImage('wall_window_nw');
        const wallPaintNE = spriteAnimator.getArchImage('wall_painting_ne');
        const wallDoorNE = spriteAnimator.getArchImage('wall_doorway_ne');
        const wallDoorNW = spriteAnimator.getArchImage('wall_doorway_nw');
        const wallDoorOpenNE = spriteAnimator.getArchImage('wall_doorway_open_ne') ?? wallDoorNE;
        const wallDoorOpenNW = spriteAnimator.getArchImage('wall_doorway_open_nw') ?? wallDoorNW;
        const door1Closed = spriteAnimator.getArchImage('door_tile1_ne_closed');
        const door1Back = spriteAnimator.getArchImage('door_tile1_ne_open_back');
        const door1Front = spriteAnimator.getArchImage('door_tile1_ne_open_front');
        const door2Closed = spriteAnimator.getArchImage('door_tile2_ne_closed');
        const door2Back = spriteAnimator.getArchImage('door_tile2_ne_open_back');
        const door2Front = spriteAnimator.getArchImage('door_tile2_ne_open_front');
        const pillarImg = spriteAnimator.getArchImage('prop_pillar_solid') ?? spriteAnimator.getArchImage('prop_pillar');

        const isDoubleDoor = isDoubleDoorRoom(room.id);
        const doorCenterGx = isDoubleDoor ? room.door.gx + 0.5 : room.door.gx;
        // Auto-open doorway when any moving student is within 2.1 tiles of this room's door!
        const isDoorOpenNow = studentsRef.current.some(
          (st) => Math.hypot(st.gx - doorCenterGx, st.gy - room.door.gy) <= 2.1
        );

        // Helper: renders a v3.0 full-height true-transparent front/back split doorway on an NE wall (zero solid brick behind passage!)
        const pushSplitNEDoorway = (
          doorFrameStart: number,
          wallY: number,
          isFrontWall: boolean
        ) => {
          const pStart = gridToIso(doorFrameStart, wallY);
          if (!isIsoVisible(pStart.x, pStart.y, 180)) return;
          const dw = isDoubleDoor ? S * 2 : S; // 168px (6 tiles) for 2-tile double door, 84px (3 tiles) for 1-tile classroom door
          const dh = isDoubleDoor ? S * 1.5 : S; // 126px for 512x384, 84px for 256x256
          const frameSpan = isDoubleDoor ? 6 : 3;
          const frameMidGx = doorFrameStart + frameSpan / 2;
          const closedImg = isDoubleDoor ? (door2Closed ?? wallDoorNE) : (door1Closed ?? wallDoorNE);
          const backImg = isDoubleDoor ? (door2Back ?? wallDoorOpenNE) : (door1Back ?? wallDoorOpenNE);
          const frontImg = isDoubleDoor ? door2Front : door1Front;

          if (!isDoorOpenNow || !frontImg) {
            if (!closedImg) return;
            drawables.push({
              depth: computePainterDepth(frameMidGx, wallY, isFrontWall ? 4 : -18),
              isWall: true,
              isoBox: { minX: doorFrameStart, maxX: doorFrameStart + frameSpan, minY: wallY, maxY: wallY },
              draw: () => {
                ctx.save();
                ctx.globalAlpha = !isActive ? 0.65 : isFrontWall ? 0.96 : 1;
                ctx.drawImage(closedImg, pStart.x - 0.4, pStart.y - S / 2 - 0.2, dw + 0.8, dh + 0.4);
                ctx.restore();
              },
            });
          } else {
            // OPEN: split into BACK layer (behind walking cat!) + FRONT layer (near pillar + arch lintel IN FRONT of walking cat!)
            if (backImg) {
              drawables.push({
                depth: computePainterDepth(frameMidGx, wallY - 0.45, -28),
                isWall: true,
                isoBox: { minX: doorFrameStart, maxX: doorFrameStart + frameSpan, minY: wallY - 0.45, maxY: wallY - 0.45 },
                draw: () => {
                  ctx.save();
                  ctx.globalAlpha = !isActive ? 0.65 : 1;
                  ctx.drawImage(backImg, pStart.x - 0.4, pStart.y - S / 2 - 0.2, dw + 0.8, dh + 0.4);
                  ctx.restore();
                },
              });
            }
            drawables.push({
              depth: computePainterDepth(frameMidGx, wallY + 0.45, 28),
              isWall: true,
              isoBox: { minX: doorFrameStart, maxX: doorFrameStart + frameSpan, minY: wallY + 0.45, maxY: wallY + 0.45 },
              draw: () => {
                ctx.save();
                ctx.globalAlpha = !isActive ? 0.65 : 0.98;
                ctx.drawImage(frontImg, pStart.x - 0.4, pStart.y - S / 2 - 0.2, dw + 0.8, dh + 0.4);
                ctx.restore();
              },
            });
          }
        };

        // v4.2 3x High-Density Subgrid Solid Walls (W = 1/3 tile = 1 subgrid cell -> 9.33px cap height matching prop_pillar_solid 9.19px 1:1!)
        const SEG = 3;
        const S = SEG * (TILE_W / 2); // 84px
        const W = 1 / 3; // Exact 1/3-tile architectural wall thickness
        const WALL_CAP_LIFT = -42;
        const wallY0 = room.rect.y1 - 0.5;
        const wallX0 = room.rect.x1 - 0.5;
        const totalX = room.rect.x2 - room.rect.x1 + 1;
        const totalY = room.rect.y2 - room.rect.y1 + 1;
        const hasEastNeighbor = hasRoomInteriorAt(room.rect.x2 + 2, Math.floor((room.rect.y1 + room.rect.y2) / 2));
        const hasSouthNeighbor = hasRoomInteriorAt(Math.floor((room.rect.x1 + room.rect.x2) / 2), room.rect.y2 + 2);
        const frontWallY = room.rect.y2 + 0.5 + W;
        const eastWallX = hasEastNeighbor ? room.rect.x2 + 1.5 : room.rect.x2 + 0.5 + W;
        const neSpanEnd = eastWallX;
        const nwSpanEnd = frontWallY;

        // Sleek 1/3-tile solid charcoal cutaway roof cap directly above each wall brick face!
        const pushSubgridCapNE = (gxA: number, gxB: number, faceY: number, depthBias: number) => {
          if (gxB <= gxA + 0.02) return;
          const mid = gridToIso((gxA + gxB) / 2, faceY - W / 2);
          if (!isIsoVisible(mid.x, mid.y + WALL_CAP_LIFT, 240)) return;
          const a0 = gridToIso(gxA, faceY - W);
          const b0 = gridToIso(gxB, faceY - W);
          const b1 = gridToIso(gxB, faceY);
          const a1 = gridToIso(gxA, faceY);
          drawables.push({
            depth: computePainterDepth((gxA + gxB) / 2, faceY, depthBias),
            isWall: true,
            isoBox: { minX: gxA, maxX: gxB, minY: faceY - W, maxY: faceY },
            draw: () => {
              ctx.save();
              ctx.globalAlpha = !isActive ? 0.72 : 1;
              ctx.beginPath();
              ctx.moveTo(a0.x, a0.y + WALL_CAP_LIFT);
              ctx.lineTo(b0.x, b0.y + WALL_CAP_LIFT);
              ctx.lineTo(b1.x, b1.y + WALL_CAP_LIFT);
              ctx.lineTo(a1.x, a1.y + WALL_CAP_LIFT);
              ctx.closePath();
              ctx.fillStyle = '#181A24';
              ctx.fill();
              ctx.strokeStyle = '#181A24';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.restore();
            },
          });
        };
        const pushSubgridCapNW = (faceX: number, gyA: number, gyB: number, depthBias: number) => {
          if (gyB <= gyA + 0.02) return;
          const mid = gridToIso(faceX - W / 2, (gyA + gyB) / 2);
          if (!isIsoVisible(mid.x, mid.y + WALL_CAP_LIFT, 240)) return;
          const a0 = gridToIso(faceX - W, gyA);
          const b0 = gridToIso(faceX - W, gyB);
          const b1 = gridToIso(faceX, gyB);
          const a1 = gridToIso(faceX, gyA);
          drawables.push({
            depth: computePainterDepth(faceX, (gyA + gyB) / 2, depthBias),
            isWall: true,
            isoBox: { minX: faceX - W, maxX: faceX, minY: gyA, maxY: gyB },
            draw: () => {
              ctx.save();
              ctx.globalAlpha = !isActive ? 0.72 : 1;
              ctx.beginPath();
              ctx.moveTo(a0.x, a0.y + WALL_CAP_LIFT);
              ctx.lineTo(b0.x, b0.y + WALL_CAP_LIFT);
              ctx.lineTo(b1.x, b1.y + WALL_CAP_LIFT);
              ctx.lineTo(a1.x, a1.y + WALL_CAP_LIFT);
              ctx.closePath();
              ctx.fillStyle = '#181A24';
              ctx.fill();
              ctx.strokeStyle = '#181A24';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.restore();
            },
          });
        };

        const subtractIntervals = (
          a: number,
          b: number,
          cuts: Array<[number, number]>
        ): Array<[number, number]> => {
          let runs: Array<[number, number]> = [[a, b]];
          for (const [c1, c2] of cuts) {
            const next: Array<[number, number]> = [];
            for (const [r1, r2] of runs) {
              if (c2 <= r1 + 0.01 || c1 >= r2 - 0.01) {
                next.push([r1, r2]);
              } else {
                if (c1 > r1 + 0.01) next.push([r1, c1]);
                if (c2 < r2 - 0.01) next.push([c2, r2]);
              }
            }
            runs = next;
          }
          return runs;
        };

        const getPlazaXCutsAtY = (yPos: number): Array<[number, number]> =>
          CROSSROADS_PLAZAS.filter((pz) => {
            const py1 = Math.ceil(pz.cy - pz.r) - 0.5;
            const py2 = Math.floor(pz.cy + pz.r) + 0.5;
            return yPos > py1 + 0.05 && yPos < py2 - 0.05;
          }).map((pz) => [Math.ceil(pz.cx - pz.r) - 0.5, Math.floor(pz.cx + pz.r) + 0.5]);

        const getPlazaYCutsAtX = (xPos: number): Array<[number, number]> =>
          CROSSROADS_PLAZAS.filter((pz) => {
            const px1 = Math.ceil(pz.cx - pz.r) - 0.5;
            const px2 = Math.floor(pz.cx + pz.r) + 0.5;
            return xPos > px1 + 0.05 && xPos < px2 - 0.05;
          }).map((pz) => [Math.ceil(pz.cy - pz.r) - 0.5, Math.floor(pz.cy + pz.r) + 0.5]);

        // Cast 1/3-tile solid caps on all active walls (clipped at Crossroads Mini-Plazas & Admissions grand 3-tile archway!)
        for (const [rA, rB] of subtractIntervals(wallX0 - W, neSpanEnd, getPlazaXCutsAtY(wallY0))) {
          pushSubgridCapNE(rA, rB, wallY0, -14);
        }
        for (const [rA, rB] of subtractIntervals(wallY0 - W, nwSpanEnd, getPlazaYCutsAtX(wallX0))) {
          pushSubgridCapNW(wallX0, rA, rB, -14);
        }
        if (!hasSouthNeighbor) {
          const southCapCuts: Array<[number, number]> = [
            ...getPlazaXCutsAtY(frontWallY),
            ...(room.kind === 'admissions'
              ? ([[room.door.gx - 1.5 - W, room.door.gx + 1.5 + W]] as Array<[number, number]>)
              : []),
          ];
          for (const [rA, rB] of subtractIntervals(wallX0 - W, neSpanEnd, southCapCuts)) {
            pushSubgridCapNE(rA, rB, frontWallY, 8);
          }
        }
        if (!hasEastNeighbor) {
          for (const [rA, rB] of subtractIntervals(wallY0 - W, nwSpanEnd, getPlazaYCutsAtX(eastWallX))) {
            pushSubgridCapNW(eastWallX, rA, rB, 8);
          }
        }

        // NE back wall (facing SW along y = wallY0)
        const hasNorthDoor = room.door.gy === room.rect.y1 - 1;
        const northDoorFrameStart = isDoubleDoor ? room.door.gx - 2.5 : room.door.gx - 1.5;
        const northDoorFrameEnd = northDoorFrameStart + (isDoubleDoor ? 6 : 3);
        const neBackCuts: Array<[number, number]> = [
          ...getPlazaXCutsAtY(wallY0),
          ...(hasNorthDoor ? ([[northDoorFrameStart, northDoorFrameEnd]] as Array<[number, number]>) : []),
        ];
        if (hasNorthDoor) {
          pushSplitNEDoorway(northDoorFrameStart, wallY0, false);
        }
        for (const [runA, runB] of subtractIntervals(wallX0, neSpanEnd, neBackCuts)) {
          for (let gxStart = runA; gxStart < runB - 0.01; gxStart += SEG) {
            const span = Math.min(SEG, runB - gxStart);
            const pStart = gridToIso(gxStart, wallY0);
            if (!isIsoVisible(pStart.x, pStart.y, 140)) continue;

            const segMidGx = gxStart + span / 2;
            const segIdx = Math.floor((gxStart - wallX0) / SEG);
            const midSegIdx = Math.floor(totalX / (SEG * 2));
            const isClassroomWall = room.kind === 'training';
            const nearBoardOrBulletin =
              isClassroomWall &&
              (Math.abs(segMidGx - (room.lectern.gx + 0.2)) < 1.85 ||
                Math.abs(segMidGx - (room.lectern.gx - 2.05)) < 1.35);
            const img = isClassroomWall
              ? isActive && segIdx === 0 && span >= SEG * 0.85 && wallPaintNE
                ? wallPaintNE
                : nearBoardOrBulletin
                  ? wallStoneNE
                  : isActive && segIdx >= 2 && segIdx % 2 === 1 && wallWinNE
                    ? wallWinNE
                    : wallStoneNE
              : isActive && segIdx === midSegIdx && wallPaintNE
                ? wallPaintNE
                : isActive && segIdx % 2 === 1 && wallWinNE
                  ? wallWinNE
                  : wallStoneNE;
            if (img) {
              const frac = span / SEG;
              drawables.push({
                depth: computePainterDepth(segMidGx, wallY0, -18),
                isWall: true,
                isoBox: { minX: gxStart, maxX: gxStart + span, minY: wallY0, maxY: wallY0 },
                draw: () => {
                  ctx.save();
                  if (!isActive) ctx.globalAlpha = 0.7;
                  if (frac >= 0.99) {
                    ctx.drawImage(img, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                  } else {
                    ctx.drawImage(img, 0, 0, 256 * frac, 256, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S * frac + 0.8, S + 0.4);
                  }
                  ctx.restore();
                },
              });
            }
          }
        }

        // NW back wall (facing SE along x = wallX0, clipped at Crossroads Mini-Plazas!)
        for (const [runA, runB] of subtractIntervals(wallY0, nwSpanEnd, getPlazaYCutsAtX(wallX0))) {
          for (let gyStart = runA; gyStart < runB - 0.01; gyStart += SEG) {
            const span = Math.min(SEG, runB - gyStart);
            const pTop = gridToIso(wallX0, gyStart);
            if (!isIsoVisible(pTop.x, pTop.y, 140)) continue;

            const segMidGy = gyStart + span / 2;
            const isDoorSeg = room.door.gx === room.rect.x1 - 1 && Math.abs(room.door.gy - segMidGy) <= 1.55;
            const segIdx = Math.floor((gyStart - wallY0) / SEG);
            const img = isDoorSeg
              ? (isDoorOpenNow ? wallDoorOpenNW : wallDoorNW) ?? wallStoneNW
              : isActive && segIdx % 2 === 1 && wallWinNW
                ? wallWinNW
                : wallStoneNW;
            if (img) {
              const frac = span / SEG;
              drawables.push({
                depth: computePainterDepth(wallX0, segMidGy, -18),
                isWall: true,
                isoBox: { minX: wallX0, maxX: wallX0, minY: gyStart, maxY: gyStart + span },
                draw: () => {
                  ctx.save();
                  if (!isActive) ctx.globalAlpha = 0.7;
                  if (frac >= 0.99) {
                    ctx.drawImage(img, pTop.x - S - 0.4, pTop.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                  } else {
                    ctx.drawImage(
                      img,
                      256 * (1 - frac),
                      0,
                      256 * frac,
                      256,
                      pTop.x - S * frac - 0.4,
                      pTop.y - S / 2 - 0.2,
                      S * frac + 0.8,
                      S + 0.4
                    );
                  }
                  ctx.restore();
                },
              });
            }
          }
        }

        // v4.2.1 Front Corridor Wall (SW face at y = y2 + 0.5 + 1/3; trimmed cleanly by ±W at Admissions jamb pillars!)
        if (!hasSouthNeighbor) {
          const hasSouthDoor = room.door.gy === room.rect.y2 + 1;
          const isAdmissionsOpenEntry = room.kind === 'admissions';
          const southDoorFrameStart = isAdmissionsOpenEntry
            ? room.door.gx - 1.5 - W
            : isDoubleDoor
              ? room.door.gx - 2.5
              : room.door.gx - 1.5;
          const southDoorFrameEnd = isAdmissionsOpenEntry
            ? room.door.gx + 1.5 + W
            : southDoorFrameStart + (isDoubleDoor ? 6 : 3);
          const frontCuts: Array<[number, number]> = [
            ...getPlazaXCutsAtY(frontWallY),
            ...(hasSouthDoor ? ([[southDoorFrameStart, southDoorFrameEnd]] as Array<[number, number]>) : []),
          ];
          if (hasSouthDoor && !isAdmissionsOpenEntry) {
            pushSplitNEDoorway(southDoorFrameStart, frontWallY, true);
          }
          for (const [runA, runB] of subtractIntervals(wallX0 - W, neSpanEnd, frontCuts)) {
            for (let gxStart = runA; gxStart < runB - 0.01; gxStart += SEG) {
              const span = Math.min(SEG, runB - gxStart);
              const pStart = gridToIso(gxStart, frontWallY);
              if (!isIsoVisible(pStart.x, pStart.y, 140)) continue;

              const segMidGx = gxStart + span / 2;
              const img = wallStoneNE;
              if (img) {
                const frac = span / SEG;
                drawables.push({
                  depth: computePainterDepth(segMidGx, frontWallY, 4),
                  isWall: true,
                  isoBox: { minX: gxStart, maxX: gxStart + span, minY: frontWallY, maxY: frontWallY },
                  draw: () => {
                    ctx.save();
                    ctx.globalAlpha = !isActive ? 0.65 : 0.94;
                    if (frac >= 0.99) {
                      ctx.drawImage(img, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                    } else {
                      ctx.drawImage(img, 0, 0, 256 * frac, 256, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S * frac + 0.8, S + 0.4);
                    }
                    ctx.restore();
                  },
                });
              }
            }
          }
        }

        // v4.2.1 SE/East Exterior Wall (SE face at x = x2 + 0.5 + 1/3; clipped at Crossroads Mini-Plazas!)
        if (!hasEastNeighbor) {
          for (const [runA, runB] of subtractIntervals(wallY0 - W, nwSpanEnd, getPlazaYCutsAtX(eastWallX))) {
            for (let gyStart = runA; gyStart < runB - 0.01; gyStart += SEG) {
              const span = Math.min(SEG, runB - gyStart);
              const pTop = gridToIso(eastWallX, gyStart);
              if (!isIsoVisible(pTop.x, pTop.y, 140)) continue;

              const segMidGy = gyStart + span / 2;
              const isDoorSeg = room.door.gx === room.rect.x2 + 1 && Math.abs(room.door.gy - segMidGy) <= 1.55;
              const img = isDoorSeg
                ? (isDoorOpenNow ? wallDoorOpenNW : wallDoorNW) ?? wallStoneNW
                : wallStoneNW;
              if (img) {
                const frac = span / SEG;
                drawables.push({
                  depth: computePainterDepth(eastWallX, segMidGy, 4),
                  isWall: true,
                  isoBox: { minX: eastWallX, maxX: eastWallX, minY: gyStart, maxY: gyStart + span },
                  draw: () => {
                    ctx.save();
                    ctx.globalAlpha = !isActive ? 0.65 : isDoorSeg ? 0.96 : 0.94;
                    if (frac >= 0.99) {
                      ctx.drawImage(img, pTop.x - S - 0.4, pTop.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                    } else {
                      ctx.drawImage(
                        img,
                        256 * (1 - frac),
                        0,
                        256 * frac,
                        256,
                        pTop.x - S * frac - 0.4,
                        pTop.y - S / 2 - 0.2,
                        S * frac + 0.8,
                        S + 0.4
                      );
                    }
                    ctx.restore();
                  },
                });
              }
            }
          }
        }

        // v4.2.1 1:1 Subgrid Corner Pillars + Symmetric Admissions Entrance Jamb Pillars (ZERO cut/missing pillars!)
        if (pillarImg) {
          const corners: Array<[number, number, boolean]> = [
            [wallX0 - W / 2, wallY0 - W / 2, false],
            [eastWallX - W / 2, wallY0 - W / 2, false],
            [wallX0 - W / 2, frontWallY - W / 2, false],
            [eastWallX - W / 2, frontWallY - W / 2, false],
            ...(room.kind === 'admissions'
              ? ([
                  [room.door.gx - 1.5 - W / 2, frontWallY - W / 2, true],
                  [room.door.gx + 1.5 + W / 2, frontWallY - W / 2, true],
                ] as Array<[number, number, boolean]>)
              : []),
          ];
          for (const [cgx, cgy, isJamb] of corners) {
            if (!isJamb && isInsideCrossroadsPlaza(cgx, cgy)) continue;
            const cKey = `${Math.round(cgx * 6)},${Math.round(cgy * 6)}`;
            if (placedCornerPillars.has(cKey)) continue;
            placedCornerPillars.add(cKey);
            const cp = gridToIso(cgx, cgy);
            if (!isIsoVisible(cp.x, cp.y, 110)) continue;
            // Back-NW interior corner sits behind the NE & NW inner walls (no protruding base into room floor!);
            // All front/jamb/exterior corners sort strictly in front of adjacent 3-tile brick walls!
            const isBackInteriorCorner =
              !isJamb && Math.abs(cgx - (wallX0 - W / 2)) < 0.05 && Math.abs(cgy - (wallY0 - W / 2)) < 0.05;
            drawables.push({
              depth: computePainterDepth(cgx, cgy, isBackInteriorCorner ? -22 : 18),
              isWall: true,
              isoBox: isBackInteriorCorner
                ? {
                    minX: cgx - W / 2,
                    maxX: cgx + W / 2 - 0.02,
                    minY: cgy - W / 2,
                    maxY: cgy + W / 2 - 0.02,
                  }
                : {
                    minX: cgx + W / 2 + 0.02,
                    maxX: cgx + W / 2 + 0.06,
                    minY: cgy + W / 2 + 0.02,
                    maxY: cgy + W / 2 + 0.06,
                  },
              draw: () => {
                const pw = 42;
                const ph = 90.6;
                ctx.drawImage(pillarImg, cp.x - pw / 2, cp.y - 84.65, pw, ph);
              },
            });
          }
        }

        // Dynamic Interior Props + Directional Enlarged Wall Bookshelves + 3 Varied Potted Plants + Enlarged Lecterns!
        if (isActive) {
          const shelfNE = spriteAnimator.getPropImage('bookshelf_ne') ?? spriteAnimator.getArchImage('prop_bookshelf_ne') ?? spriteAnimator.getPropImage('bookshelf');
          const shelfNW = spriteAnimator.getPropImage('bookshelf_nw') ?? spriteAnimator.getArchImage('prop_bookshelf_nw') ?? spriteAnimator.getPropImage('bookshelf');
          const plants = [
            spriteAnimator.getArchImage('prop_potted_plant') ?? spriteAnimator.getPropImage('hedge_flower'),
            spriteAnimator.getArchImage('prop_potted_plant_2') ?? spriteAnimator.getArchImage('prop_potted_plant'),
            spriteAnimator.getArchImage('prop_potted_plant_3') ?? spriteAnimator.getArchImage('prop_potted_plant'),
          ];
          const lecternImg = spriteAnimator.getPropImage('exam_podium');
          const roomSeed = room.rect.x1 + room.rect.y1;

          const decorSpots: Array<{ gx: number; gy: number; img: HTMLImageElement | null; sz: number }> = [
            ...(room.kind === 'admissions' || room.id === 'lounge'
              ? []
              : [
                  // v4.2.1 Shifted 0.55 tiles inward away from wall corners so ZERO bookshelves are ever clipped by thick walls!
                  { gx: room.rect.x1 + 0.3, gy: room.rect.y1 + 1.9, img: shelfNW, sz: 54 },
                  { gx: room.rect.x2 - 2.0, gy: room.rect.y1 + 0.3, img: shelfNE, sz: 54 },
                ]),
            { gx: room.rect.x1 + 0.55, gy: room.rect.y2 - 0.55, img: plants[roomSeed % 3], sz: 36 + (roomSeed % 3) * 3 },
            { gx: room.rect.x2 - 0.55, gy: room.rect.y2 - 0.55, img: plants[(roomSeed + 1) % 3], sz: 36 + ((roomSeed + 1) % 3) * 3 },
          ];
          // v2.9 Admissions Hall Cozy Reception Backdrop (NE Coffee Bar, Archive Cabinet, Bulletin + NW Waiting Bench, Potted Plant & Glowing Corner Magic Lamp!)
          if (room.kind === 'admissions') {
            const coffeeImg = spriteAnimator.getArchImage('prop_coffee_bar_ne') ?? spriteAnimator.getPropImage('coffee_bar_ne');
            const cabinetImg = spriteAnimator.getArchImage('prop_cabinet_ne') ?? spriteAnimator.getPropImage('cabinet_ne');
            const lampImg = spriteAnimator.getArchImage('prop_magic_lamp') ?? spriteAnimator.getPropImage('magic_lamp');
            const bulletinImg = spriteAnimator.getArchImage('prop_bulletin_ne') ?? spriteAnimator.getPropImage('bulletin_ne');
            const benchImg = spriteAnimator.getPropImage('plaza_bench') ?? spriteAnimator.getArchImage('prop_plaza_bench');

            // NE back wall (behind the 4 reception counters — horizontally mirrored ctx.scale(-1,1) so backs sit 100% FLUSH against NE brick wall!)
            if (cabinetImg) {
              const cp = gridToIso(room.rect.x1 + 1.4, room.rect.y1 - 0.1);
              if (isIsoVisible(cp.x, cp.y, 100)) {
                drawables.push({
                  depth: computePainterDepth(room.rect.x1 + 1.4, room.rect.y1 - 0.1, 110),
                  wallOverlay: true,
                  isoBox: { minX: room.rect.x1 + 0.5, maxX: room.rect.x1 + 2.3, minY: room.rect.y1 - 0.5, maxY: room.rect.y1 },
                  draw: () => {
                    const w = 64;
                    const h = cabinetImg.naturalWidth > 0 ? w * (cabinetImg.naturalHeight / cabinetImg.naturalWidth) : 64;
                    ctx.save();
                    ctx.translate(cp.x, cp.y - h + 14);
                    ctx.scale(-1, 1);
                    ctx.drawImage(cabinetImg, -w / 2, 0, w, h);
                    ctx.restore();
                  },
                });
              }
            }
            if (coffeeImg) {
              const bp = gridToIso(room.rect.x2 - 1.5, room.rect.y1 - 0.1);
              if (isIsoVisible(bp.x, bp.y, 100)) {
                drawables.push({
                  depth: computePainterDepth(room.rect.x2 - 1.5, room.rect.y1 - 0.1, 110),
                  wallOverlay: true,
                  isoBox: { minX: room.rect.x2 - 2.4, maxX: room.rect.x2 - 0.6, minY: room.rect.y1 - 0.5, maxY: room.rect.y1 },
                  draw: () => {
                    const w = 72;
                    const h = coffeeImg.naturalWidth > 0 ? w * (coffeeImg.naturalHeight / coffeeImg.naturalWidth) : 72;
                    ctx.save();
                    ctx.translate(bp.x, bp.y - h + 14);
                    ctx.scale(-1, 1);
                    ctx.drawImage(coffeeImg, -w / 2, 0, w, h);
                    ctx.restore();
                  },
                });
              }
            }
            if (bulletinImg) {
              // v3.1.1 Unified compact wall-mounted bulletin board (36px, lifted cleanly between cornice & baseboard!)
              const bulP = gridToIso((room.rect.x1 + room.rect.x2) / 2, room.rect.y1 - 0.5);
              if (isIsoVisible(bulP.x, bulP.y, 90)) {
                drawables.push({
                  depth: computePainterDepth((room.rect.x1 + room.rect.x2) / 2, room.rect.y1 - 0.5, -10),
                  wallOverlay: true,
                  isoBox: {
                    minX: (room.rect.x1 + room.rect.x2) / 2 - 0.75,
                    maxX: (room.rect.x1 + room.rect.x2) / 2 + 0.75,
                    minY: room.rect.y1 - 0.48,
                    maxY: room.rect.y1 - 0.45,
                    minZ: 0.4,
                    maxZ: 1.25,
                  },
                  draw: () => {
                    const bw = 36;
                    const bh = bulletinImg.naturalWidth > 0 ? bw * (bulletinImg.naturalHeight / bulletinImg.naturalWidth) : 36;
                    ctx.drawImage(bulletinImg, bulP.x - bw / 2, bulP.y - bh * 0.96, bw, bh);
                  },
                });
              }
            }
            // NW left wall waiting lounge bench (horizontally flipped scale(-1,1) so backrest sits 100% flush against NW wall facing SE!)
            if (benchImg) {
              const wp = gridToIso(room.rect.x1 + 0.55, room.rect.y1 + 2.8);
              if (isIsoVisible(wp.x, wp.y, 90)) {
                drawables.push({
                  depth: computePainterDepth(room.rect.x1 + 0.55, room.rect.y1 + 2.8, 2),
                  isoBox: {
                    minX: room.rect.x1 + 0.1,
                    maxX: room.rect.x1 + 1.0,
                    minY: room.rect.y1 + 2.2,
                    maxY: room.rect.y1 + 3.4,
                    minZ: 0,
                    maxZ: 0.9,
                  },
                  draw: () => {
                    const w = 52;
                    const h = benchImg.naturalWidth > 0 ? w * (benchImg.naturalHeight / benchImg.naturalWidth) : 52;
                    spriteAnimator.drawPropShadow(ctx, benchImg, wp.x, wp.y + 8, w, h, sunDirX, shadowOpacity);
                    ctx.save();
                    ctx.translate(wp.x, wp.y - h + 12);
                    ctx.scale(-1, 1);
                    ctx.drawImage(benchImg, -w / 2, 0, w, h);
                    ctx.restore();
                  },
                });
              }
            }
            if (lampImg) {
              for (const [lgx, lgy] of [
                [room.rect.x1 + 0.25, room.rect.y1 + 0.35],
                [room.rect.x2 - 0.25, room.rect.y1 + 0.35],
              ]) {
                const lp = gridToIso(lgx, lgy);
                if (!isIsoVisible(lp.x, lp.y, 90)) continue;
                drawables.push({
                  depth: computePainterDepth(lgx, lgy, 4),
                  draw: () => {
                    const w = 44;
                    const h = lampImg.naturalWidth > 0 ? w * (lampImg.naturalHeight / lampImg.naturalWidth) : 64;
                    spriteAnimator.drawPropShadow(ctx, lampImg, lp.x, lp.y + 8, w, h, sunDirX, shadowOpacity);
                    ctx.drawImage(lampImg, lp.x - w / 2, lp.y - h + 12, w, h);
                  },
                });
              }
            }
          }

          // Enlarged Teacher Lectern + Raised Wooden Dais + Wall-Mounted Blackboard & Bulletin Board ONLY in teaching classrooms (NOT in Benchmark Exam Hall!)
          if (room.kind === 'training') {
            const daisImg = spriteAnimator.getArchImage('prop_podium_dais') ?? spriteAnimator.getPropImage('podium_dais');
            const blackboardImg = spriteAnimator.getArchImage('prop_blackboard_ne') ?? spriteAnimator.getPropImage('blackboard_ne');
            const bulletinImg = spriteAnimator.getArchImage('prop_bulletin_ne') ?? spriteAnimator.getPropImage('bulletin_ne');
            const rotatedPodiumImg = spriteAnimator.getArchImage('prop_podium') ?? lecternImg;

            if (daisImg) {
              const dp = gridToIso(room.lectern.gx, room.lectern.gy);
              if (isIsoVisible(dp.x, dp.y, 110)) {
                drawables.push({
                  depth: computePainterDepth(room.lectern.gx, room.lectern.gy, -22),
                  // v3.1 True 3D Z-elevation AABB (Z: 0..0.35 -> strictly under Teacher & Podium at Z >= 0.35!)
                  isoBox: {
                    minX: room.lectern.gx - 1.0,
                    maxX: room.lectern.gx + 1.0,
                    minY: room.lectern.gy - 0.65,
                    maxY: room.lectern.gy + 0.65,
                    minZ: 0,
                    maxZ: 0.35,
                  },
                  draw: () => {
                    const dw = 112;
                    const dh = daisImg.naturalWidth > 0 ? dw * (daisImg.naturalHeight / daisImg.naturalWidth) : 56;
                    ctx.drawImage(daisImg, dp.x - dw / 2, dp.y - dh * 0.56, dw, dh);
                  },
                });
              }
            }
            if (blackboardImg) {
              // Anchor strictly on the NE wall line (y = y1 - 0.5) at 0.76x scale so top stays below wall cornice & bottom above baseboard!
              // Depth stays at wall plane (-10) while wallOverlay topological edge guarantees: NE_wall < Blackboard < Dais < Teacher < Podium!
              const bp = gridToIso(room.lectern.gx + 0.2, room.rect.y1 - 0.5);
              if (isIsoVisible(bp.x, bp.y, 110)) {
                drawables.push({
                  depth: computePainterDepth(room.lectern.gx + 0.2, room.rect.y1 - 0.5, -10),
                  wallOverlay: true,
                  isoBox: {
                    minX: room.lectern.gx - 0.9,
                    maxX: room.lectern.gx + 1.3,
                    minY: room.rect.y1 - 0.48,
                    maxY: room.rect.y1 - 0.45,
                    minZ: 0.35,
                    maxZ: 1.35,
                  },
                  draw: () => {
                    const bw = 60;
                    const bh = blackboardImg.naturalWidth > 0 ? bw * (blackboardImg.naturalHeight / blackboardImg.naturalWidth) : 60;
                    ctx.drawImage(blackboardImg, bp.x - bw / 2, bp.y - bh * 0.74, bw, bh);
                  },
                });
              }
            }
            if (bulletinImg) {
              // v3.1.1 Unified compact wall-mounted bulletin board (36px, lifted cleanly between cornice & baseboard!)
              const bulP = gridToIso(room.lectern.gx - 2.05, room.rect.y1 - 0.5);
              if (isIsoVisible(bulP.x, bulP.y, 90)) {
                drawables.push({
                  depth: computePainterDepth(room.lectern.gx - 2.05, room.rect.y1 - 0.5, -10),
                  wallOverlay: true,
                  isoBox: {
                    minX: room.lectern.gx - 2.8,
                    maxX: room.lectern.gx - 1.3,
                    minY: room.rect.y1 - 0.48,
                    maxY: room.rect.y1 - 0.45,
                    minZ: 0.4,
                    maxZ: 1.25,
                  },
                  draw: () => {
                    const bw = 36;
                    const bh = bulletinImg.naturalWidth > 0 ? bw * (bulletinImg.naturalHeight / bulletinImg.naturalWidth) : 36;
                    ctx.drawImage(bulletinImg, bulP.x - bw / 2, bulP.y - bh * 0.96, bw, bh);
                  },
                });
              }
            }
            const lp = gridToIso(room.lectern.gx, room.lectern.gy);
            if (rotatedPodiumImg && isIsoVisible(lp.x, lp.y, 90)) {
              const liftY = daisImg ? 5 : 0;
              drawables.push({
                // Strict 3D AABB Z-elevation: Dais (0..0.35) < Teacher (y<lectern.gy, Z 0.35..1.5) < 180° Podium (y>=lectern.gy, Z 0.35..1.2)!
                depth: computePainterDepth(room.lectern.gx, room.lectern.gy, 6),
                isoBox: {
                  minX: room.lectern.gx - 0.3,
                  maxX: room.lectern.gx + 0.3,
                  minY: room.lectern.gy,
                  maxY: room.lectern.gy + 0.42,
                  minZ: daisImg ? 0.35 : 0,
                  maxZ: daisImg ? 1.25 : 0.9,
                },
                draw: () => {
                  const sz = 54;
                  const aspect = rotatedPodiumImg.naturalWidth > 0 ? rotatedPodiumImg.naturalHeight / rotatedPodiumImg.naturalWidth : 1;
                  const dH = sz * aspect;
                  ctx.drawImage(rotatedPodiumImg, lp.x - sz / 2, lp.y - dH + 12 - liftY, sz, dH);
                },
              });
            }
          }
          for (const d of decorSpots) {
            const dp = gridToIso(d.gx, d.gy);
            if (!d.img || !isIsoVisible(dp.x, dp.y, 90)) continue;
            const dImg = d.img;
            const dW = d.sz;
            const aspect = dImg.naturalWidth > 0 ? dImg.naturalHeight / dImg.naturalWidth : 1;
            const dH = dW * aspect;
            // Strict interior 3D AABB: minX > nwWall (x1 - 0.5) & minY > neWall (y1 - 0.5) -> NW/NE back walls ALWAYS draw strictly BEHIND bookshelves & plants!
            const boxMinX = Math.max(room.rect.x1 - 0.35, d.gx - 0.32);
            const boxMinY = Math.max(room.rect.y1 - 0.35, d.gy - 0.32);
            drawables.push({
              depth: computePainterDepth(d.gx, d.gy, 2),
              isoBox: {
                minX: boxMinX,
                maxX: boxMinX + 0.64,
                minY: boxMinY,
                maxY: boxMinY + 0.64,
                minZ: 0,
                maxZ: 1.4,
              },
              draw: () => {
                ctx.drawImage(dImg, dp.x - dW / 2, dp.y - dH + 10, dW, dH);
              },
            });
          }

          // v4.0 Arcane Dining Hall (lounge): True 2-Layer Kitchen Soup Stalls (stall_back -> Chef INSIDE counter -> stall_front_counter!)
          if (room.id === 'lounge') {
            const stallBackImg = spriteAnimator.getPropImage('stall_back');
            const stallFrontImg = spriteAnimator.getPropImage('stall_front_counter');
            const fallbackKitchenImg = spriteAnimator.getPropImage('kitchen_stall') ?? spriteAnimator.getArchImage('prop_welcome_counter');
            const hasTwoLayerStall = Boolean(stallBackImg && stallFrontImg);
            const stalls = DINING_STALL_SLOTS.slice(0, getDiningStallCount(s));
            for (const stl of stalls) {
              const servingNow = studentsRef.current.some(
                (st) => st.roomId === 'lounge' && st.diningPhase === 'ordering' && Math.hypot(st.gx - stl.gx, st.gy - stl.gy) < 2.2
              );
              const sp = gridToIso(stl.gx, stl.gy);
              if (hasTwoLayerStall && stallBackImg && stallFrontImg) {
                if (isIsoVisible(sp.x, sp.y, 130)) {
                  // v4.2.1 Guaranteed 3-Layer Composite: Subtle Silhouette Shadow -> stall_back -> Chef (upper body clearly visible!) -> stall_front_counter!
                  drawables.push({
                    depth: computePainterDepth(stl.gx, stl.gy, 2),
                    isoBox: {
                      minX: stl.gx - 0.95,
                      maxX: stl.gx + 0.95,
                      minY: stl.gy - 0.45,
                      maxY: stl.gy + 0.45,
                      minZ: 0,
                      maxZ: 1.4,
                    },
                    draw: () => {
                      const sz = 104;
                      const drawX = sp.x - sz * (96 / 192);
                      const drawY = sp.y - sz * (182 / 192);
                      spriteAnimator.drawPropShadow(ctx, stallBackImg, sp.x, sp.y + 4, sz, sz, sunDirX, shadowOpacity * 0.55);
                      ctx.drawImage(stallBackImg, drawX, drawY, sz, sz);
                      ctx.save();
                      ctx.translate(sp.x - 10, sp.y - 16);
                      spriteAnimator.drawStaff(ctx, stl.chef, 'SW', nowSec, servingNow, 46);
                      ctx.restore();
                      ctx.drawImage(stallFrontImg, drawX, drawY, sz, sz);
                    },
                  });
                }
              } else if (fallbackKitchenImg && isIsoVisible(sp.x, sp.y, 130)) {
                drawables.push({
                  depth: computePainterDepth(stl.gx, stl.gy, -1),
                  isoBox: {
                    minX: stl.gx - 0.95,
                    maxX: stl.gx + 0.95,
                    minY: stl.gy - 0.42,
                    maxY: stl.gy + 0.42,
                    minZ: 0,
                    maxZ: 1.4,
                  },
                  draw: () => {
                    const sz = 104;
                    ctx.drawImage(fallbackKitchenImg, sp.x - sz * (96 / 192), sp.y - sz * (182 / 192), sz, sz);
                  },
                });
                const cp = gridToIso(stl.gx + 0.55, stl.gy + 0.45);
                drawables.push({
                  depth: computePainterDepth(stl.gx + 0.55, stl.gy + 0.45, 3),
                  draw: () => {
                    ctx.save();
                    ctx.translate(cp.x, cp.y);
                    drawSoftDirectionalShadow(0, 3, 11, 5.5, 0.8);
                    spriteAnimator.drawStaff(ctx, stl.chef, 'SW', nowSec, servingNow, 44);
                    ctx.restore();
                  },
                });
              }
            }
          }

          const propKeyMap: Record<RoomDef['propKind'], string> = {
            reception: 'desk',
            desk: 'desk',
            astrolabe: 'golem_bench',
            golem: 'golem_bench',
            cauldron: 'cauldron',
            exam_desk: 'exam_podium',
            bed_snack: 'dining_table',
            portal: 'prod_portal',
            bookshelf: 'bookshelf',
          };
          const propImg =
            room.propKind === 'reception'
              ? spriteAnimator.getArchImage('prop_welcome_counter') ?? spriteAnimator.getPropImage('desk')
              : room.id === 'lounge'
                ? spriteAnimator.getPropImage('dining_table') ?? spriteAnimator.getPropImage('desk')
                : spriteAnimator.getPropImage(propKeyMap[room.propKind]);

          for (let i = 0; i < Math.min(stats.seats, room.seatSlots.length); i++) {
            const slot = room.seatSlots[i];
            const p = gridToIso(slot.gx, slot.gy);
            if (!isIsoVisible(p.x, p.y, 100)) continue;

            // Admissions Hall: 4 Chinese AI Girl Receptionists (Kimi, Qwen, MiniMax, Doubao) behind each NE-wall counter!
            if (room.kind === 'admissions') {
              const staffPos = gridToIso(slot.gx, slot.gy - 0.65);
              const staffRoster: StaffId[] = ['kimi', 'qwen', 'minimax', 'doubao'];
              const staffId = staffRoster[i % staffRoster.length];
              const servingCounter = studentsRef.current.some(
                (st) => st.roomId === 'admissions' && st.stage === 'training' && st.seatIndex === i
              );
              drawables.push({
                depth: computePainterDepth(slot.gx, slot.gy - 0.65, -3),
                draw: () => {
                  ctx.save();
                  ctx.translate(staffPos.x, staffPos.y);
                  spriteAnimator.drawStaff(ctx, staffId, 'SW', nowSec, servingCounter, 42);
                  ctx.restore();
                },
              });
            }

            // v4.0 Desk-Seated Unified Chair-Swap: when a student sits at a classroom desk, replace empty prop_desk
            // directly with the matching desk_seated_<variant> frame (0=study, 1=sleep, 2=worried, 3=happy) -> ZERO double chairs!
            const seatedStudent =
              room.kind === 'training'
                ? studentsRef.current.find(
                    (st) =>
                      st.roomId === room.id &&
                      st.seatIndex === i &&
                      !st.benchId &&
                      st.stage === 'training' &&
                      st.path.length === 0 &&
                      spriteAnimator.hasDeskSeated(st.variantId)
                  )
                : undefined;
            if (seatedStudent) {
              seatedAtUnifiedDeskIds.add(seatedStudent.id);
            }

            drawables.push({
              depth: computePainterDepth(slot.gx, slot.gy, seatedStudent ? 4 : 0),
              draw: () => {
                ctx.save();
                ctx.translate(p.x, p.y);
                drawSoftDirectionalShadow(0, 4, room.id === 'lounge' ? 24 : 17, room.id === 'lounge' ? 11 : 8, 0.75);
                if (seatedStudent) {
                  const poseCol: 0 | 1 | 2 | 3 = seatedStudent.isSleeping
                    ? 1
                    : seatedStudent.stamina < 40
                      ? 2
                      : seatedStudent.petBoostSec > 0
                        ? 3
                        : 0;
                  const sz = 58;
                  spriteAnimator.drawDeskSeated(ctx, seatedStudent.variantId, poseCol, -sz / 2, -sz + 14, sz);
                } else if (propImg) {
                  if (room.propKind === 'portal') {
                    const pulse = 1 + Math.sin(nowSec * 3.5 + slot.gx) * 0.04;
                    const sz = 78 * pulse;
                    ctx.drawImage(propImg, -sz / 2, -sz + 14, sz, sz);
                  } else if (room.id === 'lounge') {
                    // 1.35x enlarged Double-Bench Dining Table (seats 2 cats cleanly!)
                    const sz = 72;
                    ctx.drawImage(propImg, -sz / 2, -sz + 16, sz, sz);
                  } else if (room.propKind === 'reception') {
                    const sz = 56;
                    ctx.drawImage(propImg, -sz / 2, -sz + 12, sz, sz);
                  } else {
                    const sz = 46;
                    ctx.drawImage(propImg, -sz / 2, -sz + 12, sz, sz);
                  }
                }
                ctx.restore();
              },
            });
          }
        }
      }

      // 2c-bis. v4.2.1 Restored Carved Square Crossroads Mini-Plazas (1/3-tile sealed walls, 8 symmetric corner pillars & alcove-tucked benches — ZERO corridor benches!)
      {
        const wallStoneNE = spriteAnimator.getArchImage('wall_stone_ne');
        const wallStoneNW = spriteAnimator.getArchImage('wall_stone_nw');
        const pillarImg = spriteAnimator.getArchImage('prop_pillar_solid') ?? spriteAnimator.getArchImage('prop_pillar');
        const benchImg = spriteAnimator.getPropImage('plaza_bench') ?? spriteAnimator.getArchImage('prop_plaza_bench');
        const plazaPlant = spriteAnimator.getArchImage('prop_potted_plant_2') ?? spriteAnimator.getArchImage('prop_potted_plant');
        const SEG = 3;
        const S = SEG * (TILE_W / 2);
        const W = 1 / 3;
        const WALL_CAP_LIFT = -42;

        const pushPlazaWallNE = (gxA: number, gxB: number, gy: number, alpha: number, depthBias: number) => {
          if (!wallStoneNE || gxB <= gxA + 0.05) return;
          // 1/3-tile solid cap
          const a0 = gridToIso(gxA, gy - W);
          const b0 = gridToIso(gxB, gy - W);
          const b1 = gridToIso(gxB, gy);
          const a1 = gridToIso(gxA, gy);
          drawables.push({
            depth: computePainterDepth((gxA + gxB) / 2, gy, depthBias + 3),
            isWall: true,
            isoBox: { minX: gxA, maxX: gxB, minY: gy - W, maxY: gy },
            draw: () => {
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.beginPath();
              ctx.moveTo(a0.x, a0.y + WALL_CAP_LIFT);
              ctx.lineTo(b0.x, b0.y + WALL_CAP_LIFT);
              ctx.lineTo(b1.x, b1.y + WALL_CAP_LIFT);
              ctx.lineTo(a1.x, a1.y + WALL_CAP_LIFT);
              ctx.closePath();
              ctx.fillStyle = '#181A24';
              ctx.fill();
              ctx.strokeStyle = '#181A24';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.restore();
            },
          });
          for (let gxStart = gxA; gxStart < gxB - 0.01; gxStart += SEG) {
            const span = Math.min(SEG, gxB - gxStart);
            const pStart = gridToIso(gxStart, gy);
            if (!isIsoVisible(pStart.x, pStart.y, 140)) continue;
            const frac = span / SEG;
            drawables.push({
              depth: computePainterDepth(gxStart + span / 2, gy, depthBias),
              isWall: true,
              isoBox: { minX: gxStart, maxX: gxStart + span, minY: gy, maxY: gy },
              draw: () => {
                ctx.save();
                ctx.globalAlpha = alpha;
                if (frac >= 0.99) {
                  ctx.drawImage(wallStoneNE, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                } else {
                  ctx.drawImage(wallStoneNE, 0, 0, 256 * frac, 256, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S * frac + 0.8, S + 0.4);
                }
                ctx.restore();
              },
            });
          }
        };

        const pushPlazaWallNW = (gx: number, gyA: number, gyB: number, alpha: number, depthBias: number) => {
          if (!wallStoneNW || gyB <= gyA + 0.05) return;
          const a0 = gridToIso(gx - W, gyA);
          const b0 = gridToIso(gx - W, gyB);
          const b1 = gridToIso(gx, gyB);
          const a1 = gridToIso(gx, gyA);
          drawables.push({
            depth: computePainterDepth(gx, (gyA + gyB) / 2, depthBias + 3),
            isWall: true,
            isoBox: { minX: gx - W, maxX: gx, minY: gyA, maxY: gyB },
            draw: () => {
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.beginPath();
              ctx.moveTo(a0.x, a0.y + WALL_CAP_LIFT);
              ctx.lineTo(b0.x, b0.y + WALL_CAP_LIFT);
              ctx.lineTo(b1.x, b1.y + WALL_CAP_LIFT);
              ctx.lineTo(a1.x, a1.y + WALL_CAP_LIFT);
              ctx.closePath();
              ctx.fillStyle = '#181A24';
              ctx.fill();
              ctx.strokeStyle = '#181A24';
              ctx.lineWidth = 0.8;
              ctx.stroke();
              ctx.restore();
            },
          });
          for (let gyStart = gyA; gyStart < gyB - 0.01; gyStart += SEG) {
            const span = Math.min(SEG, gyB - gyStart);
            const pTop = gridToIso(gx, gyStart);
            if (!isIsoVisible(pTop.x, pTop.y, 140)) continue;
            const frac = span / SEG;
            drawables.push({
              depth: computePainterDepth(gx, gyStart + span / 2, depthBias),
              isWall: true,
              isoBox: { minX: gx, maxX: gx, minY: gyStart, maxY: gyStart + span },
              draw: () => {
                ctx.save();
                ctx.globalAlpha = alpha;
                if (frac >= 0.99) {
                  ctx.drawImage(wallStoneNW, pTop.x - S - 0.4, pTop.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                } else {
                  ctx.drawImage(
                    wallStoneNW,
                    256 * (1 - frac),
                    0,
                    256 * frac,
                    256,
                    pTop.x - S * frac - 0.4,
                    pTop.y - S / 2 - 0.2,
                    S * frac + 0.8,
                    S + 0.4
                  );
                }
                ctx.restore();
              },
            });
          }
        };

        const hasRoomAt = (tx: number, ty: number) =>
          ROOMS.find((r) => tx >= r.rect.x1 && tx <= r.rect.x2 && ty >= r.rect.y1 && ty <= r.rect.y2);

        for (const pz of CROSSROADS_PLAZAS) {
          const px1 = Math.ceil(pz.cx - pz.r) - 0.5;
          const px2 = Math.floor(pz.cx + pz.r) + 0.5;
          const py1 = Math.ceil(pz.cy - pz.r) - 0.5;
          const py2 = Math.floor(pz.cy + pz.r) + 0.5;
          const vx1 = pz.cx - 1;
          const vx2 = pz.cx + 1;
          const hy1 = pz.cy - 1;
          const hy2 = pz.cy + 1;

          // Seal recessed square mini-plaza corners with 1/3-tile solid masonry
          const rNW = hasRoomAt(px1 - 0.5, py1 - 0.5);
          if (rNW) {
            const active = s.unlockedWings.includes(rNW.wingId) && Boolean(s.rooms[rNW.id]?.unlocked);
            pushPlazaWallNE(px1, vx1, py1, active ? 0.92 : 0.65, 2);
            pushPlazaWallNW(px1, py1, hy1, active ? 0.92 : 0.65, 2);
          }
          const rNE = hasRoomAt(px2 + 0.5, py1 - 0.5);
          if (rNE) {
            const active = s.unlockedWings.includes(rNE.wingId) && Boolean(s.rooms[rNE.id]?.unlocked);
            pushPlazaWallNE(vx2, px2, py1, active ? 0.92 : 0.65, 2);
            pushPlazaWallNW(px2, py1, hy1, active ? 1.0 : 0.7, -14);
          }
          const rSW = hasRoomAt(px1 - 0.5, py2 + 0.5);
          if (rSW) {
            const active = s.unlockedWings.includes(rSW.wingId) && Boolean(s.rooms[rSW.id]?.unlocked);
            pushPlazaWallNE(px1, vx1, py2, active ? 1.0 : 0.7, -14);
            pushPlazaWallNW(px1, hy2, py2, active ? 0.92 : 0.65, 2);
          }
          const rSE = hasRoomAt(px2 + 0.5, py2 + 0.5);
          if (rSE) {
            const active = s.unlockedWings.includes(rSE.wingId) && Boolean(s.rooms[rSE.id]?.unlocked);
            pushPlazaWallNE(vx2, px2, py2, active ? 1.0 : 0.7, -14);
            pushPlazaWallNW(px2, hy2, py2, active ? 1.0 : 0.7, -14);
          }

          // 8 Symmetric Corner Stone Pillars framing the square Crossroads Mini-Plaza
          if (pillarImg) {
            const eightPillars: Array<[number, number]> = [
              [vx1, py1],
              [vx2, py1],
              [vx1, py2],
              [vx2, py2],
              [px1, hy1],
              [px1, hy2],
              [px2, hy1],
              [px2, hy2],
            ];
            for (const [pgx, pgy] of eightPillars) {
              const cxP = pgx - W / 2;
              const cyP = pgy - W / 2;
              const pt = gridToIso(cxP, cyP);
              if (!isIsoVisible(pt.x, pt.y, 100)) continue;
              drawables.push({
                depth: computePainterDepth(cxP, cyP, 18),
                isWall: true,
                isoBox: {
                  minX: cxP + W / 2 + 0.02,
                  maxX: cxP + W / 2 + 0.06,
                  minY: cyP + W / 2 + 0.02,
                  maxY: cyP + W / 2 + 0.06,
                },
                draw: () => {
                  const pw = 42;
                  const ph = 90.6;
                  ctx.drawImage(pillarImg, pt.x - pw / 2, pt.y - 84.65, pw, ph);
                },
              });
            }
          }

          // Benches strictly tucked inside the recessed Mini-Plaza alcoves (ZERO benches in narrow corridors!)
          const isFoyerPlaza = Math.abs(pz.cx - 21.5) < 0.5 && Math.abs(pz.cy - 26.5) < 0.5;
          const ringPts: Array<{ gx: number; gy: number; kind: 'bench' | 'plant' }> = [
            { gx: pz.cx - 1.85, gy: pz.cy - 1.85, kind: 'plant' },
            { gx: pz.cx + 1.65, gy: pz.cy - 1.8, kind: 'bench' },
            ...(isFoyerPlaza ? [] : [{ gx: pz.cx - 1.65, gy: pz.cy + 1.8, kind: 'bench' as const }]),
            { gx: pz.cx + 1.85, gy: pz.cy + 1.85, kind: 'plant' },
          ];
          for (const rp of ringPts) {
            const img = rp.kind === 'bench' ? benchImg : plazaPlant;
            if (!img) continue;
            const pt = gridToIso(rp.gx, rp.gy);
            if (!isIsoVisible(pt.x, pt.y, 90)) continue;
            const w = rp.kind === 'bench' ? 50 : 36;
            const h = img.naturalWidth > 0 ? w * (img.naturalHeight / img.naturalWidth) : w;
            drawables.push({
              depth: computePainterDepth(rp.gx, rp.gy, 1),
              draw: () => {
                spriteAnimator.drawPropShadow(ctx, img, pt.x, pt.y + 8, w, h, sunDirX, shadowOpacity);
                ctx.drawImage(img, pt.x - w / 2, pt.y - h + 12, w, h);
              },
            });
          }
        }
      }

      // 2c. Purchased Arcane Relics centered grandly inside the 4 Crossroads Plazas (ZERO corridor blocking, ZERO cat Emoji!)
      for (const relic of ARCANE_RELICS) {
        if (!s.ownedRelics.includes(relic.id)) continue;
        const p = gridToIso(relic.gx, relic.gy);
        if (!isIsoVisible(p.x, p.y, 120)) continue;
        drawables.push({
          depth: computePainterDepth(relic.gx, relic.gy, 2),
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            const img = spriteAnimator.getPropImage(relic.propKey) ?? spriteAnimator.getArchImage(relic.propKey);
            if (img) {
              const w = relic.propKey === 'golden_statue' || relic.propKey === 'fountain' ? 88 : 74;
              const h = img.naturalWidth > 0 ? w * (img.naturalHeight / img.naturalWidth) : w;
              ctx.drawImage(img, -w / 2, -h + 16, w, h);
            }
            ctx.restore();
          },
        });
      }

      // 2e. Assigned Faculty Professors — ONLY in teaching & exam classrooms, aligned cleanly behind the classroom lectern!
      for (const room of ROOMS) {
        if (room.kind !== 'training' && room.kind !== 'exam') continue;
        if (!s.unlockedWings.includes(room.wingId) || !s.rooms[room.id]?.unlocked) continue;
        const facId = getAssignedFacultyForRoom(s, room.id);
        if (!facId) continue;
        const facDef = FACULTY_MAP[facId];
        // v2.9 Teacher stands squarely ON the wooden dais right behind the 180° lectern (Floor < Dais -22 < Teacher -6 < Podium +6!)
        const standGx = room.lectern.gx - 0.04;
        const standGy = room.lectern.gy - 0.16;
        const pos = gridToIso(standGx, standGy);
        if (!isIsoVisible(pos.x, pos.y, 80)) continue;
        const hasDais = Boolean(spriteAnimator.getArchImage('prop_podium_dais') ?? spriteAnimator.getPropImage('podium_dais'));
        drawables.push({
          depth: computePainterDepth(room.lectern.gx, room.lectern.gy, -6),
          isoBox: {
            minX: standGx - 0.2,
            maxX: standGx + 0.2,
            minY: room.lectern.gy - 0.38,
            maxY: room.lectern.gy - 0.04,
            minZ: hasDais ? 0.35 : 0,
            maxZ: hasDais ? 1.55 : 1.2,
          },
          draw: () => {
            ctx.save();
            ctx.translate(pos.x, pos.y - (hasDais ? 7 : 0));
            spriteAnimator.drawFaculty(
              ctx,
              facId,
              nowSec,
              facDef.accent,
              facDef.robeColor,
              facDef.hairColor,
              facDef.icon
            );
            ctx.restore();
          },
        });
      }

      // 2f. 8-Direction Animated Gemini Cat Students
      for (const st of studentsRef.current) {
        const pos = gridToIso(st.gx, st.gy);
        if (!isIsoVisible(pos.x, pos.y, 80)) continue;
        const variant = CAT_VARIANT_MAP[st.variantId] ?? CAT_VARIANT_MAP.starlight;
        drawables.push({
          depth: computePainterDepth(st.gx, st.gy, 8),
          isoBox: { minX: st.gx - 0.18, maxX: st.gx + 0.18, minY: st.gy - 0.18, maxY: st.gy + 0.18 },
          draw: () => {
            const waitSec = st.stage === 'queuing' ? (st.waitSec || 0) : 0;
            const impatientJitterX = waitSec >= 5 ? Math.sin(nowSec * 18 + st.id) * 1.4 : 0;
            const impatientHopY = waitSec >= 5 ? Math.abs(Math.sin(nowSec * 9 + st.id)) * 2.2 : 0;

            ctx.save();
            ctx.translate(pos.x + impatientJitterX, pos.y - impatientHopY);

            const isUnifiedDeskSeated = seatedAtUnifiedDeskIds.has(st.id);
            const isMovingNow =
              st.stage === 'walking' ||
              st.stage === 'leaving' ||
              (st.stage === 'queuing' && st.waitSec === 0);
            const stRoomDef = ROOM_MAP[st.roomId];
            const shadowAction = isMovingNow
              ? 'walk'
              : st.stage === 'queuing' || stRoomDef.kind === 'admissions' || st.diningPhase === 'ordering'
                ? 'idle'
                : st.stage === 'deploying'
                  ? 'celebrate'
                  : 'idle';

            if (!isUnifiedDeskSeated) {
              // v4.1 Real Gemini Blurred Silhouette Soft Shadow matching ears, twin-tails, skirt & legs!
              spriteAnimator.drawStudentShadow(
                ctx,
                st.variantId,
                st.dir,
                st.walkCycle,
                isMovingNow,
                shadowAction,
                44,
                sunDirX,
                shadowOpacity + 0.04
              );
            }

            if (st.stage === 'training' || st.stage === 'examining' || st.stage === 'deploying') {
              ctx.strokeStyle = st.petBoostSec > 0 ? '#FB7299' : variant.palette[0];
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(0, 3, 16 + Math.sin(nowSec * 6) * 2, 8, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            if (isUnifiedDeskSeated) {
              // Body already drawn seamlessly inside v4.0 unified desk_seated_<variant> sprite!
            } else if (st.wakeFlashSec && st.wakeFlashSec > 0) {
              // Col 3: Startled wake-up jump!
              spriteAnimator.drawStudentAction(ctx, st.variantId, 3, 46);
            } else if (st.isSleeping) {
              // Col 2: Slacking / sleeping on desk!
              spriteAnimator.drawStudentAction(ctx, st.variantId, 2, 46);
            } else if (
              !isMovingNow &&
              st.stage === 'resting' &&
              ((st.roomId === 'lounge' && st.diningPhase === 'eating') || Boolean(st.benchId))
            ) {
              // Col 1: Seated eating Starlight Ramen on Dining Hall bench!
              spriteAnimator.drawStudentAction(ctx, st.variantId, 1, 46);
            } else if (!isMovingNow && (st.stage === 'training' || st.stage === 'examining') && stRoomDef.kind !== 'admissions') {
              // Col 0: Seated studying cleanly at desk (ZERO stuck walking legs!)
              spriteAnimator.drawStudentAction(ctx, st.variantId, 0, 46);
            } else {
              const action = isMovingNow
                ? 'walk'
                : st.stage === 'queuing' || stRoomDef.kind === 'admissions' || st.diningPhase === 'ordering'
                  ? 'idle'
                  : st.stage === 'deploying'
                    ? 'celebrate'
                    : 'idle';
              spriteAnimator.drawStudent(
                ctx,
                st.variantId,
                st.dir,
                st.walkCycle,
                isMovingNow,
                action,
                44
              );
            }

            // v2.9 Slow Impatient Queue Bubble (7s grace period -> sweat 💦 at 35% (~27s) -> angry 💢 at 70% (~47s)!)
            const qImpatiencePct =
              st.stage === 'queuing'
                ? Math.min(100, Math.round((Math.max(0, waitSec - 7) / 58) * 100))
                : 0;
            if (st.stage === 'queuing' && qImpatiencePct >= 35) {
              const pulse = 1 + Math.sin(nowSec * 8) * 0.14;
              ctx.save();
              ctx.translate(0, -48);
              ctx.scale(pulse, pulse);
              ctx.fillStyle = qImpatiencePct >= 70 ? 'rgba(220, 38, 38, 0.94)' : 'rgba(15, 23, 42, 0.9)';
              ctx.beginPath();
              ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = qImpatiencePct >= 70 ? '#FDE047' : '#38BDF8';
              ctx.lineWidth = 1.8;
              ctx.stroke();
              ctx.font = '12px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(qImpatiencePct >= 70 ? '💢' : '💦', 0, 0.5);
              ctx.restore();
            }

            if (st.hasWizardHat) {
              ctx.font = '15px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('🎓', 0, -44);
            }

            // High-Contrast Circular Progress Ring (always legible for ALL 6 cat variants + Dining Hall ordering!)
            if (
              st.stage === 'training' ||
              st.stage === 'examining' ||
              st.stage === 'resting' ||
              st.stage === 'deploying'
            ) {
              const isOrdering = st.stage === 'resting' && st.roomId === 'lounge' && st.diningPhase === 'ordering';
              const ringProgress = Math.max(0.04, Math.min(1, isOrdering ? (st.orderProgress || 0) : st.progress));
              ctx.save();
              ctx.translate(0, -49);
              // Dark high-contrast backing disc + outer crisp white/gold rim
              ctx.fillStyle = 'rgba(10, 14, 26, 0.88)';
              ctx.beginPath();
              ctx.arc(0, 0, 9, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
              ctx.lineWidth = 1.2;
              ctx.stroke();
              // Bright luminous progress arc (warm amber during Dining stall ordering!)
              ctx.strokeStyle = isOrdering
                ? '#F59E0B'
                : st.stage === 'examining'
                  ? '#4ADE80'
                  : st.stage === 'deploying' || st.stage === 'resting'
                    ? '#38BDF8'
                    : '#FFE066';
              ctx.lineWidth = 3.2;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(0, 0, 6.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringProgress);
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
          },
        });
      }

      // Execute Exact Isometric Wall-Plane Topological Depth Sort (ZERO wall-entity clipping!)
      const sortedDrawables = sortIsometricDrawables(drawables);
      for (const d of sortedDrawables) d.draw();

      // 3. DIMMED UNLIT ROOMS SHADOW OVERLAY (rgba(6, 8, 18, 0.72) — real darkened castle halls, NO solid black squares!)
      // + STRICT LINEAR NEXT-WING ROYAL CHARTER PLAQUE!
      const nextLockedWing = CAMPUS_WINGS.find((w) => !s.unlockedWings.includes(w.id)) ?? null;
      for (const wing of CAMPUS_WINGS) {
        if (s.unlockedWings.includes(wing.id)) continue;
        const p0 = gridToIso(wing.rect.x1 - 0.5, wing.rect.y1 - 0.5);
        const p1 = gridToIso(wing.rect.x2 + 0.5, wing.rect.y1 - 0.5);
        const p2 = gridToIso(wing.rect.x2 + 0.5, wing.rect.y2 + 0.5);
        const p3 = gridToIso(wing.rect.x1 - 0.5, wing.rect.y2 + 0.5);

        // Translucent unlit shadow veil so players see the real darkened stone halls awaiting lanterns!
        ctx.save();
        ctx.fillStyle = 'rgba(6, 8, 18, 0.72)';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();

        if (nextLockedWing && wing.id === nextLockedWing.id) {
          const canAfford = s.gold >= wing.unlockCostGold && s.reputation >= wing.reqReputation;
          const pulse = canAfford ? 0.85 + 0.15 * Math.sin(nowSec * 4) : 1;
          ctx.strokeStyle = canAfford ? `rgba(253, 224, 71, ${pulse.toFixed(2)})` : 'rgba(245, 197, 81, 0.35)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3b. Dimmed shadow overlay for locked independent Front Courtyard rooms (Benchmark Exam Hall & Production Portal)
      for (const indRoom of ROOMS) {
        if (!s.unlockedWings.includes(indRoom.wingId) || s.rooms[indRoom.id]?.unlocked) continue;
        const p0 = gridToIso(indRoom.rect.x1 - 0.5, indRoom.rect.y1 - 0.5);
        const p1 = gridToIso(indRoom.rect.x2 + 0.5, indRoom.rect.y1 - 0.5);
        const p2 = gridToIso(indRoom.rect.x2 + 0.5, indRoom.rect.y2 + 0.5);
        const p3 = gridToIso(indRoom.rect.x1 - 0.5, indRoom.rect.y2 + 0.5);
        ctx.save();
        ctx.fillStyle = 'rgba(6, 8, 18, 0.68)';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Clean Campus World (NO permanent floating room name pills! Only tiny locked badge or red '!' congestion alert)
      for (const room of ROOMS) {
        if (!s.unlockedWings.includes(room.wingId)) continue;
        const prog = s.rooms[room.id];
        const midGx = (room.rect.x1 + room.rect.x2) / 2;
        const midGy = (room.rect.y1 + room.rect.y2) / 2;
        const pos = gridToIso(midGx, midGy);
        if (!isIsoVisible(pos.x, pos.y, 120)) continue;

        if (!prog?.unlocked) {
          ctx.save();
          ctx.translate(pos.x, pos.y - 26);
          ctx.fillStyle = 'rgba(18, 13, 44, 0.9)';
          ctx.beginPath();
          ctx.roundRect(-42, -13, 84, 26, 13);
          ctx.fill();
          ctx.strokeStyle = '#F5C551';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.font = '800 11px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = '#FDE047';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`🔒 ${formatNumber(room.unlockCostGold)}G`, 0, 0);
          ctx.restore();
        } else if (isRoomCongested(room)) {
          const bounceY = Math.abs(Math.sin(nowSec * 5.5 + midGx)) * 5.5;
          ctx.save();
          ctx.translate(pos.x, pos.y - 46 - bounceY);
          // Cute pointer tail beneath red bubble
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.moveTo(-5, 9);
          ctx.lineTo(5, 9);
          ctx.lineTo(0, 16);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '900 15px sans-serif';
          ctx.fillText('!', 0, 1);
          ctx.restore();
        }
      }

      // 5. Rich Multi-Layered VFX Particles (4-Point Stars, Expanding Smoke Puffs, Electric Bolts, Rune Rings & Confetti!)
      for (const pt of particlesRef.current) {
        const t = pt.age / pt.maxAge;
        const alpha = Math.max(0, 1 - t);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.kind === 'pillar') {
          const grad = ctx.createLinearGradient(pt.x, pt.y + 10, pt.x, pt.y - 140);
          grad.addColorStop(0, 'rgba(253, 224, 71, 0.82)');
          grad.addColorStop(0.5, 'rgba(244, 114, 182, 0.45)');
          grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(pt.x - 16, pt.y - 140, 32, 150);
        } else if (pt.kind === 'star4') {
          // Sharp 4-pointed arcane starlight sparkle!
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot ?? 0);
          const r = pt.size * (1 - t * 0.35);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const ang = (Math.PI / 4) * k;
            const rad = k % 2 === 0 ? r : r * 0.28;
            if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
        } else if (pt.kind === 'smoke') {
          // Expanding dark-violet/charcoal alchemical smoke puff!
          const radius = pt.size * (1 + t * 1.45);
          const grad = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, radius);
          grad.addColorStop(0, 'rgba(88, 28, 135, 0.75)');
          grad.addColorStop(0.6, 'rgba(51, 41, 78, 0.52)');
          grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'bolt') {
          // Jagged crimson-gold electric spark line!
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot ?? 0);
          ctx.strokeStyle = t < 0.45 ? '#FDE047' : '#FB7185';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(-pt.size * 0.5, 0);
          ctx.lineTo(-pt.size * 0.12, -3.5);
          ctx.lineTo(pt.size * 0.15, 3.5);
          ctx.lineTo(pt.size * 0.55, 0);
          ctx.stroke();
        } else if (pt.kind === 'ring') {
          // Rising arcane rune ring!
          const rx = pt.size * (1 + t * 1.2);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, rx, rx * 0.48, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pt.kind === 'confetti') {
          // Fluttering graduation ribbon confetti!
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot ?? 0);
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.6, -pt.size * 0.25, pt.size * 1.2, pt.size * 0.5);
        } else if (pt.kind === 'heart') {
          ctx.font = '14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('💖', pt.x, pt.y);
        } else if (pt.kind === 'zzz') {
          ctx.font = '12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('💤', pt.x, pt.y);
        } else if (pt.kind === 'cloud') {
          ctx.font = '13px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('☁️', pt.x, pt.y);
        } else if (pt.kind === 'coin') {
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(pt.x, pt.y, pt.size * 0.75, pt.size, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const pop of popupsRef.current) {
        const pos = gridToIso(pop.gx, pop.gy);
        const alpha = Math.max(0, 1 - pop.age / 1.9);
        const rise = pop.age * 34;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 13.5px "Fredoka", "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3.5;
        ctx.strokeText(pop.text, pos.x, pos.y - 38 - rise);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pos.x, pos.y - 38 - rise);
        ctx.restore();
      }

      // 4b. v3.0 BETA DEBUG VISUAL OVERLAYS (zero overhead when all OFF!)
      const dbg = debugOverlaysRef.current;
      if (dbg && (dbg.collisionGrid || dbg.wallEdges || dbg.livePaths || dbg.bakedChunks)) {
        if (dbg.collisionGrid) {
          const doorSet = new Set<string>();
          for (const r of ROOMS) {
            doorSet.add(`${r.door.gx},${r.door.gy}`);
            if (isDoubleDoorRoom(r.id)) doorSet.add(`${r.door.gx + 1},${r.door.gy}`);
          }
          ctx.save();
          for (let gy = 0; gy < GRID_H; gy++) {
            for (let gx = 0; gx < GRID_W; gx++) {
              const pt = gridToIso(gx, gy);
              if (!isIsoVisible(pt.x, pt.y, 40)) continue;
              const isDoor = doorSet.has(`${gx},${gy}`);
              const walk = isWalkableTile(gx, gy);
              ctx.fillStyle = isDoor
                ? 'rgba(250, 204, 21, 0.58)'
                : walk
                  ? 'rgba(34, 197, 94, 0.22)'
                  : 'rgba(239, 68, 68, 0.24)';
              ctx.beginPath();
              ctx.moveTo(pt.x, pt.y - TILE_H / 2);
              ctx.lineTo(pt.x + TILE_W / 2, pt.y);
              ctx.lineTo(pt.x, pt.y + TILE_H / 2);
              ctx.lineTo(pt.x - TILE_W / 2, pt.y);
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.restore();
        }
        if (dbg.wallEdges) {
          ctx.save();
          ctx.lineCap = 'round';
          for (const r of ROOMS) {
            const p0 = gridToIso(r.rect.x1 - 0.5, r.rect.y1 - 0.5);
            const p1 = gridToIso(r.rect.x2 + 0.5, r.rect.y1 - 0.5);
            const p2 = gridToIso(r.rect.x2 + 0.5, r.rect.y2 + 0.5);
            const p3 = gridToIso(r.rect.x1 - 0.5, r.rect.y2 + 0.5);
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            if (r.kind !== 'admissions') ctx.lineTo(p3.x, p3.y);
            else ctx.moveTo(p3.x, p3.y);
            ctx.lineTo(p0.x, p0.y);
            ctx.stroke();

            const dSpan = isDoubleDoorRoom(r.id) ? 2 : 1;
            const dY = r.door.gy > r.rect.y2 ? r.rect.y2 + 0.5 : r.rect.y1 - 0.5;
            const da = gridToIso(r.door.gx - 0.5, dY);
            const db = gridToIso(r.door.gx - 0.5 + dSpan, dY);
            ctx.strokeStyle = '#22C55E';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(da.x, da.y);
            ctx.lineTo(db.x, db.y);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (dbg.livePaths) {
          ctx.save();
          for (const st of studentsRef.current) {
            if (!st.path || st.path.length === 0) continue;
            const startP = gridToIso(st.gx, st.gy);
            ctx.strokeStyle = st.benchId ? '#34D399' : st.isAngryWalkout ? '#FB7185' : '#38BDF8';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(startP.x, startP.y);
            for (const wp of st.path) {
              const wIso = gridToIso(wp.gx, wp.gy);
              ctx.lineTo(wIso.x, wIso.y);
            }
            ctx.stroke();
            for (const wp of st.path) {
              const wIso = gridToIso(wp.gx, wp.gy);
              ctx.fillStyle = '#FDE047';
              ctx.beginPath();
              ctx.arc(wIso.x, wIso.y, 2.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
        if (dbg.bakedChunks) {
          ctx.save();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.5 / Math.max(0.3, cam.zoom);
          ctx.setLineDash([12 / Math.max(0.3, cam.zoom), 8 / Math.max(0.3, cam.zoom)]);
          ctx.font = `900 ${Math.round(16 / Math.max(0.35, cam.zoom))}px monospace`;
          ctx.fillStyle = '#38BDF8';
          for (const ch of cachedChunks) {
            const x0 = ch.cx * CHUNK_SIZE;
            const y0 = ch.cy * CHUNK_SIZE;
            if (x0 + CHUNK_SIZE < viewMinX || x0 > viewMaxX || y0 + CHUNK_SIZE < viewMinY || y0 > viewMaxY) {
              continue;
            }
            ctx.strokeRect(x0, y0, CHUNK_SIZE, CHUNK_SIZE);
            ctx.fillText(`CHUNK (${ch.cx},${ch.cy})`, x0 + 18, y0 + 32);
          }
          ctx.restore();
        }
      }

      ctx.restore();

      // 5. v3.1.1 SILKY SMOOTH EXPONENTIAL DAY/NIGHT POST-PROCESSING COLOR GRADING & VIGNETTE (<0.2ms, 60 FPS!)
      if (visLight.dawnAlpha > 0.005 || visLight.duskAlpha > 0.005 || visLight.nightAlpha > 0.005 || visLight.vignetteAlpha > 0.005) {
        ctx.save();
        if (visLight.dawnAlpha > 0.005) {
          ctx.fillStyle = `rgba(255, 168, 128, ${visLight.dawnAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        if (visLight.duskAlpha > 0.005) {
          ctx.fillStyle = `rgba(255, 128, 58, ${visLight.duskAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        if (visLight.nightAlpha > 0.005) {
          ctx.fillStyle = `rgba(12, 20, 62, ${visLight.nightAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
        if (visLight.vignetteAlpha > 0.005) {
          const vigR = Math.round(58 + (5 - 58) * visLight.vignetteNightMix);
          const vigG = Math.round(18 + (8 - 18) * visLight.vignetteNightMix);
          const vigB = Math.round(66 + (28 - 66) * visLight.vignetteNightMix);
          const vig = ctx.createRadialGradient(
            width * 0.5,
            height * 0.48,
            Math.min(width, height) * 0.24,
            width * 0.5,
            height * 0.5,
            Math.max(width, height) * 0.76
          );
          vig.addColorStop(0, 'rgba(10, 14, 42, 0)');
          vig.addColorStop(1, `rgba(${vigR}, ${vigG}, ${vigB}, ${visLight.vignetteAlpha.toFixed(3)})`);
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
      }

      // 5b. v3.1.1 CONTINUOUS SMOOTH ADDITIVE DYNAMIC POINT LIGHTS ON TOP OF DUSK/NIGHT GRADING (<0.2ms, Hogwarts Starlit Glow!)
      const lightBoost = visLight.lightBoost;
      if (lightBoost > 0.01 && WARM_GLOW_SPRITE && STAR_GLOW_SPRITE) {
        const flicker = 0.94 + Math.sin(nowSec * 3.2) * 0.06;
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-cam.worldX, -cam.worldY);
        ctx.globalCompositeOperation = 'lighter';

        const drawGlow = (
          gx: number,
          gy: number,
          radius: number,
          kind: 'warm' | 'star',
          alphaMul = 1,
          offsetY = 0
        ) => {
          const gp = gridToIso(gx, gy);
          const cy = gp.y + offsetY;
          if (!isIsoVisible(gp.x, cy, radius + 40)) return;
          const spr = kind === 'warm' ? WARM_GLOW_SPRITE : STAR_GLOW_SPRITE;
          ctx.globalAlpha = Math.min(1, lightBoost * alphaMul * flicker);
          ctx.drawImage(spr, gp.x - radius, cy - radius * 0.85, radius * 2, radius * 1.7);
        };

        // Outdoor Forest Lamps (aligned directly on wrought-iron lantern top!)
        for (const dec of OUTDOOR_FOREST) {
          if (dec.kind === 'lamp') drawGlow(dec.gx, dec.gy, 50, 'warm', 0.88, -44);
        }
        // Grand Entrance Foyer Arch, Golden Statue & Floating Crystal Obelisk (pixel-aligned to actual glowing fixtures!)
        drawGlow(14, 26.5, 78, 'warm', 0.88, -46);
        drawGlow(17.6, 23.2, 54, 'warm', 0.72, -48);
        drawGlow(17.6, 29.8, 58, 'star', 0.98, -66);
        // Crossroads Plazas & Starlight Fountain (aligned strictly to fountain basin + spire core!)
        for (const pz of CROSSROADS_PLAZAS) {
          drawGlow(pz.cx, pz.cy, 66, 'star', 0.78, -16);
          drawGlow(pz.cx, pz.cy, 36, 'warm', 0.65, -48);
        }
        // Dining Hall Stalls (warm hearth firelight) & Active Classrooms / Portals
        for (const room of ROOMS) {
          if (!s.unlockedWings.includes(room.wingId) || !s.rooms[room.id]?.unlocked) continue;
          const rcx = (room.rect.x1 + room.rect.x2) / 2;
          const rcy = (room.rect.y1 + room.rect.y2) / 2;
          if (room.id === 'lounge') {
            for (const stl of DINING_STALL_SLOTS.slice(0, getDiningStallCount(s))) {
              drawGlow(stl.gx, stl.gy, 58, 'warm', 0.55, -24);
            }
            drawGlow(35, 32, 76, 'warm', 0.45, -12);
          } else if (room.kind === 'admissions') {
            // Admissions Hall Corner Standing Magic Lamps (lifted -48px onto lantern shade, ZERO glow on wooden desk!)
            drawGlow(room.rect.x1 + 0.25, room.rect.y1 + 0.35, 54, 'warm', 0.92, -48);
            drawGlow(room.rect.x2 - 0.25, room.rect.y1 + 0.35, 54, 'warm', 0.92, -48);
            drawGlow(rcx, rcy, 88, 'warm', 0.42, -16);
          } else if (room.kind === 'production') {
            drawGlow(rcx, rcy, 120, 'star', 1.0, -28);
          } else {
            drawGlow(rcx, rcy, 102, 'warm', 0.58, -16);
          }
        }
        ctx.restore();
      }

      // 6. SCREEN-SPACE FIXED-SIZE ROYAL CHARTER UNLOCK PLAQUE (NEVER scales huge at 3.2x zoom or tiny at 0.22x!)
      if (nextLockedWing) {
        const mid = gridToIso(
          (nextLockedWing.rect.x1 + nextLockedWing.rect.x2) / 2,
          (nextLockedWing.rect.y1 + nextLockedWing.rect.y2) / 2
        );
        const sx = (mid.x - cam.worldX) * cam.zoom + width / 2;
        const sy = (mid.y - cam.worldY) * cam.zoom + height / 2;
        if (sx >= -160 && sx <= width + 160 && sy >= -80 && sy <= height + 80) {
          const canAfford =
            s.gold >= nextLockedWing.unlockCostGold && s.reputation >= nextLockedWing.reqReputation;
          const pw = 264;
          const ph = 108;
          const px = sx - pw / 2;
          const py = sy - ph / 2;

          ctx.save();
          ctx.fillStyle = 'rgba(24, 16, 56, 0.96)';
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, 16);
          ctx.fill();
          ctx.strokeStyle = '#F5C551';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.42)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.roundRect(px + 5, py + 5, pw - 10, ph - 10, 12);
          ctx.stroke();

          // Crown Crest
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(sx, py, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.font = '14px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('👑', sx, py);

          ctx.font = '900 13px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = '#FEF08A';
          ctx.fillText(
            `${nextLockedWing.icon} ${pickText(nextLockedWing.name, localeRef.current)}`,
            sx,
            py + 28
          );

          ctx.font = '600 10.5px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = '#CBD5E1';
          const descFull = pickText(nextLockedWing.description, localeRef.current);
          ctx.fillText(descFull.length > 23 ? `${descFull.slice(0, 22)}…` : descFull, sx, py + 47);

          const btnW = 204;
          const btnH = 28;
          const bx = sx - btnW / 2;
          const by = py + 66;
          const btnGrad = ctx.createLinearGradient(bx, by, bx, by + btnH);
          if (canAfford) {
            btnGrad.addColorStop(0, '#FDE047');
            btnGrad.addColorStop(1, '#D97706');
          } else {
            btnGrad.addColorStop(0, '#334155');
            btnGrad.addColorStop(1, '#1E293B');
          }
          ctx.fillStyle = btnGrad;
          ctx.beginPath();
          ctx.roundRect(bx, by, btnW, btnH, 9);
          ctx.fill();
          ctx.strokeStyle = canAfford ? '#FEF08A' : 'rgba(148,163,184,0.45)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          ctx.font = '900 11.5px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = canAfford ? '#1E1B4B' : '#FDE047';
          ctx.fillText(
            `🔓 ${formatNumber(nextLockedWing.unlockCostGold)} G · ⭐${s.reputation}/${nextLockedWing.reqReputation}`,
            sx,
            by + btnH / 2
          );
          ctx.restore();
        }
      }

      // 6b. INDEPENDENT FRONT COURTYARD UNLOCK PLAQUES (Benchmark Exam Hall & Production Portal — unlockable anytime!)
      for (const indRoom of ROOMS) {
        if (!s.unlockedWings.includes(indRoom.wingId) || s.rooms[indRoom.id]?.unlocked) continue;
        const mid = gridToIso(
          (indRoom.rect.x1 + indRoom.rect.x2) / 2,
          (indRoom.rect.y1 + indRoom.rect.y2) / 2
        );
        const sx = (mid.x - cam.worldX) * cam.zoom + width / 2;
        const sy = (mid.y - cam.worldY) * cam.zoom + height / 2;
        if (sx < -150 || sx > width + 150 || sy < -80 || sy > height + 80) continue;

        const canAfford = s.gold >= indRoom.unlockCostGold;
        const pw = 228;
        const ph = 86;
        const px = sx - pw / 2;
        const py = sy - ph / 2;

        ctx.save();
        ctx.fillStyle = 'rgba(24, 16, 56, 0.94)';
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 14);
        ctx.fill();
        ctx.strokeStyle = canAfford ? '#FDE047' : 'rgba(245, 197, 81, 0.72)';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        ctx.font = '900 12.5px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.fillStyle = '#FEF08A';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${indRoom.icon} ${pickText(indRoom.name, localeRef.current)}`, sx, py + 25);

        const btnW = 172;
        const btnH = 26;
        const bx = sx - btnW / 2;
        const by = py + 46;
        ctx.fillStyle = canAfford ? '#F59E0B' : '#1E293B';
        ctx.beginPath();
        ctx.roundRect(bx, by, btnW, btnH, 8);
        ctx.fill();
        ctx.strokeStyle = canAfford ? '#FEF08A' : 'rgba(148,163,184,0.45)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.font = '900 11px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.fillStyle = canAfford ? '#1E1B4B' : '#FDE047';
        ctx.fillText(`🔓 ${formatNumber(indRoom.unlockCostGold)} G`, sx, by + btnH / 2);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      unsubTile();
      window.removeEventListener('resize', resize);
    };
  }, []);

  const screenToWorld = (sx: number, sy: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const cam = camRef.current;
    return {
      wx: (sx - rect.width / 2) / cam.zoom + cam.worldX,
      wy: (sy - rect.height / 2) / cam.zoom + cam.worldY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    camRef.current.dragging = true;
    camRef.current.moved = false;
    camRef.current.lastX = e.clientX;
    camRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!camRef.current.dragging) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const { wx, wy } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const { gx, gy } = isoToGrid(wx, wy);
      const s = saveRef.current;
      const hovered = ROOMS.find(
        (r) =>
          s.unlockedWings.includes(r.wingId) &&
          gx >= r.rect.x1 - 0.5 &&
          gx <= r.rect.x2 + 0.5 &&
          gy >= r.rect.y1 - 0.5 &&
          gy <= r.rect.y2 + 0.5
      );
      hoveredRoomRef.current = hovered?.id ?? null;
      return;
    }
    const dx = e.clientX - camRef.current.lastX;
    const dy = e.clientY - camRef.current.lastY;
    if (Math.hypot(dx, dy) > 4) {
      camRef.current.moved = true;
      if (followIdRef.current != null && stopFollowCbRef.current) {
        stopFollowCbRef.current();
      }
    }
    camRef.current.worldX -= dx / camRef.current.zoom;
    camRef.current.worldY -= dy / camRef.current.zoom;
    camRef.current.lastX = e.clientX;
    camRef.current.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = camRef.current.moved;
    camRef.current.dragging = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { wx: worldX, wy: worldY } = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const { gx, gy } = isoToGrid(worldX, worldY);
    const s = saveRef.current;

    // 1. Collectibles
    for (let i = 0; i < orbsRef.current.length; i++) {
      const orb = orbsRef.current[i];
      const p = gridToIso(orb.gx, orb.gy);
      if (Math.hypot(worldX - p.x, worldY - (p.y - 16)) <= 28) {
        orbsRef.current.splice(i, 1);
        spawnBurst(orb.gx, orb.gy, 'coin', '#FDE047', 12);
        const label =
          orb.rewardGems > 0
            ? `✨ +${formatNumber(orb.rewardGold)}G +${orb.rewardGems}💎`
            : `🐟 +${formatNumber(orb.rewardGold)}G`;
        popupsRef.current.push({
          id: nextIdRef.current++,
          gx: orb.gx,
          gy: orb.gy - 0.5,
          text: label,
          color: '#FDE047',
          age: 0,
        });
        orbCbRef.current(orb.rewardGold, orb.rewardGems, label);
        return;
      }
    }

    // 2. Courtyard Starlight Fountain
    if (s.ownedRelics.includes('starlight_fountain')) {
      const fp = gridToIso(25, 26);
      if (Math.hypot(worldX - fp.x, worldY - (fp.y - 22)) <= 36) {
        const bonus = Math.max(10, Math.round(15 * s.headmasterRank));
        spawnBurst(25, 26, 'coin', '#38BDF8', 10);
        orbCbRef.current(bonus, 0, `⛲ +${formatNumber(bonus)}G`);
        return;
      }
    }

    // 3. Students -> Manual Wake-Up if sleeping (instant !✨ +8G + speed boost!), otherwise open Detailed Character Inspector!
    for (const st of studentsRef.current) {
      const p = gridToIso(st.gx, st.gy);
      if (Math.hypot(worldX - p.x, worldY - (p.y - 18)) <= 28) {
        if (st.isSleeping) {
          st.isSleeping = false;
          st.sleepSec = 0;
          st.wakeFlashSec = 0.9;
          st.petBoostSec = 10;
          spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 10);
          popupsRef.current.push({
            id: nextIdRef.current++,
            gx: st.gx,
            gy: st.gy - 0.7,
            text: '! ✨ +8G',
            color: '#FDE047',
            age: 0,
          });
          trainCbRef.current(8);
          return;
        }
        const impatiencePct =
          st.stage === 'queuing'
            ? Math.min(100, Math.round((Math.max(0, (st.waitSec || 0) - 7) / 58) * 100))
            : 0;
        onInspectCharacter({
          kind: 'student',
          id: st.id,
          codeName: st.codeName,
          variantId: st.variantId,
          roomId: st.roomId,
          stage: st.stage,
          stamina: Math.round(st.stamina),
          iq: st.iq,
          impatiencePct,
          progress: st.progress,
          petBoosted: st.petBoostSec > 0,
          isSleeping: Boolean(st.isSleeping),
          diningPhase: st.diningPhase,
          hasWizardHat: Boolean(st.hasWizardHat),
          isAngryWalkout: Boolean(st.isAngryWalkout),
          benchId: st.benchId,
        });
        return;
      }
    }

    // 4. ONLY the NEXT sequential locked wing is clickable!
    const nextLockedWing = CAMPUS_WINGS.find((w) => !s.unlockedWings.includes(w.id));
    if (
      nextLockedWing &&
      gx >= nextLockedWing.rect.x1 - 0.5 &&
      gx <= nextLockedWing.rect.x2 + 0.5 &&
      gy >= nextLockedWing.rect.y1 - 0.5 &&
      gy <= nextLockedWing.rect.y2 + 0.5
    ) {
      onSelectLockedWing(nextLockedWing.id);
      return;
    }

    // 5. Unlocked Rooms -> Room Inspector
    const hitRoom = ROOMS.find(
      (r) =>
        s.unlockedWings.includes(r.wingId) &&
        gx >= r.rect.x1 - 0.6 &&
        gx <= r.rect.x2 + 0.6 &&
        gy >= r.rect.y1 - 0.6 &&
        gy <= r.rect.y2 + 0.6
    );
    if (hitRoom) {
      onSelectRoom(hitRoom.id);
    }
  };

  // Cursor-centered smooth wheel zoom (0.22x to 3.2x)!
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = camRef.current;

    const beforeX = (sx - rect.width / 2) / cam.zoom + cam.worldX;
    const beforeY = (sy - rect.height / 2) / cam.zoom + cam.worldY;
    const factor = e.deltaY > 0 ? 0.88 : 1.14;
    cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * factor));
    cam.worldX = beforeX - (sx - rect.width / 2) / cam.zoom;
    cam.worldY = beforeY - (sy - rect.height / 2) / cam.zoom;
  };

  return (
    <canvas
      ref={canvasRef}
      className="campus-canvas"
      data-testid="campus-canvas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
    />
  );
};
