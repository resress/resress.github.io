(() => {
  'use strict';

  const el = id => document.getElementById(id);
  const world = window.HealthWorld;
  const rules = window.HealthRules;
  let catalog;
  try {
    if (!world || !rules || !window.HealthArt) throw new Error('找不到遊戲檔案。');
    catalog = rules.compile(window.HealthBanks);
  } catch (error) {
    el('load-error').textContent = error.message + ' 請將遊戲資料夾完整解壓縮後，再開啟 index.html。';
    el('load-error').hidden = false;
    el('start-button').disabled = true;
    return;
  }

  const SAVE_KEY = 'health-guardians-adventure-v3';
  const LEGACY_SAVE_KEYS = ['health-guardians-adventure-v2', 'health-guardians-adventure-v1'];
  const canvas = el('world');
  const panel = el('panel');
  const body = el('panel-body');
  const action = el('action-button');
  const directions = new Set();
  const pointers = new Map();
  const dpad = [...document.querySelectorAll('[data-move]')];
  const keys = {
    arrowup: 'up', w: 'up', arrowleft: 'left', a: 'left',
    arrowright: 'right', d: 'right', arrowdown: 'down', s: 'down',
  };
  const circles = ['①', '②', '③', '④'];
  const sortedGear = [...rules.gear].sort((a, b) => a.level - b.level);
  let canSave = true;
  let previousSave = null;
  let adventureId = 'original';
  let save = readSave() ?? rules.emptySave();
  let stage = savedStage();
  let map;
  let player;
  let campReturn = null;
  let campCounts = {};
  let monsterViews = [];
  let bossStatus = 'none';
  let exitOpen = false;
  let started = false;
  let focus = null;
  let focusKey = '';
  let changingStage = false;
  let choosingCharacter = false;
  let messageTimer;
  let lastFrame;
  let elapsed = 0;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function button(text, onClick, primary = false) {
    const result = node('button', primary ? 'primary' : '', text);
    result.type = 'button';
    result.addEventListener('click', onClick);
    return result;
  }

  function richText(target, text, emphasis = [], glyph) {
    const marks = [...new Set([...emphasis.filter(Boolean), ...(glyph ? ['[[蔔]]'] : [])])]
      .sort((a, b) => b.length - a.length);
    if (!marks.length) {
      target.append(text);
      return;
    }
    let i = 0;
    while (i < text.length) {
      let at = text.length;
      let match = '';
      for (const mark of marks) {
        const next = text.indexOf(mark, i);
        if (next >= 0 && next < at) {
          at = next;
          match = mark;
        }
      }
      if (at > i) target.append(text.slice(i, at));
      if (match === '[[蔔]]') {
        const image = node('img', 'inline-glyph');
        image.alt = '蔔';
        image.src = glyph;
        target.append(image);
      } else if (match) {
        target.append(node('strong', '', match));
      }
      i = at + match.length;
    }
  }

  function storageWarning(text) {
    canSave = false;
    const notice = el('save-notice');
    notice.textContent = text;
    notice.classList.add('warn');
  }

  function readSave() {
    if (!canSave) return null;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const packet = JSON.parse(raw);
        if (typeof packet?.adventureId !== 'string' || !packet.current) throw new Error('Invalid adventure save');
        const active = rules.decode(catalog, JSON.stringify(packet.current));
        previousSave = packet.previous ? rules.decode(catalog, JSON.stringify(packet.previous)) : null;
        adventureId = packet.adventureId;
        return active;
      }
      for (const legacyKey of LEGACY_SAVE_KEYS) {
        const legacy = localStorage.getItem(legacyKey);
        if (legacy) return rules.decode(catalog, legacy);
      }
      return null;
    } catch {
      storageWarning('這個瀏覽器的存檔目前無法讀取。此輪進度會暫存在頁面。');
      return null;
    }
  }

  function savedStage() {
    return catalog.stages.find(item => item.id === save.current && rules.canEnter(catalog, save, item)) ??
      catalog.stages[save.replay?.stageIndex ?? rules.unlockedIndex(catalog, save)];
  }

  function loadSavedAdventure() {
    closePanel();
    loadStage(savedStage());
    if (started) start();
  }

  async function transact(update) {
    const submittedAdventure = adventureId;
    const apply = () => {
      const latest = readSave() ?? save;
      if (submittedAdventure !== adventureId) {
        save = latest;
        loadSavedAdventure();
        return null;
      }
      const result = update(latest);
      save = latest;
      if (canSave) {
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify({ adventureId, current: save, previous: previousSave }));
        } catch {
          storageWarning('瀏覽器目前無法儲存。此輪進度會暫存在頁面。');
        }
      }
      refresh();
      return result;
    };
    if (canSave && navigator.locks?.request) {
      let acquired = false;
      try {
        return await navigator.locks.request(SAVE_KEY, () => {
          acquired = true;
          return apply();
        });
      } catch (error) {
        if (acquired) throw error;
      }
    }
    return apply();
  }

  function notify(text) {
    const toast = el('toast');
    toast.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => { toast.textContent = ''; }, 2800);
  }

  function pendingQuestions(type) {
    return [...catalog.byKey.values()].filter(item => {
      if (type && item.type !== type) return false;
      const record = save.answers[item.key];
      return save.bossMistakes[item.key] || record?.latest.includes(false) || record?.xp.includes(5);
    });
  }

  function shopDirection() {
    const horizontal = map.shop.x < 8 ? '左' : '右';
    const vertical = map.shop.y < 5 ? '上方' : '下方';
    return '商店在地圖' + horizontal + vertical + '。';
  }

  function refresh() {
    refreshCharacterChoices();
    const stats = rules.summary(catalog, save);
    const xpWithin = stats.xp % rules.xpPerLevel;
    el('level').textContent = 'Lv.' + stats.level;
    el('gold').textContent = stats.gold;
    el('coverage').textContent = stats.attempted + ' / ' + catalog.slots;
    el('xp-bar').value = xpWithin;
    el('xp').textContent = xpWithin + ' / ' + rules.xpPerLevel + ' XP';
    const hearts = el('hearts');
    hearts.textContent = [...Array(rules.maxHearts)].map((_, i) => i < save.hearts ? '♥' : '♡').join(' ');
    hearts.setAttribute('aria-label', '愛心 ' + save.hearts + ' / ' + rules.maxHearts);
    const retryBadge = el('retry-badge');
    const retries = pendingQuestions();
    retryBadge.textContent = retries.length;
    retryBadge.hidden = retries.length === 0;
    document.querySelector('.quest-legend').hidden = Boolean(campReturn);
    focusKey = '';
    if (campReturn) {
      campCounts = Object.fromEntries(map.npcs.map(npc => [npc.id, 0]));
      for (const item of retries) campCounts[item.type]++;
      monsterViews = [];
      bossStatus = 'none';
      exitOpen = true;
      el('quest-title').textContent = '找到你的 NPC';
      el('quest-count').textContent = retries.length + ' 題待練';
      el('quest-tip').textContent = '走到對應題型的 NPC 旁練習。從返回傳送門回關卡。';
      el('quest-track').replaceChildren();
      return;
    }
    bossStatus = rules.bossState(save, stage).status;
    exitOpen = rules.exitOpen(save, stage);
    monsterViews = stage.items.map(item => {
      const record = save.answers[item.key];
      const attempted = rules.stageAttempted(save, stage, item);
      return { status: !attempted ? 'ready' : record?.latest.includes(false) ? 'retry' : 'cleared', active: false };
    });
    const count = monsterViews.filter(item => item.status !== 'ready').length;
    const replaying = rules.isReplayStage(save, stage);
    el('quest-title').textContent = replaying ? '三關重打任務' : '本關任務';
    el('quest-count').textContent = count + ' / ' + stage.items.length;
    const quest = bossStatus === 'ready' || bossStatus === 'active'
      ? '大 BOSS 現身！走到牠身旁，連續答對 3 題。'
      : exitOpen
        ? '本關完成！走到發光的門就能繼續。'
        : '任選怪物挑戰，每隻都要完成一次作答。';
    const history = replaying && rules.wasStageComplete(save, stage) ? '曾完成 ✓。這次重打另行計數。' : '';
    el('quest-tip').textContent = history + quest + ' ' + shopDirection();
    el('quest-track').replaceChildren(...monsterViews.map((item, i) => {
      const symbol = item.status === 'cleared' ? '✓' : item.status === 'retry' ? '↻' : String(i + 1);
      const marker = node('span', 'quest-dot ' + item.status + (item.active ? ' active' : ''), symbol);
      marker.title = '第 ' + (i + 1) + ' 隻：' + ({ ready: '待挑戰', retry: '可重練', cleared: '已答對' })[item.status];
      marker.setAttribute('aria-label', marker.title);
      return marker;
    }));
  }

  function loadStage(nextStage) {
    campReturn = null;
    stage = nextStage;
    map = world.getMap(stage.index, stage.boss, stage.items.length);
    player = { ...map.spawn, direction: 'down', moving: false, gear: [] };
    const section = stage.boss ? '題組魔王' : stage.items[0].type === 'tf' ? '是非挑戰' : '選擇挑戰';
    el('stage-kicker').textContent = stage.chapter.title + ' · ' + section + ' · ' + map.family;
    el('stage-title').textContent = map.name;
    el('stage-tag').textContent = '第 ' + (stage.index + 1) + ' / ' + catalog.stages.length + ' 關';
    canvas.setAttribute('aria-label', '第 ' + (stage.index + 1) + ' 關 ' + map.name + ' 的冒險地圖');
    stopMotion();
    refresh();
  }

  function start() {
    if (!save.character) {
      started = false;
      el('start-screen').hidden = false;
      showCharacterPicker();
      return;
    }
    started = true;
    el('start-screen').hidden = true;
    canvas.tabIndex = -1;
    canvas.focus({ preventScroll: true });
  }

  async function goToStage(nextStage, fromExit = false) {
    if (changingStage) return;
    changingStage = true;
    try {
      const allowed = await transact(latest => rules.enterStage(catalog, latest, nextStage, fromExit));
      if (!allowed) return;
      if (panel.open) panel.close();
      loadStage(nextStage);
      start();
      notify('第 ' + (stage.index + 1) + ' 關 · ' + map.name);
    } finally {
      changingStage = false;
    }
  }

  function enterCamp() {
    if (changingStage || panel.open || campReturn) return;
    campReturn = { ...player };
    map = world.getCamp();
    player = { ...map.spawn, direction: 'down', moving: false, gear: save.equipped };
    el('stage-kicker').textContent = '冒險練習 · 題型導師';
    el('stage-title').textContent = map.name;
    el('stage-tag').textContent = '錯題營地';
    canvas.setAttribute('aria-label', '錯題營地和四位題型 NPC');
    stopMotion();
    refresh();
    start();
  }

  function leaveCamp() {
    const previous = campReturn;
    loadStage(stage);
    Object.assign(player, previous);
    start();
  }

  function stopMotion() {
    directions.clear();
    pointers.clear();
    for (const key of dpad) key.classList.remove('held');
    if (player) player.moving = false;
  }

  function move(dt) {
    player.moving = false;
    if (!started || panel.open || changingStage) return;
    const held = new Set([...directions, ...pointers.values()]);
    const dx = Number(held.has('right')) - Number(held.has('left'));
    const dy = Number(held.has('down')) - Number(held.has('up'));
    if (!dx && !dy) return;
    const speed = save.equipped.includes('wind-boots') ? 5.2 : save.equipped.includes('boots') ? 4.8 : 4.1;
    const step = dt * speed / Math.hypot(dx, dy);
    player.direction = dx ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const x = player.x + dx * step;
    const y = player.y + dy * step;
    if (dx && world.canWalk(map, x, player.y)) {
      player.x = x;
      player.moving = true;
    }
    if (dy && world.canWalk(map, player.x, y)) {
      player.y = y;
      player.moving = true;
    }
  }

  function updateFocus() {
    const destinations = [{ id: 'exit', position: map.exit, locked: !exitOpen }];
    if (campReturn) {
      for (const npc of map.npcs) destinations.push({ id: 'npc-' + npc.id, position: npc, npc });
    } else {
      destinations.push({ id: 'shop', position: map.shop });
      for (const [id, position] of map.monsters.entries()) destinations.push({ id, position });
      if (bossStatus === 'ready' || bossStatus === 'active') destinations.push({ id: 'boss', position: map.bigBoss });
    }
    const nearby = destinations.map(item => ({ ...item, distance: Math.hypot(item.position.x - player.x, item.position.y - player.y) }))
      .filter(item => item.distance <= 1.08)
      .sort((a, b) => a.distance - b.distance);
    focus = started && !panel.open ? nearby[0] ?? null : null;
    const key = focus ? String(focus.id) + '/' + focus.locked : 'none';
    if (focusKey === key) return;
    focusKey = key;
    action.disabled = !focus || focus.locked;
    let hint = campReturn ? '走近想找的 NPC' : '方向鍵或平板方向盤移動 · ' + shopDirection();
    let label = '靠近互動';
    if (focus?.id === 'shop') {
      hint = '你到了旅行商店。';
      label = '逛商店';
    } else if (focus?.id === 'exit') {
      hint = campReturn ? '回到原關卡。' : exitOpen ? '出口已打開！' : '完成本關的挑戰，門就會開。';
      label = campReturn ? '回關卡' : exitOpen ? (stage.index + 1 === catalog.stages.length ? '查看成果' : '前往下一關') : '出口上鎖';
    } else if (focus?.id === 'boss') {
      hint = '大 BOSS 挑戰：連續答對 3 題。';
      label = '挑戰大 BOSS';
    } else if (focus?.npc) {
      hint = focus.npc.name + ' · ' + campCounts[focus.npc.id] + ' 題待練';
      label = '和 NPC 對話';
    } else if (focus) {
      hint = '怪物已準備好出題！';
      label = monsterViews[focus.id].status === 'ready' ? '挑戰怪物' : '再挑戰';
    }
    el('world-hint').textContent = hint;
    action.textContent = label;
  }

  function frame(now) {
    const dt = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    if (!panel.open && !reduceMotion.matches) elapsed += dt;
    move(dt);
    updateFocus();
    player.gear = save.equipped;
    player.character = save.character;
    world.draw(canvas, map, player, {
      elapsed,
      monsters: monsterViews,
      exitOpen,
      bigBoss: bossStatus === 'ready' || bossStatus === 'active',
      npcs: campCounts,
      focus: focus?.id ?? null,
    });
    requestAnimationFrame(frame);
  }

  function interact() {
    if (!started || panel.open || changingStage || !focus || focus.locked) return;
    if (focus.id === 'shop') showGear(true);
    else if (focus.id === 'boss') enterBoss();
    else if (focus.npc) showRetry(focus.npc);
    else if (focus.id === 'exit') {
      if (campReturn) {
        leaveCamp();
        return;
      }
      const next = catalog.stages[stage.index + 1];
      if (next) goToStage(next, true);
      else showResults();
    } else showQuestion(stage.items[focus.id]);
  }

  function openPanel(kicker, title, content) {
    stopMotion();
    el('panel-kicker').textContent = kicker;
    el('panel-title').textContent = title;
    body.replaceChildren(...content);
    panel.scrollTop = 0;
    if (!panel.open) panel.showModal();
  }

  function characterCards(select) {
    return [['boy', '男孩冒險家'], ['girl', '女孩冒險家']].map(([id, label]) => {
      const card = button('', () => select(id));
      card.classList.add('character-card');
      card.dataset.character = id;
      card.setAttribute('aria-pressed', String(save.character === id));
      card.disabled = window.HealthArt.status !== 'ready' || choosingCharacter;
      const portrait = node('span', 'character-portrait character-' + id);
      portrait.setAttribute('aria-hidden', 'true');
      card.append(portrait, node('span', 'character-name', label));
      return card;
    });
  }

  function refreshCharacterChoices() {
    const target = el('character-choices');
    target.replaceChildren(...characterCards(id => chooseCharacter(id, false)));
    const ready = window.HealthArt.status === 'ready';
    const startButton = el('start-button');
    startButton.disabled = !ready || !save.character || choosingCharacter;
    if (ready) startButton.textContent = !save.character ? '請先選擇角色'
      : save.current || Object.keys(save.answers).length ? '繼續冒險 →' : '出發去冒險 →';
  }

  async function chooseCharacter(id, enterAdventure) {
    if (choosingCharacter || !['boy', 'girl'].includes(id) || window.HealthArt.status !== 'ready') return;
    choosingCharacter = true;
    try {
      const selected = await transact(latest => {
        latest.character = id;
        return true;
      });
      if (!selected) return;
      if (enterAdventure) {
        closePanel();
        start();
      }
    } finally {
      choosingCharacter = false;
      refreshCharacterChoices();
      if (!enterAdventure) el('start-button').focus({ preventScroll: true });
    }
  }

  function showCharacterPicker() {
    const cards = node('div', 'character-choices');
    cards.append(...characterCards(id => chooseCharacter(id, true)));
    openPanel('健康守護隊', '選擇冒險角色', [
      node('p', '', '選一位角色陪你冒險，裝備和學習進度會跟著這一輪存檔保存。'),
      cards,
    ]);
  }

  function closePanel() {
    if (panel.open) panel.close();
  }

  function choice(name, type, value, label, text = '', emphasis = [], glyph) {
    const wrapper = node('label', 'option' + (type === 'checkbox' ? ' check-row' : ''));
    const input = node('input');
    input.type = type;
    input.name = name;
    input.value = value;
    const face = node('span');
    face.append(node('span', 'choice-label', label));
    if (text) {
      const content = node('span', 'choice-text');
      richText(content, text, emphasis, glyph);
      face.append(content);
    }
    wrapper.append(input, face);
    return wrapper;
  }

  function questionPrompt(item) {
    const prompt = node('p', 'prompt');
    richText(prompt, item.prompt, item.emphasis);
    return prompt;
  }

  function questionForm(item, onAnswer) {
    const form = node('form', 'answer-form');
    form.tabIndex = -1;
    const choices = node('div', rules.isGroup(item) ? 'group-list' : 'option-list' + (item.type === 'tf' ? ' boolean' : ''));
    const markRows = [];
    if (item.type === 'tf') {
      choices.append(choice('answer', 'radio', 'true', '○ 正確'), choice('answer', 'radio', 'false', '╳ 錯誤'));
    } else if (item.type === 'mc') {
      item.options.forEach((text, i) => choices.append(choice('answer', 'radio', String(i), circles[i], text, item.emphasis)));
    } else if (item.type === 'check') {
      item.items.forEach((slot, i) => {
        choices.append(choice('check-' + i, 'checkbox', 'true', '（' + (i + 1) + '）', slot.text, slot.emphasis, slot.glyph));
      });
    } else {
      item.items.forEach((slot, i) => {
        const line = node('div', 'answer-row');
        const statement = node('p', '', '（' + (i + 1) + '）');
        richText(statement, slot.text, slot.emphasis, slot.glyph);
        const rowOptions = node('div', 'option-list boolean');
        rowOptions.setAttribute('role', 'group');
        rowOptions.setAttribute('aria-label', '第 ' + (i + 1) + ' 格');
        rowOptions.append(choice('mark-' + i, 'radio', 'true', '○'), choice('mark-' + i, 'radio', 'false', '╳'));
        line.append(statement, rowOptions);
        line.tabIndex = -1;
        markRows.push(line);
        choices.append(line);
      });
    }
    const actions = node('div', 'form-actions');
    const error = node('p', 'form-status');
    error.setAttribute('role', 'alert');
    const submit = node('button', 'primary', '送出答案');
    submit.type = 'submit';
    actions.append(error, submit);
    const keyHelp = item.type === 'tf' ? '鍵盤 O 選 ○、X 選 ╳，Enter 送出。'
      : item.type === 'mc' ? '鍵盤 1～4 選答案，Enter 送出。'
        : item.type === 'check' ? '鍵盤 1～4 勾選或取消，Enter 送出。'
          : '鍵盤 O 或 X 填這一格，上下鍵換格，Enter 送出。';
    form.append(node('p', 'key-hint', keyHelp), choices, actions);
    let activeSlot = 0;
    function selectSlot(index, moveFocus = true) {
      activeSlot = Math.max(0, Math.min(markRows.length - 1, index));
      markRows.forEach((row, i) => row.classList.toggle('active-slot', i === activeSlot));
      if (moveFocus) markRows[activeSlot].focus();
    }
    if (markRows.length) {
      for (const [i, row] of markRows.entries()) row.addEventListener('focusin', () => selectSlot(i, false));
      selectSlot(0, false);
    }
    form.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || submit.disabled || event.repeat) return;
      if (event.code === 'Enter') {
        event.preventDefault();
        form.requestSubmit();
        return;
      }
      if (item.type === 'mark' && ['ArrowDown', 'ArrowUp'].includes(event.code)) {
        event.preventDefault();
        selectSlot(activeSlot + (event.code === 'ArrowDown' ? 1 : -1));
        return;
      }
      if ((item.type === 'tf' || item.type === 'mark') && ['KeyO', 'KeyX'].includes(event.code)) {
        event.preventDefault();
        const value = event.code === 'KeyO' ? 'true' : 'false';
        const name = item.type === 'mark' ? 'mark-' + activeSlot : 'answer';
        const input = form.querySelector('input[name="' + name + '"][value="' + value + '"]');
        input.checked = true;
        if (item.type === 'mark') selectSlot(activeSlot + 1);
        else input.focus();
        return;
      }
      const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code);
      if (!digit || (item.type !== 'mc' && item.type !== 'check')) return;
      event.preventDefault();
      const index = Number(digit[1]) - 1;
      const input = item.type === 'mc' ? form.querySelector('input[name=answer][value="' + index + '"]')
        : form.querySelector('input[name=check-' + index + ']');
      if (input) {
        input.checked = item.type === 'mc' || !input.checked;
        input.focus();
      }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const fields = new FormData(form);
      let response;
      if (item.type === 'check') response = item.items.map((_, i) => fields.has('check-' + i));
      else if (item.type === 'mark') {
        if (!item.items.every((_, i) => fields.has('mark-' + i))) {
          error.textContent = '每一格都選 ○ 或 ╳，再送出。';
          return;
        }
        response = item.items.map((_, i) => fields.get('mark-' + i) === 'true');
      } else {
        if (!fields.has('answer')) {
          error.textContent = '請先選一個答案。';
          return;
        }
        response = item.type === 'tf' ? fields.get('answer') === 'true' : Number(fields.get('answer'));
      }
      submit.disabled = true;
      await onAnswer(response, form);
    });
    return form;
  }

  function showQuestion(item, { training = false, attempt = 1 } = {}) {
    const checkpoint = stage;
    const form = questionForm(item, async (response, form) => {
      const result = await transact(latest => rules.recordAnswer(catalog, latest, item, response, {
        stage: training ? null : checkpoint,
        checkpoint,
        attempt,
      }));
      if (result?.knockedOut) loadStage(checkpoint);
      if (panel.open && form.isConnected && result) showFeedback(item, result, { training, attempt });
    });
    const content = [questionPrompt(item)];
    if (attempt === 2) content.push(node('p', 'key-hint', '本輪再試一次，答對的格子這輪最多領 5 XP。'));
    if (item.type === 'check') content.push(node('p', '', '把你認為正確的敘述打勾，再送出。'));
    content.push(form);
    openPanel(item.bankTitle + ' · ' + (training ? '錯題重練' : '怪物挑戰'), item.label, content);
    form.focus({ preventScroll: true });
  }

  function keyAnswer(item, latest = []) {
    const key = node('div', 'key-answer');
    if (rules.isGroup(item)) {
      key.append(node('p', '', '參考答案'));
      const list = node('ol');
      item.answer.forEach((answer, i) => {
        const glyph = item.type === 'check' ? (answer ? 'ˇ' : '留白') : (answer ? '○' : '╳');
        list.append(node('li', '', glyph + (latest[i] ? '　答對' : '　可再練習')));
      });
      key.append(list);
    } else {
      const correctAnswer = item.type === 'tf' ? (item.answer ? '○' : '╳') : circles[item.answer] + ' ' + item.options[item.answer];
      const answer = node('p', '', '參考答案　');
      richText(answer, correctAnswer, item.emphasis);
      key.append(answer);
    }
    if (item.explanation) key.append(node('p', '', '原卷解析　' + item.explanation));
    return key;
  }

  function showFeedback(item, result, { training, attempt }) {
    const correct = result.latest.filter(Boolean).length;
    const allCorrect = correct === item.slots;
    const retryHere = !allCorrect && attempt === 1 && !result.knockedOut;
    const feedback = node('div', 'feedback' + (allCorrect ? '' : ' retry'));
    const title = result.knockedOut ? '回到本關入口' : allCorrect ? '答對了！'
      : item.slots > 1 ? '這次答對 ' + correct + ' / ' + item.slots + ' 格' : '這題再練一次！';
    feedback.append(node('h3', '', title));
    if (!allCorrect) feedback.append(node('p', '', result.knockedOut ? '愛心已補滿，這一關從頭挑戰。' : '扣 1 顆心。'));
    if (result.xp || result.gold) feedback.append(node('p', 'gain', '+' + result.xp + ' XP　+' + result.gold + ' 金幣'));
    if (result.leveled) feedback.append(node('p', 'gain', '升級了！現在是 Lv.' + result.level));
    if (save.answers[item.key]?.xp.includes(5)) feedback.append(node('p', '', '離開後重新挑戰，可補回還沒領到的 XP。'));
    else if (!retryHere && !allCorrect && !result.knockedOut) feedback.append(node('p', '', '離開題目後，可以重新挑戰。'));
    else if (allCorrect && !result.xp && !result.gold) feedback.append(node('p', '', '這題的獎勵已領取。'));
    const actions = node('div', 'modal-actions');
    actions.append(button(result.knockedOut ? '重新開始本關' : '離開題目', closePanel, !retryHere));
    if (retryHere) actions.append(button('留在題內再試', () => showQuestion(item, { training, attempt: 2 }), true));
    const details = retryHere ? [] : [keyAnswer(item, result.latest)];
    openPanel(item.bankTitle + ' · 挑戰結果', item.label, [feedback, questionPrompt(item), ...details, actions]);
    actions.lastElementChild.focus({ preventScroll: true });
  }

  async function enterBoss() {
    if (changingStage) return;
    changingStage = true;
    try {
      const current = stage;
      const ready = await transact(latest => rules.bossState(latest, current).status === 'active' ||
        rules.startBoss(catalog, latest, current));
      if (ready && current === stage && !campReturn) showBoss(current);
    } finally {
      changingStage = false;
    }
  }

  function showBoss(current) {
    const battle = rules.bossState(save, current);
    if (battle.status !== 'active') return;
    const { index } = battle;
    const questions = current.challenge.items;
    const item = questions[index];
    const form = questionForm(item, async (response, form) => {
      const result = await transact(latest => rules.recordBossAnswer(catalog, latest, current, response, index));
      if (!result || !panel.open || !form.isConnected) return;
      if (result.status === 'correct') showBoss(current);
      else if (result.status === 'stale') {
        if (rules.bossState(save, current).status === 'active') showBoss(current);
        else closePanel();
      } else showBossResult(current, item, result);
    });
    openPanel('大 BOSS · 第 ' + (index + 1) + ' / ' + questions.length + ' 題', item.label, [
      node('p', 'boss-note', '連續答對 ' + questions.length + ' 題才能領取大 BOSS 獎勵。目前已答對 ' + index + ' 題。'),
      questionPrompt(item),
      form,
    ]);
    form.focus({ preventScroll: true });
  }

  function replayLabel(bossStage) {
    const indexes = bossStage.challenge.stageIndexes;
    return '重打第 ' + (indexes[0] + 1) + '～' + (indexes.at(-1) + 1) + ' 關';
  }

  function showBossResult(current, item, result) {
    const won = result.status === 'won';
    const card = node('div', 'feedback' + (won ? '' : ' retry'));
    card.append(node('h3', '', won ? '打敗大 BOSS 了！' : '大 BOSS 離開了'));
    if (won) {
      card.append(node('p', 'gain', '+' + result.xp + ' XP'));
      if (result.leveled) card.append(node('p', 'gain', '升級了！現在是 Lv.' + result.level));
    } else {
      card.append(node('p', '', '本場獲得 0 XP，保留目前的愛心。出口已打開。'));
      card.append(node('p', '', '想再挑戰時，到關卡地圖選「' + replayLabel(current) + '」。'));
    }
    const actions = node('div', 'modal-actions');
    actions.append(button('回地圖', closePanel, true));
    openPanel('大 BOSS · 挑戰結果', won ? '挑戰成功' : '本輪結束', [
      card, ...(won ? [] : [questionPrompt(item), keyAnswer(item)]), actions,
    ]);
    actions.lastElementChild.focus({ preventScroll: true });
  }

  async function beginReplay(bossStage) {
    if (changingStage) return;
    changingStage = true;
    try {
      const startedReplay = await transact(latest => rules.startBossReplay(catalog, latest, bossStage));
      if (!startedReplay) return;
      closePanel();
      loadStage(catalog.stages[save.replay.stageIndex]);
      start();
      notify(replayLabel(bossStage) + ' · 從第 ' + (stage.index + 1) + ' 關開始');
    } finally {
      changingStage = false;
    }
  }

  async function switchAdventure(restore) {
    if (changingStage) return;
    changingStage = true;
    try {
      const switched = await transact(latest => {
        if (restore && !previousSave) return false;
        const replacement = restore ? previousSave : rules.emptySave();
        if (!restore) replacement.current = catalog.stages[0].id;
        previousSave = JSON.parse(JSON.stringify(latest));
        Object.assign(latest, replacement);
        adventureId = crypto.randomUUID?.() ?? Date.now() + '-' + Math.random();
        return true;
      });
      if (!switched) return;
      loadSavedAdventure();
      if (!started) start();
      notify(restore ? '已回復上一輪冒險。' : '新冒險開始！上一輪已備份。');
    } finally {
      changingStage = false;
    }
  }

  function confirmNewAdventure() {
    const content = [node('p', '', '從第 1 關、Lv.1、0 金幣和 5 顆心開始新冒險。')];
    content.push(node('p', 'archive-note', previousSave
      ? '目前這一輪會存為上一輪備份，取代原有的備份。'
      : '目前這一輪會備份在這個瀏覽器，可從關卡地圖回復。'));
    const actions = node('div', 'modal-actions');
    actions.append(button('返回關卡地圖', showMap), button('開始新冒險', () => switchAdventure(false), true));
    openPanel('冒險存檔', '從頭開始', [...content, actions]);
    actions.firstElementChild.focus();
  }

  function showMap() {
    const unlocked = rules.unlockedIndex(catalog, save);
    const cards = catalog.chapters.map(chapter => {
      const card = node('section', 'list-card');
      card.append(node('h3', '', chapter.title));
      const stages = node('div', 'stage-list');
      for (const entry of chapter.stages) {
        const area = world.getMap(entry.index, entry.boss, entry.items.length);
        const done = rules.wasStageComplete(save, entry);
        const inReplay = rules.isReplayStage(save, entry);
        const available = rules.canEnter(catalog, save, entry);
        const step = button('第 ' + (entry.index + 1) + ' 關', () => goToStage(entry));
        step.append(node('small', '', entry.index <= unlocked || done ? area.name : '未解鎖'));
        if (done) step.append(node('small', 'stage-history', '曾完成 ✓'));
        if (inReplay) {
          const roundCount = entry.items.filter(item => rules.stageAttempted(save, entry, item)).length;
          step.append(node('small', 'stage-round', '本輪 ' + roundCount + '／' + entry.items.length));
        } else if (save.replay && entry.index <= unlocked) {
          step.append(node('small', '', '重打結束後可返回'));
        }
        step.disabled = !available;
        if (step.disabled && (done || inReplay)) step.classList.add('stage-recorded');
        if (entry.id === stage.id) step.setAttribute('aria-current', 'step');
        stages.append(step);
        const status = rules.bossState(save, entry).status;
        if (available && !save.replay && status === 'failed') {
          const replay = button(replayLabel(entry), () => beginReplay(entry));
          replay.classList.add('replay-action');
          stages.append(replay);
        }
      }
      card.append(stages);
      return card;
    });
    const intro = save.replay ? '本輪請依序走出口完成這三關。到了最後一關，大 BOSS 才會再出現。'
      : '完成當關挑戰，就能打開下一關。選「重打」可再次召喚曾離開的大 BOSS。';
    const footer = node('div', 'map-actions');
    if (rules.rating(catalog, save)) footer.append(button('查看通關評價', showResults, true));
    const restart = button('從頭開始', confirmNewAdventure);
    restart.classList.add('reset-button');
    footer.append(restart);
    if (previousSave) {
      const previous = rules.summary(catalog, previousSave);
      const restore = button('回復上一輪', () => switchAdventure(true));
      footer.append(restore, node('small', 'archive-note', '上一輪 Lv.' + previous.level + ' · ' + previous.gold + ' 金幣'));
    }
    openPanel('健康守護隊', '關卡地圖', [node('p', '', intro), ...cards, footer]);
  }

  function showRetry(npc) {
    const pending = pendingQuestions(npc.id);
    const list = node('div', 'retry-list');
    for (const item of pending) {
      const record = save.answers[item.key];
      const wrong = record?.latest.filter(value => !value).length || 0;
      const half = record?.xp.filter(value => value === 5).length || 0;
      const detail = [wrong ? wrong + ' 格待複習' : '', half ? half + ' 格可補領 XP' : '',
        save.bossMistakes[item.key] ? '大 BOSS 錯題' : ''].filter(Boolean).join(' · ');
      const entry = button(item.label, () => showQuestion(item, { training: true }));
      entry.append(node('small', '', item.bankTitle + ' · ' + detail));
      list.append(entry);
    }
    openPanel('錯題營地 · NPC', npc.name, pending.length
      ? [node('p', 'npc-note', '這裡有 ' + pending.length + ' 場可以再挑戰的題目。'), list]
      : [node('p', 'npc-note', '這個題型目前沒有待練習的題目。')]);
  }

  function gearIcon(id) {
    const wrap = node('span', 'gear-icon');
    wrap.setAttribute('aria-hidden', 'true');
    const ids = ['boots', 'hat', 'cape', 'goggles', 'shield', 'wand', 'wind-boots', 'star-cape', 'tower-shield', 'potion'];
    const index = ids.indexOf(id);
    const picture = node('span', 'gear-raster');
    picture.style.backgroundPosition = -(index % 5) * 44 + 'px ' + -Math.floor(index / 5) * 44 + 'px';
    wrap.append(picture);
    return wrap;
  }

  function showGear(shop) {
    const stats = rules.summary(catalog, save);
    const list = node('div', 'gear-list');
    for (const gear of sortedGear) {
      const owned = save.owned.includes(gear.id);
      const equipped = save.equipped.includes(gear.id);
      if (!shop && !owned) continue;
      const card = node('article', 'list-card gear-card');
      const info = node('div');
      info.append(node('h3', '', gear.name + (equipped ? ' · 已穿戴' : '')));
      info.append(node('p', 'gear-meta', 'Lv.' + gear.level + ' 可購買與穿戴' + (shop ? ' · ' + gear.price + ' 金幣' : '')));
      info.append(node('p', '', gear.description));
      const label = owned ? (equipped ? '卸下' : '穿戴')
        : stats.level < gear.level ? '等級不足' : stats.gold < gear.price ? '金幣不足' : '購買';
      const control = button(label, async () => {
        control.disabled = true;
        const result = await transact(latest => owned ? rules.equip(catalog, latest, gear.id) : rules.buy(catalog, latest, gear.id));
        if (panel.open && list.isConnected) {
          showGear(shop);
          const message = {
            bought: '買下了 ' + gear.name + '！可以按「穿戴」換上。',
            equipped: '已穿上 ' + gear.name,
            removed: '已卸下 ' + gear.name,
            level: '再升幾級就能使用。',
            gold: '再收集一些金幣。',
            owned: '背包裡已經有這件裝備。',
          }[result];
          if (message) body.prepend(node('p', 'gain', message));
        }
      }, !owned || !equipped);
      control.disabled = stats.level < gear.level || (!owned && stats.gold < gear.price);
      card.append(gearIcon(gear.id), info, control);
      list.append(card);
    }
    const potion = node('article', 'list-card gear-card');
    const potionInfo = node('div');
    potionInfo.append(node('h3', '', '補血藥 · ' + save.potions + ' 瓶'));
    potionInfo.append(node('p', 'gear-meta', shop ? rules.potionPrice + ' 金幣 / 瓶' : '目前 ' + save.hearts + ' / ' + rules.maxHearts + ' 顆心'));
    potionInfo.append(node('p', '', '一瓶補 2 顆心，最多補到 5 顆。'));
    const potionLabel = shop ? stats.gold >= rules.potionPrice ? '買補血藥' : '金幣不足'
      : save.potions <= 0 ? '沒有補血藥' : save.hearts === rules.maxHearts ? '愛心已滿' : '使用補血藥';
    const potionButton = button(potionLabel, async () => {
      potionButton.disabled = true;
      const result = await transact(latest => shop ? rules.buyPotion(catalog, latest) : rules.usePotion(latest));
      if (panel.open && potion.isConnected) {
        showGear(shop);
        const message = { bought: '補血藥已放進背包。', used: '補血成功，目前有 ' + save.hearts + ' 顆心。',
          gold: '金幣不足。', full: '愛心已滿。', missing: '背包目前沒有補血藥。' }[result];
        if (message) body.prepend(node('p', 'gain', message));
      }
    }, true);
    potionButton.disabled = shop ? stats.gold < rules.potionPrice : save.potions <= 0 || save.hearts === rules.maxHearts;
    potion.append(gearIcon('potion'), potionInfo, potionButton);
    const intro = shop
      ? '你有 ' + stats.gold + ' 金幣，現在是 Lv.' + stats.level + '。'
      : list.childElementCount ? '穿上裝備後，就能在地圖上看到角色的新造型。' : '背包還是空的。走到地圖上的旅行商店，就能看看有哪些裝備。';
    openPanel('守護者裝備', shop ? '旅行商店' : '我的背包', [node('p', '', intro), potion, list]);
  }

  async function showResults() {
    if (changingStage) return;
    changingStage = true;
    try {
      const award = await transact(latest => rules.completeAdventure(catalog, latest));
      if (!award) {
        notify('完成全部關卡後，就能獲得通關評價。');
        return;
      }
      renderResults(award);
    } finally {
      changingStage = false;
    }
  }

  function renderResults(award) {
    const stats = rules.summary(catalog, save);
    const message = {
      SSS: '完美守護者！全程一次答對。',
      SS: '超級守護者！健康知識掌握得很穩。',
      S: '優秀守護者！你的練習很有成果。',
      'A+': '健康知識掌握得很好，繼續保持！',
      A: '冒險完成了！再複習幾題會更熟練。',
      'A-': '順利完成冒險，繼續累積健康知識！',
      'B+': '你已完成挑戰，回營地再練習錯題吧！',
      B: '完成了一趟冒險，繼續複習會更進步！',
      'B-': '每次練習都在進步，和 NPC 一起再試試！',
      C: '堅持走完了全關，接著練習錯題吧！',
      D: '冒險完成！到營地慢慢練習，一次學會一點。',
    }[award.grade];
    const badge = node('div', 'rating-hero');
    badge.dataset.grade = award.grade.startsWith('S') ? 'gold' : award.grade.startsWith('A') ? 'green' : 'blue';
    badge.append(
      node('p', 'eyebrow', '健康守護隊 · 通關評價'),
      node('strong', 'rating-grade', award.grade),
      node('p', 'rating-message', message),
      node('p', '', '原卷首次答對率 ' + award.accuracy.toFixed(1) + '%'),
    );
    const card = node('div', 'feedback');
    card.append(
      node('h3', '', '全卷冒險完成！'),
      node('p', '', '第一次就答對 ' + award.firstCorrect + ' / ' + award.total + ' 格。'),
      node('p', '', award.tracked ? '通關前累計答錯 ' + award.mistakes + ' 次（含大 BOSS）。'
        : '這輪沿用舊版作答紀錄，評價最高為 SS。從頭開始可挑戰完整 SSS 評價。'),
      node('p', 'gain', 'Lv.' + stats.level + ' 守護者 · ' + stats.xp + ' XP'),
    );
    const guide = node('details', 'rating-guide');
    guide.append(node('summary', '', '查看評價標準'));
    guide.append(node('p', '', '按原卷首次答對率，由上往下取符合的最高評價。SSS 需全部首次答對，且有完整的全程零錯誤紀錄。'));
    const table = node('table', 'rating-table');
    const header = node('tr');
    header.append(node('th', '', '評價'), node('th', '', '首次答對率'));
    const head = node('thead');
    head.append(header);
    const rows = node('tbody');
    for (const band of rules.ratingBands) {
      const row = node('tr');
      const condition = band.grade === 'SSS' ? '100%，全程零錯誤' : band.grade === 'D' ? '低於 50%' : band.minimum + '% 以上';
      row.append(node('td', '', band.grade), node('td', '', condition));
      rows.append(row);
    }
    table.append(head, rows);
    guide.append(table);
    guide.append(node('p', '', '評價於本輪首次通關時保存。從頭開始可重新挑戰，回復上一輪會帶回該輪評價。'));
    const actions = node('div', 'modal-actions');
    actions.append(button('關卡地圖', showMap), button('回錯題營地', () => {
      closePanel();
      enterCamp();
    }, true));
    openPanel('旅程紀錄', '守護者成果', [badge, card, guide, actions]);
  }

  window.addEventListener('keydown', event => {
    if (!started || panel.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = keys[event.key.toLowerCase()];
    if (direction) {
      event.preventDefault();
      directions.add(direction);
    } else if (event.code === 'Space' && !event.repeat && !event.target.closest?.('button')) {
      event.preventDefault();
      interact();
    }
  });
  window.addEventListener('keyup', event => directions.delete(keys[event.key.toLowerCase()]));
  window.addEventListener('blur', stopMotion);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMotion();
  });
  window.addEventListener('storage', event => {
    if (event.key !== SAVE_KEY || !canSave) return;
    const previousAdventure = adventureId;
    const latest = readSave();
    if (latest) {
      save = latest;
      if (previousAdventure !== adventureId) loadSavedAdventure();
      else refresh();
    }
  });
  for (const key of dpad) {
    const direction = key.dataset.move;
    key.addEventListener('pointerdown', event => {
      if (!started || panel.open || event.button !== 0) return;
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, direction);
      key.classList.add('held');
    });
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      key.addEventListener(eventName, event => {
        pointers.delete(event.pointerId);
        key.classList.toggle('held', [...pointers.values()].includes(direction));
      });
    }
  }
  action.addEventListener('click', interact);
  el('map-button').addEventListener('click', showMap);
  el('retry-button').addEventListener('click', enterCamp);
  el('bag-button').addEventListener('click', () => showGear(false));
  el('start-button').addEventListener('click', () => goToStage(stage));
  const startupControls = [el('start-button'), el('map-button'), el('retry-button'), el('bag-button')];
  startupControls.forEach(control => { control.disabled = true; });
  window.HealthArt.ready.then(() => {
    startupControls.forEach(control => { control.disabled = false; });
    refreshCharacterChoices();
  }).catch(error => {
    el('load-error').textContent = error.message;
    el('load-error').hidden = false;
    el('start-button').textContent = '請完整保留遊戲圖片資料夾';
  });
  loadStage(stage);
  requestAnimationFrame(frame);
})();
