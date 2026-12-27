export type Locale = 'zh-TW' | 'en' | 'ja';

export interface LocalizedText {
  'zh-TW': string;
  en: string;
  ja: string;
}

export type CatVariantId =
  | 'starlight'
  | 'carbon'
  | 'hydrogen'
  | 'neon'
  | 'helium'
  | 'argon'
  | 'sakura'
  | 'nebula';

export type RoomId =
  | 'admissions'
  | 'pretraining'
  | 'physics'
  | 'robotics'
  | 'rlhf'
  | 'exam'
  | 'lounge'
  | 'production';

export type FacultyId = 'claude' | 'chatgpt' | 'grok' | 'deepseek';

export type SnackRecipeId =
  | 'starlight_ramen'
  | 'dried_fish_chowder'
  | 'plasma_boba'
  | 'carbon_espresso';

export type DaylightPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type TimeOfDayMode = 'auto' | DaylightPhase;
export type BuyMode = '1x' | '10x' | 'MAX';
export type BgmPlayMode = 'order' | 'shuffle' | 'loop';

export type Dir8 = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface CatVariantDef {
  id: CatVariantId;
  isFounding: boolean;
  palette: [string, string, string];
  spriteUrl?: string;
  spriteSheet8DirKey?: string;
  unlockCostGems: number;
  unlockRank: number;
  outputMultiplier: number;
  examAptitudeBonus: number; // +0.00..+0.15 pass rate bonus
  name: LocalizedText;
  houseTitle: LocalizedText;
  lore: LocalizedText;
}

export type RoomKind = 'admissions' | 'training' | 'exam' | 'lounge' | 'production';

export interface RoomDef {
  id: RoomId;
  kind: RoomKind;
  /** Inclusive tile rect on the 24x18 isometric grid */
  rect: { x1: number; y1: number; x2: number; y2: number };
  /** Corridor entry tile adjacent to the room door */
  door: GridPoint;
  /** Tile where the assigned Faculty professor stands */
  lectern: GridPoint;
  /** Up to 8 desk / workstation / bed / portal tiles inside the room */
  seatSlots: GridPoint[];
  accent: string;
  floorA: string;
  floorB: string;
  wallTop: string;
  wallSide: string;
  icon: string;
  propKind: 'desk' | 'astrolabe' | 'golem' | 'cauldron' | 'exam_desk' | 'bed_snack' | 'portal' | 'reception';
  unlockCostGold: number;
  unlockRank: number;
  baseOutputCost: number;
  baseSeatCost: number;
  baseSpeedCost: number;
  baseExamCost: number;
  baseSeats: number;
  maxSeats: number;
  baseDurationSec: number;
  baseOutputGold: number;
  baseExamBonus: number;
  name: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
}

export interface FacultyDef {
  id: FacultyId;
  accent: string;
  robeColor: string;
  hairColor: string;
  icon: string;
  hireCostGems: number;
  baseUpgradeCostGold: number;
  speedBonusPerLevel: number;
  outputBonusPerLevel: number;
  examBonusPerLevel: number;
  specialtyRoom: RoomId;
  name: LocalizedText;
  roleTitle: LocalizedText;
  description: LocalizedText;
}

export interface SnackRecipeDef {
  id: SnackRecipeId;
  icon: string;
  accent: string;
  unlockCostGold: number;
  baseUpgradeCost: number;
  baseRevenuePerSec: number;
  name: LocalizedText;
  description: LocalizedText;
}

export interface HeadmasterRankDef {
  rank: number;
  reqGraduates: number;
  costGold: number;
  outputBonusPct: number;
  title: LocalizedText;
  unlockSummary: LocalizedText;
}

export interface QuestDef {
  id: string;
  metric: 'graduates' | 'exams_passed' | 'gold_earned' | 'rooms_unlocked' | 'recipes_level' | 'variants_unlocked';
  target: number;
  rewardGold: number;
  rewardGems: number;
  title: LocalizedText;
}

export interface RoomProgress {
  unlocked: boolean;
  outputLevel: number;
  seatLevel: number;
  speedLevel: number;
  examLevel: number;
}

export interface AudioSettings {
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  playMode: BgmPlayMode;
  currentTrackIndex: number;
}

export interface BgmTrackDef {
  id: string;
  src: string;
  title: LocalizedText;
  mood: LocalizedText;
}

export interface AcademySave {
  version: number;
  locale: Locale;
  createdAt: number;
  updatedAt: number;
  lastSavedAt: number;
  gold: number;
  gems: number;
  reputation: number;
  totalGoldEarned: number;
  totalGraduates: number;
  totalExamsPassed: number;
  totalExamsFailed: number;
  headmasterRank: number;
  buyMode: BuyMode;
  timeMode: TimeOfDayMode;
  audio: AudioSettings;
  rooms: Record<RoomId, RoomProgress>;
  faculty: Record<FacultyId, number>; // 0 = not hired, >= 1 = level
  facultyAssignments: Partial<Record<FacultyId, RoomId | null>>;
  recipes: Record<SnackRecipeId, number>;
  unlockedVariants: CatVariantId[];
  variantGraduates: Partial<Record<CatVariantId, number>>;
  claimedQuests: string[];
}

export interface OfflineEarningsReport {
  elapsedSeconds: number;
  effectiveSeconds: number;
  wasCapped: boolean;
  graduatesEarned: number;
  tuitionGold: number;
  snackBarGold: number;
  totalGold: number;
  gemsEarned: number;
}

export interface StudentAgent {
  id: number;
  variantId: CatVariantId;
  gx: number;
  gy: number;
  dir: Dir8;
  walkCycle: number;
  path: GridPoint[];
  roomId: RoomId;
  seatIndex: number;
  stage: 'walking' | 'queuing' | 'training' | 'examining' | 'resting' | 'deploying' | 'leaving';
  completedCourses: number;
  progress: number; // 0..1
  durationSec: number;
  hasWizardHat: boolean;
  examResult?: 'pass' | 'fail' | null;
  statusBubble?: string;
}

export interface FloatingPopup {
  id: number;
  gx: number;
  gy: number;
  text: string;
  color: string;
  age: number;
}
