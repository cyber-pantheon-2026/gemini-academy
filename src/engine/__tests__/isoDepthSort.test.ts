import { describe, expect, it } from 'vitest';
import { computePainterDepth } from '../../components/CampusCanvas';
import { sortIsometricDrawables, type IsoSortable } from '../isoDepthSort';

interface TestNode extends IsoSortable {
  id: string;
}

describe('v3.1 Full 3D (X, Y, Z) Isometric AABB Topological Sort', () => {
  it('enforces Z-axis elevation: Wooden Dais (Z 0..0.35) < Teacher (Z 0.35..1.5) < 180° Podium (front, Z 0.35..1.2)', () => {
    const items: TestNode[] = [
      // Deliberately scrambled initial depths to prove 3D AABB topological sort overrides scalar errors!
      {
        id: 'podium',
        depth: 100,
        isoBox: { minX: 39.7, maxX: 40.3, minY: 19.0, maxY: 19.4, minZ: 0.35, maxZ: 1.2 },
      },
      {
        id: 'claude',
        depth: 200,
        isoBox: { minX: 39.75, maxX: 40.15, minY: 18.6, maxY: 18.95, minZ: 0.35, maxZ: 1.5 },
      },
      {
        id: 'dais',
        depth: 300,
        isoBox: { minX: 39.0, maxX: 41.0, minY: 18.4, maxY: 19.6, minZ: 0.0, maxZ: 0.35 },
      },
      {
        id: 'blackboard',
        depth: 400,
        wallOverlay: true,
        isoBox: { minX: 39.1, maxX: 41.3, minY: 17.52, maxY: 17.55, minZ: 0.35, maxZ: 1.35 },
      },
      {
        id: 'ne_wall',
        depth: 500,
        isWall: true,
        isoBox: { minX: 39.0, maxX: 42.0, minY: 17.5, maxY: 17.5, minZ: 0.0, maxZ: 1.5 },
      },
    ];

    const sorted = sortIsometricDrawables(items).map((x) => x.id);
    expect(sorted).toEqual(['ne_wall', 'blackboard', 'dais', 'claude', 'podium']);
  });

  it('guarantees zero clipping for students walking around ALL 4 sides (NW/NE/SW/SE) of a 2x1 Kitchen Stall & 2x1 Dining Table', () => {
    const stall: TestNode = {
      id: 'kitchen_stall_2x1',
      depth: computePainterDepth(26.2, 29.0, 0),
      isoBox: { minX: 25.2, maxX: 27.2, minY: 28.5, maxY: 29.5, minZ: 0, maxZ: 1.4 },
    };
    const cases: Array<{ name: string; student: TestNode; expectedOrder: string[] }> = [
      {
        name: 'NW side (behind X)',
        student: {
          id: 'st_nw',
          depth: computePainterDepth(24.9, 29.4, 8),
          isoBox: { minX: 24.72, maxX: 25.08, minY: 29.22, maxY: 29.58, minZ: 0, maxZ: 1.1 },
        },
        expectedOrder: ['st_nw', 'kitchen_stall_2x1'],
      },
      {
        name: 'NE side (behind Y)',
        student: {
          id: 'st_ne',
          depth: computePainterDepth(27.0, 28.2, 8),
          isoBox: { minX: 26.82, maxX: 27.18, minY: 28.02, maxY: 28.38, minZ: 0, maxZ: 1.1 },
        },
        expectedOrder: ['st_ne', 'kitchen_stall_2x1'],
      },
      {
        name: 'SW side (in front Y)',
        student: {
          id: 'st_sw',
          depth: computePainterDepth(25.4, 29.8, 8),
          isoBox: { minX: 25.22, maxX: 25.58, minY: 29.62, maxY: 29.98, minZ: 0, maxZ: 1.1 },
        },
        expectedOrder: ['kitchen_stall_2x1', 'st_sw'],
      },
      {
        name: 'SE side (in front X)',
        student: {
          id: 'st_se',
          depth: computePainterDepth(27.5, 28.6, 8),
          isoBox: { minX: 27.32, maxX: 27.68, minY: 28.42, maxY: 28.78, minZ: 0, maxZ: 1.1 },
        },
        expectedOrder: ['kitchen_stall_2x1', 'st_se'],
      },
    ];

    for (const c of cases) {
      const res = sortIsometricDrawables([stall, c.student]).map((x) => x.id);
      expect(res, `Failed on ${c.name}`).toEqual(c.expectedOrder);
    }
  });

  it('sorts 200 mixed 3D AABB drawables in < 5ms (maintains rock-solid 60 FPS)', () => {
    const items: TestNode[] = [];
    for (let i = 0; i < 200; i++) {
      const gx = (i % 20) * 2.5;
      const gy = Math.floor(i / 20) * 2.5;
      items.push({
        id: `obj_${i}`,
        depth: computePainterDepth(gx, gy, i % 5),
        isoBox: {
          minX: gx - 0.5,
          maxX: gx + 0.5,
          minY: gy - 0.5,
          maxY: gy + 0.5,
          minZ: 0,
          maxZ: 1.2,
        },
      });
    }
    const t0 = performance.now();
    const sorted = sortIsometricDrawables(items);
    const elapsedMs = performance.now() - t0;
    expect(sorted.length).toBe(200);
    expect(elapsedMs).toBeLessThan(5);
  });
});

  it('strictly sorts interior bookshelves & cabinets IN FRONT of NW and NE back walls (zero wall clipping)', () => {
    const wallX0 = 35.5;
    const wallY0 = 17.5;
    const items = [
      { id: 'nw_wall', depth: 5600, isWall: true, isoBox: { minX: wallX0, maxX: wallX0, minY: 17.5, maxY: 20.5 } },
      { id: 'ne_wall', depth: 5500, isWall: true, isoBox: { minX: 35.5, maxX: 38.5, minY: wallY0, maxY: wallY0 } },
      {
        id: 'shelf_nw',
        depth: 5540,
        isoBox: { minX: 35.98, maxX: 36.62, minY: 19.58, maxY: 20.22, minZ: 0, maxZ: 1.4 },
      },
      {
        id: 'shelf_ne',
        depth: 5520,
        isoBox: { minX: 36.8, maxX: 37.44, minY: 17.98, maxY: 18.62, minZ: 0, maxZ: 1.4 },
      },
    ];
    const sorted = sortIsometricDrawables(items);
    expect(sorted.findIndex((x) => x.id === 'nw_wall')).toBeLessThan(
      sorted.findIndex((x) => x.id === 'shelf_nw')
    );
    expect(sorted.findIndex((x) => x.id === 'ne_wall')).toBeLessThan(
      sorted.findIndex((x) => x.id === 'shelf_ne')
    );
  });
