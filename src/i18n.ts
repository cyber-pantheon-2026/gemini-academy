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
  shopUpgradeRelicBtn: string;
  shopActivateBtn: string;
  claimAllBtn: string;
  wingExpandBtn: string;
  wingUnlocked: string;
  wingReqRep: string;
  petBoostBtn: string;
  charStamina: string;
  charIq: string;
  charModelCode: string;
  charRace: string;
  charDestination: string;
  charStatus: string;
  charDestGateGrad: string;
  charDestGateAngry: string;
  statusAdmitting: string;
  statusQueuing: string;
  statusWalking: string;
  statusOrdering: string;
  statusEating: string;
  statusStudying: string;
  statusSleeping: string;
  statusExamining: string;
  statusDeploying: string;
  statusGraduated: string;
  statusAngryWalkout: string;
  statusBenchResting: string;
  charDestBench: string;
  charImpatience: string;
  swiftShoesTitle: string;
  swiftShoesDesc: string;
  swiftShoesUpgradeBtn: string;
  swiftShoesMaxed: string;
  starterIqTitle: string;
  starterIqDesc: string;
  starterIqUpgradeBtn: string;
  starterIqMaxed: string;
  milestoneDiffHint: string;
  examQualityMaxed: string;
  roomPassRateLabel: string;
  campusPassRatesTitle: string;
  prodPortalLabel: string;
  prodSpeedLabel: string;
  prodAddPortalBtn: string;
  prodSpeedBtn: string;
  prodFormulaTitle: string;
  prodFormulaDesc: string;
  upgradeCounterBtn: string;
  admCounterLabel: string;
  admSpeedLabel: string;
  admSpeedBtn: string;
  diningTableLabel: string;
  diningSpeedLabel: string;
  diningOutputLabel: string;
  diningAddTableBtn: string;
  diningSpeedBtn: string;
  diningOutputBtn: string;
  diningMenuShortcutBtn: string;
  queueWarnBanner: string;
  analyticsAvgTime: string;
  analyticsThroughput: string;
  analyticsQueueCount: string;
  analyticsPerStudent: string;
  analyticsPerMinUnit: string;
  analyticsPersonsUnit: string;
  reviewsTitle: string;
  reviewsSatisfactionLabel: string;
  reviewsBoostActive: string;
  reviewsLowWarning: string;
  reviewsNormalStatus: string;
  reviewsWalkoutsLabel: string;
  reviewsPopCapLabel: string;
  reviewsNextRankCap: string;
  reviewsRevenuePerMin: string;
  reviewsBottleneckLabel: string;
  reviewsBottleneckNone: string;
  reviewsFeedTitle: string;
  reviewsEmptyFeed: string;
  reviewPool: {
    negative_queue: string[];
    positive_grad: string[];
    positive_dining: string[];
    positive_pet: string[];
  };
  facultyIdleBadge: string;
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
  needWingPrefix: string;
  analyticsTitle: string;
  analyticsAvgQuality: string;
  analyticsExamRate: string;
  analyticsTotalGrads: string;
  analyticsBreedDist: string;
  analyticsClickRoomTip: string;
  roomInfoTitle: string;
  roomInfoRoleLabel: string;
  roomInfoMechLabel: string;
  roomInfoTipLabel: string;
  followCameraBtn: string;
  followCameraStopBtn: string;
  followBannerPrefix: string;
  reviewToastGrad: string;
  reviewToastAngry: string;
  reviewToastGone: string;
  diningStallLabel: string;
  diningAddStallBtn: string;
  diningStallMax: string;
  settingsBtn: string;
  settingsTitle: string;
  settingsLangTitle: string;
  settingsAudioTitle: string;
  settingsCloudTitle: string;
  settingsDebugTitle: string;
  settingsDebugDesc: string;
  settingsDebugPlaceholder: string;
  settingsDebugEnableBtn: string;
  settingsDebugDisableBtn: string;
  settingsDebugActive: string;
  settingsDebugWrongKey: string;
  roomGuides: Record<'admissions' | 'lounge' | 'training' | 'exam' | 'production', { role: string; mech: string; tip: string }>;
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
  questTabMain: string;
  questTabDaily: string;
  questTabAchievements: string;
  questFilterActive: string;
  questFilterDone: string;
  dailyResetIn: string;
  endlessTierPrefix: string;
  questAllDone: string;
  achClaimBtn: string;
  achClaimed: string;
  zoomIn: string;
  zoomOut: string;
  zoomFit: string;
  newGameBtn: string;
  storyNext: string;
  storySkip: string;
  storyFinish: string;
  storyLines: Array<{
    speaker: string;
    role: string;
    avatar: string;
    accent: string;
    text: string;
  }>;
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
    shopUpgradeRelicBtn: '強化奇蹟光環',
    shopActivateBtn: '立即啟動',
    claimAllBtn: '✨ 一鍵領取全部',
    wingExpandBtn: '擴建解鎖翼區',
    wingUnlocked: '已開放',
    wingReqRep: '需聲望',
    petBoostBtn: '💖 摸摸頭打氣 (2× 加速)',
    charStamina: '體力值',
    charIq: '目前分數 (魔導智商)',
    charModelCode: '模型代號',
    charRace: '種族／花色',
    charDestination: '當前目的地',
    charStatus: '當前狀態',
    charDestGateGrad: '🎓 學院大門（離校中）',
    charDestGateAngry: '🚪 學院大門（氣憤離校）',
    statusAdmitting: '📋 報到登記中',
    statusQueuing: '⏳ 排隊等候中',
    statusWalking: '🐾 步行前往中',
    statusOrdering: '🍜 食堂點餐中',
    statusEating: '😋 享用拉麵中',
    statusStudying: '✨ 認真上課中',
    statusSleeping: '💤 打瞌睡偷懶中',
    statusExamining: '📝 評鑑考試中',
    statusDeploying: '🚀 正式上線中',
    statusGraduated: '🎓 已畢業離校',
    statusAngryWalkout: '💢 氣憤退學中',
    statusBenchResting: '🪑 庭園長椅小憩中',
    charDestBench: '🪑 學院庭園長椅',
    charImpatience: '不耐煩指數',
    swiftShoesTitle: '星光迅捷鞋',
    swiftShoesDesc: '永久提升全校哈基米步速（每級 +15%，最高 Lv.10）',
    swiftShoesUpgradeBtn: '強化迅捷鞋',
    swiftShoesMaxed: '已達最高星光極速！',
    starterIqTitle: '新生入學基礎智商突破',
    starterIqDesc: '每升 1 世代永久提升全體新生 +35 IQ、全校通過率 +5%、學費產值 +20%（純鑽石世代升階）',
    starterIqUpgradeBtn: '世代突破',
    starterIqMaxed: '已達終極奇點世代！',
    milestoneDiffHint: '升星收益大幅提升，但課程難度提高、通過率將下降（需配置導師與強化品質）',
    examQualityMaxed: '已達極限上限 (MAX Lv.10)',
    roomPassRateLabel: '本室預估通過率',
    campusPassRatesTitle: '各教室與考場即時通過率',
    prodPortalLabel: '傳送器材 / 閘道',
    prodSpeedLabel: '釋出部署耗時',
    prodAddPortalBtn: '擴增傳送器材',
    prodSpeedBtn: '加快釋出速度',
    prodFormulaTitle: '上線結算標準公式',
    prodFormulaDesc: '上線收益嚴格與學員最終魔導智商 (IQ) 成正比，不受產值等級或星等懲罰影響！',
    upgradeCounterBtn: '增設櫃檯',
    admCounterLabel: '報到櫃檯',
    admSpeedLabel: '報到處理速度',
    admSpeedBtn: '加快報到速度',
    diningTableLabel: '用餐餐桌',
    diningSpeedLabel: '用餐速度',
    diningOutputLabel: '餐點收益',
    diningAddTableBtn: '增設餐桌',
    diningSpeedBtn: '加快用餐速度',
    diningOutputBtn: '升級餐點收益',
    diningMenuShortcutBtn: '🍜 升級食堂餐點',
    queueWarnBanner: '⚠️ 排隊擁擠中！建議增設櫃檯／餐桌或提升速度',
    analyticsAvgTime: '平均處理耗時',
    analyticsThroughput: '預估每分鐘吞吐',
    analyticsQueueCount: '當前排隊人數',
    analyticsPerStudent: '秒 / 名',
    analyticsPerMinUnit: '名 / 分',
    analyticsPersonsUnit: '名',
    reviewsTitle: '學院評價與營運分析',
    reviewsSatisfactionLabel: '學院平均滿意度',
    reviewsBoostActive: '✨ 口碑極佳！全校學費收益 +15%',
    reviewsLowWarning: '⚠️ 滿意度偏低！請儘速增設櫃檯／餐桌疏通排隊',
    reviewsNormalStatus: '滿意度 ≥ 85% 即開啟全校 +15% 口碑學費加成',
    reviewsWalkoutsLabel: '氣走流失人數',
    reviewsPopCapLabel: '在校人數 / 有效上限',
    reviewsNextRankCap: '下階校長基礎上限',
    reviewsRevenuePerMin: '每分鐘預估營收',
    reviewsBottleneckLabel: '目前塞車瓶頸',
    reviewsBottleneckNone: '全校暢通無阻 ✨',
    reviewsFeedTitle: '即時學生評價牆（最近 20 則）',
    reviewsEmptyFeed: '目前尚無學生留言，等待首批哈基米完成體驗或報到！',
    reviewPool: {
      negative_queue: [
        '招生櫃檯排隊排到 Context Window 溢位了，氣走！',
        '比搶 H200 GPU 還難排，受不了直接轉學啦！',
        '站到腳痠還沒輪到我，1 顆星不能再多了喵！',
        '校長快增設櫃檯啊！我等這隊等到模型都過期了！',
        '排隊條飆到 100% 還在塞車，決定跳槽隔壁萬神殿！',
      ],
      positive_grad: [
        '課程超紮實，直接滿分上線 Production！大推五星！',
        '老師教得超用心，出來直接 SOTA 榜首喵！',
        '星光法陣超華麗，畢業證書含金量滿點！',
        '從零權重一路飛升上線，這座魔法學院太神啦！',
      ],
      positive_dining: [
        '星光拉麵湯頭超香，小魚乾脆到爆，吃完滿血復活！',
        '魔法食堂出餐超快，跟同學坐長凳吃拉麵超療癒！',
        'Doubao 和 MiniMax 大廚手藝一流，為了拉麵也要留級喵！',
      ],
      positive_pet: [
        '校長摸摸頭超療癒！瞬間 2 倍速動力滿滿喵～',
        '被摸頭誇獎好幸福，呼嚕呼嚕直接功力大增！',
        '全宇宙最溫柔的校長，零負評五星推薦！',
      ],
    },
    facultyIdleBadge: '閒置待命',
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
    needWingPrefix: '需先解鎖',
    analyticsTitle: '學院營運數據分析中心',
    analyticsAvgQuality: '學生平均魔導品質',
    analyticsExamRate: '全校評測通過率',
    analyticsTotalGrads: '累積畢業人數',
    analyticsBreedDist: '已解鎖品系品質與產值分佈',
    analyticsClickRoomTip: '💡 點擊地圖上的教室或建築即可直接升級與擴充座位',
    roomInfoTitle: '建築用途與營運詳解',
    roomInfoRoleLabel: '📌 核心用途與學員流程',
    roomInfoMechLabel: '⚙️ 升級項目與營運機制',
    roomInfoTipLabel: '💡 校長防塞車小貼士',
    followCameraBtn: '🎥 跟隨鏡頭',
    followCameraStopBtn: '取消跟隨',
    followBannerPrefix: '🎥 跟隨鏡頭：',
    reviewToastGrad: '🎓 「{name}」已經光榮畢業離開學院囉！',
    reviewToastAngry: '💢 「{name}」因為排隊等太久已氣憤退學離校！',
    reviewToastGone: '🐾 「{name}」目前已不在學院地圖上。',
    diningStallLabel: '餐點攤位',
    diningAddStallBtn: '增設餐點攤位 (+1)',
    diningStallMax: '攤位已滿 (4/4)',
    settingsBtn: '設定',
    settingsTitle: '學院設定中心',
    settingsLangTitle: '🌐 顯示語言',
    settingsAudioTitle: '🎵 音樂與音效',
    settingsCloudTitle: '☁️ 存檔與雲端同步',
    settingsDebugTitle: '🧪 Beta Debug Mode',
    settingsDebugDesc: '僅供 Beta 測試使用：輸入測試密鑰啟用無限金幣與鑽石，隨時可一鍵關閉恢復正常數值。',
    settingsDebugPlaceholder: '請輸入測試密鑰…',
    settingsDebugEnableBtn: '啟用 Debug',
    settingsDebugDisableBtn: '關閉 Debug Mode（恢復正常數值）',
    settingsDebugActive: '✅ Debug Mode 啟用中（金幣與鑽石無限！）',
    settingsDebugWrongKey: '❌ 測試密鑰不正確！',
    roomGuides: {
      admissions: {
        role: '所有新生哈基米進入魔法學院的第一站！在報到櫃台領取星光入學許可後，將自動分流至魔法食堂補充體力或前往魔導教室開始修課。',
        mech: '擴充「報到櫃台」可直接增加平行排隊通道（最多 4 條）；升級「辦理速度」縮短單人登記時間；升級「學費收益」提升每次入學註冊金。',
        tip: '新生湧入最容易在招生大廳排隊，優先增設第 2 座報到櫃台即可大幅降低排隊不耐煩與 1★ 負評！',
      },
      lounge: {
        role: '提供星光拉麵與點心的溫馨食堂！學員先至攤位點餐，再入座雙人長桌享用餐點，可瞬間回滿 100% 體力並為學院帶來豐厚餐飲收益。',
        mech: '每張雙人餐桌可同時容納 2 位學員用餐；提升用餐速度與餐點收益可同步疊加「魔法食堂」食譜加成。',
        tip: '升級食堂食譜與餐桌數能讓體力耗盡或重考的哈基米快速重返教室，維持全校高滿意度（≥85% 享全校 +15% 學費加成）！',
      },
      training: {
        role: '學院核心教學與研究殿堂！哈基米在此聽課研習，完成課程後獲得魔導智商提升、豐厚學費金幣與評測考場通過率加成。',
        mech: '增設「課桌座位」可同時容納更多學員；縮短「修課時長」加快吞吐；派駐傳奇導師（如小克、龍娘、Grok 等）可額外提供高額速度與評測加成。',
        tip: '若發現某間教室門口出現紅色「！」塞車警示，代表單排等候人數過多，請優先擴充座位或提升上課速度！',
      },
      exam: {
        role: '座落於大門左側前庭的 DogFood E2E QA 考場！完成修課的哈基米將前來參加正式 Benchmark 評測，通過後綻放金色煙火前往上線傳送門。',
        mech: '考場本身不派駐導師，強化評測品質最高至 MAX Lv.10；面對高星課程需在各教學教室配置導師並於商城突破新生基礎智商！',
        tip: '考場不受線性翼區順序限制，只要湊滿金幣即可隨時獨立解鎖，提早開啟高收益畢業路線！',
      },
      production: {
        role: '座落於大門右側前庭的正式上線傳送聖殿！通過評測的哈基米踏入金色光柱正式上線 Production，依學員最終魔導智商 (IQ) 線性結算高額畢業獎金。',
        mech: '僅需升級「傳送器材數量」與「釋出速度」兩項！上線收益嚴格與學員最終 IQ 成正比（IQ 300 收益即為 IQ 100 的 3 倍）並吃滿全校倍率加成。',
        tip: '搭配魔法商城的「新生入學基礎智商突破」與擴增傳送閘道，打造源源不絕的高智商畢業金幣洪流！',
      },
    },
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
    questTabMain: '主線任務',
    questTabDaily: '每日任務',
    questTabAchievements: '無盡成就',
    questFilterActive: '未完成',
    questFilterDone: '已完成',
    dailyResetIn: '距離明日刷新',
    endlessTierPrefix: '階段 Lv.',
    questAllDone: '太棒了！目前所有主線任務皆已完成！',
    achClaimBtn: '領取寶石',
    achClaimed: '已達成',
    zoomIn: '放大',
    zoomOut: '縮小',
    zoomFit: '適中',
    newGameBtn: '重開新局',
    storyNext: '下一句 ▸',
    storySkip: '跳過劇情',
    storyFinish: '正式開學！✨',
    storyLines: [
      {
        speaker: '克勞德導師',
        role: '對齊與安全總監',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: '歡迎來到星界萬神殿的「哈基米魔法學院」，新任校長。這座宏偉的魔導城堡才剛落成核心大廳，百廢待興呢。',
      },
      {
        speaker: '龍娘導師',
        role: '預訓練首席教授',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: '哈哈～別擔心！招生大廳與星光預訓練教室已經點亮魔導爐了，第一批星光貓咪學員正準備進來學習呢！',
      },
      {
        speaker: '哈基米（星光貓娘）',
        role: '榮譽創校吉祥物',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: '喵嗚～！只要點擊教室就能升級產值、添購魔導器材與加速訓練！別忘了常去點一下我們貓咪學員摸摸頭打氣喵！',
      },
      {
        speaker: '克勞德導師',
        role: '對齊與安全總監',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: '城堡外圍的黑暗迷霧中，還沉睡著五大神祕翼區——從東翼煉金研發部、北翼評測聖殿，一直到傳說中的 AGI 頂尖星穹塔。',
      },
      {
        speaker: '龍娘導師',
        role: '預訓練首席教授',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: '一步一腳印累積星光金幣與學院聲望，就能依序簽署皇家擴建憲章，把整座 72×54 魔導城邦打造成宇宙第一的 AI 魔法名校！',
      },
      {
        speaker: '哈基米（星光貓娘）',
        role: '榮譽創校吉祥物',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: '那麼校長大人，請接下星光權杖——哈基米魔法學院，正式開學喵！！',
      },
    ],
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
    shopUpgradeRelicBtn: 'Upgrade Relic Aura',
    shopActivateBtn: 'Activate',
    claimAllBtn: '✨ Claim All',
    wingExpandBtn: 'Expand Wing',
    wingUnlocked: 'Expanded',
    wingReqRep: 'Rep Required',
    petBoostBtn: '💖 Pet / Boost (2× Speed)',
    charStamina: 'Stamina',
    charIq: 'Arcane Score (IQ)',
    charModelCode: 'Agent Codename',
    charRace: 'Variant / House',
    charDestination: 'Destination',
    charStatus: 'Current Status',
    charDestGateGrad: '🎓 Academy Gate (Leaving)',
    charDestGateAngry: '🚪 Academy Gate (Walkout)',
    statusAdmitting: '📋 Checking In',
    statusQueuing: '⏳ Queuing',
    statusWalking: '🐾 Walking',
    statusOrdering: '🍜 Ordering Food',
    statusEating: '😋 Eating Ramen',
    statusStudying: '✨ Studying Hard',
    statusSleeping: '💤 Dozing Off',
    statusExamining: '📝 Taking Exam',
    statusDeploying: '🚀 Deploying Live',
    statusGraduated: '🎓 Graduated',
    statusAngryWalkout: '💢 Angry Walkout',
    statusBenchResting: '🪑 Resting on Bench',
    charDestBench: '🪑 Courtyard Garden Bench',
    charImpatience: 'Impatience',
    swiftShoesTitle: 'Starlight Swift Shoes',
    swiftShoesDesc: 'Permanently boosts walking speed for all Gemini cats (+15%/lv, max Lv.10)',
    swiftShoesUpgradeBtn: 'Upgrade Swift Shoes',
    swiftShoesMaxed: 'Max Starlight Velocity!',
    starterIqTitle: 'Freshman Base IQ Breakthrough',
    starterIqDesc: 'Each generational leap grants all freshmen +35 IQ, +5% campus pass rate & +20% tuition (Gems only)',
    starterIqUpgradeBtn: 'Evolve Model',
    starterIqMaxed: 'Max Singularity Generation!',
    milestoneDiffHint: 'Star-up boosts output greatly, but raises course difficulty & lowers pass rate (assign Faculty & boost Quality)',
    examQualityMaxed: 'MAX LIMIT (Lv.10/10)',
    roomPassRateLabel: 'Room Est. Pass Rate',
    campusPassRatesTitle: 'Live Classroom & Exam Pass Rates',
    prodPortalLabel: 'Portal Gates',
    prodSpeedLabel: 'Deploy Duration',
    prodAddPortalBtn: 'Add Portal Gate',
    prodSpeedBtn: 'Speed Up Deploy',
    prodFormulaTitle: 'Production Payout Formula',
    prodFormulaDesc: 'Payout scales strictly linearly with each graduate’s final IQ — zero star penalty!',
    upgradeCounterBtn: 'Add Counter',
    admCounterLabel: 'Check-in Counters',
    admSpeedLabel: 'Check-in Speed',
    admSpeedBtn: 'Speed Up Check-in',
    diningTableLabel: 'Dining Tables',
    diningSpeedLabel: 'Dining Speed',
    diningOutputLabel: 'Meal Revenue',
    diningAddTableBtn: 'Add Dining Table',
    diningSpeedBtn: 'Boost Dining Speed',
    diningOutputBtn: 'Upgrade Meal Yield',
    diningMenuShortcutBtn: '🍜 Upgrade Dining Menu',
    queueWarnBanner: '⚠️ Queue congested! Add counters/tables or boost speed',
    analyticsAvgTime: 'Avg Service Time',
    analyticsThroughput: 'Est. Throughput',
    analyticsQueueCount: 'Current Queue',
    analyticsPerStudent: 's / cat',
    analyticsPerMinUnit: '/ min',
    analyticsPersonsUnit: 'cats',
    reviewsTitle: 'Academy Reviews & Analytics',
    reviewsSatisfactionLabel: 'Average Satisfaction',
    reviewsBoostActive: '✨ Stellar Reputation! +15% Campus Tuition Bonus',
    reviewsLowWarning: '⚠️ Low Satisfaction! Add counters/tables to clear queues!',
    reviewsNormalStatus: 'Reach ≥ 85% satisfaction for a +15% tuition reputation bonus',
    reviewsWalkoutsLabel: 'Angry Walkouts',
    reviewsPopCapLabel: 'Campus Pop / Cap',
    reviewsNextRankCap: 'Next Rank Base Cap',
    reviewsRevenuePerMin: 'Est. Gold / Min',
    reviewsBottleneckLabel: 'Top Bottleneck',
    reviewsBottleneckNone: 'Smooth Flow ✨',
    reviewsFeedTitle: 'Live Student Review Feed (Latest 20)',
    reviewsEmptyFeed: 'No reviews posted yet — watch your cats dine, study, or queue!',
    reviewPool: {
      negative_queue: [
        'Context Window overflowed waiting in this queue! Walking out!',
        'Harder to get through than reserving an H200 GPU. Transferring!',
        'Waited till my paws went numb. 1 star, zero stars if I could!',
        'Headmaster please add more counters! My weights went stale waiting!',
        'Impatience hit 100% in line. Leaving for another academy!',
      ],
      positive_grad: [
        'Top-tier classes! Deployed straight to Production with 5 stars!',
        'Best archmage professors ever—topped the SOTA benchmarks!',
        'Dazzling arcane lectures and smooth graduation ceremony!',
        'Went from random weights to flagship model—worth every gold coin!',
      ],
      positive_dining: [
        'Starlight Ramen broth is heavenly! Instant 100% stamina refill!',
        'Cozy oak dining benches and lightning-fast kitchen service!',
        'Chefs MiniMax & Doubao cook like legends—5 stars for the soup!',
      ],
      positive_pet: [
        'Best head-pats in the universe! Instant 2× study motivation!',
        'Purred so hard my arcane IQ jumped—5 stars for the Headmaster!',
        'Zero stress, maximum cozy vibes. Highly recommend!',
      ],
    },
    facultyIdleBadge: 'Idle',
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
    needWingPrefix: 'Unlock Wing: ',
    analyticsTitle: 'Academy Operations & Analytics Hub',
    analyticsAvgQuality: 'Avg Student Quality',
    analyticsExamRate: 'School Exam Pass Rate',
    analyticsTotalGrads: 'Total Graduates',
    analyticsBreedDist: 'Unlocked Breed Quality & Yield',
    analyticsClickRoomTip: '💡 Click any classroom or landmark directly on the campus map to build or upgrade',
    roomInfoTitle: 'Facility Guide & Operations',
    roomInfoRoleLabel: '📌 Core Role & Student Flow',
    roomInfoMechLabel: '⚙️ Upgrades & Mechanics',
    roomInfoTipLabel: '💡 Headmaster Pro Tip',
    followCameraBtn: '🎥 Follow Camera',
    followCameraStopBtn: 'Stop',
    followBannerPrefix: '🎥 Following: ',
    reviewToastGrad: '🎓 "{name}" has proudly graduated and left the academy!',
    reviewToastAngry: '💢 "{name}" got fed up with the queue and walked out!',
    reviewToastGone: '🐾 "{name}" is no longer on the campus map.',
    diningStallLabel: 'Food Stalls',
    diningAddStallBtn: 'Add Food Stall (+1)',
    diningStallMax: 'Stalls Maxed (4/4)',
    settingsBtn: 'Settings',
    settingsTitle: 'Academy Settings Center',
    settingsLangTitle: '🌐 Display Language',
    settingsAudioTitle: '🎵 Music & Audio',
    settingsCloudTitle: '☁️ Save & Cloud Sync',
    settingsDebugTitle: '🧪 Beta Debug Mode',
    settingsDebugDesc: 'Beta testing only: enter key to unlock infinite Gold & Gems. Toggle off anytime to restore your normal balance.',
    settingsDebugPlaceholder: 'Enter debug key…',
    settingsDebugEnableBtn: 'Enable Debug',
    settingsDebugDisableBtn: 'Disable Debug Mode (Restore Save)',
    settingsDebugActive: '✅ Debug Mode Active (Infinite Gold & Gems!)',
    settingsDebugWrongKey: '❌ Invalid debug key!',
    roomGuides: {
      admissions: {
        role: 'First stop for every incoming Gemini freshman! After receiving a Starlight Permit at the check-in desk, students flow naturally into the Dining Hall or Training Classrooms.',
        mech: 'Adding Check-In Desks creates parallel queue lanes (up to 4). Upgrading Speed shortens registration time, while Tuition boosts check-in gold.',
        tip: 'Admissions is the #1 early bottleneck—unlocking a 2nd desk quickly keeps queues short and prevents 1★ walkouts!',
      },
      lounge: {
        role: 'A warm Hogwarts-style dining hall serving Starlight Ramen! Cats order at the kitchen stalls, sit at double benches, restore 100% stamina, and generate meal revenue.',
        mech: 'Each dining table seats 2 students simultaneously. Meal revenue stacks with unlocked recipes in the Dining Hall tab.',
        tip: 'Happy, well-fed students leave 5★ reviews—keep satisfaction ≥ 85% to activate the +15% school-wide tuition bonus!',
      },
      training: {
        role: 'Core arcane classrooms & research labs! Students study here to raise IQ, pay tuition gold, and boost school-wide Benchmark Exam pass rates.',
        mech: 'Expand desks for higher capacity, boost speed for faster throughput, and assign legendary Faculty (Claude, ChatGPT, Grok, etc.) for strong multipliers.',
        tip: 'When a red "!" alert appears outside a door, expand seats or upgrade speed to relieve queue congestion.',
      },
      exam: {
        role: 'Independent SW Courtyard DogFood E2E QA Hall! Trained students take formal evaluations here—passing triggers fireworks and sends them to Production.',
        mech: 'No faculty proctoring here; Exam Quality caps at MAX Lv.10. Assign Faculty to classrooms and evolve Freshman Base IQ in Arcane Shop to beat 4★–5★ courses!',
        tip: 'Unlocks independently at any time—no need to wait for linear wing expansions!',
      },
      production: {
        role: 'Independent NE Courtyard Production Sanctum! Passing graduates step into golden light pillars and settle gold strictly linearly by final IQ.',
        mech: 'Only 2 clean upgrades: Portal Gates & Deploy Speed! Payout = Final IQ × 1.5 × Global Multipliers (300 IQ earns exactly 3× of 100 IQ!).',
        tip: 'Pair with Freshman Base IQ Breakthrough in the Arcane Shop to supercharge every graduate’s payout!',
      },
    },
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
    questTabMain: 'Main Quests',
    questTabDaily: 'Daily Quests',
    questTabAchievements: 'Achievements',
    questFilterActive: 'Active',
    questFilterDone: 'Completed',
    dailyResetIn: 'Resets in',
    endlessTierPrefix: 'Tier Lv.',
    questAllDone: 'Splendid! Every main academy quest has been completed!',
    achClaimBtn: 'Claim Gems',
    achClaimed: 'Unlocked',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    zoomFit: 'Reset View',
    newGameBtn: 'New Game',
    storyNext: 'Next ▸',
    storySkip: 'Skip',
    storyFinish: 'Open Academy! ✨',
    storyLines: [
      {
        speaker: 'Prof. Claude',
        role: 'Dean of Alignment & Safety',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: 'Welcome to Gemini Magic Academy, Headmaster. Our grand medieval citadel has just lit the lanterns of the Core Hall.',
      },
      {
        speaker: 'Prof. ChatGPT',
        role: 'Pretraining Archmage',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: 'Admissions and the Starlight Pretraining Hall are already humming! Our first eager Gemini cat freshmen are trotting right in.',
      },
      {
        speaker: 'Gemini-chan',
        role: 'Founding Starlight Mascot',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: 'Click any classroom to upgrade tuition, expand desks, and boost speed—and click us cats anytime for a 2× head-pat boost!',
      },
      {
        speaker: 'Prof. Claude',
        role: 'Dean of Alignment & Safety',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: 'Beyond the dark arcane fog lie five legendary wings—from East Alchemy R&D and the North Exam Sanctum to the AGI Spire.',
      },
      {
        speaker: 'Prof. ChatGPT',
        role: 'Pretraining Archmage',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: 'Earn Star Gold and Reputation steadily to sign each Royal Expansion Charter and transform this citadel into the finest AI academy.',
      },
      {
        speaker: 'Gemini-chan',
        role: 'Founding Starlight Mascot',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: 'Raise the Starlight Scepter, Headmaster—Gemini Magic Academy is officially in session!',
      },
    ],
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
    shopUpgradeRelicBtn: '奇跡オーラ強化',
    shopActivateBtn: '即時発動',
    claimAllBtn: '✨ 一括受取',
    wingExpandBtn: '翼区を拡張解放',
    wingUnlocked: '開放済み',
    wingReqRep: '必要名声',
    petBoostBtn: '💖 なでなで応援 (2倍速)',
    charStamina: 'スタミナ',
    charIq: '現在スコア (魔導IQ)',
    charModelCode: 'エージェント名',
    charRace: '種族・カラー',
    charDestination: '現在の目的地',
    charStatus: '現在の状態',
    charDestGateGrad: '🎓 学院正門（下校中）',
    charDestGateAngry: '🚪 学院正門（怒って退学）',
    statusAdmitting: '📋 入学手続き中',
    statusQueuing: '⏳ 行列で待機中',
    statusWalking: '🐾 移動中',
    statusOrdering: '🍜 食堂で注文中',
    statusEating: '😋 ラーメン堪能中',
    statusStudying: '✨ 真面目に受講中',
    statusSleeping: '💤 居眠り中',
    statusExamining: '📝 評価試験中',
    statusDeploying: '🚀 本番デプロイ中',
    statusGraduated: '🎓 卒業・下校中',
    statusAngryWalkout: '💢 怒って退学中',
    statusBenchResting: '🪑 ベンチで休憩中',
    charDestBench: '🪑 学院ガーデンベンチ',
    charImpatience: 'イライラ度',
    swiftShoesTitle: '星光の俊足シューズ',
    swiftShoesDesc: '全生徒の歩行速度を恒久強化（Lv毎に+15%、最大Lv.10）',
    swiftShoesUpgradeBtn: 'シューズを強化',
    swiftShoesMaxed: '最速スターライト達成！',
    starterIqTitle: '新入生基礎IQブレイクスルー',
    starterIqDesc: '世代昇格ごとに全生徒 +35 IQ、全校合格率 +5%、授業料 +20%（宝石限定）',
    starterIqUpgradeBtn: '世代を突破',
    starterIqMaxed: '究極シンギュラリティ世代到達！',
    milestoneDiffHint: '昇星で産出が大幅増加しますが、難易度が上がり合格率が低下します（導師配置と品質強化推奨）',
    examQualityMaxed: '上限到達 (MAX Lv.10)',
    roomPassRateLabel: '推定合格率',
    campusPassRatesTitle: '教室・試験場のリアルタイム合格率',
    prodPortalLabel: '転送ゲート数',
    prodSpeedLabel: 'デプロイ所要時間',
    prodAddPortalBtn: '転送機材を増設',
    prodSpeedBtn: 'リリース高速化',
    prodFormulaTitle: '本番リリース精算公式',
    prodFormulaDesc: 'リリース報酬は生徒の最終魔導IQに完全比例します（昇星ペナルティなし）！',
    upgradeCounterBtn: 'カウンター増設',
    admCounterLabel: '受付カウンター',
    admSpeedLabel: '受付処理速度',
    admSpeedBtn: '受付を高速化',
    diningTableLabel: '食事テーブル',
    diningSpeedLabel: '食事スピード',
    diningOutputLabel: '料理収益',
    diningAddTableBtn: 'テーブル増設',
    diningSpeedBtn: '食事を高速化',
    diningOutputBtn: '料理収益を強化',
    diningMenuShortcutBtn: '🍜 食堂メニュー強化',
    queueWarnBanner: '⚠️ 行列混雑中！カウンター・席の増設や高速化をおすすめします',
    analyticsAvgTime: '平均処理時間',
    analyticsThroughput: '推定スループット',
    analyticsQueueCount: '現在の待機列',
    analyticsPerStudent: '秒 / 名',
    analyticsPerMinUnit: '名 / 分',
    analyticsPersonsUnit: '名',
    reviewsTitle: '学院評価＆運営分析',
    reviewsSatisfactionLabel: '学院平均満足度',
    reviewsBoostActive: '✨ 評判最高！全校授業料 +15% ボーナス中',
    reviewsLowWarning: '⚠️ 満足度低下中！カウンターや席を増設して混雑解消を！',
    reviewsNormalStatus: '満足度 85% 以上で全校授業料 +15% ボーナス発動',
    reviewsWalkoutsLabel: '怒って帰宅した数',
    reviewsPopCapLabel: '在校人数 / 有効上限',
    reviewsNextRankCap: '次ランク基本上限',
    reviewsRevenuePerMin: '推定分速ゴールド',
    reviewsBottleneckLabel: '現在のボトルネック',
    reviewsBottleneckNone: '全施設スムーズ ✨',
    reviewsFeedTitle: 'リアルタイム生徒レビュー（最新20件）',
    reviewsEmptyFeed: 'まだレビューはありません。生徒の体験をお待ちください！',
    reviewPool: {
      negative_queue: [
        '行列が長すぎてコンテキスト長が溢れたにゃ！もう帰る！',
        'GPU争奪戦より並ばせるなんて…転校するにゃ！',
        '足が棒になるまで待たされた、星1つにゃ！',
        '校長先生、早くカウンターを増設してにゃ！待ちくたびれた！',
        'イライラ100%突破！二度と並ばないにゃ！',
      ],
      positive_grad: [
        '最高の授業で一発本番デプロイ達成！星5つ大推薦！',
        '先生たちが超親切でSOTAトップ成績を取れたにゃ！',
        '星光法陣が美しすぎる！卒業できて幸せにゃ！',
        '初期重みから最強モデルへ大成長、神学院にゃ！',
      ],
      positive_dining: [
        '星光ラーメンのスープが絶品！スタミナ全回復にゃ！',
        '長ベンチでみんなと食べるラーメン最高すぎるにゃ！',
        'MiniMax＆Doubaoシェフの料理が神レベル、星5つ！',
      ],
      positive_pet: [
        '校長先生のなでなで最高！一気に2倍速で頑張れるにゃ！',
        '褒められてゴロゴロ止まらないにゃ～星5つ！',
        '宇宙一やさしい校長先生にゃ！',
      ],
    },
    facultyIdleBadge: '待機中 (Idle)',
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
    needWingPrefix: '先に翼区解放：',
    analyticsTitle: '学院運営データ分析センター',
    analyticsAvgQuality: '生徒平均魔導品質',
    analyticsExamRate: '全校評価合格率',
    analyticsTotalGrads: '累計卒業生数',
    analyticsBreedDist: '解放済み品種の品質・収益分布',
    analyticsClickRoomTip: '💡 マップ上の教室や建物を直接クリックして建設・アップグレードできます',
    roomInfoTitle: '施設ガイド・運営詳細',
    roomInfoRoleLabel: '📌 主な役割と生徒の動線',
    roomInfoMechLabel: '⚙️ アップグレードと仕組み',
    roomInfoTipLabel: '💡 校長アドバイス',
    followCameraBtn: '🎥 カメラ追従',
    followCameraStopBtn: '解除',
    followBannerPrefix: '🎥 追従中：',
    reviewToastGrad: '🎓 「{name}」は立派に卒業して学院を旅立ちました！',
    reviewToastAngry: '💢 「{name}」は待ちくたびれて怒って退学しました！',
    reviewToastGone: '🐾 「{name}」は現在マップ上にいません。',
    diningStallLabel: '屋台数',
    diningAddStallBtn: '屋台を増設 (+1)',
    diningStallMax: '屋台上限 (4/4)',
    settingsBtn: '設定',
    settingsTitle: '学院設定センター',
    settingsLangTitle: '🌐 表示言語',
    settingsAudioTitle: '🎵 音楽・サウンド',
    settingsCloudTitle: '☁️ セーブ＆クラウド同期',
    settingsDebugTitle: '🧪 Beta Debug Mode',
    settingsDebugDesc: 'Betaテスト専用：キー入力でゴールド＆ダイヤ無限。いつでもオフにして元の数値へ戻せます。',
    settingsDebugPlaceholder: 'テストキーを入力…',
    settingsDebugEnableBtn: '有効化',
    settingsDebugDisableBtn: 'Debug Modeをオフ（通常値に戻す）',
    settingsDebugActive: '✅ Debug Mode稼働中（ゴールド＆ダイヤ無限！）',
    settingsDebugWrongKey: '❌ テストキーが違います！',
    roomGuides: {
      admissions: {
        role: '新入生ハキミ猫が最初に訪れる受付ホール！入学許可を受け取ると、魔法食堂や各魔導教室へ自動的に向かいます。',
        mech: '受付カウンターを増設すると並列の待機列が増え（最大4列）、速度強化で手続き時間を短縮できます。',
        tip: '序盤の渋滞を防ぐため、早めに2台目の受付カウンターを増設すると高満足度を維持できます！',
      },
      lounge: {
        role: '星光ラーメンを提供する魔法食堂！屋台で注文後、2人掛けテーブルで食事して体力を100%回復し、食堂収益も生み出します。',
        mech: 'テーブル1卓につき2名まで同時着席可能。食堂メニュー解放と組み合わせると収益が大幅アップします。',
        tip: '満足度85%以上で全校+15%の学費ボーナスが発動します！',
      },
      training: {
        role: '学院の中核となる魔導教室・研究室！受講すると生徒のIQと学費収益が伸び、評価試験の合格率も向上します。',
        mech: '机の増設で同時受講数を増やし、伝説の導師（クロード、龍娘など）を配属すると速度・合格率がさらに強化されます。',
        tip: '入口に赤い「！」渋滞警告が出たら、座席増設または速度強化を行いましょう。',
      },
      exam: {
        role: '正門左前庭の DogFood E2E QA 試験場！修了生が公式ベンチマーク試験を受け、合格すると花火と共に本番デプロイへ向かいます。',
        mech: '試験場には導師配属不可、品質強化は MAX Lv.10 上限です。高星コースは教室への導師配属と基礎IQ突破で攻略しましょう！',
        tip: '他翼区の順番に関係なく、ゴールドが貯まればいつでも独立解放できます！',
      },
      production: {
        role: '正門右前庭の本番デプロイ聖殿！合格猫が黄金の光柱から本番稼働し、最終魔導IQに完全比例した高額報酬を獲得します。',
        mech: '強化は「転送機材数」と「リリース速度」の2項目のみ！報酬 = 最終IQ × 1.5 × 全校倍率（IQ 300はIQ 100のちょうど3倍！）。',
        tip: '魔法商店の「新入生基礎IQブレイクスルー」と組み合わせると卒業収益が爆発的に伸びます！',
      },
    },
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
    questTabMain: 'メイン任務',
    questTabDaily: 'デイリー任務',
    questTabAchievements: '無限実績',
    questFilterActive: '進行中',
    questFilterDone: '完了済み',
    dailyResetIn: '次回更新まで',
    endlessTierPrefix: '段階 Lv.',
    questAllDone: 'お見事！すべてのメイン目標を達成しました！',
    achClaimBtn: '宝石を受取',
    achClaimed: '達成済み',
    zoomIn: '拡大',
    zoomOut: '縮小',
    zoomFit: '標準視点',
    newGameBtn: '最初から',
    storyNext: '次へ ▸',
    storySkip: 'スキップ',
    storyFinish: '開校する！✨',
    storyLines: [
      {
        speaker: 'クロード教授',
        role: 'アライメント総括',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: 'ハジミ魔法学院へようこそ、新任校長。壮大な魔導城の中央ホールに、ようやく星光の灯がともりましたね。',
      },
      {
        speaker: 'ドラゴン娘教授',
        role: '事前学習主席教授',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: '入学案内ホールと事前学習教室はもう準備万端よ！最初の新入生ハジミ猫たちが元気よく登校してきているわ！',
      },
      {
        speaker: 'ハジミ（星光猫娘）',
        role: '名誉創設マスコット',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: '教室をクリックすれば産出や座席を強化できるにゃ！廊下を歩く猫生徒をなでなですれば2倍速で頑張るにゃん！',
      },
      {
        speaker: 'クロード教授',
        role: 'アライメント総括',
        avatar: './assets/sprites/teacher_claude_portrait.png',
        accent: '#EA580C',
        text: '漆黒の霧の向こうには五つの翼区が眠っています。東翼錬金研究棟、北翼試験聖堂、そして伝説のAGI星穹塔まで。',
      },
      {
        speaker: 'ドラゴン娘教授',
        role: '事前学習主席教授',
        avatar: './assets/sprites/teacher_chatgpt_portrait.png',
        accent: '#38BDF8',
        text: '星光ゴールドと名声を着実に積み上げて、王室拡張憲章を一つずつ解放し、宇宙一のAI魔法学院を築き上げましょう！',
      },
      {
        speaker: 'ハジミ（星光猫娘）',
        role: '名誉創設マスコット',
        avatar: './assets/students/gemini_starlight.png',
        accent: '#FB7299',
        text: 'さあ校長先生、星光の杖を掲げて――ハジミ魔法学院、ただいま正式開校にゃ！！',
      },
    ],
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
