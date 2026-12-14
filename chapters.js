// Interactive story scenes rendered inside appropriate Windows 11 apps (Browser, AI Assistant, Telegram, AI Agents)
window.VibeSim = window.VibeSim || {};

window.VibeSim.Chapters = (function () {
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== PROLOGUE: XIAOMI & TIKTOK (Browser) ====================
  function renderPrologue(api) {
    const s = api.state;
    const watched = s.flags.tiktokProgress || 0;

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">📱 ТикТок на треснутом Xiaomi за 15к</div>
          <div class="scene-subtitle">130 кг харизмы, 167 см роста, 500 ₽ подарочных денег и мечта о своём деле</div>
        </div>
        <span class="scene-badge">ПРОЛОГ</span>
      </div>

      <div class="story-box">
        Ты открыл ленту на треснутом <strong>Xiaomi за 15 000 ₽</strong>, в кармане последние подарочные <strong>500 ₽</strong>.
        В рекомендациях TikTok попадается ролик про заработок на вайбкодинге...
      </div>

      <div class="xiaomi-phone">
        <div class="xiaomi-crack"></div>
        <div class="phone-topbar">
          <span>MIUI 13 (лагает)</span>
          <span>📶 4G • 🔋 11%</span>
        </div>
        <div class="tiktok-screen">
          <div class="tiktok-video-badge">● TikTok LIVE • 148K зрителей</div>
          <div class="tiktok-headline">
            💸 КАК Я ЗАРАБОТАЛ<br/>
            <span style="color:#00f59b">$10,000 ЗА 3 ДНЯ</span><br/>
            НА ВАЙБКОДИНГЕ БЕЗ КОДА!
          </div>
          <div>
            <div class="progress-track" style="margin-bottom:10px">
              <div class="progress-fill" style="width:${watched}%"></div>
            </div>
            <div class="tiktok-caption">
              <strong>@vibe_millionaire_2026:</strong> «Бро, просто пишешь в нейронку “сделай SaaS”, продаёшь бизнесу и пьёшь газяву! Программисты больше не нужны 🔥🔥🔥»
            </div>
          </div>
        </div>
        <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px;">
          ${watched < 100
            ? `<button class="btn btn-cyan btn-block" data-action="watch-tiktok">
                 👀 Смотреть ролик и впитывать мотивацию (${watched}%)
               </button>`
            : `<button class="btn btn-primary btn-block btn-lg" data-action="finish-prologue">
                 🚀 Я ТОЖЕ СТАНУ ВАЙБКОДЕРОМ! (Установить AI Assistant)
               </button>`
          }
        </div>
      </div>
    `;
  }

  // ==================== CHAPTER 1: DEEPSEEK & B2B SAAS (AI Assistant) ====================
  function renderChapter1(api) {
    const s = api.state;
    const step = s.flags.deepseekStep || 0;
    const attempts = window.VibeSim.DATA.DEEPSEEK_ATTEMPTS;
    const thinking = !!s.flags.deepseekThinking;

    let messagesHtml = `
      <div class="chat-bubble bot">
        🐳 <strong>DeepSeek Free</strong><br/>
        Привет! Я бесплатная нейросеть. Спроси меня что угодно (пока сервер не упал).
      </div>
    `;

    for (let i = 0; i < step; i++) {
      const a = attempts[i];
      messagesHtml += `
        <div class="chat-bubble user">${esc(a.prompt)}</div>
        <div class="chat-bubble bot err">🐳 ${esc(a.reply)}</div>
      `;
    }

    if (thinking && step < attempts.length) {
      messagesHtml += `
        <div class="chat-bubble user">${esc(attempts[step].prompt)}</div>
        <div class="chat-bubble bot">⏳ <em>${esc(attempts[step].thinking)}</em></div>
      `;
    }

    const done = step >= attempts.length;

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🐳 DeepSeek и B2B SaaS для салона красоты</div>
          <div class="scene-subtitle">Сразу замахнулся на серьёзный корпоративный бизнес</div>
        </div>
        <span class="scene-badge">ГЛАВА 1</span>
      </div>

      <div class="story-box">
        Зарядившись тиктоком, ты сразу решил не мелочиться: пишешь в <strong>DeepSeek</strong> промпт на
        <strong>B2B SaaS сайт для салона красоты</strong>.
      </div>

      <div class="ai-window">
        <div class="ai-topbar">
          <span>🐳 DeepSeek-R1 (Бесплатно)</span>
          <span style="color:${done ? '#ff3b5c' : '#fbbf24'}; font-size:12px;">
            ${done ? '● SERVER DEAD' : (thinking ? '● ДУМАЕТ...' : '● ЛАГАЕТ')}
          </span>
        </div>
        <div class="ai-messages">${messagesHtml}</div>
        <div class="ai-footer">
          ${!done
            ? `<button class="btn btn-cyan btn-block" data-action="deepseek-prompt" ${thinking ? 'disabled' : ''}>
                 ${thinking ? '⏳ DeepSeek завис на размышлениях...' : `📨 Отправить промпт (${step + 1}/3): «${esc(attempts[step].prompt.slice(0, 44))}...»`}
               </button>`
            : `<button class="btn btn-primary btn-block btn-lg" data-action="goto-ch2">
                 😤 Дипсик не вывозит! Пойду скачаю ChatGPT в Браузере →
               </button>`
          }
        </div>
      </div>
    `;
  }

  // ==================== CHAPTER 2: TROJAN & WINDOWS REINSTALL (Browser) ====================
  function renderChapter2(api) {
    const s = api.state;
    const sub = s.flags.ch2Sub || 'download';

    if (sub === 'download') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">⬇️ Скачать ChatGPT «бесплатно без регистрации»</div>
            <div class="scene-subtitle">Первая ссылка в поиске выглядит максимально надёжно (нет)</div>
          </div>
          <span class="scene-badge">ГЛАВА 2</span>
        </div>

        <div class="story-box">
          Раз DeepSeek подвёл — нужен настоящий <strong>ChatGPT</strong>! Вбиваешь в поиске
          <em>«скачать чат гпт бесплатно кряк 2026»</em> и открываешь первый сайт.
        </div>

        <div class="shady-site">
          <div class="shady-url">⚠️ НЕ ЗАЩИЩЕНО | http://skachat-chatgpt-pro-free-2026-bez-sms.xyz/download</div>
          <div class="shady-body">
            <h2 style="font-size:21px; font-weight:900; color:#15803d;">✅ CHATGPT 5.0 PRO ULTRA VIP (КРЯК)</h2>
            <p style="margin-top:6px; font-size:13px; color:#475569;">
              Проверено антивирусом «Честное Слово» • Размер: 842 КБ • Формат: <code>ChatGPT_Install_FREE.exe</code>
            </p>
            <div style="margin-top:8px; font-size:12px; color:#dc2626; font-weight:700;">
              🔥 СКАЧАЛИ УЖЕ 9 999 999 ВАЙБКОДЕРОВ! ОСТАЛОСЬ 2 КОПИИ! 🔥
            </div>
            <button class="shady-dl-btn" data-action="download-trojan">
              ⬇️ СКАЧАТЬ И ЗАПУСТИТЬ ChatGPT.exe
            </button>
          </div>
        </div>
      `;
    }

    if (sub === 'trojan') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#ff3b5c">☠️ ЭТО ОКАЗАЛСЯ ТРОЯН! КОМП ВЗЛОМАН!</div>
            <div class="scene-subtitle">Вентилятор взлетает как Боинг, мышка двигается сама!</div>
          </div>
          <span class="scene-badge" style="color:#ff3b5c; border-color:#ff3b5c">ТРЕВОГА</span>
        </div>

        <div class="story-box danger">
          <strong>🚨 КРИТИЧЕСКАЯ ОШИБКА:</strong> Вместо ChatGPT скачался троян-майнер <code>Trojan.VibeStealer.Win32</code>!<br/>
          Спасти компьютер может только <strong>полная переустановка Windows!</strong>
        </div>

        <button class="btn btn-danger btn-block btn-lg" data-action="start-bios">
          🔌 ВЫДЕРНУТЬ ВИЛКУ ИЗ РОЗЕТКИ И ВОТКНУТЬ ФЛЕШКУ С ВИНДОЙ!
        </button>
      `;
    }

    if (sub === 'bios') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">💻 Переустановка Windows — Шаг 1: BIOS</div>
            <div class="scene-subtitle">Загружаемся с установочной флешки</div>
          </div>
          <span class="scene-badge">BIOS SETUP</span>
        </div>

        <div class="bios-screen">
          <div>
            <div>American Megatrends BIOS v2.18</div>
            <div style="margin-top:8px; color:#fde047;">CPU: Intel Core i3 (пыльный) | RAM: 8GB DDR3</div>
            <div style="margin-top:16px;">Select Boot Device:</div>
            <div style="margin-top:8px; padding:8px; background:#000066; border:1px solid #fff;">
              1. [HDD] Disk C: (ЗАРАЖЁН ТРОЯНОМ ☠️)<br/>
              2. [USB] Флешка «Windows_11_Clean.iso» ✅
            </div>
          </div>
          <button class="btn btn-gold btn-block btn-lg" data-action="bios-boot-usb">
            ⌨️ Нажать F12 — Загрузиться с флешки Windows!
          </button>
        </div>
      `;
    }

    if (sub === 'format') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🧹 Переустановка Windows — Шаг 2: Форматирование</div>
            <div class="scene-subtitle">Сносим троян под корень</div>
          </div>
          <span class="scene-badge">УСТАНОВКА</span>
        </div>

        <div class="win-setup-screen">
          <div style="font-size:40px;">🪟</div>
          <h3>Где вы хотите установить Windows?</h3>
          <div style="background:rgba(0,0,0,0.35); padding:12px 18px; border-radius:10px; font-family:'JetBrains Mono', monospace; font-size:12.5px;">
            Раздел 1: Диск C: — 240 ГБ (Заражён: ChatGPT_CRACK.exe + 37 троянов)
          </div>
          <button class="btn btn-danger btn-lg" data-action="format-disk">
            🔥 Форматировать Диск C: и начать установку Windows
          </button>
        </div>
      `;
    }

    const pct = s.flags.winProgress || 0;
    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🪟 Переустановка Windows — Шаг 3: Установка</div>
          <div class="scene-subtitle">Кликай чтобы ускорить распаковку файлов Windows!</div>
        </div>
        <span class="scene-badge">${pct}%</span>
      </div>

      <div class="win-setup-screen">
        <div style="font-size:42px;">⏳</div>
        <h3>Установка Windows... ${pct}%</h3>
        <div style="width:100%; max-width:400px;">
          <div class="progress-track" style="height:15px;">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <p style="font-size:13px; color:#cbd5e1;">
          ${pct < 100 ? 'Кликай, чтобы ускорить установку чистой системы!' : '✅ Чистая Windows установлена! Троян уничтожен!'}
        </p>
        ${pct < 100
          ? `<button class="btn btn-cyan btn-lg" data-action="win-install-click">⚡ Ускорить установку (+20%)</button>`
          : `<button class="btn btn-primary btn-lg" data-action="goto-ch3">🎉 Всё получилось! Открыть ChatGPT в AI Assistant →</button>`
        }
      </div>
    `;
  }

  // ==================== CHAPTER 3: CHATGPT FREE ("ПРИВЕТ" & КОТИКИ ШОП) (AI Assistant) ====================
  function renderChapter3(api) {
    const s = api.state;
    const sub = s.flags.ch3Sub || 'hello';
    const limit = sub === 'hello' ? 100 : (sub === 'kotiki' ? 50 : 0);
    const limitColor = limit === 100 ? '#00f59b' : (limit === 50 ? '#fbbf24' : '#ff3b5c');

    let msgs = `
      <div class="chat-bubble bot">
        🤖 <strong>ChatGPT (Бесплатный тариф)</strong><br/>
        Добро пожаловать! У тебя доступен 5-часовой лимит сообщений. Используй его с умом!
      </div>
    `;

    if (sub === 'kotiki' || sub === 'review') {
      msgs += `
        <div class="chat-bubble user">привет</div>
        <div class="chat-bubble bot">
          Привет! Рад тебя видеть! Чем я могу помочь сегодня? 😊<br/>
          <strong style="color:#ff3b5c">⚠️ ВНИМАНИЕ: Потрачено 50% вашего 5-часового лимита!</strong>
        </div>
      `;
    }

    if (sub === 'review') {
      msgs += `
        <div class="chat-bubble user">сделай оральный сайт / котики шоп</div>
        <div class="chat-bubble bot">
          Готово! Я сгенерировал для тебя сайт «ОРАЛЬНЫЙ КОТИКИ ШОП 3000» (сохранено в «Мои файлы»)! 👇<br/>
          <strong style="color:#ff3b5c">⛔ ЛИМИТ ПОЛНОСТЬЮ ИСЧЕРПАН (0%). Приходите через 5 часов или купите Plus!</strong>
        </div>
      `;
    }

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title">🤖 ChatGPT без подписки и «Котики Шоп»</div>
          <div class="scene-subtitle">Самый дорогой «привет» в истории</div>
        </div>
        <span class="scene-badge">ГЛАВА 3</span>
      </div>

      <div class="ai-window">
        <div class="ai-topbar">
          <span>🟢 ChatGPT Free</span>
          <div class="limit-meter">
            <span>5ч лимит: <strong style="color:${limitColor}">${limit}%</strong></span>
            <div class="limit-track">
              <div class="limit-fill" style="width:${limit}%; background:${limitColor}"></div>
            </div>
          </div>
        </div>
        <div class="ai-messages">${msgs}</div>

        ${sub === 'review' ? `
          <div style="padding: 0 14px 8px;">
            <div class="kotiki-preview">
              <div class="kotiki-inner">
                <div class="kotiki-marquee">🐱🔥 ОРАЛЬНЫЙ САЙТ / КОТИКИ ШОП 3000 🔥🐱 СКИДКА 999%!!!</div>
                <div class="kotiki-cards">
                  <div class="kotiki-card">
                    <div style="font-size:30px;">🙀</div>
                    <strong>КОТ БАРСИК (битый .jpg)</strong>
                    <div>99 999 ₽</div>
                    <button class="kotiki-buy-btn" data-action="kotiki-meme-click">КУПИТЬ!!!</button>
                  </div>
                  <div class="kotiki-card">
                    <div style="font-size:30px;">😹</div>
                    <strong>СУПЕР КОТИК ВАЙБ</strong>
                    <div>0.00 ₽ (NaN)</div>
                    <button class="kotiki-buy-btn" data-action="kotiki-meme-click">ЗАКАЗАТЬ</button>
                  </div>
                </div>
                <div style="margin-top:8px; font-size:11px; color:#990000; font-weight:900;">
                  &lt;/div&gt; СЪЕХАВШАЯ ВЁРСТКА • НАПИСАНО НАСТОЯЩИМ ВАЙБКОДЕРОМ
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="ai-footer">
          ${sub === 'hello' ? `
            <button class="btn btn-cyan btn-block btn-lg" data-action="gpt-send-hello">
              👋 Написать первый промпт: «привет»
            </button>
          ` : ''}
          ${sub === 'kotiki' ? `
            <button class="btn btn-gold btn-block btn-lg" data-action="gpt-send-kotiki">
              🐱 Потратить последние 50%: «Сделай оральный сайт / котики шоп»
            </button>
          ` : ''}
          ${sub === 'review' ? `
            <button class="btn btn-primary btn-block btn-lg" data-action="goto-ch4">
              😎 Получилась полная дичь... НО МНЕ НРАВИТСЯ! Я теперь настоящий вайбкодер! →
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  // ==================== CHAPTER 4: FANPUY & MOM 1 (Browser) ====================
  function renderChapter4(api) {
    const s = api.state;
    const sub = s.flags.ch4Sub || 'fanpuy';

    if (sub === 'fanpuy') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">💸 Биржа FanPuy — подписка за 500 ₽</div>
            <div class="scene-subtitle">Лимиты в бесплатном ChatGPT кончились — берём «выгодную» подписку</div>
          </div>
          <span class="scene-badge">ГЛАВА 4</span>
        </div>

        <div class="story-box">
          Ты уже чувствуешь себя настоящим вайбкодером, но бесплатные лимиты закончились.
          На последние подарочные <strong>500 ₽</strong> ты заходишь на <strong>FanPuy</strong>...
        </div>

        <div class="fanpuy-card">
          <div class="fanpuy-header">
            <span class="fanpuy-logo">FanPuy ⚡</span>
            <span style="font-size:12px; color:#94a3c4;">Баланс: <strong style="color:#00f59b">${api.fmtRub(s.usd)}</strong></span>
          </div>
          <div class="fanpuy-lot">
            <div>
              <div style="font-size:14.5px; font-weight:800;">🟢 Подписка ChatGPT Plus НАВСЕГДА (вход на ваш аккаунт)</div>
              <div style="font-size:12px; color:#94a3c4; margin-top:4px;">
                Продавец: <strong style="color:#fbbf24">DarkScam_Vibe228</strong> • Регистрация: 12 минут назад • Отзывов: 1
              </div>
              <div style="font-size:11.5px; color:#38bdf8; margin-top:4px;">
                «Просто скинь логин и пароль от почты, я ща быстренько активирую 100% не обман!!»
              </div>
            </div>
            <button class="btn btn-primary" data-action="buy-fanpuy">
              💳 Купить за 500 ₽
            </button>
          </div>
        </div>
      `;
    }

    if (sub === 'scammed') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#ff3b5c">🤡 ТЕБЯ НАЕБАЛИ НА FANPUY!</div>
            <div class="scene-subtitle">И подарочные деньги сгорели, и аккаунт угнали за 4 секунды</div>
          </div>
          <span class="scene-badge" style="color:#ff3b5c; border-color:#ff3b5c">СКАМ</span>
        </div>

        <div class="story-box danger">
          <strong>💀 СООБЩЕНИЕ ОТ DarkScam_Vibe228:</strong><br/>
          <em>«спс за 500р и за акк лох)))))»</em><br/>
          Пользователь добавил вас в чёрный список. Аккаунт угнан.
        </div>

        <div class="story-box">
          Ты забиваешь, создаёшь новый аккаунт <code>super_vibecoder_2@mail.ru</code> и идёшь на кухню к <strong>Мамке</strong> просить деньги на нормальную подписку!
        </div>

        <button class="btn btn-gold btn-block btn-lg" data-action="start-mom-1">
          🚪 Создать новый акк и пойти просить у Мамки (2 000 ₽)
        </button>
      `;
    }

    if (sub === 'mom') {
      const round = s.flags.mom1Round || 0;
      const meter = s.flags.mom1Meter || 0;
      const lastReply = s.flags.mom1Reply || '';
      const dialog = window.VibeSim.DATA.MOM_DIALOG_1;
      const current = dialog[Math.min(round, dialog.length - 1)];

      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">👩 Переговоры с Мамкой: Раунд 1</div>
            <div class="scene-subtitle">Убеди маму скинуть 2 000 ₽ на официальную подписку</div>
          </div>
          <span class="scene-badge">УБЕЖДЕНИЕ: ${meter}%</span>
        </div>

        <div style="margin-bottom:12px;">
          <div class="progress-track" style="height:12px;">
            <div class="progress-fill" style="width:${Math.min(100, meter)}%"></div>
          </div>
        </div>

        ${lastReply ? `<div class="story-box gold">💬 <strong>Мама:</strong> «${esc(lastReply)}»</div>` : ''}

        <div class="mom-box">
          <div style="font-size:14.5px; font-weight:800; margin-bottom:8px;">👩 Мама (держит половник):</div>
          <div style="font-size:13.5px; line-height:1.5;">«${esc(current.momText)}»</div>
          <div class="choice-list">
            ${current.choices.map((c, idx) => `
              <button class="choice-btn" data-action="mom1-choice" data-idx="${idx}">
                🗣️ ${esc(c.text)}
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title" style="color:#00f59b">🎉 МАМКА СКИНУЛА 2 000 ₽!</div>
          <div class="scene-subtitle">Оформляем подписку и устанавливаем Telegram для поиска клиентов!</div>
        </div>
        <span class="scene-badge">УСПЕХ</span>
      </div>

      <div class="story-box success">
        У тебя получилось! Мама перевела <strong>2 000 ₽</strong>. Пора оплатить подписку Plus и выйти в <strong>Telegram</strong> за первым коммерческим заказом!
      </div>

      <button class="btn btn-primary btn-block btn-lg" data-action="buy-first-plus">
        ⚡ Оплатить подписку Plus (2 000 ₽) и открыть Telegram →
      </button>
    `;
  }

  // ==================== CHAPTER 5: ROCKET TG BOT + THREATS + DEFERS + FIX (Telegram) ====================
  function renderChapter5(api) {
    const s = api.state;
    const sub = s.flags.ch5Sub || 'find';

    if (sub === 'find') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">💬 Telegram — Первый коммерческий заказ</div>
            <div class="scene-subtitle">Подписка есть — время брать первый серьёзный заказ и идти на созвон!</div>
          </div>
          <span class="scene-badge">ГЛАВА 5</span>
        </div>

        <div class="item-card enterprise" style="margin-bottom:14px;">
          <div class="item-head">
            <div>
              <div class="item-title">🚀 СРОЧНО: ТГ-бот для «Ракетки» за 1 день</div>
              <div style="font-size:12px; color:#fbbf24; margin-top:3px;">Заказчик: @Crypto_Raketka_Boss (на аватарке волк и гелик)</div>
            </div>
            <div class="item-price">15 000 ₽</div>
          </div>
          <div class="item-desc">
            «Здарова, нужен рабочий Telegram-бот с игрой “Ракетка” к вечеру. Дедлайн — 1 день. Залетай на созвон прямо щас. Если сделаешь криво — без обид брат, найдём.»
          </div>
          <button class="btn btn-cyan btn-lg" data-action="rocket-start-call">
            📞 Зайти на созвон и взять заказ!
          </button>
        </div>
      `;
    }

    if (sub === 'call') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🎙️ Созвон в Telegram с @Crypto_Raketka_Boss</div>
            <div class="scene-subtitle">Главное — звучать уверенно, как сеньор</div>
          </div>
          <span class="scene-badge" style="color:#00f59b">● В ЗВОНКЕ 01:14</span>
        </div>

        <div class="story-box">
          <strong>🔊 Заказчик (на фоне кальянная):</strong><br/>
          «Короче, братан, бот для ракетки точно успеешь за сегодня? Чтоб кнопки работали, коэффициент летел, люди довольные были?»
        </div>

        <div class="choice-list">
          <button class="choice-btn" data-action="rocket-accept-call">
            😎 «Да брат, я 5 лет в IT, к вечеру бот будет летать! Скидывай ТЗ!»
          </button>
          <button class="choice-btn" data-action="rocket-accept-call">
            🤖 «У меня своя нейросетевая архитектура, сделаю за пару часов на изи!»
          </button>
        </div>
      `;
    }

    if (sub === 'code') {
      const p = s.flags.rocketCodePct || 0;
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">⌨️ Вайбкодим ТГ-бота за 1 день (не читая код)</div>
            <div class="scene-subtitle">Копируй из ChatGPT, вставляй, сдавай</div>
          </div>
          <span class="scene-badge">ГОТОВО: ${p}%</span>
        </div>

        <div class="story-box">
          Нейронка выдала странный микс из кривого HTML-сайта и недописанного Python-скрипта. Но ты даже не проверяешь — дедлайн горит!
        </div>

        <div style="margin: 14px 0;">
          <div class="progress-track" style="height:15px;">
            <div class="progress-fill" style="width:${p}%"></div>
          </div>
        </div>

        ${p < 100
          ? `<button class="btn btn-primary btn-block btn-lg" data-action="rocket-code-click">
               ⚡ Копипастить код из ChatGPT не глядя (+20%)
             </button>`
          : `<button class="btn btn-gold btn-block btn-lg" data-action="rocket-submit">
               📤 Отдать получившийся сайт/бот заказчику и забрать 15 000 ₽!
             </button>`
        }
      `;
    }

    if (sub === 'happy') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#00f59b">🤑 ЗАКАЗ СДАН! +15 000 ₽ НА КАРТЕ!</div>
            <div class="scene-subtitle">Сидишь довольный, празднуешь первую серьёзную прибыль</div>
          </div>
          <span class="scene-badge">ПЕРВЫЕ ДЕНЬГИ</span>
        </div>

        <div class="story-box success">
          Ты скинул архив заказчику, получил <strong>15 000 ₽</strong> и откинулся на стуле.<br/>
          <em>Проходит несколько часов...</em>
        </div>

        <button class="btn btn-primary btn-block btn-lg" data-action="rocket-trigger-call">
          😌 Расслабиться и полистать ленту на Xiaomi...
        </button>
      `;
    }

    if (sub === 'defers') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#ff3b5c">🛡️ ТГ-Чат Доксеров и Дефферов (СРОЧНО!)</div>
            <div class="scene-subtitle">Заказчик в ярости: бот полурабочий, угрожает снести акк и поджечь хату!</div>
          </div>
          <span class="scene-badge" style="color:#ff3b5c; border-color:#ff3b5c">ПАНИКА 100%</span>
        </div>

        <div class="ai-window">
          <div class="ai-topbar">
            <span>🛡️ VIP DEF & ANTI-DOX CHAT (Online: 42)</span>
            <span style="color:#fbbf24; font-size:12px;">Твой баланс: ${api.fmtRub(s.usd)}</span>
          </div>
          <div class="ai-messages">
            <div class="chat-bubble user">ПАЦАНЫ ПОМОГИТЕ!! Я сделал полурабочего бота для ракетки, мне ща позвонили, сказали снесут акк и подожгут хату!! СРОЧНО НУЖЕН ДЕФ!</div>
            <div class="chat-bubble bot">
              🛡️ <strong>@Admin_Deffer_Pro:</strong> Спокойно, прикроем тебя. Кидай <strong>15 000 ₽</strong> за срочный деф прямо щас.<br/>
              И слышь — мы глянули твой проект, ты реально сдал полурабочую дичь. Мы тя задефаем, НО иди срочно исправь работу, чтобы бот был рабочим!
            </div>
          </div>
          <div class="ai-footer">
            <button class="btn btn-danger btn-block btn-lg" data-action="pay-defers">
              💸 Отдать 15 000 ₽ дефферам за защиту и бежать чинить бота!
            </button>
          </div>
        </div>
      `;
    }

    if (sub === 'fix') {
      const fixedMap = s.flags.rocketFixed || {};
      const bugs = window.VibeSim.DATA.ROCKET_BUGS;
      const fixedCount = Object.keys(fixedMap).length;
      const allFixed = fixedCount >= bugs.length;

      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🔧 Починка ТГ-бота «Ракетка»</div>
            <div class="scene-subtitle">Исправь все 5 критических багов, чтобы бот реально заработал</div>
          </div>
          <span class="scene-badge">ПОЧИНЕНО: ${fixedCount}/${bugs.length}</span>
        </div>

        <div class="bug-list">
          ${bugs.map((b) => {
            const isFixed = !!fixedMap[b.id];
            return `
              <div class="bug-row ${isFixed ? 'fixed' : ''}">
                <div>
                  <div class="bug-code">${esc(b.file)} ${isFixed ? '✅ FIXED' : '❌ ERROR'}</div>
                  <div style="font-size:13px; font-weight:700; margin-top:2px;">
                    ${isFixed ? esc(b.fix) : esc(b.err)}
                  </div>
                </div>
                ${isFixed
                  ? `<span style="color:#00f59b; font-weight:800; font-size:12px;">ГОТОВО</span>`
                  : `<button class="btn btn-cyan" style="padding:7px 12px; font-size:12px;" data-action="fix-rocket-bug" data-bug="${b.id}">
                       🛠️ Пофиксить
                     </button>`
                }
              </div>
            `;
          }).join('')}
        </div>

        ${allFixed ? `
          <button class="btn btn-primary btn-block btn-lg" data-action="finish-ch5">
            ✅ Сдать полностью рабочего бота заказчику!
          </button>
        ` : ''}
      `;
    }

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title" style="color:#00f59b">😮‍💨 Выжил! Бот работает, но всё ушло дефферам</div>
          <div class="scene-subtitle">Ты получил первый реальный кейс, скилл и открыл полноценный фриланс!</div>
        </div>
        <span class="scene-badge">ОПЫТ ПОЛУЧЕН</span>
      </div>

      <div class="story-box success">
        Заказчик проверил бота: <em>«Ладно, теперь всё летает чётко. Претензий нет.»</em><br/><br/>
        Все 15 000 ₽ ушли дефферам, но теперь ты умеешь делать рабочие проекты!
        На рабочем столе сейчас разблокируются <strong>🛒 Магазин</strong> и <strong>🏪 Ларёк вайба</strong> — пора брать заказы и накопить первые чистые <strong>$100</strong>!
      </div>

      <button class="btn btn-primary btn-block btn-lg" data-action="goto-ch6">
        💼 Открыть биржу заказов и копить первые $100 →
      </button>
    `;
  }

  // ==================== CHAPTER 7: PROXY, FAT SUB, BAN, APPEAL & MOM 2 (Browser) ====================
  function renderChapter7(api) {
    const s = api.state;
    const sub = s.flags.ch7Sub || 'setup';

    if (sub === 'setup') {
      const hasProxy = !!s.flags.hasProxy;
      const hasCard = !!s.flags.hasCard;
      const hasFatSub = !!s.flags.hasFatSub;
      const allBought = hasProxy && hasCard && hasFatSub;

      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">🌐 Прокси, Заруб. карта и Подписка «Пожирнее»</div>
            <div class="scene-subtitle">Первые $100 накоплены! Пора переходить на взрослый стек</div>
          </div>
          <span class="scene-badge">ГЛАВА 7</span>
        </div>

        <div class="story-box">
          Собери стартер-пак профи, чтобы самостоятельно оплачивать мощные подписки.
          ${s.usd < 100 && !allBought ? '<br/><span style="color:#fbbf24">💡 Не хватает денег? Закрой пару заказов в Telegram или Заказах!</span>' : ''}
        </div>

        <div class="cards-grid" style="margin-bottom:14px;">
          <div class="item-card ${hasProxy ? 'owned' : ''}">
            <div class="item-head">
              <div class="item-title">🌐 Прокси (Нидерланды)</div>
              <div class="item-price">$15</div>
            </div>
            <div class="item-desc">Чтобы сервис думал, что ты сидишь в Амстердаме.</div>
            <button class="btn ${hasProxy ? 'btn-ghost' : 'btn-cyan'}" data-action="buy-ch7-item" data-item="proxy" ${hasProxy || s.usd < 15 ? 'disabled' : ''}>
              ${hasProxy ? '✅ Куплено' : 'Купить за $15'}
            </button>
          </div>

          <div class="item-card ${hasCard ? 'owned' : ''}">
            <div class="item-head">
              <div class="item-title">💳 Зарубежная карта</div>
              <div class="item-price">$20</div>
            </div>
            <div class="item-desc">Виртуалка для прямой оплаты подписок без FanPuy.</div>
            <button class="btn ${hasCard ? 'btn-ghost' : 'btn-cyan'}" data-action="buy-ch7-item" data-item="card" ${hasCard || !hasProxy || s.usd < 20 ? 'disabled' : ''}>
              ${hasCard ? '✅ Оформлено' : (!hasProxy ? '🔒 Сначала прокси' : 'Оформить за $20')}
            </button>
          </div>

          <div class="item-card ${hasFatSub ? 'owned' : ''}">
            <div class="item-head">
              <div class="item-title">🍔 Подписка «ULTRA MAX»</div>
              <div class="item-price">$65</div>
            </div>
            <div class="item-desc">Подписка <strong>пожирнее (но не жирнее тебя)</strong>! Турбо-режим!</div>
            <button class="btn ${hasFatSub ? 'btn-ghost' : 'btn-gold'}" data-action="buy-ch7-item" data-item="fatsub" ${hasFatSub || !hasCard || s.usd < 65 ? 'disabled' : ''}>
              ${hasFatSub ? '✅ Активирована!' : (!hasCard ? '🔒 Сначала карту' : 'Взять за $65')}
            </button>
          </div>
        </div>

        ${allBought ? `
          <button class="btn btn-primary btn-block btn-lg" data-action="start-turbo-spam">
            🚀 ЗАПУСТИТЬ ТУРБО-ВАЙБКОДИНГ НА ВСЕ БАБКИ!
          </button>
        ` : ''}
      `;
    }

    if (sub === 'turbo') {
      const heat = s.flags.turboHeat || 0;
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#fbbf24">⚡ ТУРБО-РЕЖИМ «ULTRA MAX»!</div>
            <div class="scene-subtitle">Строчи промпты на максимальной скорости!</div>
          </div>
          <span class="scene-badge" style="color:${heat > 60 ? '#ff3b5c' : '#00f59b'}">АКТИВНОСТЬ: ${heat * 95} req/мин</span>
        </div>

        <div class="story-box ${heat > 60 ? 'danger' : 'gold'}">
          Ты открыл 14 вкладок сразу и шпаришь промптами как из пулемёта!
          ${heat >= 70 ? '<br/><strong style="color:#ff3b5c">⚠️ АНТИФРОД ПОДОЗРЕВАЕТ АНОМАЛЬНУЮ АКТИВНОСТЬ!</strong>' : ''}
        </div>

        <div style="margin:14px 0;">
          <div class="mission-progress-labels">
            <span>Нагрузка на аккаунт:</span>
            <span style="color:${heat > 60 ? '#ff3b5c' : '#fbbf24'}">${heat}%</span>
          </div>
          <div class="progress-track" style="height:15px;">
            <div class="progress-fill" style="width:${heat}%; background:linear-gradient(90deg, #fbbf24, #ff3b5c)"></div>
          </div>
        </div>

        <button class="btn btn-gold btn-block btn-lg" data-action="turbo-click">
          🔥 ОТПРАВИТЬ 500 ПРОМПТОВ ОДНОВРЕМЕННО! (+$5)
        </button>
      `;
    }

    if (sub === 'appeal') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#ff3b5c">⛔ АККАУНТ ЗАБАНЕН ЗА АКТИВНОСТЬ!</div>
            <div class="scene-subtitle">В панике пишем запрос в поддержку на разбан</div>
          </div>
          <span class="scene-badge" style="color:#ff3b5c; border-color:#ff3b5c">BANNED</span>
        </div>

        <div class="story-box danger">
          <strong>🚨 ACCOUNT PERMANENTLY SUSPENDED</strong><br/>
          Reason: <em>Suspicious ultra-heavy vibe-coding activity from NL proxy (9,500 prompts/min).</em><br/>
          Выбери текст апелляции в поддержку:
        </div>

        <div class="choice-list">
          <button class="choice-btn" data-action="send-appeal">
            🙏 «Hello dear support! I am humble 130kg vibe-coder, I did nothing wrong, please unban my account!!»
          </button>
          <button class="choice-btn" data-action="send-appeal">
            🐱 «Sorry it was my cat sleeping on Enter key!! Please return my fat subscription!!»
          </button>
          <button class="choice-btn" data-action="send-appeal">
            ⚖️ «I paid with foreign card legitimately! Unban me or I call my deffers!»
          </button>
        </div>
      `;
    }

    if (sub === 'rejected') {
      return `
        <div class="scene-header">
          <div>
            <div class="scene-title" style="color:#ff3b5c">❌ Поддержка отклонила запрос на разбан</div>
            <div class="scene-subtitle">Автоответ прилетел за 0.3 секунды — без шансов</div>
          </div>
          <span class="scene-badge" style="color:#ff3b5c">REJECTED</span>
        </div>

        <div class="story-box danger">
          <strong>📩 Support Bot:</strong><br/>
          <em>«After a thorough 0.3-second review, we have decided to uphold the ban. Your appeal is REJECTED. Decision is final.»</em>
        </div>

        <div class="story-box">
          Создаёшь новый аккаунт и <strong>опять идёшь просить у Мамки деньги</strong> (больше таких ошибок ты не повторишь!).
        </div>

        <button class="btn btn-gold btn-block btn-lg" data-action="start-mom-2">
          🚪 Создать новый акк и опять идти к Мамке...
        </button>
      `;
    }

    if (sub === 'mom2') {
      const round = s.flags.mom2Round || 0;
      const lastReply = s.flags.mom2Reply || '';
      const dialog = window.VibeSim.DATA.MOM_DIALOG_2;
      const current = dialog[Math.min(round, dialog.length - 1)];

      return `
        <div class="scene-header">
          <div>
            <div class="scene-title">👩 Переговоры с Мамкой: Раунд 2</div>
            <div class="scene-subtitle">Убеди маму дать на новый акк, показав портфолио и план с Анти-Баном</div>
          </div>
          <span class="scene-badge">РАУНД ${round + 1}/${dialog.length}</span>
        </div>

        ${lastReply ? `<div class="story-box gold">💬 <strong>Мама:</strong> «${esc(lastReply)}»</div>` : ''}

        <div class="mom-box">
          <div style="font-size:14.5px; font-weight:800; margin-bottom:8px;">👩 Мама (смотрит строго):</div>
          <div style="font-size:13.5px; line-height:1.5;">«${esc(current.momText)}»</div>
          <div class="choice-list">
            ${current.choices.map((c, idx) => `
              <button class="choice-btn" data-action="mom2-choice" data-idx="${idx}">
                🗣️ ${esc(c.text)}
              </button>
            `).join('')}
          </div>
        </div>
      `;
    }

    return `
      <div class="scene-header">
        <div>
          <div class="scene-title" style="color:#00f59b">🛡️ Новый акк + Анти-Бан + $140 стартового капитала!</div>
          <div class="scene-subtitle">Больше таких ошибок ты не повторишь. Время запускать ИИ-Агентов!</div>
        </div>
        <span class="scene-badge">ЭВОЛЮЦИЯ</span>
      </div>

      <div class="story-box success">
        Мама поверила в тебя и закинула на новый аккаунт! Ты настроил <strong>Анти-Бан Лимитер</strong> и готов установить на рабочий стол приложение <strong>🤖 AI Agents</strong> — теперь агенты будут работать за тебя, пока ты пьёшь газяву с кириками!
      </div>

      <button class="btn btn-gold btn-block btn-lg" data-action="goto-ch8">
        🤖 РАЗБЛОКИРОВАТЬ «AI AGENTS» И ЗАПУСТИТЬ ИМПЕРИЮ! →
      </button>
    `;
  }

  return {
    esc,
    renderPrologue,
    renderChapter1,
    renderChapter2,
    renderChapter3,
    renderChapter4,
    renderChapter5,
    renderChapter7,
  };
})();
