/**
 * ============================================================================
 * 班級幹部學生互評系統 — 前端雲端設定檔
 * ============================================================================
 * 使用方式：
 * 1. 完成 Google 試算表 Apps Script 部署後，將結尾為 /exec 的網址貼入下方 GAS_WEB_APP_URL。
 * 2. 將本檔案與 index.html 一起上傳至 GitHub Pages 或班級靜態網站空間。
 * 3. 全班學生平板開啟網頁或掃描 QR Code 時，即會自動連線至您的 Google 試算表！
 */
window.PEER_EVAL_CONFIG = {
  // 請在引號內貼上您的 Google Apps Script 網頁應用程式網址（結尾為 /exec）
  // 範例： "https://script.google.com/macros/s/AKfycbxxxxxxxxxxxx/exec"
  GAS_WEB_APP_URL: "https://script.google.com/macros/s/AKfycby4Y-2QnYlAAwL_3GM0ALtzxgkUCXonjARb3rWID4pspR-wfKmNEf_wZ2PSC-V82N5VGw/exec",

  // 預設教師端 PIN 碼（建議設定 4 位數字，例如 "1234"，避免學生在平板誤切教師端；留空代表不鎖定）
  DEFAULT_TEACHER_PIN: "1781",

  // 預設開啟身分：'student'（學生端）或 'teacher'（教師端）
  // 註：點選右上角「教師端」或開啟 #/teacher 網址並輸入 PIN 碼即可進入教師管理介面
  DEFAULT_MODE: "student",

  // 教師端自動從雲端拉取平板分數的間隔秒數（建議 5 秒）
  POLL_INTERVAL_SECONDS: 5
};
