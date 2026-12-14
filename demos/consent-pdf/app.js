/**
 * クライアント向け署名画面ロジック
 * - URLパラメータ(?key=XXXX)による案件読み込み / デモモード切替
 * - Pointer Events によるスマホ・PC両対応の高DPI手書きCanvas署名
 * - バリデーション、確認モーダル、GAS/デモ送信、完了画面、A4控え印刷・ダウンロード
 */
(function () {
  "use strict";

  const Store = window.ConsentStore;

  const state = {
    agreement: null,
    inkColor: "#111827",
    isDrawing: false,
    strokes: [],       // [{ color, points: [{x, y}] }]
    currentStroke: null,
    textSignatureApplied: false,
    submitting: false
  };

  // DOM 要素
  const el = {
    demoBanner: document.getElementById("demoBanner"),
    demoSampleSelect: document.getElementById("demoSampleSelect"),
    demoResetBtn: document.getElementById("demoResetBtn"),
    headerBrandName: document.getElementById("headerBrandName"),

    loadingSection: document.getElementById("loadingSection"),
    errorSection: document.getElementById("errorSection"),
    errorMessage: document.getElementById("errorMessage"),
    alreadySignedSection: document.getElementById("alreadySignedSection"),
    alreadySignedMeta: document.getElementById("alreadySignedMeta"),
    alreadyA4Wrap: document.getElementById("alreadyA4Wrap"),
    alreadyPrintBtn: document.getElementById("alreadyPrintBtn"),
    alreadyDownloadBtn: document.getElementById("alreadyDownloadBtn"),
    alreadyPdfLink: document.getElementById("alreadyPdfLink"),

    consentForm: document.getElementById("consentForm"),
    viewProjectName: document.getElementById("viewProjectName"),
    viewClientName: document.getElementById("viewClientName"),
    viewCreatorName: document.getElementById("viewCreatorName"),
    viewAmount: document.getElementById("viewAmount"),
    viewDueDate: document.getElementById("viewDueDate"),
    viewKey: document.getElementById("viewKey"),
    viewCreatedAt: document.getElementById("viewCreatedAt"),
    viewTerms: document.getElementById("viewTerms"),

    agreeContent: document.getElementById("agreeContent"),
    agreeElectronic: document.getElementById("agreeElectronic"),
    agreeError: document.getElementById("agreeError"),

    signerName: document.getElementById("signerName"),
    signerNameError: document.getElementById("signerNameError"),
    signDate: document.getElementById("signDate"),
    signerEmail: document.getElementById("signerEmail"),
    signerEmailError: document.getElementById("signerEmailError"),

    tabDraw: document.getElementById("tabDraw"),
    tabText: document.getElementById("tabText"),
    textSignPanel: document.getElementById("textSignPanel"),
    textSignInput: document.getElementById("textSignInput"),
    applyTextSignBtn: document.getElementById("applyTextSignBtn"),
    signaturePadWrap: document.getElementById("signaturePadWrap"),
    signatureCanvas: document.getElementById("signatureCanvas"),
    undoSignBtn: document.getElementById("undoSignBtn"),
    clearSignBtn: document.getElementById("clearSignBtn"),
    signatureError: document.getElementById("signatureError"),

    confirmModal: document.getElementById("confirmModal"),
    confirmProjectName: document.getElementById("confirmProjectName"),
    confirmAmount: document.getElementById("confirmAmount"),
    confirmSignerName: document.getElementById("confirmSignerName"),
    confirmSignerEmail: document.getElementById("confirmSignerEmail"),
    confirmSignDate: document.getElementById("confirmSignDate"),
    confirmSignatureImg: document.getElementById("confirmSignatureImg"),
    submitErrorBox: document.getElementById("submitErrorBox"),
    cancelConfirmBtn: document.getElementById("cancelConfirmBtn"),
    finalSubmitBtn: document.getElementById("finalSubmitBtn"),

    completeSection: document.getElementById("completeSection"),
    completeDescription: document.getElementById("completeDescription"),
    completeDemoNotice: document.getElementById("completeDemoNotice"),
    completePrintBtn: document.getElementById("completePrintBtn"),
    completeDownloadBtn: document.getElementById("completeDownloadBtn"),
    completePdfLink: document.getElementById("completePdfLink"),
    completeA4Wrap: document.getElementById("completeA4Wrap")
  };

  let ctx = null;

  // ---------- 初期化 ----------
  async function init() {
    if (window.APP_CONFIG && window.APP_CONFIG.BRAND_NAME) {
      el.headerBrandName.textContent = `${window.APP_CONFIG.BRAND_NAME} 電子同意書`;
    }
    el.signDate.value = Store.formatDateYMD(new Date());

    setupDemoBanner();
    setupSignatureCanvas();
    bindEvents();

    const params = new URLSearchParams(window.location.search);
    const key = params.get("key") || "";

    if (!Store.isDemoMode() && !key) {
      showError("URLに署名キー（?key=...）が指定されていません。制作者から送付された専用URLを開いてください。");
      return;
    }

    await loadAgreement(key);
  }

  function setupDemoBanner() {
    if (!Store.isDemoMode()) return;
    el.demoBanner.classList.remove("hidden");
    refreshDemoSelector();
  }

  function refreshDemoSelector(selectedKey) {
    if (!Store.isDemoMode()) return;
    const list = Store.loadDemoAgreements();
    el.demoSampleSelect.innerHTML = "";
    list.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item.key;
      const badge = item.status === "signed" ? "[署名済] " : "[未署名] ";
      opt.textContent = `${badge}${item.key}：${item.projectName.slice(0, 22)}`;
      if (selectedKey && item.key === selectedKey) {
        opt.selected = true;
      }
      el.demoSampleSelect.appendChild(opt);
    });
  }

  async function loadAgreement(key) {
    hideAllMainSections();
    el.loadingSection.classList.remove("hidden");

    try {
      const { agreement } = await Store.fetchAgreementByKey(key);
      state.agreement = agreement;
      refreshDemoSelector(agreement.key);

      el.loadingSection.classList.add("hidden");

      if (agreement.status === "signed") {
        renderAlreadySigned(agreement);
      } else {
        renderConsentForm(agreement);
      }
    } catch (err) {
      el.loadingSection.classList.add("hidden");
      showError(err.message || "同意書の読み込みに失敗しました。");
    }
  }

  function hideAllMainSections() {
    el.loadingSection.classList.add("hidden");
    el.errorSection.classList.add("hidden");
    el.alreadySignedSection.classList.add("hidden");
    el.consentForm.classList.add("hidden");
    el.completeSection.classList.add("hidden");
  }

  function showError(msg) {
    hideAllMainSections();
    el.errorMessage.textContent = msg;
    el.errorSection.classList.remove("hidden");
  }

  function renderConsentForm(agreement) {
    el.viewProjectName.textContent = agreement.projectName || "-";
    el.viewClientName.textContent = agreement.clientName || "-";
    el.viewCreatorName.textContent = agreement.creatorName || "-";
    el.viewAmount.textContent = agreement.amount || "-";
    el.viewDueDate.textContent = agreement.dueDate || "-";
    el.viewKey.textContent = agreement.key || "-";
    el.viewCreatedAt.textContent = agreement.createdAt || "-";
    el.viewTerms.textContent = agreement.terms || "";

    // フォームをリセット
    el.agreeContent.checked = false;
    el.agreeElectronic.checked = false;
    el.signerName.value = "";
    el.signerEmail.value = "";
    el.textSignInput.value = "";
    clearErrors();

    el.consentForm.classList.remove("hidden");
    resizeCanvas(true);
  }

  function renderAlreadySigned(agreement) {
    const items = [
      { label: "案件名", value: agreement.projectName, full: true },
      { label: "管理キー", value: agreement.key },
      { label: "署名日時", value: agreement.signedAt || "記録済み" },
      { label: "署名者", value: agreement.signerName || "（非表示）" },
      { label: "ご契約金額", value: agreement.amount }
    ];
    el.alreadySignedMeta.innerHTML = items
      .map(
        (it) => `
        <div class="meta-item${it.full ? " full" : ""}">
          <div class="meta-label">${Store.escapeHtml(it.label)}</div>
          <div class="meta-value">${Store.escapeHtml(it.value)}</div>
        </div>`
      )
      .join("");

    if (agreement.pdfUrl) {
      el.alreadyPdfLink.href = agreement.pdfUrl;
      el.alreadyPdfLink.classList.remove("hidden");
    } else {
      el.alreadyPdfLink.classList.add("hidden");
    }

    el.alreadyA4Wrap.innerHTML = Store.buildA4ReceiptHtml(agreement);
    el.alreadySignedSection.classList.remove("hidden");
  }

  // ---------- Canvas 手書き署名 ----------
  function setupSignatureCanvas() {
    ctx = el.signatureCanvas.getContext("2d");

    window.addEventListener("resize", () => {
      if (!el.consentForm.classList.contains("hidden")) {
        resizeCanvas(false);
      }
    });

    el.signatureCanvas.addEventListener("pointerdown", onPointerDown);
    el.signatureCanvas.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    el.signatureCanvas.addEventListener("pointercancel", onPointerUp);
  }

  function resizeCanvas(clearData) {
    const canvas = el.signatureCanvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (clearData) {
      state.strokes = [];
      state.textSignatureApplied = false;
      updatePadStrokeState();
    }
    redrawCanvas();
  }

  function getCanvasPoint(e) {
    const rect = el.signatureCanvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    el.signatureCanvas.setPointerCapture(e.pointerId);

    if (state.textSignatureApplied) {
      state.textSignatureApplied = false;
      state.strokes = [];
      redrawCanvas();
    }

    state.isDrawing = true;
    const pt = getCanvasPoint(e);
    state.currentStroke = { color: state.inkColor, points: [pt] };
    state.strokes.push(state.currentStroke);
    updatePadStrokeState();
    redrawCanvas();
  }

  function onPointerMove(e) {
    if (!state.isDrawing || !state.currentStroke) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    state.currentStroke.points.push(pt);
    redrawCanvas();
  }

  function onPointerUp() {
    if (!state.isDrawing) return;
    state.isDrawing = false;
    state.currentStroke = null;
  }

  function redrawCanvas() {
    if (!ctx) return;
    const rect = el.signatureCanvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);

    // 白背景を敷く（PNG出力時の透過黒つぶれ防止）
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.6;

    state.strokes.forEach((stroke) => {
      if (!stroke.points.length) return;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;

      if (stroke.points.length === 1) {
        ctx.beginPath();
        ctx.arc(stroke.points[0].x, stroke.points[0].y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    });
  }

  function renderTextToSignatureCanvas(text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    state.strokes = [];
    state.textSignatureApplied = true;

    const rect = el.signatureCanvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, rect.height);

    const fontSize = Math.min(48, Math.max(26, Math.floor((rect.width - 40) / Math.max(clean.length, 4))));
    ctx.font = `italic 600 ${fontSize}px "Hiragino Mincho ProN", "Yu Mincho", "MS PMincho", serif`;
    ctx.fillStyle = state.inkColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(clean, rect.width / 2, rect.height / 2);

    updatePadStrokeState();
    el.signatureError.classList.add("hidden");
  }

  function hasSignature() {
    return state.strokes.length > 0 || state.textSignatureApplied;
  }

  function updatePadStrokeState() {
    if (hasSignature()) {
      el.signaturePadWrap.classList.add("has-stroke");
    } else {
      el.signaturePadWrap.classList.remove("has-stroke");
    }
  }

  function getSignatureDataUrl() {
    return el.signatureCanvas.toDataURL("image/png");
  }

  // ---------- イベント登録 ----------
  function bindEvents() {
    // デモサンプル切替
    el.demoSampleSelect.addEventListener("change", (e) => {
      const nextKey = e.target.value;
      const url = new URL(window.location.href);
      url.searchParams.set("key", nextKey);
      window.history.replaceState({}, "", url.toString());
      loadAgreement(nextKey);
    });

    // デモ初期化
    el.demoResetBtn.addEventListener("click", () => {
      const list = Store.resetDemoData();
      Store.showToast("デモデータを初期状態に戻しました");
      const firstKey = list[0].key;
      const url = new URL(window.location.href);
      url.searchParams.set("key", firstKey);
      window.history.replaceState({}, "", url.toString());
      loadAgreement(firstKey);
    });

    // インク色切替
    document.querySelectorAll(".ink-dot").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".ink-dot").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.inkColor = btn.dataset.color || "#111827";
      });
    });

    // 手書き / テキスト署名タブ切替
    el.tabDraw.addEventListener("click", () => {
      el.tabDraw.classList.add("active");
      el.tabDraw.setAttribute("aria-selected", "true");
      el.tabText.classList.remove("active");
      el.tabText.setAttribute("aria-selected", "false");
      el.textSignPanel.classList.add("hidden");
    });

    el.tabText.addEventListener("click", () => {
      el.tabText.classList.add("active");
      el.tabText.setAttribute("aria-selected", "true");
      el.tabDraw.classList.remove("active");
      el.tabDraw.setAttribute("aria-selected", "false");
      el.textSignPanel.classList.remove("hidden");
      if (!el.textSignInput.value && el.signerName.value) {
        el.textSignInput.value = el.signerName.value;
      }
    });

    el.applyTextSignBtn.addEventListener("click", () => {
      const txt = el.textSignInput.value.trim() || el.signerName.value.trim();
      if (!txt) {
        Store.showToast("署名する氏名を入力してください");
        el.textSignInput.focus();
        return;
      }
      el.textSignInput.value = txt;
      renderTextToSignatureCanvas(txt);
      Store.showToast("サイン枠に反映しました");
    });

    // 1画戻す / クリア
    el.undoSignBtn.addEventListener("click", () => {
      if (state.textSignatureApplied) {
        state.textSignatureApplied = false;
        state.strokes = [];
      } else {
        state.strokes.pop();
      }
      updatePadStrokeState();
      redrawCanvas();
    });

    el.clearSignBtn.addEventListener("click", () => {
      state.strokes = [];
      state.textSignatureApplied = false;
      updatePadStrokeState();
      redrawCanvas();
    });

    // 確認モーダルを開く
    el.consentForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validateForm()) return;

      el.confirmProjectName.textContent = state.agreement.projectName;
      el.confirmAmount.textContent = state.agreement.amount;
      el.confirmSignerName.textContent = el.signerName.value.trim();
      el.confirmSignerEmail.textContent = el.signerEmail.value.trim();
      el.confirmSignDate.textContent = el.signDate.value;
      el.confirmSignatureImg.src = getSignatureDataUrl();
      el.submitErrorBox.classList.add("hidden");

      el.confirmModal.hidden = false;
    });

    el.cancelConfirmBtn.addEventListener("click", () => {
      if (state.submitting) return;
      el.confirmModal.hidden = true;
    });

    // 最終送信
    el.finalSubmitBtn.addEventListener("click", handleFinalSubmit);

    // 印刷・ダウンロード
    el.completePrintBtn.addEventListener("click", () => window.print());
    el.alreadyPrintBtn.addEventListener("click", () => window.print());

    el.completeDownloadBtn.addEventListener("click", () => downloadReceiptHtml(state.agreement));
    el.alreadyDownloadBtn.addEventListener("click", () => downloadReceiptHtml(state.agreement));
  }

  function clearErrors() {
    [el.agreeError, el.signerNameError, el.signerEmailError, el.signatureError].forEach((node) => {
      node.textContent = "";
      node.classList.add("hidden");
    });
  }

  function validateForm() {
    clearErrors();
    let valid = true;
    let firstInvalid = null;

    if (!el.agreeContent.checked || !el.agreeElectronic.checked) {
      el.agreeError.textContent = "すべての同意チェックボックスにチェックを入れてください。";
      el.agreeError.classList.remove("hidden");
      valid = false;
      firstInvalid = firstInvalid || el.agreeContent;
    }

    const name = el.signerName.value.trim();
    if (!name) {
      el.signerNameError.textContent = "ご署名者氏名を入力してください。";
      el.signerNameError.classList.remove("hidden");
      valid = false;
      firstInvalid = firstInvalid || el.signerName;
    }

    const email = el.signerEmail.value.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailPattern.test(email)) {
      el.signerEmailError.textContent = "有効なメールアドレスを入力してください。";
      el.signerEmailError.classList.remove("hidden");
      valid = false;
      firstInvalid = firstInvalid || el.signerEmail;
    }

    if (!hasSignature()) {
      el.signatureError.textContent = "サイン枠に手書きでご署名いただくか、文字からサインを作成してください。";
      el.signatureError.classList.remove("hidden");
      valid = false;
      firstInvalid = firstInvalid || el.signatureCanvas;
    }

    if (!valid && firstInvalid) {
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return valid;
  }

  async function handleFinalSubmit() {
    if (state.submitting) return;
    state.submitting = true;
    el.finalSubmitBtn.disabled = true;
    el.finalSubmitBtn.textContent = "送信・PDF生成中...";
    el.submitErrorBox.classList.add("hidden");

    const payload = {
      key: state.agreement.key,
      signerName: el.signerName.value.trim(),
      signerEmail: el.signerEmail.value.trim(),
      agreedAtClient: new Date().toISOString(),
      signatureData: getSignatureDataUrl()
    };

    try {
      const res = await Store.submitSignature(payload);

      state.agreement = Object.assign({}, state.agreement, {
        status: "signed",
        signedAt: res.signedAt || Store.formatDateTimeJP(new Date()),
        signerName: payload.signerName,
        signerEmail: payload.signerEmail,
        signatureData: payload.signatureData,
        pdfUrl: res.pdfUrl || ""
      });

      el.confirmModal.hidden = true;
      hideAllMainSections();

      if (res.mode === "demo") {
        el.completeDescription.textContent = `${payload.signerName} 様のご署名を記録しました。下のA4控えプレビューをご確認ください。`;
        el.completeDemoNotice.classList.remove("hidden");
      } else {
        el.completeDescription.textContent = `${payload.signerEmail} 宛にA4形式の同意書控えPDFを自動送付しました。`;
        el.completeDemoNotice.classList.add("hidden");
      }

      if (state.agreement.pdfUrl) {
        el.completePdfLink.href = state.agreement.pdfUrl;
        el.completePdfLink.classList.remove("hidden");
      } else {
        el.completePdfLink.classList.add("hidden");
      }

      el.completeA4Wrap.innerHTML = Store.buildA4ReceiptHtml(state.agreement);
      el.completeSection.classList.remove("hidden");
      refreshDemoSelector(state.agreement.key);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      el.submitErrorBox.textContent = err.message || "送信に失敗しました。時間をおいて再度お試しください。";
      el.submitErrorBox.classList.remove("hidden");
    } finally {
      state.submitting = false;
      el.finalSubmitBtn.disabled = false;
      el.finalSubmitBtn.textContent = "同意して署名を確定する";
    }
  }

  function downloadReceiptHtml(agreement) {
    if (!agreement) return;
    const html = Store.buildStandalonePrintableDocument(agreement);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `電子同意書控え_${agreement.key}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    Store.showToast("控えHTMLをダウンロードしました（ブラウザで開いてPDF印刷可能です）");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
