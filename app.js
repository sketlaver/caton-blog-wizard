// ============================================================
// CATON Blog Wizard — app.js v3.35
// Шаги: 1 Товар → 2 Идеи → 3 Раскадровка → Комикс → История
// v3.35: сцена и преемственность — раскадровщик пишет художнику режиссёрский
// бриф (сцена одной строкой, история целиком, одинаковый реквизит во всех
// кадрах: место, гвоздь и т.п.); движение показывается сменой фона внутри кадра
// v3.34: видимая помеха (закон силы) — позитивная команда вместо застревания;
// спец-эффекты по рубрикам: след первичен, звук маленький и на русском;
// реакции-значки только в пике; достойный проигрыш (кадр 4) и поражение
// в идеях (примерно наравне с победой, не квота); переводчик не переводит
// русские надписи, а помечает их художнику
// v3.33: референс стиля (style_ref.png в референсах и STYLE REFERENCE
// в промте художника: копируй стиль, не содержимое); усиленный
// cel shading для Pro — мягкие объёмы как у Lite + запреты глянца,
// стеклянных отражений и фотореалистичных текстур
// v3.32: язык действия «как ребёнку» — художнику только понятные
// простые движения; мега-правило — художнику только английский
// (описание кота переведено, кадры/идея/товар переводит дипсик
// при каждой генерации)
// v3.31: встроенный приоритет — слот-эталон вместо скелета;
// дуга с пятью типами помехи; «достоинство» синхронизировано в
// четырёх местах (включая английский словарь); «шапка» убрана
// из примеров; тест фазы (усиление — новая фаза, не повтор);
// сезон — когерентная пара строк; «увидел товар» — исключение,
// а не дефолт кадра 1
// v3.30: зачистка остатков — ПРИОРИТЕТ (рубрика и идея главнее
// эталона; дуга — направление, эмоцию диктует рубрика); НИТЬ
// ЛОГИКИ без ролей; из дуги убраны «самый яркий кадр» и «кот как
// победитель»; «и» различает два события и одно событие с
// причиной; критерии «одна сцена» и «праздничный сюжет»;
// яркость Аномалий = странность сцены
// v3.29: пакет 3 моделей — кадр N+1 ПРОДОЛЖАЕТ кадр N; эталон —
// тип истории, не роли (инициатор кадра 1 и финал диктуют идея
// и рубрика); принцип переноса 2→3; запрет склейки «и»;
// закон масштаба перенесён в кадр 4; яркость пика = событие;
// сезон-фон отделён от сезон-помехи
// v3.27: ПРОСТОТА — свобода художника (позы и динамика на его
// вкус), одно простое действие в кадре, промт художника сжат
// v3.26: диагностика — если адрес картинки не найден, в ошибку
// попадает фрагмент ответа шлюза (первые 300 символов)
// v3.25: дифференциация кадров (1 установка → 2 нарастание →
// 3 пик → 4 эпилог), правило движения (у кота одно состояние в
// кадре, динамику несут спецэффекты), запрет CATON на корпусе
// товара, поза: ходит всегда на двух лапах, сидит по-кошачьи может
// ============================================================

const WIZARD_VERSION = "3.35";
// CONFIG уже объявлен в config.js (WORKER_URL, MODEL) — только дополняем его
CONFIG.COMIC_MODELS = [
  { id: "bytedance-seed/seedream-5-0-lite", label: "Seedream Lite (быстро, дешевле)" },
  { id: "bytedance-seed/seedream-5-0-pro", label: "Seedream Pro (качественнее, дороже — проверяем)" }
];

// ---------- Элементы (id из index.html) ----------
const step1 = document.getElementById("step-1");
const step2 = document.getElementById("step-2");
const step3 = document.getElementById("step-3");
const rubricSelect = document.getElementById("rubric");
const productInput = document.getElementById("product");
const articleInput = document.getElementById("article");
const linkInput = document.getElementById("link");
const adlinkInput = document.getElementById("adlink");
const productImage = document.getElementById("productImage");
const nextBtn = document.getElementById("nextBtn");

const displayProduct = document.getElementById("displayProduct");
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

let prompts = {};
let currentData = { rubric: "", product: "", article: "", link: "", adlink: "", productImageBase64: "" };
let ideas = [];
let currentIdea = "";
let currentIdeaTitle = "";
let currentStoryboard = [];
let currentLayout = "";
let lastComicImage = null;
let comicStatus, comicError, historyBtn, historyStatus, historyError, historyResult, historyRefreshBtn, historyCopyBtn, historyVision, historyVisionLabel, variantCountInput;
let currentScene = { timeOfDay: "", seasonDetails: "" };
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

// ---------- Загрузка данных ----------
async function loadData() {
  prompts = await fetch("prompts.json").then(r => r.json());
}

// ---------- Модели (v3.19): всё на flash, GPT-5 и красные кнопки удалены ----------
const SEASON_EN = { "зима": "winter", "весна": "spring", "лето": "summer", "осень": "autumn" };

// ---------- Библиотека мест (референсы) ----------
const PLACES_BASE = "https://sketlaver.github.io/caton-blog-wizard/places/";
const STYLE_REF_URL = "https://sketlaver.github.io/caton-blog-wizard/style_ref.png";
const PLACE_REFS = [
  { name: "yard", label: "front yard and porch of the cat's house (American suburb)", keys: ["двор", "двери", "двер", "крыльцо", "порог", "дымоход", "почтов", "крыш", "газон", "тротуар", "улица", "палисадник"] },
  { name: "living_room", label: "living room with a fireplace", keys: ["гостиная", "гостиной", "гостиную", "камин", "диван", "телевизор"] },
  { name: "kitchen", label: "kitchen", keys: ["кухн", "холодильник", "столешниц"] },
  { name: "bedroom", label: "bedroom", keys: ["спальн", "кровать", "кроват", "изголовье"] },
  { name: "bathroom", label: "bathroom", keys: ["ванн", "раковин", "полотенце"] },
  { name: "hallway", label: "front hallway (inside, by the front door)", keys: ["прихожая", "прихожей", "прихожую", "коридор", "вешалк"] },
  { name: "attic", label: "attic", keys: ["чердак", "чердаке", "чердаком", "мансард"] },
  { name: "basement", label: "basement", keys: ["подвал", "подвале", "погреб", "верстак"] },
  { name: "park", label: "small suburban park with a path and a bench", keys: ["парк", "парке", "дорожка", "дорожке", "скамейка", "скамейке", "лавка", "фонарь в парке"] }
];
function getPlaceRefs(maxCount) {
  const limit = maxCount || 3;
  const picked = [];
  const texts = currentStoryboard.map(f => `${f.place} ${f.action}`).join(" ||| ").toLowerCase();
  PLACE_REFS.forEach(p => {
    if (picked.length >= limit) return;
    if (p.keys.some(k => texts.includes(k))) picked.push(p);
  });
  return picked;
}

// ---------- Позы (с v3.23): библиотека убрана ----------
// Позы, свет и спецэффекты художник придумывает сам (см. PRINCIPLES в buildImagePrompt):
// промт сообщает принципы, а не списки-рецепты.

// ---------- Библиотека вёрстки (с v3.23): 5 шаблонов без прямых углов, под стили комиксов ----------
const LAYOUT_LIBRARY = [
  { key: "DYNAMIC TILT", ru: "«ДИНАМИКА» (DYNAMIC TILT): вся страница слегка наклонена (~5–8°) вдоль одной общей наклонной оси; панели — трапеции; доминантная панель — самая крупная (~40–60% страницы).", en: "Template DYNAMIC TILT: the whole page is slightly tilted (~5-8 degrees) along one shared slanted axis; panels are trapezoids with separator lines following that axis; the DOMINANT panel is the largest (~40-60% of the page). Panels NEVER overlap each other; ALWAYS leave a visible gap of free space between panels; thin outlines around panels are fine. Objects may break out of their own panel and reach into a neighboring one (the artist decides which object and where)." },
  { key: "DIAGONAL CASCADE", ru: "«ЛЕСЕНКА» (DIAGONAL CASCADE): 3–4 параллельных наклонных разделителя; панели идут ступенями сверху вниз; доминант — одна из ступеней, самая крупная.", en: "Template DIAGONAL CASCADE: 3-4 parallel slanted separator lines; panels form descending steps from top to bottom; the DOMINANT panel is the largest step. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." },
  { key: "SHARDS", ru: "«ОСКОЛКИ» (SHARDS): разделители под разными непараллельными углами, как осколки стекла; доминантная панель заметно крупнее остальных.", en: "Template SHARDS: separator lines run at DIFFERENT, non-parallel angles like broken glass shards; the DOMINANT panel is noticeably larger than the others. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." },
  { key: "ROUNDED SOFT", ru: "«МЯГКИЙ АЛЬБОМ» (ROUNDED SOFT): панели со скруглёнными мягкими краями и слегка неровными границами, без острых углов; доминант крупнее остальных; самый спокойный и уютный шаблон.", en: "Template ROUNDED SOFT: panels with soft rounded corners and slightly imperfect, gently curved borders; no sharp corners anywhere; the DOMINANT panel is larger than the rest; calm and cozy page." },
  { key: "SPLASH PIVOT", ru: "«СПЛЭШ» (SPLASH PIVOT): одна большая наклонная доминантная панель пронизывает центр страницы по диагонали, вокруг неё три небольших кадра.", en: "Template SPLASH PIVOT: one large tilted DOMINANT panel cuts diagonally through the center of the page, surrounded by three smaller panels. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." }
];
function getLayoutEn() {
  const t = LAYOUT_LIBRARY.find(x => (currentLayout || "").toUpperCase().includes(x.key));
  return t ? `${t.en} Panel placement: ${currentLayout}` : currentLayout;
}

// ---------- Шаг 1: версия, подсказки, превью ----------
(function injectStep1Extras() {
  const versionTag = document.createElement("div");
  versionTag.style.cssText = "text-align:center;color:#999;font-size:12px;margin-bottom:12px;letter-spacing:0.5px;";
  versionTag.textContent = `CATON Wizard v${WIZARD_VERSION}`;
  step1.insertBefore(versionTag, step1.firstChild);

  const optNote = document.createElement("p");
  optNote.style.cssText = "font-size:12px;color:#888;margin-top:10px;";
  optNote.textContent = "Поля «Артикул», «Ссылка на товар» и «Рекламная строка» можно пропустить. Фото товара — обязательно.";
  nextBtn.parentNode.insertBefore(optNote, nextBtn);

  const preview = document.createElement("img");
  preview.id = "productPreview";
  preview.style.cssText = "display:none;max-width:200px;max-height:200px;border-radius:12px;margin-top:8px;";
  productImage.parentNode.insertBefore(preview, productImage.nextSibling);
})();

function checkForm() {
  const ok = productInput.value.trim().length > 0 && currentData.productImageBase64;
  nextBtn.disabled = !ok;
}

productInput.addEventListener("input", checkForm);
productImage.addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    currentData.productImageBase64 = ev.target.result;
    const preview = document.getElementById("productPreview");
    preview.src = ev.target.result;
    preview.style.display = "block";
    checkForm();
  };
  r.readAsDataURL(f);
});
checkForm();

// ---------- Шаг 2: идеи ----------
nextBtn.addEventListener("click", () => {
  currentData.rubric = rubricSelect.value;
  currentData.product = productInput.value.trim();
  currentData.article = articleInput.value.trim();
  currentData.link = linkInput.value.trim();
  currentData.adlink = adlinkInput.value.trim();
  displayProduct.textContent = currentData.product;
  displayRubric.textContent = currentData.rubric;
  step1.style.display = "none";
  step2.style.display = "block";
  refreshIdeas();
});

backBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step1.style.display = "block";
});

// Приведение названий рубрик: значение селекта и ключи формул могут отличаться («Сохраняет лицо» vs «Сохраняя лицо»)
function rubricKey(r) {
  const aliases = {
    "Сохраняет лицо": "Сохраняя лицо",
    "Предмет с избыточной мощностью": "Избыточная мощность"
  };
  return aliases[r] || r;
}

function buildIdeaPrompt() {
  const r = currentData.rubric;
  const ad = currentData.adlink ? `\nРекламная строка (можно использовать): ${currentData.adlink}` : "";
  const season = seasonOf(new Date().getMonth() + 1);
  const seasonGuide = {
    "зима": "снегопад, метель, мороз, сосульки, сугробы",
    "весна": "дождь, лужи, град, слякоть, сквозняк",
    "лето": "жара, палящее солнце, гроза, пыль, духота",
    "осень": "мокрый снег, ветер, лужи, мокрая листва, сырость"
  }[season];

  const rubric = {
    "Против стихии": {
      formula: "Товар защищает/спасает/укрывает от погодного явления сезона — через бытовой способ применения. Ключ: товар пассивно защищает (кот прячется, накрывается, используется как укрытие), а не активно уничтожает стихию.",
      examples: [
        "Плед спасает от сквозняка — кот сворачивается в него с головой, снаружи торчит только хвост.",
        "Зонт укрывает от града — кот сидит под ним на пеньке и делает вид, что так и было задумано.",
        "Увлажнитель спасает от духоты — кот сполз под стол, где скопился туман, и объявил это новой комнатой."
      ],
      negative: "Товар не может иметь избыточную мощность или сверхфункции: зонт защищает от дождя, ветра и солнца, но под ним ничего не сохнет за секунду. Стихия не побеждается — от неё спасаются."
    },
    "Домашние аномалии": {
      formula: "Товар ведёт себя странно (перемещается, шуршит, не нагревается, пахнет) — хотя бытовое объяснение-противоречие. Ключ: аномалия тихая и бытовая, противоречие между наблюдаемым и ожидаемым. Сезон подкрашивает аномалию.",
      examples: [
        "Обогреватель тёплый с одной стороны и холодный с другой — кот уже час обходит его по кругу в поисках логики.",
        "Фонарик гаснет, когда кот на него смотрит, — кот мигает в ответ, но договориться не выходит.",
        "Плед пахнет костром, хотя поблизости никакого костра нет — кот принюхивается, не находя ни огня, ни дыма."
      ],
      negative: "Без катастроф и пострадавших. Аномалия не объясняется и не оказывается поломкой или функцией товара. Кот констатирует, не паникует."
    },
    "Миссия бытовой важности": {
      formula: "Кот выполняет обычное дело, но оно подано как задача повышенной сложности: цель — препятствия по пути — мелкие неудачи. Цель может быть любой обыденной (донести до соседа, положить подарок под ёлку — и кот крадётся незаметно, как нидзю). Препятствия — сезонные или ситуационные (сугроб, лужа, чужая собака, ветер).",
      examples: [
        "Кот несёт зонт соседу через двор — ветер норовит выхватить его из лап, как парус.",
        "Кот должен дотащить плед в прихожую, но скользкий паркет уносит его вместе с ношей.",
        "Кот крадётся к холодильнику с противнем, но половица скрипит на каждом втором шаге."
      ],
      negative: "Товар не аномален и не сверхмощен — только помехи мира и сезона. Без эпоса: не «спасти Новый год», а просто довести дело. Без катастроф."
    },
    "Избыточная мощность": {
      formula: "Товар настолько [качество], что [абсурдно-бытовое следствие в рамках этого качества]. Ключ: качество должно быть физически свойственно товару. Свойство может повторяться между сезонами — меняется следствие.",
      examples: [
        "Обогреватель настолько жаркий, что кот сушит на нём лапы, а сосед растапливает им весь двор.",
        "Зонт настолько прочный, что кот использует его как таран, а калитка сдаётся первой.",
        "Увлажнитель настолько мощный, что в гостиной выпадает собственный снег."
      ],
      negative: "Качества — только реальные свойства товара: коробка может быть вместительной/прочной/лёгкой/тёплой, но зонт не сушилка, а вентилятор не обогреватель. Без аномалий (товар сам не шуршит и не перемещается). Здесь товару разрешено даже превозмогать стихию."
    },
    "Сохраняя лицо": {
      formula: "Кот оплошал с товаром (уронил, застрял, рассыпал, приклеился) — но сохранил достоинство абсурдным оправданием. Ключ: оплошность мелкая и бытовая, реакция — позёрство, а не решение проблемы. Сезон помогает ошибке (мокрые лапы, жара, ветер).",
      examples: [
        "Кот запутался в шнуре фонарика — стоит, подняв морду: это не путаница, это цепь.",
        "Кот съехал с пледа по паркету в стену — и делает вид, что так проверял инерцию.",
        "Кот уронил зонт в лужу — и суёт в неё лапу: проверяет, глубокая ли вода у других."
      ],
      negative: "Оплошность — только самого кота. Без аномалий товара и без катастроф: мир не рушится, ошибся кот."
    }
  }[rubricKey(r)];

  return `Ты придумываешь идеи для комикса CATON.
Товар: ${currentData.product}${ad}
Сезон: ${season}. Факторы сезона: ${seasonGuide}.

РУБРИКА: ${r}

ФОРМУЛА: ${rubric.formula}

ИДЕЯ — ЭТО МИКРОСЦЕНА С КОТОМ В ГЛАВНОЙ РОЛИ:
- Кот делает котячью вещь — лезет, тащит, прячется, упрямится, выжидает — и товар оказывается в центре этой ситуации.
- Смешит НЕ качество товара, а конкретная сцена: что делает кот, что ему мешает, чем это кончается.
- Формула — рамка жанра. Сцена — душа идеи.

ГДЕ СМЕШИТ (легальные источники юмора):
1. Инстинкт побеждает интеллект: кот влез, вцепился, затаился — потом разбирается с последствиями.
2. Физика подводит: не удержал, поехал, замёрз, сдуло.
3. Упрямство и принцип: кот не сдаётся там, где разумный субъект давно отступил.
4. Товар вмешивается в котячью логику: скользит, шуршит, пахнет, притягивает — жизнь меняет.
5. Бытовая несправедливость мира: сугроб на пути, чужая собака на пороге, скрипучая половица.

КОТ И КЛОУНАДА:
- Кот может быть нелепым и милым — это его природа: инстинкты, упрямство и физика подводят его постоянно.
- Клоунада — не «нелепость», а способ поведения: суетливая паника, гримасничанье, дурачество на публику.
- Кот никогда не понимает, что он смешной. Он всегда занят делом.

ПРИМЕРЫ (образец МЕХАНИКИ юмора, не текста; в своих идеях подставляй текущий товар и его реальные свойства с фото):
${rubric.examples.map((x, i) => `${i + 1}. ${x}`).join("\n")}

ЗАПРЕЩЕНО В ЭТОЙ РУБРИКЕ: ${rubric.negative}

ПРАВИЛА ФОРМЫ:
- Все 5 идей держатся одной формулы рубрики — различаются сценами, местами и свойствами товара.
- Пять идей = пять РАЗНЫХ котячих сценариев: разные места, разные инстинкты, разные повороты. Не пять вариаций одной картинки.
- ФИНАЛЫ: пусть среди идей встречаются и победы, и поражения кота — примерно наравне, но это не квота: главный критерий — классный сюжет. Поражение — заслуженное (кот сам оплошал, сам уклонялся, сам полез не туда) и образное (на кота надели шапку, кот ушёл жить в коробку) — без катастрофы и жалости.
- Одна идея = одно предложение, до 20 слов. В нём есть: действие кота, обстоятельство и поворот.
- Товар называется полным именем в каждой идее.
- Каждой идее предшествует ЗАГОЛОВОК: 2–4 слова, ироничный, как заголовок записи из дневника кота, без спойлера панча.
- Проверка на банальность: если идею можно пересказать как «товар хороший и кот им доволен» — это не идея, придумай заново.
- Не приписывай товару свойств и функций, которых у него нет.
- Не используй слово «быт» и однокоренные в тексте идей.
- Фото товара приложено к запросу: учитывай дизайн, форму и сезонные признаки с фото. Фото — контекст, не описание в тексте.

Выдай РОВНО ОДИН список из 5 идей в формате «заголовок | идея». Без заголовков разделов, без пояснений.
Формат:
1. Заголовок | идея
2. Заголовок | идея
3. Заголовок | идея
4. Заголовок | идея
5. Заголовок | идея`;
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
    const content = [{ type: "text", text: buildIdeaPrompt() }];
    if (currentData.productImageBase64) content.push({ type: "image_url", image_url: { url: currentData.productImageBase64 } });
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content }]
    });
    const text = data.choices?.[0]?.message?.content || "";
    if (seq !== ideaReqSeq) return; // устаревший ответ — выбрасываем
    ideas = parseIdeas(text);
    renderIdeas();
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
  displayIdea.textContent = currentIdeaTitle ? currentIdeaTitle + " — " + currentIdea : currentIdea;
  step2.style.display = "none";
  step3.style.display = "block";
});

// ---------- Шаг 3: раскадровка ----------
backToIdeasBtn.addEventListener("click", () => {
  step3.style.display = "none";
  step2.style.display = "block";
});

function buildStoryboardPrompt() {
  const r = currentData.rubric;
  const rubricPrompt = prompts[r] || "";
  const season = seasonOf(new Date().getMonth() + 1);
  const monthName = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"][new Date().getMonth()];
  const climax = {
    "Против стихии": "КУЛЬМИНАЦИЯ КАДРА 3 — СТИХИЯ СРАБАТЫВАЕТ ЧРЕЗМЕРНО: погодное явление достигает максимума — накрывает, засыпает, заливает всё вокруг, превращая сцену в зону стихии. Товар не ломается и не борется: он остаётся укрытием, кот — тем, кто спасся. В кадре 3 — только само событие в полную силу. Необратимое изменение всей сцены видит кадр 4: мир вокруг кота — уже зона стихии, а кот в ней — эпилог великодушия.",
    "Домашние аномалии": "КУЛЬМИНАЦИЯ КАДРА 3 — АНОМАЛИЯ НА ПИКЕ СТРАННОСТИ: товар натворил максимально неправдоподобное и необъяснимое, но НЕ разрушительное — сцена цела, никто не пострадал. Пик — недоумение кота на максимуме: он стоит посреди странного и констатирует невозможное. Причина пика — сам товар и его странность; аномалия не объясняется. Яркость кадра несёт странность сцены, а не морду кота: он спокоен, изучает и констатирует.",
    "Миссия бытовой важности": "КУЛЬМИНАЦИЯ КАДРА 3 — ОПЕРАЦИЯ СОРВАНА: накопленные препятствия нарастают и приводят к полному провалу цели или к вынужденной смене плана. Это пик недоумения кота, но НЕ разрушение: мир не рушится, рушится план. Причина провала — помехи мира и сезона, не глупость кота.",
    "Избыточная мощность": "КУЛЬМИНАЦИЯ КАДРА 3 — ТОВАР СРАБАТЫВАЕТ ЧРЕЗМЕРНО: его качество превышает разумное с видимым гротескным или разрушительным результатом — что-то рухнуло, улетело, разрослось, взбесилось. В кадре 3 — только само событие. Необратимое изменение всей сцены видит кадр 4: мир вокруг кота — уже зона катастрофы, а кот пользуется результатом как ни в чём не бывало.",
    "Сохраняя лицо": "КУЛЬМИНАЦИЯ КАДРА 3 — ОПЛОШНОСТЬ ДОВЕДЕНА ДО ПРЕДЕЛА: кот в самом нелепом положении — обнаружен, разоблачён, завален последствиями своей мелкой ошибки. Сцена цела, товар без аномалий: физика предала кота, и мир честно довёл его до предела неловкости."
  }[rubricKey(r)];
  return `Ты — раскадровщик комикса CATON (4 кадра, вертикаль 3:4, один пост — одна картинка).
Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Товар: ${currentData.product}
Идея: ${currentIdea}
${currentData.adlink ? `Рекламная строка: ${currentData.adlink}` : ""}

Ты придумываешь ЗАМЫСЕЛ страницы: ЧТО происходит в каждом кадре, ГДЕ это происходит и КАК кадры выложены на страницу. Ракурсы камеры, позы, свет и спецэффекты — не твоя забота: художник выберет их сам.

ПРИОРИТЕТ: при конфликте правил главнее рубрика и идея. Эталон задаёт тип связи между кадрами (каждый кадр физически невозможен без предыдущего); роли, инициатор, пик и финал диктуют идея и рубрика. Дуга задаёт направление истории (спокойствие → трение → пик → достоинство); конкретную эмоцию кадра диктует рубрика через словарь эмоций.

КОНТЕКСТ СЦЕНЫ (табличка — заполни и держи на всю страницу):
- Сейчас ${monthName} (${season}). Учитывай контекст месяца по смыслу: декабрь и январь — новогоднее время (ёлки, подарки, украшения уместны), июнь — лето и так далее.
- Время суток подбери ПОД СЮЖЕТ один раз для всей страницы. Праздничный сюжет — это когда ёлка, гирлянда или подарок — объект действия кота, а не фон: кот проходит мимо ёлки — это фон, дневной свет допустим; кот вешает игрушку или крадётся к подарку — действие вечером или ночью, огни горят, свет тёплый и красивый, дневной свет — ошибка. Если кот касается, обнюхивает или трогает объект — это объект действия, даже если он стоит на фоне.
- Сезон вне действия — фон без акцентов: за окном зимой снег, летом зелень, без выделения. Не подчёркивай дату, месяц или «скоро праздник» нигде.
- Сезон в действии (сугроб, ветер, лужа как помеха) — событие кадра: акцент на нём обязателен, он и есть яркость кадра 3 «Против стихии».
- Контекст один для всей страницы: в каждом кадре то же время суток и тот же сезон. Менять только если сюжет прямо требует (вечер — утро после), допустимо, но не обязательно.

ДРАМАТУРГИЯ (самая важная часть, обязательна):
- Кадры — не четыре открытки, а одна история: кадр N+1 ПРОДОЛЖАЕТ там, где закончился кадр N, но состояние сцены изменилось — новая фаза, не повтор. Место меняется, только когда история требует.
- Усиление того же действия в полную силу — новая фаза, а не повтор: не «ветер нарастал и накрыл», а «ветер накрыл» — одно действие, усиленное до пика. Повтор — то же действие на той же силе без усиления.
- Дуга эмоций по кадрам: кадр 1 — уверенность или ирония; кадр 2 — трение: раздражение (внешняя сила) / недоумение (странность товара) / напряжение (срыв плана) / раздражение на себя (собственная оплошность) / азарт (чрезмерность товара); кадр 3 — пик: шок (внешнее событие) / констатация (странность) / азарт-срыв (срыв плана) / шок-неловкость (обнаружен) / шок-катастрофа (чрезмерность); кадр 4 — достоинство восстановлено: как диктует рубрика — добыча, позёрство с абсурдным оправданием или спокойное принятие невозможного. Ярлыки, которых нет в словаре эмоций (напряжение, азарт, констатация, шок-неловкость, шок-катастрофа), — описательные, физически изобразимы; остальные — по словарю.
- Самый яркий кадр — кадр 3 за счёт СОБЫТИЯ в сцене, а не за счёт морды кота: он занят делом, не играет на публику.
- ЭТАЛОН МЕХАНИКИ (пример типа «добыча» — товар унесён внешней силой, кот вернул его себе). Это ОДИН ИЗ ТИПОВ ИСТОРИИ, НЕ НОРМА: что происходит в каждом кадре, диктуют идея и рубрика.
- ВИДИМАЯ ПОМЕХА (закон силы): помеха в кадре 2 — это видимая сила или видимый результат, который глаз считывает мгновенно. Не описывай невидимые состояния («ствол заклинило», «не пролезает», «застряло») — показывай то, что видно: кот давит или тянет с физическим напряжением (натянутые лапы, вытаращенные глаза), а у помехи есть видимый след — трещины в насте, полосы скольжения на полу, снопы снега, разлетающиеся предметы.
- СПЕЦ-ЭФФЕКТЫ (язык комиксов): в кадрах помехи и пика — видимый след помехи и звуковая надпись: маленькая, аккуратная, НА РУССКОМ ЯЗЫКЕ, в кавычках («ХРУСТЬ», «СКРИП», «БАЦ»). Один звук на кадр; впиши его в описание кадра вместе с тем, где он стоит и что нарисовано рядом. Реакции кота значками («?!», «Оо», «#$%@») — только в кадре пика и только если рубрика позволяет панику (в «Домашних аномалиях» кот констатирует — только «?» и «Оо»). В кадре 4 (достоинство) — никаких надписей и эффектов: тишина после шума — пуант. Формулы эффектов: «Против стихии» — линии ветра, «ВЖУХ», «ПШШ»; «Миссия бытовой важности» — «ХРУСТЬ» с трещинами, «СКРИП» с полосами скольжения, «БАМ» в пике; «Избыточная мощность» — «ВЖЖЖ», вихри, разлетающиеся вещи; «Сохраняя лицо» — «БАМ» с разлетающимися деталями, «#$%@» только в пике.
- СЦЕНА И ПРЕЕМСТВЕННОСТЬ (бриф художнику): начни раскадровку короткой сценой — время суток, сезон, погода, место — одной строкой: художник переносит её во все кадры. Затем одна строка — вся история целиком. Затем перечень того, что должно быть ОДИНАКОВЫМ во всех кадрах: место и его детали (пример: забор один и тот же; гвоздь — в том же месте забора в каждом кадре, где виден, если по сюжету за него зацепится), товар на коте. Художник рисует кадры по отдельности — держи для него сцену и реквизит неизменными.
- ДВИЖЕНИЕ В КАДРЕ: если кот в кадре движется (гуляет, бежит), покажи это сменой фона внутри кадра — кот смещается, фон едет за ним, — а не статичной позой.
- ОБЩАЯ ФОРМА (слоты заполняет идея и рубрика):
- кадр 1: инициатор события диктует идея — что-то случилось с котом (аномалия, оплошность), кот затронул товар (добыча, чрезмерность) или затеял план (миссия). По умолчанию кадр 1 — действие: кот уже в деле с товаром. «Кот увидел товар» — исключение, а не дефолт: только если идея прямо начинается с этого и это единственное действие кадра 1; иначе кадр 1 — момент, когда кот уже в деле.
- кадр 2: помеха уже видна;
- кадр 3: пик в полную силу — одно сильное физическое действие; яркость несёт событие, не морда кота;
- кадр 4: достоинство восстановлено — как диктует рубрика: добыча, позёрство с абсурдным оправданием, спокойное принятие невозможного или достойный проигрыш — кот сам оплошал и сдался с гордым видом (на кота надели шапку, кот ушёл жить в коробку). Проигрыш — это образ (шапка на коте, кот в коробке), а не жалость.
- ФОРМУЛА ЭТАЛОНА действует для всех рубрик: пик = одно сильное физическое действие; смена фона — ОК; товар встроен в события всех кадров, а не показан как витрина; одна эмоция на кадр; одна главная деталь пика.
- Если роли другие, переход 2→3 строится по той же логике: в кадре 2 помеха уже видна, в кадре 3 она срабатывает в полную силу.
- НИТЬ ЛОГИКИ: кадры связаны причинной нитью — что произошло → что из этого вышло → что кот с этим сделал → чем это кончилось. Кадры — не изолированные сцены, а одна история. Если между кадрами нет связи «причина → следствие» — переделай раскадровку. Конкретные роли (кто желает, кто мешает, чем всё кончается) диктуют идея и рубрика, не эта формула.
- Образ пика должен быть ФИЗИЧЕСКИ ИЗОБРАЗИМ: кто-то кого-то несёт, тянет, толкает, накрывает, засыпает — приложенная сила и видимый результат. Условная метафора без приложения сил — не образ, а загадка для художника: он нарисует вместо неё ближайшую знакомую метель.
- ПРИЧИНА ПИКА ВИДИМА В КАДРЕ: в кадре 3 читается действие, которое запустило пик (что зацепилось, что рвануло, что сработало) — не только результат.
- Причина пика — физическая механика ситуации: товар, физика мира, помехи сезона, собственная физика кота. Никакого намеренного дурачества на публику.
- ПРОСТОТА КАДРА: в каждом кадре ОДНО простое действие — и не более. Описывай кадр одной строкой: «кот делает X» или «с елью случилось Z». «И» запрещён между последовательными действиями: «прыгнул и ветки сомкнулись» — два события, выбери одно. Причина и следствие одного события — не два события: если вторая часть объясняет первую (что потянуло, что сработало, что зацепилось), это один образ, а не склейка. Позы, ракурсы, динамику и спецэффекты не указывай — художник выберет их сам.
- ЯЗЫК ДЕЙСТВИЯ: художник рисует ровно то, что сказано — пиши ему как ребёнку. Каждое действие — одно простое движение, которое художник сразу представит: «кот несёт ель к двери», «кот держит коробку», «кот прижимает игрушку к груди». Не описывай процессы («волочёт по полу», «протащить», «заклинило») — художник их не нарисует: замени простым действием с тем же смыслом.
- Товар встроен в события, а не показан как витрина.
- Не используй слово «быт» и однокоренные.

${climax}

РАКУРСЫ, ПОЗЫ И СПЕЦЭФФЕКТЫ — НА УСМОТРЕНИЕ ХУДОЖНИКА:
- Ты описываешь только ЧТО происходит в кадре (поле "action"), ГДЕ (поле "place") и эмоцию кота (поле "mood"). Ракурс, поза, свет и спецэффекты — решение художника: он выберет их сам.
- Действие описывай физически изобразимо и живо: не «кот напуган», а «кот вцепился зубами в ствол, его несёт к потолку». Стихию или эффект упоминай в action только если это само событие кадра («столб пара из увлажнителя», «волна пены»), а не как указание по рисованию.

МЕСТО ДЕЙСТВИЯ (библиотека):
- Выбирай место из списка: двор (у дома), гостиная, кухня, спальня, ванная, прихожая, чердак, подвал, парк.
- Место можно менять между кадрами, если этого требует история (дом ↔ двор ↔ парк). Смена места допустима только если она — следствие действия предыдущего кадра (кот вышел из дома); если смена не вызвана действием — это телепортация.
- В поле "place" пиши название из списка, а детали локации — через запятую (пример: "двор, крыльцо, зима").

ВЁРСТКА (выбери РОВНО ОДИН шаблон и распредели кадры):
${LAYOUT_LIBRARY.map(t => `- Шаблон ${t.ru}`).join("\n")}
- Кульминационный кадр — в доминантную панель шаблона. Финальный кадр — всегда отдельная полноценная панель, не вставка в углу.
- Границы панелей — живые, как на комикс-странице: НИКАКИХ строго прямых (90-градусных) линий. Наклоняй, скругляй, делай слегка неровными — по духу выбранного шаблона.
- Панели НЕ перекрывают друг друга и не выходят за края страницы: между соседними всегда немного свободного места — белая щель; тонкая окантовка кадра допустима, толстая жирная — нет.
- В поле "layout" пиши НА АНГЛИЙСКОМ: имя шаблона (DYNAMIC TILT / DIAGONAL CASCADE / SHARDS / ROUNDED SOFT / SPLASH PIVOT) и раскладку кадров, пример: "SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom".

ЭМОЦИИ КОТА:
- Выражение морды уникально в каждом кадре и идёт ПО ДУГЕ истории: уверенный или ироничный в начале, раздражённый или недовольный при проблеме, недоумевающий или шокированный в катастрофе, восстанавливающий достоинство в финале.
- Кот может быть нелепым и милым — инстинкты, упрямство и физика подводят его постоянно; это делает его котом.
- Запрещено только: суетливая паника, гримасничанье, дурачество на публику. Кот никогда не понимает, что он смешной.
- В финальном кадре — всегда достоинство.
${getEmotionGuideRu()}
- В поле "mood" пиши ярлык из словаря плюс короткую физическую примету, пример: "ШОК: уши прижаты, зрачки сжаты, корпус откинулся".

Верни СТРОГО JSON без markdown:
{
  "scene": {"time_of_day": "morning|day|evening|night", "season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "layout": "имя шаблона НА АНГЛИЙСКОМ и раскладка кадров, пример: \"SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom\"",
  "frame1": {"action": "...", "place": "...", "mood": "..."},
  "frame2": {"action": "...", "place": "...", "mood": "..."},
  "frame3": {"action": "...", "place": "...", "mood": "..."},
  "frame4": {"action": "...", "place": "...", "mood": "..."}
}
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
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: buildStoryboardPrompt() }]
    });
    let raw = data.choices?.[0]?.message?.content || "";
    raw = raw.replace(/```json|```/g, "").trim();
    const sb = JSON.parse(raw);
    if (seq !== storyboardReqSeq) return;
    currentLayout = sb.layout || "";
    currentScene.timeOfDay = sb.scene?.time_of_day || "";
    currentScene.seasonDetails = sb.scene?.season_details || "";
    currentStoryboard = [1, 2, 3, 4].map(i => ({
      action: sb[`frame${i}`]?.action || "",
      place: sb[`frame${i}`]?.place || "",
      mood: sb[`frame${i}`]?.mood || ""
    }));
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

function buildFramesText(T) {
  T = T || {}; // v3.32: английские версии кадров (переводит дипсик)
  return currentStoryboard.map((f, i) => {
    const parts = [`frame ${i + 1}: ${T[`f${i}_action`] || f.action}`];
    const place = T[`f${i}_place`] || f.place;
    if (place) parts.push(`place: ${place}`);
    const mood = T[`f${i}_mood`] || f.mood;
    if (mood) parts.push(`expression: ${mood}`);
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

IDENTITY LOCK: proportions, head and muzzle shape, fur color and pattern, eye and ear shape, glasses and hoodie — strictly per the FIRST reference photo. Do NOT change, simplify or over-cartoon the character design beyond the reference. Cel shading applies to the cat too: clean outlines, simplified textures, soft 3–5 tone shading — with the character design unchanged.`;
}

function buildImagePrompt(placeRefs, modelId, T) {
  placeRefs = placeRefs || [];
  T = T || {}; // v3.32: английские версии идеи, товара и кадров (переводит дипсик)
  const placeRefText = placeRefs.length
    ? `Attached place references: ${placeRefs.map((p, i) => `reference ${i + 3} = ${p.label}`).join("; ")}.`
    : "No place reference attached — keep the same house consistent across panels.";

  const styleRefText = `Reference ${placeRefs.length + 3} = the STYLE reference: match this art style EXACTLY — cel shading, clean outlines, flat color areas, soft light. Copy the art style only, never the content: the scene, the cat and the objects come from the storyboard, not from the reference picture.`;

  const isLite = (modelId || "").toLowerCase().includes("lite");
  const styleLine = isLite
    ? "Cel-shaded comic style with SOFT volume: clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills."
    : "Cel-shaded comic style with SOFT volume: bold clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills. NO glossy highlights, NO glass reflections, NO photorealistic textures — keep the cartoon poster look at all times.";

  return `Comic book page, FOUR panels on a PURE WHITE page with visible gutters between panels. Vertical 3:4. ${styleLine}

CHARACTER (match the FIRST attached reference photo EXACTLY):
${getCatReference()}

PLACE: a quiet AMERICAN SUBURB house — cozy interiors (living room with fireplace, kitchen, bedroom, bathroom, hallway, attic, basement), front yard with porch, small park. NO rural village, NO barns. ${placeRefText} A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

STYLE REFERENCE: ${styleRefText}

SCENE: time of day — ${T.timeOfDay || currentScene.timeOfDay || "daytime"} for EVERY panel, one lighting. Season — ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}: background only (windows, outdoors, decor). Storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "choose fitting details yourself"}. If the story involves a festive tree, garland or gifts: evening or night with the garland lights ON — daylight in such a scene is a mistake.

STORY:
- Product shown in use, part of the story, not a showcase: ${T.product || currentData.product}
- Idea: ${T.idea || currentIdea}
- What happens in each panel:
${buildFramesText(T)}
${currentLayout ? `- Page layout: ${getLayoutEn()}\n` : ""}
PRINCIPLES:
- SIMPLE AND READABLE: one clear action per panel. Give the artist freedom: poses, dynamics, camera angles and comic effects (speed lines, arcs, snow spray, flying debris) are his choice — a lively drawing beats a rule-following one.
- COMIC EFFECTS: when the storyboard shows a visual trace of the obstacle (cracks in the snow crust, skid marks on the floor, snow spray, flying debris, a glow around a suddenly appeared product) — draw it FIRST: the trace carries the obstacle. Add small, neat Russian sound captions (for example: «ХРУСТЬ», «БАЦ», «ВЖУХ») near the physical impact — small lettering, never half of the picture; the trace is primary, the caption is secondary. Cat's symbolic reactions («?!», «Оо», «#$%@») — only in the peak panel, exactly as the storyboard says. In the final panel — no effects, no captions: silence is the punchline.
- DEFEAT ENDING: if the storyboard says the cat accepts defeat, draw him accepting the situation with a proud, calm face (e.g., sitting inside the box, wearing the hat). No sadness, no tears, no pity — it must look like the cat's own choice.
- Panel 1 sets the scene; panel 2 grows the friction; panel 3 is THE PEAK — the biggest moment; panel 4 is the happy, dignified ending.
- The neon sign "CATON" is visible in at least two panels.
- Emotions change visibly from panel to panel, following the storyboard.
${getEmotionGuideEn()}
- The cat may look SILLY and endearing — instincts, stubbornness and physics betray him constantly; that is his nature. Forbidden: frantic panic, grimacing, clowning for an audience. The cat never knows he is funny. Even shock stays composed.
- Objects have rubbery cartoon physics (boxes squish, stretch, squeeze through narrow gaps); the cat himself stays SOLID and anatomically normal.

STRICT NEGATIVE:
- NO text except: (a) inscriptions that really exist on the product photo — the product body carries ONLY those, never the CATON brand, (b) the neon "CATON" sign, (c) small Russian sound captions and symbol reactions written in the storyboard (e.g. «ХРУСТЬ», «?!») — draw them exactly as written.
- NO photorealism; no overlapping or merged panels.
- The cat stays recognizable (same face, glasses, hoodie); his emotions follow the storyboard.`;
}

// ---------- Перевод для художника (v3.32): художнику уходит только английский ----------
function collectRuPieces() {
  const pieces = [
    { key: "idea", text: currentIdea },
    { key: "product", text: currentData.product },
    { key: "timeOfDay", text: currentScene.timeOfDay },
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
  const placeRefs = getPlaceRefs(3);
  let T = null;
  try { T = await translateToEn(); } catch (e) { /* перевод не удался — художнику уходят русские кадры */ }
  const count = Math.min(5, Math.max(1, parseInt(variantCountInput && variantCountInput.value, 10) || 1));
  comicStatus.textContent = count > 1 ? `Рисую комикс — вариантов: ${count}…` : "Рисую комикс…";
  comicStatus.style.display = "block";
  comicError.textContent = "";
  comicResult.innerHTML = "";
  generateComicBtn.disabled = true;
  const model = document.getElementById("modelSelect").value;
  const body = {
    model,
    prompt: buildImagePrompt(placeRefs, model, T),
    input_references: [
      { image_url: "https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg" },
      { image_url: currentData.productImageBase64 },
      ...placeRefs.map(p => ({ image_url: PLACES_BASE + p.name + ".jpeg" })),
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
  const rubricPrompt = prompts[r] || "";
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
Товар: ${currentData.product}
Идея: ${currentIdea}

ГОЛОС CATON:
— CATON — серьёзный герой в несерьёзной вселенной. Он не побеждает абсурд — он сохраняет достоинство внутри него. Кот может быть нелепым и милым: инстинкты, упрямство и физика подводят его — так он остаётся котом. Но он никогда не дурачится на публику и не понимает, что смешон. Дуга любой записи: обычный план → раздражение → пик события (у каждой рубрики свой род пика) → достоинство восстановлено.
— Товар — не вещь, а артефакт с избыточной мощностью: натворил то, чего от него не ждали. Характеристики НЕ перечислять (никаких ватт, режимов, сантиметров): показывай товар через то, что он натворил. Не «мощный обогреватель», а «он дул на первый режим так, как другие дуют на третий».
— Тон: сухой, мемуарный, слегка высокомерный хроникёр собственных бедствий. Он не унижает себя первым: вместо «я дурак» — сухая констатация чужой вины, сказанная как факт о мире.

ПРИЁМЫ ЖИВОЙ РЕЧИ (выбери 3–4 разных на пост). Примеры внутри — образец интонации и структуры: ДОСЛОВНО их не копируй, придумывай свои фразы в том же духе:
1. Числа с притворной точностью: «Десять минут. Двадцать. Потом час.», «Четыре раза. Может, шесть.»
2. Псевдологика вслух с серьёзным лицом: «Значит, они играют на одном поле», «На самом деле — не было.»
3. Поправка в скобках: «Я контролировал ситуацию (нет)»
4. Реплики и взгляды: короткий обмен с соседями; вопрос взглядом — ответ одним словом.
5. Обычные человеческие детали как норма мира: соседи, фикус, счёт за проживание, поездка за покупками — на их фоне абсурд читается смешнее.
6. Отсылка к прошлому подвигу кота как к установленному факту: «Так я победил пылесос» — без объяснений.
7. Словарные слова (ситуация, обстоятельства, регламент, избыточно, чрезмерно, мощность, характер, последствия) — точечная приправа: максимум 2 на пост, не подряд.

ФИРМЕННЫЙ ОБОРОТ — максимум ОДИН на пост (по желанию):
Формат: короткая сухая ироничная фраза из двух частей через точку, сказанная в момент, когда всё пошло наперекосяк: первая часть — констатация, вторая — короткое следствие. Придумай СВОЙ оборот: уникальный для этого поста, не встречавшийся в прошлых записях. Не строй пост вокруг оборота.

БЛОК ССЫЛКИ (всегда, после Пы.Сы.):
Первая строка: «🛒 <твоя формулировка>: (ссылка на товар)» — сформулируй сам: согласуй род и падеж с товаром, можешь обыграть его через сюжет (примеры: «Тот самый победитель сосульки», «Та самая шапка с помпоном»). Затем:
———
Артикул: (артикул)
Реклама. Информация о рекламодателях по ссылке: (рекламная ссылка)
Плейсхолдеры в скобках оставляй как есть — их заменит автор. Не вставляй реальные ссылки и артикулы.

ЗАПРЕЩЕНО: «жесть», «капец», «лол», «офигел» и любой чат-сленг; суетливая паника; гримасничанье и дурачество на публику; слова «быт» и однокоренные; звуковые эффекты и звукоподражания в тексте; слова «панель», «кадр» и нумерация кадров.

ШАБЛОН ЗАПИСИ (соблюдай строго):
ДНЕВНИК CATON.
Тема: <короткая ироничная тема>
<завязка: обычный план кота, будто это рядовой день, 1–2 строки>
<развитие: событие набирает ход, 2–3 строки>
<пик: кульминация события — назови конкретно, что произошло на пике, 1–2 строки>
<достоинство: восстановлено — по рубрике (добыча / позёрство с оправданием / принятие невозможного), 1 строка>
Пы.Сы. <второй панч, короткий, на другой шутке, чем финал>

ТРЕБОВАНИЯ:
1. Это ИСТОРИЯ, а не описание картинки. Не пересказывай, что нарисовано. Картинка — иллюстрация, а не сюжет.
2. Не ходи за кадрами по порядку. Хронология — только основа: можно начать с плана, оценки или последствия, если так смешнее. Минимум две строки — мысли кота, которых на картинке нет.
3. Объём: 8–14 коротких строк (без шапки «ДНЕВНИК CATON.», «Тема:» и «Пы.Сы.»). Каждая строка — законченная фраза или мысль.
4. Эмодзи: 1–2 на строку, в конце фразы, в тон сказанному. Не в каждой строке обязательно, но не меньше трёх на пост.
5. Конкретика вместо абстракций: юмор — в реакции кота на конкретную деталь, а не в перечислении состояний.
6. Если картинка расходится с замыслом — пиши так, чтобы история читалась по картинке.
7. В основном тексте истории (до Пы.Сы.) не пиши ссылку, рекламную строку и артикул — блок ссылки идёт отдельным блоком ПОСЛЕ Пы.Сы. по правилу БЛОК ССЫЛКИ.
8. Пы.Сы. — отдельной строкой, панч №2, не повторяет финальную шутку.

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
loadData().catch(e => {
  errorEl.textContent = "Не удалось загрузить данные: " + e.message;
});
