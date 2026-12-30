import { CAT_VARIANT_MAP } from '../data/academyData';
import type { CatVariantId, Dir8, FacultyId, StaffId } from '../types';

export const DIR8_ORDER: Dir8[] = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];

interface SpritesManifestV2 {
  schemaVersion?: number;
  directions?: Dir8[];
  students?: {
    frameW: number;
    frameH: number;
    cols: number;
    rows: number;
    anchorX?: number;
    anchorY?: number;
    fps?: number;
    variants: Partial<Record<CatVariantId, string>>;
    poses?: {
      variants?: Partial<Record<CatVariantId, string>>;
    } & Partial<Record<CatVariantId, string>>;
  };
  studentPoses?: {
    frameW?: number;
    frameH?: number;
    cols?: number;
    variants: Partial<Record<CatVariantId, string>>;
  };
  staff?: {
    frameW?: number;
    frameH?: number;
    cols?: number;
    rows?: number;
    variants?: Partial<Record<StaffId, string>>;
    roster?: Partial<Record<StaffId, string | { sheet: string }>>;
  };
  teachers?: {
    frameW: number;
    frameH: number;
    cols: number;
    rows: number;
    fps?: number;
    roster: Partial<Record<FacultyId, { sheet: string; portrait: string }>>;
  };
  tiles?: Record<string, { file: string; w: number; h: number }>;
  props?: Record<string, { file: string; w: number; h: number }>;
  arch?: Record<string, { file: string; w: number; h: number }>;
}

interface LoadedStudentSheet {
  image: HTMLImageElement;
  frameW: number;
  frameH: number;
  cols: number;
  rows: number;
  directions: Dir8[];
}

interface LoadedTeacherSheet {
  image: HTMLImageElement;
  frameW: number;
  frameH: number;
  cols: number;
  fps: number;
}

function resolveAssetPath(rel: string): string {
  if (rel.startsWith('./') || rel.startsWith('/')) return rel;
  return `./assets/${rel}`;
}

/**
 * Standard 8-Direction Sprite Array Animator (Schema v2).
 * Loads Game Artist's 8-dir student sheets, 4-frame teacher sheets,
 * 2:1 seamless isometric floor tiles, and ornate medieval interior props.
 */
export class SpriteAnimator {
  private studentSheets: Partial<Record<CatVariantId, LoadedStudentSheet>> = {};
  private studentActionSheets: Partial<Record<CatVariantId, HTMLImageElement>> = {};
  private deskSeatedSheets: Partial<Record<CatVariantId, HTMLImageElement>> = {};
  private staffSheets: Partial<Record<StaffId, LoadedStudentSheet>> = {};
  private studentPortraits: Partial<Record<CatVariantId, HTMLImageElement>> = {};
  private teacherSheets: Partial<Record<FacultyId, LoadedTeacherSheet>> = {};
  private teacherPortraits: Partial<Record<FacultyId, string>> = {};
  private tileImages: Record<string, HTMLImageElement> = {};
  private propImages: Record<string, HTMLImageElement> = {};
  private archImages: Record<string, HTMLImageElement> = {};
  private manifestLoaded = false;
  private tileLoadListeners = new Set<() => void>();
  private silhouetteCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

  /**
   * v4.1 Zero-Cost Pre-Blurred Silhouette Cache (baked once per image -> 0ms filter cost at 60 FPS!).
   * Preserves exact sprite outline (ears, hair, legs, furniture contour) as a soft dark-indigo shadow!
   */
  private getBlurredSilhouette(img: HTMLImageElement): HTMLCanvasElement | null {
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    const cached = this.silhouetteCache.get(img);
    if (cached) return cached;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const sctx = c.getContext('2d');
      if (!sctx) return null;
      // 1. Bake crisp silhouette mask
      const tmp = document.createElement('canvas');
      tmp.width = img.naturalWidth;
      tmp.height = img.naturalHeight;
      const tctx = tmp.getContext('2d');
      if (!tctx) return null;
      tctx.drawImage(img, 0, 0);
      tctx.globalCompositeOperation = 'source-in';
      tctx.fillStyle = '#0d0924';
      tctx.fillRect(0, 0, tmp.width, tmp.height);
      // 2. Pre-blur once onto cached silhouette canvas for silky Hades-style soft shadow edges
      sctx.filter = 'blur(3px)';
      sctx.drawImage(tmp, 0, 0);
      this.silhouetteCache.set(img, c);
      return c;
    } catch {
      return null;
    }
  }

  /**
   * v4.1 Casts a real blurred silhouette soft shadow for any prop (bench, pillar, statue, fountain, tree, lamp, cabinet).
   */
  public drawPropShadow(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    groundX: number,
    groundY: number,
    w: number,
    h: number,
    sunDirX: number,
    alpha = 0.34
  ): void {
    const sil = this.getBlurredSilhouette(img);
    if (!sil) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0.08, Math.min(0.45, alpha));
    ctx.translate(groundX, groundY);
    // Project silhouette onto isometric floor plane with sun-driven directional skew!
    ctx.transform(1, 0, sunDirX * 0.65, 0.36, 0, 0);
    ctx.drawImage(sil, -w / 2, -h, w, h);
    ctx.restore();
  }

  /**
   * v4.1 Casts Gemini's EXACT current walking/idle frame silhouette as a soft blurred floor shadow!
   */
  public drawStudentShadow(
    ctx: CanvasRenderingContext2D,
    variantId: CatVariantId,
    dir: Dir8,
    walkCycle: number,
    isMoving: boolean,
    action: 'idle' | 'walk' | 'study' | 'exam' | 'rest' | 'celebrate',
    size: number,
    sunDirX: number,
    alpha = 0.36
  ): void {
    const sheet = this.studentSheets[variantId];
    if (!sheet) return;
    const sil = this.getBlurredSilhouette(sheet.image);
    if (!sil) return;
    const row = Math.max(0, sheet.directions.indexOf(dir)) % sheet.rows;
    const col =
      action === 'idle'
        ? 1
        : isMoving
          ? Math.floor(walkCycle * 8) % sheet.cols
          : action === 'study' || action === 'celebrate'
            ? Math.floor(walkCycle * 2.4) % sheet.cols
            : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, Math.min(0.46, alpha));
    // Anchor at feet (0, 2) and project silhouette onto isometric floor with soft sun skew!
    ctx.translate(0, 2);
    ctx.transform(1, 0, sunDirX * 0.72, 0.38, 0, 0);
    ctx.drawImage(
      sil,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      -size / 2,
      -size + 4,
      size,
      size
    );
    ctx.restore();
  }

  /**
   * v4.1 Casts Chinese AI Girl staff exact frame silhouette as a soft blurred floor shadow!
   */
  public drawStaffShadow(
    ctx: CanvasRenderingContext2D,
    staffId: StaffId,
    dir: Dir8,
    animSec: number,
    isServing: boolean,
    size: number,
    sunDirX: number,
    alpha = 0.34
  ): void {
    const sheet = this.staffSheets[staffId];
    if (!sheet) return;
    const sil = this.getBlurredSilhouette(sheet.image);
    if (!sil) return;
    const row = Math.max(0, sheet.directions.indexOf(dir)) % sheet.rows;
    const col = isServing ? (Math.floor(animSec * 3) % 2 === 0 ? 1 : 2) : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0.1, Math.min(0.44, alpha));
    ctx.translate(0, 2);
    ctx.transform(1, 0, sunDirX * 0.7, 0.38, 0, 0);
    ctx.drawImage(
      sil,
      col * sheet.frameW,
      row * sheet.frameH,
      sheet.frameW,
      sheet.frameH,
      -size / 2,
      -size + 4,
      size,
      size
    );
    ctx.restore();
  }

  public onTileLoaded(cb: () => void): () => void {
    this.tileLoadListeners.add(cb);
    return () => this.tileLoadListeners.delete(cb);
  }

  private notifyTileLoaded() {
    for (const cb of this.tileLoadListeners) cb();
  }

  public async loadAll(): Promise<void> {
    if (this.manifestLoaded || typeof window === 'undefined') return;
    this.manifestLoaded = true;

    // 1. Preload standalone Q-chibi portraits as fallback for non-sheet rare variants
    for (const id of Object.keys(CAT_VARIANT_MAP) as CatVariantId[]) {
      const def = CAT_VARIANT_MAP[id];
      if (!def.spriteUrl) continue;
      const img = new Image();
      img.src = def.spriteUrl;
      img.onload = () => {
        this.studentPortraits[id] = img;
      };
    }

    // 1a. Preload all 6 8-direction student walk sprite sheets directly (guaranteed instant 4-frame walk animation!)
    const directStudentSheets: Partial<Record<CatVariantId, string>> = {
      starlight: './assets/sprites/student_starlight_8dir.png',
      carbon: './assets/sprites/student_carbon_8dir.png',
      hydrogen: './assets/sprites/student_hydrogen_8dir.png',
      neon: './assets/sprites/student_neon_8dir.png',
      helium: './assets/sprites/student_helium_8dir.png',
      argon: './assets/sprites/student_argon_8dir.png',
    };
    for (const [id, src] of Object.entries(directStudentSheets) as Array<[CatVariantId, string]>) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        if (!this.studentSheets[id]) {
          this.studentSheets[id] = {
            image: img,
            frameW: 128,
            frameH: 128,
            cols: 4,
            rows: 8,
            directions: DIR8_ORDER,
          };
        }
      };
    }

    // 1a2. Preload v4.0 Desk-Seated Unified Sprites (512x128, 4 frames: study, sleep, worried, happy)
    const directDeskSeated: Partial<Record<CatVariantId, string>> = {
      starlight: './assets/sprites/desk_seated_starlight.png',
      carbon: './assets/sprites/desk_seated_carbon.png',
      hydrogen: './assets/sprites/desk_seated_hydrogen.png',
      neon: './assets/sprites/desk_seated_neon.png',
      helium: './assets/sprites/desk_seated_helium.png',
      argon: './assets/sprites/desk_seated_argon.png',
    };
    for (const [id, src] of Object.entries(directDeskSeated) as Array<[CatVariantId, string]>) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        this.deskSeatedSheets[id] = img;
      };
    }

    // 1b. Preload v4.0 Texture-Connect Seamless Floor & Meadow Tiles (zero gridlines / diagonal striping!)
    const directTiles: Record<string, string> = {
      meadow_grass: './assets/tiles/tile_meadow_grass_seamless.png',
      stone_floor: './assets/tiles/tile_stone_floor.png',
      star_carpet: './assets/tiles/tile_star_carpet_seamless.png',
      lab_rune: './assets/tiles/tile_lab_rune.png',
      wood_oak: './assets/tiles/tile_wood_oak_seamless.png',
      wood_walnut: './assets/tiles/tile_wood_walnut_seamless.png',
      wood_mahogany: './assets/tiles/tile_wood_mahogany.png',
    };
    for (const [key, src] of Object.entries(directTiles)) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        this.tileImages[key] = img;
        this.notifyTileLoaded();
      };
    }
    const directProps: Record<string, string> = {
      magic_tree_1: './assets/tiles/prop_magic_tree_1.png',
      magic_tree_2: './assets/tiles/prop_magic_tree_2.png',
      hedge_flower: './assets/tiles/prop_hedge_flower.png',
      dining_table: './assets/tiles/prop_dining_table.png',
      kitchen_stall: './assets/tiles/prop_kitchen_stall.png',
      stall_back: './assets/tiles/stall_back.png',
      stall_front_counter: './assets/tiles/stall_front_counter.png',
    };
    for (const [key, src] of Object.entries(directProps)) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        this.propImages[key] = img;
      };
    }

    // 1c. Preload v4.1 Thick Solid Cross-Section Gothic Architecture Sprite Pack (cache-busted ?v=4.1)
    const wallCapImg = new Image();
    wallCapImg.src = './assets/tiles/tile_wall_cap_solid.png?v=4.1';
    wallCapImg.onload = () => {
      this.tileImages['wall_cap_solid'] = wallCapImg;
      this.notifyTileLoaded();
    };
    const directArch: Record<string, string> = {
      wall_stone_nw: './assets/arch/wall_solid_stone_nw.png?v=4.1',
      wall_stone_ne: './assets/arch/wall_solid_stone_ne.png?v=4.1',
      wall_window_nw: './assets/arch/wall_solid_window_nw.png?v=4.1',
      wall_window_ne: './assets/arch/wall_solid_window_ne.png?v=4.1',
      wall_doorway_nw: './assets/arch/wall_solid_doorway_nw.png?v=4.1',
      wall_doorway_ne: './assets/arch/wall_solid_doorway_ne.png?v=4.1',
      wall_doorway_open_nw: './assets/arch/wall_solid_doorway_open_nw.png?v=4.1',
      wall_doorway_open_ne: './assets/arch/wall_solid_doorway_open_ne.png?v=4.1',
      wall_painting_nw: './assets/arch/wall_solid_painting_nw.png?v=4.1',
      wall_painting_ne: './assets/arch/wall_solid_painting_ne.png?v=4.1',
      door_tile1_ne_closed: './assets/arch/door_1tile_ne_closed.png?v=4.1',
      door_tile1_ne_open_back: './assets/arch/door_1tile_ne_open_back.png?v=4.1',
      door_tile1_ne_open_front: './assets/arch/door_1tile_ne_open_front.png?v=4.1',
      door_tile2_ne_closed: './assets/arch/door_2tile_ne_closed.png?v=4.1',
      door_tile2_ne_open_back: './assets/arch/door_2tile_ne_open_back.png?v=4.1',
      door_tile2_ne_open_front: './assets/arch/door_2tile_ne_open_front.png?v=4.1',
      prop_pillar_outdoor: './assets/arch/prop_pillar.png',
      prop_pillar_solid: './assets/arch/prop_pillar_solid.png?v=4.1.1',
      prop_pillar: './assets/arch/prop_pillar_solid.png?v=4.1.1',
      prop_foyer_arch: './assets/arch/prop_foyer_arch.png',
      prop_potted_plant: './assets/arch/prop_potted_plant.png',
      prop_welcome_counter: './assets/arch/prop_welcome_counter.png',
    };
    for (const [key, src] of Object.entries(directArch)) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        this.archImages[key] = img;
      };
    }

    // 2. Load Game Artist's sprites.json v2 manifest
    try {
      const res = await fetch('./assets/sprites/sprites.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const manifest = (await res.json()) as SpritesManifestV2;
      const directions = manifest.directions ?? DIR8_ORDER;

      if (manifest.students?.variants) {
        const { frameW, frameH, cols, rows, variants } = manifest.students;
        for (const [id, file] of Object.entries(variants) as Array<[CatVariantId, string]>) {
          if (!file) continue;
          const img = new Image();
          img.src = resolveAssetPath(file);
          img.onload = () => {
            this.studentSheets[id] = { image: img, frameW, frameH, cols, rows, directions };
          };
        }
      }

      // Load v2.6 student pose sheets (student_<variant>_poses.png) dynamically from sprites.json
      const poseVariants =
        manifest.studentPoses?.variants ??
        manifest.students?.poses?.variants ??
        (manifest.students?.poses as Partial<Record<CatVariantId, string>> | undefined);
      if (poseVariants) {
        for (const [id, file] of Object.entries(poseVariants) as Array<[CatVariantId, unknown]>) {
          if (typeof file !== 'string' || !file.endsWith('.png')) continue;
          const img = new Image();
          img.src = resolveAssetPath(file);
          img.onload = () => {
            this.studentActionSheets[id] = img;
          };
        }
      }

      // Load v2.6 4 Chinese AI Girl 8-dir Staff sheets (staff_{kimi,qwen,minimax,doubao}_8dir.png) dynamically from sprites.json
      const staffMap = manifest.staff?.variants ?? manifest.staff?.roster;
      if (staffMap) {
        const fw = manifest.staff?.frameW ?? 128;
        const fh = manifest.staff?.frameH ?? 128;
        const cols = manifest.staff?.cols ?? 4;
        const rows = manifest.staff?.rows ?? 8;
        for (const [sid, val] of Object.entries(staffMap) as Array<[StaffId, string | { sheet: string }]>) {
          const file = typeof val === 'string' ? val : val?.sheet;
          if (!file) continue;
          const img = new Image();
          img.src = resolveAssetPath(file);
          img.onload = () => {
            this.staffSheets[sid] = { image: img, frameW: fw, frameH: fh, cols, rows, directions };
          };
        }
      }

      if (manifest.teachers?.roster) {
        const { frameW, frameH, cols, fps = 2.5, roster } = manifest.teachers;
        for (const [id, entry] of Object.entries(roster) as Array<
          [FacultyId, { sheet: string; portrait: string }]
        >) {
          if (entry.portrait) {
            this.teacherPortraits[id] = resolveAssetPath(entry.portrait);
          }
          if (entry.sheet) {
            const img = new Image();
            img.src = resolveAssetPath(entry.sheet);
            img.onload = () => {
              this.teacherSheets[id] = { image: img, frameW, frameH, cols, fps };
            };
          }
        }
      }

      if (manifest.tiles) {
        const seamlessOverrides = new Set(['meadow_grass', 'wood_oak', 'wood_walnut', 'star_carpet']);
        for (const [key, entry] of Object.entries(manifest.tiles)) {
          if (!entry?.file) continue;
          const shortKey = key.replace(/^tile_/, '');
          // Preserve v4.0 seamless Texture-Connect tiles for base floor keys
          if (seamlessOverrides.has(key) || seamlessOverrides.has(shortKey)) continue;
          const img = new Image();
          img.src = resolveAssetPath(entry.file);
          img.onload = () => {
            this.tileImages[key] = img;
            if (shortKey !== key) this.tileImages[shortKey] = img;
            this.notifyTileLoaded();
          };
        }
      }

      if (manifest.props) {
        for (const [key, entry] of Object.entries(manifest.props)) {
          if (!entry?.file) continue;
          const img = new Image();
          img.src = resolveAssetPath(entry.file);
          img.onload = () => {
            this.propImages[key] = img;
            this.archImages[key] = img;
            this.archImages[`prop_${key}`] = img;
          };
        }
      }

      if (manifest.arch) {
        const archAny = manifest.arch as Record<string, unknown>;
        const loadArchEntry = (key: string, file: string) => {
          const img = new Image();
          img.src = resolveAssetPath(file);
          img.onload = () => {
            this.archImages[key] = img;
            this.archImages[`prop_${key}`] = img;
            this.propImages[key] = img;
          };
        };
        for (const [key, entry] of Object.entries(archAny)) {
          if (entry && typeof entry === 'object' && 'file' in entry && typeof (entry as { file: string }).file === 'string') {
            loadArchEntry(key, (entry as { file: string }).file);
          } else if (key === 'props' && entry && typeof entry === 'object') {
            for (const [pk, pv] of Object.entries(entry as Record<string, { file?: string }>)) {
              if (pk === 'pillar') continue; // Preserve v4.1 prop_pillar_solid.png!
              if (pv?.file) loadArchEntry(pk, pv.file);
            }
          } else if (key === 'doors' && entry && typeof entry === 'object') {
            for (const [dk, dv] of Object.entries(
              entry as Record<string, { closed?: string; openBack?: string; openFront?: string }>
            )) {
              if (dv?.closed) loadArchEntry(`door_${dk}_closed`, dv.closed);
              if (dv?.openBack) loadArchEntry(`door_${dk}_open_back`, dv.openBack);
              if (dv?.openFront) loadArchEntry(`door_${dk}_open_front`, dv.openFront);
            }
          }
        }
      }
    } catch {
      // Fallback safely if manifest unavailable
    }
  }

  public getTileImage(key: string): HTMLImageElement | null {
    const img = this.tileImages[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  public getPropImage(key: string): HTMLImageElement | null {
    const img = this.propImages[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  public getArchImage(key: string): HTMLImageElement | null {
    const img = this.archImages[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  public getTeacherPortraitUrl(id: FacultyId): string | null {
    if (this.teacherPortraits[id]) return this.teacherPortraits[id]!;
    if (id === 'claude') return './assets/sprites/teacher_claude_portrait.png';
    if (id === 'chatgpt') return './assets/sprites/teacher_chatgpt_portrait.png';
    if (id === 'grok') return './assets/sprites/teacher_grok_portrait.png';
    if (id === 'deepseek') return './assets/sprites/teacher_deepseek_portrait.png';
    return null;
  }

  /**
   * v2.6 Seated & Classroom Action Sheet Renderer (4 cols x 1 row, 128x128 each):
   *  - col 0: Seated studying at desk
   *  - col 1: Seated eating Starlight Ramen in Dining Hall
   *  - col 2: Slacking / sleeping on desk
   *  - col 3: Startled wake-up jump!
   */
  public drawStudentAction(
    ctx: CanvasRenderingContext2D,
    variantId: CatVariantId,
    colIndex: 0 | 1 | 2 | 3,
    size = 46
  ): void {
    const img = this.studentActionSheets[variantId];
    if (img && img.complete && img.naturalWidth > 0) {
      const frameW = Math.floor(img.naturalWidth / 4);
      const frameH = img.naturalHeight;
      ctx.drawImage(
        img,
        colIndex * frameW,
        0,
        frameW,
        frameH,
        -size / 2,
        -size + 5,
        size,
        size
      );
      return;
    }
    // Graceful fallback while v2.6 sheets are loading
    this.drawStudent(ctx, variantId, 'SE', 0, false, 'idle', size);
  }

  /**
   * v2.6 Chinese AI Girl Staff Renderer (Kimi, Qwen, MiniMax, Doubao — 8-dir sheets).
   * Locks cleanly to neutral standing frame col=1 when idle; subtle friendly serving gesture when active!
   */
  public drawStaff(
    ctx: CanvasRenderingContext2D,
    staffId: StaffId,
    dir: Dir8,
    animSec: number,
    isServing: boolean,
    size = 42
  ): void {
    const sheet = this.staffSheets[staffId];
    if (sheet && sheet.image.complete && sheet.image.naturalWidth > 0) {
      const row = Math.max(0, sheet.directions.indexOf(dir)) % sheet.rows;
      const col = isServing ? (Math.floor(animSec * 3) % 2 === 0 ? 1 : 2) : 1;
      ctx.drawImage(
        sheet.image,
        col * sheet.frameW,
        row * sheet.frameH,
        sheet.frameW,
        sheet.frameH,
        -size / 2,
        -size + 5,
        size,
        size
      );
      return;
    }
    // Graceful fallback to cat student sprite while staff sheets are loading
    const fallbackMap: Record<StaffId, CatVariantId> = {
      kimi: 'starlight',
      qwen: 'helium',
      minimax: 'neon',
      doubao: 'argon',
    };
    this.drawStudent(ctx, fallbackMap[staffId], dir, 0, false, 'idle', size);
  }

  public drawStudent(
    ctx: CanvasRenderingContext2D,
    variantId: CatVariantId,
    dir: Dir8,
    walkCycle: number,
    isMoving: boolean,
    action: 'idle' | 'walk' | 'study' | 'exam' | 'rest' | 'celebrate',
    size = 46
  ): void {
    const sheet = this.studentSheets[variantId];
    if (sheet && sheet.image.complete && sheet.image.naturalWidth > 0) {
      const row = Math.max(0, sheet.directions.indexOf(dir)) % sheet.rows;
      // Static attendants & receptionists ('idle') lock to standing neutral col=1 (ZERO stuck walk loop!)
      const col =
        action === 'idle'
          ? 1
          : isMoving
            ? Math.floor(walkCycle * 8) % sheet.cols
            : action === 'study' || action === 'celebrate'
              ? Math.floor(walkCycle * 2.4) % sheet.cols
              : 1;
      const sx = col * sheet.frameW;
      const sy = row * sheet.frameH;
      ctx.drawImage(
        sheet.image,
        sx,
        sy,
        sheet.frameW,
        sheet.frameH,
        -size / 2,
        -size + 5,
        size,
        size
      );
      return;
    }

    // Fallback for unlockable rare variants without 8-dir sheets yet
    const portrait = this.studentPortraits[variantId];
    const facingLeft = dir === 'W' || dir === 'NW' || dir === 'SW';
    const framePhase = isMoving ? Math.sin(walkCycle * Math.PI * 2) : 0;
    const tilt = isMoving ? framePhase * 0.08 : 0;
    const strideY = isMoving ? Math.abs(framePhase) * 3 : 0;

    ctx.save();
    ctx.translate(0, -strideY);
    if (facingLeft) ctx.scale(-1, 1);
    ctx.rotate(tilt);

    if (portrait && portrait.complete && portrait.naturalWidth > 0) {
      ctx.drawImage(portrait, -size / 2, -size + 6, size, size);
    } else {
      const pal = CAT_VARIANT_MAP[variantId]?.palette ?? ['#4FACFE', '#8B5CF6', '#FB7299'];
      const grad = ctx.createLinearGradient(-12, -32, 12, 0);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(0.5, pal[1]);
      grad.addColorStop(1, pal[2]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -16, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  public hasDeskSeated(variantId: CatVariantId): boolean {
    const img = this.deskSeatedSheets[variantId];
    return Boolean(img && img.complete && img.naturalWidth > 0);
  }

  /**
   * v4.0 Unified Desk+Chair+Seated Gemini Sprite (512x128, 4 cols: 0=study, 1=sleep, 2=worried, 3=happy).
   * Replaces empty prop_desk.png when a student sits down -> ZERO double chairs, ZERO clipping!
   */
  public drawDeskSeated(
    ctx: CanvasRenderingContext2D,
    variantId: CatVariantId,
    col: 0 | 1 | 2 | 3,
    x: number,
    y: number,
    size = 64
  ): boolean {
    const img = this.deskSeatedSheets[variantId];
    if (!img || !img.complete || img.naturalWidth <= 0) return false;
    const fw = Math.round(img.naturalWidth / 4);
    const fh = img.naturalHeight;
    ctx.drawImage(img, col * fw, 0, fw, fh, x, y, size, size);
    return true;
  }

  public drawFaculty(
    ctx: CanvasRenderingContext2D,
    facultyId: FacultyId,
    timeSec: number,
    accent: string,
    robeColor: string,
    hairColor: string,
    icon: string
  ): void {
    // Golden mastery halo underfoot
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();

    const sheet = this.teacherSheets[facultyId];
    if (sheet && sheet.image.complete && sheet.image.naturalWidth > 0) {
      const col = Math.floor(timeSec * sheet.fps) % sheet.cols;
      ctx.drawImage(
        sheet.image,
        col * sheet.frameW,
        0,
        sheet.frameW,
        sheet.frameH,
        -29,
        -55,
        58,
        58
      );
      ctx.restore();
      return;
    }

    // Fallback ornate medieval professor sprite for Grok / DeepSeek
    const sway = Math.sin(timeSec * 3.0) * 1.5;
    ctx.translate(0, sway);
    ctx.fillStyle = robeColor;
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(11, 2);
    ctx.lineTo(7, -22);
    ctx.lineTo(-7, -22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1E1B4B';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#FFE4D6';
    ctx.beginPath();
    ctx.arc(0, -28, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -30, 9.5, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, 0, -45);
    ctx.restore();
  }
}

export const spriteAnimator = new SpriteAnimator();
