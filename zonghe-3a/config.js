/* ==========================================================================
 * config.js — 集中管理設定
 * 115 學年度國小三年級上學期綜合活動線上測驗
 *
 * 【GAS 網址讀取優先順序】
 *   1. 網址參數  ?gas=https://script.google.com/macros/s/xxxx/exec （會順便存進 localStorage）
 *   2. localStorage 已儲存的網址（教師在「⚙️ 教師雲端設定」貼上的）
 *   3. 下方 GAS_WEB_APP_URL 預設值（可直接把老師的網址貼在這裡，全班通用）
 * ========================================================================== */
(function () {
  'use strict';

  var 儲存鍵_GAS網址 = 'zh3quiz.gasUrl';

  var 設定 = {
    // 老師部署 Google Apps Script 後取得的 Web App 網址（/exec 結尾）；留空代表本機練習模式
    GAS_WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbxEzmWl8mWlG14wey7EVqzrymhP444sOFz2e_JnetIo9o2TCyns-Ut4JKQKKvjqd1Ny7w/exec',

    // 測驗標題（會一併送進雲端試算表，需與後端契約一致）
    EXAM_TITLE: '115學年度國小三年級上學期綜合活動線上測驗',

    // 每題配分、題數（實際以題庫 window.QUIZ_DATA 為準，此處僅作為備援預設）
    POINTS_PER_QUESTION: 2,
    TOTAL_QUESTIONS: 50,

    // 雲端上傳逾時（毫秒）
    UPLOAD_TIMEOUT_MS: 25000,

    // localStorage 鍵名前綴
    STORAGE_PREFIX: 'zh3quiz.'
  };

  /** 安全讀取 localStorage（私密瀏覽或被封鎖時不會丟出例外） */
  function 讀取本機(鍵) {
    try { return window.localStorage.getItem(鍵); } catch (e) { return null; }
  }
  function 寫入本機(鍵, 值) {
    try { window.localStorage.setItem(鍵, 值); return true; } catch (e) { return false; }
  }
  function 移除本機(鍵) {
    try { window.localStorage.removeItem(鍵); } catch (e) { /* 忽略 */ }
  }

  /** 只接受 http(s) 開頭的網址，避免奇怪字串 */
  function 是有效網址(文字) {
    return typeof 文字 === 'string' && /^https?:\/\/\S+$/i.test(文字.trim());
  }

  /** 取得目前生效的 GAS 網址（沒有則回傳空字串） */
  設定.getGasUrl = function () {
    var 本機 = 讀取本機(儲存鍵_GAS網址);
    if (是有效網址(本機)) return 本機.trim();
    if (是有效網址(設定.GAS_WEB_APP_URL)) return 設定.GAS_WEB_APP_URL.trim();
    return '';
  };

  /** 儲存網址到 localStorage；傳入空字串代表清除 */
  設定.setGasUrl = function (網址) {
    var 清理 = (網址 || '').trim();
    if (!清理) { 移除本機(儲存鍵_GAS網址); return true; }
    if (!是有效網址(清理)) return false;
    return 寫入本機(儲存鍵_GAS網址, 清理);
  };

  設定.isValidUrl = 是有效網址;

  /** 產生附帶 ?gas= 參數的班級分享連結 */
  設定.buildShareLink = function (網址) {
    var 目標 = (網址 || 設定.getGasUrl() || '').trim();
    var 基底 = window.location.href.split('#')[0].split('?')[0];
    if (!目標) return 基底;
    return 基底 + '?gas=' + encodeURIComponent(目標);
  };

  // 讀取 URL 參數 ?gas=... ：有效就覆寫並存到 localStorage，之後學生重新整理仍可用
  try {
    var 參數 = new URLSearchParams(window.location.search).get('gas');
    if (參數 && 是有效網址(參數)) {
      寫入本機(儲存鍵_GAS網址, 參數.trim());
    }
  } catch (e) { /* 舊瀏覽器不支援 URLSearchParams 時略過 */ }

  window.QUIZ_CONFIG = 設定;
})();
