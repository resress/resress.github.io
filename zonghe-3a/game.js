/* ==========================================================================
 * game.js — 115 國小綜合 3 上｜五單元主題闖關測驗
 * 內容：狀態機（入場 → 作答 → 結算）、五單元主題、音效、批改、雲端上傳、CSV 備份
 * 嚴守原則：作答期間絕不顯示對錯，交卷後才統一批改與公布詳解。
 * 所有題目文字一律以 textContent 渲染，杜絕 XSS；內嵌 SVG 皆為本檔寫死的常數字串。
 * ========================================================================== */
(function () {
  'use strict';

  var 資料 = window.QUIZ_DATA;
  var 設定 = window.QUIZ_CONFIG;
  var 文件 = document;

  /* ---------------------------------------------------------------------
   * 一、小工具
   * ------------------------------------------------------------------- */
  function $(編號) { return 文件.getElementById(編號); }

  function 建立(標籤, 類別, 文字) {
    var 節點 = 文件.createElement(標籤);
    if (類別) 節點.className = 類別;
    if (文字 !== undefined && 文字 !== null) 節點.textContent = 文字;
    return 節點;
  }

  function 清空(節點) { while (節點.firstChild) 節點.removeChild(節點.firstChild); }

  /** 設定可信任的常數 SVG 字串（僅限本檔內寫死的圖形） */
  function 放入SVG(容器, svg字串) { 容器.innerHTML = svg字串; }

  var 中文數字 = ['', '一', '二', '三', '四', '五'];

  function 格式化耗時(秒) {
    秒 = Math.max(0, Math.round(秒));
    var 分 = Math.floor(秒 / 60);
    var 餘 = 秒 % 60;
    return 分 > 0 ? 分 + ' 分 ' + 餘 + ' 秒' : 餘 + ' 秒';
  }

  function 補零(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------------------------------------------------------------------
   * 二、題庫檢查與常數
   * ------------------------------------------------------------------- */
  if (!資料 || !Array.isArray(資料.questions) || 資料.questions.length === 0) {
    文件.body.textContent = '找不到題庫（questions.js），請確認檔案與 index.html 放在同一個資料夾。';
    return;
  }

  var 題目 = 資料.questions;
  var 總題數 = 題目.length;
  var 每題分數 = 資料.pointsPerQuestion || 設定.POINTS_PER_QUESTION || 2;
  var 滿分 = 總題數 * 每題分數;
  var 測驗標題 = 資料.examTitle || 設定.EXAM_TITLE;
  var 單元清單 = 資料.units || [];

  function 取單元(編號) {
    for (var i = 0; i < 單元清單.length; i++) if (單元清單[i].id === 編號) return 單元清單[i];
    return { id: 編號, code: 'U' + 編號, title: '單元' + 編號, pages: '' };
  }

  // 各題型、各單元的題目索引群組（站點使用）
  var 群組 = { tf: {}, mc: {} };
  var 是非題數 = 0;
  題目.forEach(function (q, i) {
    if (!群組[q.type]) 群組[q.type] = {};
    if (!群組[q.type][q.unit]) 群組[q.type][q.unit] = [];
    群組[q.type][q.unit].push(i);
    if (q.type === 'tf') 是非題數++;
  });

  /* ---------------------------------------------------------------------
   * 三、內嵌 SVG 插圖（五單元徽章＋圖示）
   * ------------------------------------------------------------------- */
  var 徽章內容 = {
    // 單元一：暖陽橘／班級星星隊
    1: '<circle cx="50" cy="50" r="46" fill="#ffb347" stroke="#e06b00" stroke-width="4"/>' +
       '<g fill="#fff3b0"><circle cx="18" cy="26" r="3"/><circle cx="84" cy="22" r="2.5"/><circle cx="88" cy="70" r="3"/></g>' +
       '<path d="M50 14 L60 38 L86 40 L66 57 L73 83 L50 69 L27 83 L34 57 L14 40 L40 38 Z" fill="#ffe14d" stroke="#e08a00" stroke-width="3.5" stroke-linejoin="round"/>' +
       '<circle cx="42" cy="50" r="3.6" fill="#5a3418"/><circle cx="58" cy="50" r="3.6" fill="#5a3418"/>' +
       '<path d="M42 58 Q50 67 58 58" fill="none" stroke="#5a3418" stroke-width="3.6" stroke-linecap="round"/>' +
       '<circle cx="35" cy="57" r="4.2" fill="#ff8f7a" opacity=".75"/><circle cx="65" cy="57" r="4.2" fill="#ff8f7a" opacity=".75"/>',
    // 單元二：晴空藍／微笑雲朵能量樹
    2: '<circle cx="50" cy="50" r="46" fill="#8ccdff" stroke="#1c78c4" stroke-width="4"/>' +
       '<rect x="46.5" y="68" width="7" height="18" rx="3" fill="#a0673a"/>' +
       '<circle cx="50" cy="65" r="12" fill="#5ccf5a" stroke="#25781f" stroke-width="3"/>' +
       '<path d="M50 70 C43 65 45 59 50 62 C55 59 57 65 50 70 Z" fill="#ff6b8a"/>' +
       '<g fill="#fff"><circle cx="34" cy="38" r="13"/><circle cx="52" cy="30" r="17"/><circle cx="68" cy="39" r="12"/><rect x="24" y="38" width="55" height="13" rx="6.5"/></g>' +
       '<circle cx="45" cy="38" r="3" fill="#35506b"/><circle cx="60" cy="38" r="3" fill="#35506b"/>' +
       '<path d="M46 44 Q52.5 50 59 44" fill="none" stroke="#35506b" stroke-width="3" stroke-linecap="round"/>' +
       '<circle cx="40" cy="44" r="3.4" fill="#ff9aa8" opacity=".8"/><circle cx="65" cy="44" r="3.4" fill="#ff9aa8" opacity=".8"/>',
    // 單元三：嫩芽綠／放大鏡與彩筆
    3: '<circle cx="50" cy="50" r="46" fill="#9fe08b" stroke="#2b8326" stroke-width="4"/>' +
       '<g transform="translate(30 66) rotate(35)"><rect x="-7" y="-26" width="14" height="38" rx="2" fill="#ff7a59" stroke="#b8431f" stroke-width="2.5"/>' +
       '<polygon points="-7,12 7,12 0,25" fill="#ffd9a8" stroke="#b8431f" stroke-width="2.5" stroke-linejoin="round"/><polygon points="-2.8,20 2.8,20 0,25" fill="#ff7a59"/>' +
       '<rect x="-7" y="-14" width="14" height="6" fill="#fff" opacity=".7"/></g>' +
       '<line x1="68" y1="52" x2="82" y2="68" stroke="#8a5530" stroke-width="9" stroke-linecap="round"/>' +
       '<circle cx="58" cy="40" r="17" fill="#e9fbff" stroke="#25781f" stroke-width="6"/>' +
       '<path d="M49 36 Q53 29 61 29" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".9"/>' +
       '<path d="M52 44 L58 49 L66 38" fill="none" stroke="#43b43b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
    // 單元四：守護紅／安全盾牌
    4: '<circle cx="50" cy="50" r="46" fill="#ffb3a7" stroke="#c42b2b" stroke-width="4"/>' +
       '<path d="M50 14 L79 25 V50 C79 69 66 81 50 88 C34 81 21 69 21 50 V25 Z" fill="#ee4747" stroke="#8e1b1b" stroke-width="4" stroke-linejoin="round"/>' +
       '<path d="M50 22 L72 30 V50 C72 64 63 74 50 80 Z" fill="#ff7a7a" opacity=".55"/>' +
       '<path d="M36 51 L46 61 L65 39" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
    // 單元五：巧手紫／工具與食譜
    5: '<circle cx="50" cy="50" r="46" fill="#c5aaf5" stroke="#5d30ac" stroke-width="4"/>' +
       '<g transform="rotate(-8 50 50)"><rect x="30" y="22" width="40" height="54" rx="5" fill="#fff" stroke="#5d30ac" stroke-width="3"/>' +
       '<g stroke="#b79be8" stroke-width="3" stroke-linecap="round"><line x1="37" y1="34" x2="63" y2="34"/><line x1="37" y1="43" x2="63" y2="43"/><line x1="37" y1="52" x2="55" y2="52"/></g></g>' +
       '<g transform="rotate(40 50 50)"><ellipse cx="50" cy="26" rx="9" ry="12" fill="#ffb703" stroke="#b36b00" stroke-width="3"/><rect x="46.5" y="36" width="7" height="46" rx="3.5" fill="#ffb703" stroke="#b36b00" stroke-width="3"/></g>' +
       '<g transform="rotate(-40 50 50)"><rect x="46.5" y="34" width="7" height="48" rx="3.5" fill="#8d99a6" stroke="#4a5560" stroke-width="3"/>' +
       '<path d="M38 14 H46 V25 H54 V14 H62 V28 A12 12 0 0 1 38 28 Z" fill="#8d99a6" stroke="#4a5560" stroke-width="3" stroke-linejoin="round"/></g>'
  };

  function 徽章SVG(單元編號) {
    return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">' + (徽章內容[單元編號] || 徽章內容[1]) + '</svg>';
  }

  var 圖示_圓圈 = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="16" fill="none" stroke="#25781f" stroke-width="7"/></svg>';
  var 圖示_叉叉 = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 10 L38 38 M38 10 L10 38" fill="none" stroke="#ae2020" stroke-width="7" stroke-linecap="round"/></svg>';

  function 歡迎插圖() {
    var 內 = '<svg viewBox="0 0 320 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">' +
      '<ellipse cx="160" cy="168" rx="150" ry="18" fill="#ffd9a0"/><ellipse cx="160" cy="164" rx="120" ry="12" fill="#ffc46b"/>';
    var 位置 = [[10, 78], [66, 40], [120, 18], [174, 40], [230, 78]];
    for (var u = 1; u <= 5; u++) {
      內 += '<svg x="' + 位置[u - 1][0] + '" y="' + 位置[u - 1][1] + '" width="80" height="80" viewBox="0 0 100 100">' + 徽章內容[u] + '</svg>';
    }
    內 += '<path d="M24 160 Q160 118 296 160" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="2 12" stroke-linecap="round"/></svg>';
    return 內;
  }

  function 獎盃SVG(色) {
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true">' +
      '<circle cx="60" cy="60" r="56" fill="' + 色.底 + '"/>' +
      '<path d="M36 34 H22 C22 52 30 60 40 62" fill="none" stroke="' + 色.邊 + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M84 34 H98 C98 52 90 60 80 62" fill="none" stroke="' + 色.邊 + '" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M36 26 H84 V52 C84 70 72 80 60 80 C48 80 36 70 36 52 Z" fill="' + 色.主 + '" stroke="' + 色.邊 + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<rect x="54" y="80" width="12" height="14" fill="' + 色.邊 + '"/><rect x="38" y="94" width="44" height="11" rx="4" fill="' + 色.邊 + '"/>' +
      '<path d="M60 36 L64 46 L75 47 L66.5 54 L69 65 L60 59 L51 65 L53.5 54 L45 47 L56 46 Z" fill="#fff" opacity=".92"/></svg>';
  }

  function 過場插圖() {
    return '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="100" cy="100" r="92" fill="#fff0c9"/>' +
      '<path d="M20 160 Q100 110 180 160 V176 H20 Z" fill="#7ed36b"/><path d="M20 168 Q100 126 180 168 V176 H20 Z" fill="#5cbf4a"/>' +
      '<rect x="96" y="40" width="7" height="112" rx="3" fill="#8a5530"/>' +
      '<path d="M103 44 L158 62 L103 86 Z" fill="#ee4747" stroke="#ae2020" stroke-width="3" stroke-linejoin="round"/>' +
      '<g fill="#ffd23f" stroke="#e08a00" stroke-width="2.5" stroke-linejoin="round">' +
      '<path d="M40 60 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1z"/>' +
      '<path d="M158 110 l4 9 10 1 -7 7 2 10 -9 -5 -9 5 2 -10 -7 -7 10 -1z"/></g>' +
      '<circle cx="64" cy="128" r="5" fill="#ff8f3c"/><circle cx="140" cy="140" r="4" fill="#8b57de"/><circle cx="52" cy="100" r="3.5" fill="#2d9cf0"/></svg>';
  }

  function 對話插圖(種類) {
    var 符號 = { ask: '？', warn: '！', ok: '✔', info: 'i' }[種類] || '？';
    var 色 = { ask: '#ffb347', warn: '#f5a623', ok: '#43b43b', info: '#2d9cf0' }[種類] || '#ffb347';
    return '<svg viewBox="0 0 110 110" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="55" cy="55" r="48" fill="' + 色 + '"/><circle cx="55" cy="55" r="48" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="4"/>' +
      '<text x="55" y="74" text-anchor="middle" font-size="58" font-weight="900" fill="#fff" font-family="Microsoft JhengHei, PingFang TC, sans-serif">' + 符號 + '</text></svg>';
  }

  /* ---------------------------------------------------------------------
   * 四、音效引擎（Web Audio 合成，不需任何音檔）
   * ------------------------------------------------------------------- */
  var 音效 = {
    ctx: null,
    靜音: 讀偏好('muted') === '1',

    取得: function () {
      if (this.靜音) return null;
      try {
        if (!this.ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch (e) { return null; }
    },

    /** 播放單一音符 */
    音: function (頻率, 延遲, 長度, 波形, 音量) {
      var ctx = this.取得();
      if (!ctx) return;
      try {
        var t0 = ctx.currentTime + 延遲;
        var 振盪 = ctx.createOscillator();
        var 增益 = ctx.createGain();
        振盪.type = 波形 || 'sine';
        振盪.frequency.setValueAtTime(頻率, t0);
        增益.gain.setValueAtTime(0.0001, t0);
        增益.gain.exponentialRampToValueAtTime(音量 || 0.18, t0 + 0.012);
        增益.gain.exponentialRampToValueAtTime(0.0001, t0 + 長度);
        振盪.connect(增益); 增益.connect(ctx.destination);
        振盪.start(t0); 振盪.stop(t0 + 長度 + 0.05);
      } catch (e) { /* 音效失敗不影響作答 */ }
    },

    選取: function () { this.音(660, 0, 0.09, 'sine', 0.2); this.音(990, 0.07, 0.14, 'sine', 0.18); },
    換題: function () { this.音(440, 0, 0.07, 'triangle', 0.1); },
    按鈕: function () { this.音(520, 0, 0.06, 'triangle', 0.12); },
    提醒: function () { this.音(300, 0, 0.12, 'triangle', 0.14); this.音(260, 0.1, 0.16, 'triangle', 0.12); },
    過關: function () {
      var 音階 = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      for (var i = 0; i < 音階.length; i++) this.音(音階[i], i * 0.11, 0.2, 'triangle', 0.2);
    },
    結算: function (高分) {
      var 音階 = 高分 ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093] : [392, 493.9, 587.3, 783.99];
      for (var i = 0; i < 音階.length; i++) this.音(音階[i], i * 0.13, 0.28, 'triangle', 0.2);
      if (高分) { this.音(1046.5, 0.95, 0.6, 'sine', 0.16); this.音(1318.5, 0.95, 0.6, 'sine', 0.14); this.音(1568, 0.95, 0.6, 'sine', 0.12); }
    },
    成功: function () { this.音(784, 0, 0.1, 'sine', 0.16); this.音(1175, 0.09, 0.18, 'sine', 0.16); }
  };

  /* ---------------------------------------------------------------------
   * 五、本機儲存（偏好、作答暫存、上次成績）
   * ------------------------------------------------------------------- */
  function 前綴() { return 設定.STORAGE_PREFIX || 'zh3quiz.'; }
  function 讀偏好(名) { try { return window.localStorage.getItem(前綴() + 名); } catch (e) { return null; } }
  function 寫偏好(名, 值) { try { window.localStorage.setItem(前綴() + 名, 值); } catch (e) { /* 忽略 */ } }
  function 刪偏好(名) { try { window.localStorage.removeItem(前綴() + 名); } catch (e) { /* 忽略 */ } }

  function 讀JSON(名) {
    var 原始 = 讀偏好(名);
    if (!原始) return null;
    try { return JSON.parse(原始); } catch (e) { return null; }
  }

  /** 驗證作答陣列格式，防止壞資料 */
  function 作答合法(陣列) {
    if (!Array.isArray(陣列) || 陣列.length !== 總題數) return false;
    for (var i = 0; i < 陣列.length; i++) {
      var v = 陣列[i], q = 題目[i];
      if (v === null) continue;
      if (q.type === 'tf' && typeof v !== 'boolean') return false;
      if (q.type === 'mc' && !(typeof v === 'number' && v >= 0 && v < q.options.length && v % 1 === 0)) return false;
    }
    return true;
  }

  function 計算已答(陣列) {
    var n = 0;
    for (var i = 0; i < 陣列.length; i++) if (陣列[i] !== null && 陣列[i] !== undefined) n++;
    return n;
  }

  function 讀暫存(座號) {
    var 物件 = 讀JSON('progress.' + 座號);
    if (!物件 || !作答合法(物件.answers)) return null;
    if (計算已答(物件.answers) === 0) return null;
    return 物件;
  }

  /* ---------------------------------------------------------------------
   * 六、遊戲狀態
   * ------------------------------------------------------------------- */
  var 狀態 = {
    畫面: 'welcome',
    座號: '',
    作答: [],
    目前: 0,
    累積毫秒: 0,
    本次開始: 0,
    已看過場: false,
    自動下一題: 讀偏好('autoNext') === '1',
    自動計時器: null,
    結果: null,          // 交卷後的 payload
    上傳: { state: 'none' },
    上傳中: false,
    詳解模式: 'wrong',
    對話還原焦點: null
  };

  function 已作答數() { return 計算已答(狀態.作答); }

  function 目前耗時秒() {
    return Math.round((狀態.累積毫秒 + (狀態.本次開始 ? Date.now() - 狀態.本次開始 : 0)) / 1000);
  }

  function 存暫存() {
    if (狀態.畫面 !== 'quiz' || !狀態.座號) return;
    var 物件 = {
      v: 1, seat: 狀態.座號, answers: 狀態.作答, idx: 狀態.目前,
      elapsedMs: 目前耗時秒() * 1000, savedAt: new Date().toISOString(), transSeen: 狀態.已看過場
    };
    寫偏好('progress.' + 狀態.座號, JSON.stringify(物件));
  }

  /* ---------------------------------------------------------------------
   * 七、畫面切換與主題
   * ------------------------------------------------------------------- */
  var 畫面表 = { welcome: 'screenWelcome', quiz: 'screenQuiz', result: 'screenResult' };

  function 顯示畫面(名稱) {
    狀態.畫面 = 名稱;
    Object.keys(畫面表).forEach(function (k) { $(畫面表[k]).hidden = (k !== 名稱); });
    $('seatChip').hidden = (名稱 === 'welcome');
    if (名稱 !== 'welcome') $('seatChipNum').textContent = 狀態.座號;
    if (名稱 === 'welcome') 套用主題(0);
    window.scrollTo(0, 0);
  }

  function 套用主題(單元編號) {
    文件.body.setAttribute('data-unit', String(單元編號));
    放入SVG($('brandBadge'), 徽章SVG(單元編號 || 1));
    var 主色 = { 0: '#ff8f3c', 1: '#ff8a1f', 2: '#2d9cf0', 3: '#43b43b', 4: '#ee4747', 5: '#8b57de' }[單元編號];
    var meta = 文件.querySelector('meta[name="theme-color"]');
    if (meta && 主色) meta.setAttribute('content', 主色);
  }

  /* ---------------------------------------------------------------------
   * 八、彈窗管理
   * ------------------------------------------------------------------- */
  function 開彈窗(編號) {
    狀態.對話還原焦點 = 文件.activeElement;
    $(編號).hidden = false;
  }
  function 關彈窗(編號) {
    $(編號).hidden = true;
    if (狀態.對話還原焦點 && 狀態.對話還原焦點.focus && 文件.body.contains(狀態.對話還原焦點)) {
      try { 狀態.對話還原焦點.focus(); } catch (e) { /* 忽略 */ }
    }
  }
  function 有彈窗開啟() {
    return !$('dialogModal').hidden || !$('overviewModal').hidden || !$('settingsModal').hidden || !$('transitionOverlay').hidden;
  }

  /** 通用對話框：選項 { 文字, 類別, 動作 }，動作回傳 false 代表不自動關閉 */
  function 顯示對話(設) {
    $('dialogTitle').textContent = 設.標題;
    放入SVG($('dialogArt'), 對話插圖(設.圖示 || 'ask'));
    var 內容 = $('dialogBody');
    清空(內容);
    if (設.內容) 設.內容(內容);
    var 按鈕區 = $('dialogActions');
    清空(按鈕區);
    var 第一個 = null;
    (設.按鈕 || []).forEach(function (項) {
      var b = 建立('button', 'btn ' + (項.類別 || 'btn-ghost'), 項.文字);
      b.type = 'button';
      b.addEventListener('click', function () {
        音效.按鈕();
        var 結果 = 項.動作 ? 項.動作() : undefined;
        if (結果 !== false) 關對話();
      });
      按鈕區.appendChild(b);
      if (!第一個) 第一個 = b;
    });
    var 已開 = !$('dialogModal').hidden;
    if (!已開) 開彈窗('dialogModal');
    if (第一個) 第一個.focus();
  }
  function 關對話() { if (!$('dialogModal').hidden) 關彈窗('dialogModal'); }

  /** 單元切換小提示 */
  var 提示計時器 = null;
  function 顯示提示(文字) {
    var t = $('toast');
    t.textContent = 文字;
    t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(提示計時器);
    提示計時器 = setTimeout(function () { t.hidden = true; }, 2200);
  }

  /* ---------------------------------------------------------------------
   * 九、入場畫面
   * ------------------------------------------------------------------- */
  function 解析座號(文字) {
    var s = String(文字 || '').trim();
    if (!/^[0-9]{1,2}$/.test(s)) return null;
    var n = parseInt(s, 10);
    if (n < 1 || n > 99) return null;
    return String(n);
  }

  function 建立入場畫面() {
    放入SVG($('heroArt'), 歡迎插圖());
    // 五單元圖例
    var 圖例 = $('unitLegend');
    單元清單.forEach(function (u) {
      var 晶片 = 建立('span', 'legend-chip');
      晶片.setAttribute('data-u', String(u.id));
      var 圖 = 建立('span');
      放入SVG(圖, 徽章SVG(u.id));
      晶片.appendChild(圖);
      晶片.appendChild(建立('span', '', '單元' + 中文數字[u.id] + ' ' + u.title));
      圖例.appendChild(晶片);
    });
    // 座號快捷鍵 1～35
    var 格 = $('seatGrid');
    for (var i = 1; i <= 35; i++) {
      (function (n) {
        var b = 建立('button', 'seat-btn', String(n));
        b.type = 'button';
        b.setAttribute('data-seat', String(n));
        b.setAttribute('aria-label', n + ' 號');
        b.addEventListener('click', function () {
          音效.選取();
          $('seatInput').value = String(n);
          更新入場狀態();
        });
        格.appendChild(b);
      })(i);
    }
    $('seatInput').addEventListener('input', function () {
      this.value = this.value.replace(/[^0-9]/g, '').slice(0, 2);
      更新入場狀態();
    });
    $('seatInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); 按下開始(); }
    });
    $('btnStart').addEventListener('click', 按下開始);
    $('btnResume').addEventListener('click', function () {
      var 座 = 解析座號($('seatInput').value);
      if (座) 開始測驗(座, true);
    });
    $('btnRestart').addEventListener('click', function () {
      var 座 = 解析座號($('seatInput').value);
      if (!座) return;
      顯示對話({
        標題: '要重新開始嗎？', 圖示: 'warn',
        內容: function (節) { 節.textContent = '座號 ' + 座 + ' 號上次的作答紀錄會被清掉，重新從第 1 題開始喔！'; },
        按鈕: [
          { 文字: '先不要', 類別: 'btn-ghost' },
          { 文字: '確定重新開始', 類別: 'btn-primary', 動作: function () { 開始測驗(座, false); } }
        ]
      });
    });
    $('btnShowLastResult').addEventListener('click', 還原上次成績);
    刷新入場標記();
    更新入場狀態();
  }

  /** 在座號按鈕上標出「有暫存」的小綠點 */
  function 刷新入場標記() {
    var 按鈕們 = $('seatGrid').querySelectorAll('.seat-btn');
    for (var i = 0; i < 按鈕們.length; i++) {
      var 座 = 按鈕們[i].getAttribute('data-seat');
      按鈕們[i].classList.toggle('has-save', !!讀暫存(座));
    }
  }

  function 更新入場狀態() {
    var 值 = $('seatInput').value;
    var 座 = 解析座號(值);
    var 按鈕們 = $('seatGrid').querySelectorAll('.seat-btn');
    for (var i = 0; i < 按鈕們.length; i++) {
      按鈕們[i].classList.toggle('selected', 座 !== null && 按鈕們[i].getAttribute('data-seat') === 座);
    }
    $('seatError').textContent = '';
    var 暫存 = 座 ? 讀暫存(座) : null;
    $('resumeBox').hidden = !暫存;
    $('startBox').hidden = !!暫存;
    if (暫存) {
      var 數 = 計算已答(暫存.answers);
      $('resumeTitle').textContent = '找到座號 ' + 座 + ' 號上次還沒做完的測驗囉！';
      $('btnResume').textContent = '▶ 繼續上次作答（已完成 ' + 數 + '/' + 總題數 + ' 題）';
    }
    // 上次成績提示
    var 上次 = 讀JSON('lastResult');
    var 框 = $('lastResultBox');
    if (上次 && 上次.payload && 上次.payload.seat) {
      框.hidden = false;
      var 上傳字 = 上次.upload && 上次.upload.state === 'success' ? '已寫入雲端' : '尚未上傳雲端';
      $('lastResultText').textContent = '座號 ' + 上次.payload.seat + ' 號上次交卷：' + 上次.payload.totalScore + ' 分（' + 上傳字 + '）';
    } else {
      框.hidden = true;
    }
  }

  function 按下開始() {
    var 座 = 解析座號($('seatInput').value);
    if (!座) {
      $('seatError').textContent = '請先點選或輸入你的座號（1～99 號）喔！';
      音效.提醒();
      $('seatInput').focus();
      return;
    }
    var 暫存 = 讀暫存(座);
    if (暫存) { 更新入場狀態(); return; }
    開始測驗(座, false);
  }

  /* ---------------------------------------------------------------------
   * 十、開始／繼續測驗
   * ------------------------------------------------------------------- */
  function 開始測驗(座號, 繼續) {
    音效.取得();
    狀態.座號 = 座號;
    var 暫存 = 繼續 ? 讀暫存(座號) : null;
    if (!繼續) 刪偏好('progress.' + 座號);
    if (暫存) {
      狀態.作答 = 暫存.answers.slice();
      狀態.目前 = Math.min(Math.max(parseInt(暫存.idx, 10) || 0, 0), 總題數 - 1);
      狀態.累積毫秒 = Math.max(0, Number(暫存.elapsedMs) || 0);
      狀態.已看過場 = !!暫存.transSeen;
    } else {
      狀態.作答 = [];
      for (var i = 0; i < 總題數; i++) 狀態.作答.push(null);
      狀態.目前 = 0;
      狀態.累積毫秒 = 0;
      狀態.已看過場 = false;
    }
    狀態.本次開始 = Date.now();
    狀態.結果 = null;
    寫偏好('lastSeat', 座號);
    顯示畫面('quiz');
    渲染題目(false, true);
    音效.過關();
    存暫存();
  }

  /* ---------------------------------------------------------------------
   * 十一、闖關地圖與題目渲染
   * ------------------------------------------------------------------- */
  function 建立地圖節點() {
    [['tf', 'stageNodes1'], ['mc', 'stageNodes2']].forEach(function (組) {
      var 清單 = $(組[1]);
      清空(清單);
      單元清單.forEach(function (u) {
        var 索引們 = (群組[組[0]] && 群組[組[0]][u.id]) || [];
        var li = 建立('li');
        var b = 建立('button', 'node');
        b.type = 'button';
        b.setAttribute('data-u', String(u.id));
        b.setAttribute('data-type', 組[0]);
        b.setAttribute('aria-label', (組[0] === 'tf' ? '第一關' : '第二關') + ' 單元' + 中文數字[u.id] + ' ' + u.title);
        var 點 = 建立('span', 'node-dot');
        放入SVG(點, 徽章SVG(u.id));
        b.appendChild(點);
        b.appendChild(建立('span', 'node-name', '單元' + 中文數字[u.id]));
        b.appendChild(建立('span', 'node-count', '0/' + 索引們.length));
        b.addEventListener('click', function () {
          if (!索引們.length) return;
          var 目標 = 索引們[0];
          for (var i = 0; i < 索引們.length; i++) {
            if (狀態.作答[索引們[i]] === null) { 目標 = 索引們[i]; break; }
          }
          跳到(目標);
        });
        li.appendChild(b);
        清單.appendChild(li);
      });
    });
  }

  function 更新地圖() {
    var 目前題 = 題目[狀態.目前];
    var 已答 = 已作答數();
    $('progressText').textContent = '已答 ' + 已答 + ' / ' + 總題數 + ' 題';
    $('progressFill').style.width = (已答 / 總題數 * 100) + '%';
    var 條 = $('progressBar');
    條.setAttribute('aria-valuenow', String(已答));
    條.setAttribute('aria-valuemax', String(總題數));
    $('stageRow1').classList.toggle('active', 目前題.type === 'tf');
    $('stageRow2').classList.toggle('active', 目前題.type === 'mc');
    var 節點們 = 文件.querySelectorAll('.node');
    for (var i = 0; i < 節點們.length; i++) {
      var n = 節點們[i];
      var 型 = n.getAttribute('data-type');
      var 單 = parseInt(n.getAttribute('data-u'), 10);
      var 索引們 = (群組[型] && 群組[型][單]) || [];
      var 數 = 0;
      for (var j = 0; j < 索引們.length; j++) if (狀態.作答[索引們[j]] !== null) 數++;
      n.querySelector('.node-count').textContent = 數 + '/' + 索引們.length;
      n.classList.toggle('done', 索引們.length > 0 && 數 === 索引們.length);
      n.classList.toggle('current', 型 === 目前題.type && 單 === 目前題.unit);
    }
  }

  function 更新作答按鈕() {
    var 值 = 狀態.作答[狀態.目前];
    var 按鈕們 = $('answers').querySelectorAll('.ans');
    for (var i = 0; i < 按鈕們.length; i++) {
      var 選項值 = 按鈕們[i].getAttribute('data-value');
      var q = 題目[狀態.目前];
      var 此值 = q.type === 'tf' ? (選項值 === 'true') : parseInt(選項值, 10);
      按鈕們[i].setAttribute('aria-checked', (值 !== null && 值 === 此值) ? 'true' : 'false');
    }
    $('qTip').textContent = 值 === null
      ? '請點選一個答案喔！'
      : '答案記下來囉！按「下一題」繼續，想改答案再點別的選項就可以。';
  }

  var 上一個單元 = 0;

  function 渲染題目(要動畫, 不提示) {
    var q = 題目[狀態.目前];
    var 單元 = 取單元(q.unit);
    套用主題(q.unit);

    放入SVG($('qBadge'), 徽章SVG(q.unit));
    $('qUnit').textContent = '單元' + 中文數字[q.unit] + '〈' + 單元.title + '〉' + (單元.pages ? '　' + 單元.pages : '');
    var 號 = $('qNum');
    號.textContent = '第 ' + q.no + ' 題 ';
    var 小 = 建立('small', '', '/ ' + 總題數);
    號.appendChild(小);
    $('qType').textContent = q.type === 'tf' ? '是非題' : '選擇題';
    $('qText').textContent = q.question;

    var 區 = $('answers');
    清空(區);
    區.className = 'answers ' + q.type;
    區.setAttribute('role', 'radiogroup');
    區.setAttribute('aria-label', '請選擇答案');

    if (q.type === 'tf') {
      [[true, '正確', '○', 圖示_圓圈, 'tf-true'], [false, '錯誤', '╳', 圖示_叉叉, 'tf-false']].forEach(function (項) {
        var b = 建立('button', 'ans ' + 項[4]);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', 'false');
        b.setAttribute('data-value', String(項[0]));
        b.setAttribute('aria-label', 項[2] + ' ' + 項[1]);
        var 標 = 建立('span', 'ans-mark');
        放入SVG(標, 項[3]);
        b.appendChild(標);
        b.appendChild(建立('span', 'ans-text', 項[2] + ' ' + 項[1]));
        b.addEventListener('click', function () { 選擇答案(項[0]); });
        區.appendChild(b);
      });
    } else {
      var 字母 = ['A', 'B', 'C', 'D', 'E', 'F'];
      q.options.forEach(function (文字, i) {
        var b = 建立('button', 'ans');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', 'false');
        b.setAttribute('data-value', String(i));
        b.appendChild(建立('span', 'ans-mark', 字母[i]));
        b.appendChild(建立('span', 'ans-text', 文字));
        b.addEventListener('click', function () { 選擇答案(i); });
        區.appendChild(b);
      });
    }
    更新作答按鈕();
    更新地圖();

    // 下一題／交卷按鈕
    var 最後 = 狀態.目前 === 總題數 - 1;
    var 下 = $('btnNext');
    下.textContent = 最後 ? '🚀 檢查並交卷' : '下一題 →';
    下.classList.toggle('submit', 最後);
    $('btnPrev').disabled = 狀態.目前 === 0;
    $('chkAutoNext').checked = 狀態.自動下一題;

    if (要動畫) {
      var 卡 = $('questionCard');
      卡.classList.remove('swap'); void 卡.offsetWidth; 卡.classList.add('swap');
    }
    if (!不提示 && 上一個單元 && 上一個單元 !== q.unit) {
      顯示提示('🚩 進入單元' + 中文數字[q.unit] + '〈' + 單元.title + '〉');
    }
    上一個單元 = q.unit;
  }

  /* ---------------------------------------------------------------------
   * 十二、作答與導覽（絕不顯示對錯）
   * ------------------------------------------------------------------- */
  function 取消自動跳題() {
    if (狀態.自動計時器) { clearTimeout(狀態.自動計時器); 狀態.自動計時器 = null; }
  }

  function 選擇答案(值) {
    if (狀態.畫面 !== 'quiz') return;
    取消自動跳題();
    狀態.作答[狀態.目前] = 值;
    存暫存();
    音效.選取();
    更新作答按鈕();
    更新地圖();
    var 被選 = $('answers').querySelector('.ans[aria-checked="true"]');
    if (被選) { 被選.classList.remove('pop'); void 被選.offsetWidth; 被選.classList.add('pop'); }
    if (狀態.自動下一題 && 狀態.目前 < 總題數 - 1) {
      var 當時題 = 狀態.目前;
      狀態.自動計時器 = setTimeout(function () {
        狀態.自動計時器 = null;
        if (狀態.畫面 === 'quiz' && 狀態.目前 === 當時題 && !有彈窗開啟()) 下一題();
      }, 1100);
    }
  }

  function 跳到(索引, 靜音) {
    索引 = Math.min(Math.max(索引, 0), 總題數 - 1);
    取消自動跳題();
    var 換題 = 索引 !== 狀態.目前;
    狀態.目前 = 索引;
    if (!靜音 && 換題) 音效.換題();
    渲染題目(換題);
    存暫存();
  }

  function 上一題() { if (狀態.目前 > 0) 跳到(狀態.目前 - 1); }

  function 下一題() {
    if (狀態.目前 >= 總題數 - 1) { 開始交卷流程(); return; }
    取消自動跳題();
    var 現在 = 題目[狀態.目前], 下個 = 題目[狀態.目前 + 1];
    if (現在.type === 'tf' && 下個.type === 'mc' && !狀態.已看過場) {
      顯示過場();
      return;
    }
    跳到(狀態.目前 + 1);
  }

  function 顯示過場() {
    $('transText').textContent = '已完成全部 ' + 是非題數 + ' 題是非題，準備進入「選擇大挑戰」！';
    放入SVG($('transArt'), 過場插圖());
    狀態.對話還原焦點 = 文件.activeElement;
    $('transitionOverlay').hidden = false;
    音效.過關();
    彩帶(60, 1800);
    $('btnTransGo').focus();
  }

  function 離開過場() {
    $('transitionOverlay').hidden = true;
    狀態.已看過場 = true;
    跳到(狀態.目前 + 1, true);
    音效.按鈕();
  }

  /* ---------------------------------------------------------------------
   * 十三、答題總覽
   * ------------------------------------------------------------------- */
  function 開啟總覽() {
    音效.按鈕();
    取消自動跳題();
    渲染總覽();
    開彈窗('overviewModal');
    $('btnOverviewBack').focus();
  }

  function 渲染總覽() {
    var 已答 = 已作答數();
    $('overviewSub').textContent = '已答 ' + 已答 + ' / ' + 總題數 + ' 題' +
      (已答 < 總題數 ? '，還有 ' + (總題數 - 已答) + ' 題還沒作答。點任一題號可以直接跳過去。' : '，全部都答完囉！可以放心交卷。');
    var 本體 = $('overviewBody');
    清空(本體);
    [['tf', '第一關：是非大考驗（1–25）'], ['mc', '第二關：選擇大挑戰（26–50）']].forEach(function (關) {
      var 區 = 建立('section', 'ov-section');
      區.appendChild(建立('h3', '', 關[1]));
      單元清單.forEach(function (u) {
        var 索引們 = (群組[關[0]] && 群組[關[0]][u.id]) || [];
        if (!索引們.length) return;
        var 列 = 建立('div', 'ov-unit');
        列.setAttribute('data-u', String(u.id));
        var 名 = 建立('div', 'ov-unit-name');
        var 圖 = 建立('span');
        放入SVG(圖, 徽章SVG(u.id));
        名.appendChild(圖);
        名.appendChild(建立('span', '', '單元' + 中文數字[u.id] + ' ' + u.title));
        列.appendChild(名);
        var 格 = 建立('div', 'ov-cells');
        索引們.forEach(function (i) {
          var b = 建立('button', 'ov-cell', String(題目[i].no));
          b.type = 'button';
          var 答了 = 狀態.作答[i] !== null;
          if (答了) b.classList.add('answered');
          if (i === 狀態.目前) b.classList.add('current');
          b.setAttribute('aria-label', '第 ' + 題目[i].no + ' 題' + (答了 ? '，已作答' : '，未作答'));
          b.addEventListener('click', function () {
            關彈窗('overviewModal');
            跳到(i);
          });
          格.appendChild(b);
        });
        列.appendChild(格);
        區.appendChild(列);
      });
      本體.appendChild(區);
    });
  }

  /* ---------------------------------------------------------------------
   * 十四、交卷檢查、批改
   * ------------------------------------------------------------------- */
  function 開始交卷流程() {
    取消自動跳題();
    var 漏答 = [];
    for (var i = 0; i < 總題數; i++) if (狀態.作答[i] === null) 漏答.push(i);

    if (漏答.length > 0) {
      音效.提醒();
      顯示對話({
        標題: '還有 ' + 漏答.length + ' 題沒有作答喔！', 圖示: 'warn',
        內容: function (節) {
          節.appendChild(建立('p', '', '點一下題號，就可以直接跳去補答：'));
          var 區 = 建立('div', 'missing-chips');
          漏答.forEach(function (idx) {
            var b = 建立('button', 'chip-no', String(題目[idx].no));
            b.type = 'button';
            b.setAttribute('aria-label', '前往第 ' + 題目[idx].no + ' 題');
            b.addEventListener('click', function () { 關對話(); 跳到(idx); });
            區.appendChild(b);
          });
          節.appendChild(區);
        },
        按鈕: [
          { 文字: '📝 去補答第一個漏掉的題目', 類別: 'btn-primary', 動作: function () { 跳到(漏答[0]); } }
        ]
      });
      return;
    }

    顯示對話({
      標題: '要交卷了嗎？', 圖示: 'ask',
      內容: function (節) {
        節.textContent = '座號 ' + 狀態.座號 + ' 號，' + 總題數 + ' 題都答完囉！確定要交卷看分數嗎？';
      },
      按鈕: [
        { 文字: '再檢查一下', 類別: 'btn-ghost' },
        { 文字: '🚀 確定交卷', 類別: 'btn-primary', 動作: 確認交卷 }
      ]
    });
  }

  /** 統一批改：每題固定 2 分（correctCount * 2），組出與後端契約一致的 payload */
  function 批改() {
    var 明細 = [], 錯題 = [];
    var 單元分 = { U1: 0, U2: 0, U3: 0, U4: 0, U5: 0 };
    var tf對 = 0, mc對 = 0;
    題目.forEach(function (q, i) {
      var 使用者 = 狀態.作答[i];
      var 正確 = (使用者 === q.answer);
      if (正確) {
        if (q.type === 'tf') tf對++; else mc對++;
        單元分['U' + q.unit] = (單元分['U' + q.unit] || 0) + 每題分數;
      } else {
        錯題.push(q.no);
      }
      明細.push({ no: q.no, unit: q.unit, type: q.type, userAnswer: 使用者, correctAnswer: q.answer, isCorrect: 正確 });
    });
    var 答對 = tf對 + mc對;
    return {
      action: 'submitScore',
      examTitle: 測驗標題,
      seat: String(狀態.座號),
      submittedAt: new Date().toISOString(),
      totalScore: 答對 * 每題分數,
      maxScore: 滿分,
      correctCount: 答對,
      totalQuestions: 總題數,
      tfScore: tf對 * 每題分數,
      tfCorrect: tf對,
      mcScore: mc對 * 每題分數,
      mcCorrect: mc對,
      unitScores: 單元分,
      durationSeconds: 目前耗時秒(),
      wrongQuestionNos: 錯題,
      answers: 明細
    };
  }

  function 確認交卷() {
    取消自動跳題();
    var payload = 批改();
    狀態.結果 = payload;
    狀態.上傳 = { state: 'none' };
    刪偏好('progress.' + 狀態.座號);
    刷新入場標記();
    儲存上次成績();
    狀態.本次開始 = 0;
    顯示畫面('result');
    渲染結果(payload, true);
    執行上傳(payload);
  }

  function 儲存上次成績() {
    if (!狀態.結果) return;
    寫偏好('lastResult', JSON.stringify({ payload: 狀態.結果, upload: 狀態.上傳 }));
  }

  function 還原上次成績() {
    var 上次 = 讀JSON('lastResult');
    if (!上次 || !上次.payload || !Array.isArray(上次.payload.answers)) return;
    狀態.座號 = String(上次.payload.seat);
    狀態.結果 = 上次.payload;
    狀態.上傳 = 上次.upload && 上次.upload.state === 'success' ? 上次.upload : { state: 'none' };
    顯示畫面('result');
    渲染結果(上次.payload, false);
    if (狀態.上傳.state !== 'success' && 設定.getGasUrl()) {
      // 尚未成功上傳過，這次嘗試補傳
      執行上傳(上次.payload);
    }
  }

  /* ---------------------------------------------------------------------
   * 十五、成績結算畫面
   * ------------------------------------------------------------------- */
  function 取稱號(分) {
    if (分 >= 100) return { 稱號: '🏆 綜合小博士（滿分！）', 訊息: '全部答對，你太厲害了！老師為你鼓掌！', 色: { 底: '#fff3c4', 主: '#ffc933', 邊: '#c98a00' }, 高: true };
    if (分 >= 90) return { 稱號: '🎓 綜合小博士', 訊息: '好棒好棒！課本內容你幾乎都記住了！', 色: { 底: '#fff3c4', 主: '#ffc933', 邊: '#c98a00' }, 高: true };
    if (分 >= 80) return { 稱號: '🌟 綜合達人', 訊息: '很厲害喔！再複習一下錯的題目就更完美了！', 色: { 底: '#e3f1ff', 主: '#8fc7ff', 邊: '#2a73b8' }, 高: true };
    if (分 >= 70) return { 稱號: '🚀 進步之星', 訊息: '做得不錯！看看詳解，下次一定更進步！', 色: { 底: '#e3f8de', 主: '#86d977', 邊: '#2b8326' }, 高: true };
    return { 稱號: '💪 加油小勇士', 訊息: '沒關係，每一次練習都在變強！看看詳解再挑戰一次吧！', 色: { 底: '#ffe9d4', 主: '#ffb36b', 邊: '#c25f0a' }, 高: false };
  }

  function 答案文字(q, 值) {
    if (q.type === 'tf') return 值 === true ? '○ 正確' : (值 === false ? '╳ 錯誤' : '（未作答）');
    if (typeof 值 === 'number' && q.options[值] !== undefined) return '(' + 'ABCDEF'.charAt(值) + ') ' + q.options[值];
    return '（未作答）';
  }

  function 渲染結果(p, 要特效) {
    套用主題(0);
    var 等級 = 取稱號(p.totalScore);
    放入SVG($('resultBadge'), 獎盃SVG(等級.色));
    $('resultRank').textContent = 等級.稱號;
    $('resultMsg').textContent = 等級.訊息;
    $('resSeat').textContent = p.seat;
    $('resCorrect').textContent = p.correctCount;
    $('resDuration').textContent = 格式化耗時(p.durationSeconds);
    $('resTf').textContent = p.tfScore;
    $('resMc').textContent = p.mcScore;
    $('resTfDetail').textContent = '答對 ' + p.tfCorrect + ' / ' + 是非題數 + ' 題';
    $('resMcDetail').textContent = '答對 ' + p.mcCorrect + ' / ' + (總題數 - 是非題數) + ' 題';
    $('seatChipNum').textContent = p.seat;

    // 分數跳動動畫
    var 分元素 = $('scoreNum');
    var 減少動態 = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!要特效 || 減少動態) {
      分元素.textContent = p.totalScore;
    } else {
      var 起 = Date.now(), 長 = 1300;
      (function 跳動() {
        var 比 = Math.min(1, (Date.now() - 起) / 長);
        分元素.textContent = Math.round(p.totalScore * (1 - Math.pow(1 - 比, 3)));
        if (比 < 1) requestAnimationFrame(跳動);
      })();
    }

    渲染單元長條圖(p);
    渲染上傳卡();

    狀態.詳解模式 = p.wrongQuestionNos.length > 0 ? 'wrong' : 'all';
    渲染詳解();

    if (要特效) {
      音效.結算(等級.高);
      彩帶(等級.高 ? 220 : 90, 等級.高 ? 4200 : 2600);
    }
  }

  function 渲染單元長條圖(p) {
    var 圖 = $('unitChart');
    清空(圖);
    var 分們 = 單元清單.map(function (u) { return p.unitScores['U' + u.id] || 0; });
    var 單元滿分們 = 單元清單.map(function (u) {
      var tf數 = (群組.tf && 群組.tf[u.id] ? 群組.tf[u.id].length : 0);
      var mc數 = (群組.mc && 群組.mc[u.id] ? 群組.mc[u.id].length : 0);
      return (tf數 + mc數) * 每題分數 || 20;
    });
    var 最高 = Math.max.apply(null, 分們), 最低 = Math.min.apply(null, 分們);
    var 有差異 = 最高 !== 最低;
    var 長條們 = [];
    單元清單.forEach(function (u, i) {
      var 單元滿分 = 單元滿分們[i];
      var 列 = 建立('div', 'bar-row');
      列.setAttribute('data-u', String(u.id));
      var 名 = 建立('div', 'bar-name');
      var 圖示 = 建立('span');
      放入SVG(圖示, 徽章SVG(u.id));
      名.appendChild(圖示);
      var 文 = 建立('span', '', '單元' + 中文數字[u.id] + ' ' + u.title);
      名.appendChild(文);
      if (有差異 && 分們[i] === 最高) 名.appendChild(建立('span', 'bar-tag best', '最拿手'));
      if (有差異 && 分們[i] === 最低 && 最低 < 單元滿分) 名.appendChild(建立('span', 'bar-tag weak', '需複習'));
      列.appendChild(名);
      var 軌 = 建立('div', 'bar-track');
      軌.setAttribute('role', 'img');
      軌.setAttribute('aria-label', '單元' + 中文數字[u.id] + ' ' + 分們[i] + ' 分，滿分 ' + 單元滿分 + ' 分');
      var 填 = 建立('div', 'bar-fill');
      軌.appendChild(填);
      列.appendChild(軌);
      列.appendChild(建立('div', 'bar-score', 分們[i] + '/' + 單元滿分));
      圖.appendChild(列);
      長條們.push([填, Math.min(100, 分們[i] / 單元滿分 * 100)]);
    });
    setTimeout(function () { 長條們.forEach(function (x) { x[0].style.width = x[1] + '%'; }); }, 80);

    var 摘要 = $('chartSummary');
    var 全滿分 = 單元清單.every(function (u, i) { return 分們[i] >= 單元滿分們[i]; });
    if (全滿分) {
      摘要.textContent = '🎉 五個單元全部滿分，太完美了！';
    } else if (!有差異) {
      摘要.textContent = '五個單元表現很平均，看看詳解把錯的觀念補起來吧！';
    } else {
      var 拿手 = [], 複習 = [];
      單元清單.forEach(function (u, i) {
        if (分們[i] === 最高) 拿手.push('單元' + 中文數字[u.id] + '〈' + u.title + '〉');
        if (分們[i] === 最低) 複習.push('單元' + 中文數字[u.id] + '〈' + u.title + '〉');
      });
      摘要.textContent = '⭐ 最拿手：' + 拿手.join('、') + '（' + 最高 + ' 分）。　📚 建議複習：' + 複習.join('、') + '（' + 最低 + ' 分）。';
    }
  }

  /* ---------- 詳解 ---------- */
  function 渲染詳解() {
    var p = 狀態.結果;
    if (!p) return;
    var 錯數 = p.wrongQuestionNos.length;
    var 模式 = 狀態.詳解模式;
    $('tabWrong').setAttribute('aria-selected', String(模式 === 'wrong'));
    $('tabAll').setAttribute('aria-selected', String(模式 === 'all'));
    var 提示 = $('reviewNotice');
    if (錯數 === 0) {
      提示.hidden = false;
      提示.textContent = '🎉 太厲害了，50 題全部答對！下面是全部題目的詳解，可以複習看看。';
    } else {
      提示.hidden = true;
    }
    var 清單 = $('reviewList');
    清空(清單);
    p.answers.forEach(function (a) {
      if (模式 === 'wrong' && a.isCorrect) return;
      var q = 題目[a.no - 1];
      if (!q) return;
      var 項 = 建立('li', 'rv-item ' + (a.isCorrect ? 'right' : 'wrong'));
      項.setAttribute('data-u', String(q.unit));

      var 頂 = 建立('div', 'rv-top');
      頂.appendChild(建立('span', 'rv-no', '第 ' + q.no + ' 題'));
      頂.appendChild(建立('span', 'rv-tag', '單元' + 中文數字[q.unit] + '〈' + 取單元(q.unit).title + '〉'));
      頂.appendChild(建立('span', 'rv-tag', q.type === 'tf' ? '是非題' : '選擇題'));
      if (q.page) 頂.appendChild(建立('span', 'rv-tag', '📖 ' + q.page));
      頂.appendChild(建立('span', 'rv-result', a.isCorrect ? '✅ 答對了' : '❌ 答錯了'));
      項.appendChild(頂);

      項.appendChild(建立('p', 'rv-q', q.question));

      if (q.type === 'mc') {
        var 選項們 = 建立('ul', 'rv-opts');
        q.options.forEach(function (文字, i) {
          var li = 建立('li');
          var 是正解 = (i === q.answer), 是我的 = (i === a.userAnswer);
          if (是正解) li.classList.add('is-right');
          else if (是我的) li.classList.add('is-mine-wrong');
          li.appendChild(建立('span', '', '(' + 'ABCDEF'.charAt(i) + ')'));
          li.appendChild(建立('span', '', 文字));
          if (是正解 && 是我的) li.appendChild(建立('span', 'opt-note', '你的答案 ✔ 正確答案'));
          else if (是正解) li.appendChild(建立('span', 'opt-note', '✔ 正確答案'));
          else if (是我的) li.appendChild(建立('span', 'opt-note', '你的答案'));
          選項們.appendChild(li);
        });
        項.appendChild(選項們);
      } else {
        var 比 = 建立('div', 'rv-ans');
        var 我 = 建立('div', 'mine');
        我.appendChild(建立('small', '', '你的答案'));
        我.appendChild(建立('span', '', 答案文字(q, a.userAnswer)));
        var 正 = 建立('div', 'right-ans');
        正.appendChild(建立('small', '', '正確答案'));
        正.appendChild(建立('span', '', 答案文字(q, q.answer)));
        比.appendChild(我); 比.appendChild(正);
        項.appendChild(比);
      }

      if (q.explanation) {
        var 解 = 建立('div', 'rv-explain');
        解.appendChild(建立('b', '', '💡 詳解：'));
        解.appendChild(文件.createTextNode(q.explanation));
        項.appendChild(解);
      }
      if (q.sourceQuote) {
        項.appendChild(建立('p', 'rv-quote', '📚 課本依據：' + q.sourceQuote));
      }
      清單.appendChild(項);
    });
    if (!清單.firstChild) {
      var 空 = 建立('li', 'rv-item right');
      空.appendChild(建立('p', 'rv-q', '這裡沒有要顯示的題目囉！'));
      清單.appendChild(空);
    }
  }

  /* ---------------------------------------------------------------------
   * 十六、雲端上傳（Google 試算表）
   * ------------------------------------------------------------------- */
  function 設定上傳狀態(物件) {
    狀態.上傳 = 物件;
    渲染上傳卡();
    儲存上次成績();
  }

  function 渲染上傳卡() {
    var 卡 = $('cloudCard');
    var u = 狀態.上傳 || { state: 'none' };
    var 狀 = u.state;
    var 圖 = $('cloudIcon'), 標 = $('cloudTitle'), 細 = $('cloudDetail'), 重試 = $('btnRetryUpload');
    清空(圖);
    重試.hidden = true;
    卡.setAttribute('data-state', 狀);
    if (狀 === 'uploading') {
      圖.appendChild(建立('div', 'spinner'));
      標.textContent = '正在將成績寫入老師的雲端試算表...';
      細.textContent = '請稍等一下，先不要關掉這個頁面喔！';
    } else if (狀 === 'success') {
      圖.textContent = '✅';
      標.textContent = '✅ 成績已成功寫入雲端試算表！';
      var 補充 = [];
      if (u.row) 補充.push('寫入第 ' + u.row + ' 列');
      if (u.serverTime) 補充.push('伺服器時間：' + u.serverTime);
      細.textContent = 補充.length ? 補充.join('　｜　') : '老師已經可以在試算表看到你的成績了。';
    } else if (狀 === 'error') {
      圖.textContent = '❌';
      標.textContent = '❌ 成績還沒有寫入雲端';
      細.textContent = (u.message || '連線失敗') + '　你的成績還保留在這台裝置，可按下面按鈕重新上傳，或先下載 CSV 備份交給老師。';
      重試.textContent = '🔄 重新上傳雲端';
      重試.hidden = false;
    } else {
      圖.textContent = '⚠️';
      標.textContent = '⚠️ 尚未設定雲端試算表網址，目前為本機練習模式。';
      細.textContent = '老師可點右上角『教師雲端設定』貼上網址。成績目前只存在這台裝置，建議先下載 CSV 備份。';
      if (設定.getGasUrl() && 狀態.結果) {
        重試.textContent = '☁️ 立即上傳雲端';
        重試.hidden = false;
      }
    }
  }

  function 執行上傳(payload) {
    var 網址 = 設定.getGasUrl();
    if (!網址) { 設定上傳狀態({ state: 'none' }); return; }
    if (狀態.上傳中) return;
    狀態.上傳中 = true;
    設定上傳狀態({ state: 'uploading' });

    var 控制器 = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var 逾時 = setTimeout(function () { if (控制器) 控制器.abort(); }, 設定.UPLOAD_TIMEOUT_MS || 25000);
    var 同一份 = function () { return 狀態.結果 && 狀態.結果.submittedAt === payload.submittedAt; };

    var 選項 = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    };
    if (控制器) 選項.signal = 控制器.signal;

    fetch(網址, 選項)
      .then(function (res) {
        if (!res.ok) throw new Error('伺服器回應 HTTP ' + res.status);
        return res.text();
      })
      .then(function (文字) {
        var 資 = null;
        try { 資 = JSON.parse(文字); } catch (e) { /* 下方處理 */ }
        if (!資) throw new Error('雲端回應格式不正確，請老師確認部署時「誰可以存取」設為「所有人」。');
        if (資.status !== 'ok') throw new Error(資.message || '雲端回報寫入失敗。');
        return 資;
      })
      .then(function (資) {
        clearTimeout(逾時);
        狀態.上傳中 = false;
        音效.成功();
        if (同一份()) 設定上傳狀態({ state: 'success', row: 資.row || null, serverTime: 資.serverTime || '' });
      })
      .catch(function (錯) {
        clearTimeout(逾時);
        狀態.上傳中 = false;
        var 訊息 = (錯 && 錯.name === 'AbortError') ? '連線逾時了。'
          : (錯 && 錯.name === 'TypeError') ? '網路連不上或雲端網址不正確。'
          : (錯 && 錯.message) || '發生未知錯誤。';
        if (同一份()) 設定上傳狀態({ state: 'error', message: 訊息 });
      });
  }

  /* ---------------------------------------------------------------------
   * 十七、CSV 本機備份
   * ------------------------------------------------------------------- */
  function CSV欄位(值) {
    return '"' + String(值 === null || 值 === undefined ? '' : 值).replace(/"/g, '""') + '"';
  }

  function 下載CSV() {
    var p = 狀態.結果;
    if (!p) return;
    var 列 = [];
    function 加(陣列) { 列.push(陣列.map(CSV欄位).join(',')); }
    var 交卷時間 = new Date(p.submittedAt || Date.now());
    var 台灣時間 = 交卷時間.getFullYear() + '-' + 補零(交卷時間.getMonth() + 1) + '-' + 補零(交卷時間.getDate()) +
      ' ' + 補零(交卷時間.getHours()) + ':' + 補零(交卷時間.getMinutes()) + ':' + 補零(交卷時間.getSeconds());
    var 錯題字 = p.wrongQuestionNos.length > 0 ? p.wrongQuestionNos.join(', ') : '全對！';

    // 第一、二列完全對齊 Google 試算表「綜合3上測驗成績」的 14 欄表頭，方便老師直接貼上彙整
    加(['交卷時間', '座號', '總分', '答對題數', '是非題得分', '選擇題得分',
        '單元一得分', '單元二得分', '單元三得分', '單元四得分', '單元五得分',
        '作答耗時(秒)', '錯題題號', '作答明細JSON']);
    加([
      台灣時間,
      p.seat,
      p.totalScore,
      p.correctCount + ' / ' + p.totalQuestions,
      p.tfScore,
      p.mcScore,
      p.unitScores.U1 || 0,
      p.unitScores.U2 || 0,
      p.unitScores.U3 || 0,
      p.unitScores.U4 || 0,
      p.unitScores.U5 || 0,
      p.durationSeconds,
      錯題字,
      JSON.stringify(p.answers)
    ]);

    // 空一列後附上易讀的逐題作答明細表
    列.push('');
    加(['題號', '單元', '題型', '課本頁碼', '你的答案', '正確答案', '對錯']);
    p.answers.forEach(function (a) {
      var q = 題目[a.no - 1];
      加([
        a.no,
        '單元' + 中文數字[a.unit] + '〈' + 取單元(a.unit).title + '〉',
        a.type === 'tf' ? '是非題' : '選擇題',
        (q && q.page) || '',
        答案文字(q, a.userAnswer),
        答案文字(q, a.correctAnswer),
        a.isCorrect ? '對' : '錯'
      ]);
    });
    var 內容 = '\ufeff' + 列.join('\r\n');
    var 時間 = new Date();
    var 檔名 = '綜合3上成績_座號' + p.seat + '_' + 時間.getFullYear() + 補零(時間.getMonth() + 1) + 補零(時間.getDate()) + '-' + 補零(時間.getHours()) + 補零(時間.getMinutes()) + '.csv';
    try {
      var blob = new Blob([內容], { type: 'text/csv;charset=utf-8' });
      var 網址 = URL.createObjectURL(blob);
      var a = 文件.createElement('a');
      a.href = 網址; a.download = 檔名;
      文件.body.appendChild(a); a.click(); 文件.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(網址); }, 2000);
      音效.成功();
    } catch (e) {
      顯示對話({ 標題: '下載失敗', 圖示: 'warn', 內容: function (n) { n.textContent = '這個瀏覽器無法下載檔案，請老師協助用截圖保存成績。'; }, 按鈕: [{ 文字: '知道了', 類別: 'btn-primary' }] });
    }
  }

  /* ---------------------------------------------------------------------
   * 十八、再挑戰一次
   * ------------------------------------------------------------------- */
  function 再挑戰() {
    var 執行 = function () {
      刪偏好('lastResult');
      狀態.結果 = null;
      狀態.上傳 = { state: 'none' };
      狀態.作答 = [];
      var 舊座 = 狀態.座號;
      上一個單元 = 0;
      顯示畫面('welcome');
      $('seatInput').value = 舊座 || '';
      刷新入場標記();
      更新入場狀態();
    };
    if (狀態.上傳.state === 'success' || !狀態.結果) { 執行(); return; }
    顯示對話({
      標題: '成績還沒有上傳喔！', 圖示: 'warn',
      內容: function (節) {
        節.textContent = 狀態.上傳.state === 'uploading'
          ? '成績正在上傳中，現在離開可能會傳不完整。確定要重新挑戰嗎？'
          : '這次的成績還沒寫入雲端。建議先下載 CSV 備份，或請老師設定雲端網址。確定要重新挑戰嗎？';
      },
      按鈕: [
        { 文字: '先留在這裡', 類別: 'btn-ghost' },
        { 文字: '確定重新挑戰', 類別: 'btn-primary', 動作: 執行 }
      ]
    });
  }

  /* ---------------------------------------------------------------------
   * 十九、教師雲端設定
   * ------------------------------------------------------------------- */
  function 設定訊息(類別, 文字) {
    var 元素 = $('settingsState');
    元素.className = 'settings-state ' + (類別 || '');
    元素.textContent = 文字 || '';
  }

  function 更新分享連結() {
    var 輸入 = $('gasUrlInput').value.trim();
    $('shareLinkInput').value = 設定.buildShareLink(設定.isValidUrl(輸入) ? 輸入 : '');
  }

  function 開啟設定() {
    音效.按鈕();
    $('gasUrlInput').value = 設定.getGasUrl();
    設定訊息('', 設定.getGasUrl() ? '目前已設定雲端網址。' : '目前尚未設定雲端網址（本機練習模式）。');
    更新分享連結();
    開彈窗('settingsModal');
    $('gasUrlInput').focus();
  }

  function 儲存網址() {
    var 值 = $('gasUrlInput').value.trim();
    if (值 && !設定.isValidUrl(值)) {
      設定訊息('err', '❌ 網址格式不正確，請貼上以 https:// 開頭的 Web App 網址。');
      音效.提醒();
      return false;
    }
    設定.setGasUrl(值);
    更新分享連結();
    設定訊息('ok', 值 ? '✅ 已儲存雲端網址。' : '已清除雲端網址（本機練習模式）。');
    音效.成功();
    if (狀態.畫面 === 'result') 渲染上傳卡();
    return true;
  }

  function 測試連線() {
    var 值 = $('gasUrlInput').value.trim();
    if (!設定.isValidUrl(值)) {
      設定訊息('err', '❌ 請先貼上有效的 Web App 網址（https:// 開頭）。');
      return;
    }
    設定訊息('wait', '⏳ 正在測試連線，請稍等...');
    var 控制器 = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var 計時 = setTimeout(function () { if (控制器) 控制器.abort(); }, 15000);
    fetch(值, 控制器 ? { method: 'GET', signal: 控制器.signal } : { method: 'GET' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (文字) {
        clearTimeout(計時);
        var 資 = null;
        try { 資 = JSON.parse(文字); } catch (e) { /* 下方處理 */ }
        if (資 && 資.status === 'ok') {
          設定訊息('ok', '✅ 連線成功！' + (資.sheetName ? '工作表：' + 資.sheetName + '。' : '') + (資.serverTime ? '伺服器時間：' + 資.serverTime : ''));
          音效.成功();
        } else {
          設定訊息('err', '❌ 有連到網址，但回應不是預期的格式。請確認部署時「誰可以存取」設為「所有人」。');
        }
      })
      .catch(function (錯) {
        clearTimeout(計時);
        設定訊息('err', '❌ 連線失敗：' + (錯 && 錯.name === 'AbortError' ? '逾時' : '網路連不上或網址不正確') + '。');
      });
  }

  function 複製連結() {
    var 輸入 = $('shareLinkInput');
    var 文字 = 輸入.value;
    var 完成 = function () { 設定訊息('ok', '✅ 已複製班級測驗分享連結！貼給學生就能用了。'); 音效.成功(); };
    var 備用 = function () {
      輸入.focus(); 輸入.select();
      try { 文件.execCommand('copy') ? 完成() : 設定訊息('err', '請手動選取上方連結複製。'); }
      catch (e) { 設定訊息('err', '請手動選取上方連結複製。'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(文字).then(完成, 備用);
    } else {
      備用();
    }
  }

  /* ---------------------------------------------------------------------
   * 二十、彩帶特效（Canvas）
   * ------------------------------------------------------------------- */
  var 彩帶狀態 = { 粒子: [], 動畫: null };

  function 彩帶(數量, 毫秒) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var 畫布 = $('confettiCanvas');
    var 比 = Math.min(window.devicePixelRatio || 1, 2);
    畫布.width = window.innerWidth * 比;
    畫布.height = window.innerHeight * 比;
    var ctx = 畫布.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(比, 0, 0, 比, 0, 0);
    var 顏色 = ['#ff8a1f', '#2d9cf0', '#43b43b', '#ee4747', '#8b57de', '#ffd23f', '#ff6fa5'];
    var 寬 = window.innerWidth;
    for (var i = 0; i < 數量; i++) {
      彩帶狀態.粒子.push({
        x: Math.random() * 寬, y: -20 - Math.random() * window.innerHeight * 0.6,
        w: 8 + Math.random() * 8, h: 12 + Math.random() * 10,
        vx: -1.5 + Math.random() * 3, vy: 2 + Math.random() * 3.5,
        rot: Math.random() * 6.28, vr: -0.2 + Math.random() * 0.4,
        色: 顏色[(Math.random() * 顏色.length) | 0], 圓: Math.random() < 0.3
      });
    }
    var 結束 = Date.now() + 毫秒;
    if (彩帶狀態.動畫) return; // 已在播放，粒子已追加
    (function 畫() {
      ctx.clearRect(0, 0, 畫布.width, 畫布.height);
      var 高 = window.innerHeight;
      彩帶狀態.粒子 = 彩帶狀態.粒子.filter(function (p) { return p.y < 高 + 30; });
      彩帶狀態.粒子.forEach(function (p) {
        p.x += p.vx + Math.sin(p.y / 40) * 0.6; p.y += p.vy; p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.色;
        if (p.圓) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, 6.28); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (彩帶狀態.粒子.length > 0 && Date.now() < 結束 + 4000) {
        彩帶狀態.動畫 = requestAnimationFrame(畫);
      } else {
        ctx.clearRect(0, 0, 畫布.width, 畫布.height);
        彩帶狀態.動畫 = null; 彩帶狀態.粒子 = [];
      }
    })();
  }

  /* ---------------------------------------------------------------------
   * 二十一、鍵盤快捷鍵
   * ------------------------------------------------------------------- */
  function 處理鍵盤(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!$('dialogModal').hidden) { 關對話(); return; }
      if (!$('overviewModal').hidden) { 關彈窗('overviewModal'); return; }
      if (!$('settingsModal').hidden) { 關彈窗('settingsModal'); return; }
      return;
    }
    if (狀態.畫面 !== 'quiz' || 有彈窗開啟()) return;
    var 目標 = e.target;
    if (目標 && (目標.tagName === 'INPUT' || 目標.tagName === 'TEXTAREA' || 目標.isContentEditable)) return;

    var 鍵 = e.key;
    if (鍵 === 'ArrowLeft') { e.preventDefault(); 上一題(); return; }
    if (鍵 === 'ArrowRight') { e.preventDefault(); 下一題(); return; }
    var q = 題目[狀態.目前];
    if (q.type === 'tf') {
      if (鍵 === 'o' || 鍵 === 'O' || 鍵 === '1' || 鍵 === '0') { e.preventDefault(); 選擇答案(true); }
      else if (鍵 === 'x' || 鍵 === 'X' || 鍵 === '2') { e.preventDefault(); 選擇答案(false); }
    } else {
      var 序 = -1;
      if (/^[1-9]$/.test(鍵)) 序 = parseInt(鍵, 10) - 1;
      else if (/^[a-fA-F]$/.test(鍵)) 序 = 鍵.toUpperCase().charCodeAt(0) - 65;
      if (序 >= 0 && 序 < q.options.length) { e.preventDefault(); 選擇答案(序); }
    }
  }

  /* ---------------------------------------------------------------------
   * 二十二、初始化與事件綁定
   * ------------------------------------------------------------------- */
  function 更新靜音鈕() {
    var b = $('btnMute');
    b.textContent = 音效.靜音 ? '🔇' : '🔊';
    b.setAttribute('aria-label', 音效.靜音 ? '切換音效（目前關閉）' : '切換音效（目前開啟）');
    b.setAttribute('aria-pressed', String(音效.靜音));
  }

  function 初始化() {
    文件.title = (測驗標題 || '綜合活動線上測驗') + '｜五單元闖關';
    套用主題(0);
    建立入場畫面();
    建立地圖節點();
    更新靜音鈕();

    // 預填上次使用的座號（方便同一台平板）
    var 上次座 = 解析座號(讀偏好('lastSeat'));
    if (上次座) { $('seatInput').value = 上次座; 更新入場狀態(); }

    // 第一次觸碰就喚醒音效引擎（瀏覽器規定）
    文件.addEventListener('pointerdown', function 喚醒() { 音效.取得(); 文件.removeEventListener('pointerdown', 喚醒); });

    $('btnMute').addEventListener('click', function () {
      音效.靜音 = !音效.靜音;
      寫偏好('muted', 音效.靜音 ? '1' : '0');
      更新靜音鈕();
      if (!音效.靜音) 音效.選取();
    });
    $('btnTeacher').addEventListener('click', 開啟設定);
    $('btnSettingsClose').addEventListener('click', function () { 關彈窗('settingsModal'); });
    $('btnSaveGas').addEventListener('click', 儲存網址);
    $('btnTestGas').addEventListener('click', 測試連線);
    $('btnClearGas').addEventListener('click', function () { $('gasUrlInput').value = ''; 儲存網址(); });
    $('btnCopyLink').addEventListener('click', 複製連結);
    $('gasUrlInput').addEventListener('input', 更新分享連結);

    $('btnPrev').addEventListener('click', 上一題);
    $('btnNext').addEventListener('click', function () { 音效.按鈕(); 下一題(); });
    $('btnOverview').addEventListener('click', 開啟總覽);
    $('btnOverviewClose').addEventListener('click', function () { 關彈窗('overviewModal'); });
    $('btnOverviewBack').addEventListener('click', function () { 關彈窗('overviewModal'); });
    $('btnOverviewSubmit').addEventListener('click', function () { 關彈窗('overviewModal'); 開始交卷流程(); });
    $('btnTransGo').addEventListener('click', 離開過場);
    $('chkAutoNext').addEventListener('change', function () {
      狀態.自動下一題 = this.checked;
      寫偏好('autoNext', this.checked ? '1' : '0');
      if (!this.checked) 取消自動跳題();
    });

    // 點擊背景關閉（總覽與設定）
    ['overviewModal', 'settingsModal'].forEach(function (編號) {
      $(編號).addEventListener('click', function (e) { if (e.target === this) 關彈窗(編號); });
    });

    $('tabWrong').addEventListener('click', function () { 音效.按鈕(); 狀態.詳解模式 = 'wrong'; 渲染詳解(); });
    $('tabAll').addEventListener('click', function () { 音效.按鈕(); 狀態.詳解模式 = 'all'; 渲染詳解(); });
    $('btnDownloadCsv').addEventListener('click', 下載CSV);
    $('btnRetryUpload').addEventListener('click', function () { 音效.按鈕(); if (狀態.結果) 執行上傳(狀態.結果); });
    $('btnRetry').addEventListener('click', 再挑戰);

    文件.addEventListener('keydown', 處理鍵盤);
    文件.addEventListener('visibilitychange', function () { if (文件.hidden) 存暫存(); });
    window.addEventListener('pagehide', 存暫存);
  }

  初始化();
})();
