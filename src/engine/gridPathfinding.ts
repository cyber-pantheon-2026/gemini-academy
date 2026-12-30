import { GRID_H, GRID_W, ROOMS } from '../data/academyData';
import type { Dir8, GridPoint } from '../types';

/**
 * v4.1 True 1-Tile Solid Wall Grid (76x58 Grand Medieval Magic Academy City):
 *  - Every room interior [x1..x2, y1..y2] is surrounded by a REAL 1-tile solid masonry wall ring
 *    at x = x1-1, x = x2+1, y = y1-1, y = y2+1 (unwalkable in A*, capped with tile_wall_cap_solid.png).
 *  - Adjacent rooms share a genuine 1-tile solid divider wall (e.g. x=35 between Admissions & Pre-Training).
 *  - Doorways carve 1-tile (classroom) or 2-tile (Dining/Exam/Production) or 3-tile (Admissions grand archway)
 *    walkable passages directly through the 1-tile solid wall!
 *  - Grand East-West Boulevard (gy = 27..29), North Corridor (gy = 15..17), South Corridor (gy = 39..41),
 *    Vertical Avenues (gx = 21..22 & gx = 48..49), and Grand Entrance Foyer (gx = 14..20, gy = 23..33).
 */
export function isDoubleDoorRoom(roomId: string): boolean {
  return roomId === 'lounge' || roomId === 'exam' || roomId === 'production';
}

export const CROSSROADS_PLAZAS = [
  { cx: 21.5, cy: 26.5, r: 2.6 },
  { cx: 47.5, cy: 26.5, r: 2.6 },
  { cx: 47.5, cy: 15.5, r: 2.6 },
  { cx: 47.5, cy: 37.5, r: 2.6 },
];

export function isInsideCrossroadsPlaza(gx: number, gy: number): boolean {
  return CROSSROADS_PLAZAS.some(
    (p) => Math.abs(gx - p.cx) <= p.r && Math.abs(gy - p.cy) <= p.r
  );
}

function buildDoorwayAndWallGrids(): {
  doorwayGrid: boolean[][];
  solidWallGrid: boolean[][];
  solidWallCells: Array<{ gx: number; gy: number }>;
  walkableGrid: boolean[][];
} {
  const doorwayGrid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );
  const solidWallGrid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );
  const interiorGrid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );
  const walkableGrid: boolean[][] = Array.from({ length: GRID_H }, () =>
    Array.from({ length: GRID_W }, () => false)
  );

  // 1. Mark all room interiors and doorways
  for (const r of ROOMS) {
    for (let gy = r.rect.y1; gy <= r.rect.y2; gy++) {
      for (let gx = r.rect.x1; gx <= r.rect.x2; gx++) {
        if (gy >= 0 && gy < GRID_H && gx >= 0 && gx < GRID_W) {
          interiorGrid[gy][gx] = true;
          walkableGrid[gy][gx] = true;
        }
      }
    }
    if (r.kind === 'admissions') {
      // Grand 3-tile wide open archway into Admissions Hall along its south 1-tile solid wall
      for (const dx of [-1, 0, 1]) {
        const dgx = r.door.gx + dx;
        if (dgx >= 0 && dgx < GRID_W && r.door.gy >= 0 && r.door.gy < GRID_H) {
          doorwayGrid[r.door.gy][dgx] = true;
        }
      }
    } else {
      if (r.door.gy >= 0 && r.door.gy < GRID_H && r.door.gx >= 0 && r.door.gx < GRID_W) {
        doorwayGrid[r.door.gy][r.door.gx] = true;
      }
      if (isDoubleDoorRoom(r.id) && r.door.gx + 1 < GRID_W) {
        doorwayGrid[r.door.gy][r.door.gx + 1] = true;
      }
    }
  }

  // 2. Mark 1-tile solid masonry wall perimeter around every room (excluding interiors & doorways)
  for (const r of ROOMS) {
    const xMin = Math.max(0, r.rect.x1 - 1);
    const xMax = Math.min(GRID_W - 1, r.rect.x2 + 1);
    const yMin = Math.max(0, r.rect.y1 - 1);
    const yMax = Math.min(GRID_H - 1, r.rect.y2 + 1);
    for (let gy = yMin; gy <= yMax; gy++) {
      for (let gx = xMin; gx <= xMax; gx++) {
        const onPerimeter = gx === xMin || gx === xMax || gy === yMin || gy === yMax;
        if (!onPerimeter) continue;
        if (interiorGrid[gy][gx] || doorwayGrid[gy][gx] || isInsideCrossroadsPlaza(gx, gy)) continue;
        solidWallGrid[gy][gx] = true;
      }
    }
  }

  // 3. Corridors, Grand Boulevard, Vertical Avenues & Grand Entrance Foyer (v4.2.1 Tight 2-Tile Corridors!)
  // Grand East-West Boulevard (gx = 0..71, gy = 26..27)
  for (let gx = 0; gx <= 71; gx++) {
    for (let gy = 26; gy <= 27; gy++) {
      walkableGrid[gy][gx] = true;
    }
  }

  // North Corridor (gx = 21..71, gy = 15..16)
  for (let gx = 21; gx <= 71; gx++) {
    for (let gy = 15; gy <= 16; gy++) {
      walkableGrid[gy][gx] = true;
    }
  }

  // South Corridor (gx = 21..71, gy = 37..38)
  for (let gx = 21; gx <= 71; gx++) {
    for (let gy = 37; gy <= 38; gy++) {
      walkableGrid[gy][gx] = true;
    }
  }

  // Grand Entrance Foyer open floor (gx = 14..20, gy = 22..31)
  for (let gy = 22; gy <= 31; gy++) {
    for (let gx = 14; gx <= 20; gx++) {
      walkableGrid[gy][gx] = true;
    }
  }

  // Vertical Avenues connecting all wings (gx = 21..22, gx = 47..48, gy = 3..50)
  for (let gy = 3; gy <= 50; gy++) {
    walkableGrid[gy][21] = true;
    walkableGrid[gy][22] = true;
    walkableGrid[gy][47] = true;
    walkableGrid[gy][48] = true;
  }

  // Carved Square Crossroads Mini-Plazas (always open walkable star-carpet plazas!)
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      if (isInsideCrossroadsPlaza(gx, gy)) {
        walkableGrid[gy][gx] = true;
      }
    }
  }

  // 4. Enforce 1-tile solid walls as strictly UNWALKABLE and doorways as WALKABLE
  const solidWallCells: Array<{ gx: number; gy: number }> = [];
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      if (solidWallGrid[gy][gx]) {
        walkableGrid[gy][gx] = false;
        solidWallCells.push({ gx, gy });
      }
      if (doorwayGrid[gy][gx]) {
        walkableGrid[gy][gx] = true;
      }
    }
  }

  return { doorwayGrid, solidWallGrid, solidWallCells, walkableGrid };
}

const {
  doorwayGrid: DOORWAY_GRID,
  solidWallGrid: SOLID_WALL_GRID,
  solidWallCells: SOLID_WALL_CELLS_LIST,
  walkableGrid: WALKABLE_GRID,
} = buildDoorwayAndWallGrids();

export const SOLID_WALL_CELLS = SOLID_WALL_CELLS_LIST;

export function isSolidWallTile(gx: number, gy: number): boolean {
  if (gy < 0 || gy >= GRID_H || gx < 0 || gx >= GRID_W) return false;
  return Boolean(SOLID_WALL_GRID[gy]?.[gx]);
}

export function isDoorwayTile(gx: number, gy: number): boolean {
  if (gy < 0 || gy >= GRID_H || gx < 0 || gx >= GRID_W) return false;
  return Boolean(DOORWAY_GRID[gy]?.[gx]);
}

export function isWalkableTile(gx: number, gy: number): boolean {
  if (gy < 0 || gy >= GRID_H || gx < 0 || gx >= GRID_W) return false;
  return Boolean(WALKABLE_GRID[gy]?.[gx]);
}

/**
 * STRICT v4.1 1-Tile Solid Wall Collision Enforcement (ZERO wall clipping!):
 *  - Stepping onto any 1-tile solid wall cell is strictly forbidden.
 *  - Diagonal corner-cutting into or out of a doorway cell is strictly forbidden.
 */
export function crossesRoomWall(ax: number, ay: number, bx: number, by: number): boolean {
  if (isSolidWallTile(ax, ay) || isSolidWallTile(bx, by)) return true;

  const isDiagonal = ax !== bx && ay !== by;
  if (isDiagonal) {
    // Never squeeze diagonally through a doorway frame or graze a solid wall corner
    if (isDoorwayTile(ax, ay) || isDoorwayTile(bx, by)) return true;
    if (isSolidWallTile(ax, by) || isSolidWallTile(bx, ay)) return true;
  }

  const findRoom = (x: number, y: number) =>
    ROOMS.find((r) => x >= r.rect.x1 && x <= r.rect.x2 && y >= r.rect.y1 && y <= r.rect.y2);
  const rA = findRoom(ax, ay);
  const rB = findRoom(bx, by);
  if (rA && rB && rA.id !== rB.id) return true;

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
  while (open.length > 0 && guard < 3200) {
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
