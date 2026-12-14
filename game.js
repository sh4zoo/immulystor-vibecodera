// Core engine, state management, tycoon loop, tabs, overlays, confetti & saves
window.VibeSim = window.VibeSim || {};

(function () {
  const SAVE_KEY = 'vibecoder_sim_save_v1';
  const DATA = window.VibeSim.DATA;
  const AudioSFX = window.VibeSim.Audio;
  const Chapters = window.VibeSim.Chapters;
  const esc = Chapters.esc;

  function createInitialState() {
    return {
      chapter: 0,
      tab: 'story',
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
      flags: {
        tiktokProgress: 0,
      },
      upgrades: {},
      agents: {},
      team: {},
      enterpriseDone: {},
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
      logs: [],
      nextEventTimer: 32,
      agentLogTimer: 5,
    };
  }

  let state = loadState();
  let lastClickPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        flags: { ...base.flags, ...(parsed.flags || {}) },
        upgrades: { ...(parsed.upgrades || {}) },
        agents: { ...(parsed.agents || {}) },
        team: { ...(parsed.team || {}) },
        enterpriseDone: { ...(parsed.enterpriseDone || {}) },
        achievements: { ...(parsed.achievements || {}) },
        stats: { ...base.stats, ...(parsed.stats || {}) },
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(-40) : [],
      };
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

  // ==================== FORMATTING & MATH ====================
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
    if (state.chapter <= 5) {
      return fmtRub(usdVal);
    }
    return fmtUsd(usdVal);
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

  function getPayMultiplier() {
    let mult = 1;
    if (state.upgrades.monitor2) mult += 0.35;
    if (state.upgrades.mic) mult += 0.25;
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
    checkMilestones();
  }

  // ==================== VISUAL EFFECTS & LOGS ====================
  function log(text, level = 'ok') {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    state.logs.push({ ts, text, level });
    if (state.logs.length > 45) state.logs.shift();
    renderTerminal();
  }

  function renderTerminal() {
    const el = document.getElementById('terminal-body');
    if (!el) return;
    el.innerHTML = state.logs
      .map(
        (l) =>
          `<div class="log-line ${l.level}"><span class="log-time">[${l.ts}]</span>${esc(l.text)}</div>`
      )
      .join('');
    el.scrollTop = el.scrollHeight;
  }

  function toast(text, type = 'ok') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const div = document.createElement('div');
    div.className = `toast ${type}`;
    div.textContent = text;
    container.appendChild(div);
    setTimeout(() => {
      div.style.opacity = '0';
      div.style.transform = 'translateX(20px)';
      div.style.transition = 'all 0.25s';
      setTimeout(() => div.remove(), 260);
    }, 3600);
  }

  function spawnFloatPop(text, color = '#00f59b', x = null, y = null) {
    const pop = document.createElement('div');
    pop.className = 'float-pop';
    pop.textContent = text;
    pop.style.color = color;
    const px = x !== null ? x : lastClickPos.x + (Math.random() * 40 - 20);
    const py = y !== null ? y : lastClickPos.y - 16;
    pop.style.left = Math.max(20, Math.min(window.innerWidth - 140, px)) + 'px';
    pop.style.top = Math.max(40, Math.min(window.innerHeight - 60, py)) + 'px';
    document.body.appendChild(pop);
    setTimeout(() => pop.remove(), 920);
  }

  function shakeScreen() {
    const shell = document.getElementById('app-shell');
    if (!shell) return;
    shell.classList.remove('shake');
    void shell.offsetWidth;
    shell.classList.add('shake');
    setTimeout(() => shell.classList.remove('shake'), 480);
  }

  function unlockAchievement(id) {
    if (state.achievements[id]) return;
    const def = DATA.ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    state.achievements[id] = true;
    AudioSFX.levelUp();
    toast(`🏆 Ачивка: ${def.icon} ${def.name}`, 'ach');
    log(`🏆 Разблокирована ачивка: ${def.name} — ${def.desc}`, 'info');
    updateHud();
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

  // ==================== OVERLAYS ====================
  function clearOverlay() {
    const root = document.getElementById('overlay-root');
    if (root) root.innerHTML = '';
  }

  function showTrojanStorm() {
    AudioSFX.trojan();
    shakeScreen();
    const root = document.getElementById('overlay-root');
    const popups = [
      { title: '☠️ ВНИМАНИЕ! ВИРУС!', body: 'Ваш комп взломан через ChatGPT_CRACK.exe! CPU 100% майнит бобкоины!', top: '5%', left: '3%' },
      { title: '📸 ВЕБ-КАМЕРА АКТИВНА', body: 'Отправляем фотку твоего испуганного лица (130 кг) всем контактам...', top: '5%', right: '3%' },
      { title: '💸 ТРЕБУЕТСЯ ВЫКУП', body: 'Переведите 50 биткоинов или мы удалим папку «Домашка 2024»!', bottom: '6%', left: '3%' },
      { title: '🔥 СИНИЙ ЭКРАН ЧЕРЕЗ 3... 2...', body: 'System32 пошёл погулять. Рекомендуется переустановить Windows!', bottom: '6%', right: '3%' },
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
            Твой комп взломали! Экран мигает, окна плодятся сами. Спастись можно только одним способом — срочно переустановить Винду!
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
    updateHud();

    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="call-screen" id="threat-call-card">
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
    updateHud();

    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop" style="background:rgba(100,0,15,0.82)">
        <div class="modal-card danger-modal" style="text-align:center;">
          <div style="font-size:58px;">🔨⛔</div>
          <h1 style="color:#ff3b5c; font-size:26px; margin-top:8px;">ACCOUNT BANNED!</h1>
          <p style="margin:12px 0; font-size:14px; color:#fecdd3; line-height:1.5;">
            Твою ультра-подписку за $65 <strong>забанили нахуй из-за аномально большой активности</strong> (9,500 промптов в минуту с прокси)!<br/>
            Ты в полной панике и не понимаешь, что делать!
          </p>
          <button class="btn btn-danger btn-lg btn-block" data-action="close-ban-overlay">
            😭 Срочно писать в поддержку запрос на разбан!
          </button>
        </div>
      </div>
    `;
  }

  function showRandomEventModal(ev) {
    AudioSFX.notify();
    const root = document.getElementById('overlay-root');
    if (root.innerHTML.trim() !== '') return; // don't interrupt existing modal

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
    const unlockedCount = Object.keys(state.achievements).length;
    const root = document.getElementById('overlay-root');
    root.innerHTML = `
      <div class="overlay-backdrop">
        <div class="modal-card" style="max-width:680px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h2>🏆 Достижения (${unlockedCount}/${DATA.ACHIEVEMENTS.length})</h2>
            <button class="icon-btn" data-action="close-overlay">✖ Закрыть</button>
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
            СЕРТИФИКАТ ЛЕГЕНДЫ РУНЕТА
          </div>
          <h1 style="font-size:28px; margin:8px 0; color:#fff;">ВАЙБКОДЕРСКИЙ МИЛЛИОНЕР!</h1>
          <p style="font-size:14px; color:#e2e8f0; line-height:1.55; margin-bottom:14px;">
            Ты начал с треснутым <strong>Xiaomi за 15 000 ₽</strong>, 130 кг веса, нерабочим DeepSeek, трояном, скамом на FanPuy и дефферами —
            а закончил как <strong>миллионер с огромной командой и армией ИИ-агентов</strong>, спокойно попивая газяву с кириками!
          </p>

          <div class="lifestats-grid" style="grid-template-columns:repeat(3, 1fr); margin-bottom:16px; text-align:left;">
            <div class="lifestat-box"><span>💰 Капитал</span><strong>${fmtUsd(state.usd)}</strong></div>
            <div class="lifestat-box"><span>🤖 ИИ-Агентов</span><strong>${getTotalAgents()}</strong></div>
            <div class="lifestat-box"><span>👥 Команда</span><strong>${getTotalTeam()}</strong></div>
            <div class="lifestat-box"><span>🪟 Переустановок Windows</span><strong>${state.stats.windowsReinstalls}</strong></div>
            <div class="lifestat-box"><span>🥤 Выпито газявы</span><strong>${state.stats.sodas}</strong></div>
            <div class="lifestat-box"><span>🥖 Съедено кириков</span><strong>${state.stats.kirikis}</strong></div>
            <div class="lifestat-box"><span>🔨 Словлено банов</span><strong>${state.stats.bans}</strong></div>
            <div class="lifestat-box"><span>👩 Взято у мамки</span><strong>${state.stats.momTotalRub.toLocaleString('ru-RU')} ₽</strong></div>
            <div class="lifestat-box"><span>🏡 Особняк мамке</span><strong>${state.upgrades.mom_mansion ? 'КУПЛЕН! ✅' : 'Ещё в магазине'}</strong></div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-gold btn-lg" style="flex:1" data-action="close-overlay">
              🚀 Продолжить (Бесконечный режим)
            </button>
            <button class="btn btn-ghost btn-lg" data-action="confirm-reset">
              🔄 Пройти заново
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== TABS RENDERING ====================
  function renderTelegramTab() {
    if (state.chapter < 6) {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">💬 Telegram — Биржа Заказов</div>
            <div class="scene-subtitle">Свободная охота за заказами откроется после истории с Ракеткой и дефферами (Глава 6)</div>
          </div>
          <span class="scene-badge">СКОРО</span>
        </div>
        <div class="story-box">
          Сейчас активна сюжетная миссия. Перейди во вкладку <strong>🎬 Сюжет</strong>, чтобы продвинуться по истории!
        </div>
        <button class="btn btn-primary" data-action="switch-tab" data-tab="story">🎬 Вернуться в Сюжет</button>
      `;
    }

    let html = `
      <div class="scene-header">
        <div>
          <div class="scene-title">💬 Telegram — Заказы и Контракты</div>
          <div class="scene-subtitle">Выполняй заказы, качай скилл и портфолио (бонус к оплате: x${getPayMultiplier().toFixed(2)})</div>
        </div>
        <span class="scene-badge">ПОРТФОЛИО: ${state.portfolio}</span>
      </div>
    `;

    // Chapter 6 goal reached banner!
    if (state.chapter === 6 && state.usd >= 100) {
      html += `
        <div class="story-box gold" style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
          <div>
            <strong>🔥 ТЫ НАКОПИЛ $100 ЧИСТЫМИ!</strong><br/>
            Пора покупать прокси, зарубежную карту и подписку пожирнее (но не жирнее тебя)!
          </div>
          <button class="btn btn-gold" data-action="goto-ch7">🌐 Перейти в Главу 7 →</button>
        </div>
      `;
    }

    // Active Order Workbench (Interactive Vibe-IDE)
    if (state.activeOrder) {
      const ao = state.activeOrder;
      const pct = Math.min(100, Math.round((ao.progress / ao.steps) * 100));
      const allDone = ao.progress >= ao.steps;
      const hasBugs = ao.bugsRemaining > 0;

      html += `
        <div class="ai-window" style="margin-bottom:16px; border-color:rgba(0,245,155,0.45);">
          <div class="ai-topbar">
            <span>⚡ ВАЙБ-IDE: ${esc(ao.title)}</span>
            <span style="color:#00f59b;">Гонорар: ${fmtUsd(ao.pay)}</span>
          </div>
          <div style="padding:14px;">
            <div style="font-size:12.5px; color:#94a3c4; margin-bottom:10px;">
              Заказчик: <strong>${esc(ao.client)}</strong> • ${esc(ao.desc)}
            </div>
            <div class="mission-progress-labels">
              <span>Готовность кода: ${ao.progress}/${ao.steps} шагов</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-track" style="height:14px; margin-bottom:12px;">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>

            ${hasBugs && ao.progress > 0 ? `
              <div class="bug-row" style="margin-bottom:12px;">
                <div>
                  <div class="bug-code">⚠️ ОБНАРУЖЕНО БАГОВ В КОДЕ: ${ao.bugsRemaining}</div>
                  <div style="font-size:12px; color:#fecdd3;">Почини баги до сдачи — получишь +25% чаевых и 0 проблем с дефферами!</div>
                </div>
                <button class="btn btn-danger" style="padding:8px 13px; font-size:12.5px;" data-action="order-fix-bug">
                  🛠️ Пофиксить баг
                </button>
              </div>
            ` : ''}

            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              ${!allDone
                ? `<button class="btn btn-primary btn-lg" style="flex:1" data-action="order-work-click">
                     ⚡ Промптить код (Tab-Tab) ${state.upgrades.cursor_ide ? '[x2 IDE!]' : ''}
                   </button>`
                : `<button class="btn btn-gold btn-lg" style="flex:1" data-action="order-submit">
                     ${hasBugs
                       ? `😬 Сдать как есть (с ${ao.bugsRemaining} баг., риск штрафа!)`
                       : `✅ Сдать идеальный проект (+${fmtUsd(Math.round(ao.pay * 1.25))} с чаевыми!)`}
                   </button>`
              }
              <button class="btn btn-ghost" data-action="order-cancel">Отменить</button>
            </div>
          </div>
        </div>
      `;
    }

    // Chapter 8 Enterprise Contracts
    if (state.chapter >= 8) {
      const totalAgents = getTotalAgents();
      html += `
        <h3 style="font-size:14px; color:#fbbf24; margin-bottom:8px;">👑 ЭНТЕРПРАЙЗ-КОНТРАКТЫ (Глава 8)</h3>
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
                  ${done ? '✅ Контракт закрыт!' : (locked ? `🔒 Нужно ${c.minAgents} ИИ-агентов` : (state.activeOrder ? 'Заверши текущий заказ' : '🚀 Взять контракт'))}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    // Regular Freelance Orders
    html += `<h3 style="font-size:14px; color:#38bdf8; margin-bottom:8px;">💼 Заказы с биржи Telegram</h3>`;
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
            <div style="font-size:11px; color:#38bdf8; margin:3px 0;">${esc(o.client)} • Шагов: ${o.steps}</div>
            <div class="item-desc">${esc(o.desc)}</div>
          </div>
          <button class="btn btn-cyan" data-action="take-order" data-id="${o.id}" ${locked || state.activeOrder ? 'disabled' : ''}>
            ${locked ? `🔒 Нужен скилл ${o.minSkill}` : (state.activeOrder ? 'Занят заказом' : 'Взять в работу')}
          </button>
        </div>
      `;
    });
    html += `</div>`;

    return html;
  }

  function renderShopTab() {
    if (state.chapter < 6) {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🛒 Магазин Вайбкодера</div>
            <div class="scene-subtitle">Апгрейды сетапа откроются с Главы 6, когда начнёшь стабильно зарабатывать!</div>
          </div>
          <span class="scene-badge">ЗАКРЫТО</span>
        </div>
        <div class="story-box">
          Пока у тебя старый пыльный ПК и треснутый Xiaomi за 15к. Проходи сюжет, чтобы разблокировать апгрейды!
        </div>
        <button class="btn btn-primary" data-action="switch-tab" data-tab="story">🎬 Вернуться в Сюжет</button>
      `;
    }

    const items = DATA.SHOP_UPGRADES.filter((u) => state.chapter >= u.minChapter);

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🛒 Магазин Апгрейдов Сетапа</div>
          <div class="scene-subtitle">Усиливай рабочее место, поднимай чек и не забудь про мамку!</div>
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
                <button class="btn ${owned ? 'btn-ghost' : (u.id === 'mom_mansion' ? 'btn-gold' : 'btn-primary')}" data-action="buy-upgrade" data-id="${u.id}" ${!canBuy ? 'disabled' : ''}>
                  ${owned ? '✅ Куплено' : (state.usd >= u.cost ? `Купить за ${fmtUsd(u.cost)}` : `Нужно ${fmtUsd(u.cost)}`)}
                </button>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderAgentsTab() {
    if (state.chapter < 8) {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🤖 Империя ИИ-Агентов и Команда</div>
            <div class="scene-subtitle">Откроется в Главе 8 — после истории с прокси, баном и Анти-Бан лимитером!</div>
          </div>
          <span class="scene-badge">ГЛАВА 8</span>
        </div>
        <div class="story-box">
          Скоро твои собственные ИИ-агенты будут писать код, чинить баги и закрывать клиентов за тебя, пока ты сидишь и пьёшь газяву с кириками!
        </div>
        <button class="btn btn-primary" data-action="switch-tab" data-tab="story">🎬 Вернуться в Сюжет</button>
      `;
    }

    const inc = getIncomePerSec();

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🤖 Армия ИИ-Агентов и Огромная Команда</div>
          <div class="scene-subtitle">Они работают 24/7 — ты пьёшь газяву с кириками и идёшь к $1,000,000!</div>
        </div>
        <span class="scene-badge" style="color:#00f59b">+${fmtUsd(inc)}/сек</span>
      </div>

      <div class="chill-hero-banner">
        <div>
          <div style="font-size:15px; font-weight:900;">
            🥤 Чилл-кнопка Миллионера ${state.chillBuffSec > 0 ? `<span style="color:#fbbf24">(x3 • ${Math.ceil(state.chillBuffSec)}с)</span>` : ''}
          </div>
          <div style="font-size:12px; color:#cbd5e1;">Хлебни газявы и хрустни кириками: моментальный бонус + <strong>x3 к доходу агентов на 12 сек</strong>!</div>
        </div>
        <button class="chill-big-btn" data-action="chill-soda-kiriki">🥤 ГАЗЯВА + КИРИКИ!</button>
      </div>

      <h3 style="font-size:14px; color:#38bdf8; margin-bottom:8px;">🤖 Автономные ИИ-Агенты (Базовый доход)</h3>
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

      <h3 style="font-size:14px; color:#fbbf24; margin-bottom:8px;">👥 Огромная Команда (Доход + Глобальный Множитель!)</h3>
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

  // ==================== FULL VIEWPORT & HUD UPDATES ====================
  const api = {
    get state() {
      return state;
    },
    fmtUsd,
    fmtRub,
    getTotalAgents,
    getIncomePerSec,
  };

  function renderStage() {
    const vp = document.getElementById('stage-viewport');
    if (!vp) return;
    if (state.tab === 'story') {
      vp.innerHTML = Chapters.renderStoryScene(api);
    } else if (state.tab === 'telegram') {
      vp.innerHTML = renderTelegramTab();
    } else if (state.tab === 'shop') {
      vp.innerHTML = renderShopTab();
    } else if (state.tab === 'agents') {
      vp.innerHTML = renderAgentsTab();
    }
    updateTabsUI();
    updateHud();
    saveState();
  }

  function updateTabsUI() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const t = btn.dataset.tab;
      btn.classList.toggle('active', state.tab === t);
      const locked =
        (t === 'telegram' && state.chapter < 6) ||
        (t === 'shop' && state.chapter < 6) ||
        (t === 'agents' && state.chapter < 8);
      btn.classList.toggle('locked', locked);
    });

    const dotStory = document.getElementById('dot-story');
    const badgeTg = document.getElementById('badge-telegram');
    const dotAgents = document.getElementById('dot-agents');

    if (dotStory) {
      const storyNeedsAttention =
        (state.tab !== 'story' && state.chapter < 6) ||
        (state.tab !== 'story' && state.chapter === 6 && state.usd >= 100) ||
        (state.tab !== 'story' && state.chapter === 7);
      dotStory.classList.toggle('hidden', !storyNeedsAttention);
    }

    if (badgeTg) {
      if (state.chapter >= 6) {
        badgeTg.classList.remove('hidden');
        badgeTg.textContent = state.chapter >= 8 ? '9' : '6';
      } else {
        badgeTg.classList.add('hidden');
      }
    }

    if (dotAgents) {
      const agentsAttention = state.chapter >= 8 && state.tab !== 'agents' && getTotalAgents() === 0;
      dotAgents.classList.toggle('hidden', !agentsAttention);
    }
  }

  function updateHud() {
    const chDef = DATA.CHAPTERS[Math.min(state.chapter, DATA.CHAPTERS.length - 1)];

    // Top HUD
    const badge = document.getElementById('hud-chapter-badge');
    if (badge) badge.textContent = state.chapter === 0 ? 'ПРОЛОГ • 0/8' : `ГЛАВА ${state.chapter}/8`;

    const moneyEl = document.getElementById('hud-money');
    if (moneyEl) moneyEl.textContent = fmtDisplayMoney(state.usd);

    const incEl = document.getElementById('hud-income');
    const inc = getIncomePerSec();
    if (incEl) {
      incEl.textContent = state.chapter <= 5 ? `(${fmtUsd(state.usd)})` : `+${fmtUsd(inc)}/сек`;
    }

    const skillEl = document.getElementById('hud-skill');
    if (skillEl) skillEl.textContent = String(Math.floor(state.skill));

    const portEl = document.getElementById('hud-portfolio');
    if (portEl) portEl.textContent = `Кейсов: ${state.portfolio}`;

    const energyPct = Math.round((state.energy / state.maxEnergy) * 100);
    document.getElementById('hud-energy-num').textContent = `${energyPct}%`;
    document.getElementById('hud-energy-bar').style.width = `${energyPct}%`;

    document.getElementById('hud-ego-num').textContent = `${Math.round(state.ego)}%`;
    document.getElementById('hud-ego-bar').style.width = `${Math.min(100, state.ego)}%`;

    document.getElementById('hud-panic-num').textContent = `${Math.round(state.panic)}%`;
    document.getElementById('hud-panic-bar').style.width = `${Math.min(100, state.panic)}%`;

    document.getElementById('hud-ach-count').textContent = `${Object.keys(state.achievements).length}/${DATA.ACHIEVEMENTS.length}`;

    // Hero Card
    const avatarStage = state.millionaire ? 3 : chDef.avatarStage;
    const avatarImg = document.getElementById('hero-avatar');
    const desiredSrc = `assets/hero_stage${avatarStage}.jpg`;
    if (avatarImg && !avatarImg.getAttribute('src').endsWith(desiredSrc)) {
      avatarImg.src = desiredSrc;
    }
    const avatarFrame = document.getElementById('avatar-frame');
    if (avatarFrame) {
      avatarFrame.className = `avatar-frame stage-${avatarStage}`;
    }

    const rankEl = document.getElementById('hero-rank');
    if (rankEl) rankEl.textContent = state.millionaire ? '👑 ВАЙБКОДЕРСКИЙ МИЛЛИОНЕР' : chDef.rank;

    const devEl = document.getElementById('hero-device');
    if (devEl) devEl.textContent = `💻 ${chDef.device}`;

    const buffBadge = document.getElementById('buff-badge');
    const buffLabel = document.getElementById('buff-timer-label');
    if (state.chillBuffSec > 0) {
      buffBadge.classList.remove('hidden');
      buffBadge.textContent = `🥤 ЧИЛЛ x3 • ${Math.ceil(state.chillBuffSec)}с`;
      buffLabel.textContent = `ЧИЛЛ x3 (${Math.ceil(state.chillBuffSec)}с)`;
    } else if (state.kirikiBuffSec > 0) {
      buffBadge.classList.remove('hidden');
      buffBadge.textContent = `🥖 КИРИКИ x2 • ${Math.ceil(state.kirikiBuffSec)}с`;
      buffLabel.textContent = `КИРИКИ x2 (${Math.ceil(state.kirikiBuffSec)}с)`;
    } else {
      buffBadge.classList.add('hidden');
      buffLabel.textContent = 'Без баффа';
    }

    // Mission card
    document.getElementById('mission-title').textContent = chDef.title;
    document.getElementById('mission-desc').textContent = chDef.goal;

    const mpWrap = document.getElementById('mission-progress-wrap');
    if (state.chapter === 6) {
      mpWrap.classList.remove('hidden');
      document.getElementById('mission-progress-left').textContent = fmtUsd(state.usd);
      document.getElementById('mission-progress-right').textContent = '$100';
      document.getElementById('mission-progress-fill').style.width = `${Math.min(100, (state.usd / 100) * 100)}%`;
    } else if (state.chapter === 8) {
      mpWrap.classList.remove('hidden');
      document.getElementById('mission-progress-left').textContent = fmtUsd(state.usd);
      document.getElementById('mission-progress-right').textContent = '$1,000,000';
      document.getElementById('mission-progress-fill').style.width = `${Math.min(100, (state.usd / 1000000) * 100)}%`;
    } else {
      mpWrap.classList.add('hidden');
    }

    // Snacks panel
    const freeSnacks = (state.team.snack_director || 0) > 0;
    const snacksUnlocked = state.chapter >= 6;
    const sodaBtn = document.getElementById('btn-drink-soda');
    const kirikiBtn = document.getElementById('btn-eat-kiriki');
    const sodaCost = freeSnacks ? 0 : 3;
    const kirikiCost = freeSnacks ? 0 : 2;
    sodaBtn.disabled = !snacksUnlocked || state.usd < sodaCost;
    kirikiBtn.disabled = !snacksUnlocked || state.usd < kirikiCost;
    document.getElementById('soda-cost-label').textContent = snacksUnlocked
      ? `+35 энергия • -20 паника • ${freeSnacks ? 'БЕСПЛАТНО!' : '$3'}`
      : 'Откроется в Главе 6';
    document.getElementById('kiriki-cost-label').textContent = snacksUnlocked
      ? `Доход x2 на 15с • ${freeSnacks ? 'БЕСПЛАТНО!' : '$2'}`
      : 'Откроется в Главе 6';

    // Roadmap
    const rm = document.getElementById('roadmap-list');
    if (rm) {
      rm.innerHTML = DATA.CHAPTERS.map((c) => {
        const cls = c.id < state.chapter || (c.id === 8 && state.millionaire)
          ? 'done'
          : (c.id === state.chapter ? 'current' : '');
        const icon = cls === 'done' ? '✅' : (cls === 'current' ? '⚡' : '🔒');
        return `<li class="roadmap-item ${cls}"><span>${icon}</span><span>${c.id}. ${esc(c.short)}</span></li>`;
      }).join('');
    }

    // Life stats
    const ls = document.getElementById('lifestats-grid');
    if (ls) {
      ls.innerHTML = `
        <div class="lifestat-box"><span>🪟 Переуст. Винд</span><strong>${state.stats.windowsReinstalls}</strong></div>
        <div class="lifestat-box"><span>🤡 Скамов / Банов</span><strong>${state.stats.scams} / ${state.stats.bans}</strong></div>
        <div class="lifestat-box"><span>🥤 Выпито газявы</span><strong>${state.stats.sodas}</strong></div>
        <div class="lifestat-box"><span>🥖 Пачек кириков</span><strong>${state.stats.kirikis}</strong></div>
        <div class="lifestat-box"><span>👩 Взято у мамки</span><strong>${state.stats.momTotalRub.toLocaleString('ru-RU')}₽</strong></div>
        <div class="lifestat-box"><span>💼 Сдано заказов</span><strong>${state.stats.ordersDone}</strong></div>
      `;
    }

    // Update live buy button states in agents/shop tabs without full re-render
    if (state.tab === 'agents' || state.tab === 'shop') {
      const shopBal = document.getElementById('shop-live-balance');
      if (shopBal) shopBal.textContent = `БАЛАНС: ${fmtUsd(state.usd)}`;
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
  }

  function checkMilestones() {
    if (state.chapter === 6 && state.usd >= 100 && !state.achievements.ach_100) {
      unlockAchievement('ach_100');
      toast('💵 НАКОПЛЕНО $100 ЧИСТЫМИ! Заходи в «🎬 Сюжет» для Главы 7!', 'ok');
      updateTabsUI();
      if (state.tab === 'story' || state.tab === 'telegram') renderStage();
    }

    if (state.chapter >= 8 && state.usd >= 1000000 && !state.millionaire) {
      state.millionaire = true;
      state.victoryShown = true;
      state.ego = 100;
      state.panic = 0;
      unlockAchievement('ach_millionaire');
      log('👑 ПОЗДРАВЛЯЕМ! ТЫ СТАЛ ВАЙБКОДЕРСКИМ МИЛЛИОНЕРОМ ($1,000,000)!', 'warn');
      renderStage();
      showVictoryModal();
    }
  }

  // ==================== ACTIONS DISPATCHER ====================
  function handleAction(action, el) {
    switch (action) {
      // --- NAVIGATION ---
      case 'switch-tab': {
        const t = el.dataset.tab;
        if (t === 'telegram' && state.chapter < 6) return;
        if (t === 'shop' && state.chapter < 6) return;
        if (t === 'agents' && state.chapter < 8) return;
        AudioSFX.click();
        state.tab = t;
        renderStage();
        break;
      }

      case 'close-overlay':
        AudioSFX.click();
        clearOverlay();
        break;

      case 'show-victory':
        showVictoryModal();
        break;

      case 'confirm-reset':
        clearOverlay();
        resetGame();
        break;

      // --- PROLOGUE ---
      case 'watch-tiktok': {
        AudioSFX.click();
        state.flags.tiktokProgress = Math.min(100, (state.flags.tiktokProgress || 0) + 34);
        state.ego = Math.min(40, state.ego + 10);
        spawnFloatPop('+МОТИВАЦИЯ 🔥', '#38bdf8');
        if (state.flags.tiktokProgress >= 100) {
          AudioSFX.notify();
          log('📱 Досмотрел тикток про вайбкодинг. Глаза горят!', 'info');
        }
        renderStage();
        break;
      }

      case 'finish-prologue': {
        AudioSFX.levelUp();
        unlockAchievement('ach_tiktok');
        state.chapter = 1;
        state.flags.deepseekStep = 0;
        log('🚀 Глава 1: Идёшь в DeepSeek заказывать B2B SaaS для салона красоты.', 'info');
        renderStage();
        break;
      }

      // --- CHAPTER 1: DEEPSEEK ---
      case 'deepseek-prompt': {
        if (state.flags.deepseekThinking) return;
        AudioSFX.type();
        state.flags.deepseekThinking = true;
        renderStage();
        setTimeout(() => {
          state.flags.deepseekThinking = false;
          state.flags.deepseekStep = (state.flags.deepseekStep || 0) + 1;
          AudioSFX.error();
          shakeScreen();
          state.panic = Math.min(45, state.panic + 12);
          log(`🐳 DeepSeek провалил попытку #${state.flags.deepseekStep}: Server is busy.`, 'err');
          if (state.flags.deepseekStep >= DATA.DEEPSEEK_ATTEMPTS.length) {
            unlockAchievement('ach_deepseek');
          }
          renderStage();
        }, 700);
        break;
      }

      case 'goto-ch2': {
        AudioSFX.levelUp();
        state.chapter = 2;
        state.flags.ch2Sub = 'download';
        log('⬇️ Глава 2: Ищешь где скачать ChatGPT бесплатно на комп...', 'info');
        renderStage();
        break;
      }

      // --- CHAPTER 2: TROJAN & WINDOWS ---
      case 'download-trojan': {
        state.flags.ch2Sub = 'trojan';
        state.panic = 85;
        log('☠️ ТРЕВОГА! ChatGPT_Install_FREE.exe оказался трояном! Комп взломан!', 'err');
        renderStage();
        showTrojanStorm();
        break;
      }

      case 'close-trojan-overlay': {
        AudioSFX.click();
        clearOverlay();
        state.flags.ch2Sub = 'bios';
        log('🔌 Выдернул шнур из розетки и воткнул флешку с Windows!', 'warn');
        renderStage();
        break;
      }

      case 'start-bios': {
        AudioSFX.click();
        state.flags.ch2Sub = 'bios';
        renderStage();
        break;
      }

      case 'bios-boot-usb': {
        AudioSFX.click();
        state.flags.ch2Sub = 'format';
        log('💻 Загрузился в BIOS с флешки Windows_10_LTSC.', 'info');
        renderStage();
        break;
      }

      case 'format-disk': {
        AudioSFX.click();
        state.flags.ch2Sub = 'install';
        state.flags.winProgress = 0;
        log('🔥 Отформатировал Диск C: — прощай троян!', 'warn');
        renderStage();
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
          log('✅ Чистая Windows установлена! Комп спасён!', 'ok');
        }
        renderStage();
        break;
      }

      case 'goto-ch3': {
        AudioSFX.levelUp();
        state.chapter = 3;
        state.flags.ch3Sub = 'hello';
        log('🤖 Глава 3: Зашёл в настоящий ChatGPT (без подписки).', 'info');
        renderStage();
        break;
      }

      // --- CHAPTER 3: CHATGPT FREE ---
      case 'gpt-send-hello': {
        AudioSFX.error();
        shakeScreen();
        state.flags.ch3Sub = 'kotiki';
        unlockAchievement('ach_hello');
        spawnFloatPop('-50% ЛИМИТА! 😱', '#ff3b5c');
        log('👋 Написал «привет» — потратилось 50% 5-часового лимита!', 'warn');
        renderStage();
        break;
      }

      case 'gpt-send-kotiki': {
        AudioSFX.cash();
        state.flags.ch3Sub = 'review';
        state.ego = 95;
        unlockAchievement('ach_kotiki');
        spawnFloatPop('ЧСВ +85% 😎', '#a855f7');
        log('🐱 Создал «Оральный сайт / Котики Шоп». Полная дичь, но ты в восторге!', 'ok');
        renderStage();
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
        log('💸 Глава 4: Лимиты всё. Идёшь на FanPuy тратить последние 500 ₽.', 'info');
        renderStage();
        break;
      }

      // --- CHAPTER 4: FANPUY & MOM 1 ---
      case 'buy-fanpuy': {
        AudioSFX.error();
        shakeScreen();
        state.usd = 0; // spent 500 ₽
        state.stats.scams += 1;
        state.panic = 70;
        state.ego = 20;
        state.flags.ch4Sub = 'scammed';
        unlockAchievement('ach_scam');
        spawnFloatPop('-500 ₽ СКАМ! 🤡', '#ff3b5c');
        log('🤡 ТЕБЯ НАЕБАЛИ НА FANPUY! Пропали 500 ₽ и аккаунт!', 'err');
        renderStage();
        break;
      }

      case 'start-mom-1': {
        AudioSFX.click();
        state.flags.ch4Sub = 'mom';
        state.flags.mom1Round = 0;
        state.flags.mom1Meter = 10;
        state.flags.mom1Reply = '';
        log('🚪 Создал новый акк и пошёл на кухню просить у мамки на подписку.', 'info');
        renderStage();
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
          state.usd = 20; // 2000 ₽
          state.stats.momTotalRub += 2000;
          state.panic = 15;
          unlockAchievement('ach_mom1');
          log('👩 Мама перевела 2 000 ₽ на подписку Plus!', 'ok');
        }
        renderStage();
        break;
      }

      case 'buy-first-plus': {
        AudioSFX.cash();
        state.usd = 0;
        state.chapter = 5;
        state.flags.ch5Sub = 'find';
        state.ego = 65;
        log('⚡ Подписка Plus активирована! Глава 5: Поиск клиентов в Telegram!', 'ok');
        renderStage();
        break;
      }

      // --- CHAPTER 5: ROCKET BOT + THREATS + DEFERS + FIX ---
      case 'rocket-start-call': {
        AudioSFX.phoneRing();
        state.flags.ch5Sub = 'call';
        log('📞 Зашёл на созвон с @Crypto_Raketka_Boss.', 'info');
        renderStage();
        break;
      }

      case 'rocket-accept-call': {
        AudioSFX.notify();
        state.flags.ch5Sub = 'code';
        state.flags.rocketCodePct = 0;
        log('🚀 Взял заказ: ТГ-бот для ракетки за 1 день (15 000 ₽).', 'ok');
        renderStage();
        break;
      }

      case 'rocket-code-click': {
        AudioSFX.type();
        state.flags.rocketCodePct = Math.min(100, (state.flags.rocketCodePct || 0) + 20);
        spawnFloatPop('Ctrl+C -> Ctrl+V', '#38bdf8');
        renderStage();
        break;
      }

      case 'rocket-submit': {
        AudioSFX.cash();
        addMoneyUsd(150); // 15 000 ₽
        state.ego = 98;
        state.flags.ch5Sub = 'happy';
        log('🤑 Сдал полурабочий сайт вместо бота и получил 15 000 ₽!', 'ok');
        renderStage();
        break;
      }

      case 'rocket-trigger-call': {
        showThreatCallOverlay();
        break;
      }

      case 'answer-threat-call': {
        showThreatTranscriptOverlay();
        break;
      }

      case 'go-to-defers': {
        AudioSFX.click();
        clearOverlay();
        state.flags.ch5Sub = 'defers';
        log('😱 СРОЧНО залетел в ТГ-чат доксеров и дефферов!', 'err');
        renderStage();
        break;
      }

      case 'pay-defers': {
        AudioSFX.error();
        state.usd = 0; // gave all 15 000 ₽ to defers
        state.flags.ch5Sub = 'fix';
        state.flags.rocketFixed = {};
        state.panic = 55;
        state.ego = 25;
        spawnFloatPop('-15 000 ₽ НА ДЕФ 🛡️', '#ff3b5c');
        log('🛡️ Отдал все 15 000 ₽ дефферам. Они прикрыли, но велели чинить бота!', 'warn');
        renderStage();
        break;
      }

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
        log(`🔧 Исправлен баг ${bugId} в боте для Ракетки.`, 'ok');
        renderStage();
        break;
      }

      case 'finish-ch5': {
        AudioSFX.levelUp();
        state.flags.ch5Sub = 'done';
        state.portfolio += 1;
        state.stats.ordersDone += 1;
        state.panic = 5;
        unlockAchievement('ach_def');
        log('✅ Бот для Ракетки починен! Заработал 0 ₽, но выжил и получил опыт!', 'ok');
        renderStage();
        break;
      }

      case 'goto-ch6': {
        AudioSFX.levelUp();
        state.chapter = 6;
        state.tab = 'telegram';
        log('💼 Глава 6: Открыта биржа заказов Telegram, Магазин и Ларёк с газявой и кириками! Цель: $100!', 'info');
        toast('💼 Открыты Telegram-заказы, Магазин и Ларёк!', 'ok');
        renderStage();
        break;
      }

      // --- CHAPTER 6 & FREELANCE ORDERS ---
      case 'take-order': {
        if (state.activeOrder) return;
        const o = DATA.FREELANCE_ORDERS.find((x) => x.id === el.dataset.id);
        if (!o || state.skill < o.minSkill) return;
        AudioSFX.notify();
        state.activeOrder = {
          ...o,
          pay: Math.round(o.pay * getPayMultiplier()),
          progress: 0,
          bugsRemaining: o.bugs,
          isEnterprise: false,
        };
        log(`📩 Взял заказ: «${o.title}» (${fmtUsd(state.activeOrder.pay)}).`, 'info');
        renderStage();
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
          bugsRemaining: c.bugs,
          isEnterprise: true,
        };
        log(`👑 Взял ЭНТЕРПРАЙЗ-контракт: «${c.title}» (${fmtUsd(c.pay)})!`, 'warn');
        renderStage();
        break;
      }

      case 'order-work-click': {
        if (!state.activeOrder) return;
        AudioSFX.type();
        const stepGain = state.upgrades.cursor_ide ? 2 : 1;
        state.activeOrder.progress = Math.min(
          state.activeOrder.steps,
          state.activeOrder.progress + stepGain
        );
        state.energy = Math.max(0, state.energy - (state.upgrades.chair ? 4 : 7));
        spawnFloatPop(`+${stepGain} ШАГ ⚡`, '#38bdf8');
        renderStage();
        break;
      }

      case 'order-fix-bug': {
        if (!state.activeOrder || state.activeOrder.bugsRemaining <= 0) return;
        AudioSFX.notify();
        state.activeOrder.bugsRemaining -= 1;
        state.stats.bugsFixed += 1;
        state.skill += 2;
        spawnFloatPop('БАГ ПОФИКШЕН! 🛠️', '#00f59b');
        renderStage();
        break;
      }

      case 'order-cancel': {
        AudioSFX.click();
        state.activeOrder = null;
        renderStage();
        break;
      }

      case 'order-submit': {
        const ao = state.activeOrder;
        if (!ao || ao.progress < ao.steps) return;
        let finalPay = ao.pay;
        if (ao.bugsRemaining === 0) {
          finalPay = Math.round(ao.pay * 1.25);
          AudioSFX.cash();
          toast(`✅ Идеальная сдача! +${fmtUsd(finalPay)} (вкл. чаевые +25%)`, 'ok');
          log(`💰 Сдал «${ao.title}» идеально! Получил ${fmtUsd(finalPay)}.`, 'ok');
        } else {
          finalPay = Math.round(ao.pay * 0.65);
          AudioSFX.error();
          state.panic = Math.min(100, state.panic + 20);
          toast(`😬 Клиент нашёл баги и урезал оплату до ${fmtUsd(finalPay)}!`, 'warn');
          log(`⚠️ Сдал «${ao.title}» с багами. Оплата урезана до ${fmtUsd(finalPay)}.`, 'warn');
        }
        state.portfolio += 1;
        state.stats.ordersDone += 1;
        state.skill += ao.isEnterprise ? 40 : 8;
        state.ego = Math.min(100, state.ego + 8);
        if (ao.isEnterprise) {
          state.enterpriseDone[ao.id] = true;
          if (ao.id === 'ent1') {
            unlockAchievement('ach_revenge');
            launchConfetti(90);
          }
        }
        state.activeOrder = null;
        addMoneyUsd(finalPay);
        renderStage();
        break;
      }

      // --- SHOP ---
      case 'buy-upgrade': {
        const u = DATA.SHOP_UPGRADES.find((x) => x.id === el.dataset.id);
        if (!u || state.upgrades[u.id] || state.usd < u.cost) return;
        AudioSFX.cash();
        state.usd -= u.cost;
        state.upgrades[u.id] = true;
        if (u.id === 'chair') {
          state.maxEnergy += 15;
          state.energy = state.maxEnergy;
        }
        if (u.id === 'mom_mansion') {
          unlockAchievement('ach_mom_house');
          launchConfetti(110);
          toast('🏡 Мама плачет от счастья! Особняк и теплица куплены!', 'ach');
        } else {
          toast(`🛒 Куплено: ${u.name}`, 'ok');
        }
        log(`🛒 Куплен апгрейд: ${u.name} (${fmtUsd(u.cost)}).`, 'info');
        renderStage();
        break;
      }

      // --- CHAPTER 7: PROXY, FAT SUB, BAN, APPEAL, MOM 2 ---
      case 'goto-ch7': {
        if (state.usd < 100) return;
        AudioSFX.levelUp();
        state.chapter = 7;
        state.tab = 'story';
        state.flags.ch7Sub = 'setup';
        log('🌐 Глава 7: Первые $100 в кармане! Покупай прокси, заруб. карту и жирную подписку!', 'info');
        renderStage();
        break;
      }

      case 'buy-ch7-item': {
        const item = el.dataset.item;
        const costs = { proxy: 15, card: 20, fatsub: 65 };
        const flagKeys = { proxy: 'hasProxy', card: 'hasCard', fatsub: 'hasFatSub' };
        const labels = {
          proxy: '🌐 Резидентные Прокси (NL)',
          card: '💳 Зарубежная виртуальная карта',
          fatsub: '🍔 Подписка «ULTRA MAX» (пожирнее, но не жирнее тебя)',
        };
        const cost = costs[item];
        const fk = flagKeys[item];
        if (!cost || state.flags[fk] || state.usd < cost) return;
        AudioSFX.cash();
        state.usd -= cost;
        state.flags[fk] = true;
        spawnFloatPop(`-${fmtUsd(cost)}`, '#fbbf24');
        log(`✅ Куплено: ${labels[item]} за ${fmtUsd(cost)}.`, 'ok');
        renderStage();
        break;
      }

      case 'start-turbo-spam': {
        AudioSFX.levelUp();
        state.flags.ch7Sub = 'turbo';
        state.flags.turboHeat = 0;
        log('⚡ Подписка ULTRA MAX запущена! Погнали строчить промпты!', 'warn');
        renderStage();
        break;
      }

      case 'turbo-click': {
        AudioSFX.type();
        state.flags.turboHeat = (state.flags.turboHeat || 0) + 20;
        addMoneyUsd(5);
        state.skill += 2;
        if (state.flags.turboHeat >= 100) {
          state.flags.ch7Sub = 'appeal';
          renderStage();
          showBanHammerOverlay();
        } else {
          renderStage();
        }
        break;
      }

      case 'close-ban-overlay': {
        AudioSFX.click();
        clearOverlay();
        renderStage();
        break;
      }

      case 'send-appeal': {
        AudioSFX.error();
        shakeScreen();
        state.flags.ch7Sub = 'rejected';
        log('❌ Поддержка отклонила апелляцию на разбан за 0.3 сек.', 'err');
        renderStage();
        break;
      }

      case 'start-mom-2': {
        AudioSFX.click();
        state.flags.ch7Sub = 'mom2';
        state.flags.mom2Round = 0;
        state.flags.mom2Reply = '';
        log('🚪 Создал новый акк и снова пошёл просить деньги у мамки...', 'warn');
        renderStage();
        break;
      }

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
          log('👩 Мама снова выручила (+14 000 ₽ / $140)! Больше банов не допустишь!', 'ok');
        }
        renderStage();
        break;
      }

      case 'goto-ch8': {
        AudioSFX.levelUp();
        state.chapter = 8;
        state.tab = 'agents';
        state.panic = 0;
        unlockAchievement('ach_chill');
        toast('🤖 ГЛАВА 8: Запускай ИИ-Агентов и чилль с газявой и кириками!', 'ach');
        log('🚀 Глава 8: Эра ИИ-Агентов открыта! Пора стать вайбкодерским миллионером!', 'warn');
        renderStage();
        break;
      }

      // --- CHAPTER 8: AGENTS, TEAM & CHILL ---
      case 'buy-agent': {
        const def = DATA.AI_AGENTS.find((a) => a.id === el.dataset.id);
        if (!def) return;
        const cost = getAgentCost(def);
        if (state.usd < cost) return;
        AudioSFX.cash();
        state.usd -= cost;
        state.agents[def.id] = (state.agents[def.id] || 0) + 1;
        spawnFloatPop(`+${def.icon} ${def.name}`, '#38bdf8');
        log(`🤖 Запущен ${def.name} #${state.agents[def.id]} (+${fmtUsd(def.income)}/сек).`, 'ok');
        renderStage();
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
        spawnFloatPop(`+${def.icon} КОМАНДА!`, '#fbbf24');
        log(`👥 Нанят отдел: ${def.name} #${state.team[def.id]}!`, 'warn');
        renderStage();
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
        log(`🥤 Попил газявы и похрустел кириками! Агенты разогнались x3 (+${fmtUsd(instantBonus)})!`, 'info');
        renderStage();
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
        log(`⚡ Событие «${ev.title}»: получено +${fmtUsd(finalReward)}.`, 'info');
        clearOverlay();
        renderStage();
        break;
      }
    }
  }

  // ==================== SNACKS & GLOBAL BUTTONS ====================
  function drinkSoda() {
    if (state.chapter < 6) return;
    const cost = (state.team.snack_director || 0) > 0 ? 0 : 3;
    if (state.usd < cost) return;
    AudioSFX.soda();
    state.usd -= cost;
    state.stats.sodas += 1;
    state.energy = Math.min(state.maxEnergy, state.energy + 35);
    state.panic = Math.max(0, state.panic - 20);
    spawnFloatPop('🥤 ПШШШ! +35 Энергия', '#38bdf8');
    log('🥤 Хлебнул холодной газявы — мозги прояснились!', 'info');
    updateHud();
    saveState();
  }

  function eatKiriki() {
    if (state.chapter < 6) return;
    const cost = (state.team.snack_director || 0) > 0 ? 0 : 2;
    if (state.usd < cost) return;
    AudioSFX.crunch();
    state.usd -= cost;
    state.stats.kirikis += 1;
    state.kirikiBuffSec = 15;
    spawnFloatPop('🥖 ХРУСТ! ДОХОД x2 (15с)', '#fbbf24');
    log('🥖 Похрустел кириками! Вайб и доход удвоены на 15 секунд!', 'warn');
    updateHud();
    if (state.tab === 'telegram') renderStage();
    saveState();
  }

  function resetGame() {
    if (!confirm('Сбросить прогресс и начать путь с Xiaomi за 15 000 ₽ заново?')) return;
    localStorage.removeItem(SAVE_KEY);
    state = createInitialState();
    log('🔄 Новая игра! Ты снова с треснутым Xiaomi за 15к и 500 ₽ в кармане.', 'info');
    renderStage();
  }

  // ==================== MAIN GAME LOOP (100ms TICK) ====================
  function startTicker() {
    setInterval(() => {
      const dt = 0.1;

      // Passive energy regen so player can never softlock
      if (state.energy < state.maxEnergy) {
        state.energy = Math.min(state.maxEnergy, state.energy + 2.5 * dt);
      }

      // Buff countdowns
      const hadKiriki = state.kirikiBuffSec > 0;
      const hadChill = state.chillBuffSec > 0;
      if (state.kirikiBuffSec > 0) state.kirikiBuffSec = Math.max(0, state.kirikiBuffSec - dt);
      if (state.chillBuffSec > 0) state.chillBuffSec = Math.max(0, state.chillBuffSec - dt);
      if ((hadKiriki && state.kirikiBuffSec === 0) || (hadChill && state.chillBuffSec === 0)) {
        if (state.tab === 'telegram' || state.tab === 'agents' || state.tab === 'story') {
          renderStage();
        }
      }

      // Passive income from AI Agents & Team (Chapter 8+)
      const inc = getIncomePerSec();
      if (inc > 0) {
        addMoneyUsd(inc * dt, false);

        // Periodic funny agent activity log
        state.agentLogTimer -= dt;
        if (state.agentLogTimer <= 0) {
          state.agentLogTimer = 6 + Math.random() * 5;
          const ownedAgents = DATA.AI_AGENTS.filter((a) => (state.agents[a.id] || 0) > 0);
          if (ownedAgents.length > 0) {
            const pick = ownedAgents[Math.floor(Math.random() * ownedAgents.length)];
            log(`🤖 ${pick.log}`, 'ok');
          }
        }

        // Random events in Chapter 8
        state.nextEventTimer -= dt;
        if (state.nextEventTimer <= 0) {
          state.nextEventTimer = 34 + Math.random() * 20;
          const ev = DATA.RANDOM_EVENTS[Math.floor(Math.random() * DATA.RANDOM_EVENTS.length)];
          showRandomEventModal(ev);
        }
      }

      updateHud();
    }, 100);

    // Autosave every 5s
    setInterval(saveState, 5000);
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    document.addEventListener('pointerdown', (e) => {
      lastClickPos = { x: e.clientX, y: e.clientY };
    });

    document.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('.tab-btn');
      if (tabBtn) {
        handleAction('switch-tab', tabBtn);
        return;
      }

      const actionEl = e.target.closest('[data-action]');
      if (actionEl && !actionEl.disabled) {
        handleAction(actionEl.dataset.action, actionEl);
      }
    });

    document.getElementById('btn-drink-soda').addEventListener('click', drinkSoda);
    document.getElementById('btn-eat-kiriki').addEventListener('click', eatKiriki);
    document.getElementById('btn-achievements').addEventListener('click', showAchievementsModal);
    document.getElementById('btn-reset').addEventListener('click', resetGame);
    document.getElementById('btn-sound').addEventListener('click', () => {
      const on = AudioSFX.toggle();
      document.getElementById('btn-sound').textContent = on ? '🔊' : '🔇';
    });
  }

  // ==================== BOOTSTRAP ====================
  function init() {
    bindEvents();
    if (state.logs.length === 0) {
      log('⚡ СИМУЛЯТОР ВАЙБКОДЕРА запущен. Железо: Xiaomi за 15 000 ₽.', 'info');
      log('📱 Открой TikTok и узнай, как зарабатывать миллионы на вайбкодинге!', 'ok');
    }
    renderTerminal();
    renderStage();
    startTicker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
