import type { DaylightPhase, Locale, LocalizedText } from './types';

export function pickText(text: LocalizedText, locale: Locale): string {
  return text[locale] || text['zh-TW'];
}

export interface UiCopy {
  title: string;
  subtitle: string;
  goldLabel: string;
  gemsLabel: string;
  gradLabel: string;
  perSec: string;
  perMin: string;
  rankPrefix: string;
  tabCampus: string;
  tabSnackBar: string;
  tabFaculty: string;
  tabCatDex: string;
  tabQuests: string;
  cloudBtn: string;
  soundOn: string;
  soundOff: string;
  timeAuto: string;
  timePhases: Record<DaylightPhase, string>;
  campusHint: string;
  queueCongested: string;
  locked: string;
  unlocked: string;
  levelPrefix: string;
  seatsLabel: string;
  speedLabel: string;
  tuitionLabel: string;
  upgradeTuitionBtn: string;
  upgradeSeatBtn: string;
  upgradeSpeedBtn: string;
  unlockFacilityBtn: string;
  needRankPrefix: string;
  snackBarLockedHint: string;
  snackBarTotalRate: string;
  recipeUnlockBtn: string;
  recipeUpgradeBtn: string;
  facultyHireBtn: string;
  facultyUpgradeBtn: string;
  facultyHired: string;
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
    subtitle: '星界貓咪魔法大亨',
    goldLabel: '星光金幣',
    gemsLabel: '星光寶石',
    gradLabel: '累計畢業生',
    perSec: '/秒',
    perMin: '/分',
    rankPrefix: '校長階級',
    tabCampus: '校園建築',
    tabSnackBar: '魔法食堂',
    tabFaculty: '導師團隊',
    tabCatDex: '貓咪圖鑑',
    tabQuests: '校長任務',
    cloudBtn: '雲端存檔',
    soundOn: '音效開',
    soundOff: '靜音',
    timeAuto: '即時天色',
    timePhases: { dawn: '晨曦', day: '白晝', dusk: '黃昏', night: '星空' },
    campusHint: '拖曳移動校園・點擊建築直接升級・滾輪縮放',
    queueCongested: '排隊爆滿！建議升級座位或速度',
    locked: '未解鎖',
    unlocked: '營運中',
    levelPrefix: 'Lv.',
    seatsLabel: '容納座位',
    speedLabel: '授課耗時',
    tuitionLabel: '單次學費',
    upgradeTuitionBtn: '升級設施與學費',
    upgradeSeatBtn: '擴充座位',
    upgradeSpeedBtn: '加速授課',
    unlockFacilityBtn: '建造解鎖',
    needRankPrefix: '需校長階級 Lv.',
    snackBarLockedHint: '請先在校園建造並解鎖「哈基米魔法食堂」即可開啟副業自動出餐！',
    snackBarTotalRate: '食堂自動營收',
    recipeUnlockBtn: '研發食譜',
    recipeUpgradeBtn: '升級食譜',
    facultyHireBtn: '聘請導師',
    facultyUpgradeBtn: '進修升級',
    facultyHired: '已任職',
    variantUnlockBtn: '解鎖貓咪花色',
    variantFounding: '創始學院',
    variantRare: '稀有元素種',
    variantGrads: '畢業人數',
    promoteTitle: '校長聲望升階',
    promoteBtn: '晉升階級',
    maxRankReached: '已達最高傳奇校長階級！',
    questClaimBtn: '領取獎勵',
    questClaimed: '已領取',
    offlineTitle: '歡迎回來，校長！',
    offlineSubPrefix: '您離開了',
    offlineCappedNote: '（已達 24 小時離線掛機上限）',
    offlineGrads: '離線畢業貓咪',
    offlineTuition: '學院學費收益',
    offlineSnack: '魔法食堂營收',
    offlineGems: '星光寶石結晶',
    offlineClaimBtn: '開心收下全部收益',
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
    subtitle: 'Cute Cat Wizard Tycoon',
    goldLabel: 'Star Gold',
    gemsLabel: 'Star Gems',
    gradLabel: 'Graduates',
    perSec: '/s',
    perMin: '/min',
    rankPrefix: 'Headmaster',
    tabCampus: 'Campus',
    tabSnackBar: 'Snack Bar',
    tabFaculty: 'Faculty',
    tabCatDex: 'Cat Dex',
    tabQuests: 'Quests',
    cloudBtn: 'Cloud Save',
    soundOn: 'Sound On',
    soundOff: 'Muted',
    timeAuto: 'Live Sky',
    timePhases: { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Starry' },
    campusHint: 'Drag to pan campus · Click buildings to upgrade · Scroll to zoom',
    queueCongested: 'Queue crowded! Upgrade seats or speed',
    locked: 'Locked',
    unlocked: 'Active',
    levelPrefix: 'Lv.',
    seatsLabel: 'Seats',
    speedLabel: 'Class Time',
    tuitionLabel: 'Tuition',
    upgradeTuitionBtn: 'Upgrade Tuition',
    upgradeSeatBtn: 'Add Seat',
    upgradeSpeedBtn: 'Boost Speed',
    unlockFacilityBtn: 'Build & Unlock',
    needRankPrefix: 'Requires Headmaster Lv.',
    snackBarLockedHint: 'Build the Gemini Cat Snack Bar on campus first to start serving dishes!',
    snackBarTotalRate: 'Auto Snack Revenue',
    recipeUnlockBtn: 'Unlock Recipe',
    recipeUpgradeBtn: 'Upgrade Recipe',
    facultyHireBtn: 'Hire Professor',
    facultyUpgradeBtn: 'Train Professor',
    facultyHired: 'On Staff',
    variantUnlockBtn: 'Unlock Cat Variant',
    variantFounding: 'Founding House',
    variantRare: 'Rare Variant',
    variantGrads: 'Graduates',
    promoteTitle: 'Headmaster Prestige',
    promoteBtn: 'Promote Rank',
    maxRankReached: 'Maximum Grand Arch-Headmaster Rank Reached!',
    questClaimBtn: 'Claim Reward',
    questClaimed: 'Claimed',
    offlineTitle: 'Welcome Back, Headmaster!',
    offlineSubPrefix: 'You were away for',
    offlineCappedNote: '(24-hour offline cap reached)',
    offlineGrads: 'Offline Graduates',
    offlineTuition: 'Campus Tuition',
    offlineSnack: 'Snack Bar Income',
    offlineGems: 'Star Gems Earned',
    offlineClaimBtn: 'Collect All Earnings',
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
    subtitle: '星界キャット魔法タイクーン',
    goldLabel: '星光ゴールド',
    gemsLabel: '星光宝石',
    gradLabel: '累計卒業生',
    perSec: '/秒',
    perMin: '/分',
    rankPrefix: '校長ランク',
    tabCampus: '学園施設',
    tabSnackBar: '魔法食堂',
    tabFaculty: '講師陣',
    tabCatDex: '猫図鑑',
    tabQuests: '校長目標',
    cloudBtn: 'クラウド保存',
    soundOn: '音声オン',
    soundOff: 'ミュート',
    timeAuto: '実時間空',
    timePhases: { dawn: '朝焼け', day: '青空', dusk: '夕暮れ', night: '星空' },
    campusHint: 'ドラッグで移動・施設クリックで強化・ホイールで拡大縮小',
    queueCongested: '行列混雑中！座席や速度を強化しよう',
    locked: '未解放',
    unlocked: '稼働中',
    levelPrefix: 'Lv.',
    seatsLabel: '座席数',
    speedLabel: '授業時間',
    tuitionLabel: '授業料',
    upgradeTuitionBtn: '授業料を強化',
    upgradeSeatBtn: '座席を増設',
    upgradeSpeedBtn: '授業を高速化',
    unlockFacilityBtn: '建設して解放',
    needRankPrefix: '校長ランク Lv.',
    snackBarLockedHint: '先に学園マップで「ハジミ魔法食堂」を建設すると自動提供が始まります！',
    snackBarTotalRate: '食堂自動売上',
    recipeUnlockBtn: 'レシピ開発',
    recipeUpgradeBtn: 'レシピ強化',
    facultyHireBtn: '講師を雇用',
    facultyUpgradeBtn: '講師を育成',
    facultyHired: '在籍中',
    variantUnlockBtn: '猫カラーを解放',
    variantFounding: '創設寮',
    variantRare: '希少エレメント',
    variantGrads: '卒業人数',
    promoteTitle: '校長ランク昇格',
    promoteBtn: 'ランク昇格',
    maxRankReached: '最高レジェンド校長ランク達成！',
    questClaimBtn: '報酬を受け取る',
    questClaimed: '受取済み',
    offlineTitle: 'おかえりなさい、校長！',
    offlineSubPrefix: '不在時間',
    offlineCappedNote: '（オフライン上限24時間適用）',
    offlineGrads: 'オフライン卒業生',
    offlineTuition: '学園授業料',
    offlineSnack: '魔法食堂売上',
    offlineGems: '星光宝石',
    offlineClaimBtn: 'すべて受け取る',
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
