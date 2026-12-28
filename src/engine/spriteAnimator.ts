import { CAT_VARIANT_MAP } from '../data/academyData';
import type { CatVariantId, Dir8, FacultyId } from '../types';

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
  private studentPortraits: Partial<Record<CatVariantId, HTMLImageElement>> = {};
  private teacherSheets: Partial<Record<FacultyId, LoadedTeacherSheet>> = {};
  private teacherPortraits: Partial<Record<FacultyId, string>> = {};
  private tileImages: Record<string, HTMLImageElement> = {};
  private propImages: Record<string, HTMLImageElement> = {};
  private archImages: Record<string, HTMLImageElement> = {};
  private manifestLoaded = false;
  private tileLoadListeners = new Set<() => void>();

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

    // 1b. Preload outdoor meadow & forest assets directly (guaranteed zero-lag availability)
    const directTiles: Record<string, string> = {
      meadow_grass: './assets/tiles/tile_meadow_grass.png',
      stone_floor: './assets/tiles/tile_stone_floor.png',
      star_carpet: './assets/tiles/tile_star_carpet.png',
      lab_rune: './assets/tiles/tile_lab_rune.png',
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
    };
    for (const [key, src] of Object.entries(directProps)) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        this.propImages[key] = img;
      };
    }

    // 1c. Preload v2.3 Gothic Architecture Sprite Pack (zero procedural geometric walls!)
    const directArch: Record<string, string> = {
      wall_stone_nw: './assets/arch/wall_stone_nw.png',
      wall_stone_ne: './assets/arch/wall_stone_ne.png',
      wall_window_nw: './assets/arch/wall_window_nw.png',
      wall_window_ne: './assets/arch/wall_window_ne.png',
      wall_doorway_nw: './assets/arch/wall_doorway_nw.png',
      wall_doorway_ne: './assets/arch/wall_doorway_ne.png',
      wall_doorway_open_nw: './assets/arch/wall_doorway_open_nw.png',
      wall_doorway_open_ne: './assets/arch/wall_doorway_open_ne.png',
      wall_painting_nw: './assets/arch/wall_painting_nw.png',
      wall_painting_ne: './assets/arch/wall_painting_ne.png',
      prop_pillar: './assets/arch/prop_pillar.png',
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
        for (const [key, entry] of Object.entries(manifest.tiles)) {
          const img = new Image();
          img.src = resolveAssetPath(entry.file);
          img.onload = () => {
            this.tileImages[key] = img;
            this.notifyTileLoaded();
          };
        }
      }

      if (manifest.props) {
        for (const [key, entry] of Object.entries(manifest.props)) {
          const img = new Image();
          img.src = resolveAssetPath(entry.file);
          img.onload = () => {
            this.propImages[key] = img;
          };
        }
      }

      if (manifest.arch) {
        for (const [key, entry] of Object.entries(manifest.arch)) {
          const img = new Image();
          img.src = resolveAssetPath(entry.file);
          img.onload = () => {
            this.archImages[key] = img;
          };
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
