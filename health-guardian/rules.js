(() => {
  'use strict';

  const SAVE_VERSION = 3;
  const MAX_HEARTS = 5;
  const POTION_PRICE = 10;
  const BOSS_XP = 60;
  const XP_PER_SLOT = 10;
  const GOLD_PER_SLOT = 5;
  const XP_PER_LEVEL = 50;
  const RATING_BANDS = [
    { grade: 'SSS', minimum: 100 }, { grade: 'SS', minimum: 95 },
    { grade: 'S', minimum: 90 }, { grade: 'A+', minimum: 85 },
    { grade: 'A', minimum: 80 }, { grade: 'A-', minimum: 75 },
    { grade: 'B+', minimum: 70 }, { grade: 'B', minimum: 65 },
    { grade: 'B-', minimum: 60 }, { grade: 'C', minimum: 50 }, { grade: 'D', minimum: 0 },
  ];
  const GEAR = [
    { id: 'boots', name: '輕步靴', level: 2, price: 20, icon: 'boots', description: '穿上輕步靴，走路會稍微快一點。' },
    { id: 'cape', name: '守護披風', level: 4, price: 40, icon: 'cape', description: '一件會隨著腳步晃動的紅色披風。' },
    { id: 'shield', name: '星光盾', level: 6, price: 60, icon: 'shield', description: '把閃亮的星光盾帶在身邊。' },
  ];
  const slotsByGear = ['boots', 'cape', 'shield', 'head', 'face', 'hand', 'boots', 'cape', 'shield'];
  GEAR.push(
    { id: 'hat', name: '旅人帽', level: 3, price: 20, icon: 'hat', description: '戴上旅人帽，準備出發。' },
    { id: 'goggles', name: '護目鏡', level: 5, price: 30, icon: 'goggles', description: '看清旅途中的線索。' },
    { id: 'wand', name: '星光手杖', level: 7, price: 40, icon: 'wand', description: '握著星光手杖迎接挑戰。' },
    { id: 'wind-boots', name: '疾風靴', level: 9, price: 50, icon: 'wind-boots', description: '走起路來像風一樣。' },
    { id: 'star-cape', name: '星河披風', level: 11, price: 60, icon: 'star-cape', description: '披風上有閃亮的星星。' },
    { id: 'tower-shield', name: '勇氣塔盾', level: 13, price: 70, icon: 'tower-shield', description: '帶著勇氣塔盾繼續探險。' },
  );
  for (const [index, gear] of GEAR.entries()) gear.slot = slotsByGear[index];
  const TYPES = new Set(['tf', 'mc', 'check', 'mark']);
  const ID = /^[a-z][a-z0-9-]*$/;

  function isGroup(item) {
    return item.type === 'check' || item.type === 'mark';
  }

  function compile(banks) {
    if (!Array.isArray(banks) || !banks.length) throw new Error('缺少題庫。');
    const byKey = new Map();
    const stages = [];
    const chapters = [];
    const bankIds = new Set();
    let slots = 0;
    for (const bank of banks) {
      if (!ID.test(bank.id) || bankIds.has(bank.id) || !bank.title || !bank.encounters?.length) {
        throw new Error('題庫編號、名稱或題目清單有誤。');
      }
      bankIds.add(bank.id);
      const chapter = { id: bank.id, title: bank.title, stages: [], encounters: [] };
      for (const item of bank.encounters) {
        const key = `${bank.id}:${item.id}`;
        if (!ID.test(item.id) || byKey.has(key) || !TYPES.has(item.type) || !item.prompt || !item.label) {
          throw new Error(`題目格式有誤：${key}`);
        }
        if (item.type === 'tf' && typeof item.answer !== 'boolean') throw new Error(`是非答案有誤：${key}`);
        if (item.type === 'mc' && (!Array.isArray(item.options) || item.options.length !== 4 ||
            !item.options.every(option => typeof option === 'string' && option.trim()) ||
            !Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.options.length)) {
          throw new Error(`選擇題的選項或答案有誤：${key}`);
        }
        if (isGroup(item) && (!Array.isArray(item.items) || !item.items.length ||
            !item.items.every(slot => typeof slot.text === 'string' && slot.text.trim()) ||
            !Array.isArray(item.answer) || item.items.length !== item.answer.length ||
            !item.answer.every(value => typeof value === 'boolean'))) {
          throw new Error(`題組的作答格或答案有誤：${key}`);
        }
        const encounter = { ...item, key, bankTitle: bank.title, slots: isGroup(item) ? item.items.length : 1 };
        byKey.set(key, encounter);
        chapter.encounters.push(encounter);
        slots += encounter.slots;
      }
      for (const encounter of chapter.encounters) {
        const boss = isGroup(encounter);
        let stage = chapter.stages.at(-1);
        if (!stage || stage.boss !== boss || stage.items.length >= (boss ? 2 : 5) ||
            (!boss && stage.items[0].type !== encounter.type)) {
          stage = { id: encounter.key, index: stages.length, chapter, boss, items: [] };
          stages.push(stage);
          chapter.stages.push(stage);
        }
        stage.items.push(encounter);
      }
      chapters.push(chapter);
    }
    for (const stage of stages) {
      if ((stage.index + 1) % 3 !== 0) continue;
      const block = stages.slice(stage.index - 2, stage.index + 1);
      const pools = block.map(member => member.items.filter(item => !isGroup(item)));
      const singles = pools.map(pool => pool.shift()).filter(Boolean).concat(pools.flat());
      if (singles.length >= 3) {
        stage.challenge = { id: stage.id, items: singles.slice(0, 3), stageIndexes: block.map(member => member.index) };
      }
    }
    return { chapters, stages, byKey, slots };
  }

  function emptySave() {
    return {
      version: SAVE_VERSION, character: null, current: '', answers: Object.create(null), owned: [], equipped: [],
      hearts: MAX_HEARTS, potions: 0, potionPurchases: 0, accessFloor: 0, replay: null,
      stageAttempts: Object.create(null), completedStages: Object.create(null),
      bosses: Object.create(null), bossMistakes: Object.create(null),
      ratingMistakes: 0, ratingTracked: true, completionRating: null,
    };
  }

  function summary(catalog, save) {
    let attempted = 0;
    let firstCorrect = 0;
    let wins = 0;
    let xp = 0;
    for (const [key, item] of catalog.byKey) {
      const record = save.answers[key];
      if (!record) continue;
      attempted += item.slots;
      firstCorrect += record.first.filter(Boolean).length;
      wins += record.earned.filter(Boolean).length;
      xp += record.xp.reduce((sum, amount) => sum + amount, 0);
    }
    xp += catalog.stages.filter(stage => stage.challenge && save.bosses[stage.id]?.status === 'won').length * BOSS_XP;
    const spent = GEAR.filter(gear => save.owned.includes(gear.id)).reduce((sum, gear) => sum + gear.price, 0) +
      save.potionPurchases * POTION_PRICE;
    return { attempted, firstCorrect, wins, xp, level: 1 + Math.floor(xp / XP_PER_LEVEL), gold: wins * GOLD_PER_SLOT - spent };
  }

  function ratingScope(catalog) {
    return JSON.stringify(Array.from(catalog.byKey, ([key, item]) => [key, item.slots]));
  }

  function ratingGrade(firstCorrect, total, mistakes, tracked) {
    if (firstCorrect === total && tracked && mistakes === 0) return 'SSS';
    return RATING_BANDS.slice(1).find(band => firstCorrect * 100 >= total * band.minimum).grade;
  }

  function adventureComplete(catalog, save) {
    return catalog.stages.length > 0 && !save.replay && summary(catalog, save).attempted === catalog.slots &&
      catalog.stages.every(stage => wasStageComplete(save, stage)) && exitOpen(save, catalog.stages.at(-1));
  }

  function calculateRating(catalog, save) {
    const { firstCorrect } = summary(catalog, save);
    const total = catalog.slots;
    const mistakes = save.ratingMistakes;
    const tracked = save.ratingTracked === true;
    return { grade: ratingGrade(firstCorrect, total, mistakes, tracked), firstCorrect, total,
      accuracy: firstCorrect / total * 100, mistakes, tracked, scope: ratingScope(catalog), completed: true };
  }

  function validCompletionRating(catalog, save, snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || snapshot.completed !== true ||
        snapshot.scope !== ratingScope(catalog) || snapshot.total !== catalog.slots ||
        !Number.isSafeInteger(snapshot.firstCorrect) || snapshot.firstCorrect < 0 ||
        snapshot.firstCorrect > snapshot.total || !Number.isSafeInteger(snapshot.mistakes) || snapshot.mistakes < 0 ||
        snapshot.mistakes > save.ratingMistakes || snapshot.tracked !== save.ratingTracked) return null;
    const stats = summary(catalog, save);
    const finalStage = catalog.stages.at(-1);
    const finalBoss = finalStage && save.bosses[finalStage.id]?.status;
    const finalGateWasOpen = finalStage && (!finalStage.challenge || ['won', 'failed'].includes(finalBoss) ||
      (save.replay?.bossStageId === finalStage.id && finalBoss === 'active'));
    if (stats.attempted !== catalog.slots || stats.firstCorrect !== snapshot.firstCorrect ||
        !catalog.stages.every(stage => wasStageComplete(save, stage)) || !finalGateWasOpen ||
        snapshot.accuracy !== snapshot.firstCorrect / snapshot.total * 100 ||
        snapshot.grade !== ratingGrade(snapshot.firstCorrect, snapshot.total, snapshot.mistakes, snapshot.tracked)) return null;
    return { grade: snapshot.grade, firstCorrect: snapshot.firstCorrect, total: snapshot.total,
      accuracy: snapshot.accuracy, mistakes: snapshot.mistakes, tracked: snapshot.tracked,
      scope: snapshot.scope, completed: true };
  }

  function rating(catalog, save) {
    return validCompletionRating(catalog, save, save.completionRating) ??
      (adventureComplete(catalog, save) ? calculateRating(catalog, save) : null);
  }

  function completeAdventure(catalog, save) {
    const earned = validCompletionRating(catalog, save, save.completionRating);
    if (earned) return earned;
    if (!adventureComplete(catalog, save)) return null;
    save.completionRating = calculateRating(catalog, save);
    return save.completionRating;
  }

  function decode(catalog, raw) {
    const clean = emptySave();
    if (!raw) return clean;
    const data = JSON.parse(raw);
    if (!data || ![1, 2, SAVE_VERSION].includes(data.version)) throw new Error('存檔版本無法讀取。');
    clean.current = typeof data.current === 'string' ? data.current : '';
    clean.character = ['boy', 'girl'].includes(data.character) ? data.character : null;
    for (const [key, record] of Object.entries(data.answers ?? {})) {
      const length = catalog.byKey.get(key)?.slots ?? record?.first?.length;
      if (!/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(key) || !Number.isInteger(length) || length < 1 || !record ||
          !['first', 'latest', 'earned'].every(field => Array.isArray(record[field]) &&
            record[field].length === length && record[field].every(value => typeof value === 'boolean'))) continue;
      const earned = record.earned.map((value, i) => value || record.first[i] || record.latest[i]);
      clean.answers[key] = {
        first: record.first,
        latest: record.latest,
        earned,
        xp: earned.map((value, i) => data.version === 1 ? Number(value) * XP_PER_SLOT :
          integerInRange(record.xp?.[i], 0, XP_PER_SLOT, 0)),
      };
    }
    if (data.version === 1) {
      const firstIncomplete = catalog.stages.findIndex(stage => stage.items.some(item => !clean.answers[item.key]));
      clean.accessFloor = firstIncomplete < 0 ? catalog.stages.length - 1 : firstIncomplete;
    } else {
      clean.accessFloor = integerInRange(data.accessFloor, 0, catalog.stages.length - 1, 0);
      clean.hearts = integerInRange(data.hearts, 1, MAX_HEARTS, MAX_HEARTS);
      for (const [key, value] of catalog.byKey) {
        if (!isGroup(value) && data.bossMistakes?.[key] === true) clean.bossMistakes[key] = true;
      }
    }
    const replayBoss = catalog.stages.find(stage => stage.challenge && data.replay?.bossStageId === stage.id &&
      stage.challenge.stageIndexes.includes(data.replay.stageIndex));
    if (replayBoss) {
      clean.replay = makeReplay(replayBoss, data.replay.stageIndex);
      clean.current = catalog.stages[clean.replay.stageIndex].id;
    }
    for (const stage of catalog.stages) {
      const inReplay = isReplayStage(clean, stage);
      const legacyReplay = data.version < SAVE_VERSION && inReplay;
      const normalAttempts = Object.create(null);
      const replayAttempts = Object.create(null);
      for (const item of stage.items) {
        const savedAttempt = data.stageAttempts?.[stage.id]?.[item.key] === true;
        if (data.version === 1 || legacyReplay) {
          if (clean.answers[item.key]) normalAttempts[item.key] = true;
        } else if (savedAttempt) {
          normalAttempts[item.key] = true;
        }
        if (inReplay && (legacyReplay ? savedAttempt : data.replay.attempts?.[stage.id]?.[item.key] === true)) {
          replayAttempts[item.key] = true;
        }
      }
      if (Object.keys(normalAttempts).length) clean.stageAttempts[stage.id] = normalAttempts;
      if (Object.keys(replayAttempts).length) clean.replay.attempts[stage.id] = replayAttempts;
      const boss = data.bosses?.[stage.id];
      if (stage.challenge && ['active', 'failed', 'won'].includes(boss?.status)) {
        clean.bosses[stage.id] = { status: boss.status, index: integerInRange(boss.index, 0, stage.challenge.items.length - 1, 0) };
      }
      const legacyCompletion = data.version < SAVE_VERSION &&
        (stage.index < clean.accessFloor || clean.bosses[stage.id]) &&
        stage.items.every(item => clean.answers[item.key]);
      if (stage.items.every(item => normalAttempts[item.key]) || data.completedStages?.[stage.id] === true ||
          legacyCompletion) {
        clean.completedStages[stage.id] = true;
      }
    }
    for (const gearId of Array.isArray(data.owned) ? data.owned : []) buy(catalog, clean, gearId);
    for (const gearId of Array.isArray(data.equipped) ? new Set(data.equipped) : []) equip(catalog, clean, gearId);
    if (data.version >= 2) {
      clean.potionPurchases = integerInRange(data.potionPurchases, 0, Math.floor(summary(catalog, clean).gold / POTION_PRICE), 0);
      clean.potions = integerInRange(data.potions, 0, clean.potionPurchases, 0);
    }
    const priorActivity = ['answers', 'bosses', 'bossMistakes', 'stageAttempts', 'completedStages']
      .some(field => data[field] && Object.keys(data[field]).length > 0) || Boolean(data.replay) || data.accessFloor > 0;
    const validTracking = typeof data.ratingTracked === 'boolean' &&
      Number.isSafeInteger(data.ratingMistakes) && data.ratingMistakes >= 0;
    const hasTrackingFields = Object.prototype.hasOwnProperty.call(data, 'ratingTracked') ||
      Object.prototype.hasOwnProperty.call(data, 'ratingMistakes');
    clean.ratingMistakes = validTracking ? data.ratingMistakes : 0;
    clean.ratingTracked = validTracking ? data.ratingTracked : !priorActivity && !hasTrackingFields;
    // Visible errors cannot establish an exact old count, but they can disprove a claimed perfect history.
    const visibleError = Object.values(clean.answers).some(record => !record.first.every(Boolean) || !record.latest.every(Boolean)) ||
      Object.values(clean.bosses).some(boss => boss.status === 'failed') || Object.keys(clean.bossMistakes).length > 0;
    if (clean.ratingMistakes === 0 && visibleError) clean.ratingTracked = false;
    clean.completionRating = validCompletionRating(catalog, clean, data.completionRating);
    return clean;
  }

  function integerInRange(value, min, max, fallback) {
    return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
  }

  function unlockedIndex(catalog, save) {
    let index = save.accessFloor;
    while (index < catalog.stages.length - 1 && exitOpen(save, catalog.stages[index], false)) index++;
    return index;
  }

  function makeReplay(bossStage, stageIndex) {
    return { bossStageId: bossStage.id, stageIndex, stageIndexes: bossStage.challenge.stageIndexes,
      attempts: Object.create(null) };
  }

  function isReplayStage(save, stage) {
    return save.replay?.stageIndexes.includes(stage.index) ?? false;
  }

  function stageAttemptMap(save, stage) {
    return isReplayStage(save, stage) ? save.replay.attempts : save.stageAttempts;
  }

  function stageAttempted(save, stage, item) {
    return stageAttemptMap(save, stage)[stage.id]?.[item.key] === true;
  }

  function wasStageComplete(save, stage) {
    return save.completedStages[stage.id] === true;
  }

  function stageComplete(save, stage) {
    return stage.items.every(item => stageAttempted(save, stage, item));
  }

  function exitOpen(save, stage, allowFloor = true) {
    if (!stageComplete(save, stage)) return false;
    if (allowFloor && !save.replay && stage.index < save.accessFloor) return true;
    if (!stage.challenge) return true;
    const status = bossState(save, stage).status;
    return status === 'won' || status === 'failed';
  }

  function canEnter(catalog, save, stage) {
    return save.replay ? stage.index === save.replay.stageIndex : stage.index <= unlockedIndex(catalog, save);
  }

  function enterStage(catalog, save, stage, fromExit = false) {
    const current = catalog.stages.find(member => member.id === save.current);
    if (fromExit && current && (stage.index !== current.index + 1 || !exitOpen(save, current))) return false;
    if (save.replay && fromExit && current?.index === save.replay.stageIndex && stage.index === current.index + 1) {
      const boss = catalog.stages.find(member => member.id === save.replay.bossStageId);
      if (!boss.challenge.stageIndexes.includes(stage.index)) return false;
      save.replay.stageIndex = stage.index;
    }
    if (!canEnter(catalog, save, stage)) return false;
    if (!save.replay) save.accessFloor = Math.max(save.accessFloor, unlockedIndex(catalog, save));
    save.current = stage.id;
    return true;
  }

  function grade(item, response) {
    if (isGroup(item)) {
      if (!Array.isArray(response) || response.length !== item.slots ||
          !response.every(value => typeof value === 'boolean')) return null;
      return item.answer.map((answer, i) => response[i] === answer);
    }
    if (item.type === 'tf' && typeof response !== 'boolean') return null;
    if (item.type === 'mc' && (!Number.isInteger(response) || response < 0 || response >= item.options.length)) return null;
    return [response === item.answer];
  }

  function recordAnswer(catalog, save, item, response, { attempt = 1, stage = null, checkpoint = stage } = {}) {
    item = catalog.byKey.get(item?.key);
    if (!item) return null;
    const latest = grade(item, response);
    if (!latest) return null;
    const previous = save.answers[item.key];
    const gains = latest.filter((correct, i) => correct && !previous?.earned[i]).length;
    const before = summary(catalog, save);
    const accessBefore = unlockedIndex(catalog, save);
    const potentialXP = attempt === 1 ? XP_PER_SLOT : attempt === 2 ? XP_PER_SLOT / 2 : 0;
    const xp = latest.map((correct, i) => {
      const existing = previous?.xp[i] ?? 0;
      return correct ? Math.max(existing, potentialXP) : existing;
    });
    save.answers[item.key] = {
      first: previous?.first ?? latest,
      latest,
      earned: latest.map((correct, i) => correct || Boolean(previous?.earned[i])),
      xp,
    };
    if (stage && stage.items.some(member => member.key === item.key)) {
      const attempts = stageAttemptMap(save, stage);
      attempts[stage.id] ??= Object.create(null);
      attempts[stage.id][item.key] = true;
    }
    let knockedOut = false;
    if (latest.every(Boolean)) {
      delete save.bossMistakes[item.key];
    } else {
      save.ratingMistakes++;
      if (--save.hearts === 0) {
        knockedOut = true;
        save.hearts = MAX_HEARTS;
        // Preserve access earned before the answer that caused the knockout.
        if (!save.replay) save.accessFloor = Math.max(save.accessFloor, accessBefore);
        if (checkpoint) delete stageAttemptMap(save, checkpoint)[checkpoint.id];
      }
    }
    if (stage && stageComplete(save, stage)) save.completedStages[stage.id] = true;
    const after = summary(catalog, save);
    return { latest, xp: after.xp - before.xp, gold: gains * GOLD_PER_SLOT, level: after.level,
      leveled: after.level > before.level, knockedOut };
  }

  function bossState(save, stage) {
    if (!stage.challenge) return { status: 'none', index: 0 };
    const boss = save.bosses[stage.id];
    if (boss?.status === 'won') return boss;
    if (boss?.status === 'active') {
      return stageComplete(save, stage) ? boss : { status: 'locked', index: boss.index };
    }
    if (save.replay?.bossStageId === stage.id) {
      const ready = save.replay.stageIndex === stage.index && stageComplete(save, stage);
      return { status: ready ? 'ready' : 'locked', index: 0 };
    }
    if (boss?.status === 'failed') return boss;
    return { status: stageComplete(save, stage) ? 'ready' : 'locked', index: 0 };
  }

  function startBoss(catalog, save, stage) {
    if (!canEnter(catalog, save, stage) || bossState(save, stage).status !== 'ready') return false;
    save.bosses[stage.id] = { status: 'active', index: 0 };
    return true;
  }

  function recordBossAnswer(catalog, save, stage, response, expectedIndex) {
    const before = summary(catalog, save);
    const boss = bossState(save, stage);
    const item = stage.challenge?.items[boss.index];
    const latest = item && grade(item, response);
    if (boss.status !== 'active' || expectedIndex !== boss.index || !latest || !canEnter(catalog, save, stage)) {
      return { status: 'stale', xp: 0, level: before.level, leveled: false };
    }
    if (!latest[0]) {
      save.ratingMistakes++;
      boss.status = 'failed';
      save.bossMistakes[item.key] = true;
      save.replay = null;
      return { status: 'failed', xp: 0, level: before.level, leveled: false };
    }
    if (boss.index < stage.challenge.items.length - 1) {
      boss.index++;
      return { status: 'correct', xp: 0, level: before.level, leveled: false };
    }
    boss.status = 'won';
    save.replay = null;
    const after = summary(catalog, save);
    return { status: 'won', xp: BOSS_XP, level: after.level, leveled: after.level > before.level };
  }

  function startBossReplay(catalog, save, stage) {
    if (save.replay || bossState(save, stage).status !== 'failed' || !canEnter(catalog, save, stage)) return false;
    const [stageIndex] = stage.challenge.stageIndexes;
    save.accessFloor = Math.max(save.accessFloor, unlockedIndex(catalog, save));
    save.replay = makeReplay(stage, stageIndex);
    save.current = catalog.stages[stageIndex].id;
    return true;
  }

  function buyPotion(catalog, save) {
    if (summary(catalog, save).gold < POTION_PRICE) return 'gold';
    save.potionPurchases++;
    save.potions++;
    return 'bought';
  }

  function usePotion(save) {
    if (!save.potions) return 'missing';
    if (save.hearts === MAX_HEARTS) return 'full';
    save.potions--;
    save.hearts = Math.min(save.hearts + 2, MAX_HEARTS);
    return 'used';
  }

  function buy(catalog, save, id) {
    const gear = GEAR.find(item => item.id === id);
    if (!gear) return 'missing';
    if (save.owned.includes(id)) return 'owned';
    const stats = summary(catalog, save);
    if (stats.level < gear.level) return 'level';
    if (stats.gold < gear.price) return 'gold';
    save.owned.push(id);
    return 'bought';
  }

  function equip(catalog, save, id) {
    const gear = GEAR.find(item => item.id === id);
    if (!gear || !save.owned.includes(id)) return 'missing';
    if (summary(catalog, save).level < gear.level) return 'level';
    if (save.equipped.includes(id)) {
      save.equipped = save.equipped.filter(item => item !== id);
      return 'removed';
    }
    save.equipped = save.equipped.filter(item => GEAR.find(owned => owned.id === item)?.slot !== gear.slot);
    save.equipped.push(id);
    return 'equipped';
  }

  window.HealthRules = {
    compile, emptySave, decode, summary, unlockedIndex, recordAnswer, buy, equip, isGroup,
    adventureComplete, rating, completeAdventure, ratingBands: RATING_BANDS,
    stageAttempted, stageComplete, wasStageComplete, isReplayStage, exitOpen, canEnter, enterStage,
    bossState, startBoss, recordBossAnswer,
    startBossReplay, buyPotion, usePotion, gear: GEAR, xpPerLevel: XP_PER_LEVEL,
    maxHearts: MAX_HEARTS, potionPrice: POTION_PRICE,
  };
})();
