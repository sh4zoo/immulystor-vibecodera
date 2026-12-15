// Deep Mom Storyline, 5-Tier Relationship System, Story Memory, Family Quests & 5 Distinct Endings
window.VibeSim = window.VibeSim || {};

window.VibeSim.MomStory = (function () {
  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== 5 RELATIONSHIP STATES ====================
  const RELATION_TIERS = [
    {
      id: 'good',
      min: 45,
      label: 'Хорошие отношения',
      icon: '💚',
      color: '#00f59b',
      effectText: '+15% XP ко всем действиям, доступ к домашнему обеду (+35 энергии раз в цикл) и тёплым семейным заданиям.',
    },
    {
      id: 'neutral',
      min: 10,
      label: 'Нейтральные отношения',
      icon: '🟡',
      color: '#fbbf24',
      effectText: 'Обычное общение без штрафов и бонусов. Мама присматривается к твоим поступкам.',
    },
    {
      id: 'tense',
      min: -25,
      label: 'Напряжённые отношения',
      icon: '🟠',
      color: '#fb923c',
      effectText: 'Дома напряжённая атмосфера: энергия восстанавливается на 25% медленнее, появляются ультиматумы.',
    },
    {
      id: 'conflict',
      min: -65,
      label: 'Серьёзный конфликт',
      icon: '🔴',
      color: '#ff3b5c',
      effectText: 'Энергия падает быстрее, мама может отключить Wi-Fi. Открыта кризисная ветка примирения или разрыва.',
    },
    {
      id: 'lost',
      min: -100,
      label: 'Полная потеря доверия',
      icon: '💀',
      color: '#f43f5e',
      effectText: 'Мама больше не верит твоим словам. Семейная поддержка закрыта; накопленные риски ведут к краху.',
    },
  ];

  function getRelationTier(score) {
    for (let i = 0; i < RELATION_TIERS.length; i++) {
      if (score >= RELATION_TIERS[i].min) return RELATION_TIERS[i];
    }
    return RELATION_TIERS[RELATION_TIERS.length - 1];
  }

  // ==================== 12 CONTEXT-AWARE MOM DIALOGS ====================
  const MOM_DIALOGS = [
    {
      id: 'md_intro_talk',
      title: 'Разговор на кухне: «Опять в этом Ксяоми до утра»',
      minChapter: 0,
      minLevel: 1,
      condition: () => true,
      getPrompt(s) {
        return 'Мама ставит на стол кружку чая и смотрит на твой экран: «Сынок, ты опять с утра в этом телефоне и старом компьютере. Чем ты вообще собираешься заниматься?»';
      },
      choices: [
        {
          id: 'c_honest',
          text: '«Мам, я хочу освоить вайбкодинг и заработать сам. Дай мне немного времени — я докажу!»',
          rel: 14,
          xp: 25,
          memory: { honestStart: true },
          reply: '«Ну... звучит красиво. Посмотрим, надолго ли тебя хватит. Только про здоровье не забывай.»',
        },
        {
          id: 'c_promise',
          text: '«Обещаю: сегодня же разберусь со своими делами и помогу тебе с уборкой по дому!»',
          rel: 18,
          xp: 20,
          memory: { promisedChores: true },
          reply: '«Ловлю на слове! Если и правда поможешь — даже мешать тебе не буду.»',
        },
        {
          id: 'c_stay_same',
          text: '«Да нормально мне и так, мам. Зачем куда-то рваться? Мне и в своей комнате спокойно.»',
          rel: 2,
          panic: -10,
          memory: { staySameChoices: '+1' },
          reply: '«Эх, ты всё такой же... Ладно, силой никого не заставишь. Главное — не влипай в ерунду.»',
        },
        {
          id: 'c_rude',
          text: '«Не лезь ко мне, ты всё равно ничего не понимаешь в IT!»',
          rel: -22,
          ego: 8,
          memory: { rudeToMom: '+1' },
          reply: '«Вот как ты с матерью разговариваешь?! Хорошо, я запомнила. Потом не приходи просить помощи.»',
        },
      ],
    },
    {
      id: 'md_after_trojan',
      title: 'После взлома: «Почему компьютер орал и экран был синим?!»',
      minChapter: 2,
      minLevel: 1,
      condition: (s) => s.stats.windowsReinstalls > 0 || s.chapter >= 3,
      getPrompt(s) {
        const extra = s.storyMemory.rudeToMom
          ? ' «Ты же у нас такой великий айтишник, хамил мне вчера — а теперь сам же комп сломал?»'
          : ' «Я из коридора слышала, как вентилятор взлетал и какая-то реклама орала!»';
        return 'Мама заглядывает в комнату:' + extra;
      },
      choices: [
        {
          id: 'c_admit',
          text: '«Признаюсь, мам — скачал вирус вместо программы. Но сам переустановил Windows и всё починил!»',
          rel: 15,
          xp: 35,
          ego: -5,
          reply: '«Хоть честно сказал, а не выкручивался. И молодец, что сам починил, а не мастера за 5 тысяч вызвал.»',
        },
        {
          id: 'c_lie',
          text: '«Да это просто плановое обновление драйверов для серьёзной работы, ты не так поняла!»',
          rel: -8,
          ego: 6,
          memory: { momLiedCount: '+1', liedAboutTrojan: true },
          reply: '«Странное какое-то обновление с черепами на экране... Ну-ну, ври дальше.»',
        },
        {
          id: 'c_shrug',
          text: '«Да какая разница, работает же как раньше. Не хочу заморачиваться.»',
          rel: -5,
          memory: { staySameChoices: '+1' },
          reply: '«Как знаешь. Только не удивляйся, если однажды всё окончательно сгорит.»',
        },
      ],
    },
    {
      id: 'md_kotiki_show',
      title: 'Показать свой «Котики Шоп» маме?',
      minChapter: 3,
      minLevel: 2,
      condition: (s) => s.chapter >= 3 && (s.flags.ch3Sub === 'review' || s.chapter >= 4),
      getPrompt(s) {
        return 'Мама приносит тарелку с яблоками и кивает на монитор: «Ну покажи, что ты там смастерил за три часа? Это тот самый бизнес?»';
      },
      choices: [
        {
          id: 'c_show',
          text: 'Гордо показать «Оральный сайт / Котики Шоп 3000» с кислотной радугой',
          rel: 16,
          xp: 40,
          panic: -10,
          memory: { showedKotiki: true },
          reply: '«Господи, аж в глазах рябит! 😂 Но котики смешные. Слушай, а ведь ты правда сам это сделал — для первого раза не так уж плохо!»',
        },
        {
          id: 'c_hide',
          text: 'Быстро свернуть окно: «Это секретный коммерческий прототип, смотреть нельзя!»',
          rel: -10,
          ego: 8,
          reply: '«Секретный... Ясно. Ничем со мной не делишься, сидишь как сыч.»',
        },
        {
          id: 'c_chill_life',
          text: '«Да ерунда вышла, мам. Может и правда ну его, этот миллион? Посидим лучше чаю попьём.»',
          rel: 10,
          energy: 25,
          memory: { staySameChoices: '+1' },
          reply: '«Ой, а давай! Хоть поговорим нормально без спешки. Не всем же в этих гонках бегать.»',
        },
      ],
    },
    {
      id: 'md_promise_check',
      title: 'Проверка обещания: мама помнит твои слова',
      minChapter: 3,
      minLevel: 3,
      condition: (s) => !!s.storyMemory.promisedChores && !s.storyMemory.choresResolved,
      getPrompt() {
        return 'Мама смотрит на гору кружек на твоём столе: «Помнишь, ты в самом начале пообещал помочь с уборкой? Или это были пустые слова?»';
      },
      choices: [
        {
          id: 'c_keep',
          text: 'Отложить комп на 20 минут, помыть посуду и пропылесосить (-20 энергии)',
          rel: 22,
          energy: -20,
          xp: 55,
          memory: { choresResolved: true, momPromisesKept: '+1' },
          reply: '«Вот это по-взрослому! Приятно видеть, что ты держишь слово. За это держи свежих пирожков!»',
        },
        {
          id: 'c_break',
          text: '«Мам, потом! У меня щас промпты горят, не до пылесоса!»',
          rel: -25,
          memory: { choresResolved: true, momPromisesBroken: '+1', momLiedCount: '+1' },
          reply: '«Так я и знала. Одно враньё и отговорки. Больше не верю твоим обещаниям.»',
        },
      ],
    },
    {
      id: 'md_after_deffers',
      title: 'Напряжённый разговор: «Кто тебе звонил с угрозами?!»',
      minChapter: 5,
      minLevel: 4,
      condition: (s) => s.chapter >= 6 || (s.chapter === 5 && s.flags.ch5Sub === 'done'),
      getPrompt(s) {
        const trustNote = s.momRelation < 0
          ? ' Голос у неё дрожит от злости: «Мало того что ты мне хамил, так теперь ещё бандитов в дом тащишь?!»'
          : ' Она выглядит искренне напуганной: «Я слышала крики из телефона про какую-то хату и «дефферов»!»';
        return 'Мама закрывает дверь в комнату.' + trustNote;
      },
      choices: [
        {
          id: 'c_truth_def',
          text: '«Мам, прости, я накосячил с первым заказом и испугался. Всё уже починил, угрозы сняты — обещаю работать честно!»',
          rel: 16,
          panic: -15,
          xp: 65,
          memory: { honestAboutDeffers: true },
          reply: '«Фух... Сердце чуть не выскочило. Больше НИКОГДА не связывайся с такими людьми, сынок. Лучше меньше заработать, но спокойно спать.»',
        },
        {
          id: 'c_dismiss_def',
          text: '«Да это друзья прикалывались в дискорде, не накручивай себя!»',
          rel: -18,
          memory: { momLiedCount: '+1', riskyDealsCount: '+1' },
          reply: '«Ты меня за дуру держишь?! У тебя руки тряслись! Я вижу, когда ты врёшь.»',
        },
        {
          id: 'c_aggro_def',
          text: '«Это серьёзный бизнес, ты не понимаешь! Не мешай мне делать деньги!»',
          rel: -32,
          ego: 10,
          panic: 10,
          memory: { rudeToMom: '+1', riskyDealsCount: '+1' },
          reply: '«Если твой «бизнес» — это угрозы поджечь нашу квартиру, то я этого терпеть не буду!»',
        },
      ],
    },
    {
      id: 'md_first_earnings',
      title: 'Первые заработанные деньги: поделиться с мамой?',
      minChapter: 6,
      minLevel: 5,
      condition: (s) => s.chapter >= 6 && s.usd >= 25,
      getPrompt(s) {
        return `У тебя на счету уже ${Math.floor(s.usd)}$ с реальных заказов! Мама собирается в магазин со списком продуктов и вздыхает, глядя на цены.`;
      },
      choices: [
        {
          id: 'c_share_money',
          text: 'Скинуть маме $20 на продукты и вкусности: «Мам, это с моих первых честных заказов!»',
          costUsd: 20,
          rel: 26,
          xp: 80,
          memory: { sharedFirstMoney: true, helpedFamily: true },
          reply: '«Сынок... правда сам заработал?! У меня аж глаза на мокром месте. Я в тебя верю — ты обязательно выбьешься в люди!»',
        },
        {
          id: 'c_keep_all',
          text: 'Промолчать и оставить всё себе на апгрейды и подписки',
          rel: -12,
          memory: { greedyCount: '+1' },
          reply: 'Мама уходит в магазин одна. В комнате тихо, на счету все деньги целы — но на душе чуть колюче.',
        },
      ],
    },
    {
      id: 'md_family_flower_idea',
      title: 'Тёплое предложение: «Подруге нужен сайт для цветочной лавки»',
      minChapter: 6,
      minLevel: 4,
      condition: (s) => s.momRelation >= 20,
      getPrompt() {
        return 'Мама заходит с улыбкой: «Помнишь тётю Галю с цветочного? Я ей рассказала, какой ты молодец, и она хочет заказать у тебя сайт! Возьмёшься?»';
      },
      choices: [
        {
          id: 'c_accept_flower',
          text: '«Конечно, мам! Добавлю её проект в список сюжетных заданий прямо сейчас!»',
          rel: 14,
          xp: 45,
          memory: { unlockedFlowerQuest: true },
          reply: '«Ура! Она так обрадуется. Сделай только красиво, не как тот «Котики Шоп» 😂»',
        },
        {
          id: 'c_reject_flower',
          text: '«У меня сейчас только крупные клиенты, на лавку нет времени.»',
          rel: -14,
          memory: { greedyCount: '+1' },
          reply: '«Ох, зазнался уже... Ладно, извинюсь перед ней.»',
        },
      ],
    },
    {
      id: 'md_conflict_ultimatum',
      title: '⚡ УЛЬТИМАТУМ НА КУХНЕ: «Хватит, я отключаю интернет!»',
      minChapter: 4,
      minLevel: 3,
      condition: (s) => s.momRelation <= -15,
      getPrompt(s) {
        return 'Мама держит в руках блок питания от роутера. Лицо предельно серьёзное: «Враньё, грубость, ночные крики. Либо ты сейчас начинаешь вести себя как человек и возвращаешь доверие, либо работай как хочешь без домашнего интернета!»';
      },
      choices: [
        {
          id: 'c_apologize_chain',
          text: '«Мам, прости меня... Я реально перегнул. Дай шанс всё исправить — я докажу делом!»',
          rel: 12,
          panic: -10,
          xp: 50,
          memory: { unlockedRedemptionChain: true },
          reply: '«Хорошо. Роутер я верну, но верю теперь только делам. В разделе «Мама» открылась цепочка «Возвращение доверия» — пройди её.»',
        },
        {
          id: 'c_bypass_wifi',
          text: 'Втихую раздать мобильный интернет с Xiaomi и проигнорировать её (-$10 за трафик)',
          costUsd: 10,
          rel: -26,
          panic: 18,
          memory: { riskyDealsCount: '+1', momLiedCount: '+1' },
          reply: 'Мама видит свет монитора из-под двери и молча качает головой. Доверие трещит по швам...',
        },
        {
          id: 'c_slam_door',
          text: 'Хлопнуть дверью: «Делай что хочешь, я сам по себе!»',
          rel: -35,
          ego: 12,
          panic: 22,
          memory: { rudeToMom: '+1', riskyDealsCount: '+1' },
          reply: '«Хорошо... Значит, ты свой выбор сделал.» (Отношения рухнули в критическую зону!)',
        },
      ],
    },
    {
      id: 'md_stay_same_talk',
      title: 'Тихий вечер: «А тебе вообще нужны эти миллионы?»',
      minChapter: 4,
      minLevel: 3,
      condition: (s) => (s.storyMemory.staySameChoices || 0) >= 2 && s.momRelation >= -10,
      getPrompt() {
        return 'Вы сидите вечером на кухне под шум чайника. Мама мягко спрашивает: «Я смотрю, ты не особо рвёшься в эти корпорации и гонки. Тебе правда спокойнее жить по-простому, как раньше?»';
      },
      choices: [
        {
          id: 'c_confirm_same',
          text: '«Знаешь, мам... Да. Мне не нужны миллионы и паника. Хочу просто спокойно жить как раньше.»',
          rel: 12,
          panic: -25,
          memory: { staySameChoices: '+1', staySamePathReady: true },
          reply: '«Честно? Я только рада, что ты не сходишь с ума от этой гонки. Если решишь остановиться здесь — в окне «Мама» теперь доступна твоя собственная концовка.»',
        },
        {
          id: 'c_still_try',
          text: '«Нет, я просто набираюсь сил. Всё-таки хочу дойти до вершины!»',
          rel: 6,
          xp: 45,
          reply: '«Тогда не сдавайся — но помни, что главное в жизни не только цифры на экране.»',
        },
      ],
    },
    {
      id: 'md_after_ban_reaction',
      title: 'После пермабана: реакция мамы зависит от ваших отношений',
      minChapter: 7,
      minLevel: 6,
      condition: (s) => s.stats.bans > 0 && s.chapter >= 7,
      getPrompt(s) {
        if (s.momRelation >= 45) {
          return 'Мама кладёт руку на плечо: «Не переживай из-за этой блокировки, сынок. Ты уже столькому научился! Выпей чаю, успокойся и строй свою систему умнее.»';
        }
        if (s.momRelation <= -26) {
          return 'Мама смотрит холодно: «Опять заблокировали? Сколько можно наступать на одни и те же грабли?! Больше ни копейки от меня не жди, выкручивайся сам!»';
        }
        return 'Мама вздыхает: «Ну вот опять проблемы с этими иностранными сервисами... Ты хоть в этот раз сделаешь выводы?»';
      },
      choices: [
        {
          id: 'c_ban_mature',
          text: '«Сделал выводы, мам. Больше никакой бездумной гонки — ставлю лимитер и работаю с головой.»',
          rel: 14,
          panic: -15,
          xp: 75,
          reply: '«Вот такие слова мне нравятся. Действуй аккуратно.»',
        },
        {
          id: 'c_ban_risk',
          text: '«Плевать на правила! Куплю десять левых аккаунтов и прорвусь силой!»',
          rel: -20,
          panic: 15,
          memory: { riskyDealsCount: '+1' },
          reply: '«Ты себя когда-нибудь до ручки доведёшь этими схемами...»',
        },
      ],
    },
    {
      id: 'md_lost_trust_edge',
      title: '💀 Точка невозврата: полная потеря доверия',
      minChapter: 5,
      minLevel: 4,
      condition: (s) => s.momRelation <= -66,
      getPrompt() {
        return 'Мама стоит в дверях с чемоданом вещей для поездки к тёте на пару недель: «Я устала от вранья, угроз и твоих авантюр. Разбирайся со своими серыми схемами и долгами сам. Я больше не смогу тебя прикрывать.»';
      },
      choices: [
        {
          id: 'c_accept_dark',
          text: '«Мне никто не нужен. Я сам всё вывезу любой ценой...» (усиливает риск полного краха)',
          rel: -15,
          panic: 25,
          memory: { riskyDealsCount: '+2', darkEdgeReached: true },
          reply: 'Дверь тихо закрывается. В комнате слышен только тревожный гул кулера и уведомления о жалобах клиентов...',
        },
        {
          id: 'c_plead_last',
          text: '«Стой, мам! Я правда всё испортил... Пожалуйста, дай последний шанс доказать, что я могу измениться.»',
          rel: 15,
          memory: { unlockedRedemptionChain: true },
          reply: '«Словам я больше не верю. Пройди цепочку «Возвращение доверия» — только тогда поговорим.»',
        },
      ],
    },
    {
      id: 'md_late_reflection',
      title: 'Финальный разговор: «Кем ты стал?»',
      minChapter: 8,
      minLevel: 8,
      condition: (s) => s.chapter >= 8,
      getPrompt(s) {
        if (s.momRelation >= 45 && s.upgrades.mom_mansion) {
          return 'Мама смотрит в окно нового дома на сад и улыбается: «Помнишь, как ты сидел с треснутым Ксяоми и обещал мне теплицу? Ты сдержал слово, сынок. Я так тобой горжусь.»';
        }
        if (s.momRelation >= 45) {
          return 'Мама улыбается: «Ты сильно вырос с тех пор, как начинал с нуля. И главное — остался добрым человеком.»';
        }
        return 'Мама смотрит на твой новый монитор с цифрами: «Денег у тебя теперь много... Только мы почти перестали разговаривать. Ты сам-то счастлив?»';
      },
      choices: [
        {
          id: 'c_warm_end',
          text: '«Всё это было не зря, мам. Спасибо, что верила в меня даже в самые безумные дни.»',
          rel: 18,
          panic: -20,
          xp: 120,
          memory: { finalHeartTalk: true },
          reply: '«Всегда рядом, сынок. Теперь ты точно готов подвести итог своей истории.»',
        },
        {
          id: 'c_cold_end',
          text: '«У меня сейчас агенты крутят тысячи долларов в минуту, мам. Потом поговорим.»',
          rel: -18,
          memory: { greedyCount: '+1', coldHeartFinal: true },
          reply: '«Потом... Всё у тебя теперь «потом».»',
        },
      ],
    },
  ];

  // ==================== STORY QUESTS (MOM & BRANCHING) ====================
  const STORY_QUESTS = [
    {
      id: 'sq_chores',
      title: '🧹 Помощь по дому (сюжетное задание)',
      desc: 'Мама просила навести порядок в комнате и помыть посуду. Можно сделать по-честному или схитрить.',
      condition: (s) => s.chapter >= 1 && !s.storyMemory.sqChoresDone,
      choices: [
        {
          label: 'Сделать честно (-22 энергии → +20 отношений, +60 XP)',
          reqEnergy: 22,
          apply(s, helpers) {
            s.energy = Math.max(0, s.energy - 22);
            helpers.changeMomRelation(20);
            s.storyMemory.sqChoresDone = true;
            s.storyMemory.momPromisesKept = (s.storyMemory.momPromisesKept || 0) + 1;
            s.storyMemory.choresResolved = true;
            helpers.addXp(60);
            helpers.toast('💚 Мама в восторге от чистоты! (+20 отношений, +60 XP)', 'ok');
          },
        },
        {
          label: 'Запихнуть всё в шкаф и соврать (-5 энергии → +5 ЧСВ, риск разоблачения)',
          apply(s, helpers) {
            s.energy = Math.max(0, s.energy - 5);
            s.ego = Math.min(100, s.ego + 5);
            s.storyMemory.sqChoresDone = true;
            s.storyMemory.momLiedCount = (s.storyMemory.momLiedCount || 0) + 1;
            s.storyMemory.choresResolved = true;
            helpers.changeMomRelation(-14);
            helpers.toast('😬 Дверца шкафа открылась при маме... (-14 отношений)', 'warn');
          },
        },
      ],
    },
    {
      id: 'sq_flower_shop',
      title: '🌸 Сайт для цветочной лавки тёти Гали',
      desc: 'Семейный проект по рекомендации мамы. Как ты поступишь с оплатой?',
      condition: (s) => !!s.storyMemory.unlockedFlowerQuest && !s.storyMemory.sqFlowerDone,
      choices: [
        {
          label: 'Сделать с душой по-семейному (-25 энергии → +25 отношений, +130 XP, +$20)',
          reqEnergy: 25,
          apply(s, helpers) {
            s.energy = Math.max(0, s.energy - 25);
            helpers.changeMomRelation(25);
            s.storyMemory.sqFlowerDone = true;
            s.storyMemory.helpedFamily = true;
            s.portfolio += 1;
            s.stats.ordersDone += 1;
            helpers.addMoneyUsd(20);
            helpers.addXp(130);
            helpers.toast('🌸 Тётя Галя и мама счастливы! (+25 отношений, +130 XP)', 'ok');
          },
        },
        {
          label: 'Выставить тёте Гале ценник «как для корпорации» (+$95, -20 отношений)',
          apply(s, helpers) {
            helpers.changeMomRelation(-20);
            s.storyMemory.sqFlowerDone = true;
            s.storyMemory.greedyCount = (s.storyMemory.greedyCount || 0) + 1;
            s.portfolio += 1;
            s.stats.ordersDone += 1;
            helpers.addMoneyUsd(95);
            helpers.addXp(65);
            helpers.toast('💸 Заработал $95, но маме было очень стыдно перед подругой (-20 отношений).', 'warn');
          },
        },
      ],
    },
    {
      id: 'sq_redemption_1',
      title: '🤝 Возвращение доверия (Этап 1/3): Вернуть маме долг',
      desc: 'Верни маме 2 000 ₽ ($20) за старую подписку, чтобы показать серьёзность намерений.',
      condition: (s) =>
        (!!s.storyMemory.unlockedRedemptionChain || s.momRelation <= -20) &&
        (s.storyMemory.redemptionStage || 0) === 0 &&
        s.chapter >= 5,
      choices: [
        {
          label: 'Перевести маме $20 с извинениями (+22 отношений, +70 XP)',
          costUsd: 20,
          apply(s, helpers) {
            s.usd -= 20;
            helpers.changeMomRelation(22);
            s.storyMemory.redemptionStage = 1;
            helpers.addXp(70);
            helpers.toast('🤝 Первый шаг сделан! Мама приняла деньги и чуть смягчилась (+22 отношений).', 'ok');
          },
        },
      ],
    },
    {
      id: 'sq_redemption_2',
      title: '🤝 Возвращение доверия (Этап 2/3): Честный труд без обмана',
      desc: 'Покажи маме, что ты умеешь работать чисто: нужно минимум 3 выполненных заказа и стресс ниже 60%.',
      condition: (s) => (s.storyMemory.redemptionStage || 0) === 1,
      choices: [
        {
          label: 'Показать чистое портфолио (нужно 3+ заказа, стресс ≤ 60% → +24 отношений)',
          customCheck: (s) => (s.stats.ordersDone >= 3 && s.panic <= 60 ? null : 'Нужно 3+ заказа и стресс ≤ 60%'),
          apply(s, helpers) {
            helpers.changeMomRelation(24);
            s.storyMemory.redemptionStage = 2;
            helpers.addXp(100);
            helpers.toast('✨ Мама внимательно посмотрела твои работы: «Вижу, стараешься!» (+24 отношений)', 'ok');
          },
        },
      ],
    },
    {
      id: 'sq_redemption_3',
      title: '🤝 Возвращение доверия (Этап 3/3): Большой семейный ужин',
      desc: 'Купи торт и продукты ($35) и проведи вечер с мамой без телефона и ноутбука.',
      condition: (s) => (s.storyMemory.redemptionStage || 0) === 2,
      choices: [
        {
          label: 'Устроить семейный ужин (-$35 → +30 отношений, +150 XP, +1 Чилл)',
          costUsd: 35,
          apply(s, helpers) {
            s.usd -= 35;
            helpers.changeMomRelation(30);
            s.storyMemory.redemptionStage = 3;
            s.storyMemory.helpedFamily = true;
            s.panic = 0;
            helpers.addChillCharges(1);
            helpers.addXp(150);
            helpers.toast('💚 Конфликт полностью исчерпан! Доверие восстановлено (+30 отношений, +1 Чилл)!', 'ach');
          },
        },
      ],
    },
    {
      id: 'sq_stay_same_quest',
      title: '🛋️ Спокойный выбор: Починить старый стул и никуда не гнаться',
      desc: 'Не обязательно становиться корпоративным магнатом. Можно просто наладить уютный быт и остаться собой.',
      condition: (s) =>
        (s.storyMemory.staySameChoices || 0) >= 1 &&
        !s.storyMemory.staySamePathReady &&
        s.chapter >= 2,
      choices: [
        {
          label: 'Выбрать спокойный ритм без гонки (+15 энергии, -20 стресса, +шаг к Концовке №1)',
          apply(s, helpers) {
            s.energy = Math.min(s.maxEnergy, s.energy + 15);
            s.panic = Math.max(0, s.panic - 20);
            s.storyMemory.staySameChoices = (s.storyMemory.staySameChoices || 0) + 1;
            if (s.storyMemory.staySameChoices >= 3) {
              s.storyMemory.staySamePathReady = true;
              helpers.toast('🛋️ Ты принял себя таким, какой есть! Теперь можешь завершить путь в окне «Мама» (Концовка №1).', 'ok');
            } else {
              helpers.toast('🛋️ Ты решил не спешить и сохранить привычный уклад.', 'ok');
            }
            helpers.addXp(45);
          },
        },
      ],
    },
    {
      id: 'sq_secret_flashdrive',
      title: '💾 ??? Старая флешка из ящика мамы',
      desc: 'Мама случайно достала ту самую старую флешку, с которой ты когда-то спасал Windows. На ней лежит скрытый файл с пометкой «Открой, когда будешь готов»...',
      // Hidden unlock condition (not shown to player in advance!)
      condition: (s) =>
        !s.storyMemory.secretFlashUnlocked &&
        s.momRelation >= 60 &&
        (s.storyMemory.momLiedCount || 0) === 0 &&
        (!!s.storyMemory.helpedFamily || !!s.storyMemory.helpedNewbieEver) &&
        s.level >= 6,
      choices: [
        {
          label: 'Открыть скрытый архив с мамой (Секретное событие ✨)',
          apply(s, helpers) {
            s.storyMemory.secretFlashUnlocked = true;
            helpers.changeMomRelation(20);
            helpers.addXp(200);
            helpers.toast('🌟 Ты нашёл письмо мамы и исходник первого проекта! Что-то особенное открылось...', 'ach');
          },
        },
      ],
    },
  ];

  // ==================== 5 PRINCIPALLY DIFFERENT ENDINGS ====================
  const ENDINGS = {
    end_stay_same: {
      id: 'end_stay_same',
      number: 1,
      icon: '🛋️',
      badge: 'КОНЦОВКА №1 • ОСТАТЬСЯ СОБОЙ',
      title: 'Тот самый парень с Xiaomi',
      accent: '#38bdf8',
      canContinue: true,
      summary:
        'Ты закрыл вкладки с обещаниями лёгких миллионов и перестал сравнивать себя с чужими картинками из ТикТока. Ты остался таким же, каким был в начале: тот же старый компьютер, тот же треснутый Xiaomi, любимая газява на столе и пара спокойных подработок, которых хватает на жизнь.',
      consequences: [
        'Ты не стал миллионером и не собрал корпорацию из ИИ-агентов.',
        'Но ты избежал выгорания, пермабанов, бесконечной гонки и потери рассудка.',
        'Мама улыбается, наливая тебе чай: «Ну и слава богу, сынок. Главное — что тебе спокойно».',
        'Это не победа и не поражение — это честный выбор остаться собой.',
      ],
    },
    end_total_collapse: {
      id: 'end_total_collapse',
      number: 2,
      icon: '💔',
      badge: 'КОНЦОВКА №2 • ПОЛНАЯ ПОТЕРЯ ВСЕГО',
      title: 'День, когда всё рухнуло',
      accent: '#ff3b5c',
      canContinue: false,
      isCollapse: true,
      summary:
        'Цепочка вранья, серых сделок, конфликтов и игнорирования предупреждений догнала тебя в один вечер. Платёжные шлюзы заблокировали счета за жалобы клиентов, ИИ-аккаунты улетели в пермабан, команда разбежалась, а дома — полная тишина: доверие мамы окончательно разрушено.',
      consequences: [
        'Потерян накопленный игровой капитал, агенты и репутация на бирже.',
        'Отношения с мамой разрушены — семейные ветки и поддержка закрыты.',
        'Ты остался в пустой комнате перед мигающим курсором — с тяжёлым, но честным уроком.',
        'Ты можешь начать сюжетный этап «Новая жизнь с нуля» (сохраняя ачивки и память) или вернуться в главное меню.',
      ],
    },
    end_positive_growth: {
      id: 'end_positive_growth',
      number: 3,
      icon: '👑',
      badge: 'КОНЦОВКА №3 • ПОЛОЖИТЕЛЬНОЕ РАЗВИТИЕ',
      title: 'Настоящий прорыв',
      accent: '#00f59b',
      canContinue: true,
      summary:
        'Ты прошёл весь безумный путь от треснутого Xiaomi за 15 000 ₽, неработающего DeepSeek, трояна и дефферов до собственной цифровой империи — и при этом по-настоящему вырос как человек. Ты не предал близких, держал слово и помог семье.',
      consequences: [
        'Твоя компания, команда и армия ИИ-агентов стабильно работают по всему миру.',
        'Отношения с мамой стали по-настоящему тёплыми и крепкими — она гордится тобой.',
        'Обещание про дом и теплицу исполнено, а старые ошибки остались лишь смешными историями за ужином.',
        'Впереди — свобода, уважение и бесконечные возможности!',
      ],
    },
    end_ambiguous: {
      id: 'end_ambiguous',
      number: 4,
      icon: '🌆',
      badge: 'КОНЦОВКА №4 • НЕОДНОЗНАЧНЫЙ ИСХОД',
      title: 'Золотая клетка',
      accent: '#fbbf24',
      canContinue: true,
      summary:
        'На счету — заветный миллион долларов, на мониторах бегут графики ИИ-агентов, за окном огни большого города. Ты доказал всему интернету, что смог. Но в огромной квартире непривычно тихо: телефон полон заказчиков, а сообщения от мамы давно стали короткими и формальными.',
      consequences: [
        'Ты добился финансового успеха и статуса, о котором мечтал с первого тиктока.',
        'Но в погоне за цифрами и выгодой многое важное осталось недосказанным и незавершённым.',
        'Деньги решили старые проблемы, но не ответили на вопрос: чего ты на самом деле хотел?',
        'Можешь продолжить играть — возможно, ещё не поздно всё наладить...',
      ],
    },
    end_secret_legend: {
      id: 'end_secret_legend',
      number: 5,
      icon: '🌟',
      badge: 'КОНЦОВКА №5 • СКРЫТАЯ КОНЦОВКА',
      title: 'Секрет старой флешки: Легенда VibeOS',
      accent: '#a855f7',
      canContinue: true,
      summary:
        'На старой флешке, которую мама хранила с самой твоей первой переустановки Windows, оказалось её письмо и твой самый первый наивный проект. Тот самый новичок, которому ты когда-то помог просто так, и благодарные друзья семьи объединились с тобой — и вместе вы создали культовую открытую платформу VibeOS, изменившую жизнь тысячам таких же ребят.',
      consequences: [
        'Ты прошёл путь абсолютно честно — без единого обмана мамы и с открытым сердцем.',
        'Твой первый смешной «Котики Шоп» стал легендарной пасхалкой, которую знают миллионы разработчиков.',
        'У тебя есть и крепкая любящая семья, и сильное сообщество, и финансовая свобода.',
        'Открыта редчайшая Скрытая концовка симулятора!',
      ],
    },
  };

  function getCollapseScore(s) {
    let score = 0;
    if (s.momRelation <= -66) score += 2;
    if (s.momRelation <= -85) score += 1;
    score += Math.min(2, s.storyMemory.riskyDealsCount || 0);
    score += Math.min(2, Math.floor((s.storyMemory.momLiedCount || 0) / 2));
    if (s.storyMemory.darkEdgeReached) score += 2;
    if ((s.storyMemory.dirtyDeliveries || 0) >= 2) score += 1;
    return score;
  }

  function isCollapseTriggered(s) {
    return (
      !s.storyMemory.collapseEndingSeen &&
      s.chapter >= 5 &&
      s.momRelation <= -66 &&
      getCollapseScore(s) >= 5
    );
  }

  function resolveMillionaireEndingId(s) {
    if (s.storyMemory.secretFlashUnlocked && s.momRelation >= 65 && (s.storyMemory.momLiedCount || 0) === 0) {
      return 'end_secret_legend';
    }
    if (s.momRelation >= 45 && (s.upgrades.mom_mansion || s.storyMemory.helpedFamily || s.storyMemory.finalHeartTalk)) {
      return 'end_positive_growth';
    }
    return 'end_ambiguous';
  }

  function getAvailableDialogs(s) {
    return MOM_DIALOGS.filter((d) => {
      if (s.momDialogsDone && s.momDialogsDone[d.id]) return false;
      if (s.chapter < d.minChapter || s.level < d.minLevel) return false;
      return d.condition(s);
    });
  }

  function getAvailableStoryQuests(s) {
    return STORY_QUESTS.filter((q) => q.condition(s));
  }

  // ==================== RENDER "👩 МАМА" APP ====================
  function renderMomApp(api) {
    const s = api.state;
    const tier = getRelationTier(s.momRelation);
    const barPct = Math.max(0, Math.min(100, Math.round(((s.momRelation + 100) / 200) * 100)));
    const dialogs = getAvailableDialogs(s);
    const quests = getAvailableStoryQuests(s);
    const activeDialog = s.activeMomDialogId
      ? MOM_DIALOGS.find((d) => d.id === s.activeMomDialogId)
      : null;

    const mealReady = (s.momMealCooldownSec || 0) <= 0;
    const canMeal = tier.id === 'good' && mealReady;
    const canStaySameEnd = !!s.storyMemory.staySamePathReady && !s.storyMemory.staySameEndingTriggered;
    const canSecretEnd = !!s.storyMemory.secretFlashUnlocked && api.getTotalAgents() >= 1 && s.momRelation >= 65;

    let html = `
      <div class="scene-header">
        <div>
          <div class="scene-title">👩 Мама — Дом и Отношения</div>
          <div class="scene-subtitle">Твои слова и поступки запоминаются и определяют финал истории</div>
        </div>
        <span class="scene-badge" style="color:${tier.color}; border-color:${tier.color}66;">
          ${tier.icon} ${esc(tier.label)}
        </span>
      </div>

      <div class="mom-box" style="margin-bottom:14px;">
        <div class="bar-head">
          <span>${tier.icon} Состояние отношений: <strong style="color:${tier.color}">${esc(tier.label)}</strong></span>
          <span style="font-family:'JetBrains Mono', monospace;">${s.momRelation > 0 ? '+' : ''}${s.momRelation} / 100</span>
        </div>
        <div class="mini-bar" style="height:10px; margin-bottom:8px;">
          <div class="mini-bar-fill" style="width:${barPct}%; background:linear-gradient(90deg, #ff3b5c, #fbbf24 50%, #00f59b);"></div>
        </div>
        <div style="font-size:12px; color:#cbd5e1; line-height:1.45;">${esc(tier.effectText)}</div>

        ${tier.id === 'good' ? `
          <div style="margin-top:10px;">
            <button class="btn btn-primary" style="padding:8px 14px; font-size:12.5px;" data-action="mom-home-meal" ${!canMeal ? 'disabled' : ''}>
              ${canMeal ? '🍲 Домашний обед от мамы (+35 энергии, -20 стресса)' : `🍲 Обед будет готов через ${Math.ceil(s.momMealCooldownSec)}с`}
            </button>
          </div>
        ` : ''}
      </div>
    `;

    // Active dialog reply banner
    if (s.lastMomReply) {
      html += `
        <div class="story-box gold" style="margin-bottom:14px;">
          💬 <strong>Мама:</strong> ${esc(s.lastMomReply)}
        </div>
      `;
    }

    // Active conversation
    if (activeDialog) {
      html += `
        <div class="ai-window" style="margin-bottom:16px; border-color:rgba(251,146,60,0.55);">
          <div class="ai-topbar">
            <span>🗣️ ${esc(activeDialog.title)}</span>
            <button class="btn btn-ghost" style="padding:4px 9px; font-size:11px;" data-action="mom-close-dialog">Назад</button>
          </div>
          <div style="padding:14px;">
            <div style="font-size:13.5px; line-height:1.55; margin-bottom:12px;">
              ${esc(activeDialog.getPrompt(s))}
            </div>
            <div class="choice-list">
              ${activeDialog.choices
                .map((c, idx) => {
                  const cantAfford = c.costUsd && s.usd < c.costUsd;
                  return `
                    <button class="choice-btn" data-action="mom-dialog-choice" data-dialog="${activeDialog.id}" data-idx="${idx}" ${cantAfford ? 'disabled' : ''}>
                      🗣️ ${esc(c.text)} ${cantAfford ? `(Нужно $${c.costUsd})` : ''}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    // Special Ending Triggers (Stay Same / Secret)
    if (canStaySameEnd) {
      html += `
        <div class="story-box" style="border-color:#38bdf866; background:rgba(56,189,248,0.1); margin-bottom:14px;">
          <strong>🛋️ Выбор судьбы: Остаться собой</strong><br/>
          <span style="font-size:12.5px; color:#cbd5e1;">Ты осознанно выбрал спокойный путь без гонки за миллионами. Можешь подвести итог истории прямо сейчас (и потом продолжить или перепройти).</span>
          <div style="margin-top:10px;">
            <button class="btn btn-cyan" data-action="trigger-ending" data-ending="end_stay_same">
              🛋️ Завершить путь: Остаться таким, каким был (Концовка №1)
            </button>
          </div>
        </div>
      `;
    }

    if (canSecretEnd) {
      html += `
        <div class="story-box" style="border-color:#a855f788; background:rgba(168,85,247,0.14); margin-bottom:14px;">
          <strong>🌟 Открыта тайная развязка: Архив старой флешки готов!</strong><br/>
          <span style="font-size:12.5px; color:#e9d5ff;">Все кусочки истории сложились воедино. Пора узнать секретный финал VibeOS!</span>
          <div style="margin-top:10px;">
            <button class="btn btn-gold" data-action="trigger-ending" data-ending="end_secret_legend">
              🌟 Открыть Скрытую Концовку
            </button>
          </div>
        </div>
      `;
    }

    // Available Dialogs List
    html += `<h3 style="font-size:13.5px; color:#fb923c; margin-bottom:8px;">💬 Доступные разговоры (${dialogs.length})</h3>`;
    if (dialogs.length === 0) {
      html += `<div class="story-box" style="color:#9aa8c7; font-size:12.5px;">Сейчас мама занята своими делами. Новые разговоры появятся по мере развития сюжета, уровней и твоих решений!</div>`;
    } else {
      html += `<div class="cards-grid" style="margin-bottom:14px;">`;
      dialogs.forEach((d) => {
        html += `
          <div class="item-card">
            <div>
              <div class="item-title">🗣️ ${esc(d.title)}</div>
              <div class="item-desc" style="margin-top:4px;">Новый сюжетный разговор — влияет на отношения и финал.</div>
            </div>
            <button class="btn btn-cyan" data-action="mom-open-dialog" data-dialog="${d.id}">
              Поговорить
            </button>
          </div>
        `;
      });
      html += `</div>`;
    }

    // Story Quests linked to Mom & Relations
    html += `<h3 style="font-size:13.5px; color:#00f59b; margin-bottom:8px;">❤️ Сюжетные и семейные задания (${quests.length})</h3>`;
    if (quests.length === 0) {
      html += `<div class="story-box" style="color:#9aa8c7; font-size:12.5px;">Новые сюжетные задания откроются после разговоров с мамой и важных событий.</div>`;
    } else {
      html += `<div class="cards-grid" style="margin-bottom:14px;">`;
      quests.forEach((q) => {
        html += `
          <div class="item-card enterprise">
            <div>
              <div class="item-title">${esc(q.title)}</div>
              <div class="item-desc" style="margin-top:5px;">${esc(q.desc)}</div>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
              ${q.choices
                .map((ch, idx) => {
                  let lockText = null;
                  if (ch.costUsd && s.usd < ch.costUsd) lockText = `Нужно $${ch.costUsd}`;
                  else if (ch.reqEnergy && s.energy < ch.reqEnergy) lockText = `Нужно ${ch.reqEnergy}% энергии`;
                  else if (ch.customCheck) lockText = ch.customCheck(s);
                  return `
                    <button class="btn ${idx === 0 ? 'btn-primary' : 'btn-ghost'}" style="font-size:12px; padding:8px 10px;"
                      data-action="mom-story-quest" data-quest="${q.id}" data-idx="${idx}" ${lockText ? 'disabled' : ''}>
                      ${lockText ? `🔒 ${esc(lockText)}` : esc(ch.label)}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      });
      html += `</div>`;
    }

    // Memory summary (subtle journal of what Mom remembers)
    const memories = [];
    if (s.storyMemory.momPromisesKept) memories.push(`✅ Сдержано обещаний: ${s.storyMemory.momPromisesKept}`);
    if (s.storyMemory.momPromisesBroken) memories.push(`❌ Нарушено обещаний: ${s.storyMemory.momPromisesBroken}`);
    if (s.storyMemory.momLiedCount) memories.push(`🤥 Поймана на лжи: ${s.storyMemory.momLiedCount}`);
    if (s.storyMemory.helpedFamily) memories.push('❤️ Помог семье');
    if (s.storyMemory.riskyDealsCount) memories.push(`⚠️ Рискованных схем: ${s.storyMemory.riskyDealsCount}`);
    if (s.storyMemory.staySameChoices) memories.push(`🛋️ Выборов «остаться собой»: ${s.storyMemory.staySameChoices}`);

    if (memories.length > 0) {
      html += `
        <div class="story-box" style="margin-bottom:0; font-size:12px; color:#9aa8c7;">
          <strong style="color:#e2e8f0;">🧠 Память отношений:</strong> ${memories.join(' • ')}
        </div>
      `;
    }

    return html;
  }

  return {
    RELATION_TIERS,
    MOM_DIALOGS,
    STORY_QUESTS,
    ENDINGS,
    getRelationTier,
    getCollapseScore,
    isCollapseTriggered,
    resolveMillionaireEndingId,
    getAvailableDialogs,
    getAvailableStoryQuests,
    renderMomApp,
  };
})();
