/**
 * 現場工程ホワイトボード管理 - デモ用架空サンプルデータ & 共通定数
 * ※実在の企業名・個人情報は一切含みません。
 */

window.AppData = (() => {
  const STORAGE_KEY = 'genba_whiteboard_dx_v1';
  const SETTINGS_KEY = 'genba_whiteboard_dx_settings_v1';

  // 今日の日付を基準に今月のYYYY-MMと日付文字列を生成するヘルパー
  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getMonthKey(year, monthIndex) {
    return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  }

  function dateInMonth(year, monthIndex, day) {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    const safeDay = Math.min(Math.max(1, day), lastDay);
    return formatDate(new Date(year, monthIndex, safeDay));
  }

  // デフォルトのマスタ（磁石札：自社社員・協力スタッフ・車両）
  const DEFAULT_RESOURCES = [
    // 自社社員 (staff)
    { id: 'st-1', type: 'staff', name: '佐藤', fullName: '佐藤 健一', role: '職長・電気' },
    { id: 'st-2', type: 'staff', name: '高橋', fullName: '高橋 誠', role: '施工管理' },
    { id: 'st-3', type: 'staff', name: '鈴木', fullName: '鈴木 翔太', role: '配管・空調' },
    { id: 'st-4', type: 'staff', name: '田中', fullName: '田中 浩二', role: '内装・設備' },
    { id: 'st-5', type: 'staff', name: '渡辺', fullName: '渡辺 拓也', role: '施工スタッフ' },
    { id: 'st-6', type: 'staff', name: '伊藤', fullName: '伊藤 大輔', role: '施工スタッフ' },

    // 協力業者スタッフ (partner)
    { id: 'pt-1', type: 'partner', name: '中村(協)', fullName: '中村 翼（さくら設備）', role: '協力・空調' },
    { id: 'pt-2', type: 'partner', name: '小林(協)', fullName: '小林 蓮（ひかり電工）', role: '協力・電気' },
    { id: 'pt-3', type: 'partner', name: '加藤(協)', fullName: '加藤 優（みらい塗装）', role: '協力・塗装' },
    { id: 'pt-4', type: 'partner', name: '吉田(協)', fullName: '吉田 剛（やまびこ配管）', role: '協力・配管' },

    // 車両 (vehicle)
    { id: 'vh-1', type: 'vehicle', name: 'ハイエース1号', fullName: 'ハイエース 1号車（白）', role: '資材・人員' },
    { id: 'vh-2', type: 'vehicle', name: 'ハイエース2号', fullName: 'ハイエース 2号車（銀）', role: '資材・人員' },
    { id: 'vh-3', type: 'vehicle', name: '2tトラック', fullName: '2t平ボディトラック', role: '重量物運搬' },
    { id: 'vh-4', type: 'vehicle', name: '軽バンA', fullName: '軽バン A号車', role: '巡回・点検' },
    { id: 'vh-5', type: 'vehicle', name: '軽トラB', fullName: '軽トラック B号車', role: '資材搬入' },
  ];

  const DEFAULT_CLIENTS = [
    '青葉建設株式会社',
    'みなと開発株式会社',
    '中央商事ビル管理',
    'みどり不動産管理',
    '光陽物流センター',
    'あさひ医療法人',
  ];

  const DEFAULT_PARTNERS = [
    'さくら設備工業',
    'ひかり電工',
    'みらい塗装工業',
    'やまびこ配管',
    '富士足場サービス',
  ];

  // 今月を基準としたリアルな架空サンプルデータを作成
  function createDemoData() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const todayDay = now.getDate();

    // 表示月の中で見栄えの良い工期帯を生成
    const projects = [
      {
        id: 'prj-101',
        client: '青葉建設株式会社',
        siteName: '青葉駅前オフィスビル 3F',
        workName: '空調機更新・ダクト改修工事',
        pic: '高橋 誠',
        manager: '佐藤 健一',
        headcount: 3,
        startDate: dateInMonth(y, m, 2),
        endDate: dateInMonth(y, m, 6),
        estimateNo: `EST-${y}-0412`,
        status: '確定',
        amount: 1480000,
        partners: 'さくら設備工業',
        notes: '搬入経路は北側エレベーター使用。養生必須。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-102',
        client: 'みなと開発株式会社',
        siteName: 'みなとショッピングモール 東館',
        workName: '照明LED化・分電盤増設工事',
        pic: '高橋 誠',
        manager: '鈴木 翔太',
        headcount: 2,
        startDate: dateInMonth(y, m, 5),
        endDate: dateInMonth(y, m, 11),
        estimateNo: `EST-${y}-0418`,
        status: '確定',
        amount: 960000,
        partners: 'ひかり電工',
        notes: '夜間切替作業あり（8日のみ21時〜）。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-103',
        client: '中央商事ビル管理',
        siteName: '中央第2テナントビル',
        workName: '給排水ポンプ交換・試運転',
        pic: '佐藤 健一',
        manager: '田中 浩二',
        headcount: 3,
        startDate: dateInMonth(y, m, Math.max(8, Math.min(todayDay, 18))),
        endDate: dateInMonth(y, m, Math.min(25, Math.max(8, Math.min(todayDay, 18)) + 4)),
        estimateNo: `EST-${y}-0425`,
        status: '確定',
        amount: 1250000,
        partners: 'やまびこ配管',
        notes: '断水作業は13:00〜15:00に限定。管理人へ事前連絡済。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-104',
        client: '光陽物流センター',
        siteName: '光陽 第3倉庫',
        workName: '高天井照明メンテナンス・換気扇新設',
        pic: '鈴木 翔太',
        manager: '渡辺 拓也',
        headcount: 2,
        startDate: dateInMonth(y, m, Math.max(10, Math.min(todayDay + 1, 20))),
        endDate: dateInMonth(y, m, Math.min(27, Math.max(10, Math.min(todayDay + 1, 20)) + 3)),
        estimateNo: `EST-${y}-0431`,
        status: '予定',
        amount: 680000,
        partners: 'ひかり電工, 富士足場サービス',
        notes: '高所作業車レンタル手配中。安全帯・ヘルメット厳守。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-105',
        client: 'みどり不動産管理',
        siteName: 'グリーンハイツ南 201〜205号室',
        workName: '原状回復・内装塗装および設備点検',
        pic: '田中 浩二',
        manager: '伊藤 大輔',
        headcount: 2,
        startDate: dateInMonth(y, m, 16),
        endDate: dateInMonth(y, m, 22),
        estimateNo: `EST-${y}-0439`,
        status: '予定',
        amount: 540000,
        partners: 'みらい塗装工業',
        notes: '鍵は管理事務所にて受取。駐車スペース1台分のみ。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-106',
        client: 'あさひ医療法人',
        siteName: 'あさひクリニック 本院',
        workName: '空調フィルター清掃・定期点検',
        pic: '高橋 誠',
        manager: '佐藤 健一',
        headcount: 2,
        startDate: dateInMonth(y, m, 24),
        endDate: dateInMonth(y, m, 26),
        estimateNo: `EST-${y}-0445`,
        status: '予定',
        amount: 320000,
        partners: '',
        notes: '休診日対応。院内養生シート多めに持参。',
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'prj-107',
        client: '青葉建設株式会社',
        siteName: '青葉南商業施設 リニューアル棟',
        workName: '月またぎ電気・配管先行仕込み工事',
        pic: '高橋 誠',
        manager: '鈴木 翔太',
        headcount: 3,
        startDate: dateInMonth(y, m, 28),
        endDate: formatDate(new Date(y, m + 1, 6)),
        estimateNo: `EST-${y}-0452`,
        status: '予定',
        amount: 1650000,
        partners: 'ひかり電工, やまびこ配管',
        notes: '月末〜翌月前半の月またぎ工程。資材先行搬入あり。',
        updatedAt: new Date().toISOString(),
      },
    ];

    // 配置データ: assignments[projectId][YYYY-MM-DD] = [resourceId, ...]
    const assignments = {};

    function setAssign(projectId, day, resIds) {
      const dateStr = dateInMonth(y, m, day);
      if (!assignments[projectId]) assignments[projectId] = {};
      assignments[projectId][dateStr] = [...resIds];
    }

    // prj-101 (2日〜6日)
    setAssign('prj-101', 2, ['st-1', 'st-5', 'pt-1', 'vh-1']);
    setAssign('prj-101', 3, ['st-1', 'st-5', 'pt-1', 'vh-1']);
    setAssign('prj-101', 4, ['st-1', 'st-5', 'pt-1', 'vh-1', 'vh-3']);
    setAssign('prj-101', 5, ['st-1', 'st-5', 'pt-1', 'vh-1']);
    setAssign('prj-101', 6, ['st-1', 'st-5', 'vh-1']);

    // prj-102 (5日〜11日) ※5日に意図的に 'vh-1' は被らせず、6日に 'st-1' を被らせてダブルブッキング警告を実演！
    setAssign('prj-102', 5, ['st-3', 'pt-2', 'vh-2']);
    setAssign('prj-102', 6, ['st-1', 'st-3', 'vh-2']); // ← 6日に佐藤がprj-101と重複（警告デモ）
    setAssign('prj-102', 8, ['st-3', 'pt-2', 'vh-2']);
    setAssign('prj-102', 9, ['st-3', 'pt-2', 'vh-2']);
    setAssign('prj-102', 10, ['st-3', 'st-6', 'vh-2']);

    // prj-103 (today周辺)
    const p3Start = parseInt(projects[2].startDate.split('-')[2], 10);
    setAssign('prj-103', p3Start, ['st-4', 'st-6', 'pt-4', 'vh-3']);
    setAssign('prj-103', p3Start + 1, ['st-4', 'st-6', 'pt-4', 'vh-3']);
    setAssign('prj-103', p3Start + 2, ['st-4', 'pt-4', 'vh-4']); // 人員不足デモ（必要3に対し2）

    // prj-104 (today+1周辺)
    const p4Start = parseInt(projects[3].startDate.split('-')[2], 10);
    setAssign('prj-104', p4Start, ['st-5', 'pt-2', 'vh-2']);
    setAssign('prj-104', p4Start + 1, ['st-5', 'pt-2', 'vh-2']);

    // prj-105 (16日〜22日)
    setAssign('prj-105', 16, ['st-6', 'pt-3', 'vh-4']);
    setAssign('prj-105', 17, ['st-6', 'pt-3', 'vh-4']);
    setAssign('prj-105', 18, ['st-6', 'pt-3', 'vh-4']);

    // prj-106 (24日〜26日)
    setAssign('prj-106', 24, ['st-1', 'st-2', 'vh-1']);
    setAssign('prj-106', 25, ['st-1', 'st-2', 'vh-1']);

    return {
      projects,
      assignments,
      resources: JSON.parse(JSON.stringify(DEFAULT_RESOURCES)),
    };
  }

  return {
    STORAGE_KEY,
    SETTINGS_KEY,
    DEFAULT_RESOURCES,
    DEFAULT_CLIENTS,
    DEFAULT_PARTNERS,
    formatDate,
    getMonthKey,
    createDemoData,
  };
})();
