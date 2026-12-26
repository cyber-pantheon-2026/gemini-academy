import React, { useEffect, useRef } from 'react';
import {
  CAT_VARIANT_MAP,
  FACILITIES,
  FACILITY_MAP,
} from '../data/academyData';
import { getFacilityStats } from '../engine/simulation';
import { pickText } from '../i18n';
import type {
  AcademySave,
  CampusStudentVisual,
  CatVariantId,
  DaylightPhase,
  FacilityId,
  FloatingPopup,
  Locale,
} from '../types';

interface CampusCanvasProps {
  save: AcademySave;
  locale: Locale;
  daylight: DaylightPhase;
  selectedFacilityId: FacilityId | null;
  onSelectFacility: (id: FacilityId) => void;
  onStudentGraduated: (variantId: CatVariantId, bonusGold: number, earnedGem: boolean) => void;
  onSnackServed: (gold: number) => void;
  onCongestionChange?: (congestedIds: FacilityId[]) => void;
}

const TILE_W = 112;
const TILE_H = 56;

function gridToIso(gx: number, gy: number): { x: number; y: number } {
  return {
    x: (gx - gy) * (TILE_W / 2),
    y: (gx + gy) * (TILE_H / 2),
  };
}

const SKY_THEMES: Record<
  DaylightPhase,
  { top: string; bottom: string; lawnA: string; lawnB: string; path: string; starAlpha: number; glow: string }
> = {
  dawn: {
    top: '#3B2667',
    bottom: '#F9A8D4',
    lawnA: '#86EFAC',
    lawnB: '#6EE7B7',
    path: '#FDE68A',
    starAlpha: 0.35,
    glow: 'rgba(253, 224, 71, 0.25)',
  },
  day: {
    top: '#38BDF8',
    bottom: '#BAE6FD',
    lawnA: '#86EFAC',
    lawnB: '#4ADE80',
    path: '#FEF3C7',
    starAlpha: 0,
    glow: 'rgba(255, 255, 255, 0.15)',
  },
  dusk: {
    top: '#312E81',
    bottom: '#FB923C',
    lawnA: '#65A30D',
    lawnB: '#4D7C0F',
    path: '#FCD34D',
    starAlpha: 0.45,
    glow: 'rgba(251, 146, 60, 0.28)',
  },
  night: {
    top: '#0F172A',
    bottom: '#312E81',
    lawnA: '#1E3A5F',
    lawnB: '#1E293B',
    path: '#475569',
    starAlpha: 0.95,
    glow: 'rgba(139, 92, 246, 0.32)',
  },
};

export const CampusCanvas: React.FC<CampusCanvasProps> = ({
  save,
  locale,
  daylight,
  selectedFacilityId,
  onSelectFacility,
  onStudentGraduated,
  onSnackServed,
  onCongestionChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveRef = useRef(save);
  const localeRef = useRef(locale);
  const daylightRef = useRef(daylight);
  const selectedRef = useRef(selectedFacilityId);
  const gradCbRef = useRef(onStudentGraduated);
  const snackCbRef = useRef(onSnackServed);
  const congestionCbRef = useRef(onCongestionChange);

  saveRef.current = save;
  localeRef.current = locale;
  daylightRef.current = daylight;
  selectedRef.current = selectedFacilityId;
  gradCbRef.current = onStudentGraduated;
  snackCbRef.current = onSnackServed;
  congestionCbRef.current = onCongestionChange;

  const camRef = useRef({
    panX: 0,
    panY: -10,
    zoom: 1,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });

  const spritesRef = useRef<Partial<Record<CatVariantId, HTMLImageElement>>>({});
  const buildingSpritesRef = useRef<Partial<Record<FacilityId, HTMLImageElement>>>({});
  const studentsRef = useRef<CampusStudentVisual[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const nextIdRef = useRef(1);
  const spawnTimerRef = useRef(0);
  const snackTimerRef = useRef(0);

  // Preload Game Artist cat student & building sprites cleanly
  useEffect(() => {
    for (const id of Object.keys(CAT_VARIANT_MAP) as CatVariantId[]) {
      const def = CAT_VARIANT_MAP[id];
      if (!def.spriteUrl) continue;
      const img = new Image();
      img.src = def.spriteUrl;
      img.onload = () => {
        spritesRef.current[id] = img;
      };
    }
    for (const fac of FACILITIES) {
      if (!fac.spriteUrl) continue;
      const img = new Image();
      img.src = fac.spriteUrl;
      img.onload = () => {
        buildingSpritesRef.current[fac.id] = img;
      };
    }
  }, []);

  // Main animation & simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let lastTime = performance.now();

    // Seed 4 initial students on campus immediately so the screen feels alive on first frame!
    if (studentsRef.current.length === 0) {
      const initialVariants: CatVariantId[] = ['starlight', 'carbon', 'hydrogen', 'neon'];
      initialVariants.forEach((v, i) => {
        const cls = FACILITY_MAP.class_elements;
        studentsRef.current.push({
          id: nextIdRef.current++,
          variantId: v,
          gx: 1.5 + i * 0.45,
          gy: 4.2 - i * 0.4,
          targetGx: cls.gx + (i - 1.5) * 0.25,
          targetGy: cls.gy + 0.3,
          state: 'entering',
          facilityId: 'class_elements',
          progress: 0,
          durationSec: 4.5,
          hasWizardHat: false,
          bobOffset: i * 1.4,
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

    const addPopup = (gx: number, gy: number, text: string, color: string) => {
      popupsRef.current.push({
        id: nextIdRef.current++,
        gx,
        gy,
        text,
        color,
        age: 0,
      });
      if (popupsRef.current.length > 28) popupsRef.current.shift();
    };

    const pickUnlockedClassroom = (s: AcademySave): FacilityId => {
      const rooms = FACILITIES.filter(
        (f) => f.kind === 'classroom' && s.facilities[f.id].unlocked
      );
      if (rooms.length === 0) return 'class_elements';
      // Prefer least-crowded unlocked classroom
      let best = rooms[0];
      let bestLoad = Infinity;
      for (const r of rooms) {
        const count = studentsRef.current.filter((st) => st.facilityId === r.id).length;
        const cap = getFacilityStats(s, r.id).seats;
        const load = count / Math.max(1, cap);
        if (load < bestLoad) {
          bestLoad = load;
          best = r;
        }
      }
      return best.id;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      const s = saveRef.current;
      const cam = camRef.current;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const theme = SKY_THEMES[daylightRef.current];

      // 1. Spawn new students at Gate
      const gateStats = getFacilityStats(s, 'gate');
      const spawnInterval = Math.max(1.1, gateStats.durationSec * 0.72);
      spawnTimerRef.current += dt;
      const maxVisualStudents = Math.min(24, 6 + Object.values(s.facilities).filter((f) => f.unlocked).length * 2);

      if (spawnTimerRef.current >= spawnInterval && studentsRef.current.length < maxVisualStudents) {
        spawnTimerRef.current = 0;
        const variants = s.unlockedVariants.length > 0 ? s.unlockedVariants : (['starlight'] as CatVariantId[]);
        const variantId = variants[Math.floor(Math.random() * variants.length)];
        const targetRoom = pickUnlockedClassroom(s);
        const roomDef = FACILITY_MAP[targetRoom];
        const gateDef = FACILITY_MAP.gate;
        studentsRef.current.push({
          id: nextIdRef.current++,
          variantId,
          gx: gateDef.gx - 0.3,
          gy: gateDef.gy + 0.3,
          targetGx: roomDef.gx + (Math.random() - 0.5) * 0.5,
          targetGy: roomDef.gy + 0.35 + (Math.random() - 0.5) * 0.35,
          state: 'entering',
          facilityId: targetRoom,
          progress: 0,
          durationSec: getFacilityStats(s, targetRoom).durationSec,
          hasWizardHat: false,
          bobOffset: Math.random() * Math.PI * 2,
        });
      }

      // 2. Snack Bar periodic visual revenue popups
      if (s.facilities.snackbar.unlocked) {
        snackTimerRef.current += dt;
        if (snackTimerRef.current >= 2.2) {
          snackTimerRef.current = 0;
          const snackStats = getFacilityStats(s, 'snackbar');
          const earned = Math.max(4, Math.round(snackStats.tuitionGold * 0.45));
          snackCbRef.current(earned);
          const sb = FACILITY_MAP.snackbar;
          addPopup(sb.gx, sb.gy - 0.4, `+${earned}G 🍜`, '#FDE047');
        }
      }

      // 3. Update student agents & track queue congestion
      const studyingCount: Partial<Record<FacilityId, number>> = {};
      const queuedCount: Partial<Record<FacilityId, number>> = {};

      for (const st of studentsRef.current) {
        if (st.state === 'studying') {
          studyingCount[st.facilityId] = (studyingCount[st.facilityId] || 0) + 1;
        } else if (st.state === 'queuing') {
          queuedCount[st.facilityId] = (queuedCount[st.facilityId] || 0) + 1;
        }
      }

      const nextStudents: CampusStudentVisual[] = [];
      for (const st of studentsRef.current) {
        const dx = st.targetGx - st.gx;
        const dy = st.targetGy - st.gy;
        const dist = Math.hypot(dx, dy);
        const walkSpeed = 1.65;

        if (dist > 0.08) {
          st.gx += (dx / dist) * Math.min(dist, walkSpeed * dt);
          st.gy += (dy / dist) * Math.min(dist, walkSpeed * dt);
          nextStudents.push(st);
          continue;
        }

        // Arrived at target!
        if (st.state === 'entering') {
          const cap = getFacilityStats(s, st.facilityId).seats;
          const active = studyingCount[st.facilityId] || 0;
          if (active < cap) {
            st.state = 'studying';
            st.progress = 0;
            st.durationSec = getFacilityStats(s, st.facilityId).durationSec;
            studyingCount[st.facilityId] = active + 1;
          } else {
            st.state = 'queuing';
            queuedCount[st.facilityId] = (queuedCount[st.facilityId] || 0) + 1;
          }
        } else if (st.state === 'queuing') {
          const cap = getFacilityStats(s, st.facilityId).seats;
          const active = studyingCount[st.facilityId] || 0;
          if (active < cap) {
            st.state = 'studying';
            st.progress = 0;
            st.durationSec = getFacilityStats(s, st.facilityId).durationSec;
            studyingCount[st.facilityId] = active + 1;
          }
        } else if (st.state === 'studying') {
          st.progress += dt / Math.max(1.2, st.durationSec);
          if (st.progress >= 1) {
            const roomStats = getFacilityStats(s, st.facilityId);
            const variantMult = CAT_VARIANT_MAP[st.variantId]?.tuitionMultiplier ?? 1;
            const tuition = Math.round(roomStats.tuitionGold * variantMult);
            addPopup(st.gx, st.gy - 0.3, `+${tuition}G`, '#FACC15');

            // Route to Snack Bar or Dorm if unlocked (50% chance), otherwise straight to Graduation Arch!
            if (s.facilities.snackbar.unlocked && Math.random() < 0.45) {
              const sb = FACILITY_MAP.snackbar;
              st.state = 'dining';
              st.facilityId = 'snackbar';
              st.targetGx = sb.gx + (Math.random() - 0.5) * 0.45;
              st.targetGy = sb.gy + 0.35;
              st.progress = 0;
              st.durationSec = 2.6;
            } else if (s.facilities.dorm.unlocked && Math.random() < 0.4) {
              const dm = FACILITY_MAP.dorm;
              st.state = 'resting';
              st.facilityId = 'dorm';
              st.targetGx = dm.gx + (Math.random() - 0.5) * 0.45;
              st.targetGy = dm.gy + 0.35;
              st.progress = 0;
              st.durationSec = 2.6;
            } else {
              const arch = FACILITY_MAP.arch;
              st.state = 'graduating';
              st.facilityId = 'arch';
              st.targetGx = arch.gx;
              st.targetGy = arch.gy + 0.25;
              st.progress = 0;
              st.durationSec = 1.6;
            }
          }
        } else if (st.state === 'dining' || st.state === 'resting') {
          st.progress += dt / Math.max(1.2, st.durationSec);
          if (st.progress >= 1) {
            const arch = FACILITY_MAP.arch;
            st.state = 'graduating';
            st.facilityId = 'arch';
            st.targetGx = arch.gx;
            st.targetGy = arch.gy + 0.25;
            st.progress = 0;
            st.durationSec = 1.5;
          }
        } else if (st.state === 'graduating') {
          st.progress += dt / Math.max(1.0, st.durationSec);
          if (st.progress >= 1) {
            st.hasWizardHat = true;
            st.state = 'leaving';
            st.targetGx = 9.0;
            st.targetGy = 6.8;
            const archStats = getFacilityStats(s, 'arch');
            const variantMult = CAT_VARIANT_MAP[st.variantId]?.tuitionMultiplier ?? 1;
            const gradGold = Math.round(archStats.tuitionGold * variantMult);
            const earnedGem = Math.random() < 0.26;
            gradCbRef.current(st.variantId, gradGold, earnedGem);
            addPopup(
              st.gx,
              st.gy - 0.5,
              earnedGem ? `🎓 +${gradGold}G +1💎` : `🎓 +${gradGold}G`,
              earnedGem ? '#38BDF8' : '#FDE047'
            );
          }
        } else if (st.state === 'leaving') {
          // Student finished graduation parade -> remove cleanly
          continue;
        }
        nextStudents.push(st);
      }
      studentsRef.current = nextStudents;

      // Update floating popups
      popupsRef.current = popupsRef.current
        .map((p) => ({ ...p, age: p.age + dt }))
        .filter((p) => p.age < 1.7);

      // Report congested facilities
      const congestedIds = FACILITIES.filter(
        (f) => f.kind === 'classroom' && (queuedCount[f.id] || 0) >= 2
      ).map((f) => f.id);
      if (congestionCbRef.current && Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500)) {
        congestionCbRef.current(congestedIds);
      }

      // ── RENDER 2.5D ISOMETRIC CAMPUS ──
      // Sky backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, theme.top);
      skyGrad.addColorStop(1, theme.bottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Twinkling stars in dusk / night / dawn
      if (theme.starAlpha > 0) {
        ctx.save();
        for (let i = 0; i < 42; i++) {
          const sx = ((i * 197.3) % 1) * width;
          const sy = ((i * 73.7) % 0.55) * height;
          const twinkle = 0.45 + 0.55 * Math.sin(now * 0.002 + i * 1.9);
          ctx.fillStyle = `rgba(255, 251, 235, ${(theme.starAlpha * twinkle).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, (i % 3 === 0 ? 2.1 : 1.3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Apply camera transform (centered on campus midpoint gx=4.5, gy=4.2)
      const centerIso = gridToIso(4.5, 4.2);
      const baseScale = Math.min(width / 960, height / 620);
      const scale = Math.max(0.55, Math.min(1.65, baseScale * cam.zoom));

      ctx.save();
      ctx.translate(width / 2 + cam.panX, height / 2 + cam.panY);
      ctx.scale(scale, scale);
      ctx.translate(-centerIso.x, -centerIso.y);

      // Floating island base cliff shadow
      const islandCorners = [
        gridToIso(0.2, 0.8),
        gridToIso(8.8, 0.8),
        gridToIso(8.8, 7.6),
        gridToIso(0.2, 7.6),
      ];
      ctx.save();
      ctx.fillStyle = daylightRef.current === 'night' ? '#0F172A' : '#5B4636';
      ctx.beginPath();
      ctx.moveTo(islandCorners[0].x, islandCorners[0].y + 24);
      ctx.lineTo(islandCorners[1].x, islandCorners[1].y + 24);
      ctx.lineTo(islandCorners[2].x, islandCorners[2].y + 28);
      ctx.lineTo(islandCorners[3].x, islandCorners[3].y + 28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Isometric grass checkerboard tiles
      for (let gx = 0; gx < 9; gx++) {
        for (let gy = 1; gy < 8; gy++) {
          const p0 = gridToIso(gx, gy);
          const p1 = gridToIso(gx + 1, gy);
          const p2 = gridToIso(gx + 1, gy + 1);
          const p3 = gridToIso(gx, gy + 1);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.fillStyle = (gx + gy) % 2 === 0 ? theme.lawnA : theme.lawnB;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Cobblestone campus walkways connecting Gate -> Classrooms -> Snack Bar -> Arch
      const drawWalkway = (ax: number, ay: number, bx: number, by: number) => {
        const a = gridToIso(ax, ay);
        const b = gridToIso(bx, by);
        ctx.save();
        ctx.strokeStyle = theme.path;
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(180, 145, 95, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.stroke();
        ctx.restore();
      };
      drawWalkway(1.2, 4.5, 4.5, 3.6);
      drawWalkway(4.5, 3.6, 2.8, 2.4);
      drawWalkway(4.5, 3.6, 4.8, 1.8);
      drawWalkway(4.5, 3.6, 6.6, 2.5);
      drawWalkway(4.5, 3.6, 6.4, 4.6);
      drawWalkway(4.5, 3.6, 4.8, 6.5);
      drawWalkway(2.3, 6.2, 4.8, 6.5);
      drawWalkway(4.8, 6.5, 7.7, 6.0);

      // Depth-sort buildings + students by isometric Y
      type Drawable = { depth: number; draw: () => void };
      const drawables: Drawable[] = [];

      // Buildings
      for (const fac of FACILITIES) {
        const pos = gridToIso(fac.gx, fac.gy);
        const prog = s.facilities[fac.id];
        const isSelected = selectedRef.current === fac.id;
        const isCongested = (queuedCount[fac.id] || 0) >= 2;

        drawables.push({
          depth: pos.y,
          draw: () => {
            ctx.save();
            ctx.translate(pos.x, pos.y);

            // Selection magic ring
            if (isSelected) {
              ctx.save();
              ctx.strokeStyle = '#FDE047';
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.ellipse(0, 6, 62, 31, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            if (!prog.unlocked) {
              // Locked construction plot
              ctx.fillStyle = 'rgba(30, 41, 59, 0.52)';
              ctx.beginPath();
              ctx.ellipse(0, 4, 52, 26, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
              ctx.setLineDash([6, 4]);
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.setLineDash([]);

              ctx.font = '700 22px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = '#E2E8F0';
              ctx.fillText('🔒', 0, -6);

              ctx.font = '700 12px "Noto Sans TC", sans-serif';
              ctx.fillStyle = '#FDE047';
              ctx.fillText(`${fac.unlockCostGold}G`, 0, 16);
              ctx.restore();
              return;
            }

            // Ground shadow
            ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
            ctx.beginPath();
            ctx.ellipse(0, 10, 56, 28, 0, 0, Math.PI * 2);
            ctx.fill();

            const h = fac.kind === 'gate' || fac.kind === 'arch' ? 38 : 44 + Math.min(14, prog.level * 2);
            const bSprite = buildingSpritesRef.current[fac.id];

            if (bSprite && bSprite.complete && bSprite.naturalWidth > 0) {
              // Hand-painted isometric building sprite from Game Artist!
              ctx.drawImage(bSprite, -66, -104, 132, 124);
            } else {
              // Isometric 2.5D cute magical building body
              // Left wall
              ctx.fillStyle = fac.wallColor;
              ctx.beginPath();
              ctx.moveTo(-44, -4);
              ctx.lineTo(0, 18);
              ctx.lineTo(0, 18 - h);
              ctx.lineTo(-44, -4 - h);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = '#1E1B4B';
              ctx.lineWidth = 2;
              ctx.stroke();

              // Right wall (slightly shaded)
              ctx.fillStyle = '#CBD5E1';
              ctx.beginPath();
              ctx.moveTo(0, 18);
              ctx.lineTo(44, -4);
              ctx.lineTo(44, -4 - h);
              ctx.lineTo(0, 18 - h);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              // Glowing magical windows (brighter at night!)
              ctx.fillStyle = daylightRef.current === 'night' ? '#FDE047' : '#38BDF8';
              ctx.fillRect(-30, -h + 8, 12, 14);
              ctx.fillRect(16, -h + 8, 12, 14);

              // Pointed wizard roof / spire
              ctx.fillStyle = fac.roofColor;
              ctx.beginPath();
              ctx.moveTo(-50, -4 - h);
              ctx.lineTo(0, 22 - h);
              ctx.lineTo(50, -4 - h);
              ctx.lineTo(0, -34 - h);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = '#1E1B4B';
              ctx.lineWidth = 2.2;
              ctx.stroke();

              // Roof accent stripe + floating star icon
              ctx.fillStyle = fac.accent;
              ctx.beginPath();
              ctx.arc(0, -24 - h, 15, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#1E1B4B';
              ctx.lineWidth = 2;
              ctx.stroke();

              ctx.font = '18px sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(fac.icon, 0, -24 - h);
            }

            // Label pill below building (always centered cleanly for both PNG & procedural buildings)
            const label = pickText(fac.name, localeRef.current);
            const lvlText = `Lv.${prog.level}`;
            ctx.font = '700 12px "Noto Sans TC", "Fredoka", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const labelW = ctx.measureText(label).width;
            const lvlW = ctx.measureText(lvlText).width;
            const gap = 6;
            const totalTextW = labelW + gap + lvlW;
            const pillW = totalTextW + 20;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.beginPath();
            ctx.roundRect(-pillW / 2, 22, pillW, 24, 12);
            ctx.fill();
            ctx.strokeStyle = fac.accent;
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(label, -totalTextW / 2, 34);
            ctx.fillStyle = '#FDE047';
            ctx.fillText(lvlText, -totalTextW / 2 + labelW + gap, 34);
            ctx.textAlign = 'center';

            // Congestion exclamation badge!
            if (isCongested) {
              const bounce = Math.sin(now * 0.008) * 4;
              ctx.fillStyle = '#EF4444';
              ctx.beginPath();
              ctx.arc(36, -34 - h + bounce, 13, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '900 16px sans-serif';
              ctx.fillText('!', 36, -33 - h + bounce);
            }

            ctx.restore();
          },
        });
      }

      // Students
      for (const st of studentsRef.current) {
        const pos = gridToIso(st.gx, st.gy);
        const variant = CAT_VARIANT_MAP[st.variantId] ?? CAT_VARIANT_MAP.starlight;
        const sprite = spritesRef.current[st.variantId];

        drawables.push({
          depth: pos.y + 8,
          draw: () => {
            const bob = Math.abs(Math.sin(now * 0.007 + st.bobOffset)) * 5;
            ctx.save();
            ctx.translate(pos.x, pos.y);

            // Ground shadow
            ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
            ctx.beginPath();
            ctx.ellipse(0, 4, 14, 7, 0, 0, Math.PI * 2);
            ctx.fill();

            // Magic aura ring when studying
            if (st.state === 'studying') {
              ctx.strokeStyle = variant.palette[0];
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(0, 4, 18 + Math.sin(now * 0.01) * 2, 9, 0, 0, Math.PI * 2);
              ctx.stroke();
            }

            if (sprite && sprite.complete && sprite.naturalWidth > 0) {
              ctx.drawImage(sprite, -22, -40 - bob, 44, 44);
            } else {
              // Crisp procedural Q-cat fallback
              const grad = ctx.createLinearGradient(-12, -30, 12, 0);
              grad.addColorStop(0, variant.palette[0]);
              grad.addColorStop(0.5, variant.palette[1]);
              grad.addColorStop(1, variant.palette[2]);
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(0, -14 - bob, 14, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#1E1B4B';
              ctx.lineWidth = 2;
              ctx.stroke();
            }

            // Wizard graduation hat!
            if (st.hasWizardHat) {
              ctx.font = '16px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('🎓', 0, -44 - bob);
            }

            // Study progress bar
            if (st.state === 'studying' || st.state === 'dining' || st.state === 'resting') {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
              ctx.fillRect(-16, -48 - bob, 32, 5);
              ctx.fillStyle = variant.palette[0];
              ctx.fillRect(-15, -47 - bob, Math.max(2, 30 * Math.min(1, st.progress)), 3);
            }

            ctx.restore();
          },
        });
      }

      drawables.sort((a, b) => a.depth - b.depth);
      for (const d of drawables) d.draw();

      // Floating coin / graduation popups
      for (const pop of popupsRef.current) {
        const pos = gridToIso(pop.gx, pop.gy);
        const alpha = Math.max(0, 1 - pop.age / 1.7);
        const rise = pop.age * 36;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 15px "Fredoka", "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3.5;
        ctx.strokeText(pop.text, pos.x, pos.y - 45 - rise);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pos.x, pos.y - 45 - rise);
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

  // Pointer drag-to-pan, wheel zoom & hit-testing buildings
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
    camRef.current.panX = Math.max(-280, Math.min(280, camRef.current.panX + dx));
    camRef.current.panY = Math.max(-200, Math.min(200, camRef.current.panY + dy));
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

    const centerIso = gridToIso(4.5, 4.2);
    const baseScale = Math.min(rect.width / 960, rect.height / 620);
    const scale = Math.max(0.55, Math.min(1.65, baseScale * camRef.current.zoom));
    const worldX = (sx - rect.width / 2 - camRef.current.panX) / scale + centerIso.x;
    const worldY = (sy - rect.height / 2 - camRef.current.panY) / scale + centerIso.y;

    let closest: FacilityId | null = null;
    let minDist = 66;
    for (const fac of FACILITIES) {
      const pos = gridToIso(fac.gx, fac.gy);
      const d = Math.hypot(worldX - pos.x, worldY - (pos.y - 18));
      if (d < minDist) {
        minDist = d;
        closest = fac.id;
      }
    }
    if (closest) {
      onSelectFacility(closest);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    camRef.current.zoom = Math.max(0.7, Math.min(1.55, camRef.current.zoom + delta));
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
