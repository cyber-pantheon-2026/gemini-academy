import { GRID_H, GRID_W, ROOMS } from '../data/academyData';
import type { Dir8, GridPoint } from '../types';

/**
 * Walkable tile matrix for the 72x54 Grand Medieval Magic Academy City:
 *  - Grand East-West Boulevard (gy = 25..27, gx = 2..69)
 *  - North-South Grand Avenue (gx = 21..22 & 46..47, gy = 3..50)
 *  - North Sanctum / AGI Corridor (gy = 15..17, gx = 21..69)
 *  - South Plaza Corridor (gy = 35..37, gx = 21..52)
 *  - All 15 Room interiors & doorway portals
 */
export function isDoubleDoorRoom(roomId: string): boolean {
  return roomId === 'lounge' || roomId === 'exam' || roomId === 'production';
}

function buildWalkableGrid(): boolean[][] {
  const grid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );

  // Grand East-West Boulevard extending all the way to the map's NW edge (gx = 0..69, gy = 25..27)
  for (let gx = 0; gx <= 69; gx++) {
    grid[25][gx] = true;
    grid[26][gx] = true;
    grid[27][gx] = true;
  }

  // North Corridor (gy = 15..17)
  for (let gx = 21; gx <= 69; gx++) {
    grid[15][gx] = true;
    grid[16][gx] = true;
    grid[17][gx] = true;
  }

  // South Plaza & Southeast Grand Library Corridor (gy = 35..37, gx = 21..69)
  for (let gx = 21; gx <= 69; gx++) {
    grid[35][gx] = true;
    grid[36][gx] = true;
    grid[37][gx] = true;
  }

  // Southeast Library mid-aisle (gy = 44, gx = 47..69)
  for (let gx = 47; gx <= 69; gx++) {
    grid[44][gx] = true;
  }

  // Grand Entrance Foyer open floor (gx = 14..21, gy = 21..31)
  for (let gy = 21; gy <= 31; gy++) {
    for (let gx = 14; gx <= 21; gx++) {
      grid[gy][gx] = true;
    }
  }

  // Vertical Avenues connecting all wings (gx = 21..22, gx = 46..47)
  for (let gy = 3; gy <= 50; gy++) {
    grid[gy][21] = true;
    grid[gy][22] = true;
    grid[gy][46] = true;
    grid[gy][47] = true;
  }

  // All 15 Room interiors + doors
  for (const r of ROOMS) {
    for (let gy = r.rect.y1; gy <= r.rect.y2; gy++) {
      for (let gx = r.rect.x1; gx <= r.rect.x2; gx++) {
        if (gy >= 0 && gy < GRID_H && gx >= 0 && gx < GRID_W) {
          grid[gy][gx] = true;
        }
      }
    }
    grid[r.door.gy][r.door.gx] = true;
    if (isDoubleDoorRoom(r.id) && r.door.gx + 1 < GRID_W) {
      grid[r.door.gy][r.door.gx + 1] = true;
    }
  }

  return grid;
}

const WALKABLE_GRID = buildWalkableGrid();

export function isWalkableTile(gx: number, gy: number): boolean {
  if (gy < 0 || gy >= GRID_H || gx < 0 || gx >= GRID_W) return false;
  return Boolean(WALKABLE_GRID[gy]?.[gx]);
}

export const CROSSROADS_PLAZAS = [
  { cx: 21.5, cy: 26, r: 2.6 },
  { cx: 46.5, cy: 26, r: 2.8 },
  { cx: 46.5, cy: 16, r: 2.8 },
  { cx: 46.5, cy: 36, r: 2.8 },
];

export function isInsideCrossroadsPlaza(gx: number, gy: number): boolean {
  return CROSSROADS_PLAZAS.some(
    (p) => Math.abs(gx - p.cx) <= p.r && Math.abs(gy - p.cy) <= p.r
  );
}

/**
 * STRICT v2.7 Wall-Collision Enforcement (ZERO wall clipping!):
 *  - Rooms NEVER allow diagonal entry/exit across walls.
 *  - Admissions Hall allows open south-edge entry (gy = y2 <-> y2+1).
 *  - Every other room ONLY allows orthogonal passage through its exact doorway column/row!
 */
export function crossesRoomWall(ax: number, ay: number, bx: number, by: number): boolean {
  const findRoom = (x: number, y: number) =>
    ROOMS.find(
      (r) =>
        x >= r.rect.x1 &&
        x <= r.rect.x2 &&
        y >= r.rect.y1 &&
        y <= r.rect.y2 &&
        !isInsideCrossroadsPlaza(x, y)
    );
  const rA = findRoom(ax, ay);
  const rB = findRoom(bx, by);
  if (rA && rB && rA.id !== rB.id) return true;

  const isDiagonal = ax !== bx && ay !== by;
  const checkPortal = (r: (typeof ROOMS)[number], inX: number, inY: number, outX: number, outY: number) => {
    if (isDiagonal) return true; // Never clip diagonally through walls or doorframes!
    if (r.kind === 'admissions') {
      // Admissions is open-front along its south corridor border (y2 <-> y2+1)
      return !(inY === r.rect.y2 && outY === r.rect.y2 + 1 && inX === outX);
    }
    // South or North doorway (supports both 1-tile classroom doors & 2-tile double doors for Dining/Exam/Production!)
    const isDoorCol = (x: number) =>
      x === r.door.gx || (isDoubleDoorRoom(r.id) && x === r.door.gx + 1);
    if (r.door.gy > r.rect.y2) {
      return !(isDoorCol(inX) && inX === outX && inY === r.rect.y2 && outY === r.door.gy);
    }
    if (r.door.gy < r.rect.y1) {
      return !(isDoorCol(inX) && inX === outX && inY === r.rect.y1 && outY === r.door.gy);
    }
    // West or East doorway
    if (r.door.gx < r.rect.x1) {
      return !(inY === r.door.gy && outY === r.door.gy && inX === r.rect.x1 && outX === r.door.gx);
    }
    return !(inY === r.door.gy && outY === r.door.gy && inX === r.rect.x2 && outX === r.door.gx);
  };

  if (rA && !rB) return checkPortal(rA, ax, ay, bx, by);
  if (!rA && rB) return checkPortal(rB, bx, by, ax, ay);
  return false;
}

export function doesPathCrossAnyWall(path: GridPoint[]): boolean {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (crossesRoomWall(Math.round(a.gx), Math.round(a.gy), Math.round(b.gx), Math.round(b.gy))) {
      return true;
    }
  }
  return false;
}

const DIRS_8: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

export function findGridPath(start: GridPoint, goal: GridPoint): GridPoint[] {
  const sx = Math.max(0, Math.min(GRID_W - 1, Math.round(start.gx)));
  const sy = Math.max(0, Math.min(GRID_H - 1, Math.round(start.gy)));
  const gx = Math.max(0, Math.min(GRID_W - 1, Math.round(goal.gx)));
  const gy = Math.max(0, Math.min(GRID_H - 1, Math.round(goal.gy)));

  if (sx === gx && sy === gy) return [{ gx, gy }];

  const key = (x: number, y: number) => y * GRID_W + x;
  const open: number[] = [key(sx, sy)];
  const inOpen = new Set<number>(open);
  const closed = new Set<number>();
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[key(sx, sy), 0]]);
  const fScore = new Map<number, number>([
    [key(sx, sy), Math.hypot(gx - sx, gy - sy)],
  ]);

  let guard = 0;
  while (open.length > 0 && guard < 2400) {
    guard++;
    let bestIdx = 0;
    let bestF = fScore.get(open[0]) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(open[i]) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }
    const curr = open.splice(bestIdx, 1)[0];
    inOpen.delete(curr);

    const cx = curr % GRID_W;
    const cy = Math.floor(curr / GRID_W);

    if (cx === gx && cy === gy) {
      const path: GridPoint[] = [];
      let curKey: number | undefined = curr;
      while (curKey !== undefined && curKey !== key(sx, sy)) {
        path.push({ gx: curKey % GRID_W, gy: Math.floor(curKey / GRID_W) });
        curKey = cameFrom.get(curKey);
      }
      path.reverse();
      return path;
    }

    closed.add(curr);
    const currG = gScore.get(curr) ?? Infinity;

    for (const [dx, dy, stepCost] of DIRS_8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
      if (!WALKABLE_GRID[ny][nx]) continue;
      if (crossesRoomWall(cx, cy, nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        if (
          !WALKABLE_GRID[cy][nx] ||
          !WALKABLE_GRID[ny][cx] ||
          crossesRoomWall(cx, cy, nx, cy) ||
          crossesRoomWall(cx, cy, cx, ny)
        ) {
          continue;
        }
      }

      const nKey = key(nx, ny);
      if (closed.has(nKey)) continue;

      const tentativeG = currG + stepCost;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, curr);
        gScore.set(nKey, tentativeG);
        fScore.set(nKey, tentativeG + Math.hypot(gx - nx, gy - ny));
        if (!inOpen.has(nKey)) {
          open.push(nKey);
          inOpen.add(nKey);
        }
      }
    }
  }

  return [{ gx, gy }];
}

export function vectorToDir8(dxGrid: number, dyGrid: number): Dir8 {
  const sx = dxGrid - dyGrid;
  const sy = (dxGrid + dyGrid) * 0.5;
  if (Math.hypot(sx, sy) < 1e-4) return 'S';
  const angle = Math.atan2(sy, sx);
  const octant = Math.round(angle / (Math.PI / 4));
  const map: Record<number, Dir8> = {
    0: 'E',
    1: 'SE',
    2: 'S',
    3: 'SW',
    4: 'W',
    '-4': 'W',
    '-3': 'NW',
    '-2': 'N',
    '-1': 'NE',
  };
  return map[octant] ?? 'S';
}
