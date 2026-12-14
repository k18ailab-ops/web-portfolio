/**
 * 現場工程ホワイトボードDX - Excel (.xlsx) 2シート出力モジュール
 * シート1：工程データ一覧
 * シート2：月間工程表（工期帯色付け＋各日セルに配置された「人と車」を記載）
 */

window.ExcelExporter = (() => {
  'use strict';

  const DOW_LABELS = ['日', '月', '火', '水', '木', '金', '土'];

  const THIN_BORDER = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function isProjectInMonth(prj, year, month) {
    const first = `${year}-${pad2(month + 1)}-01`;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const last = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;
    return prj.startDate <= last && prj.endDate >= first;
  }

  function buildConflictMap(projects, assignments) {
    const usage = {};
    for (const prj of projects) {
      const prjAssign = assignments[prj.id];
      if (!prjAssign) continue;
      for (const [dateStr, resIds] of Object.entries(prjAssign)) {
        if (!Array.isArray(resIds)) continue;
        if (!usage[dateStr]) usage[dateStr] = {};
        for (const id of resIds) {
          if (!usage[dateStr][id]) usage[dateStr][id] = [];
          if (!usage[dateStr][id].includes(prj.id)) usage[dateStr][id].push(prj.id);
        }
      }
    }
    const conflicts = {};
    for (const [dateStr, map] of Object.entries(usage)) {
      for (const [resId, prjIds] of Object.entries(map)) {
        if (prjIds.length >= 2) {
          if (!conflicts[dateStr]) conflicts[dateStr] = new Set();
          conflicts[dateStr].add(resId);
        }
      }
    }
    return conflicts;
  }

  async function exportWorkbook({ year, month, projects, assignments, resources }) {
    if (typeof window.ExcelJS === 'undefined') {
      throw new Error('Excel生成ライブラリ(ExcelJS)の読み込みが完了していません。インターネット接続を確認してください。');
    }

    const resMap = new Map(resources.map((r) => [r.id, r]));
    const conflictMap = buildConflictMap(projects, assignments);

    const wb = new window.ExcelJS.Workbook();
    wb.creator = '現場工程ホワイトボードDX';
    wb.created = new Date();

    const monthTitle = `${year}年${month + 1}月`;

    // =========================================================
    // シート1：工程データ一覧
    // =========================================================
    const wsList = wb.addWorksheet('工程データ一覧', {
      views: [{ state: 'frozen', ySplit: 3 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });

    wsList.mergeCells('A1:N1');
    const titleCell1 = wsList.getCell('A1');
    titleCell1.value = `現場工程データ一覧（${monthTitle} 出力）`;
    titleCell1.font = { name: 'Meiryo', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    titleCell1.alignment = { vertical: 'middle', horizontal: 'left' };
    wsList.getRow(1).height = 26;

    wsList.mergeCells('A2:N2');
    const subCell1 = wsList.getCell('A2');
    subCell1.value = `出力日時：${new Date().toLocaleString('ja-JP')} ／ 全${projects.length}件`;
    subCell1.font = { name: 'Meiryo', size: 9, color: { argb: 'FF64748B' } };
    wsList.getRow(2).height = 18;

    const listHeaders = [
      { header: 'ステータス', width: 11 },
      { header: '客先', width: 22 },
      { header: '現場名', width: 26 },
      { header: '工事名', width: 28 },
      { header: '担当者', width: 14 },
      { header: '責任者', width: 14 },
      { header: '人員数', width: 9 },
      { header: '工期（開始）', width: 13 },
      { header: '工期（終了）', width: 13 },
      { header: '見積番号', width: 16 },
      { header: '受注金額（円）', width: 16 },
      { header: '協力業者', width: 24 },
      { header: '配置人員・車両（延べ一覧）', width: 30 },
      { header: '備考', width: 28 },
    ];

    wsList.columns = listHeaders.map((h) => ({ width: h.width }));

    const headerRow1 = wsList.getRow(3);
    headerRow1.height = 24;
    listHeaders.forEach((h, idx) => {
      const cell = headerRow1.getCell(idx + 1);
      cell.value = h.header;
      cell.font = { name: 'Meiryo', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    });

    const sortedProjects = [...projects].sort((a, b) => a.startDate.localeCompare(b.startDate));
    const dataStartRow = 4;

    sortedProjects.forEach((p, idx) => {
      const rowNum = dataStartRow + idx;
      const row = wsList.getRow(rowNum);
      row.height = 22;

      // この案件に配置されているユニーク人員・車両を集約
      const uniquePeople = new Set();
      const uniqueCars = new Set();
      const prjAssign = assignments[p.id] || {};
      Object.values(prjAssign).forEach((ids) => {
        if (!Array.isArray(ids)) return;
        ids.forEach((id) => {
          const r = resMap.get(id);
          if (!r) return;
          if (r.type === 'vehicle') uniqueCars.add(r.name);
          else uniquePeople.add(r.name);
        });
      });
      const assignSummaryParts = [];
      if (uniquePeople.size > 0) assignSummaryParts.push(`人: ${[...uniquePeople].join('・')}`);
      if (uniqueCars.size > 0) assignSummaryParts.push(`車: ${[...uniqueCars].join('・')}`);

      const values = [
        p.status || '予定',
        p.client || '',
        p.siteName || '',
        p.workName || '',
        p.pic || '',
        p.manager || '',
        Number(p.headcount) || 0,
        p.startDate || '',
        p.endDate || '',
        p.estimateNo || '',
        Number(p.amount) || 0,
        p.partners || '',
        assignSummaryParts.join(' / '),
        p.notes || '',
      ];

      values.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = val;
        cell.font = { name: 'Meiryo', size: 10, color: { argb: 'FF0F172A' } };
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

        if (cIdx === 0) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          const statusFill =
            val === '確定' ? 'FFDBEAFE' : val === '完了' ? 'FFE2E8F0' : 'FFFEF3C7';
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusFill } };
        } else if (cIdx === 6) {
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
          cell.numFmt = '#,##0"名"';
        } else if (cIdx === 7 || cIdx === 8) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else if (cIdx === 10) {
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
          cell.numFmt = '¥#,##0';
        }
      });
    });

    // 合計行
    const totalRowNum = dataStartRow + sortedProjects.length;
    const totalRow = wsList.getRow(totalRowNum);
    totalRow.height = 24;
    for (let c = 1; c <= 14; c++) {
      const cell = totalRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = THIN_BORDER;
      cell.font = { name: 'Meiryo', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    }
    totalRow.getCell(1).value = '合計';
    totalRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    if (sortedProjects.length > 0) {
      totalRow.getCell(7).value = { formula: `SUM(G${dataStartRow}:G${totalRowNum - 1})` };
      totalRow.getCell(7).numFmt = '#,##0"名"';
      totalRow.getCell(7).alignment = { vertical: 'middle', horizontal: 'right' };

      totalRow.getCell(11).value = { formula: `SUM(K${dataStartRow}:K${totalRowNum - 1})` };
      totalRow.getCell(11).numFmt = '¥#,##0';
      totalRow.getCell(11).alignment = { vertical: 'middle', horizontal: 'right' };
    }

    // =========================================================
    // シート2：月間工程表（ホワイトボード再現）
    // =========================================================
    const wsBoard = wb.addWorksheet('月間工程表', {
      views: [{ state: 'frozen', xSplit: 4, ySplit: 3 }],
      pageSetup: {
        paperSize: 8, // A3
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    const daysCount = new Date(year, month + 1, 0).getDate();
    const totalCols = 4 + daysCount;

    wsBoard.mergeCells(1, 1, 1, totalCols);
    const titleCell2 = wsBoard.getCell(1, 1);
    titleCell2.value = `${monthTitle} 月間現場工程表（ホワイトボード配置出力）`;
    titleCell2.font = { name: 'Meiryo', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    titleCell2.alignment = { vertical: 'middle', horizontal: 'left' };
    wsBoard.getRow(1).height = 26;

    wsBoard.mergeCells(2, 1, 2, totalCols);
    const legendCell = wsBoard.getCell(2, 1);
    legendCell.value = '凡例：青帯＝確定工期 ／ 黄帯＝予定工期 ／ 灰帯＝完了 ／ 赤塗＝ダブルブッキング注意 ／ [車]＝車両配置';
    legendCell.font = { name: 'Meiryo', size: 9, color: { argb: 'FF475569' } };
    wsBoard.getRow(2).height = 18;

    // 列幅設定
    wsBoard.getColumn(1).width = 18; // 客先
    wsBoard.getColumn(2).width = 22; // 現場名
    wsBoard.getColumn(3).width = 24; // 工事名
    wsBoard.getColumn(4).width = 12; // 担当/人員
    for (let d = 1; d <= daysCount; d++) {
      wsBoard.getColumn(4 + d).width = 11.5;
    }

    // ヘッダー行（3行目）
    const bHeaderRow = wsBoard.getRow(3);
    bHeaderRow.height = 28;
    const fixedHeaders = ['客先', '現場名', '工事名', '担当 / 人員'];
    fixedHeaders.forEach((h, i) => {
      const cell = bHeaderRow.getCell(i + 1);
      cell.value = h;
      cell.font = { name: 'Meiryo', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    });

    const dayInfos = [];
    for (let d = 1; d <= daysCount; d++) {
      const dt = new Date(year, month, d);
      const dow = dt.getDay();
      const dateStr = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      dayInfos.push({ day: d, dow, dateStr });

      const cell = bHeaderRow.getCell(4 + d);
      cell.value = `${d}\n(${DOW_LABELS[dow]})`;
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = THIN_BORDER;

      if (dow === 6) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
        cell.font = { name: 'Meiryo', size: 9, bold: true, color: { argb: 'FF1D4ED8' } };
      } else if (dow === 0) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        cell.font = { name: 'Meiryo', size: 9, bold: true, color: { argb: 'FFDC2626' } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        cell.font = { name: 'Meiryo', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      }
    }

    // 該当月の現場を描画
    const monthProjects = sortedProjects.filter((p) => isProjectInMonth(p, year, month));

    monthProjects.forEach((p, idx) => {
      const row = wsBoard.getRow(4 + idx);
      const prjAssign = assignments[p.id] || {};
      let maxLinesInRow = 2;

      // 左固定4列
      const leftVals = [
        p.client || '',
        p.siteName || '',
        p.workName || '',
        `${p.pic || '-'}\n(${Number(p.headcount) || 0}名 / ${p.status})`,
      ];
      leftVals.forEach((v, i) => {
        const cell = row.getCell(i + 1);
        cell.value = v;
        cell.font = {
          name: 'Meiryo',
          size: 9,
          bold: i === 1,
          color: { argb: 'FF0F172A' },
        };
        cell.alignment = { vertical: 'middle', horizontal: i === 3 ? 'center' : 'left', wrapText: true };
        cell.border = THIN_BORDER;
      });

      // 日付セル
      dayInfos.forEach((dInfo, dIdx) => {
        const cell = row.getCell(5 + dIdx);
        const inPeriod = dInfo.dateStr >= p.startDate && dInfo.dateStr <= p.endDate;
        const resIds = Array.isArray(prjAssign[dInfo.dateStr]) ? prjAssign[dInfo.dateStr] : [];

        let hasConflict = false;
        const lines = [];
        resIds.forEach((rid) => {
          const r = resMap.get(rid);
          if (!r) return;
          const isConf = !!(conflictMap[dInfo.dateStr] && conflictMap[dInfo.dateStr].has(rid));
          if (isConf) hasConflict = true;
          const prefix = r.type === 'vehicle' ? '[車]' : '';
          lines.push(`${isConf ? '!' : ''}${prefix}${r.name}`);
        });

        if (lines.length > maxLinesInRow) maxLinesInRow = lines.length;

        cell.value = lines.join('\n');
        cell.font = {
          name: 'Meiryo',
          size: 8.5,
          bold: hasConflict,
          color: { argb: hasConflict ? 'FF991B1B' : 'FF0F172A' },
        };
        cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
        cell.border = THIN_BORDER;

        if (hasConflict) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        } else if (inPeriod) {
          const bg =
            p.status === '確定'
              ? 'FFDBEAFE'
              : p.status === '完了'
              ? 'FFE2E8F0'
              : 'FFFEF3C7';
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        } else if (dInfo.dow === 6) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        } else if (dInfo.dow === 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFAFA' } };
        }
      });

      row.height = Math.max(38, maxLinesInRow * 14 + 10);
    });

    // ファイル生成＆ダウンロード
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const fileName = `現場工程表_${year}年${pad2(month + 1)}月.xlsx`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { exportWorkbook };
})();
