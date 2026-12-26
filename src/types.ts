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

export type FacilityId =
  | 'gate'
  | 'class_elements'
  | 'class_potions'
  | 'class_summon'
  | 'class_prompt'
  | 'class_quantum'
  | 'dorm'
  | 'snackbar'
  | 'arch';

export type FacultyId = 'claude' | 'chatgpt' | 'grok' | 'deepseek';

export type SnackRecipeId =
  | 'starlight_ramen'
  | 'dried_fish_chowder'
  | 'plasma_boba'
  | 'carbon_espresso';

export type DaylightPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type TimeOfDayMode = 'auto' | DaylightPhase;

export interface CatVariantDef {
  id: CatVariantId;
  isFounding: boolean;
  palette: [string, string, string];
  spriteUrl?: string;
  unlockCostGems: number;
  unlockRank: number;
  tuitionMultiplier: number;
  name: LocalizedText;
  houseTitle: LocalizedText;
  lore: LocalizedText;
}

export interface FacilityDef {
  id: FacilityId;
  kind: 'gate' | 'classroom' | 'dorm' | 'snackbar' | 'arch';
  /** Isometric grid coordinates */
  gx: number;
  gy: number;
  accent: string;
  roofColor: string;
  wallColor: string;
  icon: string;
  spriteUrl?: string;
  unlockCostGold: number;
  unlockRank: number;
  baseUpgradeCost: number;
  baseSeats: number;
  baseDurationSec: number;
  baseTuitionGold: number;
  name: LocalizedText;
  description: LocalizedText;
}

export interface FacultyDef {
  id: FacultyId;
  accent: string;
  icon: string;
  hireCostGems: number;
  baseUpgradeCostGold: number;
  bonusKind: 'teach_speed' | 'tuition' | 'snack_revenue' | 'gem_chance';
  bonusPerLevel: number;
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
  tuitionBonusPct: number;
  title: LocalizedText;
  unlockSummary: LocalizedText;
}

export interface QuestDef {
  id: string;
  metric: 'graduates' | 'gold_earned' | 'facilities_unlocked' | 'recipes_level' | 'variants_unlocked';
  target: number;
  rewardGold: number;
  rewardGems: number;
  title: LocalizedText;
}

export interface FacilityProgress {
  unlocked: boolean;
  level: number;
  seatLevel: number;
  speedLevel: number;
}

export interface AcademySave {
  version: number;
  locale: Locale;
  createdAt: number;
  updatedAt: number;
  lastSavedAt: number;
  gold: number;
  gems: number;
  totalGoldEarned: number;
  totalGraduates: number;
  headmasterRank: number;
  timeMode: TimeOfDayMode;
  soundEnabled: boolean;
  facilities: Record<FacilityId, FacilityProgress>;
  faculty: Record<FacultyId, number>; // 0 = not hired, >= 1 = level
  recipes: Record<SnackRecipeId, number>; // 0 = locked, >= 1 = level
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

export interface CampusStudentVisual {
  id: number;
  variantId: CatVariantId;
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  state: 'entering' | 'queuing' | 'studying' | 'dining' | 'resting' | 'graduating' | 'leaving';
  facilityId: FacilityId;
  progress: number; // 0..1
  durationSec: number;
  hasWizardHat: boolean;
  bobOffset: number;
}

export interface FloatingPopup {
  id: number;
  gx: number;
  gy: number;
  text: string;
  color: string;
  age: number;
}
