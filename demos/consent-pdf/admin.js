/**
 * 管理・キー発行画面ロジック
 * - 案件登録・署名キー発行
 * - 案件一覧・ステータスフィルタ・検索
 * - クライアント送付用URL / 案内メッセージのワンクリックコピー
 * - 規約テンプレートの編集・保存
 */
(function () {
  "use strict";

  const Store = window.ConsentStore;

  const state = {
    agreements: [],
    templates: [],
    filterStatus: "all",
    searchText: "",
    activeTemplateId: "",
    lastIssued: null
  };

  const el = {
    adminDemoBanner: document.getElementById("adminDemoBanner"),
    adminDemoResetBtn: document.getElementById("adminDemoResetBtn"),
    adminBrandTitle: document.getElementById("adminBrandTitle"),
    modeBadge: document.getElementById("modeBadge"),

    gasAuthCard: document.getElementById("gasAuthCard"),
    adminTokenInput: document.getElementById("adminTokenInput"),
    saveTokenBtn: document.getElementById("saveTokenBtn"),

    panelIssue: document.getElementById("panel-issue"),
    panelList: document.getElementById("panel-list"),
    panelTemplates: document.getElementById("panel-templates"),

    issueForm: document.getElementById("issueForm"),
    inputProjectName: document.getElementById("inputProjectName"),
    inputClientName: document.getElementById("inputClientName"),
    inputCreatorName: document.getElementById("inputCreatorName"),
    inputAmount: document.getElementById("inputAmount"),
    inputDueDate: document.getElementById("inputDueDate"),
    selectTemplate: document.getElementById("selectTemplate"),
    inputTerms: document.getElementById("inputTerms"),
    issueSubmitBtn: document.getElementById("issueSubmitBtn"),

    issuedResultBox: document.getElementById("issuedResultBox"),
    issuedKeyText: document.getElementById("issuedKeyText"),
    issuedOpenLink: document.getElementById("issuedOpenLink"),
    issuedUrlPreview: document.getElementById("issuedUrlPreview"),
    issuedMessagePreview: document.getElementById("issuedMessagePreview"),
    copyIssuedUrlBtn: document.getElementById("copyIssuedUrlBtn"),
    copyIssuedMsgBtn: document.getElementById("copyIssuedMsgBtn"),

    refreshListBtn: document.getElementById("refreshListBtn"),
    searchInput: document.getElementById("searchInput"),
    agreementsTbody: document.getElementById("agreementsTbody"),

    newTemplateBtn: document.getElementById("newTemplateBtn"),
    editTemplateSelect: document.getElementById("editTemplateSelect"),
    editTemplateName: document.getElementById("editTemplateName"),
    editTemplateBody: document.getElementById("editTemplateBody"),
    saveTemplateBtn: document.getElementById("saveTemplateBtn")
  };

  async function init() {
    if (window.APP_CONFIG) {
      if (window.APP_CONFIG.DEFAULT_CREATOR_NAME) {
        el.inputCreatorName.value = window.APP_CONFIG.DEFAULT_CREATOR_NAME;
      }
      if (window.APP_CONFIG.BRAND_NAME) {
        el.adminBrandTitle.textContent = `${window.APP_CONFIG.BRAND_NAME} 管理・キー発行`;
      }
    }

    if (Store.isDemoMode()) {
      el.adminDemoBanner.classList.remove("hidden");
      el.modeBadge.textContent = "デモモード";
      el.modeBadge.className = "status-pill status-mode-demo";
    } else {
      el.gasAuthCard.classList.remove("hidden");
      el.modeBadge.textContent = "GAS接続中";
      el.modeBadge.className = "status-pill status-mode-gas";
      el.adminTokenInput.value = Store.getSavedAdminToken();
    }

    bindEvents();
    await loadAllData();
  }

  async function loadAllData() {
    try {
      const token = el.adminTokenInput.value.trim() || Store.getSavedAdminToken();
      const [agRes, tplRes] = await Promise.all([
        Store.fetchAllAgreements(token),
        Store.fetchTemplates(token)
      ]);
      state.agreements = agRes.agreements || [];
      state.templates = tplRes.templates || [];
      renderTemplates();
      renderAgreementsTable();
    } catch (err) {
      el.agreementsTbody.innerHTML = `<tr><td colspan="5" class="text-center" style="color:var(--danger);padding:20px;">${Store.escapeHtml(err.message)}</td></tr>`;
    }
  }

  function buildSignUrl(key) {
    const url = new URL("./index.html", window.location.href);
    url.searchParams.set("key", key);
    if (Store.isDemoMode() && !new URLSearchParams(window.location.search).get("demo") && Store.getGasUrl()) {
      url.searchParams.set("demo", "1");
    }
    return url.toString();
  }

  function buildGuideMessage(agreement) {
    const signUrl = buildSignUrl(agreement.key);
    return [
      `${agreement.clientName}`,
      "",
      `お世話になっております。${agreement.creatorName}です。`,
      `このたびはご依頼いただき誠にありがとうございます。`,
      "",
      `制作開始にあたり、下記URLより電子同意書の内容をご確認のうえ、ご署名をお願いいたします。`,
      `（スマホ・PCどちらからでも1〜2分ほどで完了します）`,
      "",
      `■ 案件名：${agreement.projectName}`,
      `■ ご契約金額：${agreement.amount}`,
      `■ 納期予定：${agreement.dueDate}`,
      `■ 電子同意書URL：`,
      signUrl,
      "",
      `ご署名完了後、ご入力いただいたメールアドレス宛にA4形式の控えPDFが自動送付されます。`,
      `ご不明点がございましたらお気軽にご連絡ください。`
    ].join("\n");
  }

  async function copyToClipboard(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      Store.showToast(successMsg);
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      Store.showToast(successMsg);
    }
  }

  function renderTemplates() {
    el.selectTemplate.innerHTML = "";
    el.editTemplateSelect.innerHTML = "";

    state.templates.forEach((tpl, idx) => {
      const opt1 = document.createElement("option");
      opt1.value = tpl.id;
      opt1.textContent = tpl.name;
      el.selectTemplate.appendChild(opt1);

      const opt2 = document.createElement("option");
      opt2.value = tpl.id;
      opt2.textContent = tpl.name;
      if (state.activeTemplateId ? tpl.id === state.activeTemplateId : idx === 0) {
        opt2.selected = true;
      }
      el.editTemplateSelect.appendChild(opt2);
    });

    if (state.templates.length > 0) {
      if (!el.inputTerms.value.trim()) {
        el.inputTerms.value = state.templates[0].body;
      }
      const activeTpl = state.templates.find((t) => t.id === state.activeTemplateId) || state.templates[0];
      state.activeTemplateId = activeTpl.id;
      el.editTemplateName.value = activeTpl.name;
      el.editTemplateBody.value = activeTpl.body;
    }
  }

  function renderAgreementsTable() {
    const q = state.searchText.trim().toLowerCase();
    const filtered = state.agreements.filter((item) => {
      if (state.filterStatus !== "all" && item.status !== state.filterStatus) {
        return false;
      }
      if (!q) return true;
      return [item.key, item.projectName, item.clientName, item.signerName]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    if (filtered.length === 0) {
      el.agreementsTbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding:24px;">該当する案件がありません。</td></tr>`;
      return;
    }

    el.agreementsTbody.innerHTML = filtered
      .map((item) => {
        const isSigned = item.status === "signed";
        const statusHtml = isSigned
          ? `<span class="status-pill status-signed">署名済み</span><div class="text-muted" style="font-size:0.76rem;margin-top:4px;">${Store.escapeHtml(item.signedAt || "")}<br>${Store.escapeHtml(item.signerName || "")}</div>`
          : `<span class="status-pill status-pending">未署名</span>`;

        const signUrl = buildSignUrl(item.key);
        const pdfBtn = item.pdfUrl
          ? `<a href="${Store.escapeHtml(item.pdfUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-accent">PDF</a>`
          : "";

        return `
          <tr>
            <td>
              <div><span class="key-code">${Store.escapeHtml(item.key)}</span></div>
              <div class="text-muted" style="font-size:0.76rem;margin-top:4px;">${Store.escapeHtml(item.createdAt || "-")}</div>
            </td>
            <td>
              <div style="font-weight:700;">${Store.escapeHtml(item.projectName)}</div>
              <div class="text-muted" style="font-size:0.82rem;">${Store.escapeHtml(item.clientName)}</div>
            </td>
            <td>
              <div style="font-weight:700;">${Store.escapeHtml(item.amount)}</div>
              <div class="text-muted" style="font-size:0.8rem;">納期：${Store.escapeHtml(item.dueDate)}</div>
            </td>
            <td>${statusHtml}</td>
            <td>
              <div class="btn-group" style="gap:6px;">
                <button type="button" class="btn btn-sm btn-secondary js-copy-url" data-key="${Store.escapeHtml(item.key)}">URLコピー</button>
                <button type="button" class="btn btn-sm btn-secondary js-copy-msg" data-key="${Store.escapeHtml(item.key)}">案内文コピー</button>
                <a href="${Store.escapeHtml(signUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-primary">開く</a>
                ${pdfBtn}
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function bindEvents() {
    // タブ切替
    document.querySelectorAll(".admin-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        document.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");

        el.panelIssue.classList.toggle("hidden", target !== "issue");
        el.panelList.classList.toggle("hidden", target !== "list");
        el.panelTemplates.classList.toggle("hidden", target !== "templates");
      });
    });

    // GAS認証トークン保存
    el.saveTokenBtn.addEventListener("click", async () => {
      Store.setSavedAdminToken(el.adminTokenInput.value.trim());
      Store.showToast("トークンを保存してデータを読み込みます");
      await loadAllData();
    });

    // デモ初期化
    el.adminDemoResetBtn.addEventListener("click", async () => {
      Store.resetDemoData();
      el.issuedResultBox.classList.add("hidden");
      Store.showToast("デモデータを初期状態に戻しました");
      await loadAllData();
    });

    // 発行フォームのテンプレート選択
    el.selectTemplate.addEventListener("change", () => {
      const tpl = state.templates.find((t) => t.id === el.selectTemplate.value);
      if (tpl) {
        el.inputTerms.value = tpl.body;
      }
    });

    // 新規キー発行
    el.issueForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      el.issueSubmitBtn.disabled = true;
      el.issueSubmitBtn.textContent = "発行中...";

      try {
        const token = el.adminTokenInput.value.trim() || Store.getSavedAdminToken();
        const { agreement } = await Store.createAgreement(
          {
            projectName: el.inputProjectName.value.trim(),
            clientName: el.inputClientName.value.trim(),
            creatorName: el.inputCreatorName.value.trim(),
            amount: el.inputAmount.value.trim(),
            dueDate: el.inputDueDate.value.trim(),
            terms: el.inputTerms.value.trim()
          },
          token
        );

        state.lastIssued = agreement;
        state.agreements.unshift(agreement);
        renderAgreementsTable();

        const signUrl = buildSignUrl(agreement.key);
        const guideMsg = buildGuideMessage(agreement);

        el.issuedKeyText.textContent = agreement.key;
        el.issuedOpenLink.href = signUrl;
        el.issuedUrlPreview.textContent = signUrl;
        el.issuedMessagePreview.textContent = guideMsg;
        el.issuedResultBox.classList.remove("hidden");

        Store.showToast(`署名キー ${agreement.key} を発行しました`);
      } catch (err) {
        Store.showToast(err.message || "発行に失敗しました");
      } finally {
        el.issueSubmitBtn.disabled = false;
        el.issueSubmitBtn.textContent = "署名キーを発行する";
      }
    });

    el.copyIssuedUrlBtn.addEventListener("click", () => {
      if (!state.lastIssued) return;
      copyToClipboard(buildSignUrl(state.lastIssued.key), "署名URLをコピーしました");
    });

    el.copyIssuedMsgBtn.addEventListener("click", () => {
      if (!state.lastIssued) return;
      copyToClipboard(buildGuideMessage(state.lastIssued), "クライアント向け案内文をコピーしました");
    });

    // 案件一覧の更新・フィルタ・検索・コピー
    el.refreshListBtn.addEventListener("click", async () => {
      await loadAllData();
      Store.showToast("一覧を最新に更新しました");
    });

    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filterStatus = btn.dataset.filter || "all";
        document.querySelectorAll(".filter-btn").forEach((b) => {
          b.classList.remove("btn-primary");
          b.classList.add("btn-secondary");
        });
        btn.classList.remove("btn-secondary");
        btn.classList.add("btn-primary");
        renderAgreementsTable();
      });
    });

    el.searchInput.addEventListener("input", () => {
      state.searchText = el.searchInput.value;
      renderAgreementsTable();
    });

    el.agreementsTbody.addEventListener("click", (e) => {
      const urlBtn = e.target.closest(".js-copy-url");
      if (urlBtn) {
        const key = urlBtn.dataset.key;
        copyToClipboard(buildSignUrl(key), `URLをコピーしました (${key})`);
        return;
      }
      const msgBtn = e.target.closest(".js-copy-msg");
      if (msgBtn) {
        const key = msgBtn.dataset.key;
        const item = state.agreements.find((a) => a.key === key);
        if (item) {
          copyToClipboard(buildGuideMessage(item), `案内文をコピーしました (${key})`);
        }
      }
    });

    // テンプレート編集
    el.editTemplateSelect.addEventListener("change", () => {
      const tpl = state.templates.find((t) => t.id === el.editTemplateSelect.value);
      if (tpl) {
        state.activeTemplateId = tpl.id;
        el.editTemplateName.value = tpl.name;
        el.editTemplateBody.value = tpl.body;
      }
    });

    el.newTemplateBtn.addEventListener("click", () => {
      state.activeTemplateId = "tpl-" + Date.now();
      el.editTemplateName.value = "";
      el.editTemplateBody.value = "";
      el.editTemplateName.focus();
      Store.showToast("新規テンプレートを入力して保存してください");
    });

    el.saveTemplateBtn.addEventListener("click", async () => {
      const name = el.editTemplateName.value.trim();
      const body = el.editTemplateBody.value.trim();
      if (!name || !body) {
        Store.showToast("テンプレート名と規約本文を入力してください");
        return;
      }

      el.saveTemplateBtn.disabled = true;
      try {
        const token = el.adminTokenInput.value.trim() || Store.getSavedAdminToken();
        const res = await Store.saveTemplate(
          {
            id: state.activeTemplateId || "tpl-" + Date.now(),
            name,
            body
          },
          token
        );
        state.templates = res.templates;
        renderTemplates();
        Store.showToast("規約テンプレートを保存しました");
      } catch (err) {
        Store.showToast(err.message || "保存に失敗しました");
      } finally {
        el.saveTemplateBtn.disabled = false;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
