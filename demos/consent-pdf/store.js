/**
 * 電子同意書PDF自動送付システム - データストア & GAS API クライアント
 *
 * GAS_API_URL が未設定（または ?demo=1 指定時）は localStorage を用いた
 * デモモードで動作し、管理画面で発行したキーをそのまま署名画面で開けます。
 */
(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    AGREEMENTS: "e_consent_demo_agreements_v1",
    TEMPLATES: "e_consent_demo_templates_v1",
    ADMIN_TOKEN: "e_consent_admin_token_v1"
  };

  const DEFAULT_TEMPLATES = [
    {
      id: "tpl-web-standard",
      name: "Webサイト制作 標準同意書",
      body: [
        "第1条（業務内容および範囲）",
        "制作者（乙）は、発注者（甲）からの依頼に基づき、表記の案件名・金額・納期に従ってWeb制作業務を遂行します。仕様書または事前のヒアリングに含まれない大幅な構成変更・ページ追加については、別途お見積りのうえ合意するものとします。",
        "",
        "第2条（お支払い条件）",
        "報酬金額は表記のとおりとし、納品検収後14日以内（または別途定めた期日）に指定口座または決済プラットフォーム経由でお支払いいただきます。振込手数料は甲の負担とします。",
        "",
        "第3条（修正対応・検収）",
        "デザインおよび実装の修正は、事前合意の範囲内で最大2回まで無償対応します。納品のご連絡から7営業日以内に特段のご連絡がない場合、検収完了とみなします。",
        "",
        "第4条（著作権・ポートフォリオ掲載）",
        "納品物の著作権は、報酬全額のお支払い完了をもって甲に移転します（汎用的なライブラリ・テンプレート構造を除く）。乙は、甲の事前承諾または特段の申し出がない限り、制作実績としてポートフォリオ等へ掲載できるものとします。",
        "",
        "第5条（キャンセル・中断）",
        "制作着手後のキャンセルについては、進行度合いに応じた実費相当額をご精算いただきます。また、素材提供の遅延等により納期に影響が生じた場合は、双方協議のうえ納期を再調整します。",
        "",
        "第6条（個人情報の取り扱い）",
        "本同意書により取得した氏名・メールアドレス・署名情報は、本案件の契約確認・控えPDFの送付および必要な業務連絡のみに使用し、適切に管理します。"
      ].join("\n")
    },
    {
      id: "tpl-lp-quick",
      name: "LP制作・単発修正 申込同意書",
      body: [
        "第1条（申込内容）",
        "発注者（甲）は、表記のランディングページ制作またはWebサイト修正業務について、記載の金額および納期予定に同意のうえ制作者（乙）へ発注します。",
        "",
        "第2条（素材のご提供）",
        "掲載するテキスト原稿・ロゴ・写真素材等は甲よりご提供いただきます。素材のご提出が遅れた場合、納期も相応に延長されるものとします。",
        "",
        "第3条（修正・追加対応）",
        "初稿提出後のテキスト差し替えや軽微なレイアウト調整は2回まで料金に含みます。構成の大幅変更や公開後の機能追加は別途お見積りとなります。",
        "",
        "第4条（免責事項）",
        "公開後の成果（売上・問い合わせ数等）を保証するものではありません。また、納品後に甲または第三者がソースコードを改変したことによる不具合については対応外となります。"
      ].join("\n")
    },
    {
      id: "tpl-maintenance",
      name: "Webサイト保守・運用サポート同意書",
      body: [
        "第1条（サポート範囲）",
        "制作者（乙）は、対象Webサイトのテキスト・画像差し替え、定期バックアップ、表示崩れの軽微な修正および運用相談を月額保守の範囲内で対応します。",
        "",
        "第2条（契約期間および解約）",
        "契約は1ヶ月単位の自動更新とし、解約をご希望の場合は更新日の10日前までにメールまたはチャットにてご連絡いただくものとします。",
        "",
        "第3条（緊急障害時の対応）",
        "サーバー障害や外部サービス仕様変更に伴う復旧作業については、誠意をもって調査・対応を行いますが、外部起因による損害の賠償責任は負いかねます。"
      ].join("\n")
    }
  ];

  function createInitialDemoAgreements() {
    const today = formatDateYMD(new Date());
    return [
      {
        key: "DEMO-WEB-001",
        projectName: "コーポレートサイト新規制作（5ページ構成・スマホ対応）",
        clientName: "株式会社サンプルデザイン 御中",
        creatorName: (global.APP_CONFIG && global.APP_CONFIG.DEFAULT_CREATOR_NAME) || "ゆーと",
        amount: "165,000円（税込）",
        dueDate: "2027-01-31",
        createdAt: today,
        status: "pending",
        terms: DEFAULT_TEMPLATES[0].body,
        signedAt: "",
        signerName: "",
        signerEmail: "",
        signatureData: "",
        pdfUrl: ""
      },
      {
        key: "DEMO-LP-002",
        projectName: "新サービス紹介ランディングページ制作（レスポンシブ＋フォーム実装）",
        clientName: "山田 太郎 様",
        creatorName: (global.APP_CONFIG && global.APP_CONFIG.DEFAULT_CREATOR_NAME) || "ゆーと",
        amount: "88,000円（税込）",
        dueDate: "2027-01-20",
        createdAt: today,
        status: "pending",
        terms: DEFAULT_TEMPLATES[1].body,
        signedAt: "",
        signerName: "",
        signerEmail: "",
        signatureData: "",
        pdfUrl: ""
      },
      {
        key: "DEMO-SIGNED-003",
        projectName: "店舗公式サイト 保守・更新サポート（署名済みサンプル）",
        clientName: "カフェ・モロ 佐藤 花子 様",
        creatorName: (global.APP_CONFIG && global.APP_CONFIG.DEFAULT_CREATOR_NAME) || "ゆーと",
        amount: "月額 11,000円（税込）",
        dueDate: "毎月月末締め",
        createdAt: today,
        status: "signed",
        terms: DEFAULT_TEMPLATES[2].body,
        signedAt: today + " 10:30:00",
        signerName: "佐藤 花子",
        signerEmail: "hanako@example.com",
        signatureData: "",
        pdfUrl: ""
      }
    ];
  }

  function formatDateYMD(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDateTimeJP(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${y}/${m}/${day} ${hh}:${mm}:${ss}`;
  }

  function isDemoMode() {
    const params = new URLSearchParams(global.location.search);
    if (params.get("demo") === "1") return true;
    const url = global.APP_CONFIG && global.APP_CONFIG.GAS_API_URL;
    return !url || !String(url).trim();
  }

  function getGasUrl() {
    return (global.APP_CONFIG && String(global.APP_CONFIG.GAS_API_URL || "").trim()) || "";
  }

  function getSavedAdminToken() {
    try {
      return localStorage.getItem(STORAGE_KEYS.ADMIN_TOKEN) || "";
    } catch (_) {
      return "";
    }
  }

  function setSavedAdminToken(token) {
    try {
      localStorage.setItem(STORAGE_KEYS.ADMIN_TOKEN, token || "");
    } catch (_) {
      // ignore
    }
  }

  function loadDemoAgreements() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.AGREEMENTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {
      // fallback
    }
    const initial = createInitialDemoAgreements();
    saveDemoAgreements(initial);
    return initial;
  }

  function saveDemoAgreements(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.AGREEMENTS, JSON.stringify(list));
    } catch (_) {
      // ignore quota errors
    }
  }

  function loadDemoTemplates() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TEMPLATES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {
      // fallback
    }
    saveDemoTemplates(DEFAULT_TEMPLATES);
    return DEFAULT_TEMPLATES.slice();
  }

  function saveDemoTemplates(list) {
    try {
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(list));
    } catch (_) {
      // ignore
    }
  }

  function resetDemoData() {
    const initialAgreements = createInitialDemoAgreements();
    saveDemoAgreements(initialAgreements);
    saveDemoTemplates(DEFAULT_TEMPLATES);
    return initialAgreements;
  }

  function generateKey() {
    const prefix = (global.APP_CONFIG && global.APP_CONFIG.KEY_PREFIX) || "AG";
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `${prefix}-${ym}-${rand}`;
  }

  async function gasGet(paramsObj) {
    const url = new URL(getGasUrl());
    Object.keys(paramsObj).forEach((k) => {
      if (paramsObj[k] !== undefined && paramsObj[k] !== null) {
        url.searchParams.set(k, String(paramsObj[k]));
      }
    });
    const res = await fetch(url.toString(), { method: "GET" });
    if (!res.ok) {
      throw new Error(`サーバー通信エラー (HTTP ${res.status})`);
    }
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || "GASリクエストでエラーが発生しました。");
    }
    return data;
  }

  async function gasPost(payload) {
    // GASのCORSプリフライトを回避するため text/plain でJSON文字列を送る
    const res = await fetch(getGasUrl(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      throw new Error(`サーバー通信エラー (HTTP ${res.status})`);
    }
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || "送信処理でエラーが発生しました。");
    }
    return data;
  }

  // ---------- 公開 API ----------

  async function fetchAgreementByKey(key) {
    if (isDemoMode()) {
      const list = loadDemoAgreements();
      const target = key ? list.find((a) => a.key === key) : list[0];
      if (!target) {
        throw new Error("指定された署名キーが見つかりません。URLをご確認のうえ制作者へお問い合わせください。");
      }
      return { agreement: Object.assign({}, target), mode: "demo" };
    }
    const res = await gasGet({ action: "get", key });
    return { agreement: res.agreement, mode: "gas" };
  }

  async function submitSignature(payload) {
    if (isDemoMode()) {
      const list = loadDemoAgreements();
      const idx = list.findIndex((a) => a.key === payload.key);
      if (idx === -1) {
        throw new Error("対象の同意書データが見つかりません。");
      }
      if (list[idx].status === "signed") {
        throw new Error("この同意書はすでに署名済みです（二重署名防止）。");
      }
      const signedAt = formatDateTimeJP(new Date());
      list[idx] = Object.assign({}, list[idx], {
        status: "signed",
        signedAt,
        signerName: payload.signerName,
        signerEmail: payload.signerEmail,
        signatureData: payload.signatureData
      });
      saveDemoAgreements(list);
      return {
        ok: true,
        mode: "demo",
        signedAt,
        agreement: list[idx],
        pdfUrl: ""
      };
    }
    const res = await gasPost(Object.assign({ action: "sign" }, payload));
    return Object.assign({ mode: "gas" }, res);
  }

  async function fetchAllAgreements(adminToken) {
    if (isDemoMode()) {
      return { agreements: loadDemoAgreements(), mode: "demo" };
    }
    const res = await gasGet({ action: "list", token: adminToken || getSavedAdminToken() });
    return { agreements: res.agreements || [], mode: "gas" };
  }

  async function createAgreement(item, adminToken) {
    const newRecord = {
      key: item.key || generateKey(),
      projectName: item.projectName,
      clientName: item.clientName,
      creatorName: item.creatorName,
      amount: item.amount,
      dueDate: item.dueDate,
      terms: item.terms,
      createdAt: formatDateYMD(new Date()),
      status: "pending",
      signedAt: "",
      signerName: "",
      signerEmail: "",
      signatureData: "",
      pdfUrl: ""
    };

    if (isDemoMode()) {
      const list = loadDemoAgreements();
      list.unshift(newRecord);
      saveDemoAgreements(list);
      return { agreement: newRecord, mode: "demo" };
    }
    const res = await gasPost({
      action: "create",
      token: adminToken || getSavedAdminToken(),
      agreement: newRecord
    });
    return { agreement: res.agreement || newRecord, mode: "gas" };
  }

  async function fetchTemplates(adminToken) {
    if (isDemoMode()) {
      return { templates: loadDemoTemplates(), mode: "demo" };
    }
    const res = await gasGet({ action: "templates", token: adminToken || getSavedAdminToken() });
    return { templates: res.templates || DEFAULT_TEMPLATES, mode: "gas" };
  }

  async function saveTemplate(template, adminToken) {
    if (isDemoMode()) {
      const list = loadDemoTemplates();
      const idx = list.findIndex((t) => t.id === template.id);
      if (idx >= 0) {
        list[idx] = Object.assign({}, template);
      } else {
        list.push(Object.assign({ id: "tpl-" + Date.now() }, template));
      }
      saveDemoTemplates(list);
      return { templates: list, mode: "demo" };
    }
    const res = await gasPost({
      action: "saveTemplate",
      token: adminToken || getSavedAdminToken(),
      template
    });
    return { templates: res.templates || [], mode: "gas" };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildA4ReceiptHtml(agreement) {
    const brandName = (global.APP_CONFIG && global.APP_CONFIG.BRAND_NAME) || "ゆーと Web制作";
    const brandContact = (global.APP_CONFIG && global.APP_CONFIG.BRAND_CONTACT) || "";
    const sigImg = agreement.signatureData
      ? `<img src="${agreement.signatureData}" alt="電子署名">`
      : `<span style="color:#64748b;font-size:8.5pt;">（署名データ記録済み）</span>`;

    return `
      <div class="a4-sheet" id="a4Sheet">
        <div class="a4-header">
          <div>
            <h1 class="a4-title">電子同意書（控え）</h1>
          </div>
          <div class="a4-doc-meta">
            <div>管理キー：${escapeHtml(agreement.key)}</div>
            <div>発行日：${escapeHtml(agreement.createdAt || "-")}</div>
          </div>
        </div>

        <table class="a4-summary-table">
          <tbody>
            <tr>
              <th>案件名</th>
              <td colspan="3"><strong>${escapeHtml(agreement.projectName)}</strong></td>
            </tr>
            <tr>
              <th>発注者（甲）</th>
              <td>${escapeHtml(agreement.clientName)}</td>
              <th>制作者（乙）</th>
              <td>${escapeHtml(agreement.creatorName)}</td>
            </tr>
            <tr>
              <th>ご契約金額</th>
              <td><strong>${escapeHtml(agreement.amount)}</strong></td>
              <th>納期予定</th>
              <td>${escapeHtml(agreement.dueDate)}</td>
            </tr>
          </tbody>
        </table>

        <div class="a4-section-title">合意事項・利用規約</div>
        <div class="a4-terms">${escapeHtml(agreement.terms)}</div>

        <div class="a4-section-title">電子署名・同意記録</div>
        <div class="a4-sign-box">
          <div class="a4-sign-info">
            <div><strong>同意ステータス：</strong>合意・署名済み</div>
            <div><strong>署名者氏名：</strong>${escapeHtml(agreement.signerName || "-")}</div>
            <div><strong>控え送付先メール：</strong>${escapeHtml(agreement.signerEmail || "-")}</div>
            <div><strong>署名日時：</strong>${escapeHtml(agreement.signedAt || "-")}</div>
          </div>
          <div>
            <div style="font-size:7.5pt;color:#64748b;margin-bottom:3px;">ご署名（電子サイン）</div>
            <div class="a4-sign-image-wrap">${sigImg}</div>
          </div>
        </div>

        <div class="a4-footer">
          <span>発行元：${escapeHtml(brandName)}${brandContact ? " / " + escapeHtml(brandContact) : ""}</span>
          <span>本書は電子同意システムにより発行されたA4控えです</span>
        </div>
      </div>
    `;
  }

  function buildStandalonePrintableDocument(agreement) {
    const sheetHtml = buildA4ReceiptHtml(agreement);
    return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <title>電子同意書控え_${escapeHtml(agreement.key)}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 12px; background: #e5eaf1; font-family: "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif; color: #111827; }
    .print-bar { max-width: 210mm; margin: 0 auto 12px; display: flex; justify-content: flex-end; gap: 8px; }
    .print-btn { background: #1f4e79; color: #fff; border: none; border-radius: 6px; padding: 8px 16px; font-weight: 700; cursor: pointer; }
    .a4-sheet { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; padding: 14mm 15mm; font-size: 9.5pt; line-height: 1.55; display: flex; flex-direction: column; box-shadow: 0 4px 16px rgba(0,0,0,0.12); }
    .a4-header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1f4e79; padding-bottom: 6px; margin-bottom: 10px; }
    .a4-title { margin: 0; font-size: 16pt; font-family: "Hiragino Mincho ProN", "Yu Mincho", serif; letter-spacing: 0.08em; color: #1f4e79; }
    .a4-doc-meta { text-align: right; font-size: 8pt; color: #4b5563; }
    .a4-summary-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9pt; }
    .a4-summary-table th, .a4-summary-table td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    .a4-summary-table th { background: #f1f5f9; width: 18%; font-weight: 700; color: #334155; }
    .a4-section-title { font-size: 9.5pt; font-weight: 700; color: #1f4e79; margin: 8px 0 4px; border-left: 3px solid #1f4e79; padding-left: 6px; }
    .a4-terms { border: 1px solid #cbd5e1; background: #fafbfc; padding: 8px 10px; font-size: 8.2pt; line-height: 1.5; white-space: pre-wrap; flex: 1; }
    .a4-sign-box { margin-top: 10px; border: 1px solid #94a3b8; padding: 8px 12px; display: grid; grid-template-columns: 1.2fr 1fr; gap: 12px; align-items: center; }
    .a4-sign-info { font-size: 8.5pt; line-height: 1.65; }
    .a4-sign-image-wrap { border: 1px solid #cbd5e1; height: 68px; display: flex; align-items: center; justify-content: center; background: #fff; padding: 4px; }
    .a4-sign-image-wrap img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .a4-footer { margin-top: 8px; padding-top: 5px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 7.5pt; color: #64748b; }
    @media print {
      body { background: #fff; padding: 0; }
      .print-bar { display: none; }
      .a4-sheet { width: 100%; min-height: auto; padding: 4mm 6mm; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button class="print-btn" onclick="window.print()">A4 PDFとして印刷 / 保存</button>
  </div>
  ${sheetHtml}
</body>
</html>`;
  }

  function showToast(message) {
    let toast = document.getElementById("appToast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "appToast";
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 2600);
  }

  global.ConsentStore = {
    isDemoMode,
    getGasUrl,
    getSavedAdminToken,
    setSavedAdminToken,
    loadDemoAgreements,
    resetDemoData,
    generateKey,
    formatDateYMD,
    formatDateTimeJP,
    fetchAgreementByKey,
    submitSignature,
    fetchAllAgreements,
    createAgreement,
    fetchTemplates,
    saveTemplate,
    buildA4ReceiptHtml,
    buildStandalonePrintableDocument,
    escapeHtml,
    showToast
  };
})(window);
