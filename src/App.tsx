import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Coins,
  Gem,
  GraduationCap,
  Moon,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ACADEMY_QUESTS,
  CAT_VARIANTS,
  FACILITIES,
  FACILITY_MAP,
  FACULTY_LIST,
  HEADMASTER_RANKS,
  SNACK_RECIPES,
} from './data/academyData';
import {
  MIN_OFFLINE_POPUP_SECONDS,
  applyOfflineEarnings,
  computeOfflineEarnings,
  createInitialSave,
  formatDuration,
  formatNumber,
  getEconomyRates,
  getFacilityStats,
  getFacultyUpgradeCost,
  getNextHeadmasterRank,
  getQuestProgressValue,
  getRecipeRevenuePerSec,
  getRecipeUpgradeCost,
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
import { UI_COPY, pickText } from './i18n';
import { CampusCanvas } from './components/CampusCanvas';
import type {
  AcademySave,
  CatVariantId,
  FacilityId,
  FacultyId,
  Locale,
  OfflineEarningsReport,
  SnackRecipeId,
  TimeOfDayMode,
} from './types';

type DrawerTab = 'campus' | 'snackbar' | 'faculty' | 'catdex' | 'quests' | null;

const TIME_MODES: TimeOfDayMode[] = ['auto', 'dawn', 'day', 'dusk', 'night'];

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
  const [selectedFacility, setSelectedFacility] = useState<FacilityId | null>(null);
  const [congestedIds, setCongestedIds] = useState<FacilityId[]>([]);
  const [nowDate, setNowDate] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);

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
  const daylight = useMemo(
    () => resolveDaylightPhase(nowDate, save.timeMode),
    [nowDate, save.timeMode]
  );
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

  // Sync sound preference
  useEffect(() => {
    academyAudio.setEnabled(save.soundEnabled);
  }, [save.soundEnabled]);

  // Real-time local clock tick (every 10s for daylight & clock display)
  useEffect(() => {
    const id = window.setInterval(() => setNowDate(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Passive background income tick (1s) so numbers stay fluid even if zoomed out
  useEffect(() => {
    const id = window.setInterval(() => {
      setSave((prev) => {
        const r = getEconomyRates(prev);
        const gain = r.totalGoldPerSec * 0.35; // visual students cover the other ~65% directly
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

  // Persist save to localStorage every 2.5s and on page hide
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

  // Visual campus callbacks
  const handleStudentGraduated = useCallback(
    (variantId: CatVariantId, bonusGold: number, earnedGem: boolean) => {
      academyAudio.playGraduate();
      setSave((prev) => ({
        ...prev,
        gold: prev.gold + bonusGold,
        gems: prev.gems + (earnedGem ? 1 : 0),
        totalGoldEarned: prev.totalGoldEarned + bonusGold,
        totalGraduates: prev.totalGraduates + 1,
        variantGraduates: {
          ...prev.variantGraduates,
          [variantId]: (prev.variantGraduates[variantId] || 0) + 1,
        },
        lastSavedAt: Date.now(),
        updatedAt: Date.now(),
      }));
    },
    []
  );

  const handleSnackServed = useCallback((gold: number) => {
    setSave((prev) => ({
      ...prev,
      gold: prev.gold + gold,
      totalGoldEarned: prev.totalGoldEarned + gold,
      lastSavedAt: Date.now(),
      updatedAt: Date.now(),
    }));
  }, []);

  // Claim offline earnings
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

  // Facility actions
  const handleUnlockFacility = (id: FacilityId) => {
    const def = FACILITY_MAP[id];
    if (save.headmasterRank < def.unlockRank || save.gold < def.unlockCostGold) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold - def.unlockCostGold,
      facilities: {
        ...prev.facilities,
        [id]: { unlocked: true, level: 1, seatLevel: 1, speedLevel: 1 },
      },
      updatedAt: Date.now(),
    }));
  };

  const handleUpgradeFacility = (id: FacilityId, field: 'level' | 'seatLevel' | 'speedLevel') => {
    const stats = getFacilityStats(save, id);
    const cost =
      field === 'level'
        ? stats.upgradeCostGold
        : field === 'seatLevel'
          ? stats.seatUpgradeCostGold
          : stats.speedUpgradeCostGold;
    if (save.gold < cost) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      facilities: {
        ...prev.facilities,
        [id]: {
          ...prev.facilities[id],
          [field]: prev.facilities[id][field] + 1,
        },
      },
      updatedAt: Date.now(),
    }));
  };

  // Recipe actions
  const handleUpgradeRecipe = (id: SnackRecipeId) => {
    const cost = getRecipeUpgradeCost(save, id);
    if (save.gold < cost) return;
    academyAudio.playCoin();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold - cost,
      recipes: {
        ...prev.recipes,
        [id]: (prev.recipes[id] || 0) + 1,
      },
      updatedAt: Date.now(),
    }));
  };

  // Faculty actions
  const handleUpgradeFaculty = (id: FacultyId) => {
    const lvl = save.faculty[id] || 0;
    const cost = getFacultyUpgradeCost(save, id);
    if (lvl === 0) {
      if (save.gems < cost) return;
      academyAudio.playUpgrade();
      setSave((prev) => ({
        ...prev,
        gems: prev.gems - cost,
        faculty: { ...prev.faculty, [id]: 1 },
        updatedAt: Date.now(),
      }));
    } else {
      if (save.gold < cost) return;
      academyAudio.playUpgrade();
      setSave((prev) => ({
        ...prev,
        gold: prev.gold - cost,
        faculty: { ...prev.faculty, [id]: lvl + 1 },
        updatedAt: Date.now(),
      }));
    }
  };

  // Unlock rare Gemini cat variant
  const handleUnlockVariant = (id: CatVariantId, costGems: number, reqRank: number) => {
    if (
      save.unlockedVariants.includes(id) ||
      save.headmasterRank < reqRank ||
      save.gems < costGems
    ) {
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

  // Promote Headmaster rank
  const handlePromoteRank = () => {
    if (!nextRank) return;
    if (save.totalGraduates < nextRank.reqGraduates || save.gold < nextRank.costGold) return;
    academyAudio.playUpgrade();
    setSave((prev) => ({
      ...prev,
      gold: prev.gold - nextRank.costGold,
      headmasterRank: nextRank.rank,
      updatedAt: Date.now(),
    }));
  };

  // Claim quest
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
    const idx = TIME_MODES.indexOf(save.timeMode);
    const next = TIME_MODES[(idx + 1) % TIME_MODES.length];
    setSave((prev) => ({ ...prev, timeMode: next }));
  };

  const claimableQuestCount = ACADEMY_QUESTS.filter(
    (q) => !save.claimedQuests.includes(q.id) && getQuestProgressValue(save, q) >= q.target
  ).length;

  const selectedDef = selectedFacility ? FACILITY_MAP[selectedFacility] : null;
  const selectedProg = selectedFacility ? save.facilities[selectedFacility] : null;
  const selectedStats = selectedFacility ? getFacilityStats(save, selectedFacility) : null;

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
      {/* Interactive 2.5D Isometric Campus Viewport */}
      <CampusCanvas
        save={save}
        locale={locale}
        daylight={daylight}
        selectedFacilityId={selectedFacility}
        onSelectFacility={(id) => {
          academyAudio.playClick();
          setSelectedFacility(id);
          setActiveTab(null);
        }}
        onStudentGraduated={handleStudentGraduated}
        onSnackServed={handleSnackServed}
        onCongestionChange={setCongestedIds}
      />

      {/* Top HUD Bar */}
      <header className="hud-top">
        <div className="hud-brand-pill">
          <span className="brand-crest">🐱✨</span>
          <div>
            <div className="brand-title">{copy.title}</div>
            <div className="brand-sub">
              {copy.rankPrefix} Lv.{save.headmasterRank} · {pickText(currentRankDef.title, locale)}
            </div>
          </div>
        </div>

        <div className="hud-resources">
          <div className="res-pill gold" data-testid="hud-gold">
            <Coins size={16} />
            <strong>{formatNumber(save.gold)}</strong>
            <span className="res-rate">+{formatNumber(rates.totalGoldPerSec)}{copy.perSec}</span>
          </div>
          <div className="res-pill gems" data-testid="hud-gems">
            <Gem size={16} />
            <strong>{formatNumber(save.gems)}</strong>
          </div>
          <div className="res-pill grads" data-testid="hud-grads">
            <GraduationCap size={16} />
            <strong>{formatNumber(save.totalGraduates)}</strong>
            <span className="res-rate">{rates.graduatesPerMin.toFixed(1)}{copy.perMin}</span>
          </div>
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
            <span>
              {save.timeMode === 'auto'
                ? `${nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${copy.timePhases[daylight]}`
                : copy.timePhases[daylight]}
            </span>
          </button>

          <button
            type="button"
            className="hud-icon-btn"
            onClick={() => setSave((p) => ({ ...p, soundEnabled: !p.soundEnabled }))}
            aria-label={save.soundEnabled ? copy.soundOn : copy.soundOff}
          >
            {save.soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            className={`hud-icon-btn ${driveToken ? 'is-connected' : ''}`}
            onClick={() => setCloudOpen(true)}
            data-testid="cloud-btn"
          >
            <Cloud size={16} />
            <span className="hide-mobile">{copy.cloudBtn}</span>
          </button>

          <div className="locale-switch" role="group" aria-label="Language">
            {(['zh-TW', 'en', 'ja'] as Locale[]).map((loc) => (
              <button
                key={loc}
                type="button"
                className={locale === loc ? 'is-active' : ''}
                data-testid={`locale-${loc}`}
                onClick={() => {
                  academyAudio.playClick();
                  setSave((p) => ({ ...p, locale: loc }));
                }}
              >
                {loc === 'zh-TW' ? '繁' : loc === 'en' ? 'EN' : '日'}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Helpful Campus Hint Pill */}
      <div className="campus-hint-bar">
        <span>{copy.campusHint}</span>
        {congestedIds.length > 0 && (
          <span className="congestion-pill">⚠️ {copy.queueCongested}</span>
        )}
      </div>

      {/* Selected Building Upgrade Side Card */}
      {selectedDef && selectedProg && selectedStats && (
        <aside className="facility-inspector" data-testid="facility-inspector">
          <div className="inspector-head">
            <div className="inspector-title-row">
              <span className="inspector-icon" style={{ background: selectedDef.accent }}>
                {selectedDef.icon}
              </span>
              <div>
                <h3>{pickText(selectedDef.name, locale)}</h3>
                <p>
                  {selectedProg.unlocked
                    ? `${copy.levelPrefix}${selectedProg.level} · ${copy.unlocked}`
                    : copy.locked}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="close-x-btn"
              onClick={() => setSelectedFacility(null)}
              aria-label={copy.closeBtn}
            >
              <X size={18} />
            </button>
          </div>

          <p className="inspector-desc">{pickText(selectedDef.description, locale)}</p>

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
                className="action-btn primary"
                disabled={
                  save.headmasterRank < selectedDef.unlockRank ||
                  save.gold < selectedDef.unlockCostGold
                }
                onClick={() => handleUnlockFacility(selectedDef.id)}
                data-testid="unlock-facility-btn"
              >
                {copy.unlockFacilityBtn} ({formatNumber(selectedDef.unlockCostGold)} G)
              </button>
            </div>
          ) : (
            <div className="inspector-stats">
              <div className="stat-row">
                <span>{copy.seatsLabel}</span>
                <strong>{selectedStats.seats}</strong>
              </div>
              <div className="stat-row">
                <span>{copy.speedLabel}</span>
                <strong>{selectedStats.durationSec.toFixed(1)}s</strong>
              </div>
              {selectedDef.baseTuitionGold > 0 && (
                <div className="stat-row">
                  <span>{copy.tuitionLabel}</span>
                  <strong>{formatNumber(selectedStats.tuitionGold)} G</strong>
                </div>
              )}

              <div className="upgrade-btn-stack">
                <button
                  type="button"
                  className="action-btn primary"
                  disabled={save.gold < selectedStats.upgradeCostGold}
                  onClick={() => handleUpgradeFacility(selectedDef.id, 'level')}
                  data-testid="upgrade-tuition-btn"
                >
                  <span>{copy.upgradeTuitionBtn}</span>
                  <b>{formatNumber(selectedStats.upgradeCostGold)} G</b>
                </button>
                <button
                  type="button"
                  className="action-btn secondary"
                  disabled={save.gold < selectedStats.seatUpgradeCostGold}
                  onClick={() => handleUpgradeFacility(selectedDef.id, 'seatLevel')}
                >
                  <span>
                    {copy.upgradeSeatBtn} ({selectedStats.seats} → {selectedStats.seats + 1})
                  </span>
                  <b>{formatNumber(selectedStats.seatUpgradeCostGold)} G</b>
                </button>
                <button
                  type="button"
                  className="action-btn secondary"
                  disabled={save.gold < selectedStats.speedUpgradeCostGold}
                  onClick={() => handleUpgradeFacility(selectedDef.id, 'speedLevel')}
                >
                  <span>{copy.upgradeSpeedBtn}</span>
                  <b>{formatNumber(selectedStats.speedUpgradeCostGold)} G</b>
                </button>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Bottom Navigation Dock */}
      <nav className="bottom-dock" data-testid="bottom-dock">
        {(
          [
            ['campus', '🏫', copy.tabCampus],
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
              setSelectedFacility(null);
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

      {/* Bottom Slide-Up Management Drawer */}
      {activeTab && (
        <section className="management-drawer" data-testid={`drawer-${activeTab}`}>
          <div className="drawer-header">
            <h2>
              {activeTab === 'campus' && `🏫 ${copy.tabCampus}`}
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
            {/* 1. Campus Buildings & Headmaster Rank */}
            {activeTab === 'campus' && (
              <div className="drawer-grid-wrap">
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
                      disabled={
                        save.totalGraduates < nextRank.reqGraduates ||
                        save.gold < nextRank.costGold
                      }
                      onClick={handlePromoteRank}
                    >
                      <span>
                        {copy.promoteBtn} → Lv.{nextRank.rank}
                      </span>
                      <b>
                        🎓 {save.totalGraduates}/{nextRank.reqGraduates} ·{' '}
                        {formatNumber(nextRank.costGold)}G
                      </b>
                    </button>
                  ) : (
                    <div className="max-badge">{copy.maxRankReached}</div>
                  )}
                </div>

                <div className="card-grid">
                  {FACILITIES.map((fac) => {
                    const prog = save.facilities[fac.id];
                    const st = getFacilityStats(save, fac.id);
                    return (
                      <div key={fac.id} className={`mgmt-card ${prog.unlocked ? '' : 'is-locked'}`}>
                        <div className="mgmt-card-top">
                          <span className="mgmt-icon" style={{ background: fac.accent }}>
                            {fac.icon}
                          </span>
                          <div>
                            <h4>{pickText(fac.name, locale)}</h4>
                            <small>
                              {prog.unlocked
                                ? `Lv.${prog.level} · ${copy.seatsLabel} ${st.seats}`
                                : `${copy.needRankPrefix}${fac.unlockRank}`}
                            </small>
                          </div>
                        </div>
                        {prog.unlocked ? (
                          <button
                            type="button"
                            className="action-btn primary compact"
                            disabled={save.gold < st.upgradeCostGold}
                            onClick={() => handleUpgradeFacility(fac.id, 'level')}
                          >
                            {copy.upgradeTuitionBtn} ({formatNumber(st.upgradeCostGold)}G)
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="action-btn gold compact"
                            disabled={
                              save.headmasterRank < fac.unlockRank ||
                              save.gold < fac.unlockCostGold
                            }
                            onClick={() => handleUnlockFacility(fac.id)}
                          >
                            {copy.unlockFacilityBtn} ({formatNumber(fac.unlockCostGold)}G)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Cat Snack Bar Side-Business */}
            {activeTab === 'snackbar' && (
              <div className="drawer-grid-wrap">
                {!save.facilities.snackbar.unlocked ? (
                  <div className="empty-banner">
                    <p>🍜 {copy.snackBarLockedHint}</p>
                    <button
                      type="button"
                      className="action-btn gold"
                      disabled={save.gold < FACILITY_MAP.snackbar.unlockCostGold}
                      onClick={() => handleUnlockFacility('snackbar')}
                    >
                      {copy.unlockFacilityBtn} ({formatNumber(FACILITY_MAP.snackbar.unlockCostGold)}G)
                    </button>
                  </div>
                ) : (
                  <div className="snack-summary-bar">
                    <span>{copy.snackBarTotalRate}</span>
                    <strong>
                      +{formatNumber(rates.snackBarGoldPerSec)} G{copy.perSec}
                    </strong>
                  </div>
                )}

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
                                ? `Lv.${lvl} · +${rev.toFixed(1)}G${copy.perSec}`
                                : copy.locked}
                            </small>
                          </div>
                        </div>
                        <p className="mgmt-desc">{pickText(rec.description, locale)}</p>
                        <button
                          type="button"
                          className="action-btn primary compact"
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

            {/* 3. Faculty Professors */}
            {activeTab === 'faculty' && (
              <div className="card-grid">
                {FACULTY_LIST.map((prof) => {
                  const lvl = save.faculty[prof.id] || 0;
                  const cost = getFacultyUpgradeCost(save, prof.id);
                  const isHire = lvl === 0;
                  const canAfford = isHire ? save.gems >= cost : save.gold >= cost;
                  return (
                    <div key={prof.id} className="mgmt-card">
                      <div className="mgmt-card-top">
                        <span className="mgmt-icon" style={{ background: prof.accent }}>
                          {prof.icon}
                        </span>
                        <div>
                          <h4>{pickText(prof.name, locale)}</h4>
                          <small>
                            {pickText(prof.roleTitle, locale)}
                            {lvl > 0 ? ` · Lv.${lvl}` : ''}
                          </small>
                        </div>
                      </div>
                      <p className="mgmt-desc">{pickText(prof.description, locale)}</p>
                      <button
                        type="button"
                        className={`action-btn ${isHire ? 'gem' : 'primary'} compact`}
                        disabled={!canAfford}
                        onClick={() => handleUpgradeFaculty(prof.id)}
                      >
                        {isHire ? copy.facultyHireBtn : copy.facultyUpgradeBtn} (
                        {formatNumber(cost)} {isHire ? '💎' : 'G'})
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. Gemini Cat Student Variant Dex */}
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
                            <span className="mult-pill">×{v.tuitionMultiplier.toFixed(2)}</span>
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
                          onClick={() =>
                            handleUnlockVariant(v.id, v.unlockCostGems, v.unlockRank)
                          }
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

            {/* 5. Headmaster Quests */}
            {activeTab === 'quests' && (
              <div className="quest-list">
                {ACADEMY_QUESTS.map((q) => {
                  const prog = getQuestProgressValue(save, q);
                  const pct = Math.min(100, Math.round((prog / q.target) * 100));
                  const claimed = save.claimedQuests.includes(q.id);
                  const ready = !claimed && prog >= q.target;
                  return (
                    <div key={q.id} className="quest-row">
                      <div className="quest-info">
                        <h4>{pickText(q.title, locale)}</h4>
                        <div className="quest-bar">
                          <div style={{ width: `${pct}%` }} />
                        </div>
                        <small>
                          {formatNumber(Math.min(prog, q.target))} / {formatNumber(q.target)} ·
                          報酬: +{formatNumber(q.rewardGold)}G, +{q.rewardGems}💎
                        </small>
                      </div>
                      <button
                        type="button"
                        className={`action-btn ${ready ? 'gold' : 'secondary'} compact`}
                        disabled={!ready}
                        onClick={() => handleClaimQuest(q.id, q.rewardGold, q.rewardGems)}
                      >
                        {claimed ? copy.questClaimed : copy.questClaimBtn}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Welcome Back Real-World Offline Earnings Modal */}
      {offlineReport && (
        <div className="modal-backdrop" data-testid="offline-modal">
          <div className="modal-card offline-card">
            <div className="modal-emoji">🐱🎓✨</div>
            <h2>{copy.offlineTitle}</h2>
            <p className="modal-sub">
              {copy.offlineSubPrefix}{' '}
              <strong>{formatDuration(offlineReport.elapsedSeconds, locale)}</strong>
              {offlineReport.wasCapped ? ` ${copy.offlineCappedNote}` : ''}
            </p>
            <div className="offline-grid">
              <div>
                <span>🎓 {copy.offlineGrads}</span>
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
                  className="action-btn primary full"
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
                onClick={() => {
                  const fresh = createInitialSave(Date.now(), locale);
                  setSave(fresh);
                  persistLocalSave(fresh);
                  setCloudOpen(false);
                }}
              >
                {copy.resetProgressBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
}
