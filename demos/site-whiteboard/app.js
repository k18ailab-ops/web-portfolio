/**
 * 現場工程ホワイトボードDX - メインアプリケーションロジック
 * ブラウザ単体デモ（localStorage）と GASリアルタイム同期の両立設計
 */

(() => {
  'use strict';

  const { STORAGE_KEY, SETTINGS_KEY, DEFAULT_CLIENTS, DEFAULT_PARTNERS, formatDate, createDemoData } = window.AppData;

  const DOW_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

  // ========== URLパラメータ初期化ヘルパー ==========
  const urlParams = new URLSearchParams(window.location.search);
  const initialMode =
    urlParams.get('mode') === 'mobile'
      ? 'mobile'
      : urlParams.get('mode') === 'pc'
      ? 'pc'
      : window.innerWidth < 768
      ? 'mobile'
      : 'pc';
  const initialSubTab = urlParams.get('tab') === 'list' ? 'list' : 'board';
  const initialSpan = urlParams.get('span') === 'cross' ? 'cross' : '1m';

  // ========== アプリ状態 ==========
  const state = {
    projects: [],
    assignments: {}, // { [projectId]: { [YYYY-MM-DD]: [resourceId, ...] } }
    resources: [],
    viewMode: initialMode,
    pcSubTab: initialSubTab,
    currentYear: new Date().getFullYear(),
    currentMonth: new Date().getMonth(), // 0-11
    boardSpan: initialSpan, // '1m' | 'cross'（表示月＋翌月15日）
    availDate: formatDate(new Date()), // 空き人員・車両の確認日
    onlyAvailable: false,
    boardStatusFilter: 'all',
    stampResourceId: null, // クリック連続配置用
    assignModalTarget: null, // { projectId, dateStr }
    gasSettings: {
      url: '',
      token: '',
    },
    isSyncing: false,
  };

  // ========== DOM参照ヘルパー ==========
  const $ = (id) => document.getElementById(id);

  // ========== 初期化 ==========
  function init() {
    loadSettings();
    loadLocalData();
    initMobileFormDefaults();
    bindEvents();
    updateSyncBadge();
    renderAll();

    // GAS設定済みなら起動時にバックグラウンド同期
    if (state.gasSettings.url) {
      pullFromGas(true);
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.gasSettings.url = parsed.url || '';
        state.gasSettings.token = parsed.token || '';
      }
    } catch (e) {
      console.warn('設定読み込みエラー:', e);
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.gasSettings));
    updateSyncBadge();
  }

  function loadLocalData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.projects) && Array.isArray(parsed.resources)) {
          state.projects = parsed.projects;
          state.assignments = parsed.assignments || {};
          state.resources = parsed.resources;
          return;
        }
      }
    } catch (e) {
      console.warn('ローカルデータ読み込みエラー:', e);
    }
    const demo = createDemoData();
    state.projects = demo.projects;
    state.assignments = demo.assignments;
    state.resources = demo.resources;
    saveLocalData(false);
  }

  function saveLocalData(shouldPushGas = true) {
    const payload = {
      projects: state.projects,
      assignments: state.assignments,
      resources: state.resources,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    if (shouldPushGas && state.gasSettings.url) {
      pushToGasDebounced();
    }
  }

  function initMobileFormDefaults() {
    const today = formatDate(new Date());
    const twoDaysLater = formatDate(new Date(Date.now() + 2 * 86400000));
    $('mStartDate').value = today;
    $('mEndDate').value = twoDaysLater;
    $('mConfirmDate').value = today;
    $('availDateInput').value = state.availDate;
  }

  // ========== GAS 同期クライアント ==========
  let pushTimer = null;

  function pushToGasDebounced() {
    if (!state.gasSettings.url) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushToGas();
    }, 600);
  }

  async function pushToGas() {
    if (!state.gasSettings.url) return;
    try {
      state.isSyncing = true;
      updateSyncBadge('同期中...');
      const res = await fetch(state.gasSettings.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'syncAll',
          token: state.gasSettings.token,
          data: {
            projects: state.projects,
            assignments: state.assignments,
            resources: state.resources,
          },
        }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '同期に失敗しました');
      state.isSyncing = false;
      updateSyncBadge();
    } catch (err) {
      state.isSyncing = false;
      updateSyncBadge('GAS同期エラー');
      showToast(`GAS同期エラー: ${err.message}`, 'error');
    }
  }

  async function pullFromGas(silent = false) {
    if (!state.gasSettings.url) return;
    try {
      state.isSyncing = true;
      updateSyncBadge('読込中...');
      const sep = state.gasSettings.url.includes('?') ? '&' : '?';
      const url = `${state.gasSettings.url}${sep}action=getAll&token=${encodeURIComponent(state.gasSettings.token || '')}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'データ取得に失敗しました');
      if (json.data) {
        if (Array.isArray(json.data.projects) && json.data.projects.length > 0) {
          state.projects = json.data.projects;
        }
        if (json.data.assignments && typeof json.data.assignments === 'object') {
          state.assignments = json.data.assignments;
        }
        if (Array.isArray(json.data.resources) && json.data.resources.length > 0) {
          state.resources = json.data.resources;
        }
        saveLocalData(false);
        renderAll();
      }
      state.isSyncing = false;
      updateSyncBadge();
      if (!silent) showToast('スプレッドシートから最新データを同期しました', 'success');
    } catch (err) {
      state.isSyncing = false;
      updateSyncBadge('GAS接続エラー');
      if (!silent) showToast(`GAS取得エラー: ${err.message}`, 'error');
    }
  }

  function updateSyncBadge(overrideText) {
    const badge = $('syncStatusBadge');
    const text = $('syncStatusText');
    const syncBtn = $('btnSyncNow');
    if (state.gasSettings.url) {
      badge.classList.remove('demo');
      badge.classList.add('connected');
      text.textContent = overrideText || 'GASスプレッドシート連携中';
      syncBtn.classList.remove('hidden');
    } else {
      badge.classList.add('demo');
      badge.classList.remove('connected');
      text.textContent = overrideText || 'デモモード（ブラウザ保存）';
      syncBtn.classList.add('hidden');
    }
  }

  // ========== 計算・ヘルパー ==========
  function getDaysInMonth(year, month) {
    const count = new Date(year, month + 1, 0).getDate();
    const todayStr = formatDate(new Date());
    const days = [];
    for (let d = 1; d <= count; d++) {
      const dt = new Date(year, month, d);
      const dateStr = formatDate(dt);
      const dow = dt.getDay();
      days.push({
        day: d,
        monthNum: month + 1,
        dateStr,
        dow,
        dowLabel: DOW_LABELS[dow],
        isSat: dow === 6,
        isSun: dow === 0,
        isToday: dateStr === todayStr,
        isMonthBoundary: false,
      });
    }
    return days;
  }

  /**
   * ホワイトボード表示用の日付配列を返す（1ヶ月 or 月またぎ+翌月15日）
   */
  function getBoardDays() {
    const days = getDaysInMonth(state.currentYear, state.currentMonth);
    if (state.boardSpan !== 'cross') return days;

    let nextY = state.currentYear;
    let nextM = state.currentMonth + 1;
    if (nextM > 11) {
      nextM = 0;
      nextY++;
    }
    const todayStr = formatDate(new Date());
    const nextCount = Math.min(15, new Date(nextY, nextM + 1, 0).getDate());
    for (let d = 1; d <= nextCount; d++) {
      const dt = new Date(nextY, nextM, d);
      const dateStr = formatDate(dt);
      const dow = dt.getDay();
      days.push({
        day: d,
        monthNum: nextM + 1,
        dateStr,
        dow,
        dowLabel: DOW_LABELS[dow],
        isSat: dow === 6,
        isSun: dow === 0,
        isToday: dateStr === todayStr,
        isMonthBoundary: d === 1,
      });
    }
    return days;
  }

  function isProjectInDateRange(prj, firstDate, lastDate) {
    return prj.startDate <= lastDate && prj.endDate >= firstDate;
  }

  function isProjectInMonth(prj, year, month) {
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return isProjectInDateRange(prj, first, last);
  }

  /**
   * 指定日に1箇所以上の現場へ配置されているリソースID集合を返す
   */
  function getAssignedResourceIdsOnDate(dateStr) {
    const set = new Set();
    for (const prj of state.projects) {
      const ids = state.assignments[prj.id] && state.assignments[prj.id][dateStr];
      if (Array.isArray(ids)) {
        ids.forEach((id) => set.add(id));
      }
    }
    return set;
  }

  function getResourceById(id) {
    return state.resources.find((r) => r.id === id) || null;
  }

  function isPersonResource(res) {
    return res && (res.type === 'staff' || res.type === 'partner');
  }

  function formatYen(amount) {
    const n = Number(amount) || 0;
    return `¥${n.toLocaleString('ja-JP')}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function generateDatesBetween(startStr, endStr, weekdaysOnly = false) {
    const result = [];
    const cur = new Date(`${startStr}T00:00:00`);
    const end = new Date(`${endStr}T00:00:00`);
    let guard = 0;
    while (cur <= end && guard < 120) {
      const dow = cur.getDay();
      if (!weekdaysOnly || (dow !== 0 && dow !== 6)) {
        result.push(formatDate(cur));
      }
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
    return result;
  }

  /**
   * ダブルブッキング検知
   * 戻り値:
   * - conflictMap: { [dateStr]: { [resourceId]: [projectId, ...] } } (2件以上の現場に配置されているもの)
   * - conflictList: [{ dateStr, resource, projects }] (表示期間内のリスト)
   */
  function analyzeConflicts(boardDays) {
    const validDates = new Set(boardDays.map((d) => d.dateStr));
    const usage = {}; // usage[dateStr][resId] = [projectId, ...]

    for (const prj of state.projects) {
      const prjAssign = state.assignments[prj.id];
      if (!prjAssign) continue;
      for (const [dateStr, resIds] of Object.entries(prjAssign)) {
        if (!Array.isArray(resIds)) continue;
        if (!usage[dateStr]) usage[dateStr] = {};
        for (const resId of resIds) {
          if (!usage[dateStr][resId]) usage[dateStr][resId] = [];
          if (!usage[dateStr][resId].includes(prj.id)) {
            usage[dateStr][resId].push(prj.id);
          }
        }
      }
    }

    const conflictMap = {};
    const conflictList = [];

    for (const [dateStr, resMap] of Object.entries(usage)) {
      for (const [resId, prjIds] of Object.entries(resMap)) {
        if (prjIds.length >= 2) {
          if (!conflictMap[dateStr]) conflictMap[dateStr] = {};
          conflictMap[dateStr][resId] = prjIds;
          if (validDates.has(dateStr)) {
            const res = getResourceById(resId);
            const prjs = prjIds
              .map((pid) => state.projects.find((p) => p.id === pid))
              .filter(Boolean);
            if (res && prjs.length >= 2) {
              conflictList.push({ dateStr, resource: res, projects: prjs });
            }
          }
        }
      }
    }

    conflictList.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    return { conflictMap, conflictList };
  }

  // ========== 全体描画 ==========
  function renderAll() {
    applyViewMode();
    renderDatalists();
    renderMonthLabel();
    renderKPIsAndConflicts();
    renderPalette();
    renderWhiteboard();
    renderProjectList();
    renderMobileCards();
  }

  function applyViewMode() {
    const isPC = state.viewMode === 'pc';
    $('pcView').classList.toggle('active', isPC);
    $('mobileView').classList.toggle('active', !isPC);
    $('btnModePC').classList.toggle('active', isPC);
    $('btnModeMobile').classList.toggle('active', !isPC);
    $('btnModePC').setAttribute('aria-selected', String(isPC));
    $('btnModeMobile').setAttribute('aria-selected', String(!isPC));

    $('tabBoard').classList.toggle('active', state.pcSubTab === 'board');
    $('tabList').classList.toggle('active', state.pcSubTab === 'list');
    $('subtabBoard').classList.toggle('active', state.pcSubTab === 'board');
    $('subtabList').classList.toggle('active', state.pcSubTab === 'list');
  }

  function renderMonthLabel() {
    if (state.boardSpan === 'cross') {
      const nextM = ((state.currentMonth + 1) % 12) + 1;
      $('currentMonthLabel').textContent = `${state.currentYear}年${state.currentMonth + 1}月〜${nextM}月15日`;
    } else {
      $('currentMonthLabel').textContent = `${state.currentYear}年${state.currentMonth + 1}月`;
    }
    $('btnSpan1M').classList.toggle('active', state.boardSpan === '1m');
    $('btnSpanCross').classList.toggle('active', state.boardSpan === 'cross');
  }

  function renderDatalists() {
    const clients = new Set([...DEFAULT_CLIENTS, ...state.projects.map((p) => p.client).filter(Boolean)]);
    $('clientDatalist').innerHTML = [...clients]
      .map((c) => `<option value="${escapeHtml(c)}"></option>`)
      .join('');

    const staffs = new Set([
      ...state.resources.filter((r) => r.type === 'staff').map((r) => r.fullName || r.name),
      ...state.projects.map((p) => p.pic).filter(Boolean),
      ...state.projects.map((p) => p.manager).filter(Boolean),
    ]);
    $('staffDatalist').innerHTML = [...staffs]
      .map((s) => `<option value="${escapeHtml(s)}"></option>`)
      .join('');

    const partners = new Set([...DEFAULT_PARTNERS]);
    state.projects.forEach((p) => {
      if (p.partners) {
        p.partners.split(/[,、]/).forEach((s) => {
          const trimmed = s.trim();
          if (trimmed) partners.add(trimmed);
        });
      }
    });
    $('partnerDatalist').innerHTML = [...partners]
      .map((p) => `<option value="${escapeHtml(p)}"></option>`)
      .join('');
  }

  function renderKPIsAndConflicts() {
    const days = getBoardDays();
    const firstDate = days[0].dateStr;
    const lastDate = days[days.length - 1].dateStr;
    const monthProjects = state.projects.filter((p) => isProjectInDateRange(p, firstDate, lastDate));
    const totalAmount = monthProjects.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const { conflictList } = analyzeConflicts(days);

    // 人員不足セル集計
    let shortageCount = 0;
    for (const prj of monthProjects) {
      if (prj.status === '完了') continue;
      for (const d of days) {
        if (d.dateStr >= prj.startDate && d.dateStr <= prj.endDate) {
          const assignedIds = (state.assignments[prj.id] && state.assignments[prj.id][d.dateStr]) || [];
          const peopleCount = assignedIds
            .map(getResourceById)
            .filter(isPersonResource).length;
          if (peopleCount > 0 && peopleCount < (Number(prj.headcount) || 0)) {
            shortageCount++;
          }
        }
      }
    }

    $('kpiProjectCount').textContent = String(monthProjects.length);
    $('kpiTotalAmount').textContent = formatYen(totalAmount);
    $('kpiConflictCount').textContent = String(conflictList.length);
    $('kpiShortageCount').textContent = String(shortageCount);

    const conflictCard = $('kpiConflictCard');
    conflictCard.classList.toggle('has-conflict', conflictList.length > 0);

    // 警告バナー
    const banner = $('conflictBanner');
    const bannerList = $('conflictBannerList');
    if (conflictList.length === 0) {
      banner.classList.add('hidden');
      bannerList.innerHTML = '';
    } else {
      banner.classList.remove('hidden');
      bannerList.innerHTML = conflictList
        .map((c) => {
          const dayNum = parseInt(c.dateStr.split('-')[2], 10);
          const monthNum = parseInt(c.dateStr.split('-')[1], 10);
          const icon = c.resource.type === 'vehicle' ? '🚐' : '👤';
          const siteNames = c.projects.map((p) => p.siteName).join(' / ');
          return `<button type="button" class="conflict-pill" data-jump-date="${c.dateStr}" data-jump-prj="${c.projects[0].id}">
            ${monthNum}/${dayNum} ${icon}${escapeHtml(c.resource.name)}（${escapeHtml(siteNames)}）
          </button>`;
        })
        .join('');
    }
  }

  // ========== 磁石札パレット描画（空き人員・空き車両表示対応） ==========
  function renderPalette() {
    const groups = {
      staff: $('paletteStaff'),
      partner: $('palettePartner'),
      vehicle: $('paletteVehicle'),
    };
    Object.values(groups).forEach((el) => (el.innerHTML = ''));

    const assignedSet = getAssignedResourceIdsOnDate(state.availDate);
    let freePeople = 0;
    let freeVehicles = 0;
    let totalPeople = 0;
    let totalVehicles = 0;

    for (const res of state.resources) {
      const isAssigned = assignedSet.has(res.id);
      if (isPersonResource(res)) {
        totalPeople++;
        if (!isAssigned) freePeople++;
      } else if (res.type === 'vehicle') {
        totalVehicles++;
        if (!isAssigned) freeVehicles++;
      }

      if (state.onlyAvailable && isAssigned) continue;

      const container = groups[res.type];
      if (!container) continue;
      const chip = document.createElement('div');
      chip.className = `magnet-chip type-${res.type}${state.stampResourceId === res.id ? ' selected-stamp' : ''}${isAssigned ? ' is-assigned-on-day' : ''}`;
      chip.draggable = true;
      chip.dataset.resId = res.id;
      const statusText = isAssigned ? `（${state.availDate.slice(5)} 配置済）` : `（${state.availDate.slice(5)} 空き）`;
      chip.title = `${res.fullName || res.name}${res.role ? `（${res.role}）` : ''} ${statusText}\nドラッグまたはクリック選択で配置`;
      const icon = res.type === 'vehicle' ? '🚐' : '👤';
      chip.innerHTML = `<span>${icon}</span><span>${escapeHtml(res.name)}</span>${isAssigned ? '<span class="avail-dot">済</span>' : ''}`;

      chip.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', JSON.stringify({ mode: 'copy', resId: res.id }));
        e.dataTransfer.effectAllowed = 'copy';
      });

      chip.addEventListener('click', () => {
        if (state.stampResourceId === res.id) {
          state.stampResourceId = null;
        } else {
          state.stampResourceId = res.id;
        }
        updateStampBadge();
        renderPalette();
      });

      container.appendChild(chip);
    }

    // 空きグループが空だった場合のプレースホルダー
    Object.values(groups).forEach((el) => {
      if (el.children.length === 0) {
        el.innerHTML = '<span class="hint-text" style="font-size:11px;">（空きなし）</span>';
      }
    });

    $('availDateInput').value = state.availDate;
    $('availSummaryText').textContent = `空き：人員 ${freePeople}/${totalPeople}名 ・ 車両 ${freeVehicles}/${totalVehicles}台`;
    updateStampBadge();
  }

  function updateStampBadge() {
    const badge = $('stampModeBadge');
    if (!state.stampResourceId) {
      badge.classList.add('hidden');
      return;
    }
    const res = getResourceById(state.stampResourceId);
    if (!res) {
      state.stampResourceId = null;
      badge.classList.add('hidden');
      return;
    }
    $('stampTargetName').textContent = res.name;
    badge.classList.remove('hidden');
  }

  // ========== 月間ホワイトボード描画（月またぎ・盤面D&D移動対応） ==========
  function renderWhiteboard() {
    const table = $('whiteboardTable');
    const days = getBoardDays();
    const firstDate = days[0].dateStr;
    const lastDate = days[days.length - 1].dateStr;
    const { conflictMap } = analyzeConflicts(days);

    const visibleProjects = state.projects
      .filter((p) => isProjectInDateRange(p, firstDate, lastDate))
      .filter((p) => state.boardStatusFilter === 'all' || p.status === state.boardStatusFilter)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    let html = '<thead><tr>';
    html += '<th class="col-sticky">現場・工事情報（クリックで編集）</th>';
    for (const d of days) {
      const cls = ['wb-day-th'];
      if (d.isSat) cls.push('sat');
      if (d.isSun) cls.push('sun');
      if (d.isToday) cls.push('today');
      if (d.isMonthBoundary) cls.push('month-boundary');
      if (d.dateStr === state.availDate) cls.push('avail-focus');
      const monthTag = d.isMonthBoundary || d.day === 1 ? `<div class="wb-month-tag">${d.monthNum}月</div>` : '';
      html += `<th class="${cls.join(' ')}" data-header-date="${d.dateStr}" title="クリックで ${d.dateStr} の空き人員・車両を確認">
        ${monthTag}
        <div class="wb-day-num">${d.day}</div>
        <div class="wb-day-dow">(${d.dowLabel})</div>
      </th>`;
    }
    html += '</tr></thead><tbody>';

    if (visibleProjects.length === 0) {
      html += `<tr>
        <td class="col-sticky" style="padding:24px;color:#64748b;">
          この期間に該当する現場がありません。<br>「＋ 新規現場登録」または「📱 スマホ入力」から追加してください。
        </td>
        <td colspan="${days.length}" style="background:#f8fafc;"></td>
      </tr>`;
    } else {
      for (const prj of visibleProjects) {
        html += `<tr data-prj-id="${prj.id}">`;
        html += `<td class="col-sticky wb-project-cell" data-edit-prj="${prj.id}">
          <div class="wb-prj-top">
            <span class="wb-prj-client" title="${escapeHtml(prj.client)}">${escapeHtml(prj.client)}</span>
            <span class="status-badge status-${escapeHtml(prj.status)}">${escapeHtml(prj.status)}</span>
          </div>
          <div class="wb-prj-site">${escapeHtml(prj.siteName)}</div>
          <div class="wb-prj-work">${escapeHtml(prj.workName)}</div>
          <div class="wb-prj-meta">
            <span>担当: <strong>${escapeHtml(prj.pic || '-')}</strong></span>
            <span>必要: <strong>${Number(prj.headcount) || 0}名</strong></span>
            <span>${prj.startDate.slice(5).replace('-', '/')}〜${prj.endDate.slice(5).replace('-', '/')}</span>
          </div>
        </td>`;

        const prjAssign = state.assignments[prj.id] || {};
        for (const d of days) {
          const inPeriod = d.dateStr >= prj.startDate && d.dateStr <= prj.endDate;
          const cellCls = ['wb-cell'];
          if (d.isSat) cellCls.push('sat');
          if (d.isSun) cellCls.push('sun');
          if (d.isToday) cellCls.push('today');
          if (d.isMonthBoundary) cellCls.push('month-boundary');
          if (inPeriod) {
            cellCls.push('in-period', `status-${prj.status}`);
          }

          const resIds = Array.isArray(prjAssign[d.dateStr]) ? prjAssign[d.dateStr] : [];
          const resList = resIds.map(getResourceById).filter(Boolean);
          const peopleCount = resList.filter(isPersonResource).length;
          const need = Number(prj.headcount) || 0;

          let headHtml = '';
          if (inPeriod || resList.length > 0) {
            let hcCls = 'hc-short';
            if (peopleCount >= need && need > 0) hcCls = peopleCount > need ? 'hc-over' : 'hc-ok';
            const hcText = need > 0 ? `${peopleCount}/${need}名` : `${peopleCount}名`;
            headHtml = `<div class="cell-head-bar">
              <span class="hc-badge ${hcCls}" title="配置人員 / 必要人員">${hcText}</span>
            </div>`;
          }

          const chipsHtml = resList
            .map((res) => {
              const isConflict = !!(conflictMap[d.dateStr] && conflictMap[d.dateStr][res.id]);
              const icon = res.type === 'vehicle' ? '🚐' : '👤';
              return `<div class="placed-magnet type-${res.type}${isConflict ? ' is-conflict' : ''}"
                draggable="true"
                data-remove-res="${res.id}" data-prj-id="${prj.id}" data-date="${d.dateStr}"
                title="${isConflict ? '⚠️ ダブルブッキング中！ ' : ''}${escapeHtml(res.fullName || res.name)}（別セルへドラッグで移動 ／ クリックで外す）">
                <span>${isConflict ? '⚠️' : icon}${escapeHtml(res.name)}</span>
                <span class="rm-x">×</span>
              </div>`;
            })
            .join('');

          html += `<td class="${cellCls.join(' ')}" data-cell-prj="${prj.id}" data-cell-date="${d.dateStr}">
            ${headHtml}
            <div class="cell-magnets">${chipsHtml}</div>
          </td>`;
        }
        html += '</tr>';
      }
    }

    html += '</tbody>';
    table.innerHTML = html;

    // 盤面上の磁石札のドラッグ開始（別セルへの付け替え移動）
    table.querySelectorAll('.placed-magnet').forEach((chip) => {
      chip.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        chip.classList.add('dragging');
        const payload = {
          mode: 'move',
          resId: chip.dataset.removeRes,
          fromPrjId: chip.dataset.prjId,
          fromDate: chip.dataset.date,
        };
        e.dataTransfer.setData('text/plain', JSON.stringify(payload));
        e.dataTransfer.effectAllowed = 'move';
      });
      chip.addEventListener('dragend', () => {
        chip.classList.remove('dragging');
      });
    });

    // セルへのドラッグ＆ドロップイベント付与
    table.querySelectorAll('.wb-cell').forEach((cell) => {
      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        cell.classList.add('drag-over');
      });
      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drag-over');
      });
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        const raw = e.dataTransfer.getData('text/plain');
        if (!raw) return;

        let payload = null;
        try {
          payload = JSON.parse(raw);
        } catch (_) {
          payload = { mode: 'copy', resId: raw };
        }

        if (payload.mode === 'move') {
          moveAssignment(
            payload.fromPrjId,
            payload.fromDate,
            cell.dataset.cellPrj,
            cell.dataset.cellDate,
            payload.resId
          );
        } else if (payload.resId) {
          addAssignment(cell.dataset.cellPrj, cell.dataset.cellDate, payload.resId);
        }
      });
    });
  }

  function moveAssignment(fromPrjId, fromDate, toPrjId, toDate, resId) {
    if (fromPrjId === toPrjId && fromDate === toDate) return;

    // 移動先に既にある場合は重複配置せず移動元のみ外す
    if (!state.assignments[toPrjId]) state.assignments[toPrjId] = {};
    if (!Array.isArray(state.assignments[toPrjId][toDate])) {
      state.assignments[toPrjId][toDate] = [];
    }
    const targetList = state.assignments[toPrjId][toDate];
    if (!targetList.includes(resId)) {
      targetList.push(resId);
    }

    // 移動元から削除
    if (state.assignments[fromPrjId] && Array.isArray(state.assignments[fromPrjId][fromDate])) {
      state.assignments[fromPrjId][fromDate] = state.assignments[fromPrjId][fromDate].filter((id) => id !== resId);
      if (state.assignments[fromPrjId][fromDate].length === 0) {
        delete state.assignments[fromPrjId][fromDate];
      }
    }

    saveLocalData();
    renderAll();

    const { conflictMap } = analyzeConflicts(getBoardDays());
    const res = getResourceById(resId);
    if (conflictMap[toDate] && conflictMap[toDate][resId]) {
      showToast(`⚠️ ダブルブッキング警告：${res ? res.name : ''} が ${toDate.slice(5)} に他現場と重複しています`, 'error');
    } else if (res) {
      showToast(`${res.name} を ${toDate.slice(5).replace('-', '/')} へ移動しました`, 'success');
    }
  }

  function addAssignment(projectId, dateStr, resId) {
    if (!state.assignments[projectId]) state.assignments[projectId] = {};
    if (!Array.isArray(state.assignments[projectId][dateStr])) {
      state.assignments[projectId][dateStr] = [];
    }
    const list = state.assignments[projectId][dateStr];
    if (list.includes(resId)) {
      showToast('すでにこの日に配置されています', 'warn');
      return;
    }
    list.push(resId);
    saveLocalData();
    renderAll();

    const { conflictMap } = analyzeConflicts(getBoardDays());
    const res = getResourceById(resId);
    if (conflictMap[dateStr] && conflictMap[dateStr][resId]) {
      showToast(`⚠️ ダブルブッキング警告：${res ? res.name : ''} が ${dateStr.slice(5)} に他現場と重複しています`, 'error');
    } else if (res) {
      showToast(`${res.name} を配置しました`, 'success');
    }
  }

  function removeAssignment(projectId, dateStr, resId) {
    if (!state.assignments[projectId] || !Array.isArray(state.assignments[projectId][dateStr])) return;
    state.assignments[projectId][dateStr] = state.assignments[projectId][dateStr].filter((id) => id !== resId);
    if (state.assignments[projectId][dateStr].length === 0) {
      delete state.assignments[projectId][dateStr];
    }
    saveLocalData();
    renderAll();
  }

  // ========== 工程データ一覧描画 ==========
  function renderProjectList() {
    const query = ($('listSearchInput').value || '').trim().toLowerCase();
    const onlyMonth = $('listOnlyCurrentMonth').checked;
    const statusFilter = $('listStatusFilter').value;
    const sortKey = $('listSortSelect').value;

    let items = state.projects.filter((p) => {
      if (onlyMonth && !isProjectInMonth(p, state.currentYear, state.currentMonth)) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (query) {
        const hay = `${p.client} ${p.siteName} ${p.workName} ${p.pic} ${p.manager} ${p.estimateNo} ${p.partners}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    items.sort((a, b) => {
      if (sortKey === 'startDate-asc') return a.startDate.localeCompare(b.startDate);
      if (sortKey === 'startDate-desc') return b.startDate.localeCompare(a.startDate);
      if (sortKey === 'amount-desc') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      if (sortKey === 'client-asc') return (a.client || '').localeCompare(b.client || '', 'ja');
      return 0;
    });

    const tbody = $('projectListBody');
    if (items.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:28px;color:#64748b;">該当する工程データがありません</td></tr>';
      $('listFootHeadcount').textContent = '0名';
      $('listFootAmount').textContent = '¥0';
      return;
    }

    let sumHeadcount = 0;
    let sumAmount = 0;

    tbody.innerHTML = items
      .map((p) => {
        sumHeadcount += Number(p.headcount) || 0;
        sumAmount += Number(p.amount) || 0;
        return `<tr>
          <td><span class="status-badge status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
          <td>
            <div style="font-size:11px;color:#64748b;font-weight:600;">${escapeHtml(p.client)}</div>
            <div style="font-weight:700;">${escapeHtml(p.siteName)}</div>
          </td>
          <td>${escapeHtml(p.workName)}</td>
          <td>
            <div>担当: ${escapeHtml(p.pic || '-')}</div>
            <div style="font-size:11px;color:#64748b;">責任: ${escapeHtml(p.manager || '-')}</div>
          </td>
          <td class="num"><strong>${Number(p.headcount) || 0}名</strong></td>
          <td style="white-space:nowrap;">${escapeHtml(p.startDate)}<br><span style="color:#64748b;">〜 ${escapeHtml(p.endDate)}</span></td>
          <td style="white-space:nowrap;font-family:monospace;font-size:12px;">${escapeHtml(p.estimateNo || '-')}</td>
          <td class="num">
            <input type="number" class="inline-input num-input" data-inline-amount="${p.id}"
              value="${p.amount || ''}" placeholder="金額入力" step="1000" min="0" />
          </td>
          <td>
            <input type="text" class="inline-input" data-inline-partners="${p.id}" list="partnerDatalist"
              value="${escapeHtml(p.partners || '')}" placeholder="協力業者を入力" />
          </td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn btn-outline btn-sm" data-edit-prj="${p.id}">編集</button>
          </td>
        </tr>`;
      })
      .join('');

    $('listFootHeadcount').textContent = `${sumHeadcount}名`;
    $('listFootAmount').textContent = formatYen(sumAmount);
  }

  // ========== スマホ確認カード描画 ==========
  function renderMobileCards() {
    const targetDate = $('mConfirmDate').value || formatDate(new Date());
    const container = $('mobileCardsContainer');

    const activeProjects = state.projects
      .filter((p) => p.startDate <= targetDate && p.endDate >= targetDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    if (activeProjects.length === 0) {
      container.innerHTML = `
        <div style="text-align:center;padding:30px 12px;color:#64748b;background:#fff;border-radius:10px;border:1px solid #e2e8f0;">
          ${escapeHtml(targetDate)} に予定されている現場はありません。<br>
          <small>日付を変更するか「📝 予定を送信」から登録してください。</small>
        </div>`;
      return;
    }

    container.innerHTML = activeProjects
      .map((p) => {
        const resIds = (state.assignments[p.id] && state.assignments[p.id][targetDate]) || [];
        const chips = resIds
          .map(getResourceById)
          .filter(Boolean)
          .map((res) => {
            const icon = res.type === 'vehicle' ? '🚐' : '👤';
            return `<span class="magnet-chip type-${res.type}" style="cursor:default;font-size:11px;padding:2px 7px;">${icon} ${escapeHtml(res.name)}</span>`;
          })
          .join('');

        return `<div class="m-card">
          <div class="m-card-head">
            <div>
              <div class="m-card-client">${escapeHtml(p.client)}</div>
              <div class="m-card-site">${escapeHtml(p.siteName)}</div>
            </div>
            <span class="status-badge status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span>
          </div>
          <div class="m-card-work">${escapeHtml(p.workName)}</div>
          <div class="m-card-meta">
            担当: ${escapeHtml(p.pic || '-')} ／ 責任: ${escapeHtml(p.manager || '-')} ／ 必要: ${Number(p.headcount) || 0}名<br>
            工期: ${escapeHtml(p.startDate)} 〜 ${escapeHtml(p.endDate)}
          </div>
          <div class="m-card-chips">
            ${chips || '<span style="font-size:11px;color:#94a3b8;">（ホワイトボード未配置）</span>'}
          </div>
        </div>`;
      })
      .join('');
  }

  // ========== モーダル制御 ==========
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function openProjectModal(projectId = null) {
    const isEdit = !!projectId;
    const prj = isEdit ? state.projects.find((p) => p.id === projectId) : null;
    $('modalProjectTitle').textContent = isEdit ? '現場・工程データの編集（PC管理）' : '新規現場・工程の登録';
    $('pId').value = prj ? prj.id : '';
    $('pClient').value = prj ? prj.client : '';
    $('pSiteName').value = prj ? prj.siteName : '';
    $('pWorkName').value = prj ? prj.workName : '';
    $('pPic').value = prj ? prj.pic : '';
    $('pManager').value = prj ? prj.manager : '';
    $('pHeadcount').value = prj ? prj.headcount : 2;
    $('pStatus').value = prj ? prj.status : '予定';
    const defaultDate = formatDate(new Date(state.currentYear, state.currentMonth, new Date().getDate()));
    $('pStartDate').value = prj ? prj.startDate : defaultDate;
    $('pEndDate').value = prj ? prj.endDate : defaultDate;
    $('pEstimateNo').value = prj ? prj.estimateNo : '';
    $('pAmount').value = prj && prj.amount ? prj.amount : '';
    $('pPartners').value = prj ? prj.partners || '' : '';
    $('pNotes').value = prj ? prj.notes || '' : '';
    $('btnDeleteProject').classList.toggle('hidden', !isEdit);
    openModal('modalProject');
  }

  function openAssignModal(projectId, dateStr) {
    const prj = state.projects.find((p) => p.id === projectId);
    if (!prj) return;
    state.assignModalTarget = { projectId, dateStr };

    $('modalAssignTitle').textContent = `${prj.siteName}（${dateStr.replace(/-/g, '/')}）`;
    $('modalAssignSubtitle').textContent = `${prj.client} / ${prj.workName}（必要人員：${prj.headcount}名）`;

    const currentIds = new Set((state.assignments[projectId] && state.assignments[projectId][dateStr]) || []);

    // 同日に他現場で既に使われているリソースを検出
    const busyOtherSet = new Set();
    for (const other of state.projects) {
      if (other.id === projectId) continue;
      const ids = (state.assignments[other.id] && state.assignments[other.id][dateStr]) || [];
      ids.forEach((id) => busyOtherSet.add(id));
    }

    const containers = {
      staff: $('assignCheckStaff'),
      partner: $('assignCheckPartner'),
      vehicle: $('assignCheckVehicle'),
    };
    Object.values(containers).forEach((el) => (el.innerHTML = ''));

    for (const res of state.resources) {
      const wrap = containers[res.type];
      if (!wrap) continue;
      const checked = currentIds.has(res.id);
      const isBusy = busyOtherSet.has(res.id);
      const label = document.createElement('label');
      label.className = `assign-toggle type-${res.type}${checked ? ' checked' : ''}${isBusy ? ' busy-other' : ''}`;
      const icon = res.type === 'vehicle' ? '🚐' : '👤';
      label.innerHTML = `
        <input type="checkbox" value="${res.id}" ${checked ? 'checked' : ''} />
        <span>${icon} ${escapeHtml(res.name)}</span>
        ${isBusy ? '<span class="busy-tag">他現場</span>' : ''}
      `;
      const cb = label.querySelector('input');
      cb.addEventListener('change', () => {
        label.classList.toggle('checked', cb.checked);
        updateAssignModalCounter();
      });
      wrap.appendChild(label);
    }

    updateAssignModalCounter();
    openModal('modalAssign');
  }

  function getSelectedAssignIdsInModal() {
    return Array.from(document.querySelectorAll('#modalAssign input[type="checkbox"]:checked')).map(
      (cb) => cb.value
    );
  }

  function updateAssignModalCounter() {
    const ids = getSelectedAssignIdsInModal();
    const list = ids.map(getResourceById).filter(Boolean);
    const people = list.filter(isPersonResource).length;
    const cars = list.filter((r) => r.type === 'vehicle').length;
    $('assignCounterText').textContent = `選択中：人員 ${people}名 / 車両 ${cars}台`;
  }

  function renderResourceMasterModal() {
    const listEl = $('resourceMasterList');
    const typeLabels = {
      staff: { text: '自社社員', cls: 'staff-label' },
      partner: { text: '協力スタッフ', cls: 'partner-label' },
      vehicle: { text: '車両', cls: 'vehicle-label' },
    };
    listEl.innerHTML = state.resources
      .map((r) => {
        const t = typeLabels[r.type] || typeLabels.staff;
        return `<div class="res-row">
          <div class="res-row-left">
            <span class="magnet-group-label ${t.cls}">${t.text}</span>
            <strong>${escapeHtml(r.name)}</strong>
            <span class="res-role">${escapeHtml(r.role || '')}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-delete-res="${r.id}">削除</button>
        </div>`;
      })
      .join('');
  }

  // ========== トースト通知 ==========
  function showToast(message, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    $('toastContainer').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  // ========== イベント登録 ==========
  function bindEvents() {
    // モード切替（PC ⇔ スマホ）
    $('btnModePC').addEventListener('click', () => {
      state.viewMode = 'pc';
      applyViewMode();
    });
    $('btnModeMobile').addEventListener('click', () => {
      state.viewMode = 'mobile';
      applyViewMode();
      renderMobileCards();
    });

    // PCサブタブ切替
    $('tabBoard').addEventListener('click', () => {
      state.pcSubTab = 'board';
      applyViewMode();
    });
    $('tabList').addEventListener('click', () => {
      state.pcSubTab = 'list';
      applyViewMode();
      renderProjectList();
    });

    // 月移動
    $('btnPrevMonth').addEventListener('click', () => {
      state.currentMonth--;
      if (state.currentMonth < 0) {
        state.currentMonth = 11;
        state.currentYear--;
      }
      renderAll();
    });
    $('btnNextMonth').addEventListener('click', () => {
      state.currentMonth++;
      if (state.currentMonth > 11) {
        state.currentMonth = 0;
        state.currentYear++;
      }
      renderAll();
    });
    $('btnThisMonth').addEventListener('click', () => {
      const now = new Date();
      state.currentYear = now.getFullYear();
      state.currentMonth = now.getMonth();
      renderAll();
    });

    // ボード絞り込み & 表示期間（1ヶ月 / 月またぎ） & 空き確認日 & スタンプ解除
    $('boardStatusFilter').addEventListener('change', (e) => {
      state.boardStatusFilter = e.target.value;
      renderWhiteboard();
    });
    $('btnSpan1M').addEventListener('click', () => {
      state.boardSpan = '1m';
      renderAll();
    });
    $('btnSpanCross').addEventListener('click', () => {
      state.boardSpan = 'cross';
      renderAll();
    });
    $('availDateInput').addEventListener('change', (e) => {
      if (e.target.value) {
        state.availDate = e.target.value;
        renderPalette();
        renderWhiteboard();
      }
    });
    $('chkOnlyAvailable').addEventListener('change', (e) => {
      state.onlyAvailable = e.target.checked;
      renderPalette();
    });
    $('btnCancelStamp').addEventListener('click', () => {
      state.stampResourceId = null;
      renderPalette();
    });

    // ホワイトボード上のクリック委譲
    $('whiteboardTable').addEventListener('click', (e) => {
      // 0. 日付ヘッダークリック → 空き確認日をその日に切替
      const thEl = e.target.closest('[data-header-date]');
      if (thEl) {
        state.availDate = thEl.dataset.headerDate;
        renderPalette();
        renderWhiteboard();
        showToast(`${state.availDate.slice(5).replace('-', '/')} の空き人員・車両を表示中`, 'success');
        return;
      }
      // 1. 磁石札の削除クリック
      const rmEl = e.target.closest('[data-remove-res]');
      if (rmEl) {
        e.stopPropagation();
        removeAssignment(rmEl.dataset.prjId, rmEl.dataset.date, rmEl.dataset.removeRes);
        return;
      }
      // 2. 左列の案件編集クリック
      const editEl = e.target.closest('[data-edit-prj]');
      if (editEl) {
        openProjectModal(editEl.dataset.editPrj);
        return;
      }
      // 3. 日付セルクリック
      const cellEl = e.target.closest('.wb-cell');
      if (cellEl) {
        if (state.stampResourceId) {
          addAssignment(cellEl.dataset.cellPrj, cellEl.dataset.cellDate, state.stampResourceId);
        } else {
          openAssignModal(cellEl.dataset.cellPrj, cellEl.dataset.cellDate);
        }
      }
    });

    // ダブルブッキングバナー・KPIクリックで該当セルへジャンプ
    function jumpToCell(prjId, dateStr) {
      state.pcSubTab = 'board';
      applyViewMode();
      const cell = document.querySelector(`.wb-cell[data-cell-prj="${prjId}"][data-cell-date="${dateStr}"]`);
      if (cell) {
        cell.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        cell.classList.remove('flash-highlight');
        void cell.offsetWidth;
        cell.classList.add('flash-highlight');
      }
    }

    $('conflictBannerList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-date]');
      if (!btn) return;
      jumpToCell(btn.dataset.jumpPrj, btn.dataset.jumpDate);
    });

    $('kpiConflictCard').addEventListener('click', () => {
      const { conflictList } = analyzeConflicts(getBoardDays());
      if (conflictList.length > 0) {
        jumpToCell(conflictList[0].projects[0].id, conflictList[0].dateStr);
      } else {
        showToast('表示期間にダブルブッキングはありません', 'success');
      }
    });

    // 一覧テーブルのフィルタ・ソート
    ['listSearchInput', 'listOnlyCurrentMonth', 'listStatusFilter', 'listSortSelect'].forEach((id) => {
      $(id).addEventListener('input', renderProjectList);
      $(id).addEventListener('change', renderProjectList);
    });

    // 一覧テーブルのインライン編集 & 編集ボタン
    $('projectListBody').addEventListener('change', (e) => {
      const amtInput = e.target.closest('[data-inline-amount]');
      if (amtInput) {
        const prj = state.projects.find((p) => p.id === amtInput.dataset.inlineAmount);
        if (prj) {
          prj.amount = Number(amtInput.value) || 0;
          prj.updatedAt = new Date().toISOString();
          saveLocalData();
          renderKPIsAndConflicts();
          renderProjectList();
          showToast('受注金額を更新しました', 'success');
        }
        return;
      }
      const ptInput = e.target.closest('[data-inline-partners]');
      if (ptInput) {
        const prj = state.projects.find((p) => p.id === ptInput.dataset.inlinePartners);
        if (prj) {
          prj.partners = ptInput.value.trim();
          prj.updatedAt = new Date().toISOString();
          saveLocalData();
          renderDatalists();
          showToast('協力業者を更新しました', 'success');
        }
      }
    });

    $('projectListBody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-prj]');
      if (editBtn) {
        openProjectModal(editBtn.dataset.editPrj);
      }
    });

    // PC新規登録ボタン
    $('btnAddProjectPC').addEventListener('click', () => openProjectModal(null));

    // PC案件モーダル保存
    $('pcProjectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const start = $('pStartDate').value;
      const end = $('pEndDate').value;
      if (end < start) {
        showToast('終了日は開始日以降を指定してください', 'warn');
        return;
      }
      const id = $('pId').value;
      const payload = {
        id: id || `prj-${Date.now()}`,
        client: $('pClient').value.trim(),
        siteName: $('pSiteName').value.trim(),
        workName: $('pWorkName').value.trim(),
        pic: $('pPic').value.trim(),
        manager: $('pManager').value.trim(),
        headcount: Math.max(1, Number($('pHeadcount').value) || 1),
        startDate: start,
        endDate: end,
        estimateNo: $('pEstimateNo').value.trim(),
        status: $('pStatus').value,
        amount: Number($('pAmount').value) || 0,
        partners: $('pPartners').value.trim(),
        notes: $('pNotes').value.trim(),
        updatedAt: new Date().toISOString(),
      };

      if (id) {
        const idx = state.projects.findIndex((p) => p.id === id);
        if (idx >= 0) state.projects[idx] = payload;
        showToast('現場データを更新しました', 'success');
      } else {
        state.projects.push(payload);
        // 登録した開始日の月へ移動
        const [yy, mm] = start.split('-').map(Number);
        state.currentYear = yy;
        state.currentMonth = mm - 1;
        showToast('新規現場を登録しました', 'success');
      }

      saveLocalData();
      closeModal('modalProject');
      renderAll();
    });

    // 案件削除
    $('btnDeleteProject').addEventListener('click', () => {
      const id = $('pId').value;
      if (!id) return;
      if (!confirm('この現場データと配置済みの磁石札を削除しますか？')) return;
      state.projects = state.projects.filter((p) => p.id !== id);
      delete state.assignments[id];
      saveLocalData();
      closeModal('modalProject');
      renderAll();
      showToast('現場データを削除しました', 'warn');
    });

    // 一括配置モーダル保存
    $('btnSaveAssign').addEventListener('click', () => {
      if (!state.assignModalTarget) return;
      const { projectId, dateStr } = state.assignModalTarget;
      const selected = getSelectedAssignIdsInModal();
      if (!state.assignments[projectId]) state.assignments[projectId] = {};
      if (selected.length === 0) {
        delete state.assignments[projectId][dateStr];
      } else {
        state.assignments[projectId][dateStr] = selected;
      }
      saveLocalData();
      closeModal('modalAssign');
      renderAll();
      showToast('配置を保存しました', 'success');
    });

    // 工期全日 / 平日のみへ一括適用
    function applyAssignToPeriod(weekdaysOnly) {
      if (!state.assignModalTarget) return;
      const { projectId } = state.assignModalTarget;
      const prj = state.projects.find((p) => p.id === projectId);
      if (!prj) return;
      const selected = getSelectedAssignIdsInModal();
      const dates = generateDatesBetween(prj.startDate, prj.endDate, weekdaysOnly);
      if (!state.assignments[projectId]) state.assignments[projectId] = {};
      dates.forEach((d) => {
        if (selected.length === 0) {
          delete state.assignments[projectId][d];
        } else {
          state.assignments[projectId][d] = [...selected];
        }
      });
      saveLocalData();
      closeModal('modalAssign');
      renderAll();
      showToast(`${dates.length}日分に配置を一括適用しました`, 'success');
    }

    $('btnCopyToAllPeriod').addEventListener('click', () => applyAssignToPeriod(false));
    $('btnCopyToWeekdays').addEventListener('click', () => applyAssignToPeriod(true));
    $('btnClearCellAssign').addEventListener('click', () => {
      document.querySelectorAll('#modalAssign input[type="checkbox"]').forEach((cb) => {
        cb.checked = false;
        cb.closest('label').classList.remove('checked');
      });
      updateAssignModalCounter();
    });

    // 磁石札マスタ管理
    $('btnManageResources').addEventListener('click', () => {
      renderResourceMasterModal();
      openModal('modalResources');
    });

    $('resourceAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const type = $('resType').value;
      const name = $('resName').value.trim();
      const role = $('resRole').value.trim();
      if (!name) return;
      state.resources.push({
        id: `${type.slice(0, 2)}-${Date.now()}`,
        type,
        name,
        fullName: name,
        role,
      });
      $('resName').value = '';
      $('resRole').value = '';
      saveLocalData();
      renderResourceMasterModal();
      renderAll();
      showToast(`磁石札「${name}」を追加しました`, 'success');
    });

    $('resourceMasterList').addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-delete-res]');
      if (!delBtn) return;
      const resId = delBtn.dataset.deleteRes;
      state.resources = state.resources.filter((r) => r.id !== resId);
      // 配置からも除去
      for (const prjId of Object.keys(state.assignments)) {
        for (const dt of Object.keys(state.assignments[prjId])) {
          state.assignments[prjId][dt] = state.assignments[prjId][dt].filter((id) => id !== resId);
        }
      }
      saveLocalData();
      renderResourceMasterModal();
      renderAll();
    });

    // スマホビュー：タブ切替・ステッパー・フォーム送信
    document.querySelectorAll('.phone-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.mtab;
        document.querySelectorAll('.phone-tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('mPanelForm').classList.toggle('active', target === 'form');
        $('mPanelToday').classList.toggle('active', target === 'today');
        if (target === 'today') renderMobileCards();
      });
    });

    document.querySelectorAll('.stepper-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = $('mHeadcount');
        const next = Math.min(50, Math.max(1, (Number(input.value) || 1) + Number(btn.dataset.step)));
        input.value = String(next);
      });
    });

    $('mStartDate').addEventListener('change', () => {
      if ($('mEndDate').value < $('mStartDate').value) {
        $('mEndDate').value = $('mStartDate').value;
      }
    });

    $('mConfirmDate').addEventListener('change', renderMobileCards);

    $('mobileProjectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const start = $('mStartDate').value;
      const end = $('mEndDate').value;
      if (end < start) {
        showToast('終了日は開始日以降を選択してください', 'warn');
        return;
      }
      const newProject = {
        id: `prj-${Date.now()}`,
        client: $('mClient').value.trim(),
        siteName: $('mSiteName').value.trim(),
        workName: $('mWorkName').value.trim(),
        pic: $('mPic').value.trim(),
        manager: $('mManager').value.trim(),
        headcount: Math.max(1, Number($('mHeadcount').value) || 1),
        startDate: start,
        endDate: end,
        estimateNo: $('mEstimateNo').value.trim(),
        status: $('mStatus').value,
        amount: 0,
        partners: '',
        notes: $('mNotes').value.trim(),
        updatedAt: new Date().toISOString(),
      };
      state.projects.push(newProject);
      const [yy, mm] = start.split('-').map(Number);
      state.currentYear = yy;
      state.currentMonth = mm - 1;
      saveLocalData();
      renderAll();

      // フォームリセット
      $('mobileProjectForm').reset();
      $('mHeadcount').value = '2';
      $('mStartDate').value = start;
      $('mEndDate').value = end;
      $('mConfirmDate').value = start;

      showToast('📤 会社PCのホワイトボードへ送信しました！', 'success');
    });

    // Excelエクスポート
    $('btnExportExcel').addEventListener('click', async () => {
      try {
        await window.ExcelExporter.exportWorkbook({
          year: state.currentYear,
          month: state.currentMonth,
          projects: state.projects,
          assignments: state.assignments,
          resources: state.resources,
        });
        showToast('Excelファイル（2シート入り .xlsx）をダウンロードしました', 'success');
      } catch (err) {
        console.error(err);
        showToast(`Excel出力エラー: ${err.message}`, 'error');
      }
    });

    // GAS設定モーダル
    $('btnOpenGasModal').addEventListener('click', () => {
      $('gasUrlInput').value = state.gasSettings.url;
      $('gasTokenInput').value = state.gasSettings.token;
      $('gasTestResult').classList.add('hidden');
      openModal('modalGas');
    });

    $('btnGasTest').addEventListener('click', async () => {
      const url = $('gasUrlInput').value.trim();
      const token = $('gasTokenInput').value.trim();
      const resBox = $('gasTestResult');
      if (!url) {
        resBox.className = 'gas-test-result err';
        resBox.textContent = 'GASウェブアプリURLを入力してください。';
        return;
      }
      resBox.className = 'gas-test-result';
      resBox.textContent = '接続テスト中...';
      try {
        const sep = url.includes('?') ? '&' : '?';
        const res = await fetch(`${url}${sep}action=ping&token=${encodeURIComponent(token)}`);
        const json = await res.json();
        if (json.ok) {
          resBox.className = 'gas-test-result ok';
          resBox.textContent = `✅ 接続成功！（スプレッドシート：${json.spreadsheetName || '連携OK'}）`;
        } else {
          throw new Error(json.error || '認証または応答エラー');
        }
      } catch (err) {
        resBox.className = 'gas-test-result err';
        resBox.textContent = `❌ 接続失敗：${err.message}`;
      }
    });

    $('btnGasSave').addEventListener('click', async () => {
      state.gasSettings.url = $('gasUrlInput').value.trim();
      state.gasSettings.token = $('gasTokenInput').value.trim();
      saveSettings();
      closeModal('modalGas');
      if (state.gasSettings.url) {
        await pullFromGas(false);
      } else {
        showToast('デモモードに切り替えました', 'success');
      }
    });

    $('btnGasDisconnect').addEventListener('click', () => {
      state.gasSettings.url = '';
      state.gasSettings.token = '';
      saveSettings();
      closeModal('modalGas');
      showToast('デモモード（ブラウザ保存）に戻しました', 'success');
    });

    $('btnSyncNow').addEventListener('click', () => pullFromGas(false));

    // デモデータリセット
    $('btnResetDemo').addEventListener('click', () => {
      if (!confirm('表示中のデータを架空サンプルの初期状態にリセットしますか？')) return;
      const demo = createDemoData();
      state.projects = demo.projects;
      state.assignments = demo.assignments;
      state.resources = demo.resources;
      const now = new Date();
      state.currentYear = now.getFullYear();
      state.currentMonth = now.getMonth();
      saveLocalData();
      renderAll();
      showToast('デモデータを初期状態にリセットしました', 'success');
    });

    // モーダル閉じるボタン・背景クリック
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
