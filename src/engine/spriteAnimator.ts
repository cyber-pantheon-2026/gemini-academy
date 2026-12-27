import { CAT_VARIANT_MAP } from '../data/academyData';
import type { CatVariantId, Dir8, FacultyId } from '../types';

export const DIR8_ORDER: Dir8[] = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];

export interface SpriteSheetSpec {
  src: string;
  frameWidth: number;
  frameHeight: number;
  cols: number; // e.g., 4 walk frames per row
  rows: number; // 8 rows corresponding to DIR8_ORDER
  directions?: Dir8[];
}

export interface SpriteManifest {
  students?: Partial<Record<CatVariantId, SpriteSheetSpec>>;
  faculty?: Partial<Record<FacultyId, SpriteSheetSpec>>;
  tiles?: Record<string, string>;
}

interface LoadedSheet {
  spec: SpriteSheetSpec;
  image: HTMLImageElement;
}

/**
 * Standard 8-Direction Sprite Array Animator.
 * Loads `./assets/sprites/sprites.json` when available (seamlessly upgrading to
 * Game Artist's 8-dir sprite sheets & medieval tiles), while falling back cleanly
 * to the high-res Q-chibi portraits with directional facing & walk-cycle stride.
 */
export class SpriteAnimator {
  private studentSheets: Partial<Record<CatVariantId, LoadedSheet>> = {};
  private studentPortraits: Partial<Record<CatVariantId, HTMLImageElement>> = {};
  private facultySheets: Partial<Record<FacultyId, LoadedSheet>> = {};
  private tileImages: Record<string, HTMLImageElement> = {};
  private manifestLoaded = false;

  public async loadAll(): Promise<void> {
    if (this.manifestLoaded || typeof window === 'undefined') return;
    this.manifestLoaded = true;

    // 1. Preload existing high-res Q-chibi portraits as immediate guaranteed visuals
    for (const id of Object.keys(CAT_VARIANT_MAP) as CatVariantId[]) {
      const def = CAT_VARIANT_MAP[id];
      if (!def.spriteUrl) continue;
      const img = new Image();
      img.src = def.spriteUrl;
      img.onload = () => {
        this.studentPortraits[id] = img;
      };
    }

    // 2. Probe standard sprites.json manifest (delivered by Game Artist)
    try {
      const res = await fetch('./assets/sprites/sprites.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const manifest = (await res.json()) as SpriteManifest;

      if (manifest.students) {
        for (const [id, spec] of Object.entries(manifest.students) as Array<
          [CatVariantId, SpriteSheetSpec]
        >) {
          if (!spec?.src) continue;
          const img = new Image();
          img.src = spec.src.startsWith('.') || spec.src.startsWith('/') ? spec.src : `./assets/sprites/${spec.src}`;
          img.onload = () => {
            this.studentSheets[id] = { spec, image: img };
          };
        }
      }

      if (manifest.faculty) {
        for (const [id, spec] of Object.entries(manifest.faculty) as Array<
          [FacultyId, SpriteSheetSpec]
        >) {
          if (!spec?.src) continue;
          const img = new Image();
          img.src = spec.src.startsWith('.') || spec.src.startsWith('/') ? spec.src : `./assets/sprites/${spec.src}`;
          img.onload = () => {
            this.facultySheets[id] = { spec, image: img };
          };
        }
      }

      if (manifest.tiles) {
        for (const [key, src] of Object.entries(manifest.tiles)) {
          const img = new Image();
          img.src = src.startsWith('.') || src.startsWith('/') ? src : `./assets/tiles/${src}`;
          img.onload = () => {
            this.tileImages[key] = img;
          };
        }
      }
    } catch {
      // Manifest not yet present — graceful portrait/procedural fallback active
    }
  }

  public getTileImage(key: string): HTMLImageElement | null {
    const img = this.tileImages[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  public drawStudent(
    ctx: CanvasRenderingContext2D,
    variantId: CatVariantId,
    dir: Dir8,
    walkCycle: number,
    isMoving: boolean,
    action: 'walk' | 'study' | 'exam' | 'rest' | 'celebrate',
    size = 44
  ): void {
    const sheet = this.studentSheets[variantId];
    if (sheet && sheet.image.complete && sheet.image.naturalWidth > 0) {
      const dirs = sheet.spec.directions ?? DIR8_ORDER;
      const row = Math.max(0, dirs.indexOf(dir)) % sheet.spec.rows;
      const col = isMoving
        ? Math.floor(walkCycle * sheet.spec.cols) % sheet.spec.cols
        : action === 'study' || action === 'celebrate'
          ? Math.floor(walkCycle * 2) % sheet.spec.cols
          : 0;
      const sx = col * sheet.spec.frameWidth;
      const sy = row * sheet.spec.frameHeight;
      ctx.drawImage(
        sheet.image,
        sx,
        sy,
        sheet.spec.frameWidth,
        sheet.spec.frameHeight,
        -size / 2,
        -size + 4,
        size,
        size
      );
      return;
    }

    // High-craft directional fallback using existing Q-chibi sprite + 4-frame stride & facing flip
    const portrait = this.studentPortraits[variantId];
    const facingLeft = dir === 'W' || dir === 'NW' || dir === 'SW';
    const framePhase = isMoving ? Math.sin(walkCycle * Math.PI * 2) : 0;
    const tilt = isMoving ? framePhase * 0.09 : action === 'study' ? Math.sin(walkCycle * 4) * 0.04 : 0;
    const strideY = isMoving ? Math.abs(framePhase) * 3.5 : 0;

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
    const sheet = this.facultySheets[facultyId];
    if (sheet && sheet.image.complete && sheet.image.naturalWidth > 0) {
      const col = Math.floor(timeSec * 3) % sheet.spec.cols;
      ctx.drawImage(
        sheet.image,
        col * sheet.spec.frameWidth,
        0,
        sheet.spec.frameWidth,
        sheet.spec.frameHeight,
        -26,
        -52,
        52,
        52
      );
      return;
    }

    // Ornate medieval professor sprite standing at lectern with gentle casting sway
    const sway = Math.sin(timeSec * 3.2) * 1.8;
    ctx.save();
    ctx.translate(0, sway);

    // Golden mastery halo underfoot
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 18, 9, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Flowing robe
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

    // Head & hair
    ctx.fillStyle = '#FFE4D6';
    ctx.beginPath();
    ctx.arc(0, -28, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -30, 9.5, Math.PI, Math.PI * 2);
    ctx.fill();

    // Floating badge icon
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, 0, -45);
    ctx.restore();
  }
}

export const spriteAnimator = new SpriteAnimator();
