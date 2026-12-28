import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Coins,
  Gem,
  GraduationCap,
  Info,
  Maximize2,
  Moon,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACADEMY_QUESTS,
  ARCANE_BOOSTS,
  ARCANE_RELICS,
  CAT_VARIANTS,
  CAT_VARIANT_MAP,
  ENDLESS_ACHIEVEMENTS,
  FACULTY_LIST,
  FACULTY_MAP,
  HEADMASTER_RANKS,
  ROOMS,
  ROOM_MAP,
  SNACK_RECIPES,
  WING_MAP,
} from './data/academyData';
import {
  EXAM_QUALITY_MAX_LEVEL,
  GROWTH_EXAM,
  GROWTH_OUTPUT,
  GROWTH_SPEED,
  MIN_OFFLINE_POPUP_SECONDS,
  PRODUCTION_IQ_GOLD_FACTOR,
  STARTER_IQ_MAX_TIER,
  SWIFT_SHOES_MAX_LEVEL,
  applyOfflineEarnings,
  computeBulkUpgrade,
  computeOfflineEarnings,
  computeProductionPayout,
  createInitialSave,
  ensureDailyState,
  formatDuration,
  formatNumber,
  formatStarBadges,
  getCampusPopulationCap,
  getDailyQuestProgress,
  getDailyQuestsForDate,
  getDiningStallCount,
  getNextDiningStallCost,
  getEconomyRates,
  getEndlessTierGems,
  getEndlessTierTarget,
  getExamPassRate,
  getFacultyUpgradeCost,
  getMetricValue,
  getNextHeadmasterRank,
  getNextMilestone,
  getProductionGlobalMultiplier,
  getRecipeRevenuePerSec,
  getRecipeUpgradeCost,
  getRelicUpgradeCostGems,
  getRoomPassRate,
  getRoomPassRateBreakdown,
  getRoomStats,
  getSatisfactionStarRating,
  getSatisfactionTuitionMultiplier,
  getSecondsUntilMidnight,
  getStarterIqBonus,
  getStarterIqGenLabel,
  getStarterIqPassBonus,
  getStarterIqTuitionMult,
  getStarterIqUpgradeCostGems,
  getSwiftShoesCost,
  getSwiftShoesSpeedMult,
  isExamCharmActive,
  isOverclockActive,
  recordStudentReview,
  resolveDaylightPhase,
} from './engine/simulation';
import {
  downloadSaveFromDrive,
  exportSaveAsJson,
  loadLocalSave,
  parseImportedSaveFile,
  persistLocalSave,
  requestDriveToken,
  revokeDriveToken,
  uploadSaveToDrive,
} from './engine/cloudSave';
import { academyAudio } from './engine/audio';
import { spriteAnimator } from './engine/spriteAnimator';
import { UI_COPY, pickText } from './i18n';
import { CampusCanvas, type CameraZoomCommand } from './components/CampusCanvas';
import type {
  AcademyReview,
  AcademySave,
  BgmPlayMode,
  BoostId,
  BuyMode,
  CatVariantId,
  DaylightPhase,
  DebugOverlayFlags,
  FacultyId,
  InspectedCharacter,
  Locale,
  OfflineEarningsReport,
  RelicId,
  RoomId,
  SnackRecipeId,
  TimeOfDayMode,
  WingId,
} from './types';

type DrawerTab = 'campus' | 'shop' | 'snackbar' | 'faculty' | 'catdex' | 'quests' | null;
type QuestSubTab = 'main' | 'daily' | 'achievements';

const TIME_MODES: TimeOfDayMode[] = ['auto', 'dawn', 'day', 'dusk', 'night'];
const BUY_MODES: BuyMode[] = ['1x', '10x', 'MAX'];
const PLAY_MODES: BgmPlayMode[] = ['order', 'shuffle', 'loop'];

export default function App() {
  const [save, setSave] = useState<AcademySave>(() => {
    const loaded = loadLocalSave();
    return loaded ?? createInitialSave(Date.now(), 'zh-TW');
  });

  const [offlineReport, setOfflineReport] = useState<OfflineEarningsReport | null>(() => {
    const loaded = loadLocalSave();
    if (!loaded) return null;
    const report = computeOfflineEarnings(loaded, Date.now());
    return report.elapsedSeconds >= MIN_OFFLINE_POPUP_SECONDS ? report : null;
  });

  const [activeTab, setActiveTab] = useState<DrawerTab>(null);
  const [questSubTab, setQuestSubTab] = useState<QuestSubTab>('main');
  const [mainQuestFilter, setMainQuestFilter] = useState<'active' | 'done'>('active');
  const [selectedRoom, setSelectedRoom] = useState<RoomId | null>(null);
  const [selectedWing, setSelectedWing] = useState<WingId | null>(null);
  const [inspectedChar, setInspectedChar] = useState<InspectedCharacter | null>(null);
  const [petPulse, setPetPulse] = useState<{ studentId: number; seq: number } | null>(null);
  const [surgeSeq, setSurgeSeq] = useState(0);
  const [resetSeq, setResetSeq] = useState(0);
  const [congestedIds, setCongestedIds] = useState<RoomId[]>([]);
  const [roomQueues, setRoomQueues] = useState<Partial<Record<RoomId, number>>>({});
  const [campusPop, setCampusPop] = useState(0);
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [debugSnapshot, setDebugSnapshot] = useState<{ gold: number; gems: number } | null>(null);
  const [debugKeyInput, setDebugKeyInput] = useState('');
  const [debugError, setDebugError] = useState(false);
  const [debugOverlays, setDebugOverlays] = useState<DebugOverlayFlags>({
    collisionGrid: false,
    wallEdges: false,
    livePaths: false,
    bakedChunks: false,
  });
  const [debugPanelCollapsed, setDebugPanelCollapsed] = useState(false);
  const [infoModalRoomId, setInfoModalRoomId] = useState<RoomId | null>(null);
  const [followStudent, setFollowStudent] = useState<{ id: number; codeName: string } | null>(null);
  const [focusStudentReq, setFocusStudentReq] = useState<{
    studentId?: number;
    codeName: string;
    outcome?: 'active' | 'graduated' | 'rage_quit';
    seq: number;
  } | null>(null);
  const [zoomCmd, setZoomCmd] = useState<CameraZoomCommand | null>(null);
  const [storyIdx, setStoryIdx] = useState(0);
  const [storyChars, setStoryChars] = useState(0);
  const [nowDate, setNowDate] = useState(() => new Date());
  // v2.9 Auto 12-Real-Minute = 24-Game-Hour Day/Night Clock (1 real sec = 2 game mins; starts Day 1 08:00!)
  const [gameMinutes, setGameMinutes] = useState(8 * 60);
  const [toast, setToast] = useState<string | null>(null);

  // Music Player Modal state
  const [musicOpen, setMusicOpen] = useState(false);
  const [, setAudioTick] = useState(0);

  // Cloud Sync state
  const [cloudOpen, setCloudOpen] = useState(false);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<string>('');
  const [cloudConflict, setCloudConflict] = useState<{
    cloudSave: AcademySave;
    cloudTime: string;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const locale = save.locale;
  const copy = UI_COPY[locale];
  const gameDay = Math.floor(gameMinutes / 1440) + 1;
  const minuteOfDay = ((gameMinutes % 1440) + 1440) % 1440;
  const gameClockText = useMemo(() => {
    const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, '0');
    const mm = String(Math.floor(minuteOfDay % 60)).padStart(2, '0');
    return `Day ${gameDay} · ${hh}:${mm}`;
  }, [gameDay, minuteOfDay]);
  const daylight = useMemo<DaylightPhase>(() => {
    if (save.timeMode !== 'auto') return save.timeMode;
    if (minuteOfDay >= 300 && minuteOfDay < 480) return 'dawn';
    if (minuteOfDay >= 480 && minuteOfDay < 1020) return 'day';
    if (minuteOfDay >= 1020 && minuteOfDay < 1200) return 'dusk';
    return 'night';
  }, [minuteOfDay, save.timeMode]);
  const rates = useMemo(() => getEconomyRates(save), [save]);
  const nextRank = useMemo(() => getNextHeadmasterRank(save), [save]);
  const currentRankDef = useMemo(
    () => HEADMASTER_RANKS.find((r) => r.rank === save.headmasterRank) ?? HEADMASTER_RANKS[0],
    [save.headmasterRank]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Load BGM manifest, subscribe to playback state & auto-start 5-track sequential rotation on first user gesture!
  useEffect(() => {
    academyAudio.loadTracksManifest().then(() => {
      if (!saveRef.current.audio.muted && !academyAudio.getIsPlaying()) {
        academyAudio.loadAndPlayTrack(saveRef.current.audio.currentTrackIndex || 0);
      }
    });
    const unlockAutoplay = () => {
      if (!saveRef.current.audio.muted && !academyAudio.getIsPlaying()) {
        academyAudio.loadAndPlayTrack(saveRef.current.audio.currentTrackIndex || 0);
      }
      window.removeEventListener('pointerdown', unlockAutoplay);
      window.removeEventListener('keydown', unlockAutoplay);
    };
    window.addEventListener('pointerdown', unlockAutoplay, { passive: true });
    window.addEventListener('keydown', unlockAutoplay, { passive: true });
    const unsub = academyAudio.subscribe(() => setAudioTick((v) => v + 1));
    return () => {
      unsub();
      window.removeEventListener('pointerdown', unlockAutoplay);
      window.removeEventListener('keydown', unlockAutoplay);
    };
  }, []);

  // Keep Gold & Gems infinite while Beta Debug Mode is active (never depletes on any purchase!)
  useEffect(() => {
    if (!debugMode) return;
    if (save.gold < 999_999_999_000 || save.gems < 999_000) {
      setSave((prev) => ({
        ...prev,
        gold: 999_999_999_999,
        gems: 999_999,
      }));
    }
  }, [debugMode, save.gold, save.gems]);

  // Advance 12-min/day smooth auto-clock (1 game minute every 500ms = 2 game mins/real sec!)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setGameMinutes((m) => m + 1);
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  // Sync audio settings into engine
  useEffect(() => {
    academyAudio.applySettings(save.audio);
  }, [save.audio]);

  // Typewriter reveal for Opening Story Dialogue
  const activeStoryLine = copy.storyLines[storyIdx] ?? copy.storyLines[0];
  useEffect(() => {
    if (save.introStorySeen) return undefined;
    setStoryChars(0);
    const fullLen = activeStoryLine.text.length;
    const id = window.setInterval(() => {
      setStoryChars((c) => {
        if (c >= fullLen) {
          window.clearInterval(id);
          return fullLen;
        }
        return c + 2;
      });
    }, 24);
    return () => window.clearInterval(id);
  }, [save.introStorySeen, storyIdx, activeStoryLine.text]);

  // Real-time local clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Fluid passive income tick (1s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setSave((prev) => {
        const r = getEconomyRates(prev);
        const gain = r.totalGoldPerSec * 0.35;
        if (gain <= 0) return prev;
        return {
          ...prev,
          gold: prev.gold + gain,
          totalGoldEarned: prev.totalGoldEarned + gain,
          lastSavedAt: Date.now(),
          updatedAt: Date.now(),
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // LocalStorage autosave
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const id = window.setInterval(() => persistLocalSave(saveRef.current), 2500);
    const onHide = () => persistLocalSave(saveRef.current);
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  // Canvas lifecycle callbacks (classes & graduations award Gold only; Gems come from Quests & Endless Achievements!)
  const handleTrainingComplete = useCallback((gold: number) => {
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold + gold,
        totalGoldEarned: prev.totalGoldEarned + gold,
        totalClassesCompleted: (prev.totalClassesCompleted || 0) + 1,
        dailyState: { ...daily, classes: daily.classes + 1 },
        lastSavedAt: Date.now(),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleExamResult = useCallback((passed: boolean, gold: number) => {
    if (passed) academyAudio.playExamPass();
    else academyAudio.playExamFail();
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold + gold,
        totalGoldEarned: prev.totalGoldEarned + gold,
        totalExamsPassed: prev.totalExamsPassed + (passed ? 1 : 0),
        totalExamsFailed: prev.totalExamsFailed + (passed ? 0 : 1),
        dailyState: passed ? { ...daily, exams: daily.exams + 1 } : daily,
        lastSavedAt: Date.now(),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleProductionDeploy = useCallback(
    (variantId: CatVariantId, gold: number, _earnedGem: boolean) => {
      academyAudio.playGraduate();
      setSave((prev) => {
        const daily = ensureDailyState(prev);
        return {
          ...prev,
          gold: prev.gold + gold,
          reputation: prev.reputation + 2,
          totalGoldEarned: prev.totalGoldEarned + gold,
          totalGraduates: prev.totalGraduates + 1,
          dailyState: { ...daily, grads: (daily.grads || 0) + 1 },
          variantGraduates: {
            ...prev.variantGraduates,
            [variantId]: (prev.variantGraduates[variantId] || 0) + 1,
          },
          lastSavedAt: Date.now(),
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleSnackServed = useCallback((gold: number) => {
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold + gold,
        totalGoldEarned: prev.totalGoldEarned + gold,
        totalSnacksServed: (prev.totalSnacksServed || 0) + 1,
        dailyState: { ...daily, snacks: daily.snacks + 1 },
        lastSavedAt: Date.now(),
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleStudentReview = useCallback((rev: Omit<AcademyReview, 'id' | 'createdAt'>) => {
    if (rev.stars <= 2) academyAudio.playExamFail();
    setSave((prev) => recordStudentReview(prev, rev, Date.now()));
  }, []);

  const handleQueueStatsChange = useCallback(
    (counts: Partial<Record<RoomId, number>>, pop: number) => {
      setRoomQueues(counts);
      setCampusPop(pop);
    },
    []
  );

  const handleCollectOrb = useCallback(
    (gold: number, gems: number, label: string) => {
      academyAudio.playCoin();
      setSave((prev) => ({
        ...prev,
        gold: prev.gold + gold,
        gems: prev.gems + gems,
        totalGoldEarned: prev.totalGoldEarned + gold,
        totalOrbsCollected: (prev.totalOrbsCollected || 0) + 1,
        updatedAt: Date.now(),
      }));
      showToast(label);
    },
    [showToast]
  );

  const handleUpgradeSwiftShoes = () => {
    const lvl = save.swiftShoesLevel || 0;
    if (lvl >= SWIFT_SHOES_MAX_LEVEL) return;
    const cost = getSwiftShoesCost(lvl);
    if (save.gold < cost) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold - cost,
        swiftShoesLevel: (prev.swiftShoesLevel || 0) + 1,
        totalUpgradesBought: (prev.totalUpgradesBought || 0) + 1,
        dailyState: { ...daily, upgrades: daily.upgrades + 1 },
        updatedAt: Date.now(),
      };
    });
    showToast(`👟 ${copy.swiftShoesTitle} Lv.${lvl + 1}!`);
  };

  const handleUpgradeStarterIq = () => {
    const tier = save.starterIqTier || 0;
    if (tier >= STARTER_IQ_MAX_TIER) return;
    const gemCost = getStarterIqUpgradeCostGems(tier);
    if (save.gems < gemCost) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gems: prev.gems - gemCost,
        starterIqTier: (prev.starterIqTier || 0) + 1,
        totalUpgradesBought: (prev.totalUpgradesBought || 0) + 1,
        dailyState: { ...daily, upgrades: daily.upgrades + 1 },
        updatedAt: Date.now(),
      };
    });
    showToast(`🧠 ${copy.starterIqTitle} → ${getStarterIqGenLabel(tier + 1)} (+35 IQ)!`);
  };

  const handleUnlockWing = (wingId: WingId) => {
    const wing = WING_MAP[wingId];
    if (
      save.unlockedWings.includes(wingId) ||
      save.gold < wing.unlockCostGold ||
      save.reputation < wing.reqReputation
    ) {
      return;
    }
    academyAudio.playUpgrade();
    setSave((prev) => {
      const nextRooms = { ...prev.rooms };
      // Auto-open starter rooms inside newly expanded wing (exam + production for north, physics for east)
      const firstWingRoom = ROOMS.find((r) => r.wingId === wingId);
      for (const r of ROOMS) {
        if (r.wingId === wingId && (r.unlockCostGold === 0 || r.id === firstWingRoom?.id)) {
          nextRooms[r.id] = { unlocked: true, outputLevel: 1, seatLevel: 1, speedLevel: 1, examLevel: 1 };
        }
      }
      return {
        ...prev,
        gold: prev.gold - wing.unlockCostGold,
        unlockedWings: [...prev.unlockedWings, wingId],
        rooms: nextRooms,
        updatedAt: Date.now(),
      };
    });
    setSelectedWing(null);
    showToast(`✨ ${pickText(wing.name, locale)}`);
  };

  const handleBuyRelic = (relicId: RelicId) => {
    const relic = ARCANE_RELICS.find((r) => r.id === relicId);
    if (!relic) return;
    const owned = save.ownedRelics.includes(relicId);
    if (!owned) {
      if (save.gold < relic.costGold || save.gems < relic.costGems) return;
      academyAudio.playUpgrade();
      setSave((prev) => ({
        ...prev,
        gold: prev.gold - relic.costGold,
        gems: prev.gems - relic.costGems,
        ownedRelics: [...prev.ownedRelics, relicId],
        relicLevels: { ...(prev.relicLevels || {}), [relicId]: 1 },
        updatedAt: Date.now(),
      }));
      showToast(`${relic.icon} ${pickText(relic.name, locale)} Lv.1`);
    } else {
      const curLvl = (save.relicLevels || {})[relicId] || 1;
      const gemCost = getRelicUpgradeCostGems(curLvl);
      if (save.gems < gemCost) return;
      academyAudio.playUpgrade();
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - gemCost,
        relicLevels: { ...(prev.relicLevels || {}), [relicId]: curLvl + 1 },
        updatedAt: Date.now(),
      }));
      showToast(`${relic.icon} ${pickText(relic.name, locale)} Lv.${curLvl + 1}!`);
    }
  };

  const handleBuyBoost = (boostId: BoostId) => {
    const boost = ARCANE_BOOSTS.find((b) => b.id === boostId);
    if (!boost || save.gems < boost.costGems) return;
    academyAudio.playUpgrade();
    const now = Date.now();
    if (boostId === 'gpu_overclock') {
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - boost.costGems,
        overclockUntil: Math.max(now, prev.overclockUntil) + boost.durationSec * 1000,
        updatedAt: now,
      }));
      showToast(copy.overclockActive);
    } else if (boostId === 'exam_pass_charm') {
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - boost.costGems,
        examCharmUntil: Math.max(now, prev.examCharmUntil) + boost.durationSec * 1000,
        updatedAt: now,
      }));
      showToast(copy.examCharmActive);
    } else if (boostId === 'instant_grad_surge') {
      const surgeGold = Math.max(250, Math.round(rates.totalGoldPerSec * 1800));
      const surgeGrads = Math.max(5, Math.round(rates.graduatesPerMin * 10));
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - boost.costGems,
        gold: prev.gold + surgeGold,
        totalGoldEarned: prev.totalGoldEarned + surgeGold,
        totalGraduates: prev.totalGraduates + surgeGrads,
        reputation: prev.reputation + surgeGrads * 2,
        updatedAt: now,
      }));
      setSurgeSeq((s) => s + 1);
      showToast(`🚀 +${formatNumber(surgeGold)}G · +${surgeGrads}🎓`);
    }
  };

  const handleClaimOffline = () => {
    if (!offlineReport) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      const next = applyOfflineEarnings(prev, offlineReport, Date.now());
      persistLocalSave(next);
      return next;
    });
    setOfflineReport(null);
  };

  const handleClickReviewItem = useCallback(
    (rev: AcademyReview) => {
      academyAudio.playClick();
      setActiveTab(null);
      setReviewsOpen(false);
      if (rev.studentId != null) {
        setFollowStudent({ id: rev.studentId, codeName: rev.codeName });
      }
      setFocusStudentReq({
        studentId: rev.studentId,
        codeName: rev.codeName,
        outcome: rev.outcome,
        seq: Date.now(),
      });
    },
    []
  );

  const handleFocusStudentMissing = useCallback(
    (codeName: string, outcome?: 'active' | 'graduated' | 'rage_quit') => {
      setFollowStudent(null);
      const tpl =
        outcome === 'graduated'
          ? copy.reviewToastGrad
          : outcome === 'rage_quit'
            ? copy.reviewToastAngry
            : copy.reviewToastGone;
      showToast(tpl.replace('{name}', codeName));
    },
    [copy, showToast]
  );

  const handleStopFollow = useCallback(() => {
    setFollowStudent(null);
  }, []);

  const handleUpgradeDiningStall = () => {
    const current = getDiningStallCount(save);
    if (current >= 4) return;
    const cost = getNextDiningStallCost(save);
    if (!debugMode && save.gold < cost) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: debugMode ? prev.gold : prev.gold - cost,
      totalUpgradesBought: (prev.totalUpgradesBought || 0) + 1,
      rooms: {
        ...prev.rooms,
        lounge: {
          ...prev.rooms.lounge,
          stallLevel: Math.min(4, (prev.rooms.lounge?.stallLevel ?? 1) + 1),
        },
      },
      updatedAt: Date.now(),
    }));
  };

  const handleEnableDebug = () => {
    if (debugKeyInput.trim() === 'testing') {
      academyAudio.playUpgrade();
      setDebugError(false);
      setDebugSnapshot({ gold: save.gold, gems: save.gems });
      setDebugMode(true);
      setSave((prev) => ({ ...prev, gold: 999_999_999_999, gems: 999_999 }));
      setDebugKeyInput('');
      showToast(copy.settingsDebugActive);
    } else {
      setDebugError(true);
    }
  };

  const handleDisableDebug = () => {
    academyAudio.playClick();
    setDebugMode(false);
    setDebugOverlays({ collisionGrid: false, wallEdges: false, livePaths: false, bakedChunks: false });
    if (debugSnapshot) {
      setSave((prev) => ({ ...prev, gold: debugSnapshot.gold, gems: debugSnapshot.gems }));
    }
    setDebugSnapshot(null);
  };

  // Room unlock & exponential bulk upgrades
  const handleUnlockRoom = (id: RoomId) => {
    const def = ROOM_MAP[id];
    if (!save.unlockedWings.includes(def.wingId)) return;
    if (save.headmasterRank < def.unlockRank || save.gold < def.unlockCostGold) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold - def.unlockCostGold,
      rooms: {
        ...prev.rooms,
        [id]: { unlocked: true, outputLevel: 1, seatLevel: 1, speedLevel: 1, examLevel: 1 },
      },
      updatedAt: Date.now(),
    }));
  };

  const handleBulkUpgradeRoom = (
    id: RoomId,
    field: 'outputLevel' | 'seatLevel' | 'speedLevel' | 'examLevel'
  ) => {
    const def = ROOM_MAP[id];
    const prog = save.rooms[id];
    const baseCost =
      field === 'outputLevel'
        ? def.baseOutputCost
        : field === 'seatLevel'
          ? def.baseSeatCost
          : field === 'speedLevel'
            ? def.baseSpeedCost
            : def.baseExamCost;
    const growth =
      field === 'outputLevel'
        ? GROWTH_OUTPUT
        : field === 'seatLevel'
          ? def.seatGrowth
          : field === 'speedLevel'
            ? GROWTH_SPEED
            : GROWTH_EXAM;
    const maxLvl =
      field === 'seatLevel'
        ? def.maxSeats - def.baseSeats + 1
        : field === 'examLevel'
          ? EXAM_QUALITY_MAX_LEVEL
          : 999;

    const bulk = computeBulkUpgrade(baseCost, growth, prog[field], save.buyMode, save.gold, maxLvl);
    if (bulk.count <= 0 || save.gold < bulk.totalCost) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold - bulk.totalCost,
        totalUpgradesBought: (prev.totalUpgradesBought || 0) + bulk.count,
        dailyState: { ...daily, upgrades: daily.upgrades + bulk.count },
        rooms: {
          ...prev.rooms,
          [id]: {
            ...prev.rooms[id],
            [field]: prev.rooms[id][field] + bulk.count,
          },
        },
        updatedAt: Date.now(),
      };
    });
  };

  // Recipes
  const handleUpgradeRecipe = (id: SnackRecipeId) => {
    const cost = getRecipeUpgradeCost(save, id);
    if (save.gold < cost) return;
    academyAudio.playCoin();
    setSave((prev) => {
      const daily = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold - cost,
        totalUpgradesBought: (prev.totalUpgradesBought || 0) + 1,
        dailyState: { ...daily, upgrades: daily.upgrades + 1 },
        recipes: { ...prev.recipes, [id]: (prev.recipes[id] || 0) + 1 },
        updatedAt: Date.now(),
      };
    });
  };

  // Faculty Hire / Upgrade (v2.4: BOTH Hire & Upgrade spend Star Gems 💎; ONLY teaching/exam rooms allowed!)
  const handleUpgradeFaculty = (id: FacultyId) => {
    const lvl = save.faculty[id] || 0;
    const cost = getFacultyUpgradeCost(save, id);
    if (save.gems < cost) return;
    academyAudio.playUpgrade();
    if (lvl === 0) {
      // Auto-assign ONLY if an eligible unlocked teaching/exam room is unoccupied; otherwise start Idle!
      const occupied = new Set(Object.values(save.facultyAssignments).filter(Boolean));
      const specialty = FACULTY_MAP[id].specialtyRoom;
      const eligibleRooms = ROOMS.filter(
        (r) =>
          r.kind === 'training' &&
          save.unlockedWings.includes(r.wingId) &&
          save.rooms[r.id]?.unlocked &&
          !occupied.has(r.id)
      );
      const autoRoom =
        eligibleRooms.find((r) => r.id === specialty)?.id ?? eligibleRooms[0]?.id ?? null;
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - cost,
        faculty: { ...prev.faculty, [id]: 1 },
        facultyAssignments: { ...prev.facultyAssignments, [id]: autoRoom },
        updatedAt: Date.now(),
      }));
    } else {
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - cost,
        faculty: { ...prev.faculty, [id]: lvl + 1 },
        updatedAt: Date.now(),
      }));
    }
  };

  const handleAssignFaculty = (facultyId: FacultyId, roomId: RoomId | null) => {
    academyAudio.playClick();
    setSave((prev) => {
      const nextAssign = { ...prev.facultyAssignments };
      // Ensure 1 professor per room: unassign anyone else currently in that room
      if (roomId) {
        for (const fid of Object.keys(nextAssign) as FacultyId[]) {
          if (nextAssign[fid] === roomId) nextAssign[fid] = null;
        }
      }
      nextAssign[facultyId] = roomId;
      return { ...prev, facultyAssignments: nextAssign, updatedAt: Date.now() };
    });
  };

  const handleUnlockVariant = (id: CatVariantId, costGems: number, reqRank: number) => {
    if (save.unlockedVariants.includes(id) || save.headmasterRank < reqRank || save.gems < costGems) {
      return;
    }
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gems: prev.gems - costGems,
      unlockedVariants: [...prev.unlockedVariants, id],
      updatedAt: Date.now(),
    }));
  };

  const handlePromoteRank = () => {
    if (!nextRank) return;
    if (!debugMode && (save.totalGraduates < nextRank.reqGraduates || save.gold < nextRank.costGold)) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      // Automatically unlock any Cat Dex breeds tied to this Headmaster Rank (unlockCostGems === 0)!
      const newlyUnlocked = CAT_VARIANTS.filter(
        (v) =>
          v.unlockCostGems === 0 &&
          v.unlockRank <= nextRank.rank &&
          !prev.unlockedVariants.includes(v.id)
      ).map((v) => v.id);
      return {
        ...prev,
        gold: debugMode ? prev.gold : prev.gold - nextRank.costGold,
        headmasterRank: nextRank.rank,
        unlockedVariants: [...prev.unlockedVariants, ...newlyUnlocked],
        updatedAt: Date.now(),
      };
    });
  };

  const handleClaimQuest = (questId: string, rewardGold: number, rewardGems: number) => {
    if (save.claimedQuests.includes(questId)) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold + rewardGold,
      gems: prev.gems + rewardGems,
      totalGoldEarned: prev.totalGoldEarned + rewardGold,
      claimedQuests: [...prev.claimedQuests, questId],
      updatedAt: Date.now(),
    }));
  };

  const handleClaimDailyQuest = (questId: string, rewardGold: number, rewardGems: number) => {
    const daily = ensureDailyState(save);
    if (daily.claimedIds.includes(questId)) return;
    academyAudio.playUpgrade();
    setSave((prev) => {
      const d = ensureDailyState(prev);
      return {
        ...prev,
        gold: prev.gold + rewardGold,
        gems: prev.gems + rewardGems,
        totalGoldEarned: prev.totalGoldEarned + rewardGold,
        dailyState: { ...d, claimedIds: [...d.claimedIds, questId] },
        updatedAt: Date.now(),
      };
    });
  };

  const handleClaimEndlessAchievement = (achId: string, rewardGems: number) => {
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gems: prev.gems + rewardGems,
      endlessAchievementTiers: {
        ...(prev.endlessAchievementTiers || {}),
        [achId]: ((prev.endlessAchievementTiers || {})[achId] || 0) + 1,
      },
      updatedAt: Date.now(),
    }));
  };

  // v2.7 Claim All ready Main Quests, Daily Quests & Endless Achievements in one click!
  const handleClaimAllQuests = () => {
    let totalGold = 0;
    let totalGems = 0;
    const nextClaimedMain = [...save.claimedQuests];
    const daily = ensureDailyState(save);
    const nextClaimedDaily = [...daily.claimedIds];
    const nextEndless = { ...(save.endlessAchievementTiers || {}) };

    for (const q of ACADEMY_QUESTS) {
      if (!nextClaimedMain.includes(q.id) && getMetricValue(save, q.metric) >= q.target) {
        nextClaimedMain.push(q.id);
        totalGold += q.rewardGold;
        totalGems += q.rewardGems;
      }
    }

    for (const dq of getDailyQuestsForDate(daily.dateKey)) {
      if (!nextClaimedDaily.includes(dq.id) && getDailyQuestProgress(daily, dq.kind) >= dq.target) {
        nextClaimedDaily.push(dq.id);
        totalGold += dq.rewardGold;
        totalGems += dq.rewardGems;
      }
    }

    for (const ach of ENDLESS_ACHIEVEMENTS) {
      let tier = nextEndless[ach.id] || 0;
      const val = getMetricValue(save, ach.metric);
      while (val >= getEndlessTierTarget(ach, tier) && tier < 200) {
        totalGems += getEndlessTierGems(ach, tier);
        tier += 1;
      }
      nextEndless[ach.id] = tier;
    }

    if (totalGold === 0 && totalGems === 0) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold + totalGold,
      gems: prev.gems + totalGems,
      totalGoldEarned: prev.totalGoldEarned + totalGold,
      claimedQuests: nextClaimedMain,
      dailyState: { ...ensureDailyState(prev), claimedIds: nextClaimedDaily },
      endlessAchievementTiers: nextEndless,
      updatedAt: Date.now(),
    }));
    const parts: string[] = [];
    if (totalGold > 0) parts.push(`+${formatNumber(totalGold)}G`);
    if (totalGems > 0) parts.push(`+${formatNumber(totalGems)}💎`);
    showToast(`✨ ${parts.join(' · ')}`);
  };

  const handleResetAcademy = () => {
    academyAudio.playClick();
    const fresh = createInitialSave(Date.now(), locale);
    setSave(fresh);
    persistLocalSave(fresh);
    setResetSeq((s) => s + 1);
    setStoryIdx(0);
    setStoryChars(0);
    setSelectedRoom(null);
    setSelectedWing(null);
    setInspectedChar(null);
    setActiveTab(null);
    setCloudOpen(false);
  };

  // Cloud Sync handlers
  const handleGoogleSignIn = async () => {
    setCloudBusy(true);
    setCloudStatus('');
    try {
      const token = await requestDriveToken({ prompt: 'select_account' });
      setDriveToken(token);
      setCloudStatus(copy.cloudConnected);
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    if (driveToken) await revokeDriveToken(driveToken);
    setDriveToken(null);
    setCloudConflict(null);
    setCloudStatus(copy.cloudDisconnected);
  };

  const handleCloudUpload = async () => {
    if (!driveToken) return;
    setCloudBusy(true);
    try {
      const res = await uploadSaveToDrive(driveToken, save);
      setCloudConflict(null);
      setCloudStatus(`✓ ${new Date(res.syncedAt).toLocaleTimeString()}`);
      showToast('☁️ ' + copy.cloudUpload);
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudDownload = async () => {
    if (!driveToken) return;
    setCloudBusy(true);
    try {
      const res = await downloadSaveFromDrive(driveToken);
      if (!res.save) {
        setCloudStatus('No cloud save found yet.');
        return;
      }
      if (Math.abs(res.save.updatedAt - save.updatedAt) > 10_000) {
        setCloudConflict({
          cloudSave: res.save,
          cloudTime: new Date(res.save.updatedAt).toLocaleString(),
        });
      } else {
        setSave(res.save);
        persistLocalSave(res.save);
        setCloudStatus('✓ Synced');
      }
    } catch (err) {
      setCloudStatus(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setCloudBusy(false);
    }
  };

  const cycleTimeMode = () => {
    academyAudio.playClick();
    // Jump smoothly to the next day/night phase while keeping the 12-min auto-cycle ticking!
    const nextHour =
      daylight === 'dawn' ? 11 : daylight === 'day' ? 18 : daylight === 'dusk' ? 22 : 6;
    setGameMinutes((m) => {
      const dayBase = Math.floor(m / 1440) * 1440;
      const target = dayBase + nextHour * 60;
      return target <= m ? target + 1440 : target;
    });
    if (save.timeMode !== 'auto') {
      setSave((p) => ({ ...p, timeMode: 'auto' }));
    }
  };

  const tracks = academyAudio.getTracks();
  const isPlayingBgm = academyAudio.getIsPlaying();
  const currentTrack = tracks[save.audio.currentTrackIndex % tracks.length] ?? tracks[0];

  const currentDailyState = useMemo(() => ensureDailyState(save, nowDate.getTime()), [save, nowDate]);
  const todaysDailyQuests = useMemo(
    () => getDailyQuestsForDate(currentDailyState.dateKey),
    [currentDailyState.dateKey]
  );
  const secondsUntilDailyReset = getSecondsUntilMidnight(nowDate.getTime());

  const claimableMainCount = ACADEMY_QUESTS.filter(
    (q) => !save.claimedQuests.includes(q.id) && getMetricValue(save, q.metric) >= q.target
  ).length;
  const claimableDailyCount = todaysDailyQuests.filter(
    (dq) =>
      !currentDailyState.claimedIds.includes(dq.id) &&
      getDailyQuestProgress(currentDailyState, dq.kind) >= dq.target
  ).length;
  const claimableEndlessCount = ENDLESS_ACHIEVEMENTS.filter((ach) => {
    const tier = (save.endlessAchievementTiers || {})[ach.id] || 0;
    return getMetricValue(save, ach.metric) >= getEndlessTierTarget(ach, tier);
  }).length;
  const claimableQuestCount = claimableMainCount + claimableDailyCount + claimableEndlessCount;

  const selectedDef = selectedRoom ? ROOM_MAP[selectedRoom] : null;
  const selectedProg = selectedRoom ? save.rooms[selectedRoom] : null;
  const selectedStats = selectedRoom ? getRoomStats(save, selectedRoom) : null;
  const nextMilestone = selectedProg ? getNextMilestone(selectedProg.outputLevel) : null;

  const timeIcon =
    daylight === 'dawn' ? (
      <Sunrise size={15} />
    ) : daylight === 'day' ? (
      <Sun size={15} />
    ) : daylight === 'dusk' ? (
      <Sunset size={15} />
    ) : (
      <Moon size={15} />
    );

  return (
    <div className={`academy-app daylight-${daylight}`} data-testid="academy-app">
      {/* Cutaway 72x54 Grand Medieval City Campus */}
      <CampusCanvas
        save={save}
        locale={locale}
        daylight={daylight}
        minuteOfDay={minuteOfDay}
        debugOverlays={debugMode ? debugOverlays : undefined}
        selectedRoomId={selectedRoom}
        petPulse={petPulse}
        surgeSeq={surgeSeq}
        resetSeq={resetSeq}
        zoomCmd={zoomCmd}
        followStudentId={followStudent?.id ?? null}
        focusStudentReq={focusStudentReq}
        onStopFollow={handleStopFollow}
        onFocusStudentMissing={handleFocusStudentMissing}
        onSelectRoom={(id) => {
          academyAudio.playClick();
          setSelectedRoom(id);
          setSelectedWing(null);
          setInspectedChar(null);
          setActiveTab(null);
        }}
        onSelectLockedWing={(wingId) => {
          academyAudio.playClick();
          setSelectedWing(wingId);
          setSelectedRoom(null);
          setInspectedChar(null);
          setActiveTab(null);
        }}
        onInspectCharacter={(char) => {
          academyAudio.playClick();
          setInspectedChar(char);
          setSelectedRoom(null);
          setSelectedWing(null);
          setActiveTab(null);
        }}
        onCollectOrb={handleCollectOrb}
        onTrainingComplete={handleTrainingComplete}
        onExamResult={handleExamResult}
        onProductionDeploy={handleProductionDeploy}
        onSnackServed={handleSnackServed}
        onStudentReview={handleStudentReview}
        onCongestionChange={setCongestedIds}
        onQueueStatsChange={handleQueueStatsChange}
      />

      {/* Clean Centered Top HUD (NO top-left brand pill, absolute pixel-centered resources!) */}
      <header className="hud-top">
        <div className="hud-spacer" aria-hidden="true" />

        <div className="hud-resources" data-testid="hud-resources">
          <div className="res-pill gold" data-testid="hud-gold">
            <Coins size={15} />
            <strong>{debugMode ? '∞' : formatNumber(save.gold)}</strong>
            <span className="res-rate">
              +{formatNumber(rates.totalGoldPerSec)}
              {copy.perSec}
            </span>
          </div>
          <div className="res-pill gems" data-testid="hud-gems">
            <Gem size={15} />
            <strong>{debugMode ? '∞' : formatNumber(save.gems)}</strong>
          </div>
          {debugMode && (
            <span className="debug-badge-pill" data-testid="debug-active-pill">
              🧪 DEBUG
            </span>
          )}
          <div className="res-pill grads" data-testid="hud-grads">
            <GraduationCap size={15} />
            <strong>{formatNumber(save.totalGraduates)}</strong>
            <span className="res-rate">
              {copy.examRateLabel} {Math.round(getExamPassRate(save) * 100)}%
            </span>
          </div>
          <button
            type="button"
            className="res-pill reviews-pill"
            data-testid="hud-reviews-btn"
            onClick={() => {
              academyAudio.playClick();
              setSelectedRoom(null);
              setSelectedWing(null);
              setInspectedChar(null);
              setActiveTab(null);
              setReviewsOpen(true);
            }}
          >
            <span>⭐</span>
            <strong>{getSatisfactionStarRating(save.satisfactionScore ?? 82).toFixed(1)}</strong>
            <span className="res-rate">({Math.round(save.satisfactionScore ?? 82)}%)</span>
          </button>
        </div>

        <div className="hud-controls">
          <button
            type="button"
            className="hud-icon-btn"
            onClick={cycleTimeMode}
            data-testid="time-mode-btn"
            title={copy.timeAuto}
          >
            {timeIcon}
            <span className="hide-mobile" data-testid="game-clock-label">
              {save.timeMode === 'auto'
                ? `${gameClockText} ${copy.timePhases[daylight]}`
                : `${gameClockText} · ${copy.timePhases[daylight]}`}
            </span>
          </button>

          <button
            type="button"
            className="hud-icon-btn"
            onClick={() => {
              academyAudio.playClick();
              setSettingsOpen(true);
            }}
            data-testid="settings-btn"
            aria-label={copy.settingsTitle}
            title={copy.settingsTitle}
          >
            <Settings size={16} />
            <span className="hide-mobile">{copy.settingsBtn}</span>
          </button>
        </div>
      </header>

      {/* Active Timed Boost Indicators ONLY (zero permanent tutorial or global congestion banners!) */}
      {(isOverclockActive(save) || isExamCharmActive(save)) && (
        <div className="campus-hint-bar">
          {isOverclockActive(save) && (
            <span className="boost-pill">{copy.overclockActive}</span>
          )}
          {isExamCharmActive(save) && (
            <span className="boost-pill">{copy.examCharmActive}</span>
          )}
        </div>
      )}

      {/* Floating Camera Zoom Controls (+ / - / Fit) */}
      <div className="zoom-controls" data-testid="zoom-controls">
        <button
          type="button"
          className="zoom-btn"
          title={copy.zoomIn}
          data-testid="zoom-in-btn"
          onClick={() => setZoomCmd({ kind: 'in', seq: Date.now() })}
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          className="zoom-btn"
          title={copy.zoomOut}
          data-testid="zoom-out-btn"
          onClick={() => setZoomCmd({ kind: 'out', seq: Date.now() })}
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className="zoom-btn"
          title={copy.zoomFit}
          data-testid="zoom-fit-btn"
          onClick={() => setZoomCmd({ kind: 'reset', seq: Date.now() })}
        >
          <Maximize2 size={15} />
        </button>
      </div>

      {/* v3.0 Left-Side Collapsible Debug Panel (ONLY visible while Beta Debug Mode is active!) */}
      {debugMode && (
        <aside
          className={`debug-overlay-bar ${debugPanelCollapsed ? 'is-collapsed' : ''}`}
          data-testid="debug-overlay-bar"
        >
          <div className="debug-overlay-head">
            <span>🧪 Debug Panel</span>
            <button
              type="button"
              className="debug-collapse-btn"
              onClick={() => setDebugPanelCollapsed((v) => !v)}
            >
              {debugPanelCollapsed ? '展開' : '收合'}
            </button>
          </div>
          {!debugPanelCollapsed && (
            <>
              <div className="debug-stats-mini">
                <span>Active Cats: <strong>{campusPop}</strong></span>
                <span>Rooms: <strong>{Object.values(save.rooms).filter((r) => r.unlocked).length}</strong></span>
              </div>
              <div className="debug-overlay-toggles">
                {(
                  [
                    ['collisionGrid', '🟩 NavMesh 尋路碰撞格'],
                    ['wallEdges', '🧱 牆壁阻擋邊線'],
                    ['livePaths', '🧭 即時 A* 尋路路線'],
                    ['bakedChunks', '🗺️ Baked Chunk 邊界'],
                  ] as Array<[keyof DebugOverlayFlags, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`debug-toggle-chip ${debugOverlays[key] ? 'is-on' : ''}`}
                    data-testid={`debug-toggle-${key}`}
                    onClick={() =>
                      setDebugOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
                    }
                  >
                    {debugOverlays[key] ? '☑' : '☐'} {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>
      )}

      {/* v2.9 Floating Follow Camera Status Pill */}
      {followStudent && (
        <div className="follow-cam-pill" data-testid="follow-cam-pill">
          <span>
            {copy.followBannerPrefix}
            {followStudent.codeName}
          </span>
          <button
            type="button"
            className="follow-cam-stop"
            data-testid="follow-cam-stop-btn"
            onClick={() => {
              academyAudio.playClick();
              setFollowStudent(null);
            }}
          >
            {copy.followCameraStopBtn}
          </button>
        </div>
      )}

      {/* Interactive Character Inspector Card (Click any Gemini Cat on Campus!) */}
      {inspectedChar && (
        <aside className="facility-inspector char-inspector" data-testid="character-inspector">
          <div className="inspector-head">
            <div className="inspector-title-row">
              {inspectedChar.variantId && CAT_VARIANT_MAP[inspectedChar.variantId]?.spriteUrl ? (
                <div
                  className="cat-avatar-frame"
                  style={{
                    background: `linear-gradient(135deg, ${CAT_VARIANT_MAP[inspectedChar.variantId].palette[0]}, ${CAT_VARIANT_MAP[inspectedChar.variantId].palette[2]})`,
                  }}
                >
                  <img
                    src={CAT_VARIANT_MAP[inspectedChar.variantId].spriteUrl}
                    alt={inspectedChar.codeName}
                  />
                </div>
              ) : (
                <span className="inspector-icon" style={{ background: '#8b5cf6' }}>
                  🐱
                </span>
              )}
              <div>
                <h3>
                  {inspectedChar.variantId
                    ? pickText(CAT_VARIANT_MAP[inspectedChar.variantId].name, locale)
                    : inspectedChar.codeName}
                </h3>
                <p>
                  {copy.charModelCode}: {inspectedChar.codeName}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="close-x-btn"
              onClick={() => {
                setInspectedChar(null);
                setFollowStudent(null);
              }}
              aria-label={copy.closeBtn}
            >
              <X size={18} />
            </button>
          </div>
          <div className="inspector-stats" style={{ marginTop: 10 }}>
            <div className="stat-row">
              <span>{copy.charRace}</span>
              <strong>
                {inspectedChar.variantId
                  ? pickText(CAT_VARIANT_MAP[inspectedChar.variantId].houseTitle, locale)
                  : '—'}
              </strong>
            </div>
            <div className="stat-row">
              <span>{copy.charStatus}</span>
              <strong
                style={{
                  color: inspectedChar.isAngryWalkout
                    ? '#F87171'
                    : inspectedChar.isSleeping
                      ? '#C084FC'
                      : inspectedChar.stage === 'leaving' || inspectedChar.hasWizardHat
                        ? '#4ADE80'
                        : inspectedChar.diningPhase === 'ordering'
                          ? '#F59E0B'
                          : '#FDE047',
                }}
              >
                {(() => {
                  if (inspectedChar.isAngryWalkout) return copy.statusAngryWalkout;
                  if (inspectedChar.stage === 'leaving') return copy.statusGraduated;
                  if (inspectedChar.isSleeping) return copy.statusSleeping;
                  if (inspectedChar.benchId && inspectedChar.stage === 'resting') return copy.statusBenchResting;
                  if (inspectedChar.stage === 'queuing') return copy.statusQueuing;
                  if (inspectedChar.stage === 'walking') return copy.statusWalking;
                  if (inspectedChar.stage === 'examining') return copy.statusExamining;
                  if (inspectedChar.stage === 'deploying') return copy.statusDeploying;
                  if (inspectedChar.stage === 'resting') {
                    return inspectedChar.diningPhase === 'ordering'
                      ? copy.statusOrdering
                      : copy.statusEating;
                  }
                  if (inspectedChar.stage === 'training') {
                    return inspectedChar.roomId === 'admissions'
                      ? copy.statusAdmitting
                      : copy.statusStudying;
                  }
                  return copy.statusWalking;
                })()}
              </strong>
            </div>
            <div className="stat-row">
              <span>{copy.charDestination}</span>
              <strong>
                {inspectedChar.stage === 'leaving'
                  ? inspectedChar.isAngryWalkout
                    ? copy.charDestGateAngry
                    : copy.charDestGateGrad
                  : inspectedChar.benchId
                    ? copy.charDestBench
                    : ROOM_MAP[inspectedChar.roomId]
                      ? `${ROOM_MAP[inspectedChar.roomId].icon} ${pickText(ROOM_MAP[inspectedChar.roomId].name, locale)}`
                      : '—'}
              </strong>
            </div>
            <div className="stat-row">
              <span>{copy.charIq}</span>
              <strong>{inspectedChar.iq ?? 120}</strong>
            </div>
            <div className="milestone-box" style={{ marginBottom: 0 }}>
              <div className="milestone-row">
                <span>⚡ {copy.charStamina}</span>
                <strong>{inspectedChar.stamina ?? 100}%</strong>
              </div>
              <div className="quest-bar">
                <div style={{ width: `${Math.min(100, inspectedChar.stamina ?? 100)}%` }} />
              </div>
            </div>
            <div className="milestone-box" style={{ marginBottom: 0 }}>
              <div className="milestone-row">
                <span>💢 {copy.charImpatience}</span>
                <strong>{inspectedChar.impatiencePct ?? 0}%</strong>
              </div>
              <div className="quest-bar">
                <div
                  style={{
                    width: `${Math.min(100, inspectedChar.impatiencePct ?? 0)}%`,
                    background:
                      (inspectedChar.impatiencePct ?? 0) >= 70
                        ? 'linear-gradient(90deg, #ef4444, #f97316)'
                        : undefined,
                  }}
                />
              </div>
            </div>
            {inspectedChar.kind === 'student' && typeof inspectedChar.id === 'number' && (
              <>
                <button
                  type="button"
                  className={`action-btn full follow-btn ${followStudent?.id === inspectedChar.id ? 'is-following' : ''}`}
                  data-testid="follow-student-btn"
                  onClick={() => {
                    academyAudio.playClick();
                    if (followStudent?.id === inspectedChar.id) {
                      setFollowStudent(null);
                    } else {
                      setFollowStudent({
                        id: inspectedChar.id as number,
                        codeName: inspectedChar.codeName,
                      });
                    }
                  }}
                >
                  {followStudent?.id === inspectedChar.id
                    ? `🎥 ${copy.followCameraStopBtn}`
                    : copy.followCameraBtn}
                </button>
                <button
                  type="button"
                  className="action-btn gold full"
                  data-testid="pet-student-btn"
                onClick={() => {
                  academyAudio.playUpgrade();
                  setPetPulse({ studentId: inspectedChar.id as number, seq: Date.now() });
                  setSave((prev) => {
                    const daily = ensureDailyState(prev);
                    return {
                      ...prev,
                      totalPetsGiven: (prev.totalPetsGiven || 0) + 1,
                      dailyState: { ...daily, pets: daily.pets + 1 },
                      updatedAt: Date.now(),
                    };
                  });
                  setInspectedChar((prev) =>
                    prev
                      ? { ...prev, stamina: Math.min(100, (prev.stamina ?? 80) + 25), petBoosted: true }
                      : null
                  );
                }}
              >
                {copy.petBoostBtn}
              </button>
              </>
            )}
          </div>
        </aside>
      )}

      {/* Locked Wing Expansion Card */}
      {selectedWing && WING_MAP[selectedWing] && (
        <aside className="facility-inspector" data-testid="wing-inspector">
          <div className="inspector-head">
            <div className="inspector-title-row">
              <span className="inspector-icon" style={{ background: WING_MAP[selectedWing].accent }}>
                {WING_MAP[selectedWing].icon}
              </span>
              <div>
                <h3>{pickText(WING_MAP[selectedWing].name, locale)}</h3>
                <p>
                  {copy.wingReqRep}: ⭐ {save.reputation} / {WING_MAP[selectedWing].reqReputation}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="close-x-btn"
              onClick={() => setSelectedWing(null)}
              aria-label={copy.closeBtn}
            >
              <X size={18} />
            </button>
          </div>
          <p className="inspector-desc">{pickText(WING_MAP[selectedWing].description, locale)}</p>
          <button
            type="button"
            className="action-btn gold full"
            data-testid="expand-wing-btn"
            disabled={
              save.gold < WING_MAP[selectedWing].unlockCostGold ||
              save.reputation < WING_MAP[selectedWing].reqReputation
            }
            onClick={() => handleUnlockWing(selectedWing)}
          >
            {copy.wingExpandBtn} ({formatNumber(WING_MAP[selectedWing].unlockCostGold)} G)
          </button>
        </aside>
      )}

      {/* Ornate Room Inspector (with 1x / 10x / MAX exponential upgrades & Milestone bar!) */}
      {selectedDef && selectedProg && selectedStats && (
        <aside className="facility-inspector" data-testid="room-inspector">
          <div className="inspector-head">
            <div className="inspector-title-row">
              <span className="inspector-icon" style={{ background: selectedDef.accent }}>
                {selectedDef.icon}
              </span>
              <div>
                <h3>{pickText(selectedDef.name, locale)}</h3>
                <p>
                  {selectedProg.unlocked ? (
                    selectedDef.kind === 'production' ? (
                      <>
                        {copy.prodPortalLabel} {selectedStats.seats}/{selectedStats.maxSeats} ·{' '}
                        {selectedStats.durationSec.toFixed(1)}s
                      </>
                    ) : (
                      <>
                        Lv.{selectedProg.outputLevel} · ×{selectedStats.milestoneMult}
                        {(selectedDef.kind === 'training' || selectedDef.kind === 'exam') && (
                          <span
                            data-testid="inspector-star-badge"
                            style={{ marginLeft: 8, color: '#FDE047', fontWeight: 700 }}
                          >
                            {formatStarBadges(selectedStats.starTier)} (★{selectedStats.starTier})
                          </span>
                        )}
                      </>
                    )
                  ) : (
                    copy.locked
                  )}
                </p>
              </div>
            </div>
            <div className="inspector-head-actions">
              <button
                type="button"
                className="info-icon-btn"
                data-testid="room-info-btn"
                onClick={() => {
                  academyAudio.playClick();
                  setInfoModalRoomId(selectedDef.id);
                }}
                aria-label={copy.roomInfoTitle}
                title={copy.roomInfoTitle}
              >
                <Info size={16} />
              </button>
              <button
                type="button"
                className="close-x-btn"
                onClick={() => setSelectedRoom(null)}
                aria-label={copy.closeBtn}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="inspector-scroll-body">
          <p className="inspector-desc">{pickText(selectedDef.description, locale)}</p>

          {/* In-panel Queue Congestion Warning (ONLY when any single lane has >= 3 queuing cats!) */}
          {selectedProg.unlocked && congestedIds.includes(selectedDef.id) && (
            <div className="inspector-queue-alert" data-testid="inspector-queue-alert">
              {copy.queueWarnBanner}
            </div>
          )}

          {/* Live Room Operations Analytics Strip (Avg Service Time | Est. Throughput | Current Queue) */}
          {selectedProg.unlocked && (() => {
            const effectiveCap = selectedDef.id === 'lounge' ? selectedStats.seats * 2 : selectedStats.seats;
            const avgTimePerCat = selectedStats.durationSec / Math.max(1, effectiveCap);
            const throughputPerMin = (effectiveCap / Math.max(0.5, selectedStats.durationSec)) * 60;
            const queuedNow = roomQueues[selectedDef.id] || 0;
            return (
              <div className="inspector-analytics-strip" data-testid="inspector-analytics">
                <div className="analytics-chip">
                  <span>{copy.analyticsAvgTime}</span>
                  <strong>{avgTimePerCat.toFixed(1)}{copy.analyticsPerStudent}</strong>
                </div>
                <div className="analytics-chip">
                  <span>{copy.analyticsThroughput}</span>
                  <strong>{throughputPerMin.toFixed(1)}{copy.analyticsPerMinUnit}</strong>
                </div>
                <div className="analytics-chip">
                  <span>{copy.analyticsQueueCount}</span>
                  <strong>{queuedNow} {copy.analyticsPersonsUnit}</strong>
                </div>
              </div>
            );
          })()}

          {!selectedProg.unlocked ? (
            <div className="inspector-unlock-box">
              {save.headmasterRank < selectedDef.unlockRank && (
                <div className="req-warning">
                  🔒 {copy.needRankPrefix}
                  {selectedDef.unlockRank}
                </div>
              )}
              <button
                type="button"
                className="action-btn gold full"
                disabled={
                  save.headmasterRank < selectedDef.unlockRank ||
                  save.gold < selectedDef.unlockCostGold
                }
                onClick={() => handleUnlockRoom(selectedDef.id)}
                data-testid="unlock-room-btn"
              >
                {copy.unlockRoomBtn} ({formatNumber(selectedDef.unlockCostGold)} G)
              </button>
            </div>
          ) : (
            <div className="inspector-stats">
              {/* 1x / 10x / MAX Batch Buy Selector */}
              <div className="buy-mode-bar" role="group" aria-label="Buy Multiplier">
                {BUY_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={save.buyMode === m ? 'is-active' : ''}
                    data-testid={`buymode-${m}`}
                    onClick={() => {
                      academyAudio.playClick();
                      setSave((p) => ({ ...p, buyMode: m }));
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {selectedDef.kind === 'production' && (() => {
                const gMult = getProductionGlobalMultiplier(save);
                const sample100 = computeProductionPayout(save, 100);
                const sample300 = computeProductionPayout(save, 300);
                return (
                  <div
                    className="milestone-box"
                    data-testid="production-formula-card"
                    style={{ borderColor: 'rgba(250, 204, 21, 0.45)' }}
                  >
                    <div className="milestone-row">
                      <span style={{ color: '#FDE047', fontWeight: 700 }}>
                        💰 {copy.prodFormulaTitle}
                      </span>
                      <strong style={{ color: '#38BDF8' }}>×{gMult.toFixed(2)}</strong>
                    </div>
                    <div style={{ marginTop: 4, fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.45 }}>
                      {copy.prodFormulaDesc}
                    </div>
                    <div
                      style={{
                        marginTop: 5,
                        fontSize: 11,
                        color: '#4ADE80',
                        fontWeight: 600,
                      }}
                    >
                      IQ × {PRODUCTION_IQ_GOLD_FACTOR} × {gMult.toFixed(2)} ⇒ IQ 100 ={' '}
                      {formatNumber(sample100)} G · IQ 300 = {formatNumber(sample300)} G
                    </div>
                  </div>
                );
              })()}

              {selectedDef.id !== 'admissions' && selectedDef.kind !== 'production' && nextMilestone && (
                <div className="milestone-box" data-testid="inspector-milestone-box">
                  <div className="milestone-row">
                    <span>
                      ✨ {copy.milestoneNext}: Lv.{nextMilestone.target} (×{nextMilestone.mult}
                      {(selectedDef.kind === 'training' || selectedDef.kind === 'exam') &&
                        ` · ★${nextMilestone.nextStar} / -${nextMilestone.nextStarPenaltyPct}%`}
                      )
                    </span>
                    <strong>
                      {selectedProg.outputLevel}/{nextMilestone.target}
                    </strong>
                  </div>
                  <div className="quest-bar">
                    <div
                      style={{
                        width: `${Math.min(100, (selectedProg.outputLevel / nextMilestone.target) * 100)}%`,
                      }}
                    />
                  </div>
                  {(selectedDef.kind === 'training' || selectedDef.kind === 'exam') && (() => {
                    const bd = getRoomPassRateBreakdown(save, selectedDef.id);
                    const pct = Math.round(bd.passRate * 100);
                    return (
                      <div style={{ marginTop: 6, fontSize: 11, color: '#FBBF24' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <span>⚠️ {copy.milestoneDiffHint}</span>
                          <strong
                            data-testid="inspector-room-pass-rate"
                            style={{ color: pct < 50 ? '#FB7185' : '#4ADE80' }}
                          >
                            {copy.roomPassRateLabel}: {pct}%
                          </strong>
                        </div>
                        <div style={{ marginTop: 3, fontSize: 10.5, color: '#cbd5e1', opacity: 0.92 }}>
                          {locale === 'zh-TW'
                            ? `明細：基礎 ${bd.basePct}% − 星等 ${bd.penaltyPct}% + 品質 ${bd.qualityPct}% + 導師 ${bd.facultyPct}% + 世代智商 ${bd.starterIqPct}%`
                            : locale === 'ja'
                              ? `内訳：基礎 ${bd.basePct}% − 星 ${bd.penaltyPct}% + 品質 ${bd.qualityPct}% + 導師 ${bd.facultyPct}% + 世代IQ ${bd.starterIqPct}%`
                              : `Breakdown: Base ${bd.basePct}% − Stars ${bd.penaltyPct}% + Quality ${bd.qualityPct}% + Faculty ${bd.facultyPct}% + Gen-IQ ${bd.starterIqPct}%`}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* 2-Column Stat Grid tailored cleanly per room type (Admissions / Production / Dining Hall / Classroom) */}
              <div className="inspector-stat-grid">
                <div className="stat-card">
                  <span>
                    {selectedDef.id === 'admissions'
                      ? copy.admCounterLabel
                      : selectedDef.kind === 'production'
                        ? copy.prodPortalLabel
                        : selectedDef.id === 'lounge'
                          ? copy.diningTableLabel
                          : copy.seatsLabel}
                  </span>
                  <strong>
                    {selectedStats.seats} / {selectedStats.maxSeats}
                  </strong>
                </div>
                <div className="stat-card">
                  <span>
                    {selectedDef.id === 'admissions'
                      ? copy.admSpeedLabel
                      : selectedDef.kind === 'production'
                        ? copy.prodSpeedLabel
                        : selectedDef.id === 'lounge'
                          ? copy.diningSpeedLabel
                          : copy.speedLabel}
                  </span>
                  <strong>{selectedStats.durationSec.toFixed(1)}s</strong>
                </div>
                {selectedDef.id !== 'admissions' && selectedDef.kind !== 'production' && (
                  <div className="stat-card">
                    <span>
                      {selectedDef.id === 'lounge' ? copy.diningOutputLabel : copy.outputLabel}
                    </span>
                    <strong>{formatNumber(selectedStats.outputGold)} G</strong>
                  </div>
                )}
                {selectedDef.id === 'lounge' && (
                  <div className="stat-card">
                    <span>🍜 {copy.diningStallLabel}</span>
                    <strong>{getDiningStallCount(save)} / 4</strong>
                  </div>
                )}
                {selectedDef.id !== 'admissions' &&
                  selectedDef.id !== 'lounge' &&
                  selectedDef.kind !== 'production' && (
                    <div className="stat-card">
                      <span>{copy.examBonusLabel}</span>
                      <strong>+{Math.round(selectedStats.examPassContribution * 100)}%</strong>
                    </div>
                  )}
              </div>

              {selectedStats.assignedFaculty && (
                <div className="assigned-badge">
                  👩‍🏫 {pickText(FACULTY_MAP[selectedStats.assignedFaculty].name, locale)} (Lv.
                  {save.faculty[selectedStats.assignedFaculty]})
                </div>
              )}

              <div className="inspector-action-grid">
                {(() => {
                  const outBulk = computeBulkUpgrade(
                    selectedDef.baseOutputCost,
                    GROWTH_OUTPUT,
                    selectedProg.outputLevel,
                    save.buyMode,
                    save.gold
                  );
                  const seatMax = selectedDef.maxSeats - selectedDef.baseSeats + 1;
                  const seatBulk = computeBulkUpgrade(
                    selectedDef.baseSeatCost,
                    selectedDef.seatGrowth,
                    selectedProg.seatLevel,
                    save.buyMode,
                    save.gold,
                    seatMax
                  );
                  const spdBulk = computeBulkUpgrade(
                    selectedDef.baseSpeedCost,
                    GROWTH_SPEED,
                    selectedProg.speedLevel,
                    save.buyMode,
                    save.gold
                  );
                  const examBulk = computeBulkUpgrade(
                    selectedDef.baseExamCost,
                    GROWTH_EXAM,
                    selectedProg.examLevel,
                    save.buyMode,
                    save.gold,
                    EXAM_QUALITY_MAX_LEVEL
                  );
                  const examQualityMaxed = selectedProg.examLevel >= EXAM_QUALITY_MAX_LEVEL;
                  return (
                    <>
                      {selectedDef.id === 'lounge' && (() => {
                        const stallsNow = getDiningStallCount(save);
                        const stallCost = getNextDiningStallCost(save);
                        const maxed = stallsNow >= 4;
                        return (
                          <button
                            type="button"
                            className="action-btn gold"
                            disabled={maxed || (!debugMode && save.gold < stallCost)}
                            onClick={handleUpgradeDiningStall}
                            data-testid="upgrade-dining-stall-btn"
                          >
                            <span>{maxed ? copy.diningStallMax : copy.diningAddStallBtn}</span>
                            {!maxed && <b>{formatNumber(stallCost)} G</b>}
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        className="action-btn primary"
                        disabled={seatBulk.count <= 0 || save.gold < seatBulk.totalCost}
                        onClick={() => handleBulkUpgradeRoom(selectedDef.id, 'seatLevel')}
                        data-testid="upgrade-seat-btn"
                      >
                        <span>
                          {seatBulk.count > 0
                            ? `${
                                selectedDef.id === 'admissions'
                                  ? copy.upgradeCounterBtn
                                  : selectedDef.kind === 'production'
                                    ? copy.prodAddPortalBtn
                                    : selectedDef.id === 'lounge'
                                      ? copy.diningAddTableBtn
                                      : copy.upgradeSeatBtn
                              } (+${seatBulk.count})`
                            : copy.maxSeatsReached}
                        </span>
                        {seatBulk.count > 0 && <b>{formatNumber(seatBulk.totalCost)} G</b>}
                      </button>

                      <button
                        type="button"
                        className="action-btn secondary"
                        disabled={save.gold < spdBulk.totalCost}
                        onClick={() => handleBulkUpgradeRoom(selectedDef.id, 'speedLevel')}
                        data-testid="upgrade-speed-btn"
                      >
                        <span>
                          {selectedDef.id === 'admissions'
                            ? copy.admSpeedBtn
                            : selectedDef.kind === 'production'
                              ? copy.prodSpeedBtn
                              : selectedDef.id === 'lounge'
                                ? copy.diningSpeedBtn
                                : copy.upgradeSpeedBtn}{' '}
                          (+{spdBulk.count})
                        </span>
                        <b>{formatNumber(spdBulk.totalCost)} G</b>
                      </button>

                      {selectedDef.id !== 'admissions' && selectedDef.kind !== 'production' && (
                        <button
                          type="button"
                          className="action-btn gold"
                          disabled={save.gold < outBulk.totalCost}
                          onClick={() => handleBulkUpgradeRoom(selectedDef.id, 'outputLevel')}
                          data-testid="upgrade-output-btn"
                        >
                          <span>
                            {selectedDef.id === 'lounge'
                              ? copy.diningOutputBtn
                              : copy.upgradeOutputBtn}{' '}
                            (+{outBulk.count})
                          </span>
                          <b>{formatNumber(outBulk.totalCost)} G</b>
                        </button>
                      )}

                      {selectedDef.id !== 'admissions' &&
                        selectedDef.id !== 'lounge' &&
                        selectedDef.kind !== 'production' && (
                          <button
                            type="button"
                            className="action-btn secondary"
                            data-testid="upgrade-exam-quality-btn"
                            disabled={examQualityMaxed || save.gold < examBulk.totalCost}
                            onClick={() => handleBulkUpgradeRoom(selectedDef.id, 'examLevel')}
                          >
                          <span>
                            {examQualityMaxed
                              ? copy.examQualityMaxed
                              : `${copy.upgradeExamBtn} (Lv.${selectedProg.examLevel}/${EXAM_QUALITY_MAX_LEVEL} · +${examBulk.count})`}
                          </span>
                          <b>{examQualityMaxed ? 'MAX' : `${formatNumber(examBulk.totalCost)} G`}</b>
                        </button>
                      )}

                      {selectedDef.id === 'lounge' && (
                        <button
                          type="button"
                          className="action-btn gold span-2"
                          data-testid="dining-menu-shortcut-btn"
                          onClick={() => {
                            academyAudio.playClick();
                            setSelectedRoom(null);
                            setActiveTab('snackbar');
                          }}
                        >
                          {copy.diningMenuShortcutBtn}
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
          </div>
        </aside>
      )}

      {/* Ornate Medieval Bottom Dock (Custom Gilded Texture!) */}
      <nav
        className="bottom-dock"
        data-testid="bottom-dock"
        style={{
          backgroundImage:
            "linear-gradient(180deg, rgba(24,17,56,0.45), rgba(16,11,40,0.65)), url('./assets/ui/ui_dock_panel.png')",
          backgroundSize: '100% 100%',
          backgroundPosition: 'center',
        }}
      >
        {(
          [
            ['campus', '🏰', copy.tabCampus],
            ['shop', '🛍️', copy.tabShop],
            ['snackbar', '🍜', copy.tabSnackBar],
            ['faculty', '👩‍🏫', copy.tabFaculty],
            ['catdex', '🐱', copy.tabCatDex],
            ['quests', '📜', copy.tabQuests],
          ] as Array<[Exclude<DrawerTab, null>, string, string]>
        ).map(([tab, icon, label]) => (
          <button
            key={tab}
            type="button"
            className={`dock-btn ${activeTab === tab ? 'is-active' : ''}`}
            data-testid={`tab-${tab}`}
            onClick={() => {
              academyAudio.playClick();
              setSelectedRoom(null);
              setSelectedWing(null);
              setInspectedChar(null);
              setActiveTab((prev) => (prev === tab ? null : tab));
            }}
          >
            <span className="dock-icon">{icon}</span>
            <span className="dock-label">{label}</span>
            {tab === 'quests' && claimableQuestCount > 0 && (
              <span className="dock-badge">{claimableQuestCount}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Slide-Up Management Drawer (Custom Medieval Filigree Texture!) */}
      {activeTab && (
        <section
          className="management-drawer"
          data-testid={`drawer-${activeTab}`}
          style={{
            backgroundImage:
              "linear-gradient(165deg, rgba(28,20,66,0.88), rgba(16,11,40,0.94)), url('./assets/ui/ui_drawer_texture.png')",
            backgroundSize: 'cover, 280px 280px',
            backgroundRepeat: 'no-repeat, repeat',
          }}
        >
          <div className="drawer-header">
            <h2>
              {activeTab === 'campus' && `🏰 ${copy.tabCampus}`}
              {activeTab === 'shop' && `🛍️ ${copy.tabShop}`}
              {activeTab === 'snackbar' && `🍜 ${copy.tabSnackBar}`}
              {activeTab === 'faculty' && `👩‍🏫 ${copy.tabFaculty}`}
              {activeTab === 'catdex' && `🐱 ${copy.tabCatDex}`}
              {activeTab === 'quests' && `📜 ${copy.tabQuests}`}
            </h2>
            <button
              type="button"
              className="close-x-btn"
              onClick={() => setActiveTab(null)}
              aria-label={copy.closeBtn}
            >
              <X size={18} />
            </button>
          </div>

          <div className="drawer-body">
            {/* Arcane Shop Tab: Permanent Swift Shoes, Relics & Boosts */}
            {activeTab === 'shop' && (
              <div className="drawer-grid-wrap">
                {/* v3.2 Flagship Diamond Tier Upgrade: Freshman Starter IQ Breakthrough (Gen-1 -> Gen-11!) */}
                {(() => {
                  const iqTier = save.starterIqTier || 0;
                  const maxed = iqTier >= STARTER_IQ_MAX_TIER;
                  const gemCost = getStarterIqUpgradeCostGems(iqTier);
                  const curGen = getStarterIqGenLabel(iqTier);
                  const nextGen = getStarterIqGenLabel(iqTier + 1);
                  const bonusIq = getStarterIqBonus(iqTier);
                  const passPct = Math.round(getStarterIqPassBonus(iqTier) * 100);
                  const tuitionPct = Math.round((getStarterIqTuitionMult(iqTier) - 1) * 100);
                  return (
                    <div
                      className="prestige-card"
                      data-testid="starter-iq-card"
                      style={{ borderColor: 'rgba(56, 189, 248, 0.5)' }}
                    >
                      <div>
                        <div className="prestige-eyebrow" style={{ color: '#38BDF8' }}>
                          🧠 {copy.starterIqTitle} · {curGen} (+{bonusIq} IQ · +{passPct}% PASS · +{tuitionPct}% G)
                        </div>
                        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#e2e8f0' }}>
                          {copy.starterIqDesc}
                        </p>
                      </div>
                      {maxed ? (
                        <div className="max-badge">{copy.starterIqMaxed}</div>
                      ) : (
                        <button
                          type="button"
                          className="action-btn"
                          style={{ background: 'linear-gradient(135deg, #0284c7, #6366f1)', color: '#fff' }}
                          disabled={save.gems < gemCost}
                          data-testid="upgrade-starter-iq-btn"
                          onClick={handleUpgradeStarterIq}
                        >
                          <span>{copy.starterIqUpgradeBtn} → {nextGen}</span>
                          <b>{formatNumber(gemCost)} 💎</b>
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Permanent Campus Walk Speed Upgrade: Starlight Swift Shoes (Lv.1-10) */}
                {(() => {
                  const shoeLvl = save.swiftShoesLevel || 0;
                  const maxed = shoeLvl >= SWIFT_SHOES_MAX_LEVEL;
                  const shoeCost = getSwiftShoesCost(shoeLvl);
                  const multPct = Math.round((getSwiftShoesSpeedMult(shoeLvl) - 1) * 100);
                  return (
                    <div className="prestige-card" data-testid="swift-shoes-card">
                      <div>
                        <div className="prestige-eyebrow">
                          👟 {copy.swiftShoesTitle} · Lv.{shoeLvl}/{SWIFT_SHOES_MAX_LEVEL} (+{multPct}%)
                        </div>
                        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#e2e8f0' }}>
                          {copy.swiftShoesDesc}
                        </p>
                      </div>
                      {maxed ? (
                        <div className="max-badge">{copy.swiftShoesMaxed}</div>
                      ) : (
                        <button
                          type="button"
                          className="action-btn gold"
                          disabled={save.gold < shoeCost}
                          data-testid="upgrade-swift-shoes-btn"
                          onClick={handleUpgradeSwiftShoes}
                        >
                          <span>{copy.swiftShoesUpgradeBtn} → Lv.{shoeLvl + 1}</span>
                          <b>{formatNumber(shoeCost)} G</b>
                        </button>
                      )}
                    </div>
                  );
                })()}

                <h3 className="shop-section-title">🏛️ {copy.shopRelicsTitle}</h3>
                <div className="card-grid">
                  {ARCANE_RELICS.map((relic) => {
                    const owned = save.ownedRelics.includes(relic.id);
                    const curLvl = (save.relicLevels || {})[relic.id] || 1;
                    const upgradeGemCost = getRelicUpgradeCostGems(curLvl);
                    const canBuy = save.gold >= relic.costGold && save.gems >= relic.costGems;
                    const canUpgrade = save.gems >= upgradeGemCost;
                    return (
                      <div key={relic.id} className="mgmt-card">
                        <div className="mgmt-card-top">
                          <span className="mgmt-icon" style={{ background: relic.accent }}>
                            {relic.icon}
                          </span>
                          <div>
                            <h4>
                              {pickText(relic.name, locale)}{' '}
                              {owned && <span style={{ color: '#fde047' }}>Lv.{curLvl}</span>}
                            </h4>
                            <small>
                              {owned
                                ? `✨ ${copy.shopOwned} (×${curLvl})`
                                : `${relic.costGold > 0 ? `${formatNumber(relic.costGold)}G` : ''}${relic.costGems > 0 ? ` · ${relic.costGems}💎` : ''}`}
                            </small>
                          </div>
                        </div>
                        <p className="mgmt-desc">{pickText(relic.description, locale)}</p>
                        {owned ? (
                          <button
                            type="button"
                            className="action-btn gem compact"
                            disabled={!canUpgrade}
                            data-testid={`upgrade-relic-${relic.id}`}
                            onClick={() => handleBuyRelic(relic.id)}
                          >
                            {copy.shopUpgradeRelicBtn} → Lv.{curLvl + 1} ({formatNumber(upgradeGemCost)}💎)
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="action-btn gold compact"
                            disabled={!canBuy}
                            data-testid={`buy-relic-${relic.id}`}
                            onClick={() => handleBuyRelic(relic.id)}
                          >
                            {copy.shopBuyBtn}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <h3 className="shop-section-title">⚡ {copy.shopBoostsTitle}</h3>
                <div className="card-grid">
                  {ARCANE_BOOSTS.map((boost) => (
                    <div key={boost.id} className="mgmt-card">
                      <div className="mgmt-card-top">
                        <span className="mgmt-icon" style={{ background: boost.accent }}>
                          {boost.icon}
                        </span>
                        <div>
                          <h4>{pickText(boost.name, locale)}</h4>
                          <small>{boost.costGems} 💎</small>
                        </div>
                      </div>
                      <p className="mgmt-desc">{pickText(boost.description, locale)}</p>
                      <button
                        type="button"
                        className="action-btn gem compact"
                        disabled={save.gems < boost.costGems}
                        data-testid={`buy-boost-${boost.id}`}
                        onClick={() => handleBuyBoost(boost.id)}
                      >
                        {copy.shopActivateBtn} ({boost.costGems} 💎)
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* 1. v2.9 Unified Headmaster Command & Academy Analytics Center (NO redundant room build grid!) */}
            {activeTab === 'campus' && (() => {
              const sat = Math.round(save.satisfactionScore ?? 82);
              const stars = getSatisfactionStarRating(sat);
              const popCap = getCampusPopulationCap(save);
              const passRatePct = Math.round(getExamPassRate(save) * 100);
              const unlockedBreedDefs = save.unlockedVariants
                .map((vid) => CAT_VARIANT_MAP[vid])
                .filter(Boolean);
              const avgQualityScore = Math.round(
                105 +
                  (unlockedBreedDefs.reduce((acc, b) => acc + b.outputMultiplier, 0) /
                    Math.max(1, unlockedBreedDefs.length)) *
                    22 +
                  save.headmasterRank * 6 +
                  getStarterIqBonus(save.starterIqTier || 0)
              );
              const qualityGrade =
                avgQualityScore >= 165 ? 'SSS' : avgQualityScore >= 145 ? 'SS' : avgQualityScore >= 130 ? 'S' : 'A+';
              let topBottleneckId: RoomId | null = null;
              let topBottleneckCount = 0;
              for (const [rid, cnt] of Object.entries(roomQueues) as Array<[RoomId, number]>) {
                if ((cnt || 0) > topBottleneckCount) {
                  topBottleneckCount = cnt || 0;
                  topBottleneckId = rid;
                }
              }
              return (
                <div className="drawer-grid-wrap" data-testid="campus-analytics-hub">
                  <div className="prestige-card">
                    <div>
                      <div className="prestige-eyebrow">
                        <Sparkles size={14} /> {copy.promoteTitle}
                      </div>
                      <h3>
                        Lv.{save.headmasterRank} · {pickText(currentRankDef.title, locale)}
                      </h3>
                      <p>{pickText(currentRankDef.unlockSummary, locale)}</p>
                    </div>
                    {nextRank ? (
                      <button
                        type="button"
                        className="action-btn gold"
                        data-testid="promote-rank-btn"
                        disabled={
                          !debugMode &&
                          (save.totalGraduates < nextRank.reqGraduates ||
                            save.gold < nextRank.costGold)
                        }
                        onClick={handlePromoteRank}
                      >
                        <span>
                          {copy.promoteBtn} → Lv.{nextRank.rank}
                        </span>
                        <b>
                          🚀 {save.totalGraduates}/{nextRank.reqGraduates} ·{' '}
                          {formatNumber(nextRank.costGold)}G
                        </b>
                      </button>
                    ) : (
                      <div className="max-badge">{copy.maxRankReached}</div>
                    )}
                  </div>

                  <div className="analytics-section-head">
                    <span>📊 {copy.analyticsTitle}</span>
                    <span className="analytics-tip">{copy.analyticsClickRoomTip}</span>
                  </div>

                  <div className="reviews-hero-box">
                    <div className="reviews-score-col">
                      <span className="reviews-score-label">{copy.reviewsSatisfactionLabel}</span>
                      <div className="reviews-star-big">
                        ⭐ {stars.toFixed(1)} <small>({sat}%)</small>
                      </div>
                      <span
                        className={`reviews-bonus-tag ${sat >= 85 ? 'is-active' : sat < 50 ? 'is-warn' : ''}`}
                      >
                        {sat >= 85
                          ? copy.reviewsBoostActive
                          : sat < 50
                            ? copy.reviewsLowWarning
                            : copy.reviewsNormalStatus}
                      </span>
                    </div>
                    <div className="reviews-bar-wrap">
                      <div className="reviews-bar-track">
                        <div
                          className="reviews-bar-fill"
                          style={{
                            width: `${Math.max(4, Math.min(100, sat))}%`,
                            background:
                              sat >= 85
                                ? 'linear-gradient(90deg, #34d399, #fde047)'
                                : sat < 50
                                  ? 'linear-gradient(90deg, #ef4444, #f97316)'
                                  : 'linear-gradient(90deg, #38bdf8, #a78bfa, #fde047)',
                          }}
                        />
                      </div>
                      <small>
                        {copy.reviewsNextRankCap}: {popCap.nextRankCap}{' '}
                        {locale === 'en' ? 'cats' : '名'}
                      </small>
                    </div>
                  </div>

                  <div className="analytics-kpi-grid">
                    <div className="reviews-kpi">
                      <span>{copy.reviewsPopCapLabel}</span>
                      <strong>
                        {campusPop} / {popCap.effectiveCap}
                      </strong>
                    </div>
                    <div className="reviews-kpi">
                      <span>{copy.analyticsExamRate}</span>
                      <strong style={{ color: '#4ADE80' }}>{passRatePct}%</strong>
                    </div>
                    <div className="reviews-kpi">
                      <span>{copy.analyticsAvgQuality}</span>
                      <strong style={{ color: '#C084FC' }}>
                        IQ {avgQualityScore} · {qualityGrade}
                      </strong>
                    </div>
                    <div className="reviews-kpi">
                      <span>{copy.reviewsRevenuePerMin}</span>
                      <strong>{formatNumber(Math.round(rates.totalGoldPerSec * 60))} G</strong>
                    </div>
                    <div className="reviews-kpi">
                      <span>{copy.analyticsTotalGrads}</span>
                      <strong>{formatNumber(save.totalGraduates)}</strong>
                    </div>
                    <div className="reviews-kpi">
                      <span>
                        {copy.reviewsWalkoutsLabel} · {copy.reviewsBottleneckLabel}
                      </span>
                      <strong
                        style={{
                          color:
                            (save.totalWalkouts || 0) > 0 || topBottleneckCount >= 3
                              ? '#FB7185'
                              : '#4ADE80',
                        }}
                      >
                        {save.totalWalkouts || 0} ·{' '}
                        {topBottleneckId && topBottleneckCount > 0
                          ? `${ROOM_MAP[topBottleneckId].icon} ${pickText(ROOM_MAP[topBottleneckId].name, locale)} (${topBottleneckCount})`
                          : copy.reviewsBottleneckNone}
                      </strong>
                    </div>
                  </div>

                  {/* v3.2 Live Per-Classroom & Exam Hall Pass Rate Overview */}
                  <div
                    data-testid="campus-pass-rates-overview"
                    style={{
                      marginTop: 10,
                      marginBottom: 10,
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'rgba(15, 23, 42, 0.55)',
                      border: '1px solid rgba(148, 163, 184, 0.2)',
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#FDE047', marginBottom: 8 }}>
                      📊 {copy.campusPassRatesTitle}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {ROOMS.filter(
                        (r) =>
                          (r.kind === 'training' || r.kind === 'exam') &&
                          save.unlockedWings.includes(r.wingId) &&
                          save.rooms[r.id]?.unlocked
                      ).map((r) => {
                        const rStats = getRoomStats(save, r.id);
                        const rPct = Math.round(getRoomPassRate(save, r.id) * 100);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              academyAudio.playClick();
                              setActiveTab(null);
                              setSelectedRoom(r.id);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '5px 10px',
                              borderRadius: 999,
                              background: 'rgba(30, 41, 59, 0.85)',
                              border: `1px solid ${rPct < 50 ? 'rgba(251, 113, 133, 0.55)' : 'rgba(74, 222, 128, 0.35)'}`,
                              color: '#f8fafc',
                              fontSize: 12,
                              cursor: 'pointer',
                            }}
                          >
                            <span>{r.icon}</span>
                            <span>{pickText(r.name, locale)}</span>
                            <span style={{ color: '#FDE047', fontWeight: 700 }}>★{rStats.starTier}</span>
                            <strong style={{ color: rPct < 50 ? '#FB7185' : '#4ADE80' }}>{rPct}%</strong>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="analytics-section-head">
                    <span>🐱 {copy.analyticsBreedDist}</span>
                  </div>
                  <div className="breed-dist-grid">
                    {unlockedBreedDefs.map((b) => {
                      const pct = Math.min(100, Math.round((b.outputMultiplier / 2.6) * 100));
                      return (
                        <div key={b.id} className="breed-dist-row">
                          <img src={b.spriteUrl} alt={b.id} />
                          <div className="breed-dist-meta">
                            <div className="breed-dist-top">
                              <strong>{pickText(b.name, locale)}</strong>
                              <span>
                                ×{b.outputMultiplier.toFixed(1)} · +{Math.round(b.examAptitudeBonus * 100)}% 📝
                              </span>
                            </div>
                            <div className="breed-bar-track">
                              <div
                                className="breed-bar-fill"
                                style={{
                                  width: `${pct}%`,
                                  background: `linear-gradient(90deg, ${b.palette[0]}, ${b.palette[2]})`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* 2. Cat Snack Bar */}
            {activeTab === 'snackbar' && (
              <div className="drawer-grid-wrap">
                <div className="snack-summary-bar">
                  <span>🍜 {copy.snackBarTotalRate}</span>
                  <strong>
                    +{formatNumber(rates.snackBarGoldPerSec)} G{copy.perSec}
                  </strong>
                </div>

                <div className="card-grid">
                  {SNACK_RECIPES.map((rec) => {
                    const lvl = save.recipes[rec.id] || 0;
                    const cost = getRecipeUpgradeCost(save, rec.id);
                    const rev = getRecipeRevenuePerSec(save, rec.id);
                    return (
                      <div key={rec.id} className="mgmt-card">
                        <div className="mgmt-card-top">
                          <span className="mgmt-icon" style={{ background: rec.accent }}>
                            {rec.icon}
                          </span>
                          <div>
                            <h4>{pickText(rec.name, locale)}</h4>
                            <small>
                              {lvl > 0
                                ? `Lv.${lvl} · +${formatNumber(rev)}G${copy.perSec}`
                                : copy.locked}
                            </small>
                          </div>
                        </div>
                        <p className="mgmt-desc">{pickText(rec.description, locale)}</p>
                        <button
                          type="button"
                          className="action-btn gold compact"
                          disabled={save.gold < cost}
                          onClick={() => handleUpgradeRecipe(rec.id)}
                        >
                          {lvl > 0 ? copy.recipeUpgradeBtn : copy.recipeUnlockBtn} (
                          {formatNumber(cost)}G)
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Faculty Hire, Gem Upgrade & Classroom-Only Assignment (with Idle state!) */}
            {activeTab === 'faculty' && (
              <div className="card-grid">
                {FACULTY_LIST.map((prof) => {
                  const lvl = save.faculty[prof.id] || 0;
                  const cost = getFacultyUpgradeCost(save, prof.id);
                  const isHire = lvl === 0;
                  const canAfford = save.gems >= cost;
                  const assignedRoom = save.facultyAssignments[prof.id] ?? null;
                  const assignableRooms = ROOMS.filter(
                    (r) =>
                      r.kind === 'training' &&
                      save.unlockedWings.includes(r.wingId) &&
                      save.rooms[r.id]?.unlocked
                  );
                  return (
                    <div key={prof.id} className="mgmt-card">
                      <div className="mgmt-card-top">
                        {spriteAnimator.getTeacherPortraitUrl(prof.id) ? (
                          <div className="cat-avatar-frame" style={{ background: prof.accent }}>
                            <img
                              src={spriteAnimator.getTeacherPortraitUrl(prof.id)!}
                              alt={pickText(prof.name, locale)}
                            />
                          </div>
                        ) : (
                          <span className="mgmt-icon" style={{ background: prof.accent }}>
                            {prof.icon}
                          </span>
                        )}
                        <div>
                          <h4>
                            {pickText(prof.name, locale)}{' '}
                            {lvl > 0 && !assignedRoom && (
                              <span className="ach-done-pill" style={{ background: 'rgba(148,163,184,0.22)', color: '#cbd5e1', borderColor: 'rgba(148,163,184,0.45)', marginLeft: 4 }}>
                                💤 {copy.facultyIdleBadge}
                              </span>
                            )}
                          </h4>
                          <small>
                            {pickText(prof.roleTitle, locale)}
                            {lvl > 0 ? ` · Lv.${lvl}` : ''}
                          </small>
                        </div>
                      </div>
                      <p className="mgmt-desc">{pickText(prof.description, locale)}</p>
                      <div className="specialty-pill">
                        ⭐ {copy.facultySpecialty}: {pickText(ROOM_MAP[prof.specialtyRoom].name, locale)}
                      </div>

                      {lvl > 0 && (
                        <label className="assign-select-row">
                          <span>{copy.facultyAssignLabel}</span>
                          <select
                            value={assignedRoom ?? ''}
                            onChange={(e) =>
                              handleAssignFaculty(
                                prof.id,
                                (e.target.value || null) as RoomId | null
                              )
                            }
                          >
                            <option value="">💤 {copy.facultyIdleBadge}</option>
                            {assignableRooms.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.icon} {pickText(r.name, locale)}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <button
                        type="button"
                        className="action-btn gem compact"
                        disabled={!canAfford}
                        onClick={() => handleUpgradeFaculty(prof.id)}
                      >
                        {isHire ? copy.facultyHireBtn : copy.facultyUpgradeBtn} (
                        {formatNumber(cost)} 💎)
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. Cat Dex */}
            {activeTab === 'catdex' && (
              <div className="card-grid">
                {CAT_VARIANTS.map((v) => {
                  const unlocked = save.unlockedVariants.includes(v.id);
                  const gradCount = save.variantGraduates[v.id] || 0;
                  return (
                    <div key={v.id} className={`mgmt-card cat-card ${unlocked ? '' : 'is-locked'}`}>
                      <div className="mgmt-card-top">
                        <div
                          className="cat-avatar-frame"
                          style={{
                            background: `linear-gradient(135deg, ${v.palette[0]}, ${v.palette[1]}, ${v.palette[2]})`,
                          }}
                        >
                          {v.spriteUrl ? (
                            <img src={v.spriteUrl} alt={pickText(v.name, locale)} />
                          ) : (
                            <span>🐱</span>
                          )}
                        </div>
                        <div>
                          <h4>{pickText(v.name, locale)}</h4>
                          <small>{pickText(v.houseTitle, locale)}</small>
                          <div className="palette-dots">
                            {v.palette.map((hex) => (
                              <span key={hex} style={{ background: hex }} />
                            ))}
                            <span className="mult-pill">×{v.outputMultiplier.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                      <p className="mgmt-desc">{pickText(v.lore, locale)}</p>
                      {unlocked ? (
                        <div className="cat-unlocked-bar">
                          <span>{v.isFounding ? copy.variantFounding : copy.variantRare}</span>
                          <strong>
                            {copy.variantGrads}: {gradCount}
                          </strong>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="action-btn gem compact"
                          disabled={
                            save.headmasterRank < v.unlockRank || save.gems < v.unlockCostGems
                          }
                          onClick={() => handleUnlockVariant(v.id, v.unlockCostGems, v.unlockRank)}
                        >
                          {save.headmasterRank < v.unlockRank
                            ? `${copy.needRankPrefix}${v.unlockRank}`
                            : `${copy.variantUnlockBtn} (${v.unlockCostGems} 💎)`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 5. 3-Tab Quests: Main Quests | Daily Quests | Endless Achievements + One-Click Claim All! */}
            {activeTab === 'quests' && (
              <div className="drawer-grid-wrap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div className="quest-subtabs" role="tablist" style={{ flex: 1, marginBottom: 0 }}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={questSubTab === 'main'}
                      className={questSubTab === 'main' ? 'is-active' : ''}
                      data-testid="quest-tab-main"
                      onClick={() => setQuestSubTab('main')}
                    >
                      📜 {copy.questTabMain} {claimableMainCount > 0 ? `(${claimableMainCount})` : ''}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={questSubTab === 'daily'}
                      className={questSubTab === 'daily' ? 'is-active' : ''}
                      data-testid="quest-tab-daily"
                      onClick={() => setQuestSubTab('daily')}
                    >
                      📅 {copy.questTabDaily} {claimableDailyCount > 0 ? `(${claimableDailyCount})` : ''}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={questSubTab === 'achievements'}
                      className={questSubTab === 'achievements' ? 'is-active' : ''}
                      data-testid="quest-tab-achievements"
                      onClick={() => setQuestSubTab('achievements')}
                    >
                      🏆 {copy.questTabAchievements}{' '}
                      {claimableEndlessCount > 0 ? `(${claimableEndlessCount})` : ''}
                    </button>
                  </div>
                  <button
                    type="button"
                    className={`action-btn ${claimableQuestCount > 0 ? 'gold' : 'secondary'} compact`}
                    disabled={claimableQuestCount === 0}
                    data-testid="claim-all-quests-btn"
                    onClick={handleClaimAllQuests}
                  >
                    {copy.claimAllBtn} {claimableQuestCount > 0 ? `(${claimableQuestCount})` : ''}
                  </button>
                </div>

                {questSubTab === 'main' && (
                  <>
                    <div className="buy-mode-bar" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        className={mainQuestFilter === 'active' ? 'is-active' : ''}
                        onClick={() => setMainQuestFilter('active')}
                      >
                        ⏳ {copy.questFilterActive} (
                        {ACADEMY_QUESTS.filter((q) => !save.claimedQuests.includes(q.id)).length})
                      </button>
                      <button
                        type="button"
                        className={mainQuestFilter === 'done' ? 'is-active' : ''}
                        onClick={() => setMainQuestFilter('done')}
                      >
                        ✅ {copy.questFilterDone} ({save.claimedQuests.length})
                      </button>
                    </div>
                    <div className="quest-list">
                      {mainQuestFilter === 'active' ? (
                        ACADEMY_QUESTS.filter((q) => !save.claimedQuests.includes(q.id)).length === 0 ? (
                          <div className="quest-empty-msg">✨ {copy.questAllDone}</div>
                        ) : (
                          ACADEMY_QUESTS.filter((q) => !save.claimedQuests.includes(q.id)).map((q) => {
                            const prog = getMetricValue(save, q.metric);
                            const pct = Math.min(100, Math.round((prog / q.target) * 100));
                            const ready = prog >= q.target;
                            return (
                              <div key={q.id} className="quest-row">
                                <div className="quest-info">
                                  <h4>{pickText(q.title, locale)}</h4>
                                  <div className="quest-bar">
                                    <div style={{ width: `${pct}%` }} />
                                  </div>
                                  <small>
                                    {formatNumber(Math.min(prog, q.target))} / {formatNumber(q.target)} · +
                                    {formatNumber(q.rewardGold)}G, +{q.rewardGems}💎
                                  </small>
                                </div>
                                <button
                                  type="button"
                                  className={`action-btn ${ready ? 'gold' : 'secondary'} compact`}
                                  disabled={!ready}
                                  onClick={() => handleClaimQuest(q.id, q.rewardGold, q.rewardGems)}
                                >
                                  {copy.questClaimBtn}
                                </button>
                              </div>
                            );
                          })
                        )
                      ) : (
                        ACADEMY_QUESTS.filter((q) => save.claimedQuests.includes(q.id)).map((q) => (
                          <div key={q.id} className="quest-row is-done">
                            <div className="quest-info">
                              <h4>✅ {pickText(q.title, locale)}</h4>
                              <small>
                                +{formatNumber(q.rewardGold)}G, +{q.rewardGems}💎
                              </small>
                            </div>
                            <span className="ach-done-pill">{copy.questClaimed}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {questSubTab === 'daily' && (
                  <div className="quest-list">
                    <div className="snack-summary-bar">
                      <span>📅 {currentDailyState.dateKey}</span>
                      <strong>
                        ⏳ {copy.dailyResetIn}: {formatDuration(secondsUntilDailyReset, locale)}
                      </strong>
                    </div>
                    {todaysDailyQuests.map((dq) => {
                      const prog = getDailyQuestProgress(currentDailyState, dq.kind);
                      const pct = Math.min(100, Math.round((prog / dq.target) * 100));
                      const claimed = currentDailyState.claimedIds.includes(dq.id);
                      const ready = !claimed && prog >= dq.target;
                      return (
                        <div key={dq.id} className="quest-row" data-testid={`daily-${dq.id}`}>
                          <div className="quest-info">
                            <h4>
                              {dq.icon} {pickText(dq.title, locale)}
                            </h4>
                            <div className="quest-bar">
                              <div style={{ width: `${pct}%` }} />
                            </div>
                            <small>
                              {formatNumber(Math.min(prog, dq.target))} / {formatNumber(dq.target)} · +
                              {formatNumber(dq.rewardGold)}G, +{dq.rewardGems}💎
                            </small>
                          </div>
                          {claimed ? (
                            <span className="ach-done-pill">{copy.questClaimed}</span>
                          ) : (
                            <button
                              type="button"
                              className={`action-btn ${ready ? 'gold' : 'secondary'} compact`}
                              disabled={!ready}
                              onClick={() =>
                                handleClaimDailyQuest(dq.id, dq.rewardGold, dq.rewardGems)
                              }
                            >
                              {copy.questClaimBtn}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {questSubTab === 'achievements' && (
                  <div className="card-grid">
                    {ENDLESS_ACHIEVEMENTS.map((ach) => {
                      const tier = (save.endlessAchievementTiers || {})[ach.id] || 0;
                      const target = getEndlessTierTarget(ach, tier);
                      const rewardGems = getEndlessTierGems(ach, tier);
                      const prog = getMetricValue(save, ach.metric);
                      const pct = Math.min(100, Math.round((prog / target) * 100));
                      const ready = prog >= target;
                      return (
                        <div
                          key={ach.id}
                          className={`mgmt-card ach-card ${ready ? 'is-claimed' : ''}`}
                          data-testid={`ach-${ach.id}`}
                        >
                          <div className="mgmt-card-top">
                            <span className="mgmt-icon" style={{ background: ready ? '#f59e0b' : '#4c1d95' }}>
                              {ach.icon}
                            </span>
                            <div>
                              <h4>
                                {pickText(ach.title, locale)}{' '}
                                <span style={{ color: '#fde047' }}>
                                  {copy.endlessTierPrefix}
                                  {tier + 1}
                                </span>
                              </h4>
                              <small>
                                {formatNumber(Math.min(prog, target))} / {formatNumber(target)} · +
                                {rewardGems}💎
                              </small>
                            </div>
                          </div>
                          <p className="mgmt-desc">{pickText(ach.description, locale)}</p>
                          <div className="quest-bar">
                            <div style={{ width: `${pct}%` }} />
                          </div>
                          <button
                            type="button"
                            className={`action-btn ${ready ? 'gold' : 'secondary'} compact`}
                            disabled={!ready}
                            onClick={() => handleClaimEndlessAchievement(ach.id, rewardGems)}
                          >
                            {copy.achClaimBtn} (+{rewardGems}💎)
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5-Track Flow Music BGM Player & Audio Settings Modal */}
      {musicOpen && (
        <div className="modal-backdrop" data-testid="music-modal">
          <div className="modal-card music-card">
            <div className="modal-head">
              <h2>🎵 {copy.musicTitle}</h2>
              <button
                type="button"
                className="close-x-btn"
                onClick={() => setMusicOpen(false)}
                aria-label={copy.closeBtn}
              >
                <X size={18} />
              </button>
            </div>

            <div className="now-playing-box">
              <div className="now-playing-label">{copy.nowPlayingLabel}</div>
              <div className="now-playing-title">
                {currentTrack ? pickText(currentTrack.title, locale) : '—'}
              </div>
              <div className="player-transport">
                <button
                  type="button"
                  className="transport-btn"
                  onClick={() => {
                    const idx = academyAudio.stepTrack(-1);
                    setSave((p) => ({ ...p, audio: { ...p.audio, currentTrackIndex: idx } }));
                  }}
                >
                  <SkipBack size={16} />
                </button>
                <button
                  type="button"
                  className="transport-btn play"
                  data-testid="bgm-play-toggle"
                  onClick={() => academyAudio.togglePlayBgm()}
                >
                  {isPlayingBgm ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <button
                  type="button"
                  className="transport-btn"
                  onClick={() => {
                    const idx = academyAudio.stepTrack(1);
                    setSave((p) => ({ ...p, audio: { ...p.audio, currentTrackIndex: idx } }));
                  }}
                >
                  <SkipForward size={16} />
                </button>
              </div>
            </div>

            <div className="mode-row">
              <span>{copy.musicModeLabel}</span>
              <div className="mode-pills">
                {PLAY_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={save.audio.playMode === m ? 'is-active' : ''}
                    data-testid={`bgm-mode-${m}`}
                    onClick={() => {
                      academyAudio.setPlayMode(m);
                      setSave((p) => ({ ...p, audio: { ...p.audio, playMode: m } }));
                    }}
                  >
                    {m === 'order' && <Repeat size={13} />}
                    {m === 'shuffle' && <Shuffle size={13} />}
                    {m === 'loop' && <Repeat1 size={13} />}
                    <span>{copy.musicModes[m]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="track-list">
              {tracks.map((tr, idx) => {
                const active = idx === save.audio.currentTrackIndex % tracks.length;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    className={`track-item ${active ? 'is-active' : ''}`}
                    data-testid={`bgm-track-${idx}`}
                    onClick={() => {
                      const nextIdx = academyAudio.loadAndPlayTrack(idx);
                      setSave((p) => ({
                        ...p,
                        audio: { ...p.audio, currentTrackIndex: nextIdx, muted: false },
                      }));
                    }}
                  >
                    <span className="track-num">0{idx + 1}</span>
                    <span className="track-name">{pickText(tr.title, locale)}</span>
                    <small>{pickText(tr.mood, locale)}</small>
                  </button>
                );
              })}
            </div>

            <div className="volume-sliders">
              <label>
                <span>{copy.bgmVolumeLabel}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={save.audio.bgmVolume}
                  onChange={(e) =>
                    setSave((p) => ({
                      ...p,
                      audio: { ...p.audio, bgmVolume: Number(e.target.value) },
                    }))
                  }
                />
                <strong>{Math.round(save.audio.bgmVolume * 100)}%</strong>
              </label>
              <label>
                <span>{copy.sfxVolumeLabel}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={save.audio.sfxVolume}
                  onChange={(e) =>
                    setSave((p) => ({
                      ...p,
                      audio: { ...p.audio, sfxVolume: Number(e.target.value) },
                    }))
                  }
                />
                <strong>{Math.round(save.audio.sfxVolume * 100)}%</strong>
              </label>
              <button
                type="button"
                className={`action-btn ${save.audio.muted ? 'danger' : 'secondary'} compact`}
                onClick={() =>
                  setSave((p) => ({ ...p, audio: { ...p.audio, muted: !p.audio.muted } }))
                }
              >
                {save.audio.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>{copy.muteAllLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Welcome Back Offline Earnings Modal */}
      {offlineReport && (
        <div className="modal-backdrop" data-testid="offline-modal">
          <div className="modal-card offline-card">
            <div className="modal-emoji">🏰🐱🎓</div>
            <h2>{copy.offlineTitle}</h2>
            <p className="modal-sub">
              {copy.offlineSubPrefix}{' '}
              <strong>{formatDuration(offlineReport.elapsedSeconds, locale)}</strong>
              {offlineReport.wasCapped ? ` ${copy.offlineCappedNote}` : ''}
            </p>
            <div className="offline-grid">
              <div>
                <span>🚀 {copy.offlineGrads}</span>
                <strong>+{formatNumber(offlineReport.graduatesEarned)}</strong>
              </div>
              <div>
                <span>🪙 {copy.offlineTuition}</span>
                <strong>+{formatNumber(offlineReport.tuitionGold)} G</strong>
              </div>
              <div>
                <span>🍜 {copy.offlineSnack}</span>
                <strong>+{formatNumber(offlineReport.snackBarGold)} G</strong>
              </div>
              <div>
                <span>💎 {copy.offlineGems}</span>
                <strong>+{formatNumber(offlineReport.gemsEarned)}</strong>
              </div>
            </div>
            <button
              type="button"
              className="action-btn gold full"
              onClick={handleClaimOffline}
              data-testid="claim-offline-btn"
            >
              {copy.offlineClaimBtn}
            </button>
          </div>
        </div>
      )}

      {/* Google Drive Cloud Sync Modal */}
      {cloudOpen && (
        <div className="modal-backdrop" data-testid="cloud-modal">
          <div className="modal-card cloud-card">
            <div className="modal-head">
              <h2>☁️ {copy.cloudTitle}</h2>
              <button
                type="button"
                className="close-x-btn"
                onClick={() => setCloudOpen(false)}
                aria-label={copy.closeBtn}
              >
                <X size={18} />
              </button>
            </div>
            <p className="modal-sub">{copy.cloudDesc}</p>

            <div className="cloud-status-pill">
              {driveToken ? `🟢 ${copy.cloudConnected}` : `⚪ ${copy.cloudDisconnected}`}
              {cloudStatus ? ` · ${cloudStatus}` : ''}
            </div>

            <div className="cloud-actions">
              {!driveToken ? (
                <button
                  type="button"
                  className="action-btn gold full"
                  disabled={cloudBusy}
                  onClick={handleGoogleSignIn}
                >
                  <Cloud size={16} /> {copy.cloudSignIn}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="action-btn primary"
                    disabled={cloudBusy}
                    onClick={handleCloudUpload}
                  >
                    <CloudUpload size={16} /> {copy.cloudUpload}
                  </button>
                  <button
                    type="button"
                    className="action-btn secondary"
                    disabled={cloudBusy}
                    onClick={handleCloudDownload}
                  >
                    <CloudDownload size={16} /> {copy.cloudDownload}
                  </button>
                  <button
                    type="button"
                    className="action-btn danger"
                    onClick={handleGoogleSignOut}
                  >
                    {copy.cloudSignOut}
                  </button>
                </>
              )}
            </div>

            {cloudConflict && (
              <div className="conflict-box">
                <h4>⚠️ {copy.cloudConflictTitle}</h4>
                <p>
                  {copy.cloudConflictDesc} ({cloudConflict.cloudTime})
                </p>
                <div className="conflict-btns">
                  <button type="button" className="action-btn primary compact" onClick={handleCloudUpload}>
                    {copy.cloudKeepLocal}
                  </button>
                  <button
                    type="button"
                    className="action-btn gold compact"
                    onClick={() => {
                      setSave(cloudConflict.cloudSave);
                      persistLocalSave(cloudConflict.cloudSave);
                      setCloudConflict(null);
                      setCloudOpen(false);
                    }}
                  >
                    {copy.cloudUseCloud}
                  </button>
                </div>
              </div>
            )}

            <div className="local-backup-row">
              <button
                type="button"
                className="action-btn secondary compact"
                onClick={() => exportSaveAsJson(save)}
              >
                {copy.cloudExportJson}
              </button>
              <button
                type="button"
                className="action-btn secondary compact"
                onClick={() => importInputRef.current?.click()}
              >
                {copy.cloudImportJson}
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const imported = await parseImportedSaveFile(file);
                  if (imported) {
                    setSave(imported);
                    persistLocalSave(imported);
                    setCloudOpen(false);
                  }
                }}
              />
              <button
                type="button"
                className="action-btn danger compact"
                data-testid="reset-academy-btn"
                onClick={handleResetAcademy}
              >
                {copy.resetProgressBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v2.9.1 Unified Settings Center Modal Popup (Language + Audio + Cloud Save + Beta Debug Mode) */}
      {settingsOpen && (
        <div
          className="modal-backdrop"
          data-testid="settings-modal"
          onClick={() => setSettingsOpen(false)}
        >
          <div className="modal-card settings-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>⚙️ {copy.settingsTitle}</h3>
              <button
                type="button"
                className="close-x-btn"
                data-testid="settings-close-btn"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {/* 1. Language Switcher */}
            <div className="settings-section">
              <div className="settings-section-head">{copy.settingsLangTitle}</div>
              <div className="settings-row">
                {(['zh-TW', 'en', 'ja'] as Locale[]).map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    className={`action-btn compact ${locale === loc ? 'gold' : ''}`}
                    data-testid={`locale-${loc}`}
                    onClick={() => {
                      academyAudio.playClick();
                      setSave((p) => ({ ...p, locale: loc }));
                    }}
                  >
                    {loc === 'zh-TW' ? '繁體中文' : loc === 'en' ? 'English' : '日本語'}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Music & Audio */}
            <div className="settings-section">
              <div className="settings-section-head">
                <span>{copy.settingsAudioTitle}</span>
              </div>
              <div className="settings-row">
                <button
                  type="button"
                  className="action-btn primary compact"
                  data-testid="settings-open-music-btn"
                  onClick={() => {
                    academyAudio.playClick();
                    setSettingsOpen(false);
                    setMusicOpen(true);
                  }}
                >
                  <Music size={14} /> {copy.musicBtn}
                </button>
              </div>
            </div>

            {/* 3. Save & Cloud Sync */}
            <div className="settings-section">
              <div className="settings-section-head">
                <span>{copy.settingsCloudTitle}</span>
              </div>
              <div className="settings-row">
                <button
                  type="button"
                  className="action-btn compact"
                  data-testid="settings-open-cloud-btn"
                  onClick={() => {
                    academyAudio.playClick();
                    setSettingsOpen(false);
                    setCloudOpen(true);
                  }}
                >
                  <Cloud size={14} /> {copy.cloudBtn}
                </button>
              </div>
            </div>

            {/* 4. Beta Debug Mode */}
            <div className="settings-section">
              <div className="settings-section-head">{copy.settingsDebugTitle}</div>
              <p className="debug-desc">{copy.settingsDebugDesc}</p>
              {debugMode ? (
                <>
                  <div className="debug-active-box">{copy.settingsDebugActive}</div>
                  <button
                    type="button"
                    className="action-btn compact"
                    data-testid="debug-disable-btn"
                    onClick={handleDisableDebug}
                  >
                    {copy.settingsDebugDisableBtn}
                  </button>
                </>
              ) : (
                <>
                  <div className="debug-input-row">
                    <input
                      type="password"
                      className="debug-input"
                      data-testid="debug-key-input"
                      value={debugKeyInput}
                      placeholder={copy.settingsDebugPlaceholder}
                      onChange={(e) => {
                        setDebugKeyInput(e.target.value);
                        if (debugError) setDebugError(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleEnableDebug();
                      }}
                    />
                    <button
                      type="button"
                      className="action-btn gold compact"
                      data-testid="debug-enable-btn"
                      onClick={handleEnableDebug}
                    >
                      {copy.settingsDebugEnableBtn}
                    </button>
                  </div>
                  {debugError && <div className="debug-error-msg">{copy.settingsDebugWrongKey}</div>}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* v2.9 Room Info Guide Modal Popup (opened via ⓘ button in any Room Inspector) */}
      {infoModalRoomId && ROOM_MAP[infoModalRoomId] && (() => {
        const infoDef = ROOM_MAP[infoModalRoomId];
        const guide = copy.roomGuides[infoDef.kind];
        return (
          <div
            className="modal-backdrop"
            data-testid="room-info-modal"
            onClick={() => setInfoModalRoomId(null)}
          >
            <div className="modal-card room-info-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h3>
                  {infoDef.icon} {pickText(infoDef.name, locale)} — {copy.roomInfoTitle}
                </h3>
                <button
                  type="button"
                  className="close-x-btn"
                  data-testid="room-info-close-btn"
                  onClick={() => setInfoModalRoomId(null)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="room-info-section">
                <h4>{copy.roomInfoRoleLabel}</h4>
                <p>{guide.role}</p>
              </div>
              <div className="room-info-section">
                <h4>{copy.roomInfoMechLabel}</h4>
                <p>{guide.mech}</p>
              </div>
              <div className="room-info-section">
                <h4>{copy.roomInfoTipLabel}</h4>
                <p>{guide.tip}</p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Academy Reviews & Operations Analytics Modal (v2.8) */}
      {reviewsOpen && (() => {
        const satScore = Math.round(save.satisfactionScore ?? 82);
        const stars = getSatisfactionStarRating(satScore);
        const satMult = getSatisfactionTuitionMultiplier(satScore);
        const popCap = getCampusPopulationCap(save);
        let topBottleneck: RoomId | null = null;
        let topQ = 0;
        for (const [rid, q] of Object.entries(roomQueues) as Array<[RoomId, number]>) {
          if (q > topQ) {
            topQ = q;
            topBottleneck = rid;
          }
        }
        return (
          <div className="modal-backdrop" data-testid="reviews-modal">
            <div className="modal-card reviews-modal-card">
              <div className="modal-head">
                <h2>⭐ {copy.reviewsTitle}</h2>
                <button
                  type="button"
                  className="close-x-btn"
                  onClick={() => setReviewsOpen(false)}
                  aria-label={copy.closeBtn}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="reviews-hero-box">
                <div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 700 }}>
                    {copy.reviewsSatisfactionLabel}
                  </div>
                  <div className="reviews-star-big">
                    ★ {stars.toFixed(1)} <span style={{ fontSize: 16, color: '#fef08a' }}>({satScore}%)</span>
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4, color: satMult > 1 ? '#86efac' : satScore < 50 ? '#fca5a5' : '#e2e8f0', fontWeight: 800 }}>
                    {satMult > 1
                      ? copy.reviewsBoostActive
                      : satScore < 50
                        ? copy.reviewsLowWarning
                        : copy.reviewsNormalStatus}
                  </div>
                </div>
                <div style={{ width: 'min(220px, 100%)' }}>
                  <div className="quest-bar" style={{ height: 10 }}>
                    <div style={{ width: `${satScore}%` }} />
                  </div>
                  <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 5, textAlign: 'right' }}>
                    {copy.reviewsNextRankCap}: {popCap.nextRankCap} {copy.analyticsPersonsUnit}
                  </div>
                </div>
              </div>

              <div className="reviews-kpi-grid">
                <div className="stat-card">
                  <span>{copy.reviewsPopCapLabel}</span>
                  <strong>
                    {campusPop} / {popCap.effectiveCap}
                  </strong>
                </div>
                <div className="stat-card">
                  <span>{copy.reviewsWalkoutsLabel}</span>
                  <strong style={{ color: (save.totalWalkouts || 0) > 0 ? '#fca5a5' : '#86efac' }}>
                    {save.totalWalkouts || 0}
                  </strong>
                </div>
                <div className="stat-card">
                  <span>{copy.reviewsRevenuePerMin}</span>
                  <strong>{formatNumber(rates.totalGoldPerSec * 60)} G</strong>
                </div>
                <div className="stat-card">
                  <span>{copy.reviewsBottleneckLabel}</span>
                  <strong style={{ fontSize: 12.5 }}>
                    {topBottleneck && topQ > 0
                      ? `${ROOM_MAP[topBottleneck].icon} ${pickText(ROOM_MAP[topBottleneck].name, locale)} (${topQ})`
                      : copy.reviewsBottleneckNone}
                  </strong>
                </div>
              </div>

              <h3 className="shop-section-title" style={{ marginBottom: 8 }}>
                💬 {copy.reviewsFeedTitle}
              </h3>
              <div className="reviews-feed-list">
                {(save.recentReviews || []).length === 0 ? (
                  <div className="quest-empty-msg">{copy.reviewsEmptyFeed}</div>
                ) : (
                  (save.recentReviews || []).map((rev) => {
                    const variant = CAT_VARIANT_MAP[rev.variantId] ?? CAT_VARIANT_MAP.starlight;
                    const pool = copy.reviewPool[rev.sentiment] || copy.reviewPool.positive_grad;
                    const comment = pool[rev.textIndex % pool.length];
                    return (
                      <div
                        key={rev.id}
                        className={`review-item is-clickable ${rev.stars <= 2 ? 'is-negative' : ''}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleClickReviewItem(rev)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleClickReviewItem(rev);
                        }}
                      >
                        <div
                          className="review-avatar"
                          style={{
                            background: `linear-gradient(135deg, ${variant.palette[0]}, ${variant.palette[2]})`,
                          }}
                        >
                          {variant.spriteUrl && <img src={variant.spriteUrl} alt={rev.codeName} />}
                        </div>
                        <div className="review-body">
                          <div className="review-meta">
                            <strong style={{ color: '#fde047' }}>
                              {rev.codeName} · {pickText(variant.name, locale)}
                            </strong>
                            <span style={{ color: rev.stars <= 2 ? '#f87171' : '#facc15', fontWeight: 900 }}>
                              {'★'.repeat(rev.stars)}{'☆'.repeat(Math.max(0, 5 - rev.stars))}
                            </span>
                          </div>
                          <p>{comment}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Opening Story Visual Novel Dialogue Modal (First Launch / New Game) */}
      {!save.introStorySeen && (
        <div className="modal-backdrop story-backdrop" data-testid="story-intro-modal">
          <div
            className="story-vn-box"
            style={{
              backgroundImage:
                "linear-gradient(165deg, rgba(28,20,66,0.92), rgba(16,11,40,0.96)), url('./assets/ui/ui_drawer_texture.png')",
              backgroundSize: 'cover, 240px 240px',
            }}
          >
            <div className="story-portrait-col">
              <div
                className="story-portrait-frame"
                style={{ borderColor: activeStoryLine.accent }}
              >
                <img src={activeStoryLine.avatar} alt={activeStoryLine.speaker} />
              </div>
            </div>
            <div className="story-content-col">
              <div className="story-speaker-row">
                <span className="story-speaker-name" style={{ color: activeStoryLine.accent }}>
                  {activeStoryLine.speaker}
                </span>
                <span className="story-speaker-role">{activeStoryLine.role}</span>
                <span className="story-progress-pill">
                  {storyIdx + 1} / {copy.storyLines.length}
                </span>
              </div>
              <p className="story-dialogue-text">
                {activeStoryLine.text.slice(0, storyChars)}
                {storyChars < activeStoryLine.text.length && <span className="story-cursor">▍</span>}
              </p>
              <div className="story-actions">
                <button
                  type="button"
                  className="action-btn secondary compact"
                  data-testid="story-skip-btn"
                  onClick={() =>
                    setSave((p) => ({ ...p, introStorySeen: true, updatedAt: Date.now() }))
                  }
                >
                  {copy.storySkip}
                </button>
                <button
                  type="button"
                  className="action-btn gold compact"
                  data-testid="story-next-btn"
                  onClick={() => {
                    academyAudio.playClick();
                    if (storyChars < activeStoryLine.text.length) {
                      setStoryChars(activeStoryLine.text.length);
                    } else if (storyIdx < copy.storyLines.length - 1) {
                      setStoryIdx((i) => i + 1);
                    } else {
                      setSave((p) => ({ ...p, introStorySeen: true, updatedAt: Date.now() }));
                    }
                  }}
                >
                  {storyIdx >= copy.storyLines.length - 1 ? copy.storyFinish : copy.storyNext}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
