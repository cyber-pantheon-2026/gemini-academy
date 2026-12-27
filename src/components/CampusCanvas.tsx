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

interface CampusCanvasProps {
  save: AcademySave;
  locale: Locale;
  daylight: DaylightPhase;
  selectedRoomId: RoomId | null;
  petPulse: { studentId: number; seq: number } | null;
  surgeSeq: number;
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

const TILE_W = 46;
const TILE_H = 23;

function gridToIso(gx: number, gy: number): { x: number; y: number } {
  return {
    x: (gx - gy) * (TILE_W / 2),
    y: (gx + gy) * (TILE_H / 2),
  };
}

function isoToGrid(wx: number, wy: number): { gx: number; gy: number } {
  const gx = (wx / (TILE_W / 2) + wy / (TILE_H / 2)) / 2;
  const gy = (wy / (TILE_H / 2) - wx / (TILE_W / 2)) / 2;
  return { gx, gy };
}

const SKY_BACKDROPS: Record<DaylightPhase, { top: string; bottom: string; starAlpha: number; lawnA: string; lawnB: string; glowAlpha: number }> = {
  dawn: { top: '#2B194D', bottom: '#C084FC', starAlpha: 0.45, lawnA: '#3B7A57', lawnB: '#326B4B', glowAlpha: 0.25 },
  day: { top: '#1E3A8A', bottom: '#60A5FA', starAlpha: 0.12, lawnA: '#4ADE80', lawnB: '#22C55E', glowAlpha: 0.12 },
  dusk: { top: '#251542', bottom: '#C2410C', starAlpha: 0.55, lawnA: '#3F6212', lawnB: '#365314', glowAlpha: 0.45 },
  night: { top: '#09081B', bottom: '#1E1547', starAlpha: 0.95, lawnA: '#17343E', lawnB: '#132A33', glowAlpha: 0.72 },
};

const COURTYARD_TREES: Array<[number, number]> = [
  [2, 12], [2, 15], [2, 20], [5, 22], [7, 22],
];

const STREET_LAMPS: Array<[number, number]> = [
  [3, 16], [7, 16], [7, 12], [7, 20], [18, 16], [19, 9],
];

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
      ctx.lineWidth = 0.65;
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
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
}

function drawRoomProp(
  ctx: CanvasRenderingContext2D,
  room: RoomDef,
  gx: number,
  gy: number,
  nowSec: number
) {
  const p = gridToIso(gx, gy);
  ctx.save();
  ctx.translate(p.x, p.y);

  const propKeyMap: Record<RoomDef['propKind'], string> = {
    reception: 'desk',
    desk: 'desk',
    astrolabe: 'golem_bench',
    golem: 'golem_bench',
    cauldron: 'cauldron',
    exam_desk: 'exam_podium',
    bed_snack: 'dorm_bed',
    portal: 'prod_portal',
  };
  const propImg = spriteAnimator.getPropImage(propKeyMap[room.propKind]);
  if (propImg) {
    if (room.propKind === 'portal') {
      const pulse = 1 + Math.sin(nowSec * 3.5 + gx) * 0.04;
      const sz = 62 * pulse;
      ctx.drawImage(propImg, -sz / 2, -sz + 12, sz, sz);
    } else {
      const sz = 38;
      ctx.drawImage(propImg, -sz / 2, -sz + 10, sz, sz);
    }
    ctx.restore();
    return;
  }

  // Fallback vector prop
  ctx.fillStyle = room.accent;
  ctx.fillRect(-9, -12, 18, 10);
  ctx.restore();
}

export const CampusCanvas: React.FC<CampusCanvasProps> = ({
  save,
  locale,
  daylight,
  selectedRoomId,
  petPulse,
  surgeSeq,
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

  const camRef = useRef({
    panX: 0,
    panY: -8,
    zoom: 1,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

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
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = kind === 'pillar' ? 10 : 28 + Math.random() * 44;
      particlesRef.current.push({
        x: p.x,
        y: p.y - 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'coin' || kind === 'heart' ? 35 : 18),
        size: kind === 'pillar' ? 24 : 3.5 + Math.random() * 3,
        color,
        age: 0,
        maxAge: kind === 'pillar' ? 0.9 : 0.75 + Math.random() * 0.45,
        kind,
      });
    }
    if (particlesRef.current.length > 220) {
      particlesRef.current.splice(0, particlesRef.current.length - 220);
    }
  };

  // Trigger heart burst & speed boost when user clicks "Pet / Boost" in Character Inspector!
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

  // Trigger celebratory fireworks across campus on Instant Graduation Surge!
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
          s.rooms[r.id].unlocked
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
      st.roomId = roomId;
      st.seatIndex = seatIdx;
      st.path = findGridPath({ gx: st.gx, gy: st.gy }, seat);
      st.stage = 'walking';
      st.progress = 0;
      st.durationSec = stats.durationSec;
    };

    // Seed 6 initial cats walking from Courtyard into Pre-Training!
    if (studentsRef.current.length === 0) {
      const starters: CatVariantId[] = ['starlight', 'carbon', 'hydrogen', 'neon', 'starlight', 'carbon'];
      starters.forEach((v, i) => {
        const startPt = { gx: 4 + (i % 4) * 2, gy: 16 + (i % 2) };
        const room = ROOM_MAP.pretraining;
        const seat = room.seatSlots[i % 2];
        const idNum = nextIdRef.current++;
        studentsRef.current.push({
          id: idNum,
          codeName: `GM-${String(100 + idNum)}`,
          variantId: v,
          gx: startPt.gx,
          gy: startPt.gy,
          dir: 'E',
          walkCycle: i * 0.25,
          path: findGridPath(startPt, seat),
          roomId: 'pretraining',
          seatIndex: i % 2,
          stage: 'walking',
          completedCourses: 0,
          stamina: 92,
          iq: 112 + (i * 7) % 35,
          petBoostSec: 0,
          progress: 0,
          durationSec: 4.5,
          hasWizardHat: false,
        });
      });
    }

    // Seed 2 initial collectible orbs in the courtyard!
    if (orbsRef.current.length === 0) {
      orbsRef.current.push(
        { id: nextIdRef.current++, gx: 5, gy: 17, kind: 'mana_orb', rewardGold: 45, rewardGems: 1, age: 0 },
        { id: nextIdRef.current++, gx: 3, gy: 14, kind: 'dried_fish', rewardGold: 65, rewardGems: 0, age: 0 }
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

      // 1. Spawn new students from Courtyard / Admissions
      const admStats = getRoomStats(s, 'admissions');
      const spawnInterval = Math.max(0.95, admStats.durationSec * 0.72);
      spawnTimerRef.current += dt;
      const unlockedRoomsCount = Object.values(s.rooms).filter((r) => r.unlocked).length;
      const maxAgents = Math.min(32, 9 + unlockedRoomsCount * 2);

      if (spawnTimerRef.current >= spawnInterval && studentsRef.current.length < maxAgents) {
        spawnTimerRef.current = 0;
        const variants = s.unlockedVariants.length > 0 ? s.unlockedVariants : (['starlight'] as CatVariantId[]);
        const variantId = variants[Math.floor(Math.random() * variants.length)];
        const targetRoom = pickTrainingRoom(s);
        const idNum = nextIdRef.current++;
        const st: StudentAgent = {
          id: idNum,
          codeName: `GM-${String(100 + idNum)}`,
          variantId,
          gx: 3,
          gy: 17,
          dir: 'E',
          walkCycle: 0,
          path: [],
          roomId: targetRoom,
          seatIndex: 0,
          stage: 'walking',
          completedCourses: 0,
          stamina: 100,
          iq: 105 + Math.floor(Math.random() * 55),
          petBoostSec: 0,
          progress: 0,
          durationSec: getRoomStats(s, targetRoom).durationSec,
          hasWizardHat: false,
        };
        routeStudentToRoom(st, targetRoom, s);
        studentsRef.current.push(st);
      }

      // 2. Spawn floating Mana Orbs / Wild Dried Fish in Courtyard & Corridor
      orbTimerRef.current += dt;
      if (orbTimerRef.current >= 9 && orbsRef.current.length < 4) {
        orbTimerRef.current = 0;
        const spots: Array<[number, number]> = [
          [4, 17], [5, 14], [3, 19], [12, 16], [16, 17], [6, 12],
        ];
        const spot = spots[Math.floor(Math.random() * spots.length)];
        const isFish = Math.random() < 0.5;
        orbsRef.current.push({
          id: nextIdRef.current++,
          gx: spot[0],
          gy: spot[1],
          kind: isFish ? 'dried_fish' : 'mana_orb',
          rewardGold: Math.round((45 + s.headmasterRank * 35) * relics.tuitionMult),
          rewardGems: isFish ? 0 : 1,
          age: 0,
        });
      }
      for (const orb of orbsRef.current) orb.age += dt;

      // 3. Snack Bar periodic visual revenue
      if (s.rooms.lounge.unlocked) {
        snackTimerRef.current += dt;
        if (snackTimerRef.current >= 2.6) {
          snackTimerRef.current = 0;
          const loungeStats = getRoomStats(s, 'lounge');
          const earned = Math.max(6, Math.round(loungeStats.outputGold * 0.5));
          snackCbRef.current(earned);
          const lRoom = ROOM_MAP.lounge;
          addPopup(lRoom.lectern.gx, lRoom.lectern.gy - 2, `+${formatNumber(earned)}G 🍜`, '#FDE047');
        }
      }

      // 4. Update all student agents & VFX state machine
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
            const speed = 3.4 * relics.speedMult * overclock * personalBoost;
            st.dir = vectorToDir8(dx, dy);
            st.walkCycle += dt * 2.5 * personalBoost;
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
            st.durationSec = getRoomStats(s, st.roomId).durationSec;
            if (room.kind === 'exam') st.stage = 'examining';
            else if (room.kind === 'lounge') st.stage = 'resting';
            else if (room.kind === 'production') st.stage = 'deploying';
            else st.stage = 'training';
          } else {
            st.stage = 'queuing';
            queuedInRoom[st.roomId] = (queuedInRoom[st.roomId] || 0) + 1;
          }
          nextStudents.push(st);
          continue;
        }

        if (st.stage === 'queuing') {
          const room = ROOM_MAP[st.roomId];
          const cap = getRoomStats(s, st.roomId).seats;
          const currentActive = activeInRoom[st.roomId] || 0;
          if (currentActive < cap) {
            activeInRoom[st.roomId] = currentActive + 1;
            st.progress = 0;
            st.durationSec = getRoomStats(s, st.roomId).durationSec;
            if (room.kind === 'exam') st.stage = 'examining';
            else if (room.kind === 'lounge') st.stage = 'resting';
            else if (room.kind === 'production') st.stage = 'deploying';
            else st.stage = 'training';
          }
          nextStudents.push(st);
          continue;
        }

        // Ambient per-state VFX particles
        st.walkCycle += dt * 1.5 * personalBoost;
        st.progress += (dt * personalBoost) / Math.max(0.9, st.durationSec);
        if (st.stage === 'training' && Math.random() < dt * 2.2) {
          spawnBurst(st.gx, st.gy, 'spark', CAT_VARIANT_MAP[st.variantId]?.palette[0] ?? '#38BDF8', 1);
        } else if (st.stage === 'resting' && Math.random() < dt * 1.6) {
          spawnBurst(st.gx, st.gy, 'zzz', '#FDE047', 1);
        }

        if (st.progress >= 1) {
          const roomStats = getRoomStats(s, st.roomId);
          const vMult = CAT_VARIANT_MAP[st.variantId]?.outputMultiplier ?? 1;
          const northUnlocked = s.unlockedWings.includes('north_sanctum');

          if (st.stage === 'training') {
            const gold = Math.round(roomStats.outputGold * vMult);
            st.stamina = Math.max(25, st.stamina - 22);
            st.iq = Math.min(200, st.iq + 6);
            trainCbRef.current(gold);
            addPopup(st.gx, st.gy - 0.5, `+${formatNumber(gold)}G`, '#FACC15');
            st.completedCourses += 1;

            if (northUnlocked) {
              routeStudentToRoom(st, 'exam', s);
            } else {
              // Core wing starter graduation loop -> lounge or direct mini-graduation!
              st.hasWizardHat = true;
              const starterGradGold = Math.round(45 * vMult * relics.tuitionMult);
              const earnedGem = Math.random() < 0.25 + relics.gemChanceBonus;
              prodCbRef.current(st.variantId, starterGradGold, earnedGem);
              spawnBurst(st.gx, st.gy, 'coin', '#FDE047', 8);
              addPopup(
                st.gx,
                st.gy - 0.8,
                earnedGem ? `🎓 +${formatNumber(starterGradGold)}G +1💎` : `🎓 +${formatNumber(starterGradGold)}G`,
                earnedGem ? '#38BDF8' : '#FDE047'
              );
              st.stage = 'leaving';
              st.path = findGridPath({ gx: st.gx, gy: st.gy }, { gx: 3, gy: 17 });
            }
          } else if (st.stage === 'examining') {
            const passRate = getExamPassRate(s, st.variantId);
            const passed = Math.random() < passRate;
            const examGold = passed ? Math.round(roomStats.outputGold * vMult) : 0;
            examCbRef.current(passed, examGold);

            if (passed) {
              st.examResult = 'pass';
              spawnBurst(st.gx, st.gy, 'spark', '#FDE047', 14);
              addPopup(st.gx, st.gy - 0.8, `PASS! ✨ +${formatNumber(examGold)}G`, '#4ADE80');
              routeStudentToRoom(st, 'production', s);
            } else {
              st.examResult = 'fail';
              spawnBurst(st.gx, st.gy, 'cloud', '#94A3B8', 6);
              addPopup(st.gx, st.gy - 0.8, '☁️ RETRY', '#FB7185');
              routeStudentToRoom(st, 'lounge', s);
            }
          } else if (st.stage === 'resting') {
            st.stamina = 100;
            addPopup(st.gx, st.gy - 0.5, '⚡ +100% HP', '#38BDF8');
            routeStudentToRoom(st, northUnlocked ? 'exam' : 'pretraining', s);
          } else if (st.stage === 'deploying') {
            st.hasWizardHat = true;
            const prodGold = Math.round(roomStats.outputGold * vMult * 2.5);
            const gemChance = Math.min(0.85, 0.25 + (s.faculty.deepseek || 0) * 0.05 + relics.gemChanceBonus);
            const earnedGem = Math.random() < gemChance;
            prodCbRef.current(st.variantId, prodGold, earnedGem);
            spawnBurst(st.gx, st.gy, 'pillar', '#FDE047', 1);
            spawnBurst(st.gx, st.gy, 'coin', '#FACC15', 14);
            addPopup(
              st.gx,
              st.gy - 0.9,
              earnedGem ? `🚀 PROD DEPLOYED! +${formatNumber(prodGold)}G +1💎` : `🚀 PROD DEPLOYED! +${formatNumber(prodGold)}G`,
              earnedGem ? '#38BDF8' : '#FDE047'
            );
            st.stage = 'leaving';
            st.path = [{ gx: 26, gy: 8 }];
          }
        }
        nextStudents.push(st);
      }
      studentsRef.current = nextStudents;

      // Update particles & popups
      particlesRef.current = particlesRef.current
        .map((pt) => ({
          ...pt,
          x: pt.x + pt.vx * dt,
          y: pt.y + pt.vy * dt,
          vy: pt.kind === 'coin' ? pt.vy + 110 * dt : pt.vy,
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

      // ── RENDER 32x24 GRAND MEDIEVAL CAMPUS ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, sky.top);
      skyGrad.addColorStop(1, sky.bottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      if (sky.starAlpha > 0) {
        for (let i = 0; i < 56; i++) {
          const sx = ((i * 197.3) % 1) * width;
          const sy = ((i * 73.7) % 0.65) * height;
          const twinkle = 0.4 + 0.6 * Math.sin(nowSec * 2.1 + i * 1.7);
          ctx.fillStyle = `rgba(254, 243, 199, ${(sky.starAlpha * twinkle).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 2 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const centerIso = gridToIso(GRID_W / 2 - 1, GRID_H / 2 + 1);
      const baseScale = Math.min(width / 1380, height / 760);
      const scale = Math.max(0.42, Math.min(1.5, baseScale * cam.zoom));

      ctx.save();
      ctx.translate(width / 2 + cam.panX, height / 2 + cam.panY);
      ctx.scale(scale, scale);
      ctx.translate(-centerIso.x, -centerIso.y);

      // 1. Outdoor Courtyard Garden Lawn (gx=2..7, gy=11..22)
      for (let gy = 11; gy <= 22; gy++) {
        for (let gx = 2; gx <= 7; gx++) {
          const isPath = gy === 16 || gy === 17 || gx === 7;
          drawIsoTile(
            ctx,
            gx,
            gy,
            isPath ? '#64748B' : (gx + gy) % 2 === 0 ? sky.lawnA : sky.lawnB,
            'rgba(255,255,255,0.08)',
            isPath ? 'stone_floor' : undefined
          );
        }
      }

      // 2. Main Corridors (gy=16..17, gx=8..29; vertical gx=19, gy=8..17; north gy=8..9, gx=9..27)
      for (let gx = 8; gx <= 29; gx++) {
        for (let gy = 16; gy <= 17; gy++) {
          drawIsoTile(ctx, gx, gy, '#581C87', 'rgba(253,224,71,0.18)', 'star_carpet');
        }
      }
      if (s.unlockedWings.includes('north_sanctum')) {
        for (let gy = 8; gy <= 15; gy++) {
          drawIsoTile(ctx, 19, gy, '#581C87', 'rgba(253,224,71,0.18)', 'star_carpet');
        }
        for (let gx = 9; gx <= 27; gx++) {
          for (let gy = 8; gy <= 9; gy++) {
            drawIsoTile(ctx, gx, gy, '#581C87', 'rgba(253,224,71,0.18)', 'star_carpet');
          }
        }
      }

      // 3. Rooms (Floor, Cutaway Back Walls, Dynamic Props)
      for (const room of ROOMS) {
        const wingUnlocked = s.unlockedWings.includes(room.wingId);
        const prog = s.rooms[room.id];
        const isActive = wingUnlocked && prog.unlocked;
        const stats = getRoomStats(s, room.id);
        const isSelected = selectedRef.current === room.id;
        const roomTileKey =
          room.kind === 'training'
            ? 'lab_rune'
            : room.kind === 'production'
              ? 'star_carpet'
              : 'stone_floor';

        for (let gy = room.rect.y1; gy <= room.rect.y2; gy++) {
          for (let gx = room.rect.x1; gx <= room.rect.x2; gx++) {
            const tileFill = !isActive
              ? '#1B1738'
              : (gx + gy) % 2 === 0
                ? room.floorA
                : room.floorB;
            drawIsoTile(
              ctx,
              gx,
              gy,
              tileFill,
              isSelected ? 'rgba(253,224,71,0.75)' : 'rgba(255,255,255,0.07)',
              isActive ? roomTileKey : undefined
            );
          }
        }

        // Thick 3D Medieval Warm Stone-Brick Cutaway Walls (Coping Cap + Brick Courses + Arched Stained Windows + Wall Lanterns + Stone Pillars!)
        const wallH = 34;
        const capThick = 7;
        const nw = gridToIso(room.rect.x1 - 0.5, room.rect.y1 - 0.5);
        const ne = gridToIso(room.rect.x2 + 0.5, room.rect.y1 - 0.5);
        const sw = gridToIso(room.rect.x1 - 0.5, room.rect.y2 + 0.5);

        // North-East Back Wall (warm medieval sandstone-slate)
        ctx.fillStyle = isActive ? '#574B68' : '#2A254B';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y);
        ctx.lineTo(ne.x, ne.y);
        ctx.lineTo(ne.x, ne.y - wallH);
        ctx.lineTo(nw.x, nw.y - wallH);
        ctx.closePath();
        ctx.fill();

        // Stone-brick horizontal mortar lines on NE wall
        ctx.strokeStyle = 'rgba(20, 15, 38, 0.35)';
        ctx.lineWidth = 1;
        for (let row = 1; row <= 3; row++) {
          const yOff = (wallH / 4) * row;
          ctx.beginPath();
          ctx.moveTo(nw.x, nw.y - yOff);
          ctx.lineTo(ne.x, ne.y - yOff);
          ctx.stroke();
        }

        // Top Stone Coping Cap (3D wall thickness!)
        ctx.fillStyle = isActive ? '#C7B89E' : '#433C6B';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y - wallH);
        ctx.lineTo(ne.x, ne.y - wallH);
        ctx.lineTo(ne.x + capThick, ne.y - wallH - capThick * 0.5);
        ctx.lineTo(nw.x, nw.y - wallH - capThick);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(253,224,71,0.55)';
        ctx.lineWidth = isSelected ? 2.2 : 1.1;
        ctx.stroke();

        // Glowing Arched Stained-Glass Windows & Wall Lanterns along NE Wall
        if (isActive) {
          const winCount = Math.max(2, Math.floor((room.rect.x2 - room.rect.x1) / 2));
          for (let w = 1; w <= winCount; w++) {
            const t = w / (winCount + 1);
            const wx = nw.x + (ne.x - nw.x) * t;
            const wy = nw.y + (ne.y - nw.y) * t - wallH * 0.45;
            // Gothic arched stained-glass window
            ctx.fillStyle = daylightRef.current === 'night' || daylightRef.current === 'dusk' ? '#FDE047' : room.accent;
            ctx.beginPath();
            ctx.arc(wx, wy - 4, 5.5, Math.PI, Math.PI * 2);
            ctx.lineTo(wx + 5.5, wy + 7);
            ctx.lineTo(wx - 5.5, wy + 7);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#1E1B4B';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          // Flickering star-torch sconce near center of NE wall
          const tx = (nw.x + ne.x) * 0.5;
          const ty = (nw.y + ne.y) * 0.5 - wallH * 0.52;
          const flicker = 2.6 + Math.sin(nowSec * 9 + room.rect.x1) * 0.7;
          ctx.fillStyle = '#FB923C';
          ctx.beginPath();
          ctx.arc(tx, ty, flicker + 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(tx, ty, flicker * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        // North-West Back Wall (shaded warm stone)
        ctx.fillStyle = isActive ? '#3D3452' : '#1E1A3C';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y);
        ctx.lineTo(sw.x, sw.y);
        ctx.lineTo(sw.x, sw.y - wallH);
        ctx.lineTo(nw.x, nw.y - wallH);
        ctx.closePath();
        ctx.fill();

        // NW Top Stone Coping Cap
        ctx.fillStyle = isActive ? '#A89982' : '#352E59';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y - wallH);
        ctx.lineTo(sw.x, sw.y - wallH);
        ctx.lineTo(sw.x - capThick, sw.y - wallH - capThick * 0.5);
        ctx.lineTo(nw.x, nw.y - wallH - capThick);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(253,224,71,0.42)';
        ctx.lineWidth = isSelected ? 2.2 : 1.0;
        ctx.stroke();

        // Carved Stone Corner Pillars (NW, NE, SW)
        for (const corner of [nw, ne, sw]) {
          ctx.fillStyle = isActive ? '#D6C7AE' : '#433C6B';
          ctx.fillRect(corner.x - 4, corner.y - wallH - 5, 8, wallH + 6);
          ctx.strokeStyle = '#1E1B4B';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(corner.x - 4, corner.y - wallH - 5, 8, wallH + 6);
        }

        // Dynamic Interior Props
        if (isActive) {
          for (let i = 0; i < Math.min(stats.seats, room.seatSlots.length); i++) {
            const slot = room.seatSlots[i];
            drawRoomProp(ctx, room, slot.gx, slot.gy, nowSec);
          }
        }
      }

      // 4. Depth-sorted Entities: Courtyard Trees, Street Lamps, Relics, Collectibles, Faculty, Students
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      // Courtyard Magic Trees
      for (const [tx, ty] of COURTYARD_TREES) {
        const p = gridToIso(tx, ty);
        drawables.push({
          depth: p.y,
          draw: () => {
            const sway = Math.sin(nowSec * 1.8 + tx) * 2;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.fillStyle = '#78350F';
            ctx.fillRect(-4, -18, 8, 18);
            ctx.fillStyle = daylightRef.current === 'night' ? '#312E81' : '#10B981';
            ctx.beginPath();
            ctx.arc(sway, -26, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#A78BFA';
            ctx.beginPath();
            ctx.arc(sway - 6, -32, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          },
        });
      }

      // Street Lamps (with soft night glow!)
      for (const [lx, ly] of STREET_LAMPS) {
        const p = gridToIso(lx, ly);
        drawables.push({
          depth: p.y + 1,
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.fillStyle = '#334155';
            ctx.fillRect(-2, -26, 4, 26);
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(0, -28, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          },
        });
      }

      // Purchased Arcane Relics physically rendered on Campus!
      for (const relic of ARCANE_RELICS) {
        if (!s.ownedRelics.includes(relic.id)) continue;
        const p = gridToIso(relic.gx, relic.gy);
        drawables.push({
          depth: p.y + 3,
          draw: () => {
            ctx.save();
            ctx.translate(p.x, p.y);
            const img = spriteAnimator.getPropImage(relic.propKey);
            if (img) {
              ctx.drawImage(img, -30, -54, 60, 60);
            } else {
              // Ornate fallback pedestal & glowing icon
              ctx.fillStyle = '#1E1B4B';
              ctx.beginPath();
              ctx.ellipse(0, 2, 22, 11, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = relic.accent;
              ctx.lineWidth = 2;
              ctx.stroke();
              const bob = Math.sin(nowSec * 3 + relic.gx) * 3;
              ctx.font = '26px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(relic.icon, 0, -20 + bob);
            }
            ctx.restore();
          },
        });
      }

      // Interactive Floating Collectibles (Mana Orbs & Wild Dried Fish)
      for (const orb of orbsRef.current) {
        const p = gridToIso(orb.gx, orb.gy);
        drawables.push({
          depth: p.y + 5,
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

      // Assigned Faculty Professors
      for (const room of ROOMS) {
        if (!s.unlockedWings.includes(room.wingId) || !s.rooms[room.id].unlocked) continue;
        const facId = getAssignedFacultyForRoom(s, room.id);
        if (!facId) continue;
        const facDef = FACULTY_MAP[facId];
        const pos = gridToIso(room.lectern.gx, room.lectern.gy);
        drawables.push({
          depth: pos.y + 4,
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

      // 8-Direction Animated Students
      for (const st of studentsRef.current) {
        const pos = gridToIso(st.gx, st.gy);
        const variant = CAT_VARIANT_MAP[st.variantId] ?? CAT_VARIANT_MAP.starlight;
        drawables.push({
          depth: pos.y + 6,
          draw: () => {
            ctx.save();
            ctx.translate(pos.x, pos.y);

            ctx.fillStyle = 'rgba(10, 8, 28, 0.35)';
            ctx.beginPath();
            ctx.ellipse(0, 3, 11, 5.5, 0, 0, Math.PI * 2);
            ctx.fill();

            if (st.stage === 'training' || st.stage === 'examining' || st.stage === 'deploying') {
              ctx.strokeStyle = st.petBoostSec > 0 ? '#FB7299' : variant.palette[0];
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(0, 3, 15 + Math.sin(nowSec * 6) * 2, 7.5, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            const action =
              st.stage === 'walking' || st.stage === 'leaving'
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
              st.stage === 'walking' || st.stage === 'leaving',
              action,
              38
            );

            if (st.hasWizardHat) {
              ctx.font = '14px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('🎓', 0, -38);
            }

            // Circular radial progress ring above studying / examining / resting cats!
            if (
              st.stage === 'training' ||
              st.stage === 'examining' ||
              st.stage === 'resting' ||
              st.stage === 'deploying'
            ) {
              ctx.save();
              ctx.translate(0, -44);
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

              if (st.stage === 'examining') {
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('💦', 12, 2);
              }
              ctx.restore();
            }

            ctx.restore();
          },
        });
      }

      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

      // 5. Additive Dusk/Night Lighting Glows (Lamps, Portals, Obelisk)
      if (sky.glowAlpha > 0.15) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const drawGlow = (gx: number, gy: number, r: number, rgba: string) => {
          const p = gridToIso(gx, gy);
          const grad = ctx.createRadialGradient(p.x, p.y - 14, 2, p.x, p.y - 14, r);
          grad.addColorStop(0, rgba);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y - 14, r, 0, Math.PI * 2);
          ctx.fill();
        };
        for (const [lx, ly] of STREET_LAMPS) {
          drawGlow(lx, ly, 42, `rgba(253, 224, 71, ${(0.35 * sky.glowAlpha).toFixed(2)})`);
        }
        if (s.unlockedWings.includes('north_sanctum')) {
          drawGlow(23, 5, 68, `rgba(168, 85, 247, ${(0.45 * sky.glowAlpha).toFixed(2)})`);
        }
        if (s.ownedRelics.includes('compute_obelisk')) {
          drawGlow(6, 16, 56, `rgba(56, 189, 248, ${(0.42 * sky.glowAlpha).toFixed(2)})`);
        }
        ctx.restore();
      }

      // 6. VFX Particles (Hearts, Fireworks, Coins, Sleep Zzz, Production Pillars!)
      for (const pt of particlesRef.current) {
        const alpha = Math.max(0, 1 - pt.age / pt.maxAge);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.kind === 'pillar') {
          const grad = ctx.createLinearGradient(pt.x, pt.y + 10, pt.x, pt.y - 130);
          grad.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
          grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(pt.x - 14, pt.y - 130, 28, 140);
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
        } else {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7. Locked Wing Mystical Fog Overlays + Clickable Expand Banners!
      for (const wing of CAMPUS_WINGS) {
        if (s.unlockedWings.includes(wing.id)) continue;
        const p0 = gridToIso(wing.rect.x1, wing.rect.y1);
        const p1 = gridToIso(wing.rect.x2, wing.rect.y1);
        const p2 = gridToIso(wing.rect.x2, wing.rect.y2);
        const p3 = gridToIso(wing.rect.x1, wing.rect.y2);
        ctx.save();
        ctx.fillStyle = 'rgba(15, 10, 40, 0.62)';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = wing.accent;
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);

        const mid = gridToIso((wing.rect.x1 + wing.rect.x2) / 2, (wing.rect.y1 + wing.rect.y2) / 2);
        const title = `${wing.icon} ${pickText(wing.name, localeRef.current)}`;
        const costLine = `🔓 ${formatNumber(wing.unlockCostGold)}G · ⭐${wing.reqReputation}`;
        ctx.fillStyle = 'rgba(20, 14, 48, 0.94)';
        ctx.beginPath();
        ctx.roundRect(mid.x - 115, mid.y - 26, 230, 50, 16);
        ctx.fill();
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 12px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.fillStyle = '#FEF08A';
        ctx.fillText(title, mid.x, mid.y - 8);
        ctx.font = '700 11.5px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.fillStyle = '#7DD3FC';
        ctx.fillText(costLine, mid.x, mid.y + 11);
        ctx.restore();
      }

      // 8. Unlocked Room Title Banners
      for (const room of ROOMS) {
        if (!s.unlockedWings.includes(room.wingId)) continue;
        const prog = s.rooms[room.id];
        const midGx = (room.rect.x1 + room.rect.x2) / 2;
        const midGy = (room.rect.y1 + room.rect.y2) / 2;
        const pos = gridToIso(midGx, midGy);
        const label = pickText(room.name, localeRef.current);
        const tag = prog.unlocked ? `Lv.${prog.outputLevel}` : `🔒 ${formatNumber(room.unlockCostGold)}G`;

        ctx.save();
        ctx.translate(pos.x, pos.y + (room.rect.y1 < 16 ? -44 : 38));
        ctx.font = '800 11px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const iconW = 15;
        const labelW = ctx.measureText(label).width;
        const tagW = ctx.measureText(tag).width;
        const pillW = iconW + labelW + tagW + 22;

        ctx.fillStyle = 'rgba(18, 13, 44, 0.92)';
        ctx.beginPath();
        ctx.roundRect(-pillW / 2, -11, pillW, 22, 11);
        ctx.fill();
        ctx.strokeStyle = selectedRef.current === room.id ? '#FDE047' : room.accent;
        ctx.lineWidth = selectedRef.current === room.id ? 2.2 : 1.3;
        ctx.stroke();

        let cursorX = -pillW / 2 + 9;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(room.icon, cursorX, 0);
        cursorX += iconW;
        ctx.fillText(label, cursorX, 0);
        cursorX += labelW + 5;
        ctx.fillStyle = '#FDE047';
        ctx.fillText(tag, cursorX, 0);

        if ((queuedInRoom[room.id] || 0) >= 2) {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(pillW / 2 + 6, -7, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.font = '900 12px sans-serif';
          ctx.fillText('!', pillW / 2 + 6, -6);
        }
        ctx.restore();
      }

      // 9. Floating Popups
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
        ctx.strokeText(pop.text, pos.x, pos.y - 36 - rise);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pos.x, pos.y - 36 - rise);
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

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    camRef.current.dragging = true;
    camRef.current.moved = false;
    camRef.current.lastX = e.clientX;
    camRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!camRef.current.dragging) return;
    const dx = e.clientX - camRef.current.lastX;
    const dy = e.clientY - camRef.current.lastY;
    if (Math.hypot(dx, dy) > 4) camRef.current.moved = true;
    camRef.current.panX = Math.max(-440, Math.min(440, camRef.current.panX + dx));
    camRef.current.panY = Math.max(-300, Math.min(300, camRef.current.panY + dy));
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
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const centerIso = gridToIso(GRID_W / 2 - 1, GRID_H / 2 + 1);
    const baseScale = Math.min(rect.width / 1380, rect.height / 760);
    const scale = Math.max(0.42, Math.min(1.5, baseScale * camRef.current.zoom));
    const worldX = (sx - rect.width / 2 - camRef.current.panX) / scale + centerIso.x;
    const worldY = (sy - rect.height / 2 - camRef.current.panY) / scale + centerIso.y;
    const { gx, gy } = isoToGrid(worldX, worldY);
    const s = saveRef.current;

    // 1. Hit-test Floating Collectible Orbs / Wild Dried Fish first!
    for (let i = 0; i < orbsRef.current.length; i++) {
      const orb = orbsRef.current[i];
      const p = gridToIso(orb.gx, orb.gy);
      if (Math.hypot(worldX - p.x, worldY - (p.y - 16)) <= 26) {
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

    // 2. Hit-test Courtyard Starlight Fountain (clickable bonus coins!)
    if (s.ownedRelics.includes('starlight_fountain')) {
      const fp = gridToIso(4, 19);
      if (Math.hypot(worldX - fp.x, worldY - (fp.y - 16)) <= 32) {
        const bonus = Math.max(15, Math.round(25 * s.headmasterRank));
        spawnBurst(4, 19, 'coin', '#38BDF8', 10);
        popupsRef.current.push({
          id: nextIdRef.current++,
          gx: 4,
          gy: 18.4,
          text: `⛲ +${formatNumber(bonus)}G`,
          color: '#38BDF8',
          age: 0,
        });
        orbCbRef.current(bonus, 0, `⛲ +${formatNumber(bonus)}G`);
        return;
      }
    }

    // 3. Hit-test Students -> open Character Inspector!
    for (const st of studentsRef.current) {
      const p = gridToIso(st.gx, st.gy);
      if (Math.hypot(worldX - p.x, worldY - (p.y - 16)) <= 24) {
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

    // 4. Hit-test Locked Wings -> open Expand Wing Modal!
    for (const wing of CAMPUS_WINGS) {
      if (s.unlockedWings.includes(wing.id)) continue;
      if (
        gx >= wing.rect.x1 - 0.5 &&
        gx <= wing.rect.x2 + 0.5 &&
        gy >= wing.rect.y1 - 0.5 &&
        gy <= wing.rect.y2 + 0.5
      ) {
        onSelectLockedWing(wing.id);
        return;
      }
    }

    // 5. Hit-test Unlocked Rooms -> open Room Inspector!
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

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camRef.current.zoom = Math.max(0.6, Math.min(1.65, camRef.current.zoom + delta));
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
