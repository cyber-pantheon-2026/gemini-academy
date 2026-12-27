import React, { useEffect, useRef } from 'react';
import {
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
  getRoomStats,
} from '../engine/simulation';
import { spriteAnimator } from '../engine/spriteAnimator';
import { pickText } from '../i18n';
import type {
  AcademySave,
  CatVariantId,
  DaylightPhase,
  FloatingPopup,
  Locale,
  RoomDef,
  RoomId,
  StudentAgent,
} from '../types';

interface CampusCanvasProps {
  save: AcademySave;
  locale: Locale;
  daylight: DaylightPhase;
  selectedRoomId: RoomId | null;
  onSelectRoom: (id: RoomId) => void;
  onTrainingComplete: (gold: number) => void;
  onExamResult: (passed: boolean, gold: number) => void;
  onProductionDeploy: (variantId: CatVariantId, gold: number, earnedGem: boolean) => void;
  onSnackServed: (gold: number) => void;
  onCongestionChange?: (congestedIds: RoomId[]) => void;
}

const TILE_W = 54;
const TILE_H = 27;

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

const SKY_BACKDROPS: Record<DaylightPhase, { top: string; bottom: string; starAlpha: number }> = {
  dawn: { top: '#2B194D', bottom: '#C084FC', starAlpha: 0.45 },
  day: { top: '#1E2A5E', bottom: '#4F46E5', starAlpha: 0.2 },
  dusk: { top: '#251542', bottom: '#B45309', starAlpha: 0.55 },
  night: { top: '#0B0A1F', bottom: '#1F1646', starAlpha: 0.95 },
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
      ctx.lineWidth = 0.7;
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
    ctx.lineWidth = 0.8;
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

  // Use Game Artist's hand-painted isometric medieval props directly!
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
      const sz = 66 * pulse;
      ctx.drawImage(propImg, -sz / 2, -sz + 14, sz, sz);
    } else {
      const sz = 44;
      ctx.drawImage(propImg, -sz / 2, -sz + 12, sz, sz);
    }
    ctx.restore();
    return;
  }

  switch (room.propKind) {
    case 'reception': {
      // Ornate parchment podium
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-10, -14, 20, 12);
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-8, -16, 16, 5);
      break;
    }
    case 'desk': {
      // Medieval oak desk + glowing grimoire
      ctx.fillStyle = '#7C2D12';
      ctx.beginPath();
      ctx.roundRect(-13, -10, 26, 11, 3);
      ctx.fill();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-6, -13, 12, 5);
      break;
    }
    case 'astrolabe': {
      // Levitating golden physics orb
      const bob = Math.sin(nowSec * 3 + gx) * 2.5;
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -14 + bob, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(0, -14 + bob, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'golem': {
      // Arcane mini-golem workbench
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, -15, 20, 14);
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.arc(-4, -10, 2.2, 0, Math.PI * 2);
      ctx.arc(4, -10, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cauldron': {
      // Bubbling RLHF alignment cauldron
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, -6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.ellipse(0, -11, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const bY = ((nowSec * 14 + gx * 3) % 10);
      ctx.fillStyle = 'rgba(167, 243, 208, 0.85)';
      ctx.beginPath();
      ctx.arc(Math.sin(nowSec * 4 + gy) * 3, -13 - bY, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'exam_desk': {
      // Golden benchmark exam desk with scroll
      ctx.fillStyle = '#92400E';
      ctx.fillRect(-12, -10, 24, 10);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-12, -10, 24, 10);
      ctx.fillStyle = '#FFFBEB';
      ctx.fillRect(-7, -12, 14, 5);
      break;
    }
    case 'bed_snack': {
      // Cozy cat cushion + ramen bowl
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.ellipse(0, -3, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.ellipse(0, -4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'portal': {
      // Swirling golden Production deployment ring
      const pulse = 1 + Math.sin(nowSec * 4 + gx) * 0.1;
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -14, 12 * pulse, 17 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

export const CampusCanvas: React.FC<CampusCanvasProps> = ({
  save,
  locale,
  daylight,
  selectedRoomId,
  onSelectRoom,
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
  const congestionCbRef = useRef(onCongestionChange);

  saveRef.current = save;
  localeRef.current = locale;
  daylightRef.current = daylight;
  selectedRef.current = selectedRoomId;
  trainCbRef.current = onTrainingComplete;
  examCbRef.current = onExamResult;
  prodCbRef.current = onProductionDeploy;
  snackCbRef.current = onSnackServed;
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
  const popupsRef = useRef<FloatingPopup[]>([]);
  const nextIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const snackTimerRef = useRef(0);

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
      if (popupsRef.current.length > 32) popupsRef.current.shift();
    };

    const pickTrainingRoom = (s: AcademySave): RoomId => {
      const unlocked = ROOMS.filter((r) => r.kind === 'training' && s.rooms[r.id].unlocked);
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
      nextStage: StudentAgent['stage']
    ) => {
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
      st.statusBubble = undefined;
      // Store intended arrival stage on examResult/bubble cleanly via room.kind
      void nextStage;
    };

    // Seed 5 initial Gemini cat students walking along the grand corridor on first frame!
    if (studentsRef.current.length === 0) {
      const starters: CatVariantId[] = ['starlight', 'carbon', 'hydrogen', 'neon', 'starlight'];
      starters.forEach((v, i) => {
        const startPt = { gx: 2 + i * 2, gy: 8 + (i % 2) };
        const room = ROOM_MAP.pretraining;
        const seat = room.seatSlots[i % 2];
        studentsRef.current.push({
          id: nextIdRef.current++,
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
          progress: 0,
          durationSec: 4.5,
          hasWizardHat: false,
        });
      });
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

      // 1. Spawn new Gemini cats at Admissions Hall
      const admStats = getRoomStats(s, 'admissions');
      const spawnInterval = Math.max(1.0, admStats.durationSec * 0.72);
      spawnTimerRef.current += dt;
      const unlockedCount = Object.values(s.rooms).filter((r) => r.unlocked).length;
      const maxAgents = Math.min(28, 8 + unlockedCount * 2);

      if (spawnTimerRef.current >= spawnInterval && studentsRef.current.length < maxAgents) {
        spawnTimerRef.current = 0;
        const variants = s.unlockedVariants.length > 0 ? s.unlockedVariants : (['starlight'] as CatVariantId[]);
        const variantId = variants[Math.floor(Math.random() * variants.length)];
        const adm = ROOM_MAP.admissions;
        const targetRoom = pickTrainingRoom(s);
        const startPt = { gx: adm.door.gx, gy: adm.door.gy };
        const st: StudentAgent = {
          id: nextIdRef.current++,
          variantId,
          gx: adm.seatSlots[0].gx,
          gy: adm.seatSlots[0].gy,
          dir: 'S',
          walkCycle: 0,
          path: [],
          roomId: targetRoom,
          seatIndex: 0,
          stage: 'walking',
          completedCourses: 0,
          progress: 0,
          durationSec: getRoomStats(s, targetRoom).durationSec,
          hasWizardHat: false,
        };
        st.path = findGridPath(startPt, ROOM_MAP[targetRoom].seatSlots[0]);
        routeStudentToRoom(st, targetRoom, s, 'training');
        studentsRef.current.push(st);
      }

      // 2. Snack Bar periodic visual revenue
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

      // 3. Track room occupancy & update all student agents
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
        if (st.stage === 'walking' || st.stage === 'leaving') {
          const wp = st.path[0];
          if (wp) {
            const dx = wp.gx - st.gx;
            const dy = wp.gy - st.gy;
            const dist = Math.hypot(dx, dy);
            const speed = 3.2;
            st.dir = vectorToDir8(dx, dy);
            st.walkCycle += dt * 2.4;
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

          // Reached destination!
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

        // Active room timer progression
        st.walkCycle += dt * 1.4;
        st.progress += dt / Math.max(1.0, st.durationSec);
        if (st.progress >= 1) {
          const roomStats = getRoomStats(s, st.roomId);
          const vMult = CAT_VARIANT_MAP[st.variantId]?.outputMultiplier ?? 1;

          if (st.stage === 'training') {
            const gold = Math.round(roomStats.outputGold * vMult);
            trainCbRef.current(gold);
            addPopup(st.gx, st.gy - 0.5, `+${formatNumber(gold)}G`, '#FACC15');
            st.completedCourses += 1;

            // After training -> head to Benchmark Exam Hall!
            routeStudentToRoom(st, 'exam', s, 'examining');
          } else if (st.stage === 'examining') {
            const passRate = getExamPassRate(s, st.variantId);
            const passed = Math.random() < passRate;
            const examGold = passed ? Math.round(roomStats.outputGold * vMult) : 0;
            examCbRef.current(passed, examGold);

            if (passed) {
              st.examResult = 'pass';
              addPopup(st.gx, st.gy - 0.7, `✅ PASS! +${formatNumber(examGold)}G`, '#4ADE80');
              routeStudentToRoom(st, 'production', s, 'deploying');
            } else {
              st.examResult = 'fail';
              addPopup(st.gx, st.gy - 0.7, '❌ RETRY', '#FB7185');
              routeStudentToRoom(st, 'lounge', s, 'resting');
            }
          } else if (st.stage === 'resting') {
            // Recharged at Compute Lounge -> retake Benchmark Exam!
            addPopup(st.gx, st.gy - 0.5, '⚡ +HP', '#38BDF8');
            routeStudentToRoom(st, 'exam', s, 'examining');
          } else if (st.stage === 'deploying') {
            // Graduated into PRODUCTION!!
            st.hasWizardHat = true;
            const prodGold = Math.round(roomStats.outputGold * vMult);
            const gemChance = Math.min(0.8, 0.24 + (s.faculty.deepseek || 0) * 0.05);
            const earnedGem = Math.random() < gemChance;
            prodCbRef.current(st.variantId, prodGold, earnedGem);
            addPopup(
              st.gx,
              st.gy - 0.8,
              earnedGem ? `🚀 PROD +${formatNumber(prodGold)}G +1💎` : `🚀 PROD +${formatNumber(prodGold)}G`,
              earnedGem ? '#38BDF8' : '#FDE047'
            );
            st.stage = 'leaving';
            st.path = [{ gx: 22, gy: 9 }];
          }
        }
        nextStudents.push(st);
      }
      studentsRef.current = nextStudents;

      // Update floating popups
      popupsRef.current = popupsRef.current
        .map((p) => ({ ...p, age: p.age + dt }))
        .filter((p) => p.age < 1.8);

      // Congestion check
      if (congestionCbRef.current && Math.floor(now / 600) !== Math.floor((now - dt * 1000) / 600)) {
        const congested = ROOMS.filter((r) => (queuedInRoom[r.id] || 0) >= 2).map((r) => r.id);
        congestionCbRef.current(congested);
      }

      // ── RENDER ORNATE MEDIEVAL CUTAWAY ISOMETRIC CAMPUS ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, sky.top);
      skyGrad.addColorStop(1, sky.bottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Twinkling arcane stars
      if (sky.starAlpha > 0) {
        for (let i = 0; i < 48; i++) {
          const sx = ((i * 197.3) % 1) * width;
          const sy = ((i * 73.7) % 0.65) * height;
          const twinkle = 0.4 + 0.6 * Math.sin(nowSec * 2 + i * 1.7);
          ctx.fillStyle = `rgba(254, 243, 199, ${(sky.starAlpha * twinkle).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 2 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const centerIso = gridToIso(GRID_W / 2, GRID_H / 2);
      const baseScale = Math.min(width / 1180, height / 680);
      const scale = Math.max(0.46, Math.min(1.55, baseScale * cam.zoom));

      ctx.save();
      ctx.translate(width / 2 + cam.panX, height / 2 + cam.panY);
      ctx.scale(scale, scale);
      ctx.translate(-centerIso.x, -centerIso.y);

      // Castle foundation outer stone slab
      const c0 = gridToIso(0, 0);
      const c1 = gridToIso(GRID_W, 0);
      const c2 = gridToIso(GRID_W, GRID_H);
      const c3 = gridToIso(0, GRID_H);
      ctx.fillStyle = '#140F2D';
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y + 18);
      ctx.lineTo(c1.x, c1.y + 18);
      ctx.lineTo(c2.x, c2.y + 22);
      ctx.lineTo(c3.x, c3.y + 22);
      ctx.closePath();
      ctx.fill();

      // Central Grand Corridor star carpet tiles (gy = 8..9)
      for (let gx = 1; gx <= 22; gx++) {
        for (let gy = 8; gy <= 9; gy++) {
          const isCarpet = gx % 2 === 0;
          drawIsoTile(
            ctx,
            gx,
            gy,
            isCarpet ? '#581C87' : '#4C1D95',
            'rgba(253, 224, 71, 0.2)',
            'star_carpet'
          );
        }
      }

      // Render every Cutaway Room Floor, Ornate Cutaway Back Walls, Dynamic Props & Doorway
      for (const room of ROOMS) {
        const prog = s.rooms[room.id];
        const stats = getRoomStats(s, room.id);
        const isSelected = selectedRef.current === room.id;
        const roomTileKey =
          room.kind === 'training'
            ? 'lab_rune'
            : room.kind === 'production'
              ? 'star_carpet'
              : 'stone_floor';

        // Room floor tiles
        for (let gy = room.rect.y1; gy <= room.rect.y2; gy++) {
          for (let gx = room.rect.x1; gx <= room.rect.x2; gx++) {
            const tileFill = !prog.unlocked
              ? '#1E1B3A'
              : (gx + gy) % 2 === 0
                ? room.floorA
                : room.floorB;
            drawIsoTile(
              ctx,
              gx,
              gy,
              tileFill,
              isSelected ? 'rgba(253, 224, 71, 0.7)' : 'rgba(255, 255, 255, 0.08)',
              prog.unlocked ? roomTileKey : undefined
            );
          }
        }

        // Ornate Medieval Cutaway Back Walls (North-West & North-East edges of room)
        const wallH = 24;
        const nw = gridToIso(room.rect.x1 - 0.5, room.rect.y1 - 0.5);
        const ne = gridToIso(room.rect.x2 + 0.5, room.rect.y1 - 0.5);
        const sw = gridToIso(room.rect.x1 - 0.5, room.rect.y2 + 0.5);

        // Top-right back wall (y = y1)
        ctx.fillStyle = prog.unlocked ? room.wallTop : '#312E59';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y);
        ctx.lineTo(ne.x, ne.y);
        ctx.lineTo(ne.x, ne.y - wallH);
        ctx.lineTo(nw.x, nw.y - wallH);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#FDE047' : 'rgba(253, 224, 71, 0.45)';
        ctx.lineWidth = isSelected ? 2.5 : 1.2;
        ctx.stroke();

        // Top-left back wall (x = x1)
        ctx.fillStyle = prog.unlocked ? room.wallSide : '#231F44';
        ctx.beginPath();
        ctx.moveTo(nw.x, nw.y);
        ctx.lineTo(sw.x, sw.y);
        ctx.lineTo(sw.x, sw.y - wallH);
        ctx.lineTo(nw.x, nw.y - wallH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Glowing golden doorway marker
        const doorPos = gridToIso(room.door.gx, room.door.gy);
        ctx.fillStyle = prog.unlocked ? 'rgba(253, 224, 71, 0.35)' : 'rgba(148, 163, 184, 0.2)';
        ctx.beginPath();
        ctx.ellipse(doorPos.x, doorPos.y, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dynamic Interior Props (number of visible desks/cauldrons/golems = stats.seats!)
        if (prog.unlocked) {
          for (let i = 0; i < Math.min(stats.seats, room.seatSlots.length); i++) {
            const slot = room.seatSlots[i];
            drawRoomProp(ctx, room, slot.gx, slot.gy, nowSec);
          }
        }
      }

      // Depth-sorted Entities: Assigned Faculty Professors + 8-Direction Students
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      // Assigned Faculty Professors at their Room Lecterns
      for (const room of ROOMS) {
        if (!s.rooms[room.id].unlocked) continue;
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

      // 8-Direction Animated Gemini Cat Students
      for (const st of studentsRef.current) {
        const pos = gridToIso(st.gx, st.gy);
        const variant = CAT_VARIANT_MAP[st.variantId] ?? CAT_VARIANT_MAP.starlight;
        drawables.push({
          depth: pos.y + 6,
          draw: () => {
            ctx.save();
            ctx.translate(pos.x, pos.y);

            // Ground shadow
            ctx.fillStyle = 'rgba(10, 8, 28, 0.35)';
            ctx.beginPath();
            ctx.ellipse(0, 3, 12, 6, 0, 0, Math.PI * 2);
            ctx.fill();

            // Active magic circle underfoot during training/exam
            if (st.stage === 'training' || st.stage === 'examining' || st.stage === 'deploying') {
              ctx.strokeStyle = variant.palette[0];
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.ellipse(0, 3, 16 + Math.sin(nowSec * 6) * 2, 8, 0, 0, Math.PI * 2);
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
              40
            );

            // Wizard Hat upon Production graduation!
            if (st.hasWizardHat) {
              ctx.font = '15px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('🎓', 0, -40);
            }

            // Progress bar during training/exam/rest
            if (
              st.stage === 'training' ||
              st.stage === 'examining' ||
              st.stage === 'resting' ||
              st.stage === 'deploying'
            ) {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
              ctx.fillRect(-14, -44, 28, 5);
              ctx.fillStyle =
                st.stage === 'examining'
                  ? '#FACC15'
                  : st.stage === 'deploying'
                    ? '#38BDF8'
                    : variant.palette[0];
              ctx.fillRect(-13, -43, Math.max(2, 26 * Math.min(1, st.progress)), 3);
            }

            ctx.restore();
          },
        });
      }

      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

      // Ornate Medieval Room Title Banners & Congestion Badges (drawn on top of entities)
      for (const room of ROOMS) {
        const prog = s.rooms[room.id];
        const midGx = (room.rect.x1 + room.rect.x2) / 2;
        const midGy = (room.rect.y1 + room.rect.y2) / 2;
        const pos = gridToIso(midGx, midGy);
        const label = pickText(room.name, localeRef.current);
        const tag = prog.unlocked ? `Lv.${prog.outputLevel}` : `🔒 ${formatNumber(room.unlockCostGold)}G`;

        ctx.save();
        ctx.translate(pos.x, pos.y + (room.rect.y1 < 8 ? -58 : 44));
        ctx.font = '800 11.5px "Noto Sans TC", "Fredoka", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const iconW = 16;
        const labelW = ctx.measureText(label).width;
        const tagW = ctx.measureText(tag).width;
        const pillW = iconW + labelW + tagW + 24;

        ctx.fillStyle = prog.unlocked ? 'rgba(20, 15, 48, 0.92)' : 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(-pillW / 2, -12, pillW, 24, 12);
        ctx.fill();
        ctx.strokeStyle = selectedRef.current === room.id ? '#FDE047' : room.accent;
        ctx.lineWidth = selectedRef.current === room.id ? 2.4 : 1.5;
        ctx.stroke();

        let cursorX = -pillW / 2 + 10;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(room.icon, cursorX, 0);
        cursorX += iconW;
        ctx.fillText(label, cursorX, 0);
        cursorX += labelW + 6;
        ctx.fillStyle = '#FDE047';
        ctx.fillText(tag, cursorX, 0);

        if ((queuedInRoom[room.id] || 0) >= 2) {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(pillW / 2 + 6, -8, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.font = '900 13px sans-serif';
          ctx.fillText('!', pillW / 2 + 6, -7);
        }
        ctx.restore();
      }

      // Floating Coin / Exam / Production Popups
      for (const pop of popupsRef.current) {
        const pos = gridToIso(pop.gx, pop.gy);
        const alpha = Math.max(0, 1 - pop.age / 1.8);
        const rise = pop.age * 34;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 14px "Fredoka", "Noto Sans TC", sans-serif';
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

  // Pointer pan, zoom & grid room hit-test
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
    camRef.current.panX = Math.max(-360, Math.min(360, camRef.current.panX + dx));
    camRef.current.panY = Math.max(-240, Math.min(240, camRef.current.panY + dy));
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

    const centerIso = gridToIso(GRID_W / 2, GRID_H / 2);
    const baseScale = Math.min(rect.width / 1180, rect.height / 680);
    const scale = Math.max(0.46, Math.min(1.55, baseScale * camRef.current.zoom));
    const worldX = (sx - rect.width / 2 - camRef.current.panX) / scale + centerIso.x;
    const worldY = (sy - rect.height / 2 - camRef.current.panY) / scale + centerIso.y;
    const { gx, gy } = isoToGrid(worldX, worldY);

    const hit = ROOMS.find(
      (r) => gx >= r.rect.x1 - 0.6 && gx <= r.rect.x2 + 0.6 && gy >= r.rect.y1 - 0.6 && gy <= r.rect.y2 + 0.6
    );
    if (hit) {
      onSelectRoom(hit.id);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camRef.current.zoom = Math.max(0.65, Math.min(1.6, camRef.current.zoom + delta));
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
