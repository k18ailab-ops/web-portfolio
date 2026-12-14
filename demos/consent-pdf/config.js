/**
 * 電子同意書PDF自動送付システム - フロントエンド設定
 *
 * 【デモモード】
 * GAS_API_URL を空文字（""）のままにすると、GAS未接続でもブラウザ単体で
 * すべてのフロー（キー発行・署名・A4控えPDFプレビュー/印刷）を体験できます。
 *
 * 【本番運用（GAS接続）】
 * gas/DEPLOY.md の手順で Google Apps Script をWebアプリとしてデプロイし、
 * 発行されたURLを GAS_API_URL に設定してください。
 */
window.APP_CONFIG = {
  // GAS WebアプリのURL（例: "https://script.google.com/macros/s/AKfycb.../exec"）
  GAS_API_URL: "",

  // デフォルトの制作者名（管理画面の初期値・署名画面のフォールバック）
  DEFAULT_CREATOR_NAME: "ゆーと",

  // サービス・屋号表示（控えPDFのヘッダーやフッターに表示）
  BRAND_NAME: "ゆーと Web制作",
  BRAND_CONTACT: "X: @nyuto_web330 / ココナラ: ゆーと330",

  // 署名キーのプレフィックス
  KEY_PREFIX: "AG"
};
