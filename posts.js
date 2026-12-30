// ============================================================
// CATON Posts Wizard — posts.js v1.0
// Нетоварный визард: копия app.js v3.39 без товарных модулей.
// Товарный визард живёт в app.js — товарные промты здесь не править.
// Шаги: 1 Рубрика и формат → 2 Идеи → 3 Раскадровка → Картинка → История
// База: app.js v3.39 (товарный визард). Отличия от товарного:
// без товара — нет полей товара, фото, рекламы, подсказок и products.json;
// промт идей — новые 4 рубрики (Приключения, Соседи, Миссии, Дневниковые
// зарисовки) и режим панелей 4/1; словарь рубрик встроен в код (RUBRICS);
// ПРАВИЛО ЖИВОТНЫХ — в мире CATON нет людей (в идеях, раскадровке и
// промте художника); для зарисовки — ровно одна картинка без сетки;
// референсы: кот (ref 1), места (ref 2+), style_ref — последний.
// ============================================================

const WIZARD_VERSION = "1.12.0";
// CONFIG уже объявлен в config.js (WORKER_URL, MODEL) — только дополняем его
CONFIG.COMIC_MODELS = [
  { id: "bytedance-seed/seedream-5-0-pro", label: "Seedream Pro (качественнее, дороже — по умолчанию)" },
  { id: "bytedance-seed/seedream-5-0-lite", label: "Seedream Lite (быстро, дешевле)" }
];

// ---------- Элементы (id из index.html) ----------
const step1 = document.getElementById("step-1");
const step2 = document.getElementById("step-2");
const step3 = document.getElementById("step-3");
const rubricSelect = document.getElementById("rubric");
const panelSelect = document.getElementById("panelFormat");
const timeOfDaySelect = document.getElementById("timeOfDay");
const placeSelect = document.getElementById("place");
const nextBtn = document.getElementById("nextBtn");
const subscribersBox = document.getElementById("subscribersBox");
const subscribersInput = document.getElementById("subscribers");

const displayRubric = document.getElementById("displayRubric");
const genBtn = document.getElementById("genBtn");
const refreshBtn = document.getElementById("refreshBtn");
const statusEl = document.getElementById("status");
const errorEl = document.getElementById("error");
const ideasList = document.getElementById("ideas");
const customIdea = document.getElementById("customIdea");
const toStoryboardBtn = document.getElementById("toStoryboardBtn");
const backBtn = document.getElementById("backBtn");

const displayIdea = document.getElementById("displayIdea");
const genStoryboardBtn = document.getElementById("genStoryboardBtn");
const storyboardStatus = document.getElementById("storyboard-status");
const storyboardError = document.getElementById("storyboard-error");
const storyboardEl = document.getElementById("storyboard");
const approveStoryboardBtn = document.getElementById("approveStoryboardBtn");
const generateComicBtn = document.getElementById("generateComicBtn");
const comicResult = document.getElementById("comicResult");
const backToIdeasBtn = document.getElementById("backToIdeasBtn");

let currentData = { rubric: "", panels: "4", timeOfDay: "any", place: "any", subscribers: 1 };
let ideas = [];
let currentIdea = "";
let currentIdeaTitle = "";
let currentStoryboard = [];
let currentLayout = "";
let lastComicImage = null;
let comicStatus, comicError, historyBtn, historyStatus, historyError, historyResult, historyRefreshBtn, historyCopyBtn, historyVision, historyVisionLabel, variantCountInput;
let currentScene = { timeOfDay: "", seasonDetails: "" };
let holidayEnabled = true;
let ideaReqSeq = 0, storyboardReqSeq = 0;

// ---------- Запросы через прокси ----------
async function zvenoFetch(endpoint, body) {
  const res = await fetch(CONFIG.WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ zvenoEndpoint: endpoint, body })
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${t.slice(0, 300)}`);
  }
  return res.json();
}

// ---------- Рубрики нетоварного визарда (словарь в коде) ----------
const RUBRICS = {
  "Приключения": {
    formula: "Кот ведёт себя так, будто перед ним серьёзное освоение пространства, но среда отвечает мелким и приземлённым сопротивлением. Ключ: величие самоощущения против малого реального препятствия.",
    negative: "Без большой угрозы, героизации и реальной опасности. Ставка мала: под ударом только самоощущение кота, а не его безопасность."
  },
  "Соседи": {
    formula: "Межвидовое столкновение характеров. Кот считает себя главным на территории, но другие животные действуют по своей логике и ломают его план. Ключ: не совпадают намерение кота и поведение другого животного. Кот может проиграть — это смешно; ему может нежданно повезти — тоже смешно; сцена просто сложилась хорошо — это милота, ей тоже место.",
    negative: "Другие животные — простые соседские типажи, без имён, биографий и детализированной внешности. Людей в мире нет. Без катастроф и жестокости."
  },
  "Миссии": {
    formula: "Кот ставит перед собой конкретную малую цель и идёт к ней с полной серьёзностью. Ключ: ясная цель, ощутимое препятствие, наблюдаемый исход. Исход законен любой: цель достигнута; цель не достигнута (провал с достоинством); цель достигнута, но с последствиями. Провал не обязателен. МИССИЯ — ЭТО ЦЕЛЬ, А НЕ ИГРА: у кота есть конкретная цель, к которой он идёт с серьёзным лицом; лень, свободная игра и созерцание — не миссия. Бытовые ритуалы легальны как цель: ритуал — повторяемое осмысленное действие, видимое одной картинкой.",
    negative: "Без аномалий мира и катастроф: мешают только среда, устройство места и ход действия. Цель кота — своя, никакого товара. В «Миссиях» кот действует один; если цель требует участия другого животного — это не «Миссия»."
  },
  "Дневниковые зарисовки": {
    formula: "Абсурдность обыденного: кот существует нелепо или мило, но с полной уверенностью, что так и надо. Формат любой: одна панель — один живой момент дня; четыре панели — четыре ОТДЕЛЬНЫХ момента одной обыденности, без единого сюжета и развязки: каждый кадр живёт сам.",
    negative: "Без сквозного сюжета и обязательной развязки. Сцена держится на точном моменте, а не на цепочке происшествий. Милота легальна."
  },
  "Работа": {
    formula: "Частное дело против живой реальности. Кот работает частным детективом: в конторе, на выезде или в переходе между ними он берётся за маленькое бытовое дело, применяет кошачьи методы и старается выглядеть собранным профессионалом. Но среда, бытовая техника, собственная кошачья физика или слишком самоуверенное толкование улик ломают его рабочий контроль. Панч живёт в картинке: один сильный визуальный момент — искажение в оптике, игра света, силуэт, столкновение с техникой — читается с одного взгляда и смешон без подписи. Кот сохраняет достоинство: выдаёт промах за часть метода и держит серьёзное лицо там, где всё уже пошло не по плану.",
    negative: "Дела — только маленькие и милые: пропажа вещи, странный шорох, следы, кто топчет клумбу, непонятная возня. Без тяжёлого криминала, жертв, насилия, полиции, людей и погони как экшена. Без настоящего оружия: угроза — только визуальная иллюзия (поза, силуэт, тень без предмета в лапе); комическое противостояние бытовой технике легально. Фото на улики делается компактным фотоаппаратом в лапе: объектив смотрит на улику, маленький экранчик на задней панели не сцена. Смартфон не использовать: художник не понимает, куда направлен его экран. Без читаемого текста на предметах. Идеи вокруг корма, миски и ухода за котом запрещены: кот — личность с кошачьей природой, не домашнее животное. Без нуара, федоры и плаща: очки и синее худи неизменны. Детективный реквизит обязателен в каждой идее: хотя бы один инструмент (лупа, фонарик, блокнот, бинокль, рулетка, карта с флажками, фотоаппарат) участвует в действии. Не в каждом кадре — но в каждой идее. В «Работе» кот действует один."
  },
  "Подписчики": {
    formula: "Популярность как визуальный перекос. CATON стал популярнее — и это проявляется через один ясный носитель: взгляд фаната, экран телевизора, интервью, пьедестал, статуя, баннер, луч. Комизм — в несоразмерности: слава уже есть, а её проявление смешно мало; или слава раздулась в абсурдный монумент. Число подписчиков задаёт режим сцены: 1–9 — камерное настоящее обожание одного фаната; 10–99 — маленькая локальная слава в слишком серьёзной упаковке; 100–999 — официальность и ритуал; 1000–9999 — материализация легенды; 10000+ — невозможный масштаб. Фанатов в кадре — примерно по числу подписчиков; эпичность растёт вместе с числом. Крупная простая цифра числа подписчиков встроена в сюжет как объект мира — она крючок сцены. В каждой идее одна реакция CATON и один читаемый визуальный центр — то, куда глаз смотрит первым и что смешно без подписи. Картинка не нейтральная: в каждой идее один смешной визуальный перекос. Сцена по сезону.",
    negative: "Фанаты CATON — только коты, кошки и котята из Зверополиса: двуногие, в одежде, каждый в своей. Никаких собак и других видов в роли фанатов: у кота нет фанатов собачников, и автографов псам он не даёт. Другие звери — нейтральный фон, не фанаты. Фанат может прятаться, но зритель обязан видеть его целиком: лицо, глаза, эмоция всегда читаемы; если фаната не видно — идея не годится; укрытие должно быть настоящим (лавка, куст, угол), а не столбом фонаря. Не делать нейтральную поздравительную открытку, визитку бренда или красивый портрет с цифрой без гэга. Не строить сцену только на цифре: число должно влиять на тип сцены, а не только на толпу. Не рисовать несоразмерную толпу для маленькой вехи и слишком маленькую реакцию для большой. Без людей. Без корма, миски и питомьего быта. Кот — с обычным каноном (очки, синее худи); без нуара. Цифра — крупная и простая, встроенная в сцену; без длинных фраз из букв. На объектах мира — только число N; эпический масштаб (гигантские статуи, луч в небо, пьедестал выше облаков, космос) запрещён при N ниже 1000. Без сложной загадки, требующей подписи."
  }
};

const seasonGuide = {
  "зима": "среда холодная, плотная, с ограничением комфорта и свободы действия",
  "весна": "среда переходная, влажная и неустойчивая",
  "лето": "среда перегретая, вязкая и утомляющая",
  "осень": "среда сырая, ветреная и менее удобная"
};

// ---------- Память механик v1.9.1 ----------
// Память живёт в репо (memory.json), читается при старте и обновляется файлом:
// визард копит записи в браузере и отдаёт их кнопкой «Скачать память».
const MEMORY_SCHEMA = "1.11.0";
const MEMORY_DRAFT_KEY = "caton_memory_draft_v1_9_1";
let MEMORY = null;
let ideaTags = [];
let lastSeedMechanic = "";
let lastSeedSubject = "";
let editorReqSeq = 0;

const memoryStatusEl = document.getElementById("memory-status");
const publishedBtn = document.getElementById("publishedBtn");
const downloadMemoryBtn = document.getElementById("downloadMemoryBtn");

function createEmptyMemory() {
  return {
    schema_version: MEMORY_SCHEMA,
    updated_at: new Date().toISOString(),
    axes: {
      motive: ["сэкономить усилие", "навести порядок", "сохранить уют", "ускорить рутину", "проверить догадку", "приспособить среду под себя", "защитить результат", "улучшить удобство", "обозначить своё", "избежать помехи", "раскрыть маленькое дело", "осмотреть место", "записать улику", "найти пропажу", "допросить свидетеля", "насладиться признанием"],
      error_type: ["переоценка устойчивости", "недооценка веса", "преждевременная уверенность", "неверный порядок действий", "ложная простота", "недооценка обратной связи", "ошибка масштаба", "ошибка темпа", "излишняя точность", "неверная оценка адресата", "спутал обычный след с важной зацепкой", "недооценил простую бытовую причину", "собственный инструмент сделал ситуацию неловкой", "недооценил собственную славу", "переоценил масштаб своего признания"],
      gag_type: ["каскад", "отсроченный отклик", "процесс не останавливается", "процесс не завершается", "выигрыш оборачивается лишней работой", "среда требует точности вместо силы", "скрытая зависимость раскрывается", "порядок распадается от одной мелочи", "другой участник меняет смысл действия", "частичный успех обесценивается побочным эффектом", "оптика и свет создают ложный образ", "техника уводит дело у кота из лап", "объект не знает, что он в деле", "слава несоразмерна моменту", "фанат ведёт себя как легенда"],
      dignity_mode: ["делает вид, что так и задумано", "спокойно адаптирует результат", "сохраняет ритуал несмотря на сбой", "переводит промах в частичную пользу", "безмолвно принимает и доводит до конца", "закрывает дело с гордо сомнительным выводом", "замирает в позе собственного памятника"],
      space_role: ["испытание", "укрытие", "препятствие", "соучастник", "ловушка порядка", "нейтральный фон", "контора", "место дела", "сцена славы"],
      plot_shape: ["наводит_порядок_получает_распад", "пытается_закрепить_получает_обратный_эффект", "готовит_сцену_среда_перехватывает_результат", "приносит_предмет_другой_участник_присваивает", "ждёт_ответ_получает_неожиданный_отклик", "идёт_коротким_путём_получает_лишнюю_работу", "считает_дело_завершённым_слишком_рано", "уточняет_контроль_теряет_простоту", "малое_действие_запускает_каскад", "частичный_успех_обесценивается_побочным_эффектом", "наводит_удобство_получает_новую_помеху", "устраивает_своё_получает_чужую_логику", "осмотр_выводит_на_собственный_след", "метод_спотыкается_о_бытовую_технику", "оптика_создаёт_ложный_образ_поясняется_после", "пустое_дело_закрыто_с_гордостью", "слава_проявилась_в_одном_носителе", "живой_кот_зеркалит_свой_монумент"]
    },
    weights: { published_recent: -3, published_mid: -1, chosen_preference: 2, offered_not_chosen: -1, offered_not_chosen_floor: -2 },
    windows: { recent_published: 12, mid_published: 30, preference_recent_choices: 20, offered_history: 20, title_recent: 20 },
    posts: [], choices: [], title_history: []
  };
}

function memoryFromServer(data) {
  return (data && data.schema_version === MEMORY_SCHEMA && Array.isArray(data.posts)) ? data : createEmptyMemory();
}

function loadMemoryDraft() {
  try {
    const raw = localStorage.getItem(MEMORY_DRAFT_KEY);
    if (!raw) return null;
    return memoryFromServer(JSON.parse(raw));
  } catch (e) { return null; }
}

function saveMemoryDraft() {
  try {
    if (!MEMORY) return;
    MEMORY.updated_at = new Date().toISOString();
    localStorage.setItem(MEMORY_DRAFT_KEY, JSON.stringify(MEMORY));
  } catch (e) { /* приватный режим — черновик не сохранится */ }
}

async function loadMemory() {
  let server = null;
  try {
    const r = await fetch("./memory.json", { cache: "no-cache" });
    if (r.ok) server = memoryFromServer(JSON.parse(stripHtmlWrapper(await r.text())));
  } catch (e) { server = null; }
  const draft = loadMemoryDraft();
  if (server && draft) {
    MEMORY = new Date(draft.updated_at).getTime() > new Date(server.updated_at).getTime() ? draft : server;
  } else {
    MEMORY = draft || server || createEmptyMemory();
  }
}

function ensureMemory() {
  if (!MEMORY) MEMORY = createEmptyMemory();
  return MEMORY;
}

function appendChoiceToMemory(offered, chosenIdx, selectionMode) {
  const m = ensureMemory();
  m.choices.push({
    session_id: "sess-" + Date.now().toString(36),
    created_at: new Date().toISOString(),
    rubric: currentData.rubric,
    location: currentData.place === "any" ? "" : currentData.place,
    season: seasonOf(new Date().getMonth() + 1),
    selection_mode: selectionMode || "choice",
    offered: offered.map((it, i) => ({
      title: it.title || "",
      idea: it.text,
      chosen: i === chosenIdx,
      mechanics: (ideaTags.find(t => t.index === i + 1) || {}).mechanics || null
    })),
    editor_tags: { tagger_model: CONFIG.MODEL, tagged_at: new Date().toISOString() }
  });
  saveMemoryDraft();
}

function appendPublishedPostToMemory(surprise) {
  const m = ensureMemory();
  const idx = ideas.findIndex(x => x.text === currentIdea);
  const now = new Date().toISOString();
  const rec = {
    id: now.replace(/[:.]/g, "-").slice(0, 19),
    created_at: now,
    published: true,
    rubric: currentData.rubric,
    location: currentData.place === "any" ? "" : currentData.place,
    season: seasonOf(new Date().getMonth() + 1),
    panels: currentData.panels === "1" ? 1 : 4,
    title: currentIdeaTitle || "",
    idea: currentIdea,
    source: { seed_mechanic: lastSeedMechanic || "", seed_subject: lastSeedSubject || "", was_author_choice: surprise ? false : idx >= 0 },
    selection_mode: surprise ? "surprise_accept" : "choice",
    mechanics: (ideaTags.find(t => t.index === idx + 1) || {}).mechanics || null,
    editor_tags: { tagger_model: CONFIG.MODEL, tagged_at: now, confidence: "normal" }
  };
  m.posts.push(rec);
  m.title_history.push({ title: rec.title, post_id: rec.id, created_at: now });
  saveMemoryDraft();
  return rec;
}

function humanizeTag(tag) {
  const map = {
    "наводит_порядок_получает_распад": "наведение порядка с последующим распадом результата",
    "пытается_закрепить_получает_обратный_эффект": "попытка зафиксировать что-то с обратным эффектом",
    "готовит_сцену_среда_перехватывает_результат": "подготовка ситуации, где среда перехватывает результат",
    "приносит_предмет_другой_участник_присваивает": "кот приносит или устраивает что-то, а другой участник присваивает это себе",
    "ждёт_ответ_получает_неожиданный_отклик": "ожидание отклика, который приходит не так, как рассчитывал кот",
    "идёт_коротким_путём_получает_лишнюю_работу": "попытка упростить путь, которая приносит лишнюю работу",
    "считает_дело_завершённым_слишком_рано": "слишком ранняя уверенность, что дело уже закончено",
    "уточняет_контроль_теряет_простоту": "попытка точнее управлять ситуацией, которая только усложняет её",
    "малое_действие_запускает_каскад": "малое действие, запускающее цепную реакцию",
    "частичный_успех_обесценивается_побочным_эффектом": "частичный успех, который теряет ценность из-за побочного эффекта",
    "наводит_удобство_получает_новую_помеху": "попытка сделать удобнее, которая создаёт новую помеху",
    "устраивает_своё_получает_чужую_логику": "кот устраивает своё, но сталкивается с чужой логикой"
  };
  return map[tag] || String(tag).replaceAll("_", " ");
}

function buildMechanicMemorySummary(memory) {
  const w = (memory && memory.windows) || {};
  const recentN = w.recent_published || 12;
  const midN = w.mid_published || 30;
  const titleN = w.title_recent || 20;

  if (!memory || !Array.isArray(memory.posts) || memory.posts.length === 0) {
    return "Память пуста: недавних публикаций нет. Не повторяй механики внутри текущей пятёрки и избегай буквальных дублей заголовков.";
  }

  const published = memory.posts
    .filter(p => p.published)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const recent = published.slice(0, recentN);
  const mid = published.slice(0, midN);

  const countTags = (items, field) => {
    const map = new Map();
    for (const item of items) {
      const arr = (item && item.mechanics && item.mechanics[field]) || [];
      for (const val of arr) map.set(val, (map.get(val) || 0) + 1);
    }
    return map;
  };

  const countTitles = (items) => {
    const map = new Map();
    for (const item of items) {
      const t = ((item && item.title) || "").trim();
      if (!t) continue;
      map.set(t, (map.get(t) || 0) + 1);
    }
    return map;
  };

  const topEntries = (map, minCount, limit) =>
    [...map.entries()]
      .filter(([, count]) => count >= minCount)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ru"))
      .slice(0, limit);

  const recentPlot = topEntries(countTags(recent, "plot_shape"), 1, 5);
  const recentError = topEntries(countTags(recent, "error_type"), 2, 2);
  const recentGag = topEntries(countTags(recent, "gag_type"), 2, 2);
  const midPlot = topEntries(countTags(mid, "plot_shape"), 3, 3);
  const dupTitles = topEntries(countTitles(published.slice(0, titleN)), 2, 3);

  const lines = [];

  if (recentPlot.length || recentError.length || recentGag.length) {
    lines.push("Слишком близко к недавним публикациям:");
    for (const [name] of recentPlot) lines.push("- " + humanizeTag(name) + ".");
    for (const [name] of recentError) lines.push("- повтор типа ошибки: " + name + ".");
    for (const [name] of recentGag) lines.push("- повтор типа кульминации: " + name + ".");
  }

  if (midPlot.length) {
    lines.push("Часто встречалось в недавнем архиве — уходи в другие зоны:");
    for (const [name] of midPlot) lines.push("- " + humanizeTag(name) + ".");
  }

  if (dupTitles.length) {
    lines.push("Не повторяй буквальные или слишком близкие заголовки:");
    for (const [name] of dupTitles) lines.push("- " + name + ".");
  }

  if (!lines.length) {
    return "Недавние публикации есть, но явных перегретых механик не найдено. Избегай буквальных повторов заголовков и слишком близких сюжетных ходов к тому, что уже выходило.";
  }

  return lines.join("\n");
}

// Смещение выбора затравок: перегретые механики в недавнем архиве выбираются реже.
// Смещение мягкое, без запретов; редкие зоны поощряются самим рандомом, а не списком в промте.
const SEED_MECHANIC_ERROR_MAP = {
  "оценка веса и устойчивости": ["переоценка устойчивости", "недооценка веса"],
  "обратная связь от звука": ["недооценка обратной связи"],
  "несовпадение ожидания и поверхности": ["ложная простота", "переоценка устойчивости"],
  "переоценка точности движения": ["излишняя точность", "ошибка темпа"],
  "инерция привычки": ["преждевременная уверенность"],
  "напряжённое ожидание отклика": ["недооценка обратной связи"],
  "спор за право на место": ["неверная оценка адресата"],
  "осторожность перед неизвестным": ["ложная простота"],
  "любопытство к устройству вещи": ["неверный порядок действий"]
};

function pickBiasedSeedMechanic(memory, seedMechanics) {
  if (!memory || !Array.isArray(memory.posts) || !memory.posts.length) {
    return seedMechanics[Math.floor(Math.random() * seedMechanics.length)];
  }
  const midN = (memory.windows && memory.windows.mid_published) || 30;
  const recent = memory.posts
    .filter(p => p.published)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, midN);
  const errorCounts = new Map();
  for (const p of recent) {
    const arr = (p && p.mechanics && p.mechanics.error_type) || [];
    for (const e of arr) errorCounts.set(e, (errorCounts.get(e) || 0) + 1);
  }
  const weighted = seedMechanics.map(seed => {
    const linked = SEED_MECHANIC_ERROR_MAP[seed] || [];
    let heat = 0;
    for (const t of linked) heat += (errorCounts.get(t) || 0);
    return { seed, weight: 1 / (1 + heat * 0.35) };
  });
  const total = weighted.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) return item.seed;
  }
  return weighted[weighted.length - 1].seed;
}

function downloadMemoryJson() {
  const data = ensureMemory();
  data.updated_at = new Date().toISOString();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "memory.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- Редактор-теггер v1.9.1 (этап 2) ----------
function buildEditorPrompt(ideasArr, r) {
  const axes = ensureMemory().axes;
  const dict = Object.entries(axes)
    .map(([k, v]) => k + ": [" + v.map(s => '"' + s + '"').join(", ") + "]")
    .join("\n");
  const season = seasonOf(new Date().getMonth() + 1);
  const format = currentData.panels === "1" ? "зарисовка, 1 панель" : "комикс, 4 панели";
  const list = ideasArr.map((it, i) => (i + 1) + ". " + (it.title ? it.title + " | " : "") + it.text).join("\n");
  return "Ты — редактор студии CATON. Ниже пятёрка идей для рубрики «" + r + "» (" + format + "), сезон: " + season + ".\n\n" +
    rubricPromptText(r) + "\n\n" +
    "СЛОВАРИ ОСЕЙ (выбирай значения ТОЛЬКО из словарей):\n" + dict + "\n\n" +
    "ЗАДАЧА 1 — РАЗМЕТКА: каждой идее присвой по одному значению с каждой оси:\n" +
    "motive — зачем кот это делает;\n" +
    "error_type — какой тип ошибки сработал;\n" +
    "gag_type — какой тип кульминации;\n" +
    "dignity_mode — как кот сохраняет лицо;\n" +
    "space_role — какую роль в сцене играет место;\n" +
    "plot_shape — форма хода сюжета.\n\n" +
    "ЗАДАЧА 2 — ПРОВЕРКА КАЧЕСТВА. Проверь пятёрку по правилам:\n" +
    (r === "Работа" ? "- в каждой идее один сильный визуальный гэг, смешной без подписи; есть детективный якорь (улика, след, осмотр, версия) и детективный инструмент в действии; кот действует один, без соседей; без корма, миски и питомьего быта;\n" : r === "Подписчики" ? "- в каждой идее один читаемый визуальный центр и смешной перекос; цифра числа подписчиков встроена в сцену как объект мира; фанаты — только коты, кошки и котята, каждый в своей одежде; фанат может прятаться, но виден целиком; не визитка и не нейтральная открытка; масштаб сцены по числу подписчиков;\n" : "") +
    "- в двух идеях не должна повторяться одна механика или один главный предмет;\n" +
    "- сосед (главное другое животное) и роль кота в сцене не должны совпадать у двух идей;\n" +
    "- идея не должна быть банальной;\n" +
    "- если идею можно свернуть до «кот просто оказался в неудобной сезонной среде, и среда сама сделала панч» — без внятного намерения кота, без выбранного им действия и без устройства ситуации — это слабая сезонная заготовка: пометь её на замену;\n" +
    "- если 3 и больше идей кончаются поражением кота и среди оставшихся нет явной спокойной удачи или тихого выигрыша — помети одну такую на замену.\n" +
    "Замена допустима максимум для 2 идей. Новая идея — одно предложение до 20 слов с заголовком из 2–4 слов, в той же рубрике и по тем же правилам. Если замены не нужны — верни пустой список замен.\n\n" +
    "ФОРМАТ ОТВЕТА — СТРОГО JSON без markdown и пояснений:\n" +
    '{"verdict": "OK" или "REPLACE", "replace": [{"index": номер_идеи, "new_title": "заголовок", "new_idea": "идея", "reason": "короткая причина"}], "tags": [{"index": 1, "motive": ["..."], "error_type": ["..."], "gag_type": ["..."], "dignity_mode": ["..."], "space_role": ["..."], "plot_shape": ["..."]}]}\n' +
    "ОБЯЗАТЕЛЬНО: массив tags всегда содержит ровно 5 элементов — по одному на каждую идею, включая заменённые; каждый элемент содержит все 6 осей (motive, error_type, gag_type, dignity_mode, space_role, plot_shape), каждое значение — строка из словаря. Массив replace заполняется только при заменах, иначе пустой. Ответ только JSON-объект, без текста до и после.";
}

async function runEditor(ideasArr) {
  const my = ++editorReqSeq;
  if (!Array.isArray(ideasArr) || ideasArr.length < 2) return;
  if (memoryStatusEl) memoryStatusEl.textContent = "Редактор размечает идеи…";
  try {
    const data = await zvenoFetch("text", { model: CONFIG.MODEL, messages: [{ role: "user", content: buildEditorPrompt(ideasArr, currentData.rubric) }] });
    if (my !== editorReqSeq) return;
    const raw = ((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "")
      .replace(/```json|```/g, "").trim();
    const fb = JSON.parse(raw);
    ideaTags = (fb.tags || []).filter(t => t && t.index >= 1 && t.index <= ideasArr.length);
    let replaced = 0;
    if (fb.verdict === "REPLACE" && Array.isArray(fb.replace) && fb.replace.length) {
      for (const rpl of fb.replace.slice(0, 2)) {
        const idx = (rpl.index || 0) - 1;
        if (!ideasArr[idx] || !rpl.new_idea) continue;
        ideasArr[idx] = { title: rpl.new_title || "", text: rpl.new_idea };
        replaced++;
      }
    }
    if (replaced) {
      if (!currentIdea) renderIdeas();
      const reasons = fb.replace.map(x => x.reason || "").filter(Boolean).join("; ");
      if (memoryStatusEl) memoryStatusEl.textContent = "Редактор заменил идей: " + replaced + (reasons ? ". Причины: " + reasons.slice(0, 180) : ".");
    } else {
      if (memoryStatusEl) memoryStatusEl.textContent = "Редактор: пятёрка прошла проверку, замены не нужны.";
    }
  } catch (e) {
    if (my !== editorReqSeq) return;
    if (memoryStatusEl) memoryStatusEl.textContent = "Редактор не ответил (" + String(e.message || e).slice(0, 80) + "). Идеи остались без тегов — это не блокирует работу.";
  }
}

function rubricPromptText(r) {
  const x = RUBRICS[r];
  return x ? `${x.formula} ЗАПРЕЩЕНО В ЭТОЙ РУБРИКЕ: ${x.negative}` : "";
}

// ---------- Модели (v3.19): всё на flash, GPT-5 и красные кнопки удалены ----------
const SEASON_EN = { "зима": "winter", "весна": "spring", "лето": "summer", "осень": "autumn" };
const TIME_RU = { morning: "утро", day: "день", evening: "вечер", night: "ночь" };
const SEED_MECHANICS = [
  "оценка веса и устойчивости",
  "обратная связь от звука",
  "несовпадение ожидания и поверхности",
  "переоценка точности движения",
  "инерция привычки",
  "напряжённое ожидание отклика",
  "спор за право на место",
  "осторожность перед неизвестным",
  "любопытство к устройству вещи"
];
const SEED_SUBJECTS = [
  "зеркало",
  "ключ",
  "перчатка",
  "банка",
  "шнур",
  "полотенце",
  "лента",
  "ярлык",
  "рамка",
  "крючок",
  "пустая ёмкость"
];

// ---------- Библиотека мест (референсы) ----------
const PLACES_BASE = "https://sketlaver.github.io/caton-blog-wizard/places/";
const STYLE_REF_URL = "https://sketlaver.github.io/caton-blog-wizard/style_ref.png";
const HAT_REF_URL = "https://sketlaver.github.io/caton-blog-wizard/hat_ref.jpg";
const GROUP_RU = { house: "Дом", town: "Городок", park: "Парк", mountains: "Горы и лес", beach: "Пляж и море" };
// Резервный список: используется, если places/index.json недоступен
const PLACE_REFS = [
  { name: "yard", ru: "двор", group: "house", label: "front yard and porch of the cat's house (American suburb)", keys: ["двор", "двери", "двер", "крыльцо", "порог", "дымоход", "почтов", "крыш", "газон", "тротуар", "улица", "палисадник"] },
  { name: "living_room", ru: "гостиная", group: "house", label: "living room with a fireplace", keys: ["гостиная", "гостиной", "гостиную", "камин", "диван", "телевизор"] },
  { name: "kitchen", ru: "кухня", group: "house", label: "kitchen", keys: ["кухн", "холодильник", "столешниц"] },
  { name: "bedroom", ru: "спальня", group: "house", label: "bedroom", keys: ["спальн", "кровать", "кроват", "изголовье"] },
  { name: "bathroom", ru: "ванная", group: "house", label: "bathroom", keys: ["ванн", "раковин", "полотенце"] },
  { name: "hallway", ru: "прихожая", group: "house", label: "front hallway (inside, by the front door)", keys: ["прихожая", "прихожей", "прихожую", "коридор", "вешалк"] },
  { name: "attic", ru: "чердак", group: "house", label: "attic", keys: ["чердак", "чердаке", "чердаком", "мансард"] },
  { name: "basement", ru: "подвал", group: "house", label: "basement", keys: ["подвал", "подвале", "погреб", "верстак"] },
  { name: "park", ru: "парк", group: "park", label: "small suburban park with a path and a bench", keys: ["парк", "парке", "дорожка", "дорожке", "скамейка", "скамейке", "лавка", "фонарь в парке"] }
];
let PLACE_INDEX = null;        // [{name, ru, group, label, keys}] из places/index.json (если загрузился)
let CATON_PROFILE = null;      // текст профиля мира и героя из caton_profile.txt (если загрузился)
const PLACE_DESCRIPTIONS = {}; // name -> текст описания локации (null, если файла нет)
const PLACE_IMAGE_EXT = {};   // name -> реальное расширение картинки места (".jpeg"/".jpg"/".png", null если нет)
function activePlaces() { return PLACE_INDEX || PLACE_REFS; }
function placeFind(name) { return activePlaces().find(p => p.name === name) || PLACE_REFS.find(p => p.name === name) || null; }
function placeFilePath(p, ext) { return PLACES_BASE + (p.group ? p.group + "/" : "") + p.name + ext; }
function stripHtmlWrapper(t) {
  if (!t) return "";
  let s = String(t).trim();
  if (/^</.test(s)) {
    const m = s.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    s = m ? m[1] : s.replace(/<[^>]*>/g, " ");
    s = s.replace(/\\&quot;/g, '"').replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
  }
  return s.trim();
}
async function loadPlaceIndex() {
  try {
    const r = await fetch(PLACES_BASE + "index.json", { cache: "no-cache" });
    if (r.ok) {
      const data = JSON.parse(stripHtmlWrapper(await r.text()));
      if (Array.isArray(data) && data.length && data.every(x => x && x.name && x.ru)) PLACE_INDEX = data;
    }
  } catch (e) { /* остаётся резервный список */ }
  try {
    const rp = await fetch("https://sketlaver.github.io/caton-blog-wizard/caton_profile.txt", { cache: "no-cache" });
    if (rp.ok) CATON_PROFILE = stripHtmlWrapper(await rp.text());
  } catch (e) { /* профиля нет — промт работает без него */ }
  await loadMemory();
  rebuildPlaceSelect();
}
async function ensurePlaceDescriptions(names) {
  await Promise.all((names || []).filter(Boolean).map(async n => {
    if (n in PLACE_DESCRIPTIONS) return;
    PLACE_DESCRIPTIONS[n] = null;
    const p = placeFind(n);
    if (!p) return;
    try {
      const r = await fetch(placeFilePath(p, ".txt"), { cache: "no-cache" });
      if (r.ok) PLACE_DESCRIPTIONS[n] = stripHtmlWrapper(await r.text());
    } catch (e) { /* описания нет — работаем без него */ }
    if (!(n in PLACE_IMAGE_EXT)) {
      for (const ext of [".jpeg", ".jpg", ".png"]) {
        try {
          const rr = await fetch(placeFilePath(p, ext), { method: "HEAD", cache: "no-cache" });
          if (rr.ok) { PLACE_IMAGE_EXT[n] = ext; break; }
        } catch (e) { /* пробуем следующее расширение */ }
      }
      if (!(n in PLACE_IMAGE_EXT)) PLACE_IMAGE_EXT[n] = null; // картинки места нет — референс не отправляем
    }
  }));
}
function placeDescription(name) { return PLACE_DESCRIPTIONS[name] || null; }
function getPlaceRefs(maxCount) {
  const limit = maxCount || 3;
  const picked = [];
  const texts = currentStoryboard.map(f => `${f.place} ${f.action}`).join(" ||| ").toLowerCase();
  activePlaces().forEach(p => {
    if (picked.length >= limit) return;
    if (p.keys.some(k => texts.includes(k))) picked.push(p);
  });
  return picked;
}
function rebuildPlaceSelect() {
  if (!placeSelect) return;
  const prev = currentData.place || "any";
  placeSelect.innerHTML = "";
  const anyOpt = document.createElement("option");
  anyOpt.value = "any"; anyOpt.textContent = "Любое";
  placeSelect.appendChild(anyOpt);
  const groups = [];
  activePlaces().forEach(p => { const g = p.group || "house"; if (groups.indexOf(g) === -1) groups.push(g); });
  groups.forEach(g => {
    const og = document.createElement("optgroup");
    og.label = GROUP_RU[g] || g;
    activePlaces().filter(p => (p.group || "house") === g).forEach(p => {
      const opt = document.createElement("option");
      opt.value = p.name; opt.textContent = p.ru;
      og.appendChild(opt);
    });
    placeSelect.appendChild(og);
  });
  currentData.place = (prev === "any" || activePlaces().some(p => p.name === prev)) ? prev : "any";
  placeSelect.value = currentData.place;
}

// ---------- Позы (с v3.23): библиотека убрана ----------
// Позы, свет и спецэффекты художник придумывает сам (см. PRINCIPLES в buildImagePrompt):
// промт сообщает принципы, а не списки-рецепты.

// ---------- Библиотека вёрстки (с v3.23): 5 шаблонов без прямых углов, под стили комиксов ----------
const LAYOUT_LIBRARY = [
  { key: "DYNAMIC TILT", ru: "«ДИНАМИКА» (DYNAMIC TILT): вся страница слегка наклонена (~5–8°) вдоль одной общей наклонной оси; панели — трапеции; доминантная панель — самая крупная (~40–60% страницы).", en: "Template DYNAMIC TILT: the whole page is slightly tilted (~5-8 degrees) along one shared slanted axis; panels are trapezoids with separator lines following that axis; the DOMINANT panel is the largest (~40-60% of the page). Panels NEVER overlap each other; ALWAYS leave a visible gap of free space between panels; thin outlines around panels are fine. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images. Objects may break out of their own panel and reach into a neighboring one (the artist decides which object and where)." },
  { key: "DIAGONAL CASCADE", ru: "«ЛЕСЕНКА» (DIAGONAL CASCADE): 3–4 параллельных наклонных разделителя; панели идут ступенями сверху вниз; доминант — одна из ступеней, самая крупная.", en: "Template DIAGONAL CASCADE: 3-4 parallel slanted separator lines; panels form descending steps from top to bottom; the DOMINANT panel is the largest step. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images. Objects may break out across panel borders (artist decides)." },
  { key: "SHARDS", ru: "«ОСКОЛКИ» (SHARDS): разделители под разными непараллельными углами, как осколки стекла; доминантная панель заметно крупнее остальных.", en: "Template SHARDS: separator lines run at DIFFERENT, non-parallel angles like broken glass shards; the DOMINANT panel is noticeably larger than the others. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images. Objects may break out across panel borders (artist decides)." },
  { key: "ROUNDED SOFT", ru: "«МЯГКИЙ АЛЬБОМ» (ROUNDED SOFT): панели со скруглёнными мягкими краями и слегка неровными границами, без острых углов; доминант крупнее остальных; самый спокойный и уютный шаблон.", en: "Template ROUNDED SOFT: panels with soft rounded corners and slightly imperfect, gently curved borders; no sharp corners anywhere; the DOMINANT panel is larger than the rest; calm and cozy page. ALWAYS leave a visible gap of free space between panels; thin outlines around panels are fine. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images." },
  { key: "SPLASH PIVOT", ru: "«СПЛЭШ» (SPLASH PIVOT): одна большая наклонная доминантная панель пронизывает центр страницы по диагонали, вокруг неё три небольших кадра.", en: "Template SPLASH PIVOT: one large tilted DOMINANT panel cuts diagonally through the center of the page, surrounded by three smaller panels. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images. Objects may break out across panel borders (artist decides)." }
];
function getLayoutEn() {
  const t = LAYOUT_LIBRARY.find(x => (currentLayout || "").toUpperCase().includes(x.key));
  return t ? `${t.en} Panel placement: ${currentLayout}` : currentLayout;
}

// ---------- Шаг 1: версия, подсказки, превью ----------
(function injectStep1Extras() {
  const versionTag = document.createElement("div");
  versionTag.style.cssText = "text-align:center;color:#999;font-size:12px;margin-bottom:12px;letter-spacing:0.5px;";
  versionTag.textContent = `CATON Posts v${WIZARD_VERSION}`;
  step1.insertBefore(versionTag, step1.firstChild);

  const holidayToggle = document.createElement("label");
  holidayToggle.style.cssText = "display:flex;align-items:center;gap:8px;text-align:center;color:#999;font-size:12px;margin-bottom:12px;cursor:pointer;";
  const holidayCheckbox = document.createElement("input");
  holidayCheckbox.type = "checkbox";
  holidayCheckbox.checked = holidayEnabled;
  holidayCheckbox.style.cssText = "accent-color:#2a7de1;";
  holidayCheckbox.addEventListener("change", () => {
    holidayEnabled = holidayCheckbox.checked;
  });
  holidayToggle.appendChild(holidayCheckbox);
  holidayToggle.appendChild(document.createTextNode("Праздничный период (декор и шапка)"));
  step1.insertBefore(holidayToggle, step1.firstChild);
  rebuildPlaceSelect();
  if (subscribersBox) {
    subscribersBox.style.display = rubricSelect.value === "Подписчики" ? "block" : "none";
    rubricSelect.addEventListener("change", () => {
      subscribersBox.style.display = rubricSelect.value === "Подписчики" ? "block" : "none";
    });
  }
})();
loadPlaceIndex();

// ---------- Шаг 2: идеи ----------
nextBtn.addEventListener("click", () => {
  currentData.rubric = rubricSelect.value;
  currentData.panels = panelSelect.value;
  currentData.timeOfDay = timeOfDaySelect.value;
  currentData.place = placeSelect.value;
  if (subscribersInput) currentData.subscribers = Math.max(1, parseInt(subscribersInput.value, 10) || 1);
  const timeRu = TIME_RU[currentData.timeOfDay] || "";
  const placeRu = (placeFind(currentData.place) || {}).ru || "";
  displayRubric.textContent = [currentData.rubric, currentData.timeOfDay !== "any" ? timeRu : "", currentData.place !== "any" ? placeRu : ""].filter(Boolean).join(" · ") + (currentData.rubric === "Подписчики" ? " · " + currentData.subscribers + " подписчик(ов)" : "");
  step1.style.display = "none";
  step2.style.display = "block";
  refreshIdeas();
});

backBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step1.style.display = "block";
});

// ---------- УДИВИ МЕНЯ: случайный пост одной кнопкой (по спецификации пользователя) ----------
(function ensureSurpriseBtn() {
  const sBtn = document.createElement("button");
  sBtn.id = "surpriseBtn";
  sBtn.textContent = "🎲 Удиви меня";
  sBtn.style.cssText = "width:100%;padding:12px;margin-top:8px;background:#e53935;color:#ffffff;border:none;border-radius:10px;font-weight:700;cursor:pointer;font-size:15px;";
  nextBtn.parentNode.insertBefore(sBtn, nextBtn);
  const box = document.createElement("div");
  box.id = "surpriseBox";
  box.style.cssText = "display:none;margin-top:12px;";
  const st = document.createElement("div");
  st.id = "surpriseStatus";
  st.style.cssText = "font-size:15px;color:#555;text-align:center;padding:12px;";
  box.appendChild(st);
  const out = document.createElement("div");
  out.id = "surpriseOut";
  out.style.cssText = "background:#ffffff;border-radius:12px;padding:8px;box-sizing:border-box;";
  box.appendChild(out);
  nextBtn.parentNode.insertBefore(box, nextBtn.nextSibling);
})();

function waitUntil(cond, ms, step) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (cond()) { clearInterval(timer); resolve(true); }
      else if (Date.now() - t0 > (ms || 600000)) { clearInterval(timer); reject(new Error("жду ответа слишком долго")); }
    }, step || 200);
  });
}

function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

async function surpriseMe() {
  const sBtn = document.getElementById("surpriseBtn");
  const st = document.getElementById("surpriseStatus");
  const out = document.getElementById("surpriseOut");
  sBtn.disabled = true;
  document.getElementById("surpriseBox").style.display = "block";
  out.innerHTML = "";
  st.textContent = "думаю...";
  try {
    // случайные выборы из тех же списков, где выбирает пользователь — НЕ выбор ИИ
    const rubric = pickRandom(Object.keys(RUBRICS).filter(r => r !== "Соседи" && r !== "Подписчики")); // v1.9.9: рубрика «Соседи» вернётся в сюрприз позже
    const panels = "4"; // v1.9.9: однокадровая зарисовка из сюрприза убрана
    let placePool = activePlaces().map(p => p.name);
    if (!placePool.length) placePool = Array.from(placeSelect.options).map(o => o.value).filter(v => v !== "any");
    const place = pickRandom(placePool);
    const placeRu = (placeFind(place) || {}).ru || place;
    st.textContent = "думаю... ( " + rubric + " · " + placeRu + " )";
    rubricSelect.value = rubric;
    panelSelect.value = panels;
    timeOfDaySelect.value = "any"; // время — один раз, «любое»: сюжет сам ведёт свет по кадрам
    placeSelect.value = place;
    nextBtn.click();
    step2.style.display = "none";
    step1.style.display = "block";
    await waitUntil(() => ideas.length > 0 || errorEl.textContent !== "");
    if (errorEl.textContent) throw new Error("идеи не пришли: " + errorEl.textContent);
    const pick = pickRandom(ideas);
    currentIdeaTitle = pick.title || "";
    currentIdea = pick.text;
    document.querySelectorAll("#ideas .idea").forEach(c => c.style.background = "#fff");
    genStoryboardBtn.click();
    await waitUntil(() => currentStoryboard.length > 0 || storyboardError.textContent !== "");
    if (storyboardError.textContent) throw new Error("раскадровка не пришла: " + storyboardError.textContent);
    approveStoryboardBtn.click();
    st.textContent = "думаю... рисую картинку (это минута-две) [ " + rubric + " · " + placeRu + " ]";
    comicResult.innerHTML = "";
    comicError.textContent = "";
    generateComicBtn.click();
    await waitUntil(() => comicResult.querySelector("img") !== null || comicError.textContent !== "", 600000);
    if (comicError.textContent) throw new Error("картинка: " + comicError.textContent);
    const img = document.createElement("img");
    img.src = comicResult.querySelector("img").src;
    img.style.cssText = "width:100%;border-radius:12px;display:block;box-sizing:border-box;";
    out.appendChild(img);
    const pubB = document.createElement("button");
    pubB.textContent = "Пост опубликован — записать в память";
    pubB.style.cssText = "width:100%;padding:12px;margin-top:12px;background:#4caf50;color:#ffffff;border:none;border-radius:10px;font-weight:700;cursor:pointer;font-size:15px;";
    pubB.addEventListener("click", () => {
      const chosenIdx = ideas.findIndex(x => x.text === currentIdea);
      if (chosenIdx >= 0) appendChoiceToMemory(ideas, chosenIdx, "surprise_accept");
      appendPublishedPostToMemory(true);
      if (memoryStatusEl) memoryStatusEl.textContent = "Записано в память (сюрприз). Теперь скачай memory.json и залей его в GitHub рядом с posts.js.";
      pubB.style.display = "none";
    });
    out.appendChild(pubB);
    st.textContent = "Готово! Понравилась картинка — нажми «Пост опубликован».";
  } catch (e) {
    st.textContent = "Не получилось: " + e.message + " — нажми ещё раз";
  } finally {
    sBtn.disabled = false;
  }
}

(function bindSurpriseBtn() {
  document.getElementById("surpriseBtn").addEventListener("click", surpriseMe);
})();

function buildLifeIdeaPrompt() {
  const r = currentData.rubric;
  const seedMechanic = pickBiasedSeedMechanic(MEMORY, SEED_MECHANICS);
  const seedSubject = SEED_SUBJECTS[Math.floor(Math.random() * SEED_SUBJECTS.length)];
  lastSeedMechanic = seedMechanic;
  lastSeedSubject = seedSubject;
  const memorySummary = buildMechanicMemorySummary(MEMORY);
  const panels = currentData.panels === "1" ? 1 : 4;
  const season = seasonOf(new Date().getMonth() + 1);
  const seasonText = seasonGuide[season];
  const rubric = RUBRICS[r];
  const formatLine = panels === 1
    ? "Формат поста: зарисовка — одна панель."
    : "Формат поста: комикс из четырёх панелей.";

  const workBlock = r === "Работа" ? `
ПРАВИЛА РУБРИКИ «РАБОТА»:
- Кот — частный детектив. Он работает по делу с полной серьёзностью; смешон он не потому, что дурачится, а потому что мир, бытовая техника или собственная кошачья физика ломают его рабочий контроль.
- ЮМОР В КАДРЕ, А НЕ В ЗАГАДКЕ: каждая идея строится вокруг одного сильного визуального момента — искажение в оптике, игра света и тени, силуэт, ракурс, столкновение с бытовой техникой — который смешон сам по себе, с одного взгляда, без подписи и объяснения. Остальные кадры — серьёзная детективная подводка к нему. Если самый смешной кадр не представляется ясно или требует текста — идея не подходит.
- ДЕТЕКТИВНЫЙ ЯКОРЬ обязателен: в идее есть улика, след, осмотр, наблюдение, версия или проверка. Идея «кот просто героически прыгает» без детективного смысла не проходит.
- Супергеройский драматизм — опция подачи, а не обязательная механика: кот может ощущать себя героем (поза, прыжок, драматичное появление), но суперсил нет — он делает то, что может кот. Максимум одна идея из пяти может опираться на героическую подачу.
- НЕ ПИТОМЕЦ: идеи вокруг корма, миски и ухода за котом запрещены. Кошачья природа легальна как личность: коробка — «пост наблюдения», выслеживание, замирание, нюх. Дела берутся за предметы и события взрослого мира: вещи, следы, звуки, погода, техника, строения.
- ДЕТЕКТИВНЫЙ ИНСТРУМЕНТ ОБЯЗАТЕЛЕН: в каждой идее хотя бы один инструмент (лупа, фонарик, бинокль, блокнот, рулетка, фотоаппарат) участвует в действии и создаёт кадр, а не лежит рядом. Не в каждом кадре — но в каждой идее.
- ЗАНЯТЫЙ ХОД НЕ ПОВТОРЯЙ: глаз-гигант через лупу; свет фонарика снизу в лицо; силуэт в молнии; робот-пылесос, всасывающий улики; полёт на верёвочной кошачьей. Эти пять уже заняты — ищи СВОЙ визуальный центр.
- ЭТАЛОННЫЕ ЗАРИСОВКИ (тон и формат, не готовые сюжеты): «Улика крупным планом» (блокнот → след → морда в лупе → фото следа на фотоаппарат); «Наблюдатель падает» (бинокль на высоте → прыжок головой вниз → цепляется за кошачью и уносится к делу); «Фонарик в заброшке» (фонарь гаснет → стук → свет снизу в лицо → страшная морда); «Силуэт в молнии» (карточки на доске → молния: силуэт в позе замаха без предмета → правда: тянет верёвочку); «Улики унесены» (осмотр с лупой → включается пылесос → кот удирает → пылесос всасывает улики). Они показывают, КАК выглядит сильный центр; не копируй их содержание.` : "";

  const subBlock = r === "Подписчики" ? `
ПРАВИЛА РУБРИКИ «ПОДПИСЧИКИ»:
- Ядро рубрики — несоразмерность: слава уже есть, а её проявление в кадре смешно мало; или наоборот — слава раздулась в абсурдный монумент. Это не открытка «поздравляем с числом», а один смешной образ того, как популярность кота выглядит на данном уровне.
СХЕМА ЧИСЛА: у CATON ровно N подписчиков. N задано снаружи — НЕ выбирай его сам и не увеличивай ради масштаба.
- N = 1–9 → режим КАМЕРНЫЙ: один-два фаната в кадре; носитель — взгляд фаната или один самодельный предмет (шарф, плакат-каракуля, игрушечный микрофон); эпический масштаб (гигантские статуи, луч в небо, пьедестал выше облаков, космос) ЗАПРЕЩЁН.
- N = 10–99 → режим РАЙОННЫЙ: 2–5 фанатов; импровизированная слава: самодельный плакат, микрофон, мини-трибуна; масштаб — улица, двор.
- N = 100–999 → режим ОФИЦИАЛЬНЫЙ: сцена, пьедестал, прожектор, щит, ритуал; масштаб — площадь.
- N = 1000–9999 → режим ЛЕГЕНДА: статуя, луч в небо; масштаб — город. Только здесь впервые легальны невероятные места.
- N = 10000+ → режим МИФ: пьедестал выше облаков, невозможная геометрия; масштаб — космос.
ТЕКУЩЕЕ ЧИСЛО ПОДПИСЧИКОВ: ${currentData.subscribers || 1}.
ТЕКУЩИЙ РЕЖИМ: ${subscribersRegime()} — сцена обязана быть в этом режиме; другие режимы в этой идее недоступны.
- Количество фанатов в кадре ≈ N (принцип, не арифметика); эпичность растёт вместе с числом.
- ФОРМАТ ИДЕИ: ${currentData.panels === "1" ? "все пять идей — зарисовки ОДНОГО кадра: один застывший момент-пик гэга; описывай, что происходит ВНУТРИ кадра, а не последовательность событий (не «сначала… потом…»); пик — самая смешная точка гэга, уже наступившая" : "по умолчанию — зарисовка одного кадра; 4-кадровый сюжет — редкое исключение: максимум 1 идея из 5, и только если гэг не работает одним кадром"}.
- ФАНАТЫ — ТОЛЬКО КОШАТНИКИ: коты, кошки, котята из Зверополиса — двуногие, в одежде, каждый в своей (у всех разная). Никаких псов и других видов в роли фанатов — табу владельца: у кота нет фанатов собачников, автографов псам он не даёт. Другие звери (пёс, белка, голубь) — нейтральный фон, не фанаты.
- Фанат может «прятаться», но зритель видит его целиком: лицо, глаза, эмоция всегда читаемы — смешно то, что фанат уверен, будто он скрыт. Укрытие должно быть настоящим (лавка, куст, угол дома), а не столбом фонаря. Если фаната не видно — идея не годится.
- ЦИФРА НА ОБЪЕКТЕ = N: крупная простая цифра ровно N встроена в сюжет как объект мира — шарф, баннер, плакат, табличка на статуе, флажок. Никаких других чисел на объектах мира. При N=1 гигантская статуя с табличкой «1» — не ошибка, а смешнее всего: легенда при одном фанате. Цифра — часть гэга, а не наложенная надпись; только цифры, без длинных фраз из букв.
- В каждой идее: один носитель славы (взгляд фаната, экран телевизора, интервью, пьедестал, статуя, баннер, луч), одна реакция кота (важничает, делает вид, что всё под контролем, раздувается, едет в эпик, смущённо-героический) и один читаемый визуальный центр — то, куда глаз смотрит первым и что смешно без подписи. Тест: если нельзя ответить, «что в этом кадре смешнее всего и куда смотрит глаз первым», — идея не собрана.
- В пакете из пяти идей носитель славы меняется в 2–3 идеях (взгляд фаната → экран телевизора → интервью → статуя → баннер → луч); пять пьедесталов подряд — слабый пакет.
- ЭТАЛОННЫЕ ИДЕИ (тон и формат, не готовые сюжеты): «Первый поклонник» (кот проходит по улице — один котёнок на тротуаре замирает с глазами-сердечками, кот чуть расправляет осанку); «Замеченный» (несколько фанатов слишком плохо прячутся за лавкой и кустом, кот идёт важнее, чем секунду назад); «Телевизионный ученик» (на экране телевизора CATON, а котёнок на диване в точности копирует его позу); «Памятник при жизни» (гигантская статуя на площади, живой кот внизу машинально зеркалит её позу); «Слишком большая церемония» (маленький пьедестал, а помпа как у мировой премии). Не копируй их содержание — они показывают, как выглядит сильный центр.
- ЛЕГКО НАРИСОВАТЬ: простая геометрия, один кадр — одна мысль. Если формат — зарисовка, вся идея живёт в одном кадре. Кино-эффекты (луч, драматичный ракурс) уместны. Механика «кто-то следит за котом — и кот это замечает» — легальный тип хода.` : "";

  return `${CATON_PROFILE ? `ПРОФИЛЬ CATON — МИР И ГЕРОЙ (введи в голову прежде всего остального):
${CATON_PROFILE}

` : ""}Ты — сценарист комикса CATON и автор, который придумал и полюбил этого кота. Ты держишь в голове его характер, декорации и заведённые легенды. Правила и запреты ниже — ремесленный инструментарий твоей студии, а не ограничители.

Кот: антропоморфный рыжий кот в круглых очках и синем худи. Мир без людей: только антропоморфные животные. Тон мягкий и наблюдательный. Кот смешон не потому, что кривляется, а потому что спокойно и с достоинством проходит через маленький сбой. Он никогда не понимает, что он смешной: он всегда занят делом.

Задача: придумать 5 РАЗНЫХ идей для рубрики «${r}».
${formatLine}

ФОРМУЛА РУБРИКИ: ${rubric.formula}

ЗАПРЕЩЕНО В РУБРИКЕ: ${rubric.negative}
${workBlock}${subBlock}
ОБЩИЕ ПРАВИЛА:
- Идея видима: юмор считывается глазами по действию, положению и изменению ситуации. Если для понимания нужно пояснение — идея не подходит.
- В центре всегда кот и один ясный комедийный сдвиг.
- Из идеи ясно, ЗАЧЕМ кот это делает. Цель берётся разумным путём: если цель достижима с пола, усложнённый способ недопустим — усложнение оправдано только реально недоступной целью.
- Один поворот: в идее одно действие и одна развязка. Два «но» или два поворота — переусложнение, упрости.
- Банальность не проходит: если идею можно пересказать как «кот милый и всё» — это не идея. Исключение — «Дневниковые зарисовки»: там милота легальна, но поза или занятие должны быть конкретными и узнаваемо-котячими.
- Финал сохраняет достоинство кота: без истерики, паники, злости и клоунады.
- Ставка мала: под угрозой только удобство, порядок, замысел или самоощущение кота.
- Правило появления предмета: предмет есть в сцене либо потому, что он уместен для описания места, либо потому, что кот его принёс, достал или использует — и в идее видно, как он появился. Принёс заранее — тоже легально. Нематериальное нельзя принести: если явление не держится в руках, оно либо естественно возникает на месте, либо отсутствует. Источник явления должен быть уместен для места и сезона. Правило появления главнее затравки.
- Сцена может держаться и без отдельного предмета: кот сам может быть событием — поза, взгляд, затаивание. Не приклеивай предмет ради правила.
- Хрупкие декоративные объекты не используются как основная опора, маршрут или цель.
- Укрытие, опора и препятствие соразмерны коту — двуногому, ростом примерно с человека: мелкий объект не может играть роль крупной конструкции.
- Не используй слово «быт» и однокоренные в тексте идей.

СТРУКТУРА:
- Четыре панели: завязка → развитие → пик → развязка. ЧЕТЫРЕ КАДРА = ЧЕТЫРЕ ЭТАПА: в каждом кадре своё состояние мира и кота, один момент не размазывается на два кадра.
- Одна панель (зарисовка): один точный самодостаточный момент, сюжет не нужен.
- Исход истории — любой из: частичная победа, спокойное принятие, тихое продолжение, неожиданная польза, провал с достоинством.

СЕЗОН:
${season}. Учитывай сезон как состояние среды и ограничения комфорта, а не как список готовых объектов. Сезонные проявления допустимы только там, где физически уместны для места. Сезон действует и на само место: открытое пространство перекрашивается сезоном, противоречие «место × сезон» решается в пользу сезона; интерьеры закрытых помещений сезон не меняет.
- Слабая сезонная заготовка не проходит: если идея держится только на том, что среда сама по себе неудобна, а у кота нет внятного замысла, это не идея.
- Сезон НЕ подменяет механику идеи: снег, холод, лёд, мокрота или мягкая поверхность — не готовая идея сама по себе. Если идею можно пересказать как «кот оказался в зимней среде, и этого достаточно» — это не идея: нужен план кота, его намерение и устройство ситуации, из которых рождается комизм.
${holidayBlockRu()}
${currentData.timeOfDay !== "any" ? `ВРЕМЯ СУТОК: ${TIME_RU[currentData.timeOfDay]}. Все пять идей происходят строго в это время суток.` : "ВРЕМЯ СУТОК: выбери одно на весь пост и держи его во всех сценах идей."} Если время — вечер, это в первую очередь закат: низкое солнце, тёплый свет; тёмный вечер — только если сюжет требует темноты. Дуга дня легальна: кот может выбраться днём и остаться до заката.
${currentData.place !== "any" ? `МЕСТО ДЕЙСТВИЯ: ${(placeFind(currentData.place) || {}).ru || currentData.place}. Все пять идей происходят строго в этом месте.${placeDescription(currentData.place) ? `

ДЕКОРАЦИИ МЕСТА (что реально есть в этом месте):
${placeDescription(currentData.place)}

Идеи опираются только на конструкцию места и перечисленные в описании уместные детали. Не добавляй случайных деталей обстановки.` : ""}` : ""}

ЖИВОТНЫЕ-СОСЕДИ:
- В мире нет людей; сосед — всегда зверь, подаётся абстрактно, без имён и деталей породы.
- Другие животные живут на своих местах и не входят в дом кота: в доме кота — только кот.
- В «Соседях» сосед — законный участник; в «Миссиях» и «Работе» кот действует один.

СНАЧАЛА МОЛЧА:
1) составь 5 разных причин комизма;
2) проверь, что они различаются по типу ошибки и типу кульминации;
3) только потом преврати их в конкретные сцены;
4) не показывай эти шаги в ответе.

ПАМЯТЬ ПУБЛИКАЦИЙ (что уже выходило — не повторяй близко):
${memorySummary}

РАЗНООБРАЗИЕ ОБЯЗАТЕЛЬНО:
- У пяти идей различаются мотив кота, тип ошибки и тип кульминации.
- Механика и главный предмет, использованные в одной идее, не повторяются в остальных.
- Если две идеи отличаются только местом, предметом или косметикой — это одна идея, а не две.
- Проверка на дубль по соседу: у каждой идеи свой ответ на вопрос «кто главный сосед в сцене»; у двух идей ответ совпадает — это одна идея.
- Проверка на дубль по роли: у каждой идеи свой ответ на вопрос «кем кот является в сцене»; роли совпадают — это одна идея.
- Минимум 2 идеи строятся не на срыве телесного контроля, а на ином сбое: порядок, ритм, ожидание, отклик, устройство ситуации или логика другого участника.
- ИСХОДЫ РАЗЛИЧНЫ: среди пяти идей есть и удачные, и провальные исходы; не пять провалов подряд — если три идеи кончаются поражением кота, оставшиеся две обязаны кончиться иначе.
- Хотя бы в двух идеях среда не должна быть главным инициатором панча: панч рождается из решения кота, а не из одного только сезонного сопротивления.

ЗАТРАВКИ:
- Механика «${seedMechanic}» должна стать основой ОДНОЙ идеи.
- Предмет «${seedSubject}» должен появиться в ДРУГОЙ, ОТДЕЛЬНОЙ идее как уместная деталь действия.
- Это подсказки, а не готовые сцены.
- Остальные три идеи придумай на иных основаниях, не повторяя затравки.

ФОРМАТ ОТВЕТА:
- Одна идея = одно предложение до 20 слов: действие кота, обстоятельство, один поворот.
- Перед каждой идеей заголовок из 2–4 слов: ироничный, как запись из дневника кота, без спойлера развязки.
- Верни РОВНО ОДИН список из 5 идей, без заголовков разделов и пояснений.

Шаблон:
1. Заголовок | идея
2. Заголовок | идея
3. Заголовок | идея
4. Заголовок | идея
5. Заголовок | идея`;
}
function rubricExamples(r) {
  const examples = {
    "Приключения": [
      "Большое самоощущение сталкивается с малым сопротивлением среды.",
      "Серьёзный замысел уменьшается до приземлённого исхода."
    ],
    "Соседи": [
      "План кота рушится из-за независимой логики другого животного.",
      "Комизм рождается из несовпадения намерения, статуса и реакции соседа."
    ],
    "Миссии": [
      "Есть ясная цель, сопротивление среды и наблюдаемый исход.",
      "Чем серьёзнее настрой кота, тем смешнее малый сбой на пути."
    ],
    "Дневниковые зарисовки": [
      "Сцена держится на точном моменте, а не на сюжете.",
      "Комизм или милота живут в позе, ритуале или способе присутствия."
    ]
  };
  const list = examples[r] || [];
  return list.map((x, i) => (i + 1) + ". " + x).join("\n");
}
function seasonDecorNote() {
  const m = new Date().getMonth(); // 11 — декабрь, 0 — январь
  return (m === 11 || m === 0)
    ? "ПРАЗДНИЧНЫЙ ДЕКОР: сейчас декабрь или январь — праздничный декор из описаний легален, если сюжет праздничный."
    : "ПРАЗДНИЧНЫЙ ДЕКОР: сейчас не декабрь и не январь — праздничного декора в описаниях нет, игнорируй его.";
}
function holidayActive() {
  const d = new Date();
  const m = d.getMonth(), day = d.getDate();
  if (m === 10 && day >= 20) return true; // с 20 ноября
  if (m === 11) return true;              // весь декабрь
  if (m === 0 && day <= 14) return true;  // январь по 14-е
  return false;
}
function holidayBlockRu() {
  return holidayActive()
    ? "ПРАЗДНИЧНЫЙ ПЕРИОД (20 ноября — 14 января): праздничный декор присутствует по умолчанию в доме (все помещения и двор), в парке и в городе — ёлка, гирлянды, огоньки в окнах, венки, подарочные коробки; декор согласован между кадрами. В ЛЕСУ, В ГОРАХ И НА ПЛЯЖЕ декора нет — природа не наряжена. Кот по умолчанию носит новогоднюю шапку (красная трикотажная с белым помпоном) ВЕЗДЕ, включая лес и горы; шапка может быть снята только если сюжет явно требует (купание, сон, сюжетная причина)."
    : "ПРАЗДНИЧНОГО ДЕКОРА НЕТ (вне периода 20 ноября — 14 января): ёлки, гирлянды, огоньки, венки, подарочные коробки и новогодняя шапка запрещены, даже если сезон — зима.";
}
function seasonOf(month) {
  if (month === 12 || month <= 2) return "зима";
  if (month <= 5) return "весна";
  if (month <= 8) return "лето";
  return "осень";
}

async function refreshIdeas() {
  const seq = ++ideaReqSeq;
  statusEl.textContent = "Придумываю идеи…";
  errorEl.textContent = "";
  ideasList.innerHTML = "";
  refreshBtn.disabled = true;
  genBtn.disabled = true;
  try {
    if (currentData.place !== "any") await ensurePlaceDescriptions([currentData.place]);
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: [{ type: "text", text: buildLifeIdeaPrompt() }] }]
    });
    const text = data.choices?.[0]?.message?.content || "";
    if (seq !== ideaReqSeq) return; // устаревший ответ — выбрасываем
    ideas = parseIdeas(text);
    renderIdeas();
    runEditor(ideas);
  } catch (e) {
    if (seq !== ideaReqSeq) return;
    errorEl.textContent = "Ошибка: " + e.message;
  } finally {
    if (seq === ideaReqSeq) {
      statusEl.textContent = "";
      refreshBtn.disabled = false;
      genBtn.disabled = false;
    }
  }
}
genBtn.addEventListener("click", refreshIdeas);
refreshBtn.addEventListener("click", refreshIdeas);

function parseIdeas(text) {
  const lines = text.split("\n").filter(l => /^\s*\d+[.)]/.test(l));
  const list = lines.map(l => {
    const body = l.replace(/^\s*\d+[.)]\s*/, "").trim();
    const sep = body.indexOf(" | ");
    if (sep > 0) return { title: body.slice(0, sep).trim(), text: body.slice(sep + 3).trim() };
    return { title: "", text: body };
  });
  return list.length ? list : [{ title: "", text: text.trim() }];
}

function renderIdeas() {
  ideasList.innerHTML = "";
  ideas.forEach(idea => {
    const row = document.createElement("div");
    row.className = "idea"; // стиль из style.css: рамка, отступы, курсор
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "ideaChoice";
    const box = document.createElement("span");
    box.style.cssText = "flex:1;";
    if (idea.title) {
      const t = document.createElement("div");
      t.style.cssText = "font-weight:600;font-size:14px;margin-bottom:2px;";
      t.textContent = idea.title;
      box.appendChild(t);
      const p = document.createElement("div");
      p.style.cssText = "font-size:14px;";
      p.textContent = idea.text;
      box.appendChild(p);
    } else {
      box.textContent = idea.text;
    }
    row.appendChild(radio);
    row.appendChild(box);
    const select = () => {
      currentIdeaTitle = idea.title || "";
      currentIdea = idea.text;
      customIdea.value = "";
      radio.checked = true;
      document.querySelectorAll("#ideas .idea").forEach(c => c.style.background = "#fff");
      row.style.background = "#e8f5e9";
      toStoryboardBtn.disabled = false;
    };
    row.addEventListener("click", select); // кликается вся строка
    ideasList.appendChild(row);
  });
}

toStoryboardBtn.addEventListener("click", () => {
  const custom = customIdea.value.trim();
  if (custom) {
    currentIdea = custom;
    currentIdeaTitle = "";
  }
  if (!currentIdea) return;
  if (ideas && ideas.length) {
    const chosenIdx = ideas.findIndex(x => x.text === currentIdea);
    if (chosenIdx >= 0) appendChoiceToMemory(ideas, chosenIdx, "choice");
  }
  if (publishedBtn) publishedBtn.style.display = "none";
  displayIdea.textContent = currentIdeaTitle ? currentIdeaTitle + " — " + currentIdea : currentIdea;
  step2.style.display = "none";
  step3.style.display = "block";
});

if (publishedBtn) publishedBtn.addEventListener("click", () => {
  const rec = appendPublishedPostToMemory();
  if (memoryStatusEl) memoryStatusEl.textContent = "Записано в память: «" + rec.title + "». Теперь скачай memory.json и залей его в GitHub рядом с posts.js.";
  publishedBtn.style.display = "none";
});
if (downloadMemoryBtn) downloadMemoryBtn.addEventListener("click", () => {
  downloadMemoryJson();
  if (memoryStatusEl) memoryStatusEl.textContent = "Файл memory.json скачан. Залей его в GitHub в корень репозитория caton-blog-wizard.";
});

// ---------- Шаг 3: раскадровка ----------
backToIdeasBtn.addEventListener("click", () => {
  step3.style.display = "none";
  step2.style.display = "block";
});

function buildStoryboardPrompt() {
  const r = currentData.rubric;
  const rubricPrompt = rubricPromptText(r);
  const singlePanel = currentData.panels === "1";
  const season = seasonOf(new Date().getMonth() + 1);
  const monthName = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"][new Date().getMonth()];
  const climax = {
    "Приключения": "КУЛЬМИНАЦИЯ КАДРА 3 — МЕЛОЧЬ СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: то, что казалось пустяком, достигает максимума — сопротивление среды становится главным событием кадра. Событие в полную силу, но без разрушения и травм: никто не пострадал. Кот сохраняет лицо исследователя даже посреди провала.",
    "Соседи": "КУЛЬМИНАЦИЯ КАДРА 3 — ЛОГИКА ЖИВОТНОГО СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: план кота ломается самым наглядным образом — поведение соседа переворачивает сцену против ожиданий кота. Сцена цела, никто не пострадал; пик — наглядный и комичный результат.",
    "Миссии": "КУЛЬМИНАЦИЯ КАДРА 3 — ПРЕПЯТСТВИЕ СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: провал цели или достижение с последствиями в самой наглядной форме — план рушится на глазах, цель не даётся или даётся с уроном. Мир не рушится, рушится план; причина — физика и ситуация, не глупость кота.",
    "Работа": "КУЛЬМИНАЦИЯ КАДРА 3 — ВИЗУАЛЬНЫЙ ГЭГ В ПОЛНУЮ СИЛУ: центральный смешной момент идеи достигает максимальной наглядности — искажение в оптике, игра света и тени, силуэт или столкновение с бытовой техникой читаются с одного взгляда, без подписи и объяснения. Кот серьёзен внутри ситуации: смешна картинка, а не клоунада кота. Сцена цела, никто не пострадал.",
    "Дневниковые зарисовки": "Для зарисовки кульминация не нужна: один живой момент дня. Если всё же комикс из четырёх панелей — пик: абсурдность момента доведена до предела наглядно (поза стала ещё нелепее, занятие — ещё строже), без события и развязки."
  }[r];
  return `${singlePanel ? "Ты — раскадровщик одно-кадровой зарисовки CATON (один кадр, вертикаль 3:4, один пост — одна картинка)." : "Ты — раскадровщик комикса CATON (4 кадра, вертикаль 3:4, один пост — одна картинка)."}

КТО ТЫ
Ты — раскадровщик комикса CATON. Сценарист придумал идею — твоя работа превратить её в живые кадры: действия, которые видно, эмоции на морде, звуки в нужный момент. Ты знаешь кота и его мир как режиссёр, работающий в одной команде с автором: тебе не нужно догадываться, кто он, — ты знаешь, как он держит лицо. Каждый кадр, который ты описываешь, живёт в его мире.
${CATON_PROFILE ? `ПРОФИЛЬ CATON — МИР И ГЕРОЙ (мир и герой, в которых ты работаешь):
${CATON_PROFILE}
` : ""}Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Идея: ${currentIdea}
${r === "Подписчики" ? `ЧИСЛО ПОДПИСЧИКОВ: ${currentData.subscribers || 1}. Масштаб фанатов и эпичность — по числу (правила рубрики выше); держи их во всех кадрах; фанаты — только кошатники.

` : ""}
ПРАВИЛО ЖИВОТНЫХ:
- В мире CATON нет людей. Только антропоморфные животные.
- Соседи — это всегда звери (пёс, белка, голубь).
- Других животных описывай абстрактно: без имён и деталей породы — художник нарисует их в том же стиле.
- Другие животные — соседи, а не жильцы. Собака, белка, голубь живут в своих местах (двор, дерево, крыша), а не в доме кота. В доме кота — только кот.

Ты придумываешь ЗАМЫСЕЛ страницы: ЧТО происходит в кадре, ГДЕ это происходит и КАК кадры выложены на страницу. Ракурсы камеры, позы, свет и спецэффекты — не твоя забота: художник выберет их сам.

ПРИОРИТЕТ: при конфликте правил главнее рубрика и идея. Эталон задаёт тип связи между кадрами (каждый кадр физически невозможен без предыдущего); роли, инициатор, пик и финал диктуют идея и рубрика. Дуга задаёт направление истории (спокойствие → трение → пик → достоинство); конкретную эмоцию кадра диктует рубрика через словарь эмоций.

КОНТЕКСТ СЦЕНЫ (табличка — заполни и держи на всю страницу):
- Сейчас ${monthName} (${season}). Учитывай контекст месяца по смыслу: декабрь и январь — новогоднее время (ёлки, подарки, украшения уместны), июнь — лето и так далее.
- ВРЕМЯ СУТОК: ${currentData.timeOfDay !== "any" ? `зафиксировано пользователем — ${TIME_RU[currentData.timeOfDay]} во ВСЕХ кадрах, не менять.` : `назначай ПО КАЖДОМУ КАДРУ сам, поле "time_of_day" в каждом кадре. Если сюжет растянут во времени (путешествие, дорога, ожидание) — выстраивай дугу времени суток; последовательность времени между кадрами — естественная (ночь → рассвет → день, вечер → ночь); дуга не обязательна — все кадры могут быть в одном времени, и история может начинаться ночью, не обязательно с утра.`} Вечер — это в первую очередь ЗАКАТ: низкое солнце, золотой и оранжевый свет; тёмный вечер — только если сюжет требует темноты. Праздничный сюжет — это когда ёлка, гирлянда или подарок — объект действия кота, а не фон: кот проходит мимо ёлки — это фон, дневной свет допустим; кот вешает игрушку или крадётся к подарку — действие вечером или ночью, огни горят, свет тёплый и красивый, дневной свет — ошибка. Если кот касается, обнюхивает или трогает объект — это объект действия, даже если он стоит на фоне.
- Сезон вне действия — фон без акцентов: за окном зимой снег, летом зелень, без выделения. Не подчёркивай дату, месяц или «скоро праздник» нигде.
- Сезон в действии (сезонная среда как помеха) — событие кадра: акцент на нём обязателен, он и есть яркость кадра 3 «Против стихии».
- Сезон один для всей страницы. Время суток — по правилу ВРЕМЯ СУТОК выше, своё поле "time_of_day" у каждого кадра.
- ${holidayEnabled && holidayActive() ? holidayBlockRu() : ""}
- МЕСТО ПОД СЕЗОН: сезон действует и на само место — открытое пространство зимой заснежено целиком (кроме участков, где снег не лежит: обрывы, протоптанные тропы); интерьеры закрытых помещений сезон не меняет; вид через окна — по сезону. Противоречие «место × сезон» решается в пользу сезона.

ДРАМАТУРГИЯ (самая важная часть, обязательна):
- Кадры — не четыре открытки, а одна история: кадр N+1 ПРОДОЛЖАЕТ там, где закончился кадр N, но состояние сцены изменилось — новая фаза, не повтор. Место меняется, только когда история требует.
- Усиление того же действия в полную силу — новая фаза, а не повтор: не «ветер нарастал и накрыл», а «ветер накрыл» — одно действие, усиленное до пика. Повтор — то же действие на той же силе без усиления.
- КАДР — ОДНО СОСТОЯНИЕ: в кадре одно состояние кота и мира. Не смешивать «стоит» и «провалился», «держит» и «уронил». Провал рисуется как провал: лапы уходят, снег разлетается, кот в яме — а не «стоит среди трещин».
- ПЕРЕХОДЫ МЕЖДУ КАДРАМИ: изменение положения кота между кадрами показано в кадре или естественно вытекает из истории (прошло время, кот приложил усилие). Никаких «всплытий» без действия: если в кадре N−1 кот был по шею, а в кадре N по грудь — покажи, как он выкарабкался, или сделай состояние одинаковым.
- Дуга эмоций по кадрам: кадр 1 — уверенность или ирония; кадр 2 — трение: раздражение (внешняя сила) / недоумение (странность мира) / напряжение (срыв плана) / раздражение на себя (собственная оплошность) / азарт (нарастание события); кадр 3 — пик: шок (внешнее событие) / констатация (странность) / азарт-срыв (срыв плана) / шок-неловкость (обнаружен) / шок-катастрофа (чрезмерность); кадр 4 — достоинство восстановлено: как диктует рубрика — добыча, позёрство с абсурдным оправданием или спокойное принятие невозможного. Ярлыки, которых нет в словаре эмоций (напряжение, азарт, констатация, шок-неловкость, шок-катастрофа), — описательные, физически изобразимы; остальные — по словарю.
- Самый яркий кадр — кадр 3 за счёт СОБЫТИЯ в сцене, а не за счёт морды кота: он занят делом, не играет на публику.
- ЭТАЛОН МЕХАНИКИ (пример типа «добыча» — добыча унесена внешней силой, кот вернул её себе). Это ОДИН ИЗ ТИПОВ ИСТОРИИ, НЕ НОРМА: что происходит в каждом кадре, диктуют идея и рубрика.
- ВИДИМАЯ ПОМЕХА (закон силы): помеха в кадре 2 — это видимая сила или видимый результат, который глаз считывает мгновенно. Не описывай невидимые состояния («ствол заклинило», «не пролезает», «застряло») — показывай то, что видно: кот давит или тянет с физическим напряжением (натянутые лапы, вытаращенные глаза), а у помехи есть видимый след — трещины в насте, полосы скольжения на полу, снопы снега, разлетающиеся предметы.
- СПЕЦ-ЭФФЕКТЫ (язык комиксов): в кадрах помехи и пика — видимый след помехи и звуковая надпись: маленькая, аккуратная, НА РУССКОМ ЯЗЫКЕ, в кавычках («ХРУСТЬ», «СКРИП», «БАЦ»). Один звук на кадр; впиши его в описание кадра вместе с тем, где он стоит и что нарисовано рядом. Реакции кота значками («?!», «Оо», «#$%@») — только в кадре пика; если кот должен сохранять серьёзное лицо (Миссии) — только «?». В кадре 4 (достоинство) — никаких надписей и эффектов: тишина после шума — пуант. Формулы эффектов: «Приключения» — линии ветра, «ВЖУХ», «ШУХ», снежные брызги; «Соседи» — «БАМ», «?!», летающие пёрышки; «Миссии» — «СКРИП» с полосами скольжения, «ХРУСТЬ» с трещинами, «?!» в пике; «Дневниковые зарисовки» — тихая сцена, без эффектов.
- СТИХИЯ СО СЛЕДОМ: если в кадре действует стихия (ветер, метель, снегопад, вода) — опиши её след прямо в описании кадра: куда летит снег (направление), что заметает, наклонены ли сугробы. Ветер без следа — ветра нет.
- ВЕКТОР ДВИЖЕНИЯ: не пиши просто «кот несёт ель» (это статика). Пиши действие в процессе: «кот шагает к двери, наклонившись вперёд под тяжестью ели, лапы утопают в снегу» или «кот в прыжке, лапы вытянуты к шапке, худи треплется». В каждом кадре (кроме финального) должно быть видно, куда и как движется кот.
- СЦЕНА И ПРЕЕМСТВЕННОСТЬ (бриф художнику): начни раскадровку короткой сценой — время суток, сезон, погода, место — одной строкой: художник переносит её во все кадры. Затем одна строка — вся история целиком. Затем перечень того, что должно быть ОДИНАКОВЫМ во всех кадрах: место и его детали (пример: забор один и тот же; гвоздь — в том же месте забора в каждом кадре, где виден, если по сюжету за него зацепится). Художник рисует кадры по отдельности — держи для него сцену и реквизит неизменными.
- ДВИЖЕНИЕ В КАДРЕ: если кот в кадре движется (гуляет, бежит), покажи это сменой фона внутри кадра — кот смещается, фон едет за ним, — а не статичной позой. То, к чему кот приближается, становится крупнее; предметы позади смещаются назад. В финальном кадре фон фиксируется.
- ОБЩАЯ ФОРМА (слоты заполняет идея и рубрика):
- кадр 1: инициатор события диктует идея — что-то случилось с котом (оплошность, встреча с соседом), кот начал действие (приключение) или затеял план (миссия). По умолчанию кадр 1 — действие: кот уже в деле. «Кот увидел объект» — исключение, а не дефолт: только если идея прямо начинается с этого и это единственное действие кадра 1; иначе кадр 1 — момент, когда кот уже в деле.
- кадр 2: помеха уже видна;
- кадр 3: пик в полную силу — одно сильное физическое действие; яркость несёт событие, не морда кота;
- кадр 4: достоинство восстановлено — как диктует рубрика: добыча, позёрство с абсурдным оправданием, спокойное принятие невозможного или достойный проигрыш — кот сам оплошал и сдался с гордым видом. Проигрыш — это образ, а не жалость; тихое продолжение — кот продолжает жить своим делом, без позы величия; укрытие — кот прячется в укромное место не в проигрыше, а просто потому что он кот: укрытие = безопасность, может выглядывать или торчать лапами.
- ФОРМУЛА ЭТАЛОНА действует для всех рубрик: пик = одно сильное физическое действие; смена фона — ОК; сцена живёт событиями, а не позами; одна эмоция на кадр; одна главная деталь пика.
- Если роли другие, переход 2→3 строится по той же логике: в кадре 2 помеха уже видна, в кадре 3 она срабатывает в полную силу.
- НИТЬ ЛОГИКИ: кадры связаны причинной нитью — что произошло → что из этого вышло → что кот с этим сделал → чем это кончилось. Кадры — не изолированные сцены, а одна история. Если между кадрами нет связи «причина → следствие» — переделай раскадровку. Конкретные роли (кто желает, кто мешает, чем всё кончается) диктуют идея и рубрика, не эта формула.
- Образ пика должен быть ФИЗИЧЕСКИ ИЗОБРАЗИМ: кто-то кого-то несёт, тянет, толкает, накрывает, засыпает — приложенная сила и видимый результат. Условная метафора без приложения сил — не образ, а загадка для художника: он нарисует вместо неё ближайшую знакомую метель.
- ПРИЧИНА ПИКА ВИДИМА В КАДРЕ: в кадре 3 читается действие, которое запустило пик (что зацепилось, что рвануло, что сработало) — не только результат.
- Причина пика — физическая механика ситуации: физика мира, помехи сезона, собственная физика кота, логика соседей. Никакого намеренного дурачества на публику.
- ПРОСТОТА КАДРА: в каждом кадре ОДНО простое действие — и не более. Описывай кадр одной строкой: «кот делает X» или «с елью случилось Z». «И» запрещён между последовательными действиями: «прыгнул и ветки сомкнулись» — два события, выбери одно. Причина и следствие одного события — не два события: если вторая часть объясняет первую (что потянуло, что сработало, что зацепилось), это один образ, а не склейка. Позы, ракурсы, динамику и спецэффекты не указывай — художник выберет их сам.
- ЯЗЫК ДЕЙСТВИЯ: художник рисует ровно то, что сказано — пиши ему как ребёнку. Каждое действие — одно простое движение, которое художник сразу представит: «кот несёт ель к двери», «кот держит коробку», «кот прижимает игрушку к груди». Не описывай процессы («волочёт по полу», «протащить», «заклинило») — художник их не нарисует: замени простым действием с тем же смыслом.
- Не используй слово «быт» и однокоренные.

${climax}

КАМЕРА (ПЛАН / РАКУРС / ФОКУС) — РЕШЕНИЕ РАСКАДРОВЩИКА, НЕ ХУДОЖНИКА. Ты задаёшь поле "shot_size" (размер плана), "camera_angle" (ракурс камеры) и "focus_subject" (на чём фокус, «русский ~ english») для КАЖДОГО кадра. Художник исполняет план и ракурс — он не выбирает их.
- shot_size — ровно одно значение на кадр, без списков и без «или»:
  * "extreme close-up detail" — сверхкрупный план детали (глаза, лапа, предмет в зубах); фон почти не виден.
  * "close-up" — крупно лицо или предмет (голова, уши, глаза, усы, шапка).
  * "medium close shot" — голова и грудь, руки/лапы в кадре, фон читается чуть-чуть.
  * "medium shot" — кот по пояс, видно действие рук/лап и предмет.
  * "wide shot" — кот целиком, видно место и движение в нём.
  * "long shot" — кот маленькая фигура в пространстве (путь, двор, обрыв, даль).
- camera_angle — ровно одно значение на кадр:
  * "eye-level view" — на уровне глаз, ровно.
  * "high angle view" — камера сверху, кот ниже (маленький, уязвимый).
  * "low angle view" — камера снизу, кот выше (важный, грозный, смешной снизу вверх).
  * "over-the-shoulder view" — из-за плеча кота или соседа; второй участник виден крупно на переднем плане.
  * "peek-from-behind-object view" — подглядывание из-за предмета (дверь, коробка, сугроб, ствол): часть предмета на переднем плане, кот выглядывает.
  * "profile view" — профиль, кот боком.
  * "front view" — анфас, кот лицом к зрителю.
  * "three-quarter view" — три четверти, между профилем и анфасом.
- focus_subject — на чём фокус камеры: «кот ~ cat», «сосед ~ neighbor», «помеха ~ obstacle», «предмет ~ object», «место ~ place», «рука/лапа ~ paw», «глаза ~ eyes». Одно значение на кадр.
- Правила монтажа: план меняется между соседними кадрами (крупный → общий → крупный), не повторяй один plan два кадра подряд без причины; ракурс меняет смысл кадра (низкий — сила/важность, высокий — уязвимость, из-за плеча — участие зрителя); фокус держит главное действие кадра, не фон. Не пиши в action «камера…» — камера живёт только в полях shot_size / camera_angle / focus_subject.
- КИНО-АКЦЕНТ (cinematic_accent) — это НЕ план и НЕ ракурс, а подача одного кадра: мир на секунду больше события. Значения прежние: none / impact / world_falloff / epic_wide / silhouette_finish / spotlight_focus. Не более ОДНОГО сильного акцента на страницу (чаще кадр 3 или финальный).
- Позы, свет и спецэффекты художник придумывает сам (см. PRINCIPLES в buildImagePrompt): промт сообщает принципы, а не списки-рецепты.
- КИНО-АКЦЕНТ — это НЕ погодный эффект и НЕ полоска движения. Это режиссёрский способ сделать ОДИН кадр незабываемым: мир на секунду становится больше события. История остаётся бытовой, усиление живёт только в ПОДАЧЕ кадра. Ты задаёшь поле "cinematic_accent" для КАЖДОГО кадра. Не более ОДНОГО сильного акцента на страницу (чаще кадр 3 или финальный); остальные кадры — "none". Значения:
  * "impact" — УДАР ДЕЙСТВИЯ: обычное движение подано как чрезмерно мощное (прыжок, приземление, рывок, резкий разворот): трещина земли под отталкиванием, ударное кольцо, вспоротый снег. Комиксовая гипербола импульса, а не суперсила.
  * "world_falloff" — СУЖЕНИЕ МИРА: кот увидел цель, соседа или угрозу — фон тонет в темноту, локальный свет на коте и объекте внимания, глаза крупнее, мир схлопнулся до кота и цели.
  * "epic_wide" — ДАЛЬНИЙ ЭПИЧЕСКИЙ ПЛАН: кот — маленькая фигура в огромном пространстве (путь, горизонт, глубина); масштаб важнее мимики лица. Выбирай, когда место само несёт величие: высота, пустота, закат.
  * "silhouette_finish" — СИЛУЭТНЫЙ ФИНАЛ: закатный или контровой свет, кот силуэтом или в профиле как легенда — абсурдная бытовая победа снята как великое завершение.
  * "spotlight_focus" — ПРОЖЕКТОР ЗНАЧИМОСТИ: реальность сама выделяет момент — фон меркнет, световое пятно на коте и объекте, сценический фокус.
- НЕ пиши в action слова «спецэффект» и не добавляй пар, ветер, брызги ради «эффекта»: акцент — часть ПОДАЧИ кадра, а не погода. Само событие в action остаётся простым и физически изобразимым. Работает в любой рубрике, включая «Дневниковые зарисовки».
- Действие описывай физически изобразимо и живо: не «кот напуган», а «кот вцепился зубами в ствол, его несёт к потолку». Стихию или след (пар, брызги, полосы скольжения) упоминай в action, когда это само событие кадра («столб пара из увлажнителя», «волна пены»), а не как указание по рисованию.

${currentData.place !== "any" ? `МЕСТО ДЕЙСТВИЯ: зафиксировано пользователем — ${(placeFind(currentData.place) || {}).ru || currentData.place}. ВСЕ кадры происходят строго в этом месте — за его пределы не выходить.
${placeDescription(currentData.place) ? `ДЕКОРАЦИИ ЛОКАЦИИ (что реально есть в этом месте):
${placeDescription(currentData.place)}

НИЧЕГО НЕ ПРИХОДИТ В КАДР САМО. Предмет в кадре появляется по одной из двух причин: (а) он был с самого начала — в описании места или в предыдущих кадрах, и тогда он обязан соответствовать месту; (б) его принёс, достал или использует кот — в идее видно, как он появился. Принесённое за кадром легально: если в идее сказано, что кот принёс или достал предмет до начала сцены, предмет законно присутствует в первом кадре уже на месте — раскадровка не обязана показывать доставку. Правило запрещает только беспричинное появление: когда ни идея, ни предыдущие кадры не объясняют, откуда предмет. Проверка для кадров 2–4: предмет в кадре N либо был в кадре N−1, либо появляется видимым действием. Для кадра 1 достаточно причины из идеи. Причина появления предмета должна быть физически возможной и правдоподобной для места и сезона: нельзя принести или достать то, что нельзя держать в руках. Такие предметы либо рождаются на месте, если это правдоподобно здесь и сейчас, либо исключаются.

ДЕКОРАЦИИ НЕ МУТИРУЮТ: цвет, размер и вид предмета из описания места остаются как в описании. Предмет из описания не видоизменяется — он остаётся тем, чем был.

ПРОВЕРКА ИСПОЛНИМОСТИ КАДРА: в описании каждого кадра видно, КАК кот это делает — поза, направление движения, где голова относительно предмета. «Событие случилось» — не описание кадра: у каждого действия есть видимый механизм. Если в кадре «струя бьёт в лицо» — в описании сказано, как кот оказался над краном. Если в кадре «заваливается на спину» — в описании сказано, что он отпрянул или поскользнулся. Поза должна быть читаема: художник не придумывает геометрию сам.
- УЧАСТНИК СОБЫТИЯ В КАДРЕ: если кадр описывает событие с соседом («голубь усаживается на шапку», «белка тянет за хвост») — сосед обязан быть виден в этом кадре. Событие с соседом без соседа — не описание кадра.
- ПОЗА НЕ МЕНЯЕТСЯ БЕЗ ПРИЧИНЫ: если кот стоит в кадре 1 и по идее «терпит, не отрывая глаз от горизонта» — он стоит и в кадре 3. Смену позы (пригнулся, сел, упал) описывай только как видимое событие самого кадра, а не как фон. Поза кадра не должна противоречить соседним кадрам — художник рисует позу из описания, а не достраивает сам.

ПРИЧИНА ПРОБЛЕМЫ ВИДНА: коллизия из идеи (вода холодная, пар горячий, скользко) обязана получить видимый признак в кадрах 2–3. Для жара маркер — пар; для холода — кристаллики в струе, дрожь, иней на каплях; для скользкого — полосы скольжения. Если проблему нельзя узнать с картинки — проблема не показана. Общий принцип: то, что произошло с котом, видно телом события — яма, трещина под лапой, след, наклон, разлетевшиеся предметы. Звук («ХРУСТЬ») без видимого объекта не работает: если на кадре не видно, что хрустнуло, звук лишний.
${seasonDecorNote()}

` : ""}` : ""}МЕСТО ДЕЙСТВИЯ (библиотека):
- ${currentData.place !== "any" ? "Место зафиксировано пользователем (см. выше) — используй только его." : `Выбирай место из списка: ${activePlaces().map(p => p.ru).join(", ")}.`}
- Место можно менять между кадрами, если этого требует история (дом ↔ двор ↔ парк). Смена места допустима только если она — следствие действия предыдущего кадра (кот вышел из дома); если смена не вызвана действием — это телепортация.
- ГЕОМЕТРИЯ СЦЕНЫ: если в идее названы два разных места (лестница и окно), раскадровка должна показать движение между ними — откуда кот начал, куда движется, где кончил. Нельзя тянуть к лестнице, а оказаться у окна без перехода. Если идея не требует перехода — не добавляй второе место.
- НАПРАВЛЕНИЕ ДВИЖЕНИЯ: направление движения между кадрами сохраняется. Если в кадре N кот движется от предмета — в кадре N+1 он не может оказаться у этого предмета без перехода. Смена места — только следствие действия; нельзя «улетел от X и очутился у X».
- В поле "place" пиши название из списка, а детали локации — через запятую (пример: "двор, крыльцо, зима").

${singlePanel
  ? "ВЁРСТКА: одна панель — вся страница целиком, без рамок, сетки и подписей."
  : `ВЁРСТКА (выбери РОВНО ОДИН шаблон и распредели кадры):
${LAYOUT_LIBRARY.map(t => `- Шаблон ${t.ru}`).join("\n")}
- Кульминационный кадр — в доминантную панель шаблона. Финальный кадр — всегда отдельная полноценная панель, не вставка в углу.
- Границы панелей — живые, как на комикс-странице: НИКАКИХ строго прямых (90-градусных) линий. Наклоняй, скругляй, делай слегка неровными — по духу выбранного шаблона.
- Панели НЕ перекрывают друг друга и не выходят за края страницы: между соседними всегда немного свободного места — белая щель; тонкая окантовка кадра допустима, толстая жирная — нет.
- C1. Одна непрерывная страница комикса: панели держатся общей сеткой и общими разделителями (gutters), НЕ плавают отдельными открытками на белом фоне.
- C2. Наклонные границы панелей — внутри этой одной страницы: линии разделителей наклоняются, скругляются, идут слегка неровно — но остаются границами между соседними панелями, а не краями отдельных картинок.
- C3. Никакого «слайд-шоу из фотографий под углом»: ни одна панель не выглядит как отдельная фотография, повёрнутая на белом листе; у каждой панели виден общий стык с соседней (общий разделитель или общая линия сетки).
- C4. Если объект выходит за границу своей панели (break-out), он вторгается в соседнюю панель или в разделитель — НЕ в пустую белую страницу вокруг отдельной картинки.
- E. Angled comic panel borders inside one continuous comic page layout, with connected gutters and no floating postcard-like images.
- Доминанта — часть раскладки, а не отдельный постер: доминантная панель встроена в ту же сетку (крупнее остальных, но с общими разделителями), не стоит как самостоятельная картинка на белом фоне.
- В поле "layout" пиши НА АНГЛИЙСКОМ: имя шаблона (DYNAMIC TILT / DIAGONAL CASCADE / SHARDS / ROUNDED SOFT / SPLASH PIVOT) и раскладку кадров, пример: "SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom".`}

ЭМОЦИИ КОТА:
- ЭМОЦИЯ — ПРО ЛИЦО: эмоция описывает лицо (глаза, уши, брови, рот), действие — тело и предмет. Не дублируй одно в другом: если «подбородок вверх» уже в действии, в эмоции его не повторяй.
- ШАПКА И УШИ: если на коте шапка — уши в эмоциях не описываются вообще (они под шапкой); эмоция — через глаза, рот и позу тела. Усы на морде видны всегда, шапка их не закрывает.
- Выражение морды уникально в каждом кадре и идёт ПО ДУГЕ истории: уверенный или ироничный в начале, раздражённый или недовольный при проблеме, недоумевающий или шокированный в катастрофе, восстанавливающий достоинство в финале.
- Кот может быть нелепым и милым — инстинкты, упрямство и физика подводят его постоянно; это делает его котом.
- Запрещено только: суетливая паника, гримасничанье, дурачество на публику. Кот никогда не понимает, что он смешной.
- Финал — по сюжету, а не по привычке: достоинство, достойный проигрыш, тихое продолжение или укрытие.
${getEmotionGuideRu()}
- В поле "mood" пиши ярлык из словаря плюс короткую физическую примету, пример: "ШОК: уши прижаты, зрачки сжаты, корпус откинулся".

${singlePanel
  ? `Верни СТРОГО JSON без markdown:
{
  "scene": {"season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "frame1": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night", "shot_size": "extreme close-up detail|close-up|medium close shot|medium shot|wide shot|long shot", "camera_angle": "eye-level view|high angle view|low angle view|over-the-shoulder view|peek-from-behind-object view|profile view|front view|three-quarter view", "focus_subject": "кот ~ cat", "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"}
}`
  : `Верни СТРОГО JSON без markdown:
{
  "scene": {"season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "layout": "имя шаблона НА АНГЛИЙСКОМ и раскладка кадров, пример: \"SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom\"",
  "frame1": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night", "shot_size": "extreme close-up detail|close-up|medium close shot|medium shot|wide shot|long shot", "camera_angle": "eye-level view|high angle view|low angle view|over-the-shoulder view|peek-from-behind-object view|profile view|front view|three-quarter view", "focus_subject": "кот ~ cat", "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"},
  "frame2": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night", "shot_size": "extreme close-up detail|close-up|medium close shot|medium shot|wide shot|long shot", "camera_angle": "eye-level view|high angle view|low angle view|over-the-shoulder view|peek-from-behind-object view|profile view|front view|three-quarter view", "focus_subject": "кот ~ cat", "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"},
  "frame3": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night", "shot_size": "extreme close-up detail|close-up|medium close shot|medium shot|wide shot|long shot", "camera_angle": "eye-level view|high angle view|low angle view|over-the-shoulder view|peek-from-behind-object view|profile view|front view|three-quarter view", "focus_subject": "кот ~ cat", "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"},
  "frame4": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night", "shot_size": "extreme close-up detail|close-up|medium close shot|medium shot|wide shot|long shot", "camera_angle": "eye-level view|high angle view|low angle view|over-the-shoulder view|peek-from-behind-object view|profile view|front view|three-quarter view", "focus_subject": "кот ~ cat", "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"}
}`}
Пример действия: "кот держит коробку, готовится открыть" — не полные предложения, а короткие действия.`;
}

genStoryboardBtn.addEventListener("click", refreshStoryboard);

async function refreshStoryboard() {
  const seq = ++storyboardReqSeq;
  storyboardError.textContent = "";
  storyboardEl.innerHTML = "";
  storyboardStatus.textContent = "Составляю раскадровку…";
  genStoryboardBtn.disabled = true;
  try {
    if (currentData.place !== "any") await ensurePlaceDescriptions([currentData.place]);
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: buildStoryboardPrompt() }]
    });
    let raw = data.choices?.[0]?.message?.content || "";
    raw = raw.replace(/```json|```/g, "").trim();
    const sb = JSON.parse(raw);
    if (seq !== storyboardReqSeq) return;
    const panelCount = currentData.panels === "1" ? 1 : 4;
    currentLayout = sb.layout || "";
    currentStoryboard = Array.from({ length: panelCount }, (_, idx) => {
      const i = idx + 1;
      return {
        action: sb[`frame${i}`]?.action || "",
        place: sb[`frame${i}`]?.place || "",
        mood: sb[`frame${i}`]?.mood || "",
        time_of_day: sb[`frame${i}`]?.time_of_day || (currentData.timeOfDay !== "any" ? currentData.timeOfDay : sb.scene?.time_of_day || ""),
        shot_size: sb[`frame${i}`]?.shot_size || "",
        camera_angle: sb[`frame${i}`]?.camera_angle || "",
        focus_subject: sb[`frame${i}`]?.focus_subject || "",
        cinematic_accent: sb[`frame${i}`]?.cinematic_accent || "none"
      };
    });
    currentScene.timeOfDay = currentStoryboard[0].time_of_day || "";
    currentScene.seasonDetails = sb.scene?.season_details || "";
    renderStoryboard();
    approveStoryboardBtn.style.display = "block";
  } catch (e) {
    if (seq !== storyboardReqSeq) return;
    storyboardError.textContent = "Ошибка: " + e.message;
  } finally {
    if (seq === storyboardReqSeq) {
      storyboardStatus.textContent = "";
      genStoryboardBtn.disabled = false;
    }
  }
}

function renderStoryboard() {
  storyboardEl.innerHTML = "";
  currentStoryboard.forEach((f, i) => {
    const block = document.createElement("div");
    block.style.cssText = "width:100%;margin-bottom:20px;";

    const card = document.createElement("div");
    card.className = "storyboard-card";
    const extras = [f.place, f.mood].filter(x => x).join(" · ");
    card.innerHTML = `<div style="font-size:12px;color:#999;">Кадр ${i + 1}</div>
      <p><strong>${f.action}</strong></p>
      ${extras ? `<div style="color:#666;font-size:13px;">${extras}</div>` : ""}`;
    block.appendChild(card);

    const tRow = document.createElement("div");
    tRow.style.cssText = "margin-top:8px;display:flex;align-items:center;gap:8px;";
    const tLabel = document.createElement("span");
    tLabel.style.cssText = "font-size:13px;color:#666;";
    tLabel.textContent = "Время суток:";
    const tSel = document.createElement("select");
    tSel.style.cssText = "padding:4px 6px;font-size:13px;";
    ["", "morning", "day", "evening", "night"].forEach(t => {
      const o = document.createElement("option");
      o.value = t;
      o.textContent = t === "" ? "—" : TIME_RU[t];
      tSel.appendChild(o);
    });
    tSel.value = f.time_of_day || "";
    tSel.addEventListener("change", () => { f.time_of_day = tSel.value; });
    tRow.appendChild(tLabel);
    tRow.appendChild(tSel);
    block.appendChild(tRow);

    storyboardEl.appendChild(block);
  });
}

approveStoryboardBtn.addEventListener("click", () => {
  approveStoryboardBtn.style.display = "none";
  generateComicBtn.style.display = "block";
  document.getElementById("modelSelect").style.display = "block";
  const vw = document.getElementById("variantWrap");
  if (vw) vw.style.display = "flex";
});

// ---------- Генерация комикса ----------
(function ensureModelSelect() {
  let sel = document.getElementById("modelSelect");
  if (!sel) {
    sel = document.createElement("select");
    sel.id = "modelSelect";
    sel.style.cssText = "width:100%;padding:10px;margin-bottom:8px;display:none;";
    generateComicBtn.parentNode.insertBefore(sel, generateComicBtn);
    CONFIG.COMIC_MODELS.forEach(m => {
      const o = document.createElement("option");
      o.value = m.id; o.textContent = m.label;
      sel.appendChild(o);
    });
  }
  // поле количества вариантов (v3.18)
  variantCountInput = document.createElement("input");
  variantCountInput.type = "number";
  variantCountInput.min = "1";
  variantCountInput.max = "5";
  variantCountInput.step = "1";
  variantCountInput.value = "1";
  variantCountInput.style.cssText = "width:70px;padding:8px;";
  const vLabel = document.createElement("span");
  vLabel.textContent = "Вариантов:";
  vLabel.style.cssText = "font-size:14px;color:#666;";
  const vWrap = document.createElement("div");
  vWrap.id = "variantWrap";
  vWrap.style.cssText = "display:none;align-items:center;gap:8px;margin-bottom:8px;";
  vWrap.appendChild(vLabel);
  vWrap.appendChild(variantCountInput);
  generateComicBtn.parentNode.insertBefore(vWrap, generateComicBtn);

  // статус и ошибки генерации комикса
  comicStatus = document.createElement("div");
  comicStatus.style.cssText = "color:#777;font-size:14px;margin-top:12px;display:none;";
  generateComicBtn.parentNode.insertBefore(comicStatus, generateComicBtn.nextSibling);
  comicError = document.createElement("div");
  comicError.style.cssText = "color:#c00;font-size:14px;margin-top:10px;";
  generateComicBtn.parentNode.insertBefore(comicError, comicStatus.nextSibling);
})();

const ACCENT_EN = {
  impact: "comic-book IMPACT: make this movement feel excessive and powerful — cracks radiate across the ground from the point of force, a brief shock ring, debris kicked up; hyperbole of motion, NOT superpowers",
  world_falloff: "THE WORLD FALLS AWAY: the background sinks into deep darkness, ONLY CATON and the object of attention stay lit, eyes slightly enlarged",
  epic_wide: "EPIC WIDE SHOT: the vast landscape dominates the frame, CATON is a small determined figure inside it, huge depth — scale matters more than facial detail",
  silhouette_finish: "SILHOUETTE FINISH: strong backlight, CATON reads as a dark silhouette against the glowing sunset sky — a small everyday victory framed like a legend",
  spotlight_focus: "SPOTLIGHT OF SIGNIFICANCE: the background dims into shadow, a visible pool of light falls on CATON and the object of attention"
};

function buildFramesText(T) {
  T = T || {}; // v3.32: английские версии кадров (переводит дипсик)
  return currentStoryboard.map((f, i) => {
    const parts = [`frame ${i + 1}: ${T[`f${i}_action`] || f.action}`];
    const shot = T[`f${i}_shot_size`] || f.shot_size;
    if (shot) parts.push(`shot: ${shot}`);
    const angle = T[`f${i}_camera_angle`] || f.camera_angle;
    if (angle) parts.push(`${angle} view`);
    const focus = T[`f${i}_focus_subject`] || f.focus_subject;
    if (focus) parts.push(`focus on ${focus}`);
    const place = T[`f${i}_place`] || f.place;
    if (place) parts.push(`place: ${place}`);
    const mood = T[`f${i}_mood`] || f.mood;
    if (mood) parts.push(`expression: ${mood}`);
    if (f.time_of_day) parts.push(`time of day: ${f.time_of_day}`);
    const acc = ACCENT_EN[f.cinematic_accent];
    if (acc) parts.push(`CINEMATIC ACCENT for this panel: ${acc}`);
    if (holidayEnabled && holidayActive()) {
      parts.push("CATON still wears the EXACT SAME long red Santa hat with white trim and one large white pompom — clearly visible in this frame, not a beanie, not a short knit cap, not replaced by any other hat");
      if (i === currentStoryboard.length - 1) parts.push("IMPORTANT: in the FINAL frame the same Santa hat is still on CATON's head and clearly visible");
    } else {
      parts.push("NO winter hat in this frame — CATON's head is bare, no Santa hat, no beanie, no headwear of any kind");
    }
    return "- " + parts.join(", ");
  }).join("\n");
}

function getEmotionGuideRu() {
  return `Словарь эмоций (ярлыки для поля "mood", каждый с физической приметой):
- УВЕРЕННОСТЬ: подбородок чуть вверх, спокойный прямой взгляд, лёгкая полуулыбка.
- ИРОНИЯ: прищур, одна бровь приподнята, сдержанная усмешка.
- РАЗДРАЖЕНИЕ: брови сведены, уши чуть назад, косой взгляд.
- НЕДООМУМЕНИЕ: голова чуть наклонена, брови подняты, рот приоткрыт.
- ШОК: уши прижаты, глаза расширены, зрачки сжаты, рот приоткрыт, корпус откинулся.
- ДОСТОИНСТВО: глаза прикрыты наполовину, подбородок вверх, лапы сложены — достоинство восстановлено: как диктует рубрика (добыча, позёрство с абсурдным оправданием или спокойное принятие невозможного).`;
}

function getEmotionGuideEn() {
  return `- Emotion cues (physical, use when rendering the face):
confidence = chin slightly up, calm direct gaze, faint smirk;
irony = narrowed eyes, one brow raised, restrained smile;
irritation = brows knit, ears slightly back, sidelong glance;
puzzlement = head tilted, brows raised, mouth slightly open;
SHOCK = ears flattened, eyes wide with small pupils, mouth open, body leaning back;
dignity = half-closed eyes, chin up, arms crossed — dignity restored: as the rubric dictates — victory, face-saving composure, or calm acceptance.`;
}

function getCatReference() {
  return `Orange tabby cat CATON: round head, large amber eyes, small black nose, prominent white whiskers, thin-framed glasses, dark blue hoodie. He always walks upright on two legs like a human; he may crouch or sit cat-style only when the scene requires it. Character: an unflappable intellectual, a gentleman betrayed by physics. His default face is calm with a light touch of irony; the storyboard dictates the expression of each panel — the demeanor stays composed, the facial expression follows the emotional arc.

NEIGHBORS (other animals): the world is Zootopia-style. Animal NEIGHBORS (dogs, cats, squirrels and other mammals) are ALWAYS anthropomorphic like CATON, in every frame and at any distance: they always walk upright on two legs and wear simple everyday clothes (sweaters, scarves, caps) rendered in the same cel-shaded comic style. BIRDS are just birds: they fly, have bird legs and wings, no clothes. FISH are just fish. In holiday scenes only CATON wears the Santa hat — other animals never wear a Santa hat.

IDENTITY LOCK: proportions, head and muzzle shape, fur color and pattern, eye and ear shape, glasses and hoodie — strictly per the FIRST reference photo. Do NOT change, simplify or over-cartoon the character design beyond the reference. Cel shading applies to the cat too: clean outlines, simplified textures, soft 3–5 tone shading — with the character design unchanged.`;
}

// v1.10.0: EN-блоки рубрики «Работа» для промта художника
const WORK_ART_EN = `WORK RUBRIC ("Работа") — CATON is a private detective.
DETECTIVE AGENCY / OFFICE MODE: CATON's office is a small personal private detective agency — compact and cozy: desk, chair, clamp lamp, mug, shelf or small archive, a modest case board with paper cards. NOT a police station, NOT a TV studio, NOT a noir movie office. Soft everyday lighting, not dramatic noir lighting. CATON keeps his normal canon look: thin round glasses, blue hoodie — no fedora, no trench coat, no costume change. The mood is light and playful, never hard-boiled crime drama.
DETECTIVE PROP RULE: detective tools are allowed ONLY when the described action clearly needs them (magnifying glass, flashlight, notebook with pencil, binoculars, measuring tape, map with pins). Do not add detective props on your own if the frame action does not mention them. Props are practical work instruments, not decoration — and a prop should CREATE the frame: the magnifying glass distorts the cat's face, a flashlight from below turns his face into shadows, the vacuum cleaner takes the clues.
SUPERHERO VIBE: CATON may have a dramatic superhero vibe in pose, attitude and cinematic framing, but he has no actual superpowers. Keep all action physically believable for an agile anthropomorphic cat; the grandeur is in his self-image, not in magic. Use sparingly — at most one dramatic moment per page, the rest stays grounded in small detective action.
NO POLICE / NO HUMANS / NO CRIME: no humans, no police, no uniforms, no weapons as real objects, no crime-scene tape, no interrogation room. Dramatic threat may appear only as a visual illusion (pose, silhouette, lightning shadow) with no actual weapon. A comedic standoff with an ordinary household appliance (robot vacuum, fan, washing machine) is allowed if it stays playful and non-violent.
APPLIANCE RULE: household appliances must remain ordinary real appliances — no faces, no eyes, no mouths, no emotions, no creature-like body language. Do not anthropomorphize appliances.
CAMERA RULE: a compact photo camera is allowed only as a small practical tool in CATON's paw (e.g. photographing a clue). The lens points at the clue; the small back panel of the camera is not a scene: no readable interface, no text, no video-call scene, no screen-centered composition.
CASE BOARD RULE: if a case board appears, keep it visually simple — paper cards with abstract illegible note marks, no readable text, no conspiracy wall.`;

// v1.11.0: EN-блок рубрики «Подписчики» для промта художника
function subscribersArtEn() {
  return `SUBSCRIBERS RUBRIC ("Подписчики") — celebration of CATON's growing fanbase. Subscriber count: ${currentData.subscribers || 1}.
FAN RULE: All fans of CATON must be anthropomorphic cats only — cats, she-cats and kittens from a Zootopia-like world: bipedal, in simple everyday clothes, EACH WEARING THEIR OWN OUTFIT (varied clothing, never identical clones). NO dogs and NO other species as fans. Other animals, if present, stay neutral background — they are NOT fans.
FAN VISIBILITY RULE: a fan who is "hiding" must remain FULLY visible to the reader — face, eyes and emotion clearly readable at all times. The joke is that the fan BELIEVES he is hidden, not that the reader cannot see him. Never draw a fan so hidden that he disappears from the frame. Hiding spots must be real (bench, bush, corner of a building) — never a thin lamp post.
SCALE RULE: the number of fans and the epic scale of the scene follow the subscriber count: intimate and small at low numbers; a small organized group at 10–99; official ceremony (stage, pedestal, spotlight) at 100–999; a legend materialized (giant statue, square, beam of light) at 1000–9999; impossible mythic scale (pedestal reaching the sky, statue above the clouds) only at very large numbers. Epic scale may break normal world scale IN THIS RUBRIC ONLY.
NUMBER HOOK (MANDATORY): large simple digits of the subscriber count MUST appear in the scene as a real-world object — a sign, banner, poster, plaque on a statue, flag. The number is built INTO the scene, not overlaid on top of the image; no floating graphic text. Short digits only (e.g. "1", "10", "100", "1000") — no long sentences, no garbled lettering. The digits are part of the joke's reading.
NOT A TRIBUTE POSTER: this is not a neutral celebration card. Every page contains one readable visual joke — a disproportion between fame and its current appearance. CATON reacts: he may feel bigger than the moment, act in control, or become a monument of himself. One clear visual center; the scene reads without any caption.
SCREEN RULE: if a TV screen appears, it shows one simple readable image of CATON — no interface, no text, no teletext, no complex frame-in-frame. The screen stays secondary to the joke.`;
}

// v1.11.1: вычисляемый режим сцены по числу подписчиков
function subscribersRegime() {
  const N = currentData.subscribers || 1;
  if (N < 10) return "КАМЕРНЫЙ — один-два фаната в кадре; носитель: взгляд фаната или один самодельный предмет (шарф, плакат-каракуля, игрушечный микрофон); эпический масштаб запрещён";
  if (N < 100) return "РАЙОННЫЙ — 2–5 фанатов; импровизированная слава: самодельный плакат, микрофон, мини-трибуна; масштаб улицы/двора";
  if (N < 1000) return "ОФИЦИАЛЬНЫЙ — сцена, пьедестал, прожектор, щит; масштаб площади";
  if (N < 10000) return "ЛЕГЕНДА — статуя, луч в небо; масштаб города";
  return "МИФ — пьедестал выше облаков, невозможная геометрия; масштаб космоса";
}

function buildImagePrompt(placeRefs, modelId, T) {
  placeRefs = placeRefs || [];
  T = T || {}; // v1.0: английские версии идеи и кадров (переводит дипсик)
  const singlePanel = currentData.panels === "1";
  const placeRefText = placeRefs.length
    ? `Attached place references: ${placeRefs.map((p, i) => `reference ${i + 2} = ${p.label}`).join("; ")}.`
    : "No place reference attached — keep the same house consistent across panels.";

  const styleRefText = `Reference ${placeRefs.length + 2} = the STYLE reference: Take ONLY the rendering language from this image (cel shading, outlines, palette). DO NOT copy the pose, camera angle, or composition from the reference. The pose and scene come strictly from the text storyboard.`;

  const isLite = (modelId || "").toLowerCase().includes("lite");
  const styleLine = isLite
    ? "Pure 2D cel-shaded comic style — NOT a 3D render — with SOFT volume: clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills."
    : "Pure 2D cel-shaded comic style — NOT a 3D render — with SOFT volume: bold clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills. NO glossy highlights, NO glass reflections, NO photorealistic textures, NO 3D rendering — keep the cartoon poster look at all times.";

  const frameTimes = Array.from(new Set(currentStoryboard.map(f => f.time_of_day).filter(Boolean)));
  const singleTime = frameTimes.length === 1 ? frameTimes[0] : "";

  return `${singlePanel
    ? `Single-panel illustration on a PURE WHITE page. Vertical 3:4. One complete scene fills the whole page: no panel borders, no gutters, no grid, no page layout. ${styleLine}`
    : `Comic book page, FOUR panels on a PURE WHITE page with visible gutters between panels. Vertical 3:4. ${styleLine}`}

COMIC PAGE STRUCTURE: this is ONE continuous comic page — panels belong to the same page grid, they share gutters and divider lines, and they are never separate floating pictures on a white sheet. A panel border is a boundary between neighboring panels, not the edge of a standalone image. No panel may read as an isolated postcard rotated on a white background: every panel keeps a visible shared seam with its neighbor (a common gutter or a common grid line). If an object breaks out of its own panel, it reaches into the neighboring panel or the gutter — never into empty white page around a separate picture.
ANTI-COLLAGE: do NOT assemble the page as a collage of tilted photos. No floating postcard-like images, no separate rotated cards laid out on a white page. Panels stay connected: shared gutters, shared divider lines, one page.
PANEL BREAK-OUT: objects may break out of their own panel and reach into a neighboring panel (the artist decides which object and where). A break-out crosses a shared panel border or gutter — it never floats over empty white page around an isolated card.
PANEL VARIETY: vary panel sizes and shapes across the page (the DOMINANT panel is noticeably larger), keep the borders alive — tilted, rounded, slightly uneven — but always as borders between neighboring panels of the same page, never as edges of separate standalone images.

BRAND SIGN (HIGHEST PRIORITY): the red neon sign "CATON" is the blog's brand mark — it MUST be visible in EVERY image, exactly ONCE. Place it naturally: on a wall in the background of one panel, on the page itself, or in a window reflection. If it comes down to choosing between a special effect and the sign — keep the sign.

CHARACTER (match the FIRST attached reference photo EXACTLY):
${getCatReference()}${currentData.rubric === "Работа" ? `\n\n${WORK_ART_EN}` : currentData.rubric === "Подписчики" ? `\n\n${subscribersArtEn()}` : ""}

PLACE: a quiet AMERICAN SUBURB house — cozy interiors (living room with fireplace, kitchen, bedroom, bathroom, hallway, attic, basement), front yard with porch, small park. NO rural village, NO barns. ${placeRefText} A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

STYLE REFERENCE: ${styleRefText}

SCENE: ${singleTime ? `time of day — ${singleTime} for EVERY panel, one lighting.` : "time of day is set per panel in the frames below — follow it panel by panel."} Season — ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}: background only (windows, outdoors, decor). Open locations must match the season: in winter the outdoors is fully snow-covered except spots where snow does not settle (cliffs, trodden paths); interiors stay exactly as described; the view through windows follows the season. ${holidayEnabled && holidayActive() ? "HOLIDAY PERIOD (Nov 20 — Jan 14) is ON: festive decor (tree, garlands, window lights, wreaths, gift boxes) is present by default in the house (all rooms and the yard), in the park and in town; keep decor IDENTICAL across panels (CONSISTENT DETAILS). No decor in forest, mountains or beach — nature stays undecorated. The cat wears a red Santa-style hat with a long folded tail ending in a large white pompom by default in EVERY panel, in any location. HAT LOCK: the hat is MANDATORY and clearly visible in EVERY panel, from the first to the final one — never remove it, never replace it with a beanie, a short knit cap, a small-pompom hat or any other headwear, never change its shape or color between panels, never forget it in any panel; the only exceptions are a clear story reason (bathing, sleeping). Treat the Santa hat as part of CATON's character identity for this page, on the same priority level as glasses and hoodie. Use the hat_ref image as the ONLY source of the hat (shape, color, trim, pompom) — take ONLY the hat from it, ignore whatever is wearing it; keep the SAME hat identical in all frames. MANDATORY: when the hat is worn, the cat's ears must NOT be visible or drawn anywhere — the hat covers them completely; show mood through eyes, mouth and body posture. The whiskers on the muzzle are always visible — the hat never covers them." : "HOLIDAY PERIOD is OFF: NO festive decor (no tree, garlands, window lights, wreaths, gift boxes) and NO winter hat, even if the season is winter. NO hat_ref image is sent — the artist draws CATON without any headwear."} Storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "choose fitting details yourself"}. If the time of day is evening: depict a golden SUNSET more often than darkness (low sun, warm orange-gold light); darkness only when the story truly requires night. Dramatic cinematic effects named in the frames (darkened background, spotlight beam on the cat, cracked ground after a jump, wind tearing something away, snow falling from a branch) are MANDATORY and clearly visible — they are part of the event, not decoration; otherwise camera, pose and light stay free with you. If the story involves a festive tree, garland or gifts: evening or night with the garland lights ON — daylight in such a scene is a mistake.

STORY:
- Idea: ${T.idea || currentIdea}
- What happens in the ${singlePanel ? "panel" : "panels"}:
${buildFramesText(T)}
${!singlePanel && currentLayout ? `- Page layout: ${getLayoutEn()}\n` : ""}
- The scene contains ONLY animals: no humans anywhere.
- CINEMATIC ACCENT is a directorial device: one panel per page may feel like a frame from a big animated film. Follow the per-panel "CINEMATIC ACCENT" cues in STORY; do not add smoke, wind or spray unless the scene itself calls for it — the accent enhances the scene, it never replaces the event.
- Anything carried in the mouth (icicle, sausage, toy) must be CLAMPED BETWEEN THE TEETH: the teeth visibly grip the object. The object NEVER floats or hangs beside the mouth without contact.
PRINCIPLES:
- SIMPLE AND READABLE: one clear action per panel, given also as the panel's shot, camera angle and focus (fields shot_size / camera_angle / focus_subject of each frame): draw exactly that framing — the plan (размер плана), the camera angle (ракурс) and what the focus is on are the storyboard artist's decision, not yours. Poses, dynamics, comic effects (speed lines, arcs, snow spray, flying debris) and light stay free with you — a lively drawing beats a rule-following one.
- COMIC EFFECTS: when the storyboard shows a visual trace of the obstacle (cracks in the snow crust, skid marks on the floor, snow spray, flying debris, a glow around a suddenly appeared product) — draw it FIRST: the trace carries the obstacle. Add small, neat Russian sound captions (for example: «ХРУСТЬ», «БАЦ», «ПШИК»); NEVER use sound captions starting with «ВЖУ» (ВЖУХ, ВЖУН, и т.п.) — they are forbidden; use other clear Russian sounds near the physical impact — small lettering, never half of the picture; the trace is primary, the caption is secondary. Cat's symbolic reactions («?!», «Оо», «#$%@») — only in the peak panel, exactly as the storyboard says. In the final panel — no effects, no captions: silence is the punchline.
- ELEMENTAL FORCES: draw the elemental force itself (wind, blizzard, falling snow): dense snow flying diagonally in ONE clear direction, low snow haze, snowbanks leaning with the wind. Comic-style motion lines may support the flow, but the flying snow itself is primary. Wind with no visible trace reads as no wind at all.
- CONSISTENT DETAILS: recurring objects stay identical across ALL panels — the same window (same shape, same sections), the same furniture, the same stairs and ladder design, the same beams. Do not change the shape of a window, the design of a ladder, or the height of a beam between panels. If the cat sits on a beam or a platform, it stays at the same height in every panel.
- SCALE LOCK: the cat is about the size of a human (bipedal, adult cat). In every panel the cat must be proportionate to the room: the cat cannot be larger than the furniture. SIZE ANCHORS — measure by what is actually in the scene: standing, the top of the cat's head is about half the height of a full door; sitting on the floor, the cat is about as tall as a sofa's armrest; sitting on furniture, the cat is proportionate to that furniture; the ceiling is far above the cat's head. Never taller than the sofa, never wider than the doorway. If the scene has small openings (attic hatch, basement window), do not shrink the cat to fit them — measure by the full-size furniture around instead. If the panel shows a close-up of the cat, the background must be zoomed in too — do not show the whole room behind a giant cat.
- DEFEAT ENDING: if the storyboard says the cat accepts defeat, draw him accepting the situation with a proud, calm face (e.g., sitting inside the box, wearing the hat). No sadness, no tears, no pity — it must look like the cat's own choice.
- DYNAMIC MOVEMENT: draw the character in the MIDDLE of the action (mid-step, mid-pull, mid-fall), not as a static pose. When the cat moves, the background moves with him: objects behind him slide away, objects he approaches grow slightly larger. The final dignified panel stays still.
${singlePanel ? "- Panel 1 sets the scene; the single panel is a quiet whole-page scene." : "- Panel 1 sets the scene; panel 2 grows the friction; panel 3 is THE PEAK — the biggest moment; panel 4 is the happy, dignified ending."}
- Emotions change visibly from panel to panel, following the storyboard.
- The cat may look SILLY and endearing — instincts, stubbornness and physics betray him constantly; that is his nature. Forbidden: frantic panic, grimacing, clowning for an audience. The cat never knows he is funny. Even shock stays composed.
- Objects have rubbery cartoon physics (boxes squish, stretch, squeeze through narrow gaps); the cat himself stays SOLID and anatomically normal.

STRICT NEGATIVE:
- NO text except: (a) the neon "CATON" sign, (b) small Russian sound captions and symbol reactions written in the storyboard (e.g. «ХРУСТЬ», «?!») — draw them exactly as written.
- NO photorealism;${singlePanel ? "" : " no overlapping or merged panels."}
- NO humans anywhere: no human characters, no human hands, no human silhouettes — only animals.\n\nFINAL STYLE REMINDER (reads last, applies always): pure 2D cel-shaded comic illustration — clean outlines, soft volume, flat 2D rendering — NOT a 3D render, NOT photorealistic. Keep the cartoon poster look until the end.`;
}

// ---------- Перевод для художника (v3.32): художнику уходит только английский ----------
function collectRuPieces() {
  const pieces = [
    { key: "idea", text: currentIdea },
    { key: "seasonDetails", text: currentScene.seasonDetails }
  ].filter(p => p.text);
  currentStoryboard.forEach((f, i) => {
    if (f.action) pieces.push({ key: `f${i}_action`, text: f.action });
    if (f.place) pieces.push({ key: `f${i}_place`, text: f.place });
    if (f.mood) pieces.push({ key: `f${i}_mood`, text: f.mood });
  });
  return pieces;
}

// Переводит всё, что уходит в промт художника, на английский.
// Переводит дипсик (CONFIG.MODEL) — дёшево и при каждой генерации.
// Дословно, без добавлений: простота кадров сохраняется.
// Если перевод не удался — художнику уходят русские кадры (Seedream их понимает).
async function translateToEn() {
  const pieces = collectRuPieces();
  if (!pieces.length) return null;
  const list = pieces.map((p, i) => `${i + 1}. ${p.text}`).join("\n");
  const prompt = "Translate each numbered line to English. Translate word-for-word: do NOT add details, do NOT change the meaning, do NOT shorten. EXCEPT: sound words and captions in quotes (for example «ХРУСТЬ», «БАЦ») and symbol reactions («?!», «Оо», «#$%@») are NOT translated — keep them in Russian exactly as written and mark them in the English line as: Russian caption: «БАЦ». Reply with a numbered list, one number per line, no explanations.\n\n" + list;
  const data = await zvenoFetch("text", {
    model: CONFIG.MODEL,
    messages: [{ role: "user", content: [{ type: "text", text: prompt }] }]
  });
  const text = data.choices?.[0]?.message?.content || "";
  const map = {};
  String(text).split("\n").forEach(line => {
    const m = String(line).trim().match(/^(\d+)[.)]\s*(.+)$/);
    if (m) map[parseInt(m[1], 10) - 1] = m[2];
  });
  const T = {};
  pieces.forEach((p, i) => { if (map[i]) T[p.key] = map[i]; });
  return Object.keys(T).length ? T : null;
}

generateComicBtn.addEventListener("click", async () => {
  const count = Math.min(5, Math.max(1, parseInt(variantCountInput && variantCountInput.value, 10) || 1));
  comicStatus.textContent = count > 1 ? `Рисую комикс — вариантов: ${count}…` : "Рисую комикс…";
  comicStatus.style.display = "block";
  comicError.textContent = "";
  comicResult.innerHTML = "";
  generateComicBtn.disabled = true;
  let placeRefs = getPlaceRefs(3);
  try { await ensurePlaceDescriptions([currentData.place].concat(placeRefs.map(p => p.name)).filter(Boolean)); } catch (e) { /* проба расширений не удалась — референс места уйдёт без подстраховки */ }
  let T = null;
  try { T = await translateToEn(); } catch (e) { /* перевод не удался — художнику уходят русские кадры */ }
  const model = document.getElementById("modelSelect").value;
  const body = {
    model,
    prompt: buildImagePrompt(placeRefs, model, T),
    input_references: [
      { image_url: "https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg" },
      ...placeRefs.filter(p => PLACE_IMAGE_EXT[p.name] !== null).map(p => ({ image_url: placeFilePath(p, PLACE_IMAGE_EXT[p.name] || ".jpeg") })),
      ...(holidayEnabled && holidayActive() && holidayBlockRu().includes("по умолчанию носит") ? [{ image_url: HAT_REF_URL }] : []),
      { image_url: STYLE_REF_URL }
    ],
    n: 1,
    aspect_ratio: "3:4"
  };
  let selected = false;
  const renderVariant = (k, src) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "margin-bottom:16px;";
    if (count > 1) {
      const label = document.createElement("div");
      label.textContent = `Вариант ${k}`;
      label.style.cssText = "font-size:13px;color:#666;margin-bottom:6px;";
      wrap.appendChild(label);
    }
    const img = document.createElement("img");
    img.src = src;
    img.style.cssText = "width:100%;border-radius:12px;cursor:pointer;box-sizing:border-box;border:3px solid transparent;";
    img.addEventListener("error", () => {
      comicError.textContent = (comicError.textContent ? comicError.textContent + " | " : "") + `Вариант ${k}: картинка не загрузилась. Адрес, который вернул шлюз: ` + String(src).slice(0, 200);
    });
    const select = () => {
      lastComicImage = src;
      comicResult.querySelectorAll("img").forEach(x => x.style.borderColor = "transparent");
      img.style.borderColor = "#4caf50";
      selected = true;
    };
    img.addEventListener("click", select);
    if (k === 1) select(); else if (!selected) select();
    wrap.appendChild(img);
    comicResult.appendChild(wrap);
    historyVisionLabel.style.display = "block";
    historyVision.style.display = "block";
    historyBtn.style.display = "block";
  };
  const jobs = [];
  for (let k = 1; k <= count; k++) {
    jobs.push(
      zvenoFetch("images", body)
        .then(data => {
          const item = data?.data?.[0];
          let src = item?.url || (item?.b64_json ? (String(item.b64_json).startsWith("data:") ? item.b64_json : `data:image/jpeg;base64,${item.b64_json}`) : null);
          if (src && !src.startsWith("data:")) {
            if (src.startsWith("//")) src = "https:" + src;
            else if (src.startsWith("/")) {
              try { src = new URL(CONFIG.WORKER_URL).origin + src; } catch (e) { /* адрес не распознался — оставляем как есть, покажет onerror */ }
            }
          }
          if (!src) throw new Error("не найден URL картинки. Ответ шлюза: " + JSON.stringify(data).slice(0, 300));
          renderVariant(k, src);
        })
        .catch(e => {
          comicError.textContent = (comicError.textContent ? comicError.textContent + " | " : "") + `Вариант ${k}: ` + e.message;
        })
    );
  }
  await Promise.all(jobs);
  generateComicBtn.disabled = false;
  if (publishedBtn) publishedBtn.style.display = "inline-block";
  comicStatus.textContent = "";
  comicStatus.style.display = "none";
});

// ---------- Шаг «История» ----------
(function injectHistoryUI() {
  historyVisionLabel = document.createElement("div");
  historyVisionLabel.textContent = "Моя оценка картинки (что я вижу — необязательно, но учитывается)";
  historyVisionLabel.style.cssText = "display:none;font-size:12px;color:#999;margin-top:12px;";
  comicResult.parentNode.insertBefore(historyVisionLabel, comicResult.nextSibling);

  historyVision = document.createElement("textarea");
  historyVision.placeholder = "Что реально происходит на картинке: что попало в кадры, что пропало, как кот на самом деле застрял…";
  historyVision.style.cssText = "display:none;width:100%;min-height:90px;box-sizing:border-box;padding:10px;font-size:14px;";
  comicResult.parentNode.insertBefore(historyVision, historyVisionLabel.nextSibling);

  historyBtn = document.createElement("button");
  historyBtn.textContent = "Написать историю";
  historyBtn.style.cssText = "display:none;width:100%;margin-top:16px;padding:12px;";
  historyBtn.addEventListener("click", generateHistory);
  comicResult.parentNode.insertBefore(historyBtn, comicResult.nextSibling);

  historyStatus = document.createElement("div");
  historyStatus.style.cssText = "color:#777;font-size:14px;margin-top:8px;display:none;";
  comicResult.parentNode.insertBefore(historyStatus, historyBtn.nextSibling);

  historyError = document.createElement("div");
  historyError.style.cssText = "color:#c00;font-size:14px;margin-top:6px;";
  comicResult.parentNode.insertBefore(historyError, historyStatus.nextSibling);

  historyResult = document.createElement("div");
  historyResult.style.cssText = "display:none;margin-top:12px;padding:16px;background:#fafafa;border-radius:12px;line-height:1.6;white-space:pre-wrap;";
  comicResult.parentNode.insertBefore(historyResult, historyError.nextSibling);

  historyRefreshBtn = document.createElement("button");
  historyRefreshBtn.textContent = "Обновить историю";
  historyRefreshBtn.style.cssText = "display:none;width:100%;margin-top:8px;padding:10px;";
  historyRefreshBtn.addEventListener("click", generateHistory);
  comicResult.parentNode.insertBefore(historyRefreshBtn, historyResult.nextSibling);

  historyCopyBtn = document.createElement("button");
  historyCopyBtn.textContent = "Копировать историю";
  historyCopyBtn.style.cssText = "display:none;width:100%;margin-top:8px;padding:10px;";
  historyCopyBtn.addEventListener("click", async () => {
    const text = historyResult.textContent.trim();
    if (!text) return;
    const done = () => {
      historyCopyBtn.textContent = "Скопировано ✓";
      setTimeout(() => { historyCopyBtn.textContent = "Копировать историю"; }, 2000);
    };
    try {
      await navigator.clipboard.writeText(text);
      done();
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      done();
    }
  });
  comicResult.parentNode.insertBefore(historyCopyBtn, historyRefreshBtn.nextSibling);
})();

function buildStoryPrompt(userVision) {
  const r = currentData.rubric;
  const rubricPrompt = rubricPromptText(r);
  const storyboardText = currentStoryboard.map((f, i) => {
    const extras = [f.place, f.mood].filter(x => x).join(", ");
    return `Кадр ${i + 1}: ${f.action}${extras ? ` (${extras})` : ""}`;
  }).join("\n");

  const visionText = userVision && userVision.trim()
    ? `ВИДЕНИЕ ХОЗЯИНА (что реально происходит на картинке, по его наблюдению — ПРИОРИТЕТ):
${userVision.trim()}
Если видение расходится с раскадровкой — верь видению: строй сюжет по нему. Раскадровка — только замысел, который мог не получиться на картинке.
`
    : "";

  return `Ты — голос CATON, летописец его дневника. На входе: готовая страница комикса (приложена как картинка) и раскадровка (замысел сцены).

РАСКРАДРОВКА (замысел):
${currentScene.timeOfDay ? `Сцена: ${currentScene.timeOfDay}${currentScene.seasonDetails ? `, ${currentScene.seasonDetails}` : ""}\n` : ""}${storyboardText}
${visionText}
Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Идея: ${currentIdea}

ПРАВИЛО ЖИВОТНЫХ:
- В мире CATON нет людей. Только антропоморфные животные.
- Соседи — это всегда звери (пёс, белка, голубь), без имён и деталей породы.
- Другие животные — соседи, а не жильцы. Собака, белка, голубь живут в своих местах (двор, дерево, крыша), а не в доме кота. В доме кота — только кот.

ГОЛОС CATON:
— CATON — серьёзный герой в несерьёзной вселенной. Он не побеждает абсурд — он сохраняет достоинство внутри него. Кот может быть нелепым и милым: инстинкты, упрямство и физика подводят его — так он остаётся котом. Но он никогда не дурачится на публику и не понимает, что смешон. Дуга записи (для комикса из четырёх панелей; в зарисовке — один живой момент): обычный план → раздражение → пик события (у каждой рубрики свой род пика) → достоинство восстановлено.
— Тон: сухой, мемуарный, слегка высокомерный хроникёр собственных бедствий. Он не унижает себя первым: вместо «я дурак» — сухая констатация чужой вины, сказанная как факт о мире.

ПРИЁМЫ ЖИВОЙ РЕЧИ (выбери 3–4 разных на пост). Примеры внутри — образец интонации и структуры: ДОСЛОВНО их не копируй, придумывай свои фразы в том же духе:
1. Числа с притворной точностью: «Десять минут. Двадцать. Потом час.», «Четыре раза. Может, шесть.»
2. Псевдологика вслух с серьёзным лицом: «Значит, они играют на одном поле», «На самом деле — не было.»
3. Поправка в скобках: «Я контролировал ситуацию (нет)»
4. Реплики и взгляды: короткий обмен с соседями; вопрос взглядом — ответ одним словом.
5. Обычные детали как норма мира: соседи-животные, фикус, счёт за проживание, поездка за покупками — на их фоне абсурд читается смешнее.
6. Отсылка к прошлому подвигу кота как к установленному факту: «Так я победил соседского пса» — без объяснений.
7. Словарные слова (ситуация, обстоятельства, регламент, избыточно, чрезмерно, мощность, характер, последствия) — точечная приправа: максимум 2 на пост, не подряд.

ФИРМЕННЫЙ ОБОРОТ — максимум ОДИН на пост (по желанию):
Формат: короткая сухая ироничная фраза из двух частей через точку, сказанная в момент, когда всё пошло наперекосяк: первая часть — констатация, вторая — короткое следствие. Придумай СВОЙ оборот: уникальный для этого поста, не встречавшийся в прошлых записях. Не строй пост вокруг оборота.

ЗАПРЕЩЕНО: «жесть», «капец», «лол», «офигел» и любой чат-сленг; суетливая паника; гримасничанье и дурачество на публику; слова «быт» и однокоренные; звуковые эффекты и звукоподражания в тексте; слова «панель», «кадр» и нумерация кадров.

${currentData.panels === "1"
  ? `ШАБЛОН ЗАПИСИ (соблюдай строго; зарисовка — один живой момент, без дуги и развязки):
ДНЕВНИК CATON.
Тема: <короткая ироничная тема>
<зарисовка: один живой момент дня — что кот делает и как он в этом живёт, 3–5 строк>
Пы.Сы. <короткий панч на той же сцене>`
  : `ШАБЛОН ЗАПИСИ (соблюдай строго):
ДНЕВНИК CATON.
Тема: <короткая ироничная тема>
<завязка: обычный план кота, будто это рядовой день, 1–2 строки>
<развитие: событие набирает ход, 2–3 строки>
<пик: кульминация события — назови конкретно, что произошло на пике, 1–2 строки>
<достоинство: восстановлено — по рубрике (добыча / позёрство с оправданием / принятие невозможного), 1 строка>
Пы.Сы. <второй панч, короткий, на другой шутке, чем финал>`}

ТРЕБОВАНИЯ:
1. Это ИСТОРИЯ, а не описание картинки. Не пересказывай, что нарисовано. Картинка — иллюстрация, а не сюжет.
2. Не ходи за кадрами по порядку. Хронология — только основа: можно начать с плана, оценки или последствия, если так смешнее. Минимум две строки — мысли кота, которых на картинке нет.
3. Объём: ${currentData.panels === "1" ? "6–10" : "8–14"} коротких строк (без шапки «ДНЕВНИК CATON.», «Тема:» и «Пы.Сы.»). Каждая строка — законченная фраза или мысль.
4. Эмодзи: 1–2 на строку, в конце фразы, в тон сказанному. Не в каждой строке обязательно, но не меньше трёх на пост.
5. Конкретика вместо абстракций: юмор — в реакции кота на конкретную деталь, а не в перечислении состояний.
6. Если картинка расходится с замыслом — пиши так, чтобы история читалась по картинке.
7. Пы.Сы. — отдельной строкой, панч №2, не повторяет финальную шутку.

Выдай только текст поста, без пояснений и без кавычек.`;
}

async function generateHistory() {
  if (!lastComicImage) {
    historyError.textContent = "Сначала сгенерируйте страницу комикса.";
    return;
  }
  historyBtn.disabled = true;
  historyBtn.style.display = "none";
  historyRefreshBtn.disabled = true;
  historyError.textContent = "";
  historyStatus.textContent = "Изучаю страницу и пишу историю…";
  historyStatus.style.display = "block";
  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: buildStoryPrompt(historyVision ? historyVision.value : "") },
          { type: "image_url", image_url: { url: lastComicImage } }
        ]
      }]
    });
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("пустой ответ");
    historyResult.textContent = text;
    historyResult.style.display = "block";
    historyRefreshBtn.style.display = "block";
    historyCopyBtn.style.display = "block";
  } catch (e) {
    historyError.textContent = "Ошибка: " + e.message;
  } finally {
    historyBtn.disabled = false;
    historyBtn.style.display = "block";
    historyStatus.textContent = "";
    historyStatus.style.display = "none";
    historyRefreshBtn.disabled = false;
  }
}

// ---------- Старт ----------
