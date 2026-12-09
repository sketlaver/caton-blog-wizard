// ============================================================
// CATON Blog Wizard — app.js v3.22
// Шаги: 1 Товар → 2 Идеи → 3 Раскадровка → Комикс → История
// ============================================================

const WIZARD_VERSION = "3.22";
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
let currentStoryboard = [];
let currentLayout = "", currentDominant = 3;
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

// ---------- Библиотека поз (v3.18): каждая поза проверена на живых прогонах 09.12.2026 ----------
// Позы 2, 6 и 7 — горизонтальные прятки: морды нет по построению, это норма (исключение из правила двуногости).
const POSE_LIBRARY = [
  { ru: "кусь", en: "the cat attacks an object with a full committed BITE: jaws clamped on it, whole body pulled back against the bite with real effort, hind legs braced wide, ears pinned flat, eyes narrowed in total predatory focus, tail rigid; dead-serious attack on a completely harmless object; glasses stay on" },
  { ru: "прячки под диваном", en: "the cat hides under the sofa: only his round hindquarters and tail stick out from under it, tail straight up like an antenna; face not visible at all; seen at a three-quarter side angle, rear never straight-on" },
  { ru: "притворился подушкой", en: "the cat sits motionless between the sofa cushions pretending to be one of them: unnaturally still and stiff, eyes half-closed in forced innocence" },
  { ru: "заморозка", en: "caught red-handed standing on his hind legs on the table, one paw stretched toward the forbidden thing; whole body frozen mid-motion, ears pressed back; face tries to stay composed" },
  { ru: "коробка", en: "already settled halfway inside a cardboard box lying on its side: head and front paws inside, hind legs and tail sticking out; completely still, as if this has been his spot for hours; relaxed dignity, no climbing motion" },
  { ru: "под ковром", en: "hiding UNDER the floor rug: the rug bulges upward with a cat-shaped lump, only hindquarters and tail stick out from under the lifted edge, tail rigid; face not visible; seen at a three-quarter side angle, rear never straight-on" },
  { ru: "из-под шторы", en: "hides completely behind a floor-length curtain: only two front paws peek out from under the hem and the tail sticks out to the side, rigid; face not visible at all" }
];
function getPoseEn(name) {
  const p = POSE_LIBRARY.find(x => x.ru === (name || "").trim().toLowerCase());
  return p ? p.en : "";
}

// ---------- Библиотека вёрстки (v3.21): шаблоны страницы, проверяются на живых прогонах ----------
const LAYOUT_LIBRARY = [
  { key: "CLASSIC", en: "Template CLASSIC: zone A — wide top strip across the full width (~30% of page height); zone B — middle-left, narrow vertical panel (~35% of page width); zone C — middle-right, the DOMINANT panel (~65% of width); zone D — wide bottom strip across the full width. Separator lines between panels are straight." },
  { key: "CENTER DOMINANT", en: "Template CENTER DOMINANT: zones A and B — top row side by side (each ~50% of width, ~35% of height); zone C — center, the DOMINANT panel across the full width (~40% of height); zone D — wide bottom strip across the full width. Separator lines are straight." },
  { key: "DIAGONAL", en: "Template DIAGONAL: zone A — wide top strip across the full width; zone B — middle-left panel; zone C — the DOMINANT panel on the right, its boundary with zone B is ONE dynamic diagonal separator line; zone D — wide bottom strip across the full width. Other separator lines are straight." }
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
        "Подарочная коробка спасает от мороза — кот забирается внутрь и делает вид, что он посылка.",
        "Подарочная коробка укрывает от грома — кот дома, но всё равно залезает в коробку: так ему спокойнее.",
        "Подарочная коробка спасает от града — можно надеть её на голову."
      ],
      negative: "Товар не может иметь избыточную мощность или сверхфункции: зонт защищает от дождя, ветра и солнца, но под ним ничего не сохнет за секунду. Стихия не побеждается — от неё спасаются."
    },
    "Домашние аномалии": {
      formula: "Товар ведёт себя странно (перемещается, шуршит, не нагревается, пахнет) — хотя бытовое объяснение-противоречие. Ключ: аномалия тихая и бытовая, противоречие между наблюдаемым и ожидаемым. Сезон подкрашивает аномалию.",
      examples: [
        "Подарочная коробка стоит под ёлкой, хотя её туда никто не ставил.",
        "Из подарочной коробки пахнет свежей травой, хотя внутри ничего нет.",
        "Подарочная коробка остаётся прохладной, хотя в комнате жарко."
      ],
      negative: "Без катастроф и пострадавших. Аномалия не объясняется и не оказывается поломкой или функцией товара. Кот констатирует, не паникует."
    },
    "Миссия бытовой важности": {
      formula: "Кот выполняет обычное дело, но оно подано как задача повышенной сложности: цель — препятствия по пути — мелкие неудачи. Цель может быть любой обыденной (донести до соседа, положить подарок под ёлку — и кот крадётся незаметно, как нидзю). Препятствия — сезонные или ситуационные (сугроб, лужа, чужая собака, ветер).",
      examples: [
        "Кот несёт подарочную коробку через двор, а снег забивается под крышку.",
        "Кот должен оставить подарок у двери, но на пороге сидит чужая собака.",
        "Кот добрался до двери, но коробка не проходит в щель под ней."
      ],
      negative: "Товар не аномален и не сверхмощен — только помехи мира и сезона. Без эпоса: не «спасти Новый год», а просто довести дело. Без катастроф."
    },
    "Избыточная мощность": {
      formula: "Товар настолько [качество], что [абсурдно-бытовое следствие в рамках этого качества]. Ключ: качество должно быть физически свойственно товару. Свойство может повторяться между сезонами — меняется следствие.",
      examples: [
        "Подарочная коробка настолько вместительная, что в неё помещается новогодняя ёлка.",
        "Подарочная коробка настолько прохладная, что в ней можно хранить мороженое.",
        "Подарочная коробка настолько лёгкая, что её уносит весенним сквозняком."
      ],
      negative: "Качества — только реальные свойства товара: коробка может быть вместительной/прочной/лёгкой/тёплой, но зонт не сушилка, а вентилятор не обогреватель. Без аномалий (товар сам не шуршит и не перемещается). Здесь товару разрешено даже превозмогать стихию."
    },
    "Сохраняя лицо": {
      formula: "Кот оплошал с товаром (уронил, застрял, рассыпал, приклеился) — но сохранил достоинство абсурдным оправданием. Ключ: оплошность мелкая и бытовая, реакция — позёрство, а не решение проблемы. Сезон помогает ошибке (мокрые лапы, жара, ветер).",
      examples: [
        "Кот упаковал подарок, но запутался в ленте и сам стал похож на мумию — зато коробка упакована.",
        "Кот нёс коробку через лужу, поскользнулся, но удержал её над водой — и сделал вид, что это был трюк.",
        "Кот рассыпал наполнитель на ветру, но поймал его обратно в коробку и встал рядом как ни в чём не бывало."
      ],
      negative: "Оплошность — только самого кота. Без аномалий товара и без катастроф: мир не рушится, ошибся кот."
    }
  }[rubricKey(r)];

  return `Ты придумываешь идеи для комикса CATON.
Товар: ${currentData.product}${ad}
Сезон: ${season}. Факторы сезона: ${seasonGuide}.

РУБРИКА: ${r}

ФОРМУЛА: ${rubric.formula}

ПРИМЕРЫ (это образец структуры и интонации; в своих идеях подставляй текущий товар):
${rubric.examples.map((x, i) => `${i + 1}. ${x}`).join("\n")}

ЗАПРЕЩЕНО В ЭТОЙ РУБРИКЕ: ${rubric.negative}

ПРАВИЛА ФОРМЫ:
- Все 5 идей держатся одной формулы рубрики — различаются сезонными деталями и свойствами товара.
- Товар называется полным именем в каждой идее.
- Одна идея = одно предложение, 8–15 слов.
- Юмор — в точной детали или в повороте «обыденное как операция повышенной сложности». Без эпоса, без каламбуров без события, без второго панча.
- Не приписывай товару свойств и функций, которых у него нет.
- Не используй слово «быт» и однокоренные в тексте идей.
- Фото товара приложено к запросу: учитывай дизайн, форму и сезонные признаки с фото. Фото — контекст, не описание в тексте.

Выдай РОВНО ОДИН нумерованный список из 5 идей. Без заголовков, без пояснений.
Формат:
1. идея
2. идея
3. идея
4. идея
5. идея`;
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
  const list = lines.map(l => l.replace(/^\s*\d+[.)]\s*/, "").trim());
  return list.length ? list : [text.trim()];
}

function renderIdeas() {
  ideasList.innerHTML = "";
  ideas.forEach(idea => {
    const row = document.createElement("div");
    row.className = "idea"; // стиль из style.css: рамка, отступы, курсор
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "ideaChoice";
    const span = document.createElement("span");
    span.style.cssText = "flex:1;font-size:14px;";
    span.textContent = idea;
    row.appendChild(radio);
    row.appendChild(span);
    const select = () => {
      currentIdea = idea;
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
  if (custom) currentIdea = custom;
  if (!currentIdea) return;
  displayIdea.textContent = currentIdea;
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
  return `Ты — раскадровщик комикса CATON (4 кадра, вертикаль 3:4, один пост — одна картинка).
Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Товар: ${currentData.product}
Идея: ${currentIdea}
${currentData.adlink ? `Рекламная строка: ${currentData.adlink}` : ""}

Ты придумываешь ЗАМЫСЕЛ страницы. Своими решениями: композиция, ракурсы, места действия, вёрстка панелей.

КОНТЕКСТ СЦЕНЫ (табличка — заполни и держи на всю страницу):
- Сейчас ${monthName} (${season}). Учитывай контекст месяца по смыслу: декабрь и январь — новогоднее время (ёлки, подарки, украшения уместны), июнь — лето и так далее.
- Время суток подбери ПОД СЮЖЕТ один раз для всей страницы. Если в истории праздник, ёлка, гирлянда или подарки — действие вечером или ночью, огни горят, свет тёплый и красивый. Дневной свет в таком сюжете — ошибка.
- Сезон — фон во ВСЕХ кадрах, без акцентов: за окном зимой снег, летом зелень. Не подчёркивай дату, месяц или «скоро праздник» нигде.
- Контекст один для всей страницы: в каждом кадре то же время суток и тот же сезон. Менять только если сюжет прямо требует (вечер — утро после), допустимо, но не обязательно.

ДРАМАТУРГИЯ (самая важная часть, обязательна):
- 4 кадра = 4 РАЗНЫХ состояния сцены. Ни один кадр не повторяет позу, место или ситуацию предыдущего — каждое состояние продвигает историю.
- Дуга эмоций строго по кадрам: кадр 1 — уверенность или ирония; кадр 2 — раздражение, проблема нарастает; кадр 3 — КАТАСТРОФА: комичный шок, недоумение на пике, самый яркий кадр; кадр 4 — достоинство восстановлено, кот как победитель.
- Обязателен ПОВОРОТ в кадре 3: товар или обстоятельства срабатывают ЧРЕЗМЕРНО — что-то рухнуло, взорвалось, улетело, замело, взбесилось, перегрелось. Не «мелкая неприятность» и не «кот размышляет».
- Образ катастрофы должен быть ФИЗИЧЕСКИ ИЗОБРАЗИМ: кто-то кого-то несёт, тянет, толкает, накрывает, засыпает — приложенная сила и видимый результат. Условная метафора без приложения сил (пример НЕправильного: «шапка раздулась парусом и тянет кота вверх») — не образ, а загадка для художника: он нарисует вместо неё ближайшую знакомую метель.
- ЗАКОН МАСШТАБА: катастрофа крупно и необратимо меняет ВСЮ сцену — комната завалена, двор превращён в поле катастрофы, предмет вырос до гротескных размеров, порядок сменился хаосом. Лёгкое столкновение или маленькая оплошность — не катастрофа, а лишь намёк на неё. После кадра 3 мир должен выглядеть так, чтобы кадр 4 с котом-победителем читался как эпилог великодушия.
- Причина катастрофы — товар или физика мира, а не глупость кота. Кот не клоун.
- Товар встроен в события, а не показан как витрина.
- Не используй слово «быт» и однокоренные.

РАКУРСЫ (смелость разрешена, но дозирована):
- Максимум ОДИН смелый ракурс на всю страницу: POV изнутри предмета (взгляд изнутри коробки наружу), сквозь щель, снизу (worm's-eye), от пола, вид сверху. Эталон удачи — «POV изнутри коробки». POV — приём, а не привычка: не в каждом кадре и не в каждом посте.
- В остальных кадрах — обычные ракурсы (общий, средний, крупный план).
- В поле "camera" пиши ракурс как прямую команду художнику: «POV изнутри коробки наружу», «снизу от пола», «впритык сквозь щель», а не «красивый ракурс».

СМЕШНАЯ ПОЗА (главный комедийный акцент страницы — но не любой ценой):
- В ОДНОМ кадре страницы кот должен получить комичную позу ИЗ БИБЛИОТЕКИ ПОЗ (список ниже) — ЕСЛИ она естественно служит сюжету. Впишешь её название в поле "pose" этого кадра. Не придумывай свою позу — используй проверенную:
  1. кусь — кот с полной серьёзностью кусает предмет
  2. прятки под диваном — виден только зад и хвост, морды нет
  3. притворился подушкой — сидит между подушек, изображая одну из них
  4. заморозка — пойман с лапой, тянувшейся к запретному
  5. коробка — уже наполовину устроился в коробке и лежит тихо
  6. под ковром — виден только зад и хвост из-под края ковра
  7. из-под шторы — из-под шторы торчат только лапы и хвост
- ПОЗА — ДВИГАТЕЛЬ ДЕЙСТВИЯ, а не вставка. Эталон: ветер сносит кота — и он вцепился зубами в ветку дерева, чтобы не унесло; поза здесь и есть суть катастрофы кадра. Если поза требует ПЕРЕДЕЛАТЬ действие кадра под себя (а не вырастает из него) — это неправильная поза для этой раскадровки.
- Если НИ одна поза не ложится на сюжет естественно — оставь "pose": "" во всех кадрах: страница без библиотечной позы лучше страницы с натянутой.
- Детали позы можно уточнить через поле "action" этого кадра, но базовая поза — из списка.
- В поле "pose" остальных кадров пиши "".
- Морда в кадре НЕ обязательна: частично видимый кот — полноценное решение позы и один из самых смешных ходов. Позы 2, 6 и 7 — горизонтальные прятки: морды нет по построению, это норма.
- В остальных кадрах позы обычные, но живые. Суетливая паника и клоунада по-прежнему запрещены.

МЕСТО ДЕЙСТВИЯ (библиотека):
- Выбирай место из списка: двор (у дома), гостиная, кухня, спальня, ванная, прихожая, чердак, подвал, парк.
- Место можно менять между кадрами, если этого требует история (дом ↔ двор ↔ парк) — но логично, без телепортаций внутри одной сцены.
- В поле "place" пиши название из списка, а детали локации — через запятую (пример: "двор, крыльцо, зима").

ВЁРСТКА (выбери РОВНО ОДИН шаблон и распредели кадры по зонам):
- Шаблон «КЛАССИКА»: зона A — верхняя широкая полоса во всю ширину (~30% высоты страницы); зона B — середина слева, узкая вертикальная (~35% ширины); зона C — середина справа, ДОМИНАНТ (~65% ширины); зона D — нижняя широкая полоса во всю ширину. Границы — прямые.
- Шаблон «ДОМИНАНТА В ЦЕНТРЕ»: зона A — верх слева и зона B — верх справа, рядышком (каждая ~50% ширины, ~35% высоты); зона C — центр, ДОМИНАНТ во всю ширину (~40% высоты); зона D — нижняя полоса во всю ширину. Границы — прямые.
- Шаблон «ДИАГОНАЛЬ»: зона A — верхняя широкая полоса во всю ширину; зона B — середина слева; зона C — ДОМИНАНТ справа, граница между зонами B и C — одна динамичная НАКЛОННАЯ (диагональная) линия разделения; зона D — нижняя широкая полоса. Остальные границы — прямые.
- Кульминационный кадр ставь в ДОМИНАНТНУЮ зону (не меньше 40% площади страницы). Финальный кадр — всегда отдельная полноценная панель, не вставка в углу.
- Панели НЕ перекрываются и НЕ выходят за края страницы: каждая занимает свою зону, между соседними всегда видимый разделитель — чистая белая щель или тонкая линия.
- В поле "layout" пиши НА АНГЛИЙСКОМ: имя шаблона (CLASSIC / CENTER DOMINANT / DIAGONAL) и раскладку кадров, пример: "CLASSIC: panel 1 — zone A; panel 2 — zone B; panel 3 — zone C (dominant); panel 4 — zone D".

ЭМОЦИИ КОТА:
- Выражение морды уникально в каждом кадре и идёт ПО ДУГЕ истории: уверенный или ироничный в начале, раздражённый или недовольный при проблеме, недоумевающий или шокированный в катастрофе, восстанавливающий достоинство в финале.
- Шок и удивление — можно. Суетливая паника и клоунада — нет. В финальном кадре — всегда достоинство.
${getEmotionGuideRu()}
- В поле "mood" пиши ярлык из словаря плюс короткую физическую примету, пример: "ШОК: уши прижаты, зрачки сжаты, корпус откинулся".

СВЕТОВАЯ ПРЕСЕТ-СЦЕНА (эффект «красивого кадра»):
- Ровно в ОДНОМ кадре страницы появляется световой/стихийный эффект — «кадр-открытка», встроенный в сюжет. Пресет на выбор:
  ЭПИК — стихия или сила бушует вокруг кота: молнии, вихрь снега, ледяные кристаллы, луч света сверху. Кот спокоен внутри стихии; контраст «маленький кот — огромная стихия».
  ПРОЖЕКТОР — театральный прожектор или сценический свет, которого в комнате быть не должно: пафосная подача бытового, позёрство.
  ТИШИНА — тёплый закатный или вечерний свет, мягкие тени, силуэт: суета мира улеглась. Идеален для финала.
- Правила: эффект должен быть МОТИВИРОВАН сюжетом (стихия — от товара или происшествия кадра; прожектор — кто-то включил; тишина — после катастрофы). Стихия НЕ враг: кот либо внутри неё, либо игнорирует её, либо наблюдает. ОДНА яркая деталь масштаба (одна огромная луна, один луч, один вихрь) — не каша из десяти молний. Остальным кадрам — обычный свет сцены (см. контекст сцены).
- ВОЗМОЖНОСТЬ (не правило): в кадре с эффектом фон можно ПОЛНОСТЬЮ ЗАМЕНИТЬ — вместо комнаты или двора оставить тёмную заливку или пустую сцену, из которой свет и выделяет героя (сценический прожектор, огромная луна на тёмном небе). Применяй, только если это делает кадр сильнее и не ломает сюжет; если заменяешь — допиши в поле "camera" или "action" этого кадра, что фон заменён (пример: «прожектор, фон — тёмная заливка»). Кадры без эффекта не трогай.
- Естественные слоты: ЭПИК — катастрофа (кадр 3); ТИШИНА или ПРОЖЕКТОР — финал (кадр 4). Решение за тобой, если сюжет требует иначе.
- В поле "light" пиши: "epic", "spotlight" или "quiet"; в кадрах без эффекта — "".

Верни СТРОГО JSON без markdown:
{
  "scene": {"time_of_day": "morning|day|evening|night", "season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "layout": "краткое описание вёрстки страницы",
  "dominant_frame": 1-4,
  "frame1": {"action": "...", "camera": "...", "place": "...", "mood": "...", "light": "", "pose": ""},
  "frame2": {"action": "...", "camera": "...", "place": "...", "mood": "...", "light": "", "pose": ""},
  "frame3": {"action": "...", "camera": "...", "place": "...", "mood": "...", "light": "epic", "pose": ""},
  "frame4": {"action": "...", "camera": "...", "place": "...", "mood": "...", "light": "quiet", "pose": ""}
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
    currentDominant = Number(sb.dominant_frame) || 3;
    currentScene.timeOfDay = sb.scene?.time_of_day || "";
    currentScene.seasonDetails = sb.scene?.season_details || "";
    currentStoryboard = [1, 2, 3, 4].map(i => ({
      action: sb[`frame${i}`]?.action || "",
      camera: sb[`frame${i}`]?.camera || "",
      place: sb[`frame${i}`]?.place || "",
      mood: sb[`frame${i}`]?.mood || "",
      light: sb[`frame${i}`]?.light || "",
      pose: sb[`frame${i}`]?.pose || ""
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
    const extras = [f.camera, f.place, f.mood].filter(x => x).join(" · ");
    const lightLabel = f.light ? `<div style="color:#8e24aa;font-size:12px;margin-top:4px;">свет: ${f.light === "epic" ? "эпик" : f.light === "spotlight" ? "прожектор" : "тишина"}</div>` : "";
    const poseLabel = f.pose ? `<div style="color:#1565c0;font-size:12px;margin-top:4px;">поза: ${f.pose}</div>` : "";
    card.innerHTML = `<div style="font-size:12px;color:#999;">Кадр ${i + 1}</div>
      <p><strong>${f.action}</strong></p>
      ${extras ? `<div style="color:#666;font-size:13px;">${extras}</div>` : ""}
      ${lightLabel}${poseLabel}`;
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

function buildFramesText() {
  return currentStoryboard.map((f, i) => {
    const parts = [`frame ${i + 1}: ${f.action}`];
    if (f.camera) parts.push(`camera: ${f.camera}`);
    if (f.place) parts.push(`place: ${f.place}`);
    if (f.mood) parts.push(`expression: ${f.mood}`);
    if (f.light) parts.push(`light: ${f.light}`);
    const poseEn = getPoseEn(f.pose);
    if (poseEn) parts.push(`pose: ${poseEn}`);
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
- ДОСТОИНСТВО: глаза прикрыты наполовину, подбородок вверх, лапы сложены, осанка победителя.`;
}

function getEmotionGuideEn() {
  return `- Emotion cues (physical, use when rendering the face):
confidence = chin slightly up, calm direct gaze, faint smirk;
irony = narrowed eyes, one brow raised, restrained smile;
irritation = brows knit, ears slightly back, sidelong glance;
puzzlement = head tilted, brows raised, mouth slightly open;
SHOCK = ears flattened, eyes wide with small pupils, mouth open, body leaning back;
dignity = half-closed eyes, chin up, arms crossed, winner's posture.`;
}

function getCatReference() {
  return `Рыжий кот CATON: круглая голова, большие янтарные глаза, маленький чёрный нос, крупные белые усы, очки с тонкой оправой, синее худи. Ходит на двух лапах как человек. Характер: невозмутимый интеллектуал, джентльмен, которого предаёт физика. По умолчанию спокойное лицо с лёгкой иронией; выражение каждого кадра диктует раскадровка — стиль остаётся собранным, мимика меняется по дуге.

IDENTITY LOCK: пропорции, форма головы и морды, цвет и узор шерсти, форма глаз и ушей, очки и худи — строго по референс-фото. Дизайн персонажа НЕ менять, НЕ упрощать и не мультяшить сильнее референса. Стилизация под Pixar относится к окружению, свету и чистоте рендера, а НЕ к упрощению кота.`;
}

function buildImagePrompt(placeRefs) {
  placeRefs = placeRefs || [];
  const LIGHT_TEXT = {
    epic: "the element rages AROUND the cat — lightning, snow vortex, ice crystals, a beam of light from above — while the cat stays CALM inside it; the effect is OBVIOUS at first glance: the light dominates its panel, rim lighting outlines the cat, saturated colors; small cat vs huge element; the element is never the cat's enemy",
    spotlight: "a theatrical spotlight hits the cat — stage lighting that should NOT exist in this room; celebrity posing energy, strong contrast",
    quiet: "warm golden-hour light, soft shadows, gentle silhouette; the noise of the world has settled; peaceful epilogue energy"
  };
  const lightFrame = currentStoryboard.findIndex(f => f.light);
  const lightText = lightFrame === -1
    ? "No special light effect on this page — keep the scene lighting consistent across panels."
    : `Panel ${lightFrame + 1} carries the ONE beautiful light effect: ${LIGHT_TEXT[currentStoryboard[lightFrame].light] || LIGHT_TEXT.epic}. It is BUILT INTO THE STORY, not decoration, with ONE large scale detail (one huge moon, one beam, one vortex) — not ten. Render the effect as FLAT 2D comic-book graphics layered on top of the 3D scene — clean bold shapes, poster colors, hard edges, like a hand-drawn sticker on a 3D render; the cat himself stays FULLY 3D with volume and soft shading. If the storyboard mentions a replaced or dark background for this panel, replace THIS panel's background with a dark poster-like fill or bare void — the light isolates the hero. Only this panel changes.`;

  const placeRefText = placeRefs.length
    ? `Attached place references: ${placeRefs.map((p, i) => `reference ${i + 3} = ${p.label}`).join("; ")}.`
    : "No place reference attached — keep the same house consistent across panels.";
  const poseFrame = currentStoryboard.findIndex(f => getPoseEn(f.pose));
  const poseText = poseFrame === -1
    ? "At least ONE panel shows a physically comic pose; a partially visible cat (only rear and tail, only paws) is a valid and welcome comic pose."
    : `Panel ${poseFrame + 1} carries the comic pose — render it EXACTLY as written in that panel's "pose" hint; do not replace it with a different pose.`;

  return `Comic book page, 4 panels, asymmetric editorial layout on a PURE WHITE page background with thin white gutters. Vertical 3:4. STYLIZED 3D animation, like a frame from an animated feature film (Pixar-like render) — NOT photorealistic photography.

CHARACTER (match the FIRST attached reference photo EXACTLY):
${getCatReference()}

PLACE: a quiet AMERICAN SUBURB house — cozy interiors (living room with fireplace, kitchen, bedroom, bathroom, hallway, attic, basement), front yard with porch, small park. NO rural village, NO barns. ${placeRefText} A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

SCENE: time of day — ${currentScene.timeOfDay || "daytime"} for EVERY panel, one lighting. Season — ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}: background only (windows, outdoors, decor). Storyboard season details: ${currentScene.seasonDetails || "choose fitting details yourself"}. If the story involves a festive tree, garland or gifts: evening or night with the garland lights ON — daylight in such a scene is a mistake.

STORY:
- Product shown in use, part of the story, not a showcase: ${currentData.product}
- Idea: ${currentIdea}
- Panels:
${buildFramesText()}
${currentLayout ? `- Page layout (FOLLOW EXACTLY): ${getLayoutEn()}\n` : ""}- Dominant panel: panel ${currentDominant} — visually largest (at least 40% of the page).

RULES:
- Follow the LAYOUT TEMPLATE exactly: the zones, proportions and separator lines described in the layout line (straight or diagonal as specified). NO uniform 2x2 grid; the dominant panel is the largest and most detailed.
- Panels NEVER overlap and never run off the page: every panel sits inside its own zone, and there is ALWAYS a clean white gutter or a thin separator line between neighboring panels. Thick black borders remain forbidden.
- Camera angles and locations change between panels — one continuous scene. Storyboard hints are literal camera commands: render them exactly, never replace a planned shot with a nicer one.
- The neon sign "CATON" must be clearly visible in AT LEAST TWO panels.
- Expressions escalate: confident/ironic (1) → irritated (2) → comic shock at its peak (3) → dignity restored (4); differ visibly panel to panel.
- Emotion cues: confidence = chin up, calm gaze, faint smirk; irony = narrowed eyes, one brow raised; irritation = brows knit, ears slightly back; puzzlement = head tilted, brows raised, mouth open; SHOCK = ears flattened, eyes wide with small pupils, body leaning back; dignity = half-closed eyes, chin up, arms crossed, winner's posture.
- The cat NEVER looks like a hysterical meme cat: no slobbering panic, no cartoonish clowning. Even shock must be stylish.
- Objects have rubbery cartoon physics (boxes squish, stretch, squeeze through narrow gaps); the cat himself stays SOLID and anatomically normal.
- ${poseText}
- Comic graphic effects (speed lines, small impact stars, sparkles, sweat drops) are welcome but sparing: highlight the key moment only.

SCENE LIGHT:
${lightText}

STRICT NEGATIVE:
- NO text of any kind EXCEPT: (a) inscriptions that actually exist on the product photo, (b) the neon "CATON" sign. No numbers on panels, no captions, no speech bubbles, no labels, no watermarks, no invented words, no sound words or onomatopoeia anywhere.
- NO photorealism anywhere: no photo textures, no realistic lighting, no camera lens effects; fur, fabric, wood, glass and light are stylized 3D render. Clarity over realism — events readable at a glance.
- No photorealistic other animals; any other animals must be 3D Pixar style, not photoreal.
- No overlapping or merged panels; no missing panel separation.
- The cat must be clearly recognizable in every panel: same face, glasses, hoodie, confident dignity.`;
}

generateComicBtn.addEventListener("click", async () => {
  const placeRefs = getPlaceRefs(3);
  const count = Math.min(5, Math.max(1, parseInt(variantCountInput && variantCountInput.value, 10) || 1));
  comicStatus.textContent = count > 1 ? `Рисую комикс — вариантов: ${count}…` : "Рисую комикс…";
  comicStatus.style.display = "block";
  comicError.textContent = "";
  comicResult.innerHTML = "";
  generateComicBtn.disabled = true;
  const model = document.getElementById("modelSelect").value;
  const body = {
    model,
    prompt: buildImagePrompt(placeRefs),
    input_references: [
      { image_url: "https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg" },
      { image_url: currentData.productImageBase64 },
      ...placeRefs.map(p => ({ image_url: PLACES_BASE + p.name + ".jpeg" }))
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
          if (!src) throw new Error("не найден URL картинки");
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
    const extras = [f.camera, f.place, f.mood, f.light ? `свет: ${f.light}` : ""]
      .filter(x => x).join(", ");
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
— CATON — серьёзный герой в несерьёзной вселенной. Не клоун: клоунский мир вокруг него. Он не побеждает абсурд — он сохраняет достоинство внутри него. Дуга любой записи: обычный план → раздражение → катастрофа эпического масштаба → достоинство восстановлено.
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

ЗАПРЕЩЕНО: «жесть», «капец», «лол», «офигел» и любой чат-сленг; суетливая паника; клоунада; слова «быт» и однокоренные; звуковые эффекты и звукоподражания в тексте; слова «панель», «кадр» и нумерация кадров.

ШАБЛОН ЗАПИСИ (соблюдай строго):
ДНЕВНИК CATON.
Тема: <короткая ироничная тема>
<завязка: обычный план кота, будто это рядовой день, 1–2 строки>
<развитие: событие набирает ход, 2–3 строки>
<катастрофа: товар или мир сработали чрезмерно — назови конкретно, что именно рухнуло, улетело, накрыло, 1–2 строки>
<достоинство: кот наверху, поза победителя, 1 строка>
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
