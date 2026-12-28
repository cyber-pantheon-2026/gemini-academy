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

export type WingId =
  | 'core'
  | 'east_rd'
  | 'north_sanctum'
  | 'west_library'
  | 'south_plaza'
  | 'agi_spire';

export type RoomId =
  | 'admissions'
  | 'pretraining'
  | 'lounge'
  | 'physics'
  | 'robotics'
  | 'rlhf'
  | 'exam'
  | 'production'
  | 'multimodal'
  | 'context_lib'
  | 'tool_forge'
  | 'festival_plaza'
  | 'potion_bazaar'
  | 'reasoning_tower'
  | 'ultra_gate';

export type FacultyId = 'claude' | 'chatgpt' | 'grok' | 'deepseek';
export type StaffId = 'kimi' | 'qwen' | 'minimax' | 'doubao';
export type ReviewSentiment = 'negative_queue' | 'positive_grad' | 'positive_dining' | 'positive_pet';

export interface AcademyReview {
  id: string;
  studentId?: number;
  variantId: CatVariantId;
  codeName: string;
  stars: number; // 1..5
  sentiment: ReviewSentiment;
  textIndex: number;
  roomId?: RoomId;
  outcome?: 'active' | 'graduated' | 'rage_quit';
  createdAt: number;
}

export type SnackRecipeId =
  | 'starlight_ramen'
  | 'dried_fish_chowder'
  | 'plasma_boba'
  | 'carbon_espresso';

export type RelicId =
  | 'starlight_fountain'
  | 'compute_obelisk'
  | 'golden_gemini_statue'
  | 'grand_bookshelf';

export type BoostId = 'gpu_overclock' | 'instant_grad_surge' | 'exam_pass_charm';

export type DaylightPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type TimeOfDayMode = 'auto' | DaylightPhase;
export type BuyMode = '1x' | '10x' | 'MAX';
export type BgmPlayMode = 'order' | 'shuffle' | 'loop';

export type Dir8 = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';

export interface GridPoint {
  gx: number;
  gy: number;
}

export interface WingDef {
  id: WingId;
  rect: { x1: number; y1: number; x2: number; y2: number };
  unlockCostGold: number;
  reqReputation: number;
  accent: string;
  icon: string;
  name: LocalizedText;
  description: LocalizedText;
}

export interface RelicDef {
  id: RelicId;
  gx: number;
  gy: number;
  propKey: string;
  icon: string;
  accent: string;
  costGold: number;
  costGems: number;
  tuitionBonusPct: number;
  speedBonusPct: number;
  examBonusPct: number;
  gemChanceBonusPct: number;
  name: LocalizedText;
  description: LocalizedText;
}

export interface BoostDef {
  id: BoostId;
  icon: string;
  accent: string;
  costGems: number;
  durationSec: number;
  name: LocalizedText;
  description: LocalizedText;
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
  examAptitudeBonus: number;
  name: LocalizedText;
  houseTitle: LocalizedText;
  lore: LocalizedText;
}

export type RoomKind = 'admissions' | 'training' | 'exam' | 'lounge' | 'production';

export interface RoomDef {
  id: RoomId;
  wingId: WingId;
  kind: RoomKind;
  rect: { x1: number; y1: number; x2: number; y2: number };
  door: GridPoint;
  lectern: GridPoint;
  /** Wide-spaced seat/workstation slots (>= 2.5 tiles apart to guarantee zero clipping!) */
  seatSlots: GridPoint[];
  accent: string;
  floorA: string;
  floorB: string;
  wallTop: string;
  wallSide: string;
  icon: string;
  propKind:
    | 'desk'
    | 'astrolabe'
    | 'golem'
    | 'cauldron'
    | 'exam_desk'
    | 'bed_snack'
    | 'portal'
    | 'reception'
    | 'bookshelf';
  unlockCostGold: number;
  unlockRank: number;
  baseOutputCost: number;
  baseSeatCost: number;
  /** Per-room seat cost multiplier (2.8x .. 4.6x per tier!) */
  seatGrowth: number;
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

export type TrackableMetric =
  | 'graduates'
  | 'exams_passed'
  | 'gold_earned'
  | 'rooms_unlocked'
  | 'wings_unlocked'
  | 'recipes_level'
  | 'variants_unlocked'
  | 'faculty_hired'
  | 'relics_owned'
  | 'pets_given'
  | 'orbs_collected'
  | 'offline_seconds'
  | 'headmaster_rank'
  | 'max_room_seats'
  | 'total_classes'
  | 'total_upgrades'
  | 'total_snacks'
  | 'total_seats'
  | 'faculty_total_level'
  | 'rooms_total_level';

export type DailyQuestKind = 'classes' | 'pets' | 'upgrades' | 'snacks' | 'exams' | 'grads';

export interface DailyQuestDef {
  id: string;
  kind: DailyQuestKind;
  icon: string;
  target: number;
  rewardGold: number;
  rewardGems: number;
  title: LocalizedText;
}

export interface DailyQuestState {
  dateKey: string; // YYYY-MM-DD local date
  classes: number;
  pets: number;
  upgrades: number;
  snacks: number;
  exams: number;
  grads: number;
  claimedIds: string[];
}

export interface EndlessAchievementDef {
  id: string;
  icon: string;
  metric: TrackableMetric;
  initialTiers: number[]; // e.g. [50, 150, 500, 1000] then 2x forever!
  baseGems: number;
  gemsStep: number;
  title: LocalizedText;
  description: LocalizedText;
}

export interface QuestDef {
  id: string;
  metric: TrackableMetric;
  target: number;
  rewardGold: number;
  rewardGems: number;
  title: LocalizedText;
}

export interface AchievementDef {
  id: string;
  icon: string;
  metric: TrackableMetric;
  target: number;
  rewardGems: number;
  title: LocalizedText;
  description: LocalizedText;
}

export interface DebugOverlayFlags {
  collisionGrid: boolean;
  wallEdges: boolean;
  livePaths: boolean;
  bakedChunks: boolean;
}

export interface RoomProgress {
  unlocked: boolean;
  outputLevel: number;
  seatLevel: number;
  speedLevel: number;
  examLevel: number;
  stallLevel?: number;
}

export interface AudioSettings {
  bgmVolume: number;
  sfxVolume: number;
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
  totalPetsGiven: number;
  totalOrbsCollected: number;
  totalClassesCompleted: number;
  totalUpgradesBought: number;
  totalSnacksServed: number;
  maxOfflineSecondsClaimed: number;
  headmasterRank: number;
  buyMode: BuyMode;
  timeMode: TimeOfDayMode;
  audio: AudioSettings;
  unlockedWings: WingId[];
  ownedRelics: RelicId[];
  relicLevels: Partial<Record<RelicId, number>>;
  swiftShoesLevel: number;
  starterIqTier?: number;
  overclockUntil: number;
  examCharmUntil: number;
  rooms: Record<RoomId, RoomProgress>;
  faculty: Record<FacultyId, number>;
  facultyAssignments: Partial<Record<FacultyId, RoomId | null>>;
  recipes: Record<SnackRecipeId, number>;
  unlockedVariants: CatVariantId[];
  variantGraduates: Partial<Record<CatVariantId, number>>;
  claimedQuests: string[];
  claimedAchievements: string[];
  dailyState: DailyQuestState;
  endlessAchievementTiers: Record<string, number>;
  satisfactionScore: number; // 0..100
  totalWalkouts: number;
  totalReviewsCount: number;
  recentReviews: AcademyReview[];
  introStorySeen: boolean;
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
  codeName: string;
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
  stamina: number;
  iq: number;
  petBoostSec: number;
  progress: number;
  durationSec: number;
  waitSec?: number;
  queueSlotIndex?: number;
  isSleeping?: boolean;
  sleepSec?: number;
  sleepTargetSec?: number;
  sleptThisClass?: boolean;
  wakeFlashSec?: number;
  benchSide?: 0 | 1;
  retakeCount?: number;
  diningPhase?: 'ordering' | 'eating';
  orderProgress?: number;
  hasWizardHat: boolean;
  examResult?: 'pass' | 'fail' | null;
  isAngryWalkout?: boolean;
  benchId?: string;
}

export interface InspectedCharacter {
  kind: 'student' | 'faculty';
  id: number | FacultyId;
  codeName: string;
  variantId?: CatVariantId;
  facultyId?: FacultyId;
  roomId: RoomId;
  stage?: StudentAgent['stage'];
  stamina?: number;
  iq?: number;
  impatiencePct?: number;
  progress?: number;
  petBoosted?: boolean;
  isSleeping?: boolean;
  diningPhase?: 'ordering' | 'eating';
  hasWizardHat?: boolean;
  isAngryWalkout?: boolean;
  benchId?: string;
}

export interface CollectibleOrb {
  id: number;
  gx: number;
  gy: number;
  kind: 'mana_orb' | 'dried_fish';
  rewardGold: number;
  rewardGems: number;
  age: number;
}

export interface VfxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  maxAge: number;
  rot?: number;
  vRot?: number;
  kind: 'spark' | 'star4' | 'smoke' | 'bolt' | 'confetti' | 'ring' | 'heart' | 'coin' | 'zzz' | 'pillar' | 'cloud';
}

export interface FloatingPopup {
  id: number;
  gx: number;
  gy: number;
  text: string;
  color: string;
  age: number;
}
