import type { BgmPlayMode, DaylightPhase, Locale, LocalizedText } from './types';

export function pickText(text: LocalizedText, locale: Locale): string {
  return text[locale] || text['zh-TW'];
}

export interface UiCopy {
  title: string;
  goldLabel: string;
  gemsLabel: string;
  gradLabel: string;
  examRateLabel: string;
  perSec: string;
  perMin: string;
  rankPrefix: string;
  tabCampus: string;
  tabShop: string;
  tabSnackBar: string;
  tabFaculty: string;
  tabCatDex: string;
  tabQuests: string;
  shopRelicsTitle: string;
  shopBoostsTitle: string;
  shopOwned: string;
  shopBuyBtn: string;
  shopActivateBtn: string;
  wingExpandBtn: string;
  wingUnlocked: string;
  wingReqRep: string;
  petBoostBtn: string;
  charStamina: string;
  charIq: string;
  charModelCode: string;
  overclockActive: string;
  examCharmActive: string;
  musicBtn: string;
  cloudBtn: string;
  timeAuto: string;
  timePhases: Record<DaylightPhase, string>;
  campusHint: string;
  queueCongested: string;
  locked: string;
  unlocked: string;
  seatsLabel: string;
  speedLabel: string;
  outputLabel: string;
  examBonusLabel: string;
  milestoneNext: string;
  upgradeOutputBtn: string;
  upgradeSeatBtn: string;
  upgradeSpeedBtn: string;
  upgradeExamBtn: string;
  maxSeatsReached: string;
  unlockRoomBtn: string;
  needRankPrefix: string;
  snackBarTotalRate: string;
  recipeUnlockBtn: string;
  recipeUpgradeBtn: string;
  facultyHireBtn: string;
  facultyUpgradeBtn: string;
  facultyAssignLabel: string;
  facultyUnassigned: string;
  facultySpecialty: string;
  variantUnlockBtn: string;
  variantFounding: string;
  variantRare: string;
  variantGrads: string;
  promoteTitle: string;
  promoteBtn: string;
  maxRankReached: string;
  questClaimBtn: string;
  questClaimed: string;
  offlineTitle: string;
  offlineSubPrefix: string;
  offlineCappedNote: string;
  offlineGrads: string;
  offlineTuition: string;
  offlineSnack: string;
  offlineGems: string;
  offlineClaimBtn: string;
  musicTitle: string;
  musicModeLabel: string;
  musicModes: Record<BgmPlayMode, string>;
  bgmVolumeLabel: string;
  sfxVolumeLabel: string;
  muteAllLabel: string;
  nowPlayingLabel: string;
  cloudTitle: string;
  cloudDesc: string;
  cloudSignIn: string;
  cloudSignOut: string;
  cloudUpload: string;
  cloudDownload: string;
  cloudConnected: string;
  cloudDisconnected: string;
  cloudConflictTitle: string;
  cloudConflictDesc: string;
  cloudKeepLocal: string;
  cloudUseCloud: string;
  cloudExportJson: string;
  cloudImportJson: string;
  resetProgressBtn: string;
  closeBtn: string;
}

export const UI_COPY: Record<Locale, UiCopy> = {
  'zh-TW': {
    title: '哈基米魔法學院',
    goldLabel: '星光金幣',
    gemsLabel: '星光寶石',
    gradLabel: '上線畢業生',
    examRateLabel: '評測通過率',
    perSec: '/秒',
    perMin: '/分',
    rankPrefix: '校長階級',
    tabCampus: '魔法校園',
    tabShop: '魔法商城',
    tabSnackBar: '魔法食堂',
    tabFaculty: '導師進駐',
    tabCatDex: '貓咪圖鑑',
    tabQuests: '校長任務',
    shopRelicsTitle: '校園景觀與奇蹟建築',
    shopBoostsTitle: '限時算力增益道具',
    shopOwned: '已建造於校園',
    shopBuyBtn: '購買建造',
    shopActivateBtn: '立即啟動',
    wingExpandBtn: '擴建解鎖翼區',
    wingUnlocked: '已開放',
    wingReqRep: '需聲望',
    petBoostBtn: '💖 摸摸頭打氣 (2× 加速)',
    charStamina: '體力',
    charIq: '魔導智商',
    charModelCode: '模型代號',
    overclockActive: '⚡ GPU 2× 超頻中',
    examCharmActive: '🛡️ 評測 100% 必過',
    musicBtn: '音樂設定',
    cloudBtn: '雲端存檔',
    timeAuto: '即時天色',
    timePhases: { dawn: '晨曦', day: '白晝', dusk: '黃昏', night: '星空' },
    campusHint: '拖曳漫遊中世紀校園・點擊房間開升級抽屜・滾輪縮放',
    queueCongested: '教室排隊爆滿！快升級座位或加速',
    locked: '未解鎖',
    unlocked: '營運中',
    seatsLabel: '教室座位／器材',
    speedLabel: '單次訓練耗時',
    outputLabel: '單次產出金幣',
    examBonusLabel: '評測通過率加成',
    milestoneNext: '下個倍增里程碑',
    upgradeOutputBtn: '升級產值',
    upgradeSeatBtn: '擴增座位器材',
    upgradeSpeedBtn: '加速訓練',
    upgradeExamBtn: '強化評測品質',
    maxSeatsReached: '座位器材已滿編',
    unlockRoomBtn: '建造解鎖房間',
    needRankPrefix: '需校長階級 Lv.',
    snackBarTotalRate: '魔法食堂自動營收',
    recipeUnlockBtn: '研發食譜',
    recipeUpgradeBtn: '升級食譜',
    facultyHireBtn: '聘請導師',
    facultyUpgradeBtn: '進修升級',
    facultyAssignLabel: '派駐教室',
    facultyUnassigned: '暫未指派房間',
    facultySpecialty: '專精房間',
    variantUnlockBtn: '解鎖貓咪花色',
    variantFounding: '創始學院',
    variantRare: '稀有元素種',
    variantGrads: '上線人數',
    promoteTitle: '校長聲望升階',
    promoteBtn: '晉升階級',
    maxRankReached: '已達最高傳奇大魔導校長！',
    questClaimBtn: '領取獎勵',
    questClaimed: '已領取',
    offlineTitle: '歡迎回來，校長！',
    offlineSubPrefix: '您離開了',
    offlineCappedNote: '（已達 24 小時離線掛機上限）',
    offlineGrads: '離線上線畢業生',
    offlineTuition: '學院訓練與上線收益',
    offlineSnack: '魔法食堂營收',
    offlineGems: '星光寶石結晶',
    offlineClaimBtn: '開心收下全部收益',
    musicTitle: '中世紀魔法音樂盒',
    musicModeLabel: '播放模式',
    musicModes: { order: '順序輪播', shuffle: '隨機輪播', loop: '單曲循環' },
    bgmVolumeLabel: 'BGM 音樂音量',
    sfxVolumeLabel: 'SFX 音效音量',
    muteAllLabel: '全部靜音',
    nowPlayingLabel: '目前曲目',
    cloudTitle: 'Google Drive 雲端存檔',
    cloudDesc: '安全同步至您個人的 Google Drive 專屬應用資料夾，並與本機自動雙重備份。',
    cloudSignIn: '登入 Google 帳號',
    cloudSignOut: '登出',
    cloudUpload: '上傳目前進度',
    cloudDownload: '從雲端讀取',
    cloudConnected: '已連線 Google Drive',
    cloudDisconnected: '尚未連線雲端',
    cloudConflictTitle: '偵測到存檔時間差異',
    cloudConflictDesc: '雲端存檔與本機存檔時間不同，請選擇要保留的版本。',
    cloudKeepLocal: '保留本機並覆蓋雲端',
    cloudUseCloud: '套用雲端存檔',
    cloudExportJson: '匯出本機 JSON',
    cloudImportJson: '匯入 JSON',
    resetProgressBtn: '重開新學院',
    closeBtn: '關閉',
  },
  en: {
    title: 'Gemini Magic Academy',
    goldLabel: 'Star Gold',
    gemsLabel: 'Star Gems',
    gradLabel: 'Production Grads',
    examRateLabel: 'Exam Pass',
    perSec: '/s',
    perMin: '/min',
    rankPrefix: 'Headmaster',
    tabCampus: 'Campus',
    tabShop: 'Shop',
    tabSnackBar: 'Snack Bar',
    tabFaculty: 'Faculty',
    tabCatDex: 'Cat Dex',
    tabQuests: 'Quests',
    shopRelicsTitle: 'Campus Relics & Landmarks',
    shopBoostsTitle: 'Timed Compute Boosts',
    shopOwned: 'Built on Campus',
    shopBuyBtn: 'Build Relic',
    shopActivateBtn: 'Activate',
    wingExpandBtn: 'Expand Wing',
    wingUnlocked: 'Expanded',
    wingReqRep: 'Rep Required',
    petBoostBtn: '💖 Pet / Boost (2× Speed)',
    charStamina: 'Stamina',
    charIq: 'Arcane IQ',
    charModelCode: 'Model ID',
    overclockActive: '⚡ GPU 2× Overclock',
    examCharmActive: '🛡️ 100% Exam Charm',
    musicBtn: 'Music',
    cloudBtn: 'Cloud',
    timeAuto: 'Live Sky',
    timePhases: { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Starry' },
    campusHint: 'Drag to pan cutaway campus · Click rooms to upgrade · Scroll to zoom',
    queueCongested: 'Room queue crowded! Upgrade seats or speed',
    locked: 'Locked',
    unlocked: 'Active',
    seatsLabel: 'Seats / Stations',
    speedLabel: 'Training Time',
    outputLabel: 'Gold Yield',
    examBonusLabel: 'Exam Pass Bonus',
    milestoneNext: 'Next Milestone',
    upgradeOutputBtn: 'Upgrade Output',
    upgradeSeatBtn: 'Add Station',
    upgradeSpeedBtn: 'Boost Speed',
    upgradeExamBtn: 'Boost Exam Pass',
    maxSeatsReached: 'Max Stations Built',
    unlockRoomBtn: 'Build & Unlock Room',
    needRankPrefix: 'Requires Headmaster Lv.',
    snackBarTotalRate: 'Auto Snack Bar Income',
    recipeUnlockBtn: 'Unlock Recipe',
    recipeUpgradeBtn: 'Upgrade Recipe',
    facultyHireBtn: 'Hire Professor',
    facultyUpgradeBtn: 'Train Professor',
    facultyAssignLabel: 'Assigned Room',
    facultyUnassigned: 'Unassigned',
    facultySpecialty: 'Specialty',
    variantUnlockBtn: 'Unlock Variant',
    variantFounding: 'Founding House',
    variantRare: 'Rare Element',
    variantGrads: 'Deployed',
    promoteTitle: 'Headmaster Prestige',
    promoteBtn: 'Promote Rank',
    maxRankReached: 'Grand Arch-Headmaster Rank Reached!',
    questClaimBtn: 'Claim',
    questClaimed: 'Claimed',
    offlineTitle: 'Welcome Back, Headmaster!',
    offlineSubPrefix: 'You were away for',
    offlineCappedNote: '(24-hour offline cap reached)',
    offlineGrads: 'Offline Deployments',
    offlineTuition: 'Training & Prod Gold',
    offlineSnack: 'Snack Bar Revenue',
    offlineGems: 'Star Gems Earned',
    offlineClaimBtn: 'Collect All Earnings',
    musicTitle: 'Arcane Jukebox & Audio',
    musicModeLabel: 'Play Mode',
    musicModes: { order: 'Sequential', shuffle: 'Shuffle', loop: 'Loop One' },
    bgmVolumeLabel: 'BGM Volume',
    sfxVolumeLabel: 'SFX Volume',
    muteAllLabel: 'Mute All Audio',
    nowPlayingLabel: 'Now Playing',
    cloudTitle: 'Google Drive Cloud Sync',
    cloudDesc: 'Sync securely to your private Google Drive appDataFolder with local backup.',
    cloudSignIn: 'Sign in with Google',
    cloudSignOut: 'Sign Out',
    cloudUpload: 'Upload Save',
    cloudDownload: 'Download Save',
    cloudConnected: 'Google Drive Connected',
    cloudDisconnected: 'Not Connected',
    cloudConflictTitle: 'Save Timestamp Conflict',
    cloudConflictDesc: 'Cloud and local timestamps differ. Choose which save to keep.',
    cloudKeepLocal: 'Keep Local & Upload',
    cloudUseCloud: 'Load Cloud Save',
    cloudExportJson: 'Export JSON',
    cloudImportJson: 'Import JSON',
    resetProgressBtn: 'Reset Academy',
    closeBtn: 'Close',
  },
  ja: {
    title: 'ハジミ魔法学院',
    goldLabel: '星光ゴールド',
    gemsLabel: '星光宝石',
    gradLabel: '本番デプロイ数',
    examRateLabel: '試験合格率',
    perSec: '/秒',
    perMin: '/分',
    rankPrefix: '校長ランク',
    tabCampus: '学園施設',
    tabShop: '魔法商店',
    tabSnackBar: '魔法食堂',
    tabFaculty: '講師配属',
    tabCatDex: '猫図鑑',
    tabQuests: '校長目標',
    shopRelicsTitle: '学園モニュメント＆装飾',
    shopBoostsTitle: '時限ブーストアイテム',
    shopOwned: '建設済み',
    shopBuyBtn: '購入して設置',
    shopActivateBtn: '即時発動',
    wingExpandBtn: '翼区を拡張解放',
    wingUnlocked: '開放済み',
    wingReqRep: '必要名声',
    petBoostBtn: '💖 なでなで応援 (2倍速)',
    charStamina: 'スタミナ',
    charIq: '魔導IQ',
    charModelCode: 'モデルID',
    overclockActive: '⚡ GPU 2倍発動中',
    examCharmActive: '🛡️ 試験100%合格中',
    musicBtn: '音楽設定',
    cloudBtn: 'クラウド',
    timeAuto: '実時間空',
    timePhases: { dawn: '朝焼け', day: '青空', dusk: '夕暮れ', night: '星空' },
    campusHint: 'ドラッグで移動・部屋クリックで強化・ホイールで拡大縮小',
    queueCongested: '行列混雑中！座席や速度を強化しよう',
    locked: '未解放',
    unlocked: '稼働中',
    seatsLabel: '座席・機材数',
    speedLabel: '訓練時間',
    outputLabel: '産出ゴールド',
    examBonusLabel: '試験合格ボーナス',
    milestoneNext: '次の倍増マイルストーン',
    upgradeOutputBtn: '産出を強化',
    upgradeSeatBtn: '座席・機材を増設',
    upgradeSpeedBtn: '訓練を高速化',
    upgradeExamBtn: '合格率を強化',
    maxSeatsReached: '座席・機材MAX',
    unlockRoomBtn: '部屋を建設解放',
    needRankPrefix: '校長ランク Lv.',
    snackBarTotalRate: '魔法食堂自動売上',
    recipeUnlockBtn: 'レシピ開発',
    recipeUpgradeBtn: 'レシピ強化',
    facultyHireBtn: '講師を雇用',
    facultyUpgradeBtn: '講師を育成',
    facultyAssignLabel: '配属ルーム',
    facultyUnassigned: '未配属',
    facultySpecialty: '得意ルーム',
    variantUnlockBtn: 'カラーを解放',
    variantFounding: '創設寮',
    variantRare: '希少エレメント',
    variantGrads: '本番稼働数',
    promoteTitle: '校長ランク昇格',
    promoteBtn: 'ランク昇格',
    maxRankReached: '最高レジェンド大校長達成！',
    questClaimBtn: '受取',
    questClaimed: '受取済',
    offlineTitle: 'おかえりなさい、校長！',
    offlineSubPrefix: '不在時間',
    offlineCappedNote: '（オフライン上限24時間適用）',
    offlineGrads: 'オフライン本番稼働',
    offlineTuition: '訓練＆本番売上',
    offlineSnack: '魔法食堂売上',
    offlineGems: '星光宝石',
    offlineClaimBtn: 'すべて受け取る',
    musicTitle: '中世魔法ジュークボックス',
    musicModeLabel: '再生モード',
    musicModes: { order: '順番再生', shuffle: 'シャッフル', loop: '1曲リピート' },
    bgmVolumeLabel: 'BGM 音量',
    sfxVolumeLabel: 'SFX 効果音音量',
    muteAllLabel: 'すべてミュート',
    nowPlayingLabel: '再生中の楽曲',
    cloudTitle: 'Google Drive クラウド同期',
    cloudDesc: '個人の Google Drive 専用フォルダへ安全に同期し、ローカルとも二重保護します。',
    cloudSignIn: 'Google でログイン',
    cloudSignOut: 'ログアウト',
    cloudUpload: 'クラウドへ保存',
    cloudDownload: 'クラウドから読込',
    cloudConnected: 'Google Drive 接続済み',
    cloudDisconnected: '未接続',
    cloudConflictTitle: 'セーブ日時の競合を検出',
    cloudConflictDesc: 'クラウドとローカルの保存時刻が異なります。残すデータを選んでください。',
    cloudKeepLocal: 'ローカルを維持して上書',
    cloudUseCloud: 'クラウドを適用',
    cloudExportJson: 'JSON 書き出し',
    cloudImportJson: 'JSON 読み込み',
    resetProgressBtn: '学院を初期化',
    closeBtn: '閉じる',
  },
};
