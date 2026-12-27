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
import { findGridPath, vectorToDir8 } from '../engine/gridPathfinding';
import {
  formatNumber,
  getAssignedFacultyForRoom,
  getExamPassRate,
  getRelicBonuses,
  getRoomStats,
  isOverclockActive,
} from '../engine/simulation';
import { spriteAnimator } from '../engine/spriteAnimator';
import { pickText } from '../i18n';
import type {
  AcademySave,
  CatVariantId,
  CollectibleOrb,
  DaylightPhase,
  FloatingPopup,
  InspectedCharacter,
  Locale,
  RoomDef,
  RoomId,
  StudentAgent,
  VfxParticle,
  WingId,
} from '../types';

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
  selectedRoomId: RoomId | null;
  petPulse: { studentId: number; seq: number } | null;
  surgeSeq: number;
  resetSeq: number;
  zoomCmd: CameraZoomCommand | null;
  onSelectRoom: (id: RoomId) => void;
  onSelectLockedWing: (wingId: WingId) => void;
  onInspectCharacter: (char: InspectedCharacter) => void;
  onCollectOrb: (gold: number, gems: number, label: string) => void;
  onTrainingComplete: (gold: number) => void;
  onExamResult: (passed: boolean, gold: number) => void;
  onProductionDeploy: (variantId: CatVariantId, gold: number, earnedGem: boolean) => void;
  onSnackServed: (gold: number) => void;
  onCongestionChange?: (congestedIds: RoomId[]) => void;
}

const TILE_W = 56;
const TILE_H = 28;
const FOREST_PAD = 10;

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
  const isInsideCastle = (gx: number, gy: number) =>
    gx >= 1 && gx <= GRID_W - 2 && gy >= 1 && gy <= GRID_H - 2;

  for (let gy = -FOREST_PAD; gy <= GRID_H + FOREST_PAD; gy += 2) {
    for (let gx = -FOREST_PAD; gx <= GRID_W + FOREST_PAD; gx += 2) {
      if (isInsideCastle(gx, gy)) continue;
      // Pseudo-random deterministic scatter
      const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
      const nearBorder =
        gx >= -2 && gx <= GRID_W + 1 && gy >= -2 && gy <= GRID_H + 1;
      if (nearBorder) {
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

function drawIsoTile(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  fill: string,
  stroke?: string,
  tileKey?: string
) {
  const c = gridToIso(gx, gy);
  const img = tileKey ? spriteAnimator.getTileImage(tileKey) : null;
  if (img) {
    ctx.drawImage(img, c.x - TILE_W / 2, c.y - TILE_H / 2, TILE_W, TILE_H);
    if (stroke) {
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - TILE_H / 2);
      ctx.lineTo(c.x + TILE_W / 2, c.y);
      ctx.lineTo(c.x, c.y + TILE_H / 2);
      ctx.lineTo(c.x - TILE_W / 2, c.y);
      ctx.closePath();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
    return;
  }

  ctx.beginPath();
  ctx.moveTo(c.x, c.y - TILE_H / 2);
  ctx.lineTo(c.x + TILE_W / 2, c.y);
  ctx.lineTo(c.x, c.y + TILE_H / 2);
  ctx.lineTo(c.x - TILE_W / 2, c.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }
}

export const CampusCanvas: React.FC<CampusCanvasProps> = ({
  save,
  locale,
  daylight,
  selectedRoomId,
  petPulse,
  surgeSeq,
  resetSeq,
  zoomCmd,
  onSelectRoom,
  onSelectLockedWing,
  onInspectCharacter,
  onCollectOrb,
  onTrainingComplete,
  onExamResult,
  onProductionDeploy,
  onSnackServed,
  onCongestionChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef(save);
  const localeRef = useRef(locale);
  const daylightRef = useRef(daylight);
  const selectedRef = useRef(selectedRoomId);
  const hoveredRoomRef = useRef<RoomId | null>(null);
  const trainCbRef = useRef(onTrainingComplete);
  const examCbRef = useRef(onExamResult);
  const prodCbRef = useRef(onProductionDeploy);
  const snackCbRef = useRef(onSnackServed);
  const orbCbRef = useRef(onCollectOrb);
  const congestionCbRef = useRef(onCongestionChange);

  saveRef.current = save;
  localeRef.current = locale;
  daylightRef.current = daylight;
  selectedRef.current = selectedRoomId;
  trainCbRef.current = onTrainingComplete;
  examCbRef.current = onExamResult;
  prodCbRef.current = onProductionDeploy;
  snackCbRef.current = onSnackServed;
  orbCbRef.current = onCollectOrb;
  congestionCbRef.current = onCongestionChange;

  // Camera starts focused warmly on the Core Hall (gx=34, gy=26) with zoom = 0.92!
  const defaultFocusIso = gridToIso(34, 26);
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
      const f = gridToIso(34, 26);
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
    const f = gridToIso(34, 26);
    camRef.current.worldX = f.x;
    camRef.current.worldY = f.y;
    camRef.current.zoom = 0.92;
  }, [resetSeq]);

  useEffect(() => {
    if (!petPulse) return;
    const st = studentsRef.current.find((s) => s.id === petPulse.studentId);
    if (!st) return;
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
  }, [petPulse]);

  useEffect(() => {
    if (surgeSeq <= 0) return;
    for (const st of studentsRef.current.slice(0, 6)) {
      spawnBurst(st.gx, st.gy, 'coin', '#FDE047', 10);
      st.hasWizardHat = true;
    }
  }, [surgeSeq]);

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

    const routeStudentToRoom = (st: StudentAgent, roomId: RoomId, s: AcademySave) => {
      const room = ROOM_MAP[roomId];
      const stats = getRoomStats(s, roomId);
      const seatIdx = Math.floor(Math.random() * Math.max(1, stats.seats));
      const seat = room.seatSlots[seatIdx % room.seatSlots.length];
      // Stand/sit cleanly at front edge of desk (+0.38, +0.38) so depth sort ALWAYS puts student in front of desk!
      const standTarget = { gx: seat.gx + 0.35, gy: seat.gy + 0.35 };
      st.roomId = roomId;
      st.seatIndex = seatIdx;
      const gridPath = findGridPath({ gx: st.gx, gy: st.gy }, seat);
      if (gridPath.length > 0) {
        gridPath[gridPath.length - 1] = standTarget;
      } else {
        gridPath.push(standTarget);
      }
      st.path = gridPath;
      st.stage = 'walking';
      st.progress = 0;
      st.durationSec = stats.durationSec;
    };

    // Compute physical non-overlapping queue slot outside a room's door (0.85 tile spacing!)
    const getRoomQueueSlot = (room: RoomDef, queueIndex: number): { gx: number; gy: number; faceDir: StudentAgent['dir'] } => {
      const isSouthDoor = room.door.gy >= room.rect.y2;
      const outY = isSouthDoor ? room.door.gy + 0.85 : room.door.gy - 0.85;
      const rowOffset = Math.floor(queueIndex / 5);
      const colOffset = queueIndex % 5;
      return {
        gx: room.door.gx - 0.85 * colOffset,
        gy: outY + (isSouthDoor ? 0.65 * rowOffset : -0.65 * rowOffset),
        faceDir: isSouthDoor ? 'N' : 'S',
      };
    };

    // Seed 3 initial freshmen walking cleanly along the open Forest Boulevard -> Grand Entrance Foyer -> Admissions!
    if (studentsRef.current.length === 0) {
      const starters: CatVariantId[] = ['starlight', 'carbon', 'hydrogen'];
      starters.forEach((v, i) => {
        const startPt = { gx: 6 + i * 3.0, gy: 26 };
        const idNum = nextIdRef.current++;
        const st: StudentAgent = {
          id: idNum,
          codeName: `GM-${String(100 + idNum)}`,
          variantId: v,
          gx: startPt.gx,
          gy: startPt.gy,
          dir: 'E',
          walkCycle: i * 0.25,
          path: [],
          roomId: 'admissions',
          seatIndex: i % 2,
          stage: 'walking',
          completedCourses: 0,
          stamina: 95,
          iq: 110 + ((i * 9) % 35),
          petBoostSec: 0,
          progress: 0,
          durationSec: 5.5,
          waitSec: 0,
          hasWizardHat: false,
        };
        routeStudentToRoom(st, 'admissions', saveRef.current);
        studentsRef.current.push(st);
      });
    }

    if (orbsRef.current.length === 0) {
      orbsRef.current.push(
        { id: nextIdRef.current++, gx: 31, gy: 26, kind: 'mana_orb', rewardGold: 18, rewardGems: 1, age: 0 },
        { id: nextIdRef.current++, gx: 37, gy: 26, kind: 'dried_fish', rewardGold: 24, rewardGems: 0, age: 0 }
      );
    }

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      const sky = SKY_BACKDROPS[daylightRef.current];
      const relics = getRelicBonuses(s);
      const overclock = isOverclockActive(s) ? 1.5 : 1;

      // 1. Spawn new students walking in leisurely from the Forest Stone Boulevard -> Grand Entrance Foyer -> Admissions Hall!
      const admStats = getRoomStats(s, 'admissions');
      const spawnInterval = Math.max(2.6, admStats.durationSec * 0.65);
      spawnTimerRef.current += dt;
      const unlockedRoomsCount = Object.values(s.rooms).filter((r) => r.unlocked).length;
      const maxAgents = Math.min(36, 8 + unlockedRoomsCount * 2);

      if (spawnTimerRef.current >= spawnInterval && studentsRef.current.length < maxAgents) {
        spawnTimerRef.current = 0;
        const variants = s.unlockedVariants.length > 0 ? s.unlockedVariants : (['starlight'] as CatVariantId[]);
        const variantId = variants[Math.floor(Math.random() * variants.length)];
        const idNum = nextIdRef.current++;
        const st: StudentAgent = {
          id: idNum,
          codeName: `GM-${String(100 + idNum)}`,
          variantId,
          gx: 4.5,
          gy: 26,
          dir: 'E',
          walkCycle: 0,
          path: [],
          roomId: 'admissions',
          seatIndex: 0,
          stage: 'walking',
          completedCourses: 0,
          stamina: 100,
          iq: 105 + Math.floor(Math.random() * 55),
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
          spawnBurst(15.2, 24.8, 'heart', '#FB7299', 4);
        }
      }

      // 2. Spawn floating Mana Orbs / Wild Dried Fish along unlocked boulevard
      orbTimerRef.current += dt;
      if (orbTimerRef.current >= 11 && orbsRef.current.length < 4) {
        orbTimerRef.current = 0;
        const spots: Array<[number, number]> = [
          [26, 26], [31, 26], [36, 26], [42, 26], [34, 25],
        ];
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const isFish = Math.random() < 0.55;
        orbsRef.current.push({
          id: nextIdRef.current++,
          gx: spot[0],
          gy: spot[1],
          kind: isFish ? 'dried_fish' : 'mana_orb',
          rewardGold: Math.round((16 + s.headmasterRank * 14) * relics.tuitionMult),
          rewardGems: isFish ? 0 : 1,
          age: 0,
        });
      }
      for (const orb of orbsRef.current) orb.age += dt;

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
        } else if (st.stage === 'queuing') {
          queuedInRoom[st.roomId] = (queuedInRoom[st.roomId] || 0) + 1;
        }
      }

      const nextStudents: StudentAgent[] = [];
      for (const st of studentsRef.current) {
        if (st.petBoostSec > 0) st.petBoostSec = Math.max(0, st.petBoostSec - dt);
        const personalBoost = st.petBoostSec > 0 ? 1.8 : 1;

        if (st.stage === 'walking' || st.stage === 'leaving') {
          const wp = st.path[0];
          if (wp) {
            const dx = wp.gx - st.gx;
            const dy = wp.gy - st.gy;
            const dist = Math.hypot(dx, dy);
            // Cozy, readable leisurely walking pace (~1.45 tiles/sec)
            const speed = 1.45 * relics.speedMult * overclock * personalBoost;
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

          const room = ROOM_MAP[st.roomId];
          const cap = getRoomStats(s, st.roomId).seats;
          const currentActive = activeInRoom[st.roomId] || 0;
          if (currentActive < cap) {
            activeInRoom[st.roomId] = currentActive + 1;
            st.progress = 0;
            st.waitSec = 0;
            st.queueSlotIndex = undefined;
            st.durationSec = getRoomStats(s, st.roomId).durationSec;
            if (room.kind === 'exam') st.stage = 'examining';
            else if (room.kind === 'lounge') st.stage = 'resting';
            else if (room.kind === 'production') st.stage = 'deploying';
            else st.stage = 'training';
          } else {
            // Assign to physical non-overlapping queue slot outside the room's doorway!
            const qIdx = queuedInRoom[st.roomId] || 0;
            queuedInRoom[st.roomId] = qIdx + 1;
            st.stage = 'queuing';
            st.waitSec = 0;
            st.queueSlotIndex = qIdx;
          }
          nextStudents.push(st);
          continue;
        }

        if (st.stage === 'queuing') {
          const room = ROOM_MAP[st.roomId];
          const cap = getRoomStats(s, st.roomId).seats;
          const currentActive = activeInRoom[st.roomId] || 0;
          // Recompute ordered slot index so students step forward as front student enters!
          const qPeers = studentsRef.current.filter((o) => o.stage === 'queuing' && o.roomId === st.roomId);
          const mySlotIdx = Math.max(0, qPeers.findIndex((o) => o.id === st.id));
          st.queueSlotIndex = mySlotIdx;
          const slot = getRoomQueueSlot(room, mySlotIdx);

          if (currentActive < cap && mySlotIdx === 0) {
            // Front of line enters the room!
            activeInRoom[st.roomId] = currentActive + 1;
            st.waitSec = 0;
            st.queueSlotIndex = undefined;
            routeStudentToRoom(st, st.roomId, s);
            nextStudents.push(st);
            continue;
          }

          // Smoothly walk toward physical queue slot (never overlapping!)
          const dx = slot.gx - st.gx;
          const dy = slot.gy - st.gy;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.08) {
            const qSpeed = 1.45 * personalBoost;
            st.dir = vectorToDir8(dx, dy);
            st.walkCycle += dt * personalBoost;
            st.gx += (dx / dist) * Math.min(dist, qSpeed * dt);
            st.gy += (dy / dist) * Math.min(dist, qSpeed * dt);
          } else {
            st.gx = slot.gx;
            st.gy = slot.gy;
            st.dir = slot.faceDir;
            st.waitSec = (st.waitSec || 0) + dt;
          }
          nextStudents.push(st);
          continue;
        }

        st.walkCycle += dt * personalBoost;
        st.progress += (dt * personalBoost) / Math.max(1.5, st.durationSec);
        if (st.stage === 'training' && Math.random() < dt * 2.2) {
          spawnBurst(st.gx, st.gy, 'star4', CAT_VARIANT_MAP[st.variantId]?.palette[0] ?? '#38BDF8', 2);
          if (Math.random() < 0.25) {
            spawnBurst(st.gx, st.gy, 'ring', '#FDE047', 1);
          }
        } else if (st.stage === 'resting' && Math.random() < dt * 1.5) {
          spawnBurst(st.gx, st.gy, 'zzz', '#FDE047', 1);
        }

        if (st.progress >= 1) {
          const roomStats = getRoomStats(s, st.roomId);
          const vMult = CAT_VARIANT_MAP[st.variantId]?.outputMultiplier ?? 1;
          const northUnlocked = s.unlockedWings.includes('north_sanctum');
          const agiUnlocked = s.unlockedWings.includes('agi_spire') && s.rooms.ultra_gate?.unlocked;

          if (st.stage === 'training') {
            const currentRoomDef = ROOM_MAP[st.roomId];
            if (currentRoomDef.kind === 'admissions') {
              // Freshmen finish registration at Admissions Counter -> Starlight permit VFX -> natural split!
              const regGold = Math.max(2, Math.round(roomStats.outputGold * vMult));
              trainCbRef.current(regGold);
              spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 8);
              addPopup(st.gx, st.gy - 0.6, `✨ +${formatNumber(regGold)}G`, '#38BDF8');
              // Natural campus flow: 35% visit Snack Bar / Lounge first, 65% head straight to Training Hall!
              const goLoungeFirst = Boolean(s.rooms.lounge?.unlocked) && Math.random() < 0.35;
              routeStudentToRoom(st, goLoungeFirst ? 'lounge' : pickTrainingRoom(s), s);
            } else {
              const gold = Math.max(1, Math.round(roomStats.outputGold * vMult));
              st.stamina = Math.max(25, st.stamina - 22);
              st.iq = Math.min(200, st.iq + 5);
              trainCbRef.current(gold);
              addPopup(st.gx, st.gy - 0.5, `+${formatNumber(gold)}G`, '#FACC15');
              st.completedCourses += 1;

              if (northUnlocked) {
                routeStudentToRoom(st, 'exam', s);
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
                st.stage = 'leaving';
                st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 6, gy: 26 });
              }
            }
          } else if (st.stage === 'examining') {
            const passRate = getExamPassRate(s, st.variantId);
            const passed = Math.random() < passRate;
            const examGold = passed ? Math.round(roomStats.outputGold * vMult) : 0;
            examCbRef.current(passed, examGold);

            if (passed) {
              st.examResult = 'pass';
              spawnBurst(st.gx, st.gy, 'star4', '#FDE047', 12);
              spawnBurst(st.gx, st.gy, 'ring', '#4ADE80', 2);
              addPopup(st.gx, st.gy - 0.8, `PASS! ✨ +${formatNumber(examGold)}G`, '#4ADE80');
              routeStudentToRoom(st, agiUnlocked ? 'ultra_gate' : 'production', s);
            } else {
              // Rich multi-layered experiment/exam failure VFX: 8 expanding dark-purple smoke puffs + 6 crimson-gold electric spark bolts!
              st.examResult = 'fail';
              spawnBurst(st.gx, st.gy, 'smoke', '#581C87', 8);
              spawnBurst(st.gx, st.gy, 'bolt', '#FB7185', 6);
              addPopup(st.gx, st.gy - 0.8, '⚡💥 RETRY', '#FB7185');
              routeStudentToRoom(st, 'lounge', s);
            }
          } else if (st.stage === 'resting') {
            st.stamina = 100;
            addPopup(st.gx, st.gy - 0.5, '⚡ +100% HP', '#38BDF8');
            routeStudentToRoom(st, st.completedCourses > 0 && northUnlocked ? 'exam' : pickTrainingRoom(s), s);
          } else if (st.stage === 'deploying') {
            st.hasWizardHat = true;
            const prodGold = Math.round(roomStats.outputGold * vMult * 1.5);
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
            st.path = [{ gx: 45, gy: 15 }];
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

      if (congestionCbRef.current && Math.floor(now / 600) !== Math.floor((now - dt * 1000) / 600)) {
        const congested = ROOMS.filter((r) => (queuedInRoom[r.id] || 0) >= 2).map((r) => r.id);
        congestionCbRef.current(congested);
      }

      // ── RENDER 72x54 GRAND MEDIEVAL CITY WITH VIEWPORT FRUSTUM CULLING & PAINTER SORT ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, sky.top);
      skyGrad.addColorStop(1, sky.bottom);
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

      // Grid bounds from 4 viewport corners for fast tile culling!
      const cTL = isoToGrid(viewMinX, viewMinY);
      const cTR = isoToGrid(viewMaxX, viewMinY);
      const cBL = isoToGrid(viewMinX, viewMaxY);
      const cBR = isoToGrid(viewMaxX, viewMaxY);
      const minGx = Math.max(-FOREST_PAD, Math.floor(Math.min(cTL.gx, cTR.gx, cBL.gx, cBR.gx)) - 2);
      const maxGx = Math.min(GRID_W + FOREST_PAD, Math.ceil(Math.max(cTL.gx, cTR.gx, cBL.gx, cBR.gx)) + 2);
      const minGy = Math.max(-FOREST_PAD, Math.floor(Math.min(cTL.gy, cTR.gy, cBL.gy, cBR.gy)) - 2);
      const maxGy = Math.min(GRID_H + FOREST_PAD, Math.ceil(Math.max(cTL.gy, cTR.gy, cBL.gy, cBR.gy)) + 2);

      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.worldX, -cam.worldY);

      // 1. Seamless Castle Interior Floors + Outer Forest Meadow (ZERO grass gaps inside the castle!)
      for (let gy = minGy; gy <= maxGy; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          const p = gridToIso(gx, gy);
          if (!isIsoVisible(p.x, p.y, 40)) continue;

          // Open Forest Stone Boulevard leading straight into Grand Entrance Foyer (gx = 2..13, gy = 25..27)
          const isForestBoulevard = gy >= 25 && gy <= 27 && gx >= 2 && gx <= 13;
          // Grand Entrance Foyer floor (gx = 14..21, gy = 21..31)
          const isGrandFoyerCarpet = gy >= 25 && gy <= 27 && gx >= 14 && gx <= 21;
          const isGrandFoyerFloor = gx >= 14 && gx <= 21 && gy >= 21 && gy <= 31;

          // Entire unified Castle Footprint (gx = 21..69, gy = 2..51): ZERO grass allowed inside!
          const isInsideCastleFootprint = gx >= 21 && gx <= 69 && gy >= 2 && gy <= 51;

          const isCastleCorridor =
            isGrandFoyerCarpet ||
            (isInsideCastleFootprint &&
              ((gy >= 25 && gy <= 27) ||
                (gy >= 15 && gy <= 17) ||
                (gy >= 35 && gy <= 37) ||
                (gx >= 21 && gx <= 22) ||
                (gx >= 46 && gx <= 47) ||
                (gy === 44 && gx >= 47)));

          if (isCastleCorridor) {
            drawIsoTile(ctx, gx, gy, '#581C87', 'rgba(253,224,71,0.14)', 'star_carpet');
            continue;
          }

          // Check if inside ANY room (unlocked OR dimmed unlit locked wing!)
          const room = ROOMS.find(
            (r) =>
              gx >= r.rect.x1 &&
              gx <= r.rect.x2 &&
              gy >= r.rect.y1 &&
              gy <= r.rect.y2
          );
          if (room) {
            const wingUnlocked = s.unlockedWings.includes(room.wingId);
            const isRoomActive = wingUnlocked && Boolean(s.rooms[room.id]?.unlocked);
            const roomTileKey =
              room.kind === 'training'
                ? 'lab_rune'
                : room.kind === 'production'
                  ? 'star_carpet'
                  : 'stone_floor';
            drawIsoTile(
              ctx,
              gx,
              gy,
              !isRoomActive ? '#1C173B' : (gx + gy) % 2 === 0 ? room.floorA : room.floorB,
              wingUnlocked && selectedRef.current === room.id
                ? 'rgba(253,224,71,0.85)'
                : wingUnlocked && hoveredRoomRef.current === room.id
                  ? 'rgba(253,224,71,0.42)'
                  : 'rgba(255,255,255,0.06)',
              roomTileKey
            );
            continue;
          }

          if (isForestBoulevard || isGrandFoyerFloor || isInsideCastleFootprint) {
            drawIsoTile(ctx, gx, gy, '#6B5E52', 'rgba(253,224,71,0.08)', 'stone_floor');
            continue;
          }

          // Outdoor Meadow Grass ONLY outside the unified castle perimeter!
          drawIsoTile(
            ctx,
            gx,
            gy,
            (gx + gy) % 2 === 0 ? sky.lawnA : sky.lawnB,
            undefined,
            'meadow_grass'
          );
        }
      }

      // 2. UNIFIED PAINTER'S ALGORITHM DEPTH-SORT QUEUE (Walls + Props + Trees + Relics + Faculty + Orbs + Students!)
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      // 2a. Outdoor Lush Magic Forest Trees, Hedges & Lamps
      for (const dec of OUTDOOR_FOREST) {
        const p = gridToIso(dec.gx, dec.gy);
        if (!isIsoVisible(p.x, p.y, 110)) continue;
        drawables.push({
          depth: computePainterDepth(dec.gx, dec.gy, 3),
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            if (dec.kind === 'lamp') {
              ctx.fillStyle = '#334155';
              ctx.fillRect(-2, -26, 4, 26);
              ctx.fillStyle = '#FEF08A';
              ctx.beginPath();
              ctx.arc(0, -28, 4.5, 0, Math.PI * 2);
              ctx.fill();
            } else {
              const img = spriteAnimator.getPropImage(dec.kind);
              if (img) {
                const sz = dec.kind === 'hedge_flower' ? 52 : 96;
                ctx.drawImage(img, -sz / 2, -sz + 14, sz, sz);
              } else {
                ctx.fillStyle = '#78350F';
                ctx.fillRect(-4, -18, 8, 18);
                ctx.fillStyle = dec.kind === 'magic_tree_2' ? '#A855F7' : '#10B981';
                ctx.beginPath();
                ctx.arc(0, -28, 16, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          },
        });
      }

      // 2a-bis. GRAND ENTRANCE FOYER (學院玄關處: Arch, Potted Plants, Welcome Counter, Bookshelves & Door Attendants!)
      {
        const foyerArchImg = spriteAnimator.getArchImage('prop_foyer_arch');
        const pottedImg = spriteAnimator.getArchImage('prop_potted_plant') ?? spriteAnimator.getPropImage('hedge_flower');
        const pillarImg = spriteAnimator.getArchImage('prop_pillar');
        const counterImg = spriteAnimator.getArchImage('prop_welcome_counter') ?? spriteAnimator.getPropImage('desk');
        const bookshelfImg = spriteAnimator.getPropImage('bookshelf');
        const podiumImg = spriteAnimator.getPropImage('exam_podium');

        // Grand Stone Archway at Foyer Entrance (gx=14, gy=26; 256x256, anchorX=128, anchorY=250 -> transparent walk-through!)
        const archP = gridToIso(14, 26);
        if (isIsoVisible(archP.x, archP.y, 160)) {
          drawables.push({
            depth: computePainterDepth(14, 26, 2),
            draw: () => {
              if (foyerArchImg) {
                const aw = 148;
                const ah = 148;
                ctx.drawImage(foyerArchImg, archP.x - aw / 2, archP.y - ah * (250 / 256), aw, ah);
              }
            },
          });
        }

        // Foyer Corner Pillars (128x256, anchorX=64, anchorY=244), Potted Plants, Welcome Counter, Bookshelves & Guide Lectern
        const foyerPillars: Array<[number, number]> = [
          [14, 21],
          [21, 21],
          [14, 31],
          [21, 31],
        ];
        if (pillarImg) {
          for (const [pgx, pgy] of foyerPillars) {
            const pt = gridToIso(pgx, pgy);
            if (!isIsoVisible(pt.x, pt.y, 100)) continue;
            drawables.push({
              depth: computePainterDepth(pgx, pgy, -6),
              draw: () => {
                const pw = 34;
                const ph = 68;
                ctx.drawImage(pillarImg, pt.x - pw / 2, pt.y - ph * (244 / 256), pw, ph);
              },
            });
          }
        }

        const foyerProps: Array<{ gx: number; gy: number; img: HTMLImageElement | null; sz: number; bias?: number }> = [
          // Lush Indoor Potted Plants lining the Foyer & Forest Stone Boulevard
          { gx: 15.5, gy: 22.5, img: pottedImg, sz: 42 },
          { gx: 19.5, gy: 22.5, img: pottedImg, sz: 42 },
          { gx: 15.5, gy: 29.5, img: pottedImg, sz: 42 },
          { gx: 19.5, gy: 29.5, img: pottedImg, sz: 42 },
          { gx: 10, gy: 24.2, img: pottedImg, sz: 40 },
          { gx: 10, gy: 27.8, img: pottedImg, sz: 40 },
          { gx: 6, gy: 24.2, img: pottedImg, sz: 40 },
          { gx: 6, gy: 27.8, img: pottedImg, sz: 40 },
          // Foyer Welcome Counter, Bookshelves & Guide Lectern
          { gx: 18, gy: 22.5, img: counterImg, sz: 54 },
          { gx: 16.5, gy: 21.6, img: bookshelfImg, sz: 44 },
          { gx: 19.8, gy: 21.6, img: bookshelfImg, sz: 44 },
          { gx: 18, gy: 29.5, img: podiumImg, sz: 40 },
        ];
        for (const fp of foyerProps) {
          if (!fp.img) continue;
          const pt = gridToIso(fp.gx, fp.gy);
          if (!isIsoVisible(pt.x, pt.y, 90)) continue;
          const img = fp.img;
          const sz = fp.sz;
          drawables.push({
            depth: computePainterDepth(fp.gx, fp.gy, fp.bias ?? 0),
            draw: () => {
              ctx.drawImage(img, pt.x - sz / 2, pt.y - sz + 12, sz, sz);
            },
          });
        }

        // Foyer Door Attendants (迎賓服務人員) standing warmly beside the Grand Arch!
        const attendants: Array<{ gx: number; gy: number; variant: CatVariantId; dir: StudentAgent['dir'] }> = [
          { gx: 15.2, gy: 24.4, variant: 'starlight', dir: 'W' },
          { gx: 15.2, gy: 27.6, variant: 'helium', dir: 'NW' },
        ];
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
              spriteAnimator.drawStudent(ctx, att.variant, att.dir, nowSec * 0.6, false, 'celebrate', 42);
              ctx.restore();
            },
          });
        }
      }

      // 2b. Gothic Sprite-Textured Walls, Stained Glass Windows, Doorways, Pillars & Dynamic Room Props
      // Renders BOTH unlocked wings AND dimmed unlit locked wings (real unlit castle architecture, zero black boxes!)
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
        const pillarImg = spriteAnimator.getArchImage('prop_pillar');

        // Exact 2-tile Isometric Wall Segment Stitching (S = 2 * TILE_W/2 = 56px, wallFaceH = 28px -> 100% seamless corner lock!)
        const SEG = 2;
        const S = SEG * (TILE_W / 2); // 56px
        const wallY0 = room.rect.y1 - 0.5;
        const wallX0 = room.rect.x1 - 0.5;
        const totalX = room.rect.x2 - room.rect.x1 + 1;
        const totalY = room.rect.y2 - room.rect.y1 + 1;

        // NE back wall (nw -> ne along y = wallY0; image bottom edge (0,128)->(256,256) aligns with pStart -> pEnd!)
        for (let offset = 0; offset < totalX; offset += SEG) {
          const span = Math.min(SEG, totalX - offset);
          const gxStart = wallX0 + offset;
          const pStart = gridToIso(gxStart, wallY0);
          if (!isIsoVisible(pStart.x, pStart.y, 120)) continue;

          const segMidGx = gxStart + span / 2;
          const isDoorSeg = room.door.gy <= room.rect.y1 && Math.abs(room.door.gx - segMidGx) <= 1.1;
          const segIdx = Math.floor(offset / SEG);
          const midSegIdx = Math.floor(totalX / (SEG * 2));
          const img = isDoorSeg
            ? wallDoorNE ?? wallStoneNE
            : isActive && segIdx === midSegIdx && wallPaintNE
              ? wallPaintNE
              : isActive && segIdx % 2 === 1 && wallWinNE
                ? wallWinNE
                : wallStoneNE;
          if (img) {
            const frac = span / SEG;
            drawables.push({
              depth: computePainterDepth(segMidGx, wallY0, -18),
              draw: () => {
                ctx.save();
                if (!isActive) ctx.globalAlpha = 0.7;
                if (frac >= 0.99) {
                  ctx.drawImage(img, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S + 0.8, S + 0.4);
                } else {
                  // Seamless partial-width slice for odd-length walls (keeps exact wall height!)
                  ctx.drawImage(img, 0, 0, 256 * frac, 256, pStart.x - 0.4, pStart.y - S / 2 - 0.2, S * frac + 0.8, S + 0.4);
                }
                ctx.restore();
              },
            });
          }
        }

        // NW back wall (nw -> sw along x = wallX0; image bottom edge (0,256)->(256,128) aligns with pBot -> pTop!)
        for (let offset = 0; offset < totalY; offset += SEG) {
          const span = Math.min(SEG, totalY - offset);
          const gyStart = wallY0 + offset;
          const pTop = gridToIso(wallX0, gyStart);
          if (!isIsoVisible(pTop.x, pTop.y, 120)) continue;

          const segMidGy = gyStart + span / 2;
          const isDoorSeg = room.door.gx <= room.rect.x1 && Math.abs(room.door.gy - segMidGy) <= 1.1;
          const segIdx = Math.floor(offset / SEG);
          const img = isDoorSeg
            ? wallDoorNW ?? wallStoneNW
            : isActive && segIdx % 2 === 1 && wallWinNW
              ? wallWinNW
              : wallStoneNW;
          if (img) {
            const frac = span / SEG;
            drawables.push({
              depth: computePainterDepth(wallX0, segMidGy, -18),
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

        // Gothic Stone Corner Pillars (128x256, anchorX=64, anchorY=244 -> crisp corner locking!)
        if (pillarImg) {
          const corners: Array<[number, number]> = [
            [wallX0, wallY0],
            [room.rect.x2 + 0.5, wallY0],
            [wallX0, room.rect.y2 + 0.5],
          ];
          for (const [cgx, cgy] of corners) {
            const cp = gridToIso(cgx, cgy);
            if (!isIsoVisible(cp.x, cp.y, 90)) continue;
            drawables.push({
              depth: computePainterDepth(cgx, cgy, -10),
              draw: () => {
                const pw = 30;
                const ph = 60;
                ctx.drawImage(pillarImg, cp.x - pw / 2, cp.y - ph * (244 / 256), pw, ph);
              },
            });
          }
        }

        // Dynamic Interior Props + Rich Wall Decor (each enters Painter's Sort at its exact (gx, gy)!)
        if (isActive) {
          const wallBookshelfImg = spriteAnimator.getPropImage('bookshelf');
          const pottedPlantImg = spriteAnimator.getArchImage('prop_potted_plant') ?? spriteAnimator.getPropImage('hedge_flower');
          const lecternImg = spriteAnimator.getPropImage('exam_podium');

          const decorSpots: Array<{ gx: number; gy: number; img: HTMLImageElement | null; sz: number }> = [
            { gx: room.rect.x1 + 0.55, gy: room.rect.y1 + 0.45, img: wallBookshelfImg, sz: 42 },
            { gx: room.rect.x2 - 0.55, gy: room.rect.y1 + 0.45, img: wallBookshelfImg, sz: 42 },
            { gx: room.rect.x1 + 0.55, gy: room.rect.y2 - 0.55, img: pottedPlantImg, sz: 36 },
            { gx: room.rect.x2 - 0.55, gy: room.rect.y2 - 0.55, img: pottedPlantImg, sz: 36 },
          ];
          if (room.propKind !== 'exam_desk' && room.propKind !== 'portal' && room.kind !== 'admissions') {
            decorSpots.push({
              gx: room.lectern.gx,
              gy: room.lectern.gy - 0.45,
              img: lecternImg,
              sz: 36,
            });
          }
          for (const d of decorSpots) {
            const dp = gridToIso(d.gx, d.gy);
            if (!d.img || !isIsoVisible(dp.x, dp.y, 80)) continue;
            const dImg = d.img;
            const dSz = d.sz;
            drawables.push({
              depth: computePainterDepth(d.gx, d.gy, -4),
              draw: () => {
                ctx.drawImage(dImg, dp.x - dSz / 2, dp.y - dSz + 10, dSz, dSz);
              },
            });
          }

          const propKeyMap: Record<RoomDef['propKind'], string> = {
            reception: 'desk',
            desk: 'desk',
            astrolabe: 'golem_bench',
            golem: 'golem_bench',
            cauldron: 'cauldron',
            exam_desk: 'exam_podium',
            bed_snack: 'dorm_bed',
            portal: 'prod_portal',
            bookshelf: 'bookshelf',
          };
          const propImg =
            room.propKind === 'reception'
              ? spriteAnimator.getArchImage('prop_welcome_counter') ?? spriteAnimator.getPropImage('desk')
              : spriteAnimator.getPropImage(propKeyMap[room.propKind]);

          for (let i = 0; i < Math.min(stats.seats, room.seatSlots.length); i++) {
            const slot = room.seatSlots[i];
            const p = gridToIso(slot.gx, slot.gy);
            if (!isIsoVisible(p.x, p.y, 100)) continue;

            // Admissions Hall: cute Receptionist standing behind EVERY upgraded registration counter!
            if (room.kind === 'admissions') {
              const staffPos = gridToIso(slot.gx - 0.32, slot.gy - 0.32);
              const staffVariants: CatVariantId[] = ['neon', 'argon', 'helium', 'starlight'];
              const staffVar = staffVariants[i % staffVariants.length];
              drawables.push({
                depth: computePainterDepth(slot.gx - 0.32, slot.gy - 0.32, -2),
                draw: () => {
                  ctx.save();
                  ctx.translate(staffPos.x, staffPos.y);
                  spriteAnimator.drawStudent(ctx, staffVar, 'SE', nowSec * 0.7 + i, false, 'study', 40);
                  ctx.restore();
                },
              });
            }

            drawables.push({
              depth: computePainterDepth(slot.gx, slot.gy, 0),
              draw: () => {
                ctx.save();
                ctx.translate(p.x, p.y);
                if (propImg) {
                  if (room.propKind === 'portal') {
                    const pulse = 1 + Math.sin(nowSec * 3.5 + slot.gx) * 0.04;
                    const sz = 78 * pulse;
                    ctx.drawImage(propImg, -sz / 2, -sz + 14, sz, sz);
                  } else if (room.propKind === 'reception') {
                    const sz = 54;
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

      // 2c. Purchased Arcane Relics
      for (const relic of ARCANE_RELICS) {
        if (!s.ownedRelics.includes(relic.id)) continue;
        const p = gridToIso(relic.gx, relic.gy);
        if (!isIsoVisible(p.x, p.y, 100)) continue;
        drawables.push({
          depth: computePainterDepth(relic.gx, relic.gy, 2),
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            const img = spriteAnimator.getPropImage(relic.propKey);
            if (img) {
              ctx.drawImage(img, -36, -64, 72, 72);
            } else {
              ctx.font = '28px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(relic.icon, 0, -18);
            }
            ctx.restore();
          },
        });
      }

      // 2d. Floating Collectibles
      for (const orb of orbsRef.current) {
        const p = gridToIso(orb.gx, orb.gy);
        if (!isIsoVisible(p.x, p.y, 60)) continue;
        drawables.push({
          depth: computePainterDepth(orb.gx, orb.gy, 6),
          draw: () => {
            const bob = Math.sin(nowSec * 4 + orb.id) * 5;
            ctx.save();
            ctx.translate(p.x, p.y - 16 + bob);
            ctx.fillStyle = orb.kind === 'mana_orb' ? 'rgba(56,189,248,0.28)' : 'rgba(251,146,60,0.28)';
            ctx.beginPath();
            ctx.arc(0, 0, 17, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FDE047';
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.font = '18px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(orb.kind === 'mana_orb' ? '✨' : '🐟', 0, 0);
            ctx.restore();
          },
        });
      }

      // 2e. Assigned Faculty Professors
      for (const room of ROOMS) {
        if (!s.unlockedWings.includes(room.wingId) || !s.rooms[room.id]?.unlocked) continue;
        const facId = getAssignedFacultyForRoom(s, room.id);
        if (!facId) continue;
        const facDef = FACULTY_MAP[facId];
        const pos = gridToIso(room.lectern.gx, room.lectern.gy);
        if (!isIsoVisible(pos.x, pos.y, 80)) continue;
        drawables.push({
          depth: computePainterDepth(room.lectern.gx, room.lectern.gy, 5),
          draw: () => {
            ctx.save();
            ctx.translate(pos.x, pos.y);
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
          draw: () => {
            const waitSec = st.stage === 'queuing' ? (st.waitSec || 0) : 0;
            const impatientJitterX = waitSec >= 6 ? Math.sin(nowSec * 18 + st.id) * 1.4 : 0;
            const impatientHopY = waitSec >= 6 ? Math.abs(Math.sin(nowSec * 9 + st.id)) * 2.2 : 0;

            ctx.save();
            ctx.translate(pos.x + impatientJitterX, pos.y - impatientHopY);

            ctx.fillStyle = 'rgba(10, 8, 28, 0.35)';
            ctx.beginPath();
            ctx.ellipse(0, 3 + impatientHopY, 12, 6, 0, 0, Math.PI * 2);
            ctx.fill();

            if (st.stage === 'training' || st.stage === 'examining' || st.stage === 'deploying') {
              ctx.strokeStyle = st.petBoostSec > 0 ? '#FB7299' : variant.palette[0];
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(0, 3, 16 + Math.sin(nowSec * 6) * 2, 8, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            const isMovingNow =
              st.stage === 'walking' ||
              st.stage === 'leaving' ||
              (st.stage === 'queuing' && st.waitSec === 0);

            const action = isMovingNow
              ? 'walk'
              : st.stage === 'examining'
                ? 'exam'
                : st.stage === 'resting'
                  ? 'rest'
                  : st.stage === 'deploying'
                    ? 'celebrate'
                    : 'study';

            spriteAnimator.drawStudent(
              ctx,
              st.variantId,
              st.dir,
              st.walkCycle,
              isMovingNow,
              action,
              44
            );

            // Impatient Queue Bubble (sweat 💦 at 6s -> angry vein 💢 + pulsing timer ring at 12s!)
            if (st.stage === 'queuing' && waitSec >= 6) {
              const pulse = 1 + Math.sin(nowSec * 8) * 0.14;
              ctx.save();
              ctx.translate(0, -48);
              ctx.scale(pulse, pulse);
              ctx.fillStyle = waitSec >= 12 ? 'rgba(220, 38, 38, 0.92)' : 'rgba(15, 23, 42, 0.88)';
              ctx.beginPath();
              ctx.arc(0, 0, 10, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = waitSec >= 12 ? '#FDE047' : '#38BDF8';
              ctx.lineWidth = 1.6;
              ctx.stroke();
              ctx.font = '12px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(waitSec >= 12 ? '💢' : '💦', 0, 0.5);
              ctx.restore();
            }

            if (st.hasWizardHat) {
              ctx.font = '15px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('🎓', 0, -44);
            }

            if (
              st.stage === 'training' ||
              st.stage === 'examining' ||
              st.stage === 'resting' ||
              st.stage === 'deploying'
            ) {
              ctx.save();
              ctx.translate(0, -48);
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
              ctx.lineWidth = 3.5;
              ctx.beginPath();
              ctx.arc(0, 0, 7, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle =
                st.stage === 'examining'
                  ? '#FACC15'
                  : st.stage === 'deploying'
                    ? '#38BDF8'
                    : variant.palette[0];
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(0, 0, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, st.progress));
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
          },
        });
      }

      // Execute Unified Painter's Depth Sort!
      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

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

        // ONLY the NEXT sequential wing renders the Ornate Royal Charter Unlock Plaque!
        if (nextLockedWing && wing.id === nextLockedWing.id) {
          const mid = gridToIso((wing.rect.x1 + wing.rect.x2) / 2, (wing.rect.y1 + wing.rect.y2) / 2);
          const canAfford = s.gold >= wing.unlockCostGold && s.reputation >= wing.reqReputation;
          const pulse = canAfford ? 0.85 + 0.15 * Math.sin(nowSec * 4) : 1;

          // Subtle golden border around next wing fog
          ctx.strokeStyle = canAfford ? `rgba(253, 224, 71, ${pulse.toFixed(2)})` : 'rgba(245, 197, 81, 0.35)';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Ornate Double-Bordered Royal Charter Plaque
          const pw = 290;
          const ph = 114;
          const px = mid.x - pw / 2;
          const py = mid.y - ph / 2;

          ctx.fillStyle = 'rgba(24, 16, 56, 0.97)';
          ctx.beginPath();
          ctx.roundRect(px, py, pw, ph, 18);
          ctx.fill();
          ctx.strokeStyle = '#F5C551';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Inner filigree border
          ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(px + 6, py + 6, pw - 12, ph - 12, 13);
          ctx.stroke();

          // Top Golden Crown Crest
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(mid.x, py, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = '16px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('👑', mid.x, py);

          // Wing Title + Preview
          ctx.font = '900 14px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = '#FEF08A';
          ctx.fillText(`${wing.icon} ${pickText(wing.name, localeRef.current)}`, mid.x, py + 32);

          ctx.font = '600 11px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = '#CBD5E1';
          const desc = pickText(wing.description, localeRef.current);
          ctx.fillText(desc.slice(0, 26), mid.x, py + 52);

          // 3D Glossy Golden Unlock Button
          const btnW = 216;
          const btnH = 30;
          const bx = mid.x - btnW / 2;
          const by = py + 70;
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
          ctx.roundRect(bx, by, btnW, btnH, 10);
          ctx.fill();
          ctx.strokeStyle = canAfford ? '#FEF08A' : 'rgba(148,163,184,0.45)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.font = '900 12.5px "Noto Sans TC", "Fredoka", sans-serif';
          ctx.fillStyle = canAfford ? '#1E1B4B' : '#FDE047';
          ctx.fillText(
            `🔓 ${formatNumber(wing.unlockCostGold)} G · ⭐${s.reputation}/${wing.reqReputation}`,
            mid.x,
            by + btnH / 2
          );
        }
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
        } else if ((queuedInRoom[room.id] || 0) >= 2) {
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

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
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
    if (Math.hypot(dx, dy) > 4) camRef.current.moved = true;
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

    // 3. Students -> Character Inspector
    for (const st of studentsRef.current) {
      const p = gridToIso(st.gx, st.gy);
      if (Math.hypot(worldX - p.x, worldY - (p.y - 18)) <= 26) {
        onInspectCharacter({
          kind: 'student',
          id: st.id,
          codeName: st.codeName,
          variantId: st.variantId,
          roomId: st.roomId,
          stage: st.stage,
          stamina: Math.round(st.stamina),
          iq: st.iq,
          progress: st.progress,
          petBoosted: st.petBoostSec > 0,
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
