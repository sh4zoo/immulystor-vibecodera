// Core VibeOS 11 Engine: Main Menu, Intro Cutscene, Draggable Windows Manager,
// Level-based App Unlocks, 11 Real Apps, Randomized Level-Scaled Bug Events & Persistent Saves
window.VibeSim = window.VibeSim || {};

(function () {
  const SAVE_KEY = 'vibecoder_sim_save_v1';
  const DATA = window.VibeSim.DATA;
  const AudioSFX = window.VibeSim.Audio;
  const Chapters = window.VibeSim.Chapters;
  const esc = Chapters.esc;

  // ==================== STATE & SAVE MIGRATION ====================
  function createInitialState() {
    return {
      introSeen: false,
      chapter: 0,
      level: 1,
      xp: 0,
      usd: 5, // 500 ₽ starting gift money
      skill: 0,
      portfolio: 0,
      energy: 100,
      maxEnergy: 100,
      ego: 10,
      panic: 0,
      kirikiBuffSec: 0,
      chillBuffSec: 0,
      millionaire: false,
      victoryShown: false,
      wallpaper: 'bloom',
      unlockedApps: {
        my_pc: true,
        browser: true,
        files: true,
        orders: true,
      },
      flags: {
        tiktokProgress: 0,
      },
      upgrades: {},
      agents: {},
      team: {},
      enterpriseDone: {},
      clientHistory: {}, // { '@client': { orders: n, revenue: usd } }
      activeOrder: null,
      achievements: {},
      stats: {
        windowsReinstalls: 0,
        scams: 0,
        bans: 0,
        sodas: 0,
        kirikis: 0,
        momTotalRub: 0,
        ordersDone: 0,
        bugsFixed: 0,
        totalEarnedUsd: 5,
      },
      nextEventTimer: 36,
    };
  }

  function hasSavedGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(
        parsed &&
        (parsed.introSeen ||
          parsed.chapter > 0 ||
          parsed.level > 1 ||
          (parsed.stats && parsed.stats.ordersDone > 0))
      );
    } catch {
      return false;
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      const merged = {
        ...base,
        ...parsed,
        unlockedApps: { ...base.unlockedApps, ...(parsed.unlockedApps || {}) },
        flags: { ...base.flags, ...(parsed.flags || {}) },
        upgrades: { ...(parsed.upgrades || {}) },
        agents: { ...(parsed.agents || {}) },
        team: { ...(parsed.team || {}) },
        enterpriseDone: { ...(parsed.enterpriseDone || {}) },
        clientHistory: { ...(parsed.clientHistory || {}) },
        achievements: { ...(parsed.achievements || {}) },
        stats: { ...base.stats, ...(parsed.stats || {}) },
      };

      // Seamless migration for saves from pre-OS versions
      if (merged.chapter > 0 || merged.stats.ordersDone > 0) {
        merged.introSeen = true;
      }
      if (!parsed.level) {
        merged.level = Math.max(1, merged.chapter + 1);
      }
      // Migrate active order without new bugEvent schema cleanly
      if (merged.activeOrder && !merged.activeOrder.bugEvent) {
        merged.activeOrder.bugEvent = createOrderBugEvent(merged.activeOrder.steps || 5, merged);
        merged.activeOrder.clicksMade = merged.activeOrder.clicksMade || 0;
      }
      // Retroactively ensure unlockedApps match migrated progress
      DATA.DESKTOP_APPS.forEach((app) => {
        if (app.starter || (app.unlockCondition && app.unlockCondition(merged))) {
          merged.unlockedApps[app.id] = true;
        }
      });

      return merged;
    } catch {
      return createInitialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  let state = loadState();
  let currentScreen = 'menu'; // 'menu' | 'intro' | 'desktop'
  let introIndex = 0;
  let lastClickPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  // Window manager runtime state
  let openWindows = []; // [{ id, zIndex, x, y, width, height, minimized, maximized }]
  let topZ = 30;
  let focusedAppId = null;
  let newlyUnlockedMap = {}; // { appId: true } for pop-in glow
  let selectedFilePreview = null; // for "Мои файлы" viewer

  // ==================== LEVEL & XP SYSTEM ====================
  function xpForNextLevel(lvl) {
    return Math.round(60 * Math.pow(1.38, Math.max(0, lvl - 1)));
  }

  function addXp(amount) {
    if (!amount || amount <= 0) return;
    state.xp += amount;
    let leveledUp = false;
    while (state.xp >= xpForNextLevel(state.level)) {
      state.xp -= xpForNextLevel(state.level);
      state.level += 1;
      leveledUp = true;
    }
    if (leveledUp) {
      AudioSFX.levelUp();
      toast(`⭐ Новый уровень! Теперь ты Уровень ${state.level}`, 'ok');
      spawnFloatPop(`LEVEL UP! Ур. ${state.level}`, '#38bdf8');
      checkAppUnlocks(false);
    }
    saveState();
  }

  // ==================== APP UNLOCK LOGIC ====================
  function isAppUnlocked(appId) {
    return !!state.unlockedApps[appId];
  }

  function getUnlockedAppsList() {
    return DATA.DESKTOP_APPS.filter((a) => isAppUnlocked(a.id));
  }

  function checkAppUnlocks(silent = false) {
    let anyNew = false;
    DATA.DESKTOP_APPS.forEach((app) => {
      if (state.unlockedApps[app.id]) return;
      if (app.starter || (app.unlockCondition && app.unlockCondition(state))) {
        state.unlockedApps[app.id] = true;
        anyNew = true;
        if (!silent) {
          newlyUnlockedMap[app.id] = true;
          AudioSFX.notify();
          toast(`✨ Новое приложение на рабочем столе: ${app.icon} ${app.name}`, 'app');
        }
      }
    });
    if (anyNew) {
      renderDesktopIcons();
      renderStartMenuApps();
      saveState();
    }
  }

  // ==================== RANDOMIZED LEVEL-SCALED BUG ENGINE ====================
  function getBugEventChance(targetState = state) {
    const cfg = DATA.BUG_EVENT_CONFIG;
    if (targetState.level >= cfg.disableLevel || (targetState.agents && (targetState.agents.qa_agent || 0) > 0)) {
      return 0;
    }
    const raw = cfg.baseChance - (targetState.level - 1) * cfg.decayPerLevel;
    return Math.max(cfg.minChance, Math.min(0.95, raw));
  }

  function createOrderBugEvent(steps, targetState = state) {
    const chance = getBugEventChance(targetState);
    const hasIdeBoost = !!(targetState.upgrades && targetState.upgrades.cursor_ide);
    const minStep = Math.min(steps - 1, hasIdeBoost ? 3 : 2);
    const maxStep = Math.max(minStep, steps - 1);
    const scheduled = steps >= 3 && maxStep >= minStep && Math.random() < chance;

    if (!scheduled) {
      return {
        scheduled: false,
        triggerStep: -1,
        active: false,
        resolved: false,
        chanceAtStart: chance,
      };
    }

    // Random interior step: never on 1st click, never after completion
    const triggerStep = minStep + Math.floor(Math.random() * (maxStep - minStep + 1));
    const variant = DATA.BUG_VARIANTS[Math.floor(Math.random() * DATA.BUG_VARIANTS.length)];

    return {
      scheduled: true,
      triggerStep,
      active: false,
      resolved: false,
      bugFile: variant.file,
      bugTitle: variant.title,
      bugHint: variant.hint,
      chanceAtStart: chance,
    };
  }

  // ==================== FORMATTING & ECONOMY MATH ====================
  function fmtUsd(val) {
    const n = Math.floor(val);
    if (n >= 1000000) return '$' + (val / 1000000).toFixed(2) + 'M';
    return '$' + n.toLocaleString('en-US');
  }

  function fmtRub(usdVal) {
    const rub = Math.round(usdVal * DATA.RUB_PER_USD);
    return rub.toLocaleString('ru-RU') + ' ₽';
  }

  function fmtDisplayMoney(usdVal) {
    return state.chapter <= 5 ? fmtRub(usdVal) : fmtUsd(usdVal);
  }

  function getAgentCost(agentDef) {
    const count = state.agents[agentDef.id] || 0;
    return Math.round(agentDef.baseCost * Math.pow(1.32, count));
  }

  function getTeamCost(teamDef) {
    const count = state.team[teamDef.id] || 0;
    return Math.round(teamDef.baseCost * Math.pow(1.42, count));
  }

  function getTotalAgents() {
    return Object.values(state.agents).reduce((a, b) => a + b, 0);
  }

  function getTotalTeam() {
    return Object.values(state.team).reduce((a, b) => a + b, 0);
  }

  function getCrmBonus() {
    if (!isAppUnlocked('crm')) return 0;
    return Math.min(0.5, Math.floor(state.stats.ordersDone / 3) * 0.1);
  }

  function getPayMultiplier() {
    let mult = 1;
    if (state.upgrades.monitor2) mult += 0.35;
    if (state.upgrades.mic) mult += 0.25;
    mult += getCrmBonus();
    if (state.kirikiBuffSec > 0) mult *= 2;
    if (state.chillBuffSec > 0) mult *= 1.5;
    return mult;
  }

  function getIncomePerSec() {
    if (state.chapter < 8) return 0;
    let base = 0;
    DATA.AI_AGENTS.forEach((a) => {
      base += (state.agents[a.id] || 0) * a.income;
    });
    let mult = 1;
    DATA.TEAM_MEMBERS.forEach((t) => {
      const cnt = state.team[t.id] || 0;
      base += cnt * t.income;
      mult += cnt * t.mult;
    });
    if (state.upgrades.mom_mansion) mult *= 1.5;
    if (state.kirikiBuffSec > 0) mult *= 2;
    if (state.chillBuffSec > 0) mult *= 3;
    return base * mult;
  }

  function addMoneyUsd(amount, showPop = true) {
    state.usd = Math.max(0, state.usd + amount);
    if (amount > 0) {
      state.stats.totalEarnedUsd += amount;
      if (showPop) {
        spawnFloatPop(
          state.chapter <= 5 ? `+${fmtRub(amount)}` : `+${fmtUsd(amount)}`,
          '#00f59b'
        );
      }
    }
    checkAppUnlocks(false);
    checkMilestones();
  }

  // ==================== VISUAL EFFECTS & NOTIFICATIONS ====================
  function toast(text, type = 'ok') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `toast ${type}`;
    div.textContent = text;
    container.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateX(24px)';
      div.style.transition = 'all 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3800);
  }

  function spawnFloatPop(text, color = '#00f59b', x = null, y = null) {
    const pop = document.createElement('div');
    pop.className = 'float-pop';
    pop.textContent = text;
    pop.style.color = color;
    const px = x !== null ? x : lastClickPos.x + (Math.random() * 40 - 20);
    const py = y !== null ? y : lastClickPos.y - 16;
    pop.style.left = Math.max(20, Math.min(window.innerWidth - 150, px)) + 'px';
    pop.style.top = Math.max(40, Math.min(window.innerHeight - 80, py)) + 'px';
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 920);
  }

  function shakeScreen() {
    const desk = document.getElementById('screen-desktop');
    if (!desk) return;
    desk.classList.remove('shake');
    void desk.offsetWidth;
    desk.classList.add('shake');
    setTimeout(() => desk.classList.remove('shake'), 480);
  }

  function unlockAchievement(id) {
    if (state.achievements[id]) return;
    const def = DATA.ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    state.achievements[id] = true;
    AudioSFX.levelUp();
    toast(`🏆 Достижение: ${def.icon} ${def.name}`, 'ach');
    updateTaskbarStatus();
    saveState();
  }

  // ==================== CONFETTI ENGINE ====================
  let confettiParticles = [];
  let confettiRunning = false;

  function launchConfetti(count = 160) {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#00f59b', '#fbbf24', '#38bdf8', '#a855f7', '#ff3b5c', '#ffffff'];
    for (let i = 0; i < count; i++) {
      confettiParticles.push({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 6,
        vy: 2.5 + Math.random() * 5,
        size: 5 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 140 + Math.random() * 90,
      });
    }
    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(stepConfetti);
    }
  }

  function stepConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) {
      confettiRunning = false;
      return;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    confettiParticles = confettiParticles.filter((p) => p.life > 0 && p.y < canvas.height + 40);
    confettiParticles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.rot += p.vrot;
      p.life -= 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    if (confettiParticles.length > 0) {
      requestAnimationFrame(stepConfetti);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      confettiRunning = false;
    }
  }

  // ==================== SCREEN TRANSITIONS (MENU / INTRO / DESKTOP) ====================
  function applyWallpaper() {
    document.body.classList.remove('wp-bloom', 'wp-aurora', 'wp-dusk');
    document.body.classList.add(`wp-${state.wallpaper || 'bloom'}`);
  }

  function switchScreen(target) {
    currentScreen = target;
    document.getElementById('screen-menu').classList.toggle('active', target === 'menu');
    document.getElementById('screen-intro').classList.toggle('active', target === 'intro');
    document.getElementById('screen-desktop').classList.toggle('active', target === 'desktop');

    if (target === 'menu') {
      closeStartMenu();
      updateMainMenu();
    } else if (target === 'intro') {
      introIndex = 0;
      renderIntroSlide();
    } else if (target === 'desktop') {
      checkAppUnlocks(true);
      renderDesktopIcons();
      renderStartMenuApps();
      renderTaskbarApps();
      updateTaskbarStatus();
      updateQuestWidget();
    }
  }

  function updateMainMenu() {
    const contBtn = document.getElementById('btn-menu-continue');
    if (contBtn) {
      contBtn.classList.toggle('hidden', !hasSavedGame());
    }
  }

  function renderIntroSlide() {
    const slides = DATA.INTRO_SLIDES;
    const s = slides[Math.min(introIndex, slides.length - 1)];
    const dotsEl = document.getElementById('intro-dots');
    const stageEl = document.getElementById('intro-stage');
    const nextBtn = document.getElementById('btn-intro-next');

    dotsEl.innerHTML = slides
      .map(
        (_, i) =>
          `<div class="intro-dot ${i === introIndex ? 'active' : i < introIndex ? 'done' : ''}"></div>`
      )
      .join('');

    stageEl.innerHTML = `
      <div class="intro-slide-anim">
        <div class="intro-kicker">${esc(s.kicker)} • ${introIndex + 1}/${slides.length}</div>
        <h2 class="intro-heading">${esc(s.title)}</h2>
        <p class="intro-body">${esc(s.text)}</p>
      </div>
    `;

    const isLast = introIndex >= slides.length - 1;
    nextBtn.textContent = isLast ? '🚀 ПРИСТУПИТЬ К РАБОТЕ' : 'ДАЛЕЕ →';
  }

  function completeIntro() {
    AudioSFX.levelUp();
    state.introSeen = true;
    saveState();
    switchScreen('desktop');
    toast('💻 Добро пожаловать в VibeOS 11! Открой «Браузер» или «Заказы» на рабочем столе.', 'app');
  }

  function startNewGameConfirmed() {
    localStorage.removeItem(SAVE_KEY);
    openWindows = [];
    focusedAppId = null;
    newlyUnlockedMap = {};
    selectedFilePreview = null;
    const wl = document.getElementById('windows-layer');
    if (wl) wl.innerHTML = '';
    state = createInitialState();
    applyWallpaper();
    saveState();
    clearOverlay();
    switchScreen('intro');
  }

  // ==================== OVERLAYS & MODALS ====================
  function clearOverlay() {
    const root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
  }

  function showConfirmNewGameModal() {
    AudioSFX.click();
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card" style="max-width:440px; text-align:center;">
          <div style="font-size:38px;">🔄</div>
          <h2 style="margin-top:8px;">Начать новую игру?</h2>
          <p style="margin:10px 0 18px; font-size:13.5px; color:#9aa8c7; line-height:1.5;">
            У тебя уже есть сохранённый прогресс (Уровень ${state.level}). Если начать заново, старое сохранение будет сброшено.
          </p>
          <div style="display:flex; gap:10px;">
            <button class="btn btn-ghost" style="flex:1" data-action="close-overlay">Отмена</button>
            <button class="btn btn-primary" style="flex:1" data-action="start-new-confirmed">Начать заново</button>
          </div>
        </div>
      </div>
    `;
  }

  function showSettingsModal() {
    AudioSFX.click();
    closeStartMenu();
    const soundOn = AudioSFX.isEnabled();
    const bugPct = Math.round(getBugEventChance() * 100);
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card" style="max-width:500px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h2>⚙️ Настройки системы</h2>
            <button class="btn btn-ghost" style="padding:6px 11px;" data-action="close-overlay">✕</button>
          </div>

          <div class="settings-row">
            <div>
              <div style="font-weight:700; font-size:14px;">🔊 Звуковые эффекты</div>
              <div style="font-size:12px; color:#9aa8c7;">Клики, уведомления, газява, хруст кириков</div>
            </div>
            <button class="btn ${soundOn ? 'btn-primary' : 'btn-ghost'}" data-action="toggle-sound-modal">
              ${soundOn ? 'ВКЛ' : 'ВЫКЛ'}
            </button>
          </div>

          <div class="settings-row" style="flex-direction:column; align-items:stretch;">
            <div style="font-weight:700; font-size:14px;">🖼️ Обои рабочего стола Windows 11</div>
            <div class="wp-grid">
              ${DATA.WALLPAPERS.map(
                (w) => `
                <button class="wp-swatch ${state.wallpaper === w.id ? 'active' : ''}"
                  style="background:${w.preview}"
                  data-action="set-wallpaper" data-wp="${w.id}">
                  ${esc(w.name)}
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div class="settings-row">
            <div>
              <div style="font-weight:700; font-size:14px;">🐛 Шанс случайного бага в заказах</div>
              <div style="font-size:12px; color:#9aa8c7;">Снижается с каждым уровнем (отключается на Ур. ${DATA.BUG_EVENT_CONFIG.disableLevel}+ или с QA-Agent)</div>
            </div>
            <span class="scene-badge">${bugPct}% (Ур. ${state.level})</span>
          </div>

          <div class="settings-row" style="border-bottom:none; padding-bottom:0;">
            <div>
              <div style="font-weight:700; font-size:14px; color:#fda4af;">🗑️ Сброс сохранения</div>
              <div style="font-size:12px; color:#9aa8c7;">Полностью очистить прогресс и начать с вступления</div>
            </div>
            <button class="btn btn-danger" data-action="confirm-reset-prompt">Сбросить</button>
          </div>
        </div>
      </div>
    `;
  }

  function showExitModal() {
    AudioSFX.click();
    saveState();
    try {
      window.close();
    } catch {
      // Browsers block window.close() for user-opened tabs
    }
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card" style="max-width:420px; text-align:center;">
          <div style="font-size:44px;">⏻</div>
          <h2 style="margin-top:8px;">До скорой встречи!</h2>
          <p style="margin:10px 0 18px; font-size:13.5px; color:#9aa8c7; line-height:1.5;">
            Весь прогресс автоматически сохранён. Вы можете безопасно закрыть эту вкладку браузера.
          </p>
          <button class="btn btn-cyan btn-block" data-action="close-overlay">Вернуться в главное меню</button>
        </div>
      </div>
    `;
  }

  function showTrojanStorm() {
    AudioSFX.trojan();
    shakeScreen();
    const root = document.getElementById('overlay-root');
    const popups = [
      { title: '☠️ ВНИМАНИЕ! ВИРУС!', body: 'Ваш комп взломан через ChatGPT_CRACK.exe! CPU 100% майнит бобкоины!', top: '5%', left: '3%' },
      { title: '📸 ВЕБ-КАМЕРА АКТИВНА', body: 'Отправляем фотку твоего испуганного лица (130 кг) всем контактам...', top: '5%', right: '3%' },
      { title: '💸 ТРЕБУЕТСЯ ВЫКУП', body: 'Переведите 50 биткоинов или мы удалим папку «Домашка 2024»!', bottom: '10%', left: '3%' },
      { title: '🔥 СИНИЙ ЭКРАН ЧЕРЕЗ 3... 2...', body: 'System32 пошёл погулять. Рекомендуется переустановить Windows!', bottom: '10%', right: '3%' },
    ];

    root.innerHTML = `
      <div class="overlay-backdrop" style="background:rgba(120,0,18,0.55)">
        ${popups
          .map((p) => {
            const pos = [
              p.top ? `top:${p.top}` : '',
              p.bottom ? `bottom:${p.bottom}` : '',
              p.left ? `left:${p.left}` : '',
              p.right ? `right:${p.right}` : '',
            ].filter(Boolean).join(';');
            return `
          <div class="trojan-popup" style="${pos};">
            <div class="trojan-titlebar"><span>${p.title}</span><span>✖</span></div>
            <div class="trojan-content">${p.body}</div>
          </div>
        `;
          })
          .join('')}
        <div class="modal-card danger-modal" style="position:relative; z-index:6000; text-align:center;">
          <div style="font-size:48px;">☠️🚨</div>
          <h2 style="margin-top:8px; color:#ff3b5c;">ЭТО ОКАЗАЛСЯ ТРОЯН!</h2>
          <p style="margin:10px 0 18px; color:#fecdd3; font-size:14px;">
            Твой комп взломали! Экран мигает, окна плодятся сами. Спастись можно только срочно переустановив Windows!
          </p>
          <button class="btn btn-danger btn-lg btn-block" data-action="close-trojan-overlay">
            🔌 ВЫДЕРНУТЬ ШНУР И ПЕРЕУСТАНОВИТЬ WINDOWS!
          </button>
        </div>
      </div>
    `;
  }

  function showThreatCallOverlay() {
    AudioSFX.phoneRing();
    shakeScreen();
    state.panic = 100;
    updateTaskbarStatus();

    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="call-screen">
          <div style="font-size:12px; color:#fda4af; font-weight:800; letter-spacing:1px;">ВХОДЯЩИЙ ЗВОНОК НА XIAOMI</div>
          <div style="font-size:56px; margin:14px 0;">🤬📞</div>
          <div style="font-size:20px; font-weight:900;">НЕИЗВЕСТНЫЙ НОМЕР</div>
          <div style="font-size:13px; color:#fbbf24; margin-top:4px;">@Crypto_Raketka_Boss</div>
          <div style="margin-top:22px;">
            <button class="btn btn-danger btn-lg btn-block" data-action="answer-threat-call">
              📞 Ответить (руки трясутся)
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function showThreatTranscriptOverlay() {
    AudioSFX.error();
    shakeScreen();
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card danger-modal">
          <div style="font-size:12px; color:#ff3b5c; font-weight:900;">🔊 ГРОМКАЯ СВЯЗЬ • 00:09</div>
          <h2 style="margin-top:6px; color:#fff;">🤬 Заказчик в полной ярости!</h2>
          <div class="story-box danger" style="margin-top:12px;">
            «АЛЛО, ВАЙБКОДЕР ХРЕНОВ!! Ты чё нам подсунул?! Вместо нормального ТГ-бота для ракетки ты скинул полурабочий кривой сайт!<br/><br/>
            Слушай сюда: <strong>мы сейчас снесём твой ТГ-аккаунт и подожжём твою хату</strong>, если не решишь вопрос!!»
          </div>
          <button class="btn btn-danger btn-lg btn-block" data-action="go-to-defers">
            😱 СРОЧНО БЕЖАТЬ В ТГ-ЧАТ ДОКСЕРОВ / ДЕФФЕРОВ!
          </button>
        </div>
      </div>
    `;
  }

  function showBanHammerOverlay() {
    AudioSFX.ban();
    shakeScreen();
    state.panic = 100;
    state.stats.bans += 1;
    unlockAchievement('ach_ban');
    updateTaskbarStatus();

    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop" style="background:rgba(100,0,15,0.82)">
        <div class="modal-card danger-modal" style="text-align:center;">
          <div style="font-size:58px;">🔨⛔</div>
          <h1 style="color:#ff3b5c; font-size:26px; margin-top:8px;">ACCOUNT BANNED!</h1>
          <p style="margin:12px 0; font-size:14px; color:#fecdd3; line-height:1.5;">
            Твою ультра-подписку за $65 <strong>забанили из-за аномально большой активности</strong> (9,500 промптов в минуту с прокси)!<br/>
            Ты в панике и не понимаешь, что делать!
          </p>
          <button class="btn btn-danger btn-lg btn-block" data-action="close-ban-overlay">
            😭 Срочно писать в поддержку запрос на разбан!
          </button>
        </div>
      </div>
    `;
  }

  function showRandomEventModal(ev) {
    if (currentScreen !== 'desktop') return;
    const root = document.getElementById('overlay-root');
    if (!root || root.innerHTML.trim() !== '') return;
    AudioSFX.notify();

    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card">
          <div style="font-size:11px; color:#fbbf24; font-weight:800; letter-spacing:1px;">⚡ СЛУЧАЙНОЕ СОБЫТИЕ</div>
          <h2 style="margin-top:6px;">${esc(ev.title)}</h2>
          <p style="margin:10px 0 16px; color:#cbd5e1; font-size:14px; line-height:1.5;">${esc(ev.text)}</p>
          <div class="choice-list">
            ${ev.options
              .map(
                (opt, idx) => `
              <button class="choice-btn" data-action="resolve-event" data-ev="${ev.id}" data-idx="${idx}" ${opt.cost > state.usd ? 'disabled' : ''}>
                👉 ${esc(opt.label)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  function showAchievementsModal() {
    AudioSFX.click();
    closeStartMenu();
    const unlockedCount = Object.keys(state.achievements).length;
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card" style="max-width:680px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h2>🏆 Достижения (${unlockedCount}/${DATA.ACHIEVEMENTS.length})</h2>
            <button class="btn btn-ghost" style="padding:6px 11px;" data-action="close-overlay">✕ Закрыть</button>
          </div>
          <div class="ach-grid">
            ${DATA.ACHIEVEMENTS.map((a) => {
              const ok = !!state.achievements[a.id];
              return `
                <div class="ach-item ${ok ? 'unlocked' : ''}">
                  <div style="font-size:28px;">${ok ? a.icon : '🔒'}</div>
                  <div>
                    <div style="font-size:13px; font-weight:800;">${esc(a.name)}</div>
                    <div style="font-size:11.5px; color:#94a3c4; margin-top:2px;">${esc(a.desc)}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function showVictoryModal() {
    AudioSFX.win();
    launchConfetti(220);
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card gold-modal" style="text-align:center;">
          <div style="font-size:56px;">👑💸🤖</div>
          <div style="font-size:12px; font-weight:900; color:#fbbf24; letter-spacing:1.4px; margin-top:6px;">
            СЕРТИФИКАТ ЦИФРОВОЙ ИМПЕРИИ
          </div>
          <h1 style="font-size:27px; margin:8px 0; color:#fff;">ВАЙБКОДЕРСКИЙ МИЛЛИОНЕР!</h1>
          <p style="font-size:14px; color:#e2e8f0; line-height:1.55; margin-bottom:14px;">
            Ты начал с нуля — со старого ПК и треснутого <strong>Xiaomi за 15 000 ₽</strong> — и построил собственную
            <strong>цифровую империю с командой и армией ИИ-агентов</strong>!
          </p>

          <div class="lifestats-grid" style="margin-bottom:16px; text-align:left;">
            <div class="lifestat-box"><span>💰 Капитал</span><strong>${fmtUsd(state.usd)}</strong></div>
            <div class="lifestat-box"><span>⭐ Уровень</span><strong>Ур. ${state.level}</strong></div>
            <div class="lifestat-box"><span>🤖 ИИ-Агентов</span><strong>${getTotalAgents()}</strong></div>
            <div class="lifestat-box"><span>👥 Команда</span><strong>${getTotalTeam()}</strong></div>
            <div class="lifestat-box"><span>🥤 Выпито газявы</span><strong>${state.stats.sodas}</strong></div>
            <div class="lifestat-box"><span>🥖 Съедено кириков</span><strong>${state.stats.kirikis}</strong></div>
            <div class="lifestat-box"><span>🔨 Словлено банов</span><strong>${state.stats.bans}</strong></div>
            <div class="lifestat-box"><span>👩 Взято у мамки</span><strong>${state.stats.momTotalRub.toLocaleString('ru-RU')} ₽</strong></div>
            <div class="lifestat-box"><span>🏡 Особняк мамке</span><strong>${state.upgrades.mom_mansion ? 'КУПЛЕН! ✅' : 'В магазине'}</strong></div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-gold btn-lg" style="flex:1" data-action="close-overlay">
              🚀 Продолжить (Бесконечный режим)
            </button>
            <button class="btn btn-ghost btn-lg" data-action="confirm-reset-prompt">
              🔄 Начать заново
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== WINDOWS 11 DESKTOP & WINDOW MANAGER ====================
  function getActiveStoryAppId() {
    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];
    if (state.chapter === 6 && state.usd >= 100) return 'browser';
    return chDef.appId || 'browser';
  }

  function renderDesktopIcons() {
    const container = document.getElementById('desktop-icons');
    if (!container) return;
    const activeAppId = getActiveStoryAppId();
    const unlocked = getUnlockedAppsList();

    container.innerHTML = unlocked
      .map((app) => {
        const isNew = !!newlyUnlockedMap[app.id];
        const isStoryTarget = app.id === activeAppId && !state.millionaire;
        const badgeHtml = isNew
          ? `<span class="desktop-icon-badge new-tag">NEW</span>`
          : isStoryTarget
          ? `<span class="desktop-icon-badge">!</span>`
          : '';
        return `
          <button class="desktop-icon ${isNew ? 'newly-unlocked' : ''}" data-action="open-app" data-app="${app.id}" title="${esc(app.desc)}">
            ${badgeHtml}
            <div class="desktop-icon-glyph" style="border-color:${app.accent}55;">
              <span>${app.icon}</span>
            </div>
            <span class="desktop-icon-label">${esc(app.name)}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderStartMenuApps() {
    const grid = document.getElementById('start-apps-grid');
    if (!grid) return;
    const unlocked = getUnlockedAppsList();
    grid.innerHTML = unlocked
      .map(
        (app) => `
      <button class="start-app-item" data-action="open-app" data-app="${app.id}">
        <span>${app.icon}</span>
        <span>${esc(app.name)}</span>
      </button>
    `
      )
      .join('');

    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];
    const avatarStage = state.millionaire ? 3 : chDef.avatarStage;
    const av = document.getElementById('start-user-avatar');
    if (av) av.src = `assets/hero_stage${avatarStage}.jpg`;
    const nameEl = document.getElementById('start-user-name');
    if (nameEl) nameEl.textContent = state.millionaire ? '👑 Вайбкодерский миллионер' : chDef.rank;
    const metaEl = document.getElementById('start-user-meta');
    if (metaEl) metaEl.textContent = `Уровень ${state.level} • Баланс: ${fmtDisplayMoney(state.usd)}`;
  }

  function renderTaskbarApps() {
    const container = document.getElementById('tb-apps');
    if (!container) return;

    // Show open apps + core pinned starter apps that are unlocked
    const pinnedIds = ['my_pc', 'browser', 'orders'];
    const showIds = [...pinnedIds];
    openWindows.forEach((w) => {
      if (!showIds.includes(w.id)) showIds.push(w.id);
    });

    container.innerHTML = showIds
      .filter((id) => isAppUnlocked(id))
      .map((id) => {
        const app = DATA.DESKTOP_APPS.find((a) => a.id === id);
        if (!app) return '';
        const win = openWindows.find((w) => w.id === id);
        const running = !!win;
        const focused = running && !win.minimized && focusedAppId === id;
        return `
          <button class="tb-app-btn ${running ? 'running' : ''} ${focused ? 'focused' : ''}"
            data-action="taskbar-app" data-app="${id}" title="${esc(app.name)}">
            ${app.icon}
          </button>
        `;
      })
      .join('');
  }

  function toggleStartMenu() {
    AudioSFX.click();
    const sm = document.getElementById('start-menu');
    const btn = document.getElementById('btn-start-menu');
    const willOpen = sm.classList.contains('hidden');
    if (willOpen) {
      renderStartMenuApps();
      sm.classList.remove('hidden');
      btn.classList.add('open');
    } else {
      closeStartMenu();
    }
  }

  function closeStartMenu() {
    const sm = document.getElementById('start-menu');
    const btn = document.getElementById('btn-start-menu');
    if (sm) sm.classList.add('hidden');
    if (btn) btn.classList.remove('open');
  }

  function openApp(appId) {
    if (!isAppUnlocked(appId)) {
      AudioSFX.error();
      toast('🔒 Это приложение ещё не разблокировано!', 'warn');
      return;
    }
    closeStartMenu();

    if (newlyUnlockedMap[appId]) {
      delete newlyUnlockedMap[appId];
      renderDesktopIcons();
    }

    const existing = openWindows.find((w) => w.id === appId);
    if (existing) {
      existing.minimized = false;
      const el = document.getElementById(`win-${appId}`);
      if (el) el.classList.remove('minimized');
      focusWindow(appId);
      refreshWindowContent(appId);
      return;
    }

    const app = DATA.DESKTOP_APPS.find((a) => a.id === appId);
    if (!app) return;

    AudioSFX.click();
    const vw = window.innerWidth;
    const vh = window.innerHeight - 54;
    const mobile = isMobileViewport();
    const w = mobile ? vw - 12 : Math.min(app.winWidth || 760, vw - 24);
    const h = mobile ? vh - 12 : Math.min(app.winHeight || 540, vh - 24);
    const cascade = (openWindows.length % 5) * 28;
    const x = mobile ? 6 : Math.max(120, Math.min(vw - w - 16, Math.round((vw - w) / 2) + cascade - 20));
    const y = mobile ? 6 : Math.max(12, Math.min(vh - h - 14, Math.round((vh - h) / 2) + cascade - 20));

    topZ += 1;
    const winObj = { id: appId, zIndex: topZ, x, y, width: w, height: h, minimized: false, maximized: false };
    openWindows.push(winObj);
    focusedAppId = appId;

    const winEl = document.createElement('div');
    winEl.className = 'os-window focused';
    winEl.id = `win-${appId}`;
    winEl.dataset.appId = appId;
    winEl.style.zIndex = String(winObj.zIndex);
    winEl.style.left = `${winObj.x}px`;
    winEl.style.top = `${winObj.y}px`;
    winEl.style.width = `${winObj.width}px`;
    winEl.style.height = `${winObj.height}px`;

    winEl.innerHTML = `
      <div class="win-titlebar" data-drag-app="${appId}">
        <div class="win-title-left">
          <span class="win-title-icon">${app.icon}</span>
          <span class="win-title-text">${esc(app.name)}</span>
        </div>
        <div class="win-controls">
          <button class="win-ctrl-btn" data-action="win-minimize" data-app="${appId}" title="Свернуть">—</button>
          <button class="win-ctrl-btn" data-action="win-maximize" data-app="${appId}" title="Развернуть">□</button>
          <button class="win-ctrl-btn close" data-action="win-close" data-app="${appId}" title="Закрыть">✕</button>
        </div>
      </div>
      <div class="win-body" id="win-body-${appId}"></div>
    `;

    document.getElementById('windows-layer').appendChild(winEl);
    focusWindow(appId);
    refreshWindowContent(appId);
    renderTaskbarApps();
  }

  function focusWindow(appId) {
    const winObj = openWindows.find((w) => w.id === appId);
    if (!winObj) return;
    topZ += 1;
    winObj.zIndex = topZ;
    focusedAppId = appId;
    document.querySelectorAll('.os-window').forEach((el) => {
      el.classList.toggle('focused', el.dataset.appId === appId);
    });
    const el = document.getElementById(`win-${appId}`);
    if (el) el.style.zIndex = String(winObj.zIndex);
    renderTaskbarApps();
  }

  function minimizeWindow(appId) {
    const winObj = openWindows.find((w) => w.id === appId);
    if (!winObj) return;
    AudioSFX.click();
    winObj.minimized = true;
    const el = document.getElementById(`win-${appId}`);
    if (el) el.classList.add('minimized');
    if (focusedAppId === appId) {
      const next = [...openWindows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      focusedAppId = next ? next.id : null;
      if (focusedAppId) focusWindow(focusedAppId);
    }
    renderTaskbarApps();
  }

  function toggleMaximizeWindow(appId) {
    const winObj = openWindows.find((w) => w.id === appId);
    if (!winObj) return;
    AudioSFX.click();
    winObj.maximized = !winObj.maximized;
    const el = document.getElementById(`win-${appId}`);
    if (el) el.classList.toggle('maximized', winObj.maximized);
    focusWindow(appId);
  }

  function closeWindow(appId) {
    const idx = openWindows.findIndex((w) => w.id === appId);
    if (idx === -1) return;
    AudioSFX.click();
    openWindows.splice(idx, 1);
    const el = document.getElementById(`win-${appId}`);
    if (el) {
      el.classList.add('closing');
      setTimeout(() => el.remove(), 170);
    }
    if (focusedAppId === appId) {
      const next = [...openWindows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      focusedAppId = next ? next.id : null;
      if (focusedAppId) focusWindow(focusedAppId);
    }
    renderTaskbarApps();
  }

  // Smooth Window Dragging
  let dragState = null;

  function isMobileViewport() {
    return window.innerWidth <= 780;
  }

  function clampOpenWindowsToViewport() {
    if (isMobileViewport()) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight - 54;
    openWindows.forEach((winObj) => {
      if (winObj.maximized) return;
      const el = document.getElementById(`win-${winObj.id}`);
      if (!el) return;
      winObj.width = Math.min(winObj.width, Math.max(340, vw - 20));
      winObj.height = Math.min(winObj.height, Math.max(280, vh - 20));
      winObj.x = Math.max(8, Math.min(vw - winObj.width - 8, winObj.x));
      winObj.y = Math.max(8, Math.min(vh - winObj.height - 8, winObj.y));
      el.style.width = `${winObj.width}px`;
      el.style.height = `${winObj.height}px`;
      el.style.left = `${winObj.x}px`;
      el.style.top = `${winObj.y}px`;
    });
  }

  function initWindowDragging() {
    window.addEventListener('resize', clampOpenWindowsToViewport);

    document.addEventListener('pointerdown', (e) => {
      const winEl = e.target.closest('.os-window');
      if (winEl) {
        focusWindow(winEl.dataset.appId);
      }

      if (isMobileViewport()) return; // Full-bleed windows on mobile shouldn't drag while scrolling

      const bar = e.target.closest('.win-titlebar');
      if (!bar || e.target.closest('.win-ctrl-btn')) return;

      const appId = bar.dataset.dragApp;
      const winObj = openWindows.find((w) => w.id === appId);
      const targetEl = document.getElementById(`win-${appId}`);
      if (!winObj || !targetEl) return;

      if (winObj.maximized) {
        winObj.maximized = false;
        targetEl.classList.remove('maximized');
        winObj.x = Math.max(8, Math.min(window.innerWidth - winObj.width - 8, e.clientX - winObj.width / 2));
        winObj.y = 12;
        targetEl.style.left = `${winObj.x}px`;
        targetEl.style.top = `${winObj.y}px`;
      }

      dragState = {
        appId,
        winObj,
        el: targetEl,
        offsetX: e.clientX - winObj.x,
        offsetY: e.clientY - winObj.y,
      };
    });

    document.addEventListener('pointermove', (e) => {
      if (!dragState) return;
      const maxX = Math.max(0, window.innerWidth - 120);
      const maxY = Math.max(0, window.innerHeight - 100);
      const nx = Math.max(-dragState.winObj.width + 120, Math.min(maxX, e.clientX - dragState.offsetX));
      const ny = Math.max(4, Math.min(maxY, e.clientY - dragState.offsetY));
      dragState.winObj.x = nx;
      dragState.winObj.y = ny;
      dragState.el.style.left = `${nx}px`;
      dragState.el.style.top = `${ny}px`;
    });

    document.addEventListener('pointerup', () => {
      dragState = null;
    });
  }

  // ==================== APP CONTENT RENDERERS (ALL 11 REAL APPS) ====================
  const api = {
    get state() {
      return state;
    },
    fmtUsd,
    fmtRub,
    getTotalAgents,
    getIncomePerSec,
  };

  function renderAppBody(appId) {
    switch (appId) {
      case 'my_pc':
        return renderMyPcApp();
      case 'browser':
        return renderBrowserApp();
      case 'files':
        return renderFilesApp();
      case 'orders':
        return renderOrdersApp();
      case 'ai_assistant':
        return renderAiAssistantApp();
      case 'telegram':
        return renderTelegramApp();
      case 'shop':
        return renderShopApp();
      case 'vibe_shop':
        return renderVibeShopApp();
      case 'finance':
        return renderFinanceApp();
      case 'crm':
        return renderCrmApp();
      case 'ai_agents':
        return renderAiAgentsApp();
      default:
        return '';
    }
  }

  function refreshWindowContent(appId) {
    const body = document.getElementById(`win-body-${appId}`);
    if (!body) return;
    const prevScroll = body.scrollTop;
    body.innerHTML = renderAppBody(appId);
    body.scrollTop = prevScroll;
  }

  function refreshAllOpenWindows() {
    openWindows.forEach((w) => refreshWindowContent(w.id));
    renderDesktopIcons();
    renderStartMenuApps();
    renderTaskbarApps();
    updateTaskbarStatus();
    updateQuestWidget();
    saveState();
  }

  // --- 1. MY PC ---
  function renderMyPcApp() {
    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];
    const avatarStage = state.millionaire ? 3 : chDef.avatarStage;
    const needXp = xpForNextLevel(state.level);
    const xpPct = Math.min(100, Math.round((state.xp / needXp) * 100));
    const energyPct = Math.round((state.energy / state.maxEnergy) * 100);
    const bugChancePct = Math.round(getBugEventChance() * 100);
    const targetApp = DATA.DESKTOP_APPS.find((a) => a.id === getActiveStoryAppId());

    return `
      <div class="pc-hero-grid">
        <div class="avatar-frame stage-${avatarStage}">
          <img src="assets/hero_stage${avatarStage}.jpg" alt="Профиль" />
        </div>
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <h2 style="font-size:20px; font-weight:900;">${state.millionaire ? '👑 ВАЙБКОДЕРСКИЙ МИЛЛИОНЕР' : esc(chDef.rank)}</h2>
            <span class="scene-badge">УРОВЕНЬ ${state.level}</span>
          </div>
          <div class="spec-row">
            <span class="spec-tag">⚖️ 130 кг</span>
            <span class="spec-tag">📏 167 см</span>
            <span class="spec-tag">💻 ${esc(chDef.device)}</span>
            <span class="spec-tag">🧠 Скилл: ${Math.floor(state.skill)}</span>
          </div>

          <div style="margin-top:10px;">
            <div class="bar-head">
              <span>⭐ Опыт до Ур. ${state.level + 1}</span>
              <span>${state.xp} / ${needXp} XP</span>
            </div>
            <div class="mini-bar" style="height:9px;"><div class="mini-bar-fill xp" style="width:${xpPct}%"></div></div>
          </div>

          <div class="story-box" style="margin-top:12px; margin-bottom:0; padding:11px 13px;">
            <div style="font-size:11px; font-weight:800; color:#38bdf8; margin-bottom:3px;">🎯 ТЕКУЩАЯ ЗАДАЧА</div>
            <div style="font-size:13px; margin-bottom:8px;">${esc(chDef.goal)}</div>
            ${targetApp && isAppUnlocked(targetApp.id) ? `
              <button class="btn btn-cyan" style="padding:7px 12px; font-size:12px;" data-action="open-app" data-app="${targetApp.id}">
                Открыть ${targetApp.icon} ${esc(targetApp.name)} →
              </button>
            ` : ''}
          </div>
        </div>
      </div>

      <div class="bars-grid">
        <div class="stat-card-mini">
          <div class="bar-head"><span>🥤 Энергия</span><span>${energyPct}%</span></div>
          <div class="mini-bar"><div class="mini-bar-fill energy" style="width:${energyPct}%"></div></div>
        </div>
        <div class="stat-card-mini">
          <div class="bar-head"><span>😎 Уверенность</span><span>${Math.round(state.ego)}%</span></div>
          <div class="mini-bar"><div class="mini-bar-fill ego" style="width:${Math.min(100, state.ego)}%"></div></div>
        </div>
        <div class="stat-card-mini">
          <div class="bar-head"><span>😱 Стресс</span><span>${Math.round(state.panic)}%</span></div>
          <div class="mini-bar"><div class="mini-bar-fill panic" style="width:${Math.min(100, state.panic)}%"></div></div>
        </div>
      </div>

      <div class="lifestats-grid">
        <div class="lifestat-box"><span>💰 Баланс</span><strong id="pc-live-balance">${fmtDisplayMoney(state.usd)}</strong></div>
        <div class="lifestat-box"><span>💼 Выполнено заказов</span><strong>${state.stats.ordersDone}</strong></div>
        <div class="lifestat-box"><span>🐛 Риск бага в заказе</span><strong>${bugChancePct}%</strong></div>
        <div class="lifestat-box"><span>🪟 Переустановок Win</span><strong>${state.stats.windowsReinstalls}</strong></div>
        <div class="lifestat-box"><span>🛠️ Починено багов</span><strong>${state.stats.bugsFixed}</strong></div>
        <div class="lifestat-box"><span>📱 Открыто программ</span><strong>${getUnlockedAppsList().length}/${DATA.DESKTOP_APPS.length}</strong></div>
      </div>
    `;
  }

  // --- 2. BROWSER ---
  function renderBrowserApp() {
    if (state.chapter === 0) return Chapters.renderPrologue(api);
    if (state.chapter === 2) return Chapters.renderChapter2(api);
    if (state.chapter === 4) return Chapters.renderChapter4(api);
    if (state.chapter === 7) return Chapters.renderChapter7(api);

    // Chapter 6 reached $100 -> Jump right into Chapter 7!
    if (state.chapter === 6 && state.usd >= 100) {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🌐 Браузер — Цель $100 достигнута!</div>
            <div class="scene-subtitle">У тебя на балансе ${fmtUsd(state.usd)} чистыми — пора переходить к прокси и жирной подписке!</div>
          </div>
          <span class="scene-badge" style="color:#00f59b">ГОТОВО</span>
        </div>
        <div class="story-box gold">
          Ты накопил первые чистые <strong>$100</strong>! Можно купить прокси, оформить зарубежную карту и взять подписку <strong>пожирнее (но не жирнее тебя)</strong>!
        </div>
        <button class="btn btn-gold btn-block btn-lg" data-action="goto-ch7">
          🌐 Перейти к покупке Прокси, Карты и Подписки ULTRA MAX →
        </button>
      `;
    }

    // Standard browser home page when another app hosts the active chapter
    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];
    const targetApp = DATA.DESKTOP_APPS.find((a) => a.id === chDef.appId);
    const unlocked = getUnlockedAppsList();

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🌐 VibeBrowser — Стартовая страница</div>
          <div class="scene-subtitle">Быстрый доступ к твоим сервисам и текущим задачам</div>
        </div>
        <span class="scene-badge">ONLINE</span>
      </div>

      <div class="story-box">
        <strong>Активный этап:</strong> ${esc(chDef.title)}<br/>
        <span style="color:#9aa8c7;">${esc(chDef.goal)}</span>
        ${targetApp && targetApp.id !== 'browser' && isAppUnlocked(targetApp.id) ? `
          <div style="margin-top:10px;">
            <button class="btn btn-primary" data-action="open-app" data-app="${targetApp.id}">
              Перейти в ${targetApp.icon} ${esc(targetApp.name)} →
            </button>
          </div>
        ` : ''}
      </div>

      <h3 style="font-size:13px; color:#9aa8c7; margin-bottom:10px;">ЗАКЛАДКИ ПРИЛОЖЕНИЙ (${unlocked.length} из ${DATA.DESKTOP_APPS.length} открыто)</h3>
      <div class="cards-grid">
        ${DATA.DESKTOP_APPS.filter((a) => a.id !== 'browser')
          .map((a) => {
            const open = isAppUnlocked(a.id);
            return `
              <div class="item-card ${open ? 'owned' : ''}" style="opacity:${open ? 1 : 0.52};">
                <div>
                  <div class="item-title">${open ? a.icon : '🔒'} ${esc(a.name)}</div>
                  <div class="item-desc" style="margin-top:4px;">${open ? esc(a.desc) : `Условие: ${esc(a.unlockLabel)}`}</div>
                </div>
                ${open
                  ? `<button class="btn btn-ghost" style="padding:7px 10px; font-size:12px;" data-action="open-app" data-app="${a.id}">Открыть</button>`
                  : `<span style="font-size:11px; color:#94a3c4;">Ещё не установлено</span>`
                }
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  // --- 3. FILES EXPLORER ---
  function renderFilesApp() {
    const files = [
      {
        id: 'notes',
        icon: '📝',
        name: 'plan_uspeha.txt',
        meta: '2 КБ • Заметки',
        content: `ПЛАН НА БЛИЖАЙШЕЕ ВРЕМЯ:\n1. Разобраться с нейросетями.\n2. Набить руку на первых заказах.\n3. Не скачивать кряки с подозрительных сайтов!\n4. Накопить капитал и автоматизировать работу через ИИ-агентов.\n\nТекущий уровень: ${state.level} | Портфолио: ${state.portfolio} кейсов.`,
      },
    ];

    if (state.chapter >= 3 && (state.flags.ch3Sub === 'review' || state.chapter >= 4)) {
      files.push({
        id: 'kotiki',
        icon: '🐱',
        name: 'kotiki_shop_3000.html',
        meta: '4 КБ • Легендарный сайт',
        isKotiki: true,
      });
    }

    if (state.chapter >= 6) {
      files.push({
        id: 'raketka',
        icon: '🚀',
        name: 'raketka_bot_fixed.py',
        meta: '18 КБ • Починенный бот',
        content: `# Починенный Telegram-бот для Ракетки\n# Все 5 багов исправлены под присмотром дефферов!\nfrom aiogram import Bot, Dispatcher\n\n# Коэффициент больше не улетает в -999x\nMIN_MULTIPLIER = 1.00\n# Токен надёжно спрятан в .env`,
      });
    }

    Object.entries(state.clientHistory).forEach(([client, info]) => {
      files.push({
        id: `client_${client}`,
        icon: '📦',
        name: `project_${client.replace('@', '')}.zip`,
        meta: `${info.orders} зак. • ${fmtUsd(info.revenue)}`,
        content: `Клиент: ${client}\nВыполнено заказов: ${info.orders}\nСуммарная выручка: ${fmtUsd(info.revenue)}\nСтатус: Сдано и оплачено ✅`,
      });
    });

    if (state.millionaire) {
      files.push({
        id: 'cert',
        icon: '🏆',
        name: 'millionaire_certificate.pdf',
        meta: 'Сертификат легенды',
        isCert: true,
      });
    }

    const activeFile = files.find((f) => f.id === selectedFilePreview);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">📁 Мои файлы — C:\\Users\\VibeCoder\\Projects</div>
          <div class="scene-subtitle">Все созданные тобой проекты, артефакты и кейсы портфолио</div>
        </div>
        <span class="scene-badge">ФАЙЛОВ: ${files.length}</span>
      </div>

      <div class="file-grid" style="margin-bottom:14px;">
        ${files
          .map(
            (f) => `
          <button class="file-item" data-action="preview-file" data-file="${esc(f.id)}">
            <span style="font-size:28px;">${f.icon}</span>
            <strong style="font-size:12.5px; word-break:break-all;">${esc(f.name)}</strong>
            <span style="font-size:11px; color:#9aa8c7;">${esc(f.meta)}</span>
          </button>
        `
          )
          .join('')}
      </div>

      ${activeFile ? (
        activeFile.isKotiki
          ? `<div class="kotiki-preview">
               <div class="kotiki-inner">
                 <div class="kotiki-marquee">🐱🔥 ОРАЛЬНЫЙ САЙТ / КОТИКИ ШОП 3000 🔥🐱</div>
                 <div style="margin:8px 0; font-weight:800;">Архивная копия твоего самого первого творения!</div>
                 <button class="kotiki-buy-btn" data-action="kotiki-meme-click">КУПИТЬ КОТИКА</button>
               </div>
             </div>`
          : activeFile.isCert
          ? `<div class="story-box gold">
               <strong>🏆 Сертификат Вайбкодерского Миллионера</strong><br/>
               Капитал: ${fmtUsd(state.usd)}.
               <div style="margin-top:8px;"><button class="btn btn-gold" data-action="show-victory">Открыть сертификат</button></div>
             </div>`
          : `<div class="story-box" style="font-family:'JetBrains Mono', monospace; font-size:12px; white-space:pre-wrap;">${esc(activeFile.content)}</div>`
      ) : `<div class="story-box" style="color:#9aa8c7;">Нажми на любой файл выше, чтобы открыть предпросмотр.</div>`}
    `;
  }

  // --- SHARED ACTIVE ORDER WORKBENCH (used in both "Заказы" and "Telegram") ---
  function renderActiveOrderWorkbench() {
    const ao = state.activeOrder;
    if (!ao) return '';
    const pct = Math.min(100, Math.round((ao.progress / ao.steps) * 100));
    const allDone = ao.progress >= ao.steps;
    const bug = ao.bugEvent || { active: false, resolved: false };
    const bonusMult = bug.resolved ? 1.2 : 1.1;

    return `
      <div class="ai-window" style="margin-bottom:16px; border-color:rgba(0,245,155,0.45);">
        <div class="ai-topbar">
          <span>⚡ В работе: ${esc(ao.title)}</span>
          <span style="color:#00f59b;">Гонорар: ${fmtDisplayMoney(ao.pay)}</span>
        </div>
        <div style="padding:14px;">
          <div style="font-size:12.5px; color:#9aa8c7; margin-bottom:10px;">
            Заказчик: <strong>${esc(ao.client)}</strong> • ${esc(ao.desc)}
          </div>
          <div class="mission-progress-labels">
            <span>Прогресс задачи: ${ao.progress}/${ao.steps} шагов</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track" style="height:14px; margin-bottom:12px;">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>

          ${bug.active ? `
            <div class="bug-alert-card">
              <div>
                <div class="bug-code">🐛 СЛУЧАЙНЫЙ БАГ • ${esc(bug.bugFile)}</div>
                <div style="font-size:13.5px; font-weight:800; color:#fff; margin-top:3px;">${esc(bug.bugTitle)}</div>
                <div style="font-size:12px; color:#fecdd3; margin-top:2px;">${esc(bug.bugHint)} Почини ради +20% чаевых!</div>
              </div>
              <button class="btn btn-danger" style="white-space:nowrap;" data-action="order-fix-bug">
                🛠️ Пофиксить баг
              </button>
            </div>
          ` : ''}

          ${bug.resolved ? `
            <div style="font-size:12px; color:#00f59b; font-weight:700; margin-bottom:10px;">
              ✅ Случайный баг успешно устранён! Код чист (+20% бонус при сдаче).
            </div>
          ` : ''}

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            ${!allDone
              ? `<button class="btn btn-primary btn-lg" style="flex:1" data-action="order-work-click">
                   ⚡ Выполнять задачу (Промпт / Код) ${state.upgrades.cursor_ide ? '[x2 IDE]' : ''}
                 </button>`
              : `<button class="btn btn-gold btn-lg" style="flex:1" data-action="order-submit">
                   ${bug.active
                     ? `😬 Сдать с неисправленным багом (риск штрафа -35%)`
                     : `✅ Сдать проект (+${fmtDisplayMoney(Math.round(ao.pay * bonusMult))})`}
                 </button>`
            }
            <button class="btn btn-ghost" data-action="order-cancel">Отменить</button>
          </div>
        </div>
      </div>
    `;
  }

  // --- 4. ORDERS APP (Starter Tasks + Full Workbench) ---
  function renderOrdersApp() {
    const bugPct = Math.round(getBugEventChance() * 100);
    const qaAuto = (state.agents.qa_agent || 0) > 0;

    let html = `
      <div class="scene-header">
        <div>
          <div class="scene-title">💼 Заказы — Рабочая среда (Вайб-IDE)</div>
          <div class="scene-subtitle">
            Выполняй задачи, получай опыт и деньги • Риск случайного бага: <strong>${bugPct}%</strong> ${qaAuto ? '(QA-Agent активен)' : `(Ур. ${state.level})`}
          </div>
        </div>
        <span class="scene-badge">МНОЖИТЕЛЬ: x${getPayMultiplier().toFixed(2)}</span>
      </div>
    `;

    html += renderActiveOrderWorkbench();

    html += `<h3 style="font-size:13.5px; color:#00f59b; margin-bottom:8px;">🧩 Начальные мини-заказы (доступны с Ур. 1)</h3>`;
    html += `<div class="cards-grid" style="margin-bottom:16px;">`;
    DATA.STARTER_TASKS.forEach((t) => {
      const locked = state.level < t.minLevel;
      const calcPay = Math.round(t.pay * getPayMultiplier());
      html += `
        <div class="item-card">
          <div>
            <div class="item-head">
              <div class="item-title">${esc(t.title)}</div>
              <div class="item-price">${fmtDisplayMoney(calcPay)}</div>
            </div>
            <div style="font-size:11px; color:#38bdf8; margin:3px 0;">${esc(t.client)} • Шагов: ${t.steps} • +${t.xp} XP</div>
            <div class="item-desc">${esc(t.desc)}</div>
          </div>
          <button class="btn btn-primary" data-action="take-starter" data-id="${t.id}" ${locked || state.activeOrder ? 'disabled' : ''}>
            ${locked ? `🔒 Нужен Ур. ${t.minLevel}` : state.activeOrder ? 'Уже в работе' : 'Взять задачу'}
          </button>
        </div>
      `;
    });
    html += `</div>`;

    if (state.chapter >= 6) {
      html += `
        <div class="story-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <span>💬 Крупные коммерческие заказы и энтерпрайз-контракты доступны в <strong>Telegram</strong>!</span>
          <button class="btn btn-cyan" data-action="open-app" data-app="telegram">Открыть 💬 Telegram</button>
        </div>
      `;
    }

    return html;
  }

  // --- 5. AI ASSISTANT ---
  function renderAiAssistantApp() {
    if (state.chapter === 1) return Chapters.renderChapter1(api);
    if (state.chapter === 3) return Chapters.renderChapter3(api);

    const hasOrder = !!state.activeOrder;
    const canBoostOrder = hasOrder && state.activeOrder.progress < state.activeOrder.steps;

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">✨ AI Assistant — Промпт-копилот</div>
          <div class="scene-subtitle">Помогает ускорять активные заказы и тренировать навык вайбкодинга</div>
        </div>
        <span class="scene-badge">СКИЛЛ: ${Math.floor(state.skill)}</span>
      </div>

      <div class="story-box">
        ${state.chapter < 5
          ? 'Ты уже прошёл базовые этапы с DeepSeek и бесплатным ChatGPT. Тренируй промптинг здесь, чтобы качать опыт и скилл!'
          : 'Подключена рабочая подписка. Используй ИИ-ассистента для ускорения текущего заказа или тренировки промптов!'}
      </div>

      <div class="cards-grid">
        <div class="item-card owned">
          <div>
            <div class="item-title">⚡ Сгенерировать модуль кода</div>
            <div class="item-desc" style="margin-top:5px;">
              ${canBoostOrder
                ? `Моментально продвинет текущий заказ «${esc(state.activeOrder.title)}» на +2 шага!`
                : 'Возьми заказ в «Заказах» или «Telegram», чтобы ускорить его через AI Assistant.'}
            </div>
          </div>
          <button class="btn btn-primary" data-action="ai-boost-order" ${!canBoostOrder || state.energy < 15 ? 'disabled' : ''}>
            ${canBoostOrder ? '🚀 Ускорить заказ (-15 энергии)' : 'Нет активного заказа'}
          </button>
        </div>

        <div class="item-card">
          <div>
            <div class="item-title">🧠 Тренировка промпт-инжиниринга</div>
            <div class="item-desc" style="margin-top:5px;">Протестируй новый системный промпт: +2 Скилла и +18 XP за 12 энергии.</div>
          </div>
          <button class="btn btn-cyan" data-action="ai-practice" ${state.energy < 12 ? 'disabled' : ''}>
            ✨ Потренироваться (+18 XP)
          </button>
        </div>
      </div>
    `;
  }

  // --- 6. TELEGRAM ---
  function renderTelegramApp() {
    if (state.chapter === 5) return Chapters.renderChapter5(api);

    let html = `
      <div class="scene-header">
        <div>
          <div class="scene-title">💬 Telegram — Заказы и Контракты</div>
          <div class="scene-subtitle">Коммерческая биржа клиентов • Множитель оплаты: x${getPayMultiplier().toFixed(2)} • Шанс бага: ${Math.round(getBugEventChance() * 100)}%</div>
        </div>
        <span class="scene-badge">ПОРТФОЛИО: ${state.portfolio}</span>
      </div>
    `;

    if (state.chapter === 6 && state.usd >= 100) {
      html += `
        <div class="story-box gold" style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <div>
            <strong>🔥 НАКОПЛЕНО $100 ЧИСТЫМИ!</strong><br/>
            Пора открыть Браузер и купить прокси, зарубежную карту и жирную подписку!
          </div>
          <button class="btn btn-gold" data-action="goto-ch7">🌐 Перейти к Прокси и Подписке →</button>
        </div>
      `;
    }

    html += renderActiveOrderWorkbench();

    if (state.chapter >= 8) {
      const totalAgents = getTotalAgents();
      html += `
        <h3 style="font-size:13.5px; color:#fbbf24; margin-bottom:8px;">👑 ЭНТЕРПРАЙЗ-КОНТРАКТЫ</h3>
        <div class="cards-grid" style="margin-bottom:16px;">
          ${DATA.ENTERPRISE_CONTRACTS.map((c) => {
            const done = !!state.enterpriseDone[c.id];
            const locked = totalAgents < c.minAgents;
            return `
              <div class="item-card enterprise ${done ? 'owned' : ''}">
                <div>
                  <div class="item-head">
                    <div class="item-title">${esc(c.title)}</div>
                    <div class="item-price" style="color:#fbbf24">${fmtUsd(c.pay)}</div>
                  </div>
                  <div style="font-size:11px; color:#cbd5e1; margin:4px 0;">${esc(c.client)}</div>
                  <div class="item-desc">${esc(c.desc)}</div>
                </div>
                <button class="btn ${done ? 'btn-ghost' : 'btn-gold'}" data-action="take-enterprise" data-id="${c.id}" ${done || locked || state.activeOrder ? 'disabled' : ''}>
                  ${done ? '✅ Контракт закрыт!' : locked ? `🔒 Нужно ${c.minAgents} ИИ-агентов` : state.activeOrder ? 'Заверши текущий заказ' : '🚀 Взять контракт'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    html += `<h3 style="font-size:13.5px; color:#38bdf8; margin-bottom:8px;">💼 Заказы от клиентов Telegram</h3>`;
    html += `<div class="cards-grid">`;
    DATA.FREELANCE_ORDERS.forEach((o) => {
      const locked = state.skill < o.minSkill;
      const calcPay = Math.round(o.pay * getPayMultiplier());
      html += `
        <div class="item-card">
          <div>
            <div class="item-head">
              <div class="item-title">${esc(o.title)}</div>
              <div class="item-price">${fmtUsd(calcPay)}</div>
            </div>
            <div style="font-size:11px; color:#38bdf8; margin:3px 0;">${esc(o.client)} • Шагов: ${o.steps} • +${o.xp} XP</div>
            <div class="item-desc">${esc(o.desc)}</div>
          </div>
          <button class="btn btn-cyan" data-action="take-order" data-id="${o.id}" ${locked || state.activeOrder ? 'disabled' : ''}>
            ${locked ? `🔒 Нужен скилл ${o.minSkill}` : state.activeOrder ? 'Занят заказом' : 'Взять в работу'}
          </button>
        </div>
      `;
    });
    html += `</div>`;

    return html;
  }

  // --- 7. SHOP ---
  function renderShopApp() {
    const items = DATA.SHOP_UPGRADES.filter((u) => state.chapter >= u.minChapter || u.minChapter <= 6);
    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🛒 Магазин апгрейдов рабочего места</div>
          <div class="scene-subtitle">Усиливай сетап, повышай чек и не забудь про особняк для мамы</div>
        </div>
        <span class="scene-badge" id="shop-live-balance">БАЛАНС: ${fmtUsd(state.usd)}</span>
      </div>

      <div class="cards-grid">
        ${items
          .map((u) => {
            const owned = !!state.upgrades[u.id];
            const canBuy = !owned && state.usd >= u.cost;
            return `
              <div class="item-card ${owned ? 'owned' : ''} ${u.id === 'mom_mansion' ? 'enterprise' : ''}">
                <div>
                  <div class="item-head">
                    <div class="item-title">${u.icon} ${esc(u.name)}</div>
                    <div class="item-price">${fmtUsd(u.cost)}</div>
                  </div>
                  <div class="item-desc" style="margin-top:6px;">${esc(u.desc)}</div>
                </div>
                <button class="btn ${owned ? 'btn-ghost' : u.id === 'mom_mansion' ? 'btn-gold' : 'btn-primary'}"
                  data-action="buy-upgrade" data-id="${u.id}" ${!canBuy ? 'disabled' : ''}>
                  ${owned ? '✅ Куплено' : state.usd >= u.cost ? `Купить за ${fmtUsd(u.cost)}` : `Нужно ${fmtUsd(u.cost)}`}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  // --- 8. VIBE SHOP ("Ларёк вайба" — Unlockable Desktop App!) ---
  function renderVibeShopApp() {
    const freeSnacks = (state.team.snack_director || 0) > 0;
    const sodaCost = freeSnacks ? 0 : 3;
    const kirikiCost = freeSnacks ? 0 : 2;
    const energyPct = Math.round((state.energy / state.maxEnergy) * 100);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🏪 Ларёк вайба</div>
          <div class="scene-subtitle">Топливо настоящего вайбкодера: холодная газява и хрустящие кирики</div>
        </div>
        <span class="scene-badge" id="vibeshop-live-buff">
          ${state.chillBuffSec > 0
            ? `🥤 ЧИЛЛ x3 (${Math.ceil(state.chillBuffSec)}с)`
            : state.kirikiBuffSec > 0
            ? `🥖 КИРИКИ x2 (${Math.ceil(state.kirikiBuffSec)}с)`
            : 'Без баффа'}
        </span>
      </div>

      <div class="bars-grid" style="grid-template-columns:1fr 1fr; margin-top:0;">
        <div class="stat-card-mini">
          <div class="bar-head"><span>🥤 Энергия</span><span>${energyPct}%</span></div>
          <div class="mini-bar"><div class="mini-bar-fill energy" style="width:${energyPct}%"></div></div>
        </div>
        <div class="stat-card-mini">
          <div class="bar-head"><span>😱 Паника</span><span>${Math.round(state.panic)}%</span></div>
          <div class="mini-bar"><div class="mini-bar-fill panic" style="width:${Math.min(100, state.panic)}%"></div></div>
        </div>
      </div>

      <div class="cards-grid" style="margin-bottom:14px;">
        <div class="item-card">
          <div>
            <div class="item-head">
              <div class="item-title">🥤 Холодная Газява</div>
              <div class="item-price">${freeSnacks ? 'FREE' : '$3'}</div>
            </div>
            <div class="item-desc" style="margin-top:6px;">
              Мгновенно восстанавливает <strong>+35 энергии</strong> и снимает <strong>-20 паники</strong>. Выпито всего: ${state.stats.sodas}.
            </div>
          </div>
          <button class="btn btn-cyan" data-action="drink-soda" ${state.usd < sodaCost ? 'disabled' : ''}>
            🥤 Хлебнуть газявы (${freeSnacks ? 'Бесплатно' : '$3'})
          </button>
        </div>

        <div class="item-card">
          <div>
            <div class="item-head">
              <div class="item-title">🥖 Пачка Кириков</div>
              <div class="item-price">${freeSnacks ? 'FREE' : '$2'}</div>
            </div>
            <div class="item-desc" style="margin-top:6px;">
              Даёт <strong>x2 к доходу от заказов и ИИ-агентов на 15 секунд</strong>! Съедено пачек: ${state.stats.kirikis}.
            </div>
          </div>
          <button class="btn btn-gold" data-action="eat-kiriki" ${state.usd < kirikiCost ? 'disabled' : ''}>
            🥖 Похрустеть кириками (${freeSnacks ? 'Бесплатно' : '$2'})
          </button>
        </div>
      </div>

      ${state.chapter >= 8 ? `
        <div class="chill-hero-banner" style="margin-bottom:0;">
          <div>
            <div style="font-weight:900; font-size:14.5px;">🔥 Комбо Миллионера: Газява + Кирики</div>
            <div style="font-size:12px; color:#cbd5e1;">Полная энергия + моментальный бонус + x3 доход агентов на 12 сек!</div>
          </div>
          <button class="chill-big-btn" data-action="chill-soda-kiriki">🥤 ЗАЧИЛЛИТЬ (x3)!</button>
        </div>
      ` : ''}
    `;
  }

  // --- 9. FINANCE APP ---
  function renderFinanceApp() {
    const inc = getIncomePerSec();
    const crmPct = Math.round(getCrmBonus() * 100);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">💳 Финансы и Аналитика</div>
          <div class="scene-subtitle">Полный обзор капитала, пассивных потоков и активных множителей</div>
        </div>
        <span class="scene-badge" id="finance-live-balance">${fmtUsd(state.usd)}</span>
      </div>

      <div class="lifestats-grid" style="margin-bottom:14px;">
        <div class="lifestat-box"><span>💵 Баланс ($)</span><strong id="fin-usd">${fmtUsd(state.usd)}</strong></div>
        <div class="lifestat-box"><span>₽ Эквивалент (₽)</span><strong id="fin-rub">${fmtRub(state.usd)}</strong></div>
        <div class="lifestat-box"><span>📈 Всего заработано</span><strong>${fmtUsd(state.stats.totalEarnedUsd)}</strong></div>
        <div class="lifestat-box"><span>⚡ Доход / сек</span><strong style="color:#00f59b" id="fin-sec">+${fmtUsd(inc)}/с</strong></div>
        <div class="lifestat-box"><span>⏱️ Доход / мин</span><strong id="fin-min">+${fmtUsd(inc * 60)}/м</strong></div>
        <div class="lifestat-box"><span>👩 Инвестиции мамы</span><strong>${state.stats.momTotalRub.toLocaleString('ru-RU')} ₽</strong></div>
      </div>

      <div class="story-box">
        <strong>Активные множители заказов: x${getPayMultiplier().toFixed(2)}</strong><br/>
        <span style="font-size:12.5px; color:#9aa8c7;">
          • Второй монитор: ${state.upgrades.monitor2 ? '+35% ✅' : 'не куплен'}<br/>
          • Студийный микрофон: ${state.upgrades.mic ? '+25% ✅' : 'не куплен'}<br/>
          • Бонус лояльности CRM: +${crmPct}%<br/>
          • Активные баффы: ${state.chillBuffSec > 0 ? 'Чилл x1.5 (агенты x3)' : state.kirikiBuffSec > 0 ? 'Кирики x2' : 'нет'}
        </span>
      </div>

      <div style="display:flex; justify-content:space-between; font-size:12px; color:#9aa8c7;">
        <span>Скамов на FanPuy: ${state.stats.scams}</span>
        <span>Банов аккаунта: ${state.stats.bans}</span>
        <span>Агентов: ${getTotalAgents()} • Отделов: ${getTotalTeam()}</span>
      </div>
    `;
  }

  // --- 10. CRM SYSTEM ---
  function renderCrmApp() {
    const entries = Object.entries(state.clientHistory);
    const crmPct = Math.round(getCrmBonus() * 100);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">📊 CRM-система и Клиенты</div>
          <div class="scene-subtitle">База заказчиков • Каждые 3 выполненных заказа дают +10% к оплате (до +50%)</div>
        </div>
        <span class="scene-badge" style="color:#f472b6; border-color:#f472b655;">БОНУС CRM: +${crmPct}%</span>
      </div>

      ${entries.length === 0
        ? `<div class="story-box">Пока в базе нет записей о закрытых заказах. Закрой любой заказ в «Заказах» или «Telegram», и клиент появится здесь!</div>`
        : `<div class="cards-grid">
             ${entries
               .map(
                 ([client, info]) => `
               <div class="item-card owned">
                 <div class="item-head">
                   <div class="item-title">👤 ${esc(client)}</div>
                   <div class="item-price">${fmtUsd(info.revenue)}</div>
                 </div>
                 <div class="item-desc">Закрытых проектов: <strong>${info.orders}</strong> • Лояльность: ${'⭐'.repeat(Math.min(5, info.orders + 1))}</div>
               </div>
             `
               )
               .join('')}
           </div>`
      }
    `;
  }

  // --- 11. AI AGENTS ---
  function renderAiAgentsApp() {
    const inc = getIncomePerSec();
    const pct = Math.min(100, (state.usd / 1000000) * 100);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🤖 AI Agents — Автоматизация и Команда</div>
          <div class="scene-subtitle">Агенты и отделы работают 24/7, принося пассивный доход в реальном времени</div>
        </div>
        <span class="scene-badge" style="color:#00f59b" id="agents-live-income">+${fmtUsd(inc)}/сек</span>
      </div>

      <div class="chill-hero-banner">
        <div>
          <div style="font-size:15px; font-weight:900;">
            🥤 Чилл-режим ${state.chillBuffSec > 0 ? `<span style="color:#fbbf24">(x3 • ${Math.ceil(state.chillBuffSec)}с)</span>` : ''}
          </div>
          <div style="font-size:12px; color:#cbd5e1;">
            Газява + Кирики: моментальный бонус + <strong>x3 к доходу агентов на 12 сек</strong>!
          </div>
        </div>
        <button class="chill-big-btn" data-action="chill-soda-kiriki">🥤 ГАЗЯВА + КИРИКИ!</button>
      </div>

      <div style="margin-bottom:14px;">
        <div class="mission-progress-labels">
          <span>Цель капитала: ${state.millionaire ? '🏆 ДОСТИГНУТО!' : `${pct.toFixed(1)}%`}</span>
          <span id="agents-goal-val">${fmtUsd(state.usd)} / $1,000,000</span>
        </div>
        <div class="progress-track" style="height:12px;">
          <div class="progress-fill" id="agents-goal-bar" style="width:${pct}%"></div>
        </div>
      </div>

      ${state.millionaire ? `
        <div style="margin-bottom:14px;">
          <button class="btn btn-gold btn-block" data-action="show-victory">🏆 Открыть Сертификат Миллионера</button>
        </div>
      ` : ''}

      <h3 style="font-size:13.5px; color:#38bdf8; margin-bottom:8px;">🤖 Автономные ИИ-Агенты</h3>
      <div class="cards-grid" style="margin-bottom:16px;">
        ${DATA.AI_AGENTS.map((a) => {
          const count = state.agents[a.id] || 0;
          const cost = getAgentCost(a);
          return `
            <div class="item-card ${count > 0 ? 'owned' : ''}">
              <div>
                <div class="item-head">
                  <div class="item-title">${a.icon} ${esc(a.name)} <span style="color:#38bdf8">x${count}</span></div>
                  <div class="item-price">${fmtUsd(cost)}</div>
                </div>
                <div style="font-size:11.5px; color:#00f59b; font-weight:700; margin:3px 0;">+${fmtUsd(a.income)}/сек за шт.</div>
                <div class="item-desc">${esc(a.desc)}</div>
              </div>
              <button class="btn btn-primary" data-action="buy-agent" data-id="${a.id}" ${state.usd < cost ? 'disabled' : ''}>
                Запустить за ${fmtUsd(cost)}
              </button>
            </div>
          `;
        }).join('')}
      </div>

      <h3 style="font-size:13.5px; color:#fbbf24; margin-bottom:8px;">👥 Команда и инфраструктура (Множители!)</h3>
      <div class="cards-grid">
        ${DATA.TEAM_MEMBERS.map((t) => {
          const count = state.team[t.id] || 0;
          const cost = getTeamCost(t);
          return `
            <div class="item-card enterprise ${count > 0 ? 'owned' : ''}">
              <div>
                <div class="item-head">
                  <div class="item-title">${t.icon} ${esc(t.name)} <span style="color:#fbbf24">x${count}</span></div>
                  <div class="item-price" style="color:#fbbf24">${fmtUsd(cost)}</div>
                </div>
                <div style="font-size:11.5px; color:#fbbf24; font-weight:700; margin:3px 0;">+${fmtUsd(t.income)}/с • +${Math.round(t.mult * 100)}% множитель</div>
                <div class="item-desc">${esc(t.desc)}</div>
              </div>
              <button class="btn btn-gold" data-action="buy-team" data-id="${t.id}" ${state.usd < cost ? 'disabled' : ''}>
                Нанять за ${fmtUsd(cost)}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // ==================== TASKBAR, CLOCK & LIVE TICK UPDATES ====================
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const tEl = document.getElementById('tb-time');
    const dEl = document.getElementById('tb-date');
    if (tEl) tEl.textContent = `${hh}:${mm}`;
    if (dEl) dEl.textContent = `${dd}.${mo}.${yyyy}`;
  }

  function updateQuestWidget() {
    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];
    const lbl = document.getElementById('quest-widget-label');
    const txt = document.getElementById('quest-widget-text');
    if (!lbl || !txt) return;

    if (state.millionaire) {
      lbl.textContent = '👑 ИМПЕРИЯ ПОСТРОЕНА';
      txt.textContent = `Бесконечный режим • Капитал: ${fmtUsd(state.usd)}`;
    } else if (state.chapter === 6 && state.usd >= 100) {
      lbl.textContent = '🌐 ДОСТУПНА ГЛАВА 7';
      txt.textContent = 'Открой Браузер: купи прокси, заруб. карту и подписку ULTRA MAX!';
    } else {
      lbl.textContent = state.chapter === 0 ? 'АКТИВНАЯ ЗАДАЧА • ПРОЛОГ' : `АКТИВНАЯ ЗАДАЧА • ГЛАВА ${state.chapter}`;
      txt.textContent = chDef.goal;
    }
  }

  function updateTaskbarStatus() {
    const inc = getIncomePerSec();
    const energyPct = Math.round((state.energy / state.maxEnergy) * 100);
    const tbMoney = document.getElementById('tb-money');
    const tbSub = document.getElementById('tb-sub');
    if (tbMoney) tbMoney.textContent = fmtDisplayMoney(state.usd);
    if (tbSub) {
      tbSub.textContent = inc > 0
        ? `Ур. ${state.level} • +${fmtUsd(inc)}/с`
        : `Ур. ${state.level} • ⚡${energyPct}%`;
    }

    const achCount = document.getElementById('tb-ach-count');
    if (achCount) achCount.textContent = `${Object.keys(state.achievements).length}/${DATA.ACHIEVEMENTS.length}`;

    const buffPill = document.getElementById('tb-buff-pill');
    if (buffPill) {
      if (state.chillBuffSec > 0) {
        buffPill.classList.remove('hidden');
        buffPill.textContent = `🥤 x3 ${Math.ceil(state.chillBuffSec)}с`;
      } else if (state.kirikiBuffSec > 0) {
        buffPill.classList.remove('hidden');
        buffPill.textContent = `🥖 x2 ${Math.ceil(state.kirikiBuffSec)}с`;
      } else {
        buffPill.classList.add('hidden');
      }
    }

    // Live-update open window numeric badges & buy button disabled states without re-rendering full DOM
    const shopBal = document.getElementById('shop-live-balance');
    if (shopBal) shopBal.textContent = `БАЛАНС: ${fmtUsd(state.usd)}`;

    const pcBal = document.getElementById('pc-live-balance');
    if (pcBal) pcBal.textContent = fmtDisplayMoney(state.usd);

    const finBal = document.getElementById('finance-live-balance');
    if (finBal) {
      finBal.textContent = fmtUsd(state.usd);
      const fu = document.getElementById('fin-usd');
      const fr = document.getElementById('fin-rub');
      const fs = document.getElementById('fin-sec');
      const fm = document.getElementById('fin-min');
      if (fu) fu.textContent = fmtUsd(state.usd);
      if (fr) fr.textContent = fmtRub(state.usd);
      if (fs) fs.textContent = `+${fmtUsd(inc)}/с`;
      if (fm) fm.textContent = `+${fmtUsd(inc * 60)}/м`;
    }

    const agInc = document.getElementById('agents-live-income');
    if (agInc) {
      agInc.textContent = `+${fmtUsd(inc)}/сек`;
      const gv = document.getElementById('agents-goal-val');
      const gb = document.getElementById('agents-goal-bar');
      if (gv) gv.textContent = `${fmtUsd(state.usd)} / $1,000,000`;
      if (gb) gb.style.width = `${Math.min(100, (state.usd / 1000000) * 100)}%`;
    }

    const vsBuff = document.getElementById('vibeshop-live-buff');
    if (vsBuff) {
      vsBuff.textContent =
        state.chillBuffSec > 0
          ? `🥤 ЧИЛЛ x3 (${Math.ceil(state.chillBuffSec)}с)`
          : state.kirikiBuffSec > 0
          ? `🥖 КИРИКИ x2 (${Math.ceil(state.kirikiBuffSec)}с)`
          : 'Без баффа';
    }

    document.querySelectorAll('[data-action="buy-agent"]').forEach((btn) => {
      const def = DATA.AI_AGENTS.find((a) => a.id === btn.dataset.id);
      if (def) btn.disabled = state.usd < getAgentCost(def);
    });
    document.querySelectorAll('[data-action="buy-team"]').forEach((btn) => {
      const def = DATA.TEAM_MEMBERS.find((t) => t.id === btn.dataset.id);
      if (def) btn.disabled = state.usd < getTeamCost(def);
    });
    document.querySelectorAll('[data-action="buy-upgrade"]').forEach((btn) => {
      const def = DATA.SHOP_UPGRADES.find((u) => u.id === btn.dataset.id);
      if (def) btn.disabled = !!state.upgrades[def.id] || state.usd < def.cost;
    });
  }

  function checkMilestones() {
    if (state.chapter === 6 && state.usd >= 100 && !state.achievements.ach_100) {
      unlockAchievement('ach_100');
      toast('💵 Накоплено $100 чистыми! Открой Браузер для Главы 7!', 'ok');
      updateQuestWidget();
      renderDesktopIcons();
      refreshWindowContent('telegram');
      refreshWindowContent('browser');
    }

    if (state.chapter >= 8 && state.usd >= 1000000 && !state.millionaire) {
      state.millionaire = true;
      state.victoryShown = true;
      state.ego = 100;
      state.panic = 0;
      unlockAchievement('ach_millionaire');
      refreshAllOpenWindows();
      showVictoryModal();
    }
  }

  // ==================== ACTIONS DISPATCHER ====================
  function recordClientOrder(client, earnedUsd) {
    if (!state.clientHistory[client]) {
      state.clientHistory[client] = { orders: 0, revenue: 0 };
    }
    state.clientHistory[client].orders += 1;
    state.clientHistory[client].revenue += earnedUsd;
  }

  function handleAction(action, el) {
    switch (action) {
      // --- WINDOW & DESKTOP CONTROLS ---
      case 'open-app':
        openApp(el.dataset.app);
        break;

      case 'taskbar-app': {
        const id = el.dataset.app;
        const win = openWindows.find((w) => w.id === id);
        if (!win) {
          openApp(id);
        } else if (win.minimized) {
          win.minimized = false;
          const dom = document.getElementById(`win-${id}`);
          if (dom) dom.classList.remove('minimized');
          focusWindow(id);
        } else if (focusedAppId === id) {
          minimizeWindow(id);
        } else {
          focusWindow(id);
        }
        break;
      }

      case 'win-minimize':
        minimizeWindow(el.dataset.app);
        break;

      case 'win-maximize':
        toggleMaximizeWindow(el.dataset.app);
        break;

      case 'win-close':
        closeWindow(el.dataset.app);
        break;

      case 'close-overlay':
        AudioSFX.click();
        clearOverlay();
        break;

      case 'show-victory':
        showVictoryModal();
        break;

      case 'start-new-confirmed':
        startNewGameConfirmed();
        break;

      case 'confirm-reset-prompt':
        showConfirmNewGameModal();
        break;

      case 'toggle-sound-modal': {
        const on = AudioSFX.toggle();
        document.getElementById('btn-tb-sound').textContent = on ? '🔊' : '🔇';
        showSettingsModal();
        break;
      }

      case 'set-wallpaper': {
        AudioSFX.click();
        state.wallpaper = el.dataset.wp;
        applyWallpaper();
        saveState();
        showSettingsModal();
        break;
      }

      case 'preview-file': {
        AudioSFX.click();
        selectedFilePreview = el.dataset.file;
        refreshWindowContent('files');
        break;
      }

      // --- PROLOGUE ---
      case 'watch-tiktok': {
        AudioSFX.click();
        state.flags.tiktokProgress = Math.min(100, (state.flags.tiktokProgress || 0) + 34);
        state.ego = Math.min(40, state.ego + 10);
        spawnFloatPop('+МОТИВАЦИЯ 🔥', '#38bdf8');
        if (state.flags.tiktokProgress >= 100) AudioSFX.notify();
        refreshAllOpenWindows();
        break;
      }

      case 'finish-prologue': {
        AudioSFX.levelUp();
        unlockAchievement('ach_tiktok');
        state.chapter = 1;
        state.flags.deepseekStep = 0;
        addXp(70);
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        openApp('ai_assistant');
        break;
      }

      // --- CHAPTER 1: DEEPSEEK ---
      case 'deepseek-prompt': {
        if (state.flags.deepseekThinking) return;
        AudioSFX.type();
        state.flags.deepseekThinking = true;
        refreshWindowContent('ai_assistant');
        setTimeout(() => {
          state.flags.deepseekThinking = false;
          state.flags.deepseekStep = (state.flags.deepseekStep || 0) + 1;
          AudioSFX.error();
          shakeScreen();
          state.panic = Math.min(45, state.panic + 12);
          if (state.flags.deepseekStep >= DATA.DEEPSEEK_ATTEMPTS.length) {
            unlockAchievement('ach_deepseek');
          }
          refreshAllOpenWindows();
        }, 650);
        break;
      }

      case 'goto-ch2': {
        AudioSFX.levelUp();
        state.chapter = 2;
        state.flags.ch2Sub = 'download';
        addXp(65);
        refreshAllOpenWindows();
        openApp('browser');
        break;
      }

      // --- CHAPTER 2: TROJAN & WINDOWS ---
      case 'download-trojan': {
        state.flags.ch2Sub = 'trojan';
        state.panic = 85;
        refreshAllOpenWindows();
        showTrojanStorm();
        break;
      }

      case 'close-trojan-overlay':
      case 'start-bios': {
        AudioSFX.click();
        clearOverlay();
        state.flags.ch2Sub = 'bios';
        refreshAllOpenWindows();
        break;
      }

      case 'bios-boot-usb': {
        AudioSFX.click();
        state.flags.ch2Sub = 'format';
        refreshAllOpenWindows();
        break;
      }

      case 'format-disk': {
        AudioSFX.click();
        state.flags.ch2Sub = 'install';
        state.flags.winProgress = 0;
        refreshAllOpenWindows();
        break;
      }

      case 'win-install-click': {
        AudioSFX.type();
        state.flags.winProgress = Math.min(100, (state.flags.winProgress || 0) + 20);
        spawnFloatPop('+20% WINDOWS 🪟', '#38bdf8');
        if (state.flags.winProgress >= 100) {
          state.stats.windowsReinstalls += 1;
          state.panic = 10;
          unlockAchievement('ach_windows');
        }
        refreshAllOpenWindows();
        break;
      }

      case 'goto-ch3': {
        AudioSFX.levelUp();
        state.chapter = 3;
        state.flags.ch3Sub = 'hello';
        addXp(95);
        refreshAllOpenWindows();
        openApp('ai_assistant');
        break;
      }

      // --- CHAPTER 3: CHATGPT FREE ---
      case 'gpt-send-hello': {
        AudioSFX.error();
        shakeScreen();
        state.flags.ch3Sub = 'kotiki';
        unlockAchievement('ach_hello');
        spawnFloatPop('-50% ЛИМИТА! 😱', '#ff3b5c');
        refreshAllOpenWindows();
        break;
      }

      case 'gpt-send-kotiki': {
        AudioSFX.cash();
        state.flags.ch3Sub = 'review';
        state.ego = 95;
        unlockAchievement('ach_kotiki');
        spawnFloatPop('ЧСВ +85% 😎', '#a855f7');
        refreshAllOpenWindows();
        break;
      }

      case 'kotiki-meme-click': {
        AudioSFX.error();
        toast('🙀 МЯУ! Ошибка 404: Котик улетел за пределы <div>!', 'warn');
        break;
      }

      case 'goto-ch4': {
        AudioSFX.levelUp();
        state.chapter = 4;
        state.flags.ch4Sub = 'fanpuy';
        addXp(110);
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        openApp('browser');
        break;
      }

      // --- CHAPTER 4: FANPUY & MOM 1 ---
      case 'buy-fanpuy': {
        AudioSFX.error();
        shakeScreen();
        state.usd = Math.max(0, state.usd - 5);
        state.stats.scams += 1;
        state.panic = 70;
        state.ego = 20;
        state.flags.ch4Sub = 'scammed';
        unlockAchievement('ach_scam');
        spawnFloatPop('-500 ₽ СКАМ! 🤡', '#ff3b5c');
        refreshAllOpenWindows();
        break;
      }

      case 'start-mom-1': {
        AudioSFX.click();
        state.flags.ch4Sub = 'mom';
        state.flags.mom1Round = 0;
        state.flags.mom1Meter = 10;
        state.flags.mom1Reply = '';
        refreshAllOpenWindows();
        break;
      }

      case 'mom1-choice': {
        const idx = Number(el.dataset.idx);
        const round = state.flags.mom1Round || 0;
        const dialog = DATA.MOM_DIALOG_1;
        const choice = dialog[Math.min(round, dialog.length - 1)].choices[idx];
        if (!choice) return;
        state.flags.mom1Meter = Math.max(0, Math.min(100, (state.flags.mom1Meter || 0) + choice.delta));
        state.flags.mom1Reply = choice.reply;
        if (choice.delta > 0) {
          AudioSFX.notify();
          spawnFloatPop(`+${choice.delta}% Убеждение`, '#00f59b');
          state.flags.mom1Round = round + 1;
        } else {
          AudioSFX.error();
          spawnFloatPop(`${choice.delta}% Мама злится!`, '#ff3b5c');
        }
        if (state.flags.mom1Round >= dialog.length || state.flags.mom1Meter >= 100) {
          state.flags.ch4Sub = 'buy_plus';
          state.usd += 20;
          state.stats.momTotalRub += 2000;
          state.panic = 15;
          unlockAchievement('ach_mom1');
        }
        refreshAllOpenWindows();
        break;
      }

      case 'buy-first-plus': {
        AudioSFX.cash();
        state.usd = Math.max(0, state.usd - 20);
        state.chapter = 5;
        state.flags.ch5Sub = 'find';
        state.ego = 65;
        addXp(140);
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        openApp('telegram');
        break;
      }

      // --- CHAPTER 5: ROCKET BOT + THREATS + DEFERS + FIX ---
      case 'rocket-start-call':
        AudioSFX.phoneRing();
        state.flags.ch5Sub = 'call';
        refreshAllOpenWindows();
        break;

      case 'rocket-accept-call':
        AudioSFX.notify();
        state.flags.ch5Sub = 'code';
        state.flags.rocketCodePct = 0;
        refreshAllOpenWindows();
        break;

      case 'rocket-code-click':
        AudioSFX.type();
        state.flags.rocketCodePct = Math.min(100, (state.flags.rocketCodePct || 0) + 20);
        spawnFloatPop('Ctrl+C -> Ctrl+V', '#38bdf8');
        refreshAllOpenWindows();
        break;

      case 'rocket-submit':
        AudioSFX.cash();
        addMoneyUsd(150);
        state.ego = 98;
        state.flags.ch5Sub = 'happy';
        refreshAllOpenWindows();
        break;

      case 'rocket-trigger-call':
        showThreatCallOverlay();
        break;

      case 'answer-threat-call':
        showThreatTranscriptOverlay();
        break;

      case 'go-to-defers':
        AudioSFX.click();
        clearOverlay();
        state.flags.ch5Sub = 'defers';
        refreshAllOpenWindows();
        break;

      case 'pay-defers':
        AudioSFX.error();
        state.usd = Math.max(0, state.usd - 150);
        state.flags.ch5Sub = 'fix';
        state.flags.rocketFixed = {};
        state.panic = 55;
        state.ego = 25;
        spawnFloatPop('-15 000 ₽ НА ДЕФ 🛡️', '#ff3b5c');
        refreshAllOpenWindows();
        break;

      case 'fix-rocket-bug': {
        const bugId = el.dataset.bug;
        state.flags.rocketFixed = state.flags.rocketFixed || {};
        if (state.flags.rocketFixed[bugId]) return;
        AudioSFX.notify();
        state.flags.rocketFixed[bugId] = true;
        state.stats.bugsFixed += 1;
        state.skill += 3;
        state.panic = Math.max(10, state.panic - 10);
        spawnFloatPop('BUG FIXED! +3 СКИЛЛ', '#00f59b');
        refreshAllOpenWindows();
        break;
      }

      case 'finish-ch5': {
        AudioSFX.levelUp();
        state.flags.ch5Sub = 'done';
        state.portfolio += 1;
        state.stats.ordersDone += 1;
        recordClientOrder('@Crypto_Raketka_Boss', 0);
        state.panic = 5;
        unlockAchievement('ach_def');
        addXp(180);
        refreshAllOpenWindows();
        break;
      }

      case 'goto-ch6': {
        AudioSFX.levelUp();
        state.chapter = 6;
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        openApp('telegram');
        break;
      }

      // --- ORDERS ENGINE (STARTER TASKS, FREELANCE, ENTERPRISE) ---
      case 'take-starter': {
        if (state.activeOrder) return;
        const t = DATA.STARTER_TASKS.find((x) => x.id === el.dataset.id);
        if (!t || state.level < t.minLevel) return;
        AudioSFX.notify();
        state.activeOrder = {
          ...t,
          pay: Math.round(t.pay * getPayMultiplier()),
          progress: 0,
          clicksMade: 0,
          isEnterprise: false,
          bugEvent: createOrderBugEvent(t.steps),
        };
        refreshAllOpenWindows();
        break;
      }

      case 'take-order': {
        if (state.activeOrder) return;
        const o = DATA.FREELANCE_ORDERS.find((x) => x.id === el.dataset.id);
        if (!o || state.skill < o.minSkill) return;
        AudioSFX.notify();
        state.activeOrder = {
          ...o,
          pay: Math.round(o.pay * getPayMultiplier()),
          progress: 0,
          clicksMade: 0,
          isEnterprise: false,
          bugEvent: createOrderBugEvent(o.steps),
        };
        refreshAllOpenWindows();
        break;
      }

      case 'take-enterprise': {
        if (state.activeOrder) return;
        const c = DATA.ENTERPRISE_CONTRACTS.find((x) => x.id === el.dataset.id);
        if (!c || state.enterpriseDone[c.id]) return;
        AudioSFX.notify();
        state.activeOrder = {
          ...c,
          progress: 0,
          clicksMade: 0,
          isEnterprise: true,
          bugEvent: createOrderBugEvent(c.steps),
        };
        refreshAllOpenWindows();
        break;
      }

      case 'order-work-click': {
        const ao = state.activeOrder;
        if (!ao || ao.progress >= ao.steps) return;
        AudioSFX.type();
        const stepGain = state.upgrades.cursor_ide ? 2 : 1;
        ao.clicksMade = (ao.clicksMade || 0) + 1;
        let nextProgress = Math.min(ao.steps, ao.progress + stepGain);
        state.energy = Math.max(0, state.energy - (state.upgrades.chair ? 4 : 7));

        // Check randomized bug event (NEVER on first click, NEVER after completion!)
        const bug = ao.bugEvent;
        if (
          bug &&
          bug.scheduled &&
          !bug.active &&
          !bug.resolved &&
          ao.clicksMade >= 2 &&
          nextProgress >= bug.triggerStep
        ) {
          bug.active = true;
          // Ensure bug appears before task finishes
          if (nextProgress >= ao.steps) {
            nextProgress = ao.steps - 1;
          }
          AudioSFX.error();
          toast(`🐛 Возник баг: ${bug.bugTitle}`, 'warn');
        }

        ao.progress = nextProgress;
        spawnFloatPop(`+${stepGain} ШАГ ⚡`, '#38bdf8');
        refreshAllOpenWindows();
        break;
      }

      case 'order-fix-bug': {
        const ao = state.activeOrder;
        if (!ao || !ao.bugEvent || !ao.bugEvent.active) return;
        AudioSFX.notify();
        ao.bugEvent.active = false;
        ao.bugEvent.resolved = true;
        state.stats.bugsFixed += 1;
        state.skill += 3;
        addXp(20);
        spawnFloatPop('БАГ ПОФИКШЕН! +20 XP 🛠️', '#00f59b');
        refreshAllOpenWindows();
        break;
      }

      case 'order-cancel':
        AudioSFX.click();
        state.activeOrder = null;
        refreshAllOpenWindows();
        break;

      case 'order-submit': {
        const ao = state.activeOrder;
        if (!ao || ao.progress < ao.steps) return;
        const bug = ao.bugEvent || { active: false, resolved: false };
        let finalPay = ao.pay;

        if (bug.active) {
          finalPay = Math.round(ao.pay * 0.65);
          AudioSFX.error();
          state.panic = Math.min(100, state.panic + 15);
          toast(`😬 Сдано с багом! Оплата урезана до ${fmtDisplayMoney(finalPay)}.`, 'warn');
        } else if (bug.resolved) {
          finalPay = Math.round(ao.pay * 1.2);
          AudioSFX.cash();
          toast(`✅ Идеально после фикса! +${fmtDisplayMoney(finalPay)} (+20% чаевые)`, 'ok');
        } else {
          finalPay = Math.round(ao.pay * 1.1);
          AudioSFX.cash();
          toast(`✅ Чистая сдача без багов! +${fmtDisplayMoney(finalPay)}`, 'ok');
        }

        state.portfolio += 1;
        state.stats.ordersDone += 1;
        state.skill += ao.isEnterprise ? 40 : 6;
        state.ego = Math.min(100, state.ego + 6);
        recordClientOrder(ao.client, finalPay);

        if (ao.isEnterprise) {
          state.enterpriseDone[ao.id] = true;
          if (ao.id === 'ent1') {
            unlockAchievement('ach_revenge');
            launchConfetti(90);
          }
        }

        const xpReward = ao.xp || 50;
        state.activeOrder = null;
        addXp(xpReward);
        addMoneyUsd(finalPay);
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        break;
      }

      // --- AI ASSISTANT ACTIONS ---
      case 'ai-boost-order': {
        const ao = state.activeOrder;
        if (!ao || ao.progress >= ao.steps || state.energy < 15) return;
        AudioSFX.notify();
        state.energy -= 15;
        ao.clicksMade = (ao.clicksMade || 0) + 1;
        let nextProgress = Math.min(ao.steps, ao.progress + 2);
        const bug = ao.bugEvent;
        if (bug && bug.scheduled && !bug.active && !bug.resolved && ao.clicksMade >= 2 && nextProgress >= bug.triggerStep) {
          bug.active = true;
          if (nextProgress >= ao.steps) nextProgress = ao.steps - 1;
          AudioSFX.error();
          toast(`🐛 Возник баг: ${bug.bugTitle}`, 'warn');
        }
        ao.progress = nextProgress;
        spawnFloatPop('+2 ШАГА (AI) ✨', '#a855f7');
        refreshAllOpenWindows();
        break;
      }

      case 'ai-practice': {
        if (state.energy < 12) return;
        AudioSFX.type();
        state.energy -= 12;
        state.skill += 2;
        addXp(18);
        spawnFloatPop('+2 СКИЛЛ • +18 XP ✨', '#a855f7');
        refreshAllOpenWindows();
        break;
      }

      // --- SHOP & VIBE SHOP ---
      case 'buy-upgrade': {
        const u = DATA.SHOP_UPGRADES.find((x) => x.id === el.dataset.id);
        if (!u || state.upgrades[u.id] || state.usd < u.cost) return;
        AudioSFX.cash();
        state.usd -= u.cost;
        state.upgrades[u.id] = true;
        addXp(45);
        if (u.id === 'chair') {
          state.maxEnergy += 15;
          state.energy = state.maxEnergy;
        }
        if (u.id === 'mom_mansion') {
          unlockAchievement('ach_mom_house');
          launchConfetti(110);
          toast('🏡 Мама счастлива! Особняк и теплица куплены!', 'ach');
        } else {
          toast(`🛒 Куплено: ${u.name}`, 'ok');
        }
        refreshAllOpenWindows();
        break;
      }

      case 'drink-soda': {
        if (!isAppUnlocked('vibe_shop')) return;
        const cost = (state.team.snack_director || 0) > 0 ? 0 : 3;
        if (state.usd < cost) return;
        AudioSFX.soda();
        state.usd -= cost;
        state.stats.sodas += 1;
        state.energy = Math.min(state.maxEnergy, state.energy + 35);
        state.panic = Math.max(0, state.panic - 20);
        spawnFloatPop('🥤 ПШШШ! +35 Энергия', '#38bdf8');
        refreshAllOpenWindows();
        break;
      }

      case 'eat-kiriki': {
        if (!isAppUnlocked('vibe_shop')) return;
        const cost = (state.team.snack_director || 0) > 0 ? 0 : 2;
        if (state.usd < cost) return;
        AudioSFX.crunch();
        state.usd -= cost;
        state.stats.kirikis += 1;
        state.kirikiBuffSec = 15;
        spawnFloatPop('🥖 ХРУСТ! ДОХОД x2 (15с)', '#fbbf24');
        refreshAllOpenWindows();
        break;
      }

      // --- CHAPTER 7: PROXY, FAT SUB, BAN, APPEAL, MOM 2 ---
      case 'goto-ch7': {
        if (state.usd < 100) return;
        AudioSFX.levelUp();
        state.chapter = 7;
        state.flags.ch7Sub = 'setup';
        addXp(150);
        refreshAllOpenWindows();
        openApp('browser');
        break;
      }

      case 'buy-ch7-item': {
        const item = el.dataset.item;
        const costs = { proxy: 15, card: 20, fatsub: 65 };
        const flagKeys = { proxy: 'hasProxy', card: 'hasCard', fatsub: 'hasFatSub' };
        const cost = costs[item];
        const fk = flagKeys[item];
        if (!cost || state.flags[fk] || state.usd < cost) return;
        AudioSFX.cash();
        state.usd -= cost;
        state.flags[fk] = true;
        spawnFloatPop(`-${fmtUsd(cost)}`, '#fbbf24');
        refreshAllOpenWindows();
        break;
      }

      case 'start-turbo-spam':
        AudioSFX.levelUp();
        state.flags.ch7Sub = 'turbo';
        state.flags.turboHeat = 0;
        refreshAllOpenWindows();
        break;

      case 'turbo-click':
        AudioSFX.type();
        state.flags.turboHeat = (state.flags.turboHeat || 0) + 20;
        addMoneyUsd(5);
        state.skill += 2;
        if (state.flags.turboHeat >= 100) {
          state.flags.ch7Sub = 'appeal';
          refreshAllOpenWindows();
          showBanHammerOverlay();
        } else {
          refreshAllOpenWindows();
        }
        break;

      case 'close-ban-overlay':
        AudioSFX.click();
        clearOverlay();
        refreshAllOpenWindows();
        break;

      case 'send-appeal':
        AudioSFX.error();
        shakeScreen();
        state.flags.ch7Sub = 'rejected';
        refreshAllOpenWindows();
        break;

      case 'start-mom-2':
        AudioSFX.click();
        state.flags.ch7Sub = 'mom2';
        state.flags.mom2Round = 0;
        state.flags.mom2Reply = '';
        refreshAllOpenWindows();
        break;

      case 'mom2-choice': {
        const idx = Number(el.dataset.idx);
        const round = state.flags.mom2Round || 0;
        const dialog = DATA.MOM_DIALOG_2;
        const choice = dialog[Math.min(round, dialog.length - 1)].choices[idx];
        if (!choice) return;
        AudioSFX.notify();
        state.flags.mom2Reply = choice.reply;
        state.flags.mom2Round = round + 1;
        if (state.flags.mom2Round >= dialog.length) {
          state.flags.ch7Sub = 'antiban';
          state.stats.momTotalRub += 14000;
          addMoneyUsd(140);
          state.panic = 10;
        }
        refreshAllOpenWindows();
        break;
      }

      case 'goto-ch8': {
        AudioSFX.levelUp();
        state.chapter = 8;
        state.panic = 0;
        addXp(260);
        unlockAchievement('ach_chill');
        checkAppUnlocks(false);
        refreshAllOpenWindows();
        openApp('ai_agents');
        break;
      }

      // --- CHAPTER 8: AI AGENTS, TEAM & CHILL ---
      case 'buy-agent': {
        const def = DATA.AI_AGENTS.find((a) => a.id === el.dataset.id);
        if (!def) return;
        const cost = getAgentCost(def);
        if (state.usd < cost) return;
        AudioSFX.cash();
        state.usd -= cost;
        state.agents[def.id] = (state.agents[def.id] || 0) + 1;
        addXp(45);
        spawnFloatPop(`+${def.icon} ${def.name}`, '#38bdf8');
        if (def.id === 'qa_agent') {
          toast('🐛 QA-Fixer Agent активен: случайные баги в заказах отключены!', 'ok');
        }
        refreshAllOpenWindows();
        break;
      }

      case 'buy-team': {
        const def = DATA.TEAM_MEMBERS.find((t) => t.id === el.dataset.id);
        if (!def) return;
        const cost = getTeamCost(def);
        if (state.usd < cost) return;
        AudioSFX.levelUp();
        state.usd -= cost;
        state.team[def.id] = (state.team[def.id] || 0) + 1;
        addXp(75);
        spawnFloatPop(`+${def.icon} КОМАНДА!`, '#fbbf24');
        refreshAllOpenWindows();
        break;
      }

      case 'chill-soda-kiriki': {
        AudioSFX.soda();
        setTimeout(() => AudioSFX.crunch(), 180);
        state.stats.sodas += 1;
        state.stats.kirikis += 1;
        state.energy = state.maxEnergy;
        state.panic = 0;
        state.chillBuffSec = 12;
        const instantBonus = Math.max(30, Math.round(getIncomePerSec() * 2.5));
        addMoneyUsd(instantBonus, false);
        spawnFloatPop(`🥤 ПШШШ + ХРУСТ! +${fmtUsd(instantBonus)} (x3!)`, '#fbbf24');
        refreshAllOpenWindows();
        break;
      }

      case 'resolve-event': {
        const ev = DATA.RANDOM_EVENTS.find((e) => e.id === el.dataset.ev);
        const opt = ev && ev.options[Number(el.dataset.idx)];
        if (!opt) {
          clearOverlay();
          return;
        }
        if (opt.cost > state.usd) return;
        state.usd -= opt.cost;
        const scale = Math.max(1, Math.round(getIncomePerSec() / 300));
        const finalReward = opt.reward * Math.min(12, scale);
        addMoneyUsd(finalReward);
        if (opt.buff) state.chillBuffSec = Math.max(state.chillBuffSec, 20);
        AudioSFX.cash();
        toast(opt.msg.replace(/\+\$[\d,]+/, `+${fmtUsd(finalReward)}`), 'ok');
        clearOverlay();
        refreshAllOpenWindows();
        break;
      }
    }
  }

  // ==================== MAIN TICKER & EVENTS ====================
  function startTicker() {
    updateClock();
    setInterval(updateClock, 1000);

    setInterval(() => {
      if (currentScreen !== 'desktop') return;
      const dt = 0.1;

      if (state.energy < state.maxEnergy) {
        state.energy = Math.min(state.maxEnergy, state.energy + 2.5 * dt);
      }

      const hadKiriki = state.kirikiBuffSec > 0;
      const hadChill = state.chillBuffSec > 0;
      if (state.kirikiBuffSec > 0) state.kirikiBuffSec = Math.max(0, state.kirikiBuffSec - dt);
      if (state.chillBuffSec > 0) state.chillBuffSec = Math.max(0, state.chillBuffSec - dt);
      if ((hadKiriki && state.kirikiBuffSec === 0) || (hadChill && state.chillBuffSec === 0)) {
        refreshAllOpenWindows();
      }

      const inc = getIncomePerSec();
      if (inc > 0) {
        addMoneyUsd(inc * dt, false);

        state.nextEventTimer -= dt;
        if (state.nextEventTimer <= 0) {
          state.nextEventTimer = 36 + Math.random() * 20;
          const ev = DATA.RANDOM_EVENTS[Math.floor(Math.random() * DATA.RANDOM_EVENTS.length)];
          showRandomEventModal(ev);
        }
      }

      updateTaskbarStatus();
    }, 100);

    setInterval(saveState, 5000);
  }

  function bindEvents() {
    document.addEventListener('pointerdown', (e) => {
      lastClickPos = { x: e.clientX, y: e.clientY };
      // Close Start Menu when clicking outside
      if (!e.target.closest('#start-menu') && !e.target.closest('#btn-start-menu')) {
        closeStartMenu();
      }
    });

    document.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (actionEl && !actionEl.disabled) {
        handleAction(actionEl.dataset.action, actionEl);
      }
    });

    // Main Menu buttons
    document.getElementById('btn-menu-start').addEventListener('click', () => {
      AudioSFX.click();
      if (hasSavedGame()) {
        showConfirmNewGameModal();
      } else {
        startNewGameConfirmed();
      }
    });

    document.getElementById('btn-menu-continue').addEventListener('click', () => {
      AudioSFX.levelUp();
      state = loadState();
      applyWallpaper();
      switchScreen('desktop');
    });

    document.getElementById('btn-menu-settings').addEventListener('click', showSettingsModal);
    document.getElementById('btn-menu-exit').addEventListener('click', showExitModal);

    // Intro Cutscene buttons
    document.getElementById('btn-intro-next').addEventListener('click', () => {
      AudioSFX.click();
      if (introIndex < DATA.INTRO_SLIDES.length - 1) {
        introIndex += 1;
        renderIntroSlide();
      } else {
        completeIntro();
      }
    });

    document.getElementById('btn-intro-skip').addEventListener('click', completeIntro);

    // Desktop Quest Widget click -> open relevant app
    document.getElementById('desktop-quest-widget').addEventListener('click', () => {
      const target = getActiveStoryAppId();
      if (isAppUnlocked(target)) openApp(target);
      else openApp('my_pc');
    });

    // Taskbar & Start Menu buttons
    document.getElementById('btn-start-menu').addEventListener('click', toggleStartMenu);
    document.getElementById('tb-status-widget').addEventListener('click', () => openApp('my_pc'));
    document.getElementById('btn-tb-achievements').addEventListener('click', showAchievementsModal);
    document.getElementById('btn-tb-settings').addEventListener('click', showSettingsModal);
    document.getElementById('btn-tb-sound').addEventListener('click', () => {
      const on = AudioSFX.toggle();
      document.getElementById('btn-tb-sound').textContent = on ? '🔊' : '🔇';
    });

    document.getElementById('btn-start-settings').addEventListener('click', showSettingsModal);
    document.getElementById('btn-start-menu-home').addEventListener('click', () => {
      AudioSFX.click();
      saveState();
      switchScreen('menu');
    });
  }

  function init() {
    applyWallpaper();
    initWindowDragging();
    bindEvents();
    updateMainMenu();
    startTicker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
