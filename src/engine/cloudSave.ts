import { createInitialSave } from './simulation';
import type { AcademySave } from '../types';

export const SAVE_STORAGE_KEY = 'cp-gemini-academy-save-v4';
const LEGACY_KEYS = ['cp-gemini-academy-save-v2', 'cp-gemini-academy-save-v1'];

export const DEFAULT_GOOGLE_CLIENT_ID =
  '963564688649-l5ts761tpkccsi848hvdqppch5mnv7qo.apps.googleusercontent.com';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
export const DRIVE_SAVE_FILENAME = 'gemini_academy_save.json';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (config?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export function normalizeAcademySave(rawObj: unknown): AcademySave | null {
  if (!rawObj || typeof rawObj !== 'object') return null;
  const parsed = rawObj as Partial<AcademySave> & { soundEnabled?: boolean };
  if (typeof parsed.gold !== 'number') return null;

  const base = createInitialSave(parsed.createdAt ?? Date.now(), parsed.locale ?? 'zh-TW');
  return {
    ...base,
    ...parsed,
    version: 4,
    gold: Number.isFinite(parsed.gold) ? parsed.gold : base.gold,
    gems: typeof parsed.gems === 'number' ? parsed.gems : base.gems,
    reputation: typeof parsed.reputation === 'number' ? parsed.reputation : base.reputation,
    totalGoldEarned:
      typeof parsed.totalGoldEarned === 'number' ? parsed.totalGoldEarned : Math.max(base.gold, parsed.gold),
    totalGraduates: typeof parsed.totalGraduates === 'number' ? parsed.totalGraduates : 0,
    totalExamsPassed: typeof parsed.totalExamsPassed === 'number' ? parsed.totalExamsPassed : 0,
    totalExamsFailed: typeof parsed.totalExamsFailed === 'number' ? parsed.totalExamsFailed : 0,
    totalPetsGiven: typeof parsed.totalPetsGiven === 'number' ? parsed.totalPetsGiven : 0,
    totalOrbsCollected: typeof parsed.totalOrbsCollected === 'number' ? parsed.totalOrbsCollected : 0,
    totalClassesCompleted:
      typeof parsed.totalClassesCompleted === 'number' ? parsed.totalClassesCompleted : 0,
    totalUpgradesBought:
      typeof parsed.totalUpgradesBought === 'number' ? parsed.totalUpgradesBought : 0,
    totalSnacksServed:
      typeof parsed.totalSnacksServed === 'number' ? parsed.totalSnacksServed : 0,
    maxOfflineSecondsClaimed:
      typeof parsed.maxOfflineSecondsClaimed === 'number' ? parsed.maxOfflineSecondsClaimed : 0,
    buyMode: parsed.buyMode ?? '1x',
    unlockedWings:
      Array.isArray(parsed.unlockedWings) && parsed.unlockedWings.length > 0
        ? parsed.unlockedWings
        : base.unlockedWings,
    ownedRelics: Array.isArray(parsed.ownedRelics) ? parsed.ownedRelics : [],
    relicLevels:
      parsed.relicLevels && typeof parsed.relicLevels === 'object'
        ? { ...parsed.relicLevels }
        : {},
    swiftShoesLevel: typeof parsed.swiftShoesLevel === 'number' ? parsed.swiftShoesLevel : 0,
    overclockUntil: typeof parsed.overclockUntil === 'number' ? parsed.overclockUntil : 0,
    examCharmUntil: typeof parsed.examCharmUntil === 'number' ? parsed.examCharmUntil : 0,
    claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
    dailyState:
      parsed.dailyState && typeof parsed.dailyState.dateKey === 'string'
        ? { ...base.dailyState, ...parsed.dailyState }
        : base.dailyState,
    endlessAchievementTiers:
      parsed.endlessAchievementTiers && typeof parsed.endlessAchievementTiers === 'object'
        ? { ...parsed.endlessAchievementTiers }
        : {},
    satisfactionScore:
      typeof parsed.satisfactionScore === 'number' ? parsed.satisfactionScore : 82,
    totalWalkouts: typeof parsed.totalWalkouts === 'number' ? parsed.totalWalkouts : 0,
    totalReviewsCount:
      typeof parsed.totalReviewsCount === 'number' ? parsed.totalReviewsCount : 0,
    recentReviews: Array.isArray(parsed.recentReviews) ? parsed.recentReviews.slice(0, 20) : [],
    introStorySeen: typeof parsed.introStorySeen === 'boolean' ? parsed.introStorySeen : true,
    audio: {
      ...base.audio,
      ...(parsed.audio || {}),
      muted: parsed.audio?.muted ?? (parsed.soundEnabled === false),
    },
    rooms: {
      ...base.rooms,
      ...(parsed.rooms || {}),
    },
    faculty: {
      ...base.faculty,
      ...(parsed.faculty || {}),
    },
    facultyAssignments: {
      ...base.facultyAssignments,
      ...(parsed.facultyAssignments || {}),
    },
    recipes: {
      ...base.recipes,
      ...(parsed.recipes || {}),
    },
    unlockedVariants:
      Array.isArray(parsed.unlockedVariants) && parsed.unlockedVariants.length > 0
        ? parsed.unlockedVariants
        : base.unlockedVariants,
    variantGraduates: { ...(parsed.variantGraduates || {}) },
    claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : [],
    lastSavedAt: typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : Date.now(),
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
  };
}

export function loadLocalSave(): AcademySave | null {
  try {
    const raw =
      localStorage.getItem(SAVE_STORAGE_KEY) ||
      LEGACY_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    if (!raw) return null;
    return normalizeAcademySave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function persistLocalSave(save: AcademySave): void {
  try {
    const now = Date.now();
    localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ ...save, lastSavedAt: now, updatedAt: now })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function exportSaveAsJson(save: AcademySave): void {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gemini-academy-v2-rank${save.headmasterRank}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function parseImportedSaveFile(file: File): Promise<AcademySave | null> {
  try {
    const text = await file.text();
    return normalizeAcademySave(JSON.parse(text));
  } catch {
    return null;
  }
}

// ── Google Drive AppData Cloud Sync (GIS OAuth2 + drive.appdata) ─────

let gisLoadPromise: Promise<void> | null = null;

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Browser environment required for Google Sign-In.'));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) resolve();
      else {
        gisLoadPromise = null;
        reject(new Error('Google OAuth2 client unavailable after script load.'));
      }
    };
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Unable to load Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveToken(
  options?: { prompt?: '' | 'consent' | 'select_account' }
): Promise<string> {
  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Google OAuth2 client failed to initialize.');

  return new Promise<string>((resolve, reject) => {
    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: DEFAULT_GOOGLE_CLIENT_ID,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response.error) {
            reject(new Error(response.error_description || `Google OAuth error: ${response.error}`));
            return;
          }
          if (!response.access_token) {
            reject(new Error('No access token returned by Google OAuth.'));
            return;
          }
          resolve(response.access_token);
        },
        error_callback: (err) => {
          reject(new Error(err?.message || `Google Sign-In popup closed (${err?.type ?? 'cancelled'}).`));
        },
      });
      tokenClient.requestAccessToken({ prompt: options?.prompt ?? '' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to launch Google OAuth sign-in.'));
    }
  });
}

export function revokeDriveToken(accessToken: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const revoke = window.google?.accounts?.oauth2?.revoke;
    if (!accessToken || !revoke) {
      resolve();
      return;
    }
    try {
      revoke(accessToken, () => resolve());
    } catch {
      resolve();
    }
  });
}

async function findCloudSaveFileId(
  accessToken: string
): Promise<{ id: string; modifiedTime?: string } | null> {
  const query = encodeURIComponent(`name='${DRIVE_SAVE_FILENAME}' and trashed=false`);
  const url = `${DRIVE_FILES_API}?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${query}&pageSize=5`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    if (response.status === 401) throw new Error('TOKEN_EXPIRED');
    const detail = await response.text().catch(() => '');
    throw new Error(`Drive lookup failed (${response.status}): ${detail || response.statusText}`);
  }

  const data = (await response.json()) as {
    files?: Array<{ id?: string; modifiedTime?: string }>;
  };

  if (!data.files || data.files.length === 0) return null;
  const sorted = [...data.files].sort((a, b) =>
    (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? '')
  );
  const top = sorted[0];
  return top?.id ? { id: top.id, modifiedTime: top.modifiedTime } : null;
}

export async function uploadSaveToDrive(
  accessToken: string,
  save: AcademySave
): Promise<{ fileId: string; syncedAt: number }> {
  const existing = await findCloudSaveFileId(accessToken);
  const syncedAt = Date.now();
  const payload = JSON.stringify({ ...save, lastSavedAt: syncedAt, updatedAt: syncedAt }, null, 2);

  if (existing) {
    const patchUrl = `${DRIVE_UPLOAD_API}/${encodeURIComponent(existing.id)}?uploadType=media`;
    const res = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: payload,
    });
    if (!res.ok) {
      if (res.status === 401) throw new Error('TOKEN_EXPIRED');
      const detail = await res.text().catch(() => '');
      throw new Error(`Drive upload failed (${res.status}): ${detail || res.statusText}`);
    }
    const updated = (await res.json()) as { id?: string };
    return { fileId: updated.id ?? existing.id, syncedAt };
  }

  const boundary = `gemini_academy_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: DRIVE_SAVE_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payload,
    `--${boundary}--`,
  ].join('\r\n');

  const createRes = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!createRes.ok) {
    if (createRes.status === 401) throw new Error('TOKEN_EXPIRED');
    const detail = await createRes.text().catch(() => '');
    throw new Error(`Drive create failed (${createRes.status}): ${detail || createRes.statusText}`);
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created.id) throw new Error('Google Drive did not return a file ID.');
  return { fileId: created.id, syncedAt };
}

export async function downloadSaveFromDrive(
  accessToken: string
): Promise<{ save: AcademySave | null; modifiedTime?: string }> {
  const existing = await findCloudSaveFileId(accessToken);
  if (!existing) return { save: null };

  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(existing.id)}?alt=media`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    if (res.status === 401) throw new Error('TOKEN_EXPIRED');
    const detail = await res.text().catch(() => '');
    throw new Error(`Drive download failed (${res.status}): ${detail || res.statusText}`);
  }

  const rawText = await res.text();
  const parsed = normalizeAcademySave(JSON.parse(rawText));
  if (!parsed) throw new Error('Cloud save file is corrupted or incompatible.');
  return { save: parsed, modifiedTime: existing.modifiedTime };
}
