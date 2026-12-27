import { GRID_H, GRID_W, ROOMS } from '../data/academyData';
import type { Dir8, GridPoint } from '../types';

/**
 * Walkable tile matrix for the 32x24 Grand Medieval Campus:
 *  - Outdoor Courtyard Garden walkways (gx = 2..7, gy = 11..22)
 *  - Main East-West Grand Corridor (gy = 16..17, gx = 2..29)
 *  - North Sanctum Corridor (gy = 8..10, gx = 12..24) + vertical connector (gx = 18..19, gy = 8..17)
 *  - All 8 Room interiors & doorway portals
 */
function buildWalkableGrid(): boolean[][] {
  const grid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );

  // Outdoor Courtyard Garden
  for (let gy = 11; gy <= 22; gy++) {
    for (let gx = 2; gx <= 7; gx++) {
      grid[gy][gx] = true;
    }
  }

  // Main East-West Grand Corridor
  for (let gx = 2; gx <= 29; gx++) {
    grid[16][gx] = true;
    grid[17][gx] = true;
  }

  // North Sanctum Corridor + Vertical Stairway Connector
  for (let gx = 9; gx <= 27; gx++) {
    grid[8][gx] = true;
    grid[9][gx] = true;
  }
  for (let gy = 8; gy <= 17; gy++) {
    grid[gy][19] = true;
  }

  // All 8 Rooms + Doors
  for (const r of ROOMS) {
    for (let gy = r.rect.y1; gy <= r.rect.y2; gy++) {
      for (let gx = r.rect.x1; gx <= r.rect.x2; gx++) {
        if (gy >= 0 && gy < GRID_H && gx >= 0 && gx < GRID_W) {
          grid[gy][gx] = true;
        }
      }
    }
    grid[r.door.gy][r.door.gx] = true;
  }

  return grid;
}

const WALKABLE_GRID = buildWalkableGrid();

function crossesRoomWall(ax: number, ay: number, bx: number, by: number): boolean {
  const findRoom = (x: number, y: number) =>
    ROOMS.find(
      (r) => x >= r.rect.x1 && x <= r.rect.x2 && y >= r.rect.y1 && y <= r.rect.y2
    );
  const rA = findRoom(ax, ay);
  const rB = findRoom(bx, by);
  if (rA && rB && rA.id !== rB.id) return true;

  if (rA && !rB) {
    return Math.abs(ax - rA.door.gx) > 1 || Math.abs(by - rA.door.gy) > 1;
  }
  if (!rA && rB) {
    return Math.abs(bx - rB.door.gx) > 1 || Math.abs(ay - rB.door.gy) > 1;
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

  while (open.length > 0) {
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
