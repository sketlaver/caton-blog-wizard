// ============================================================
// CATON Posts Wizard — posts.js v2.0
// Полная пересборка нетоварного визарда:
// 1) рубрика и условия
// 2) генерация комедийных моторов
// 3) отбор и упаковка идей
// 4) паспорт идеи
// 5) раскадровка
// 6) картинка
// 7) история
//
// Важный принцип новой версии:
// сначала смешное ядро, потом сцена, потом кадры, потом арт.
// ============================================================

const WIZARD_VERSION = "2.2.11";
// v2.1.0: текстовые модели — дипсик по умолчанию, GPT-6 Luna и GPT-5.4 по требованию
CONFIG.TEXT_MODELS = [
  { id: "openai/gpt-6-luna", label: "GPT-6 Luna (по умолчанию — дешёвая)" },
  { id: "", label: "Дипсик" },
  { id: "openai/gpt-5.4", label: "GPT-5.4 (дорогая)" }
];

// CONFIG объявлен в config.js
CONFIG.COMIC_MODELS = [
  { id: "bytedance-seed/seedream-5-0-pro", label: "Seedream Pro (качественнее, дороже — по умолчанию)" },
  { id: "bytedance-seed/seedream-5-0-lite", label: "Seedream Lite (быстро, дешевле)" }
];

// ---------- DOM ----------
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

// ---------- Context bar ----------
let contextBarEl = null;
function updateContextBar() {
  if (!contextBarEl) return;
  const timeRu = TIME_RU[currentData.timeOfDay] || "";
  const placeRu = (placeFind(currentData.place) || {}).ru || "";
  const ms = document.getElementById("modelSelect");
  const modelLabel = ms && ms.selectedIndex >= 0 && ms.options[ms.selectedIndex] ? ms.options[ms.selectedIndex].text : "";
  const parts = [
    "CATON v" + WIZARD_VERSION,
    (currentData.rubric === "os"
      ? "Режим: оси — " + (currentData.axes.scale === "daily" ? "быт" : currentData.axes.scale === "cosmic" ? "вселенная" : currentData.axes.scale === "dream" ? "сон" : "город") + " · " + (currentData.axes.tension === "aww" ? "милота" : currentData.axes.tension === "suspense" ? "тревога" : "смех") + (currentData.axes.motor !== "auto" ? " · " + (MOTOR_RU[currentData.axes.motor] || currentData.axes.motor) : "")
      : "Рубрика: " + (currentData.rubric || "не выбрана")),
    "Время: " + (currentData.timeOfDay === "any" ? "любое" : timeRu),
    "Место: " + (currentData.place === "any" ? "любое" : placeRu),
    "Кадры: " + (currentData.panels === "1" ? "1" : "4"),
    "Вёрстка: " + (currentData.layout && currentData.layout !== "auto" ? currentData.layout : "решит раскадровщик"),
    "Регистр: " + (currentData.register === "hero" ? "герой" : currentData.register === "comic" ? "комик" : "решит автор")
  ];
  if (currentData.rubric === "Подписчики") parts.push(currentData.subscribers + " подписчик(ов)");
  parts.push(holidayEnabled ? (holidayActive() ? "Праздник: активен" : "Праздник: вне сезона") : "Праздник: выключен");
  if (modelLabel) parts.push("Художник: " + modelLabel);
  contextBarEl.textContent = parts.join(" · ");
}
function initContextBar() {
  if (!contextBarEl) {
    contextBarEl = document.createElement("div");
    contextBarEl.style.cssText = "margin:8px 0;padding:8px 12px;border:1px solid #ddd;border-radius:8px;background:#f7f7f7;font-size:12px;color:#444;";
    const anchor = step1.parentElement || document.body;
    anchor.insertBefore(contextBarEl, step1);
    const ms = document.getElementById("modelSelect");
    if (ms) ms.addEventListener("change", updateContextBar);
  }
  updateContextBar();
}

// ---------- State ----------
let currentData = {
  rubric: "",
  panels: "4",
  timeOfDay: "any",
  place: "any",
  layout: "auto",
  register: "auto",
  axes: { scale: "city", tension: "laugh", motor: "auto" },
  subscribers: 1
};

let ideas = [];
let currentIdea = "";
let currentIdeaTitle = "";
let currentIdeaPassport = null;
let currentStoryboard = [];
let currentLayout = "";
let lastComicImage = null;
let comicStatus, comicError, historyBtn, historyStatus, historyError, historyResult, historyRefreshBtn, historyCopyBtn, historyVision, historyVisionLabel, variantCountInput;
let currentScene = { timeOfDay: "", seasonDetails: "" };
let holidayEnabled = true;

let ideaReqSeq = 0;
let storyboardReqSeq = 0;
let editorReqSeq = 0;

// ---------- Fetch ----------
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

function dataSnippet(data) {
  try {
    const t = JSON.stringify(data);
    return t.length > 500 ? t.slice(0, 500) + "…" : t;
  } catch (e) { return "(ответ не в JSON)"; }
}

function extractImageSrc(data) {
  const found = [];
  const B64 = "[A-Za-z0-9+/=]{40,}";
  const DATA_RE = new RegExp("^data:image/[\\w.+-]+;base64," + B64, "i");
  (function walk(x) {
    if (typeof x === "string") {
      if (DATA_RE.test(x)) found.push(x);
      return;
    }
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x && typeof x === "object") {
      const inline = x.inline_data || x.inlineData;
      if (inline && typeof inline.data === "string" && inline.data.length > 40) {
        found.push("data:" + (inline.mime_type || inline.mimeType || "image/png") + ";base64," + inline.data);
        return;
      }
      if (typeof x.b64_json === "string" && x.b64_json.length > 40 && !x.url) {
        found.push("data:image/jpeg;base64," + x.b64_json);
        return;
      }
      for (const k of Object.keys(x)) walk(x[k]);
    }
  })(data);
  let src = found[0] || null;
  if (!src) {
    const t = JSON.stringify(data || "");
    const m = t.match(new RegExp("data:image/[\\w.+-]+;base64," + B64));
    if (m) src = m[0];
  }
  if (src && src.startsWith("//")) src = "https:" + src;
  if (src && !src.startsWith("data:")) {
    const m2 = src.match(/data:image\/[\w.+-]+;base64,([A-Za-z0-9+/=]+)/);
    if (m2) src = "data:image/jpeg;base64," + m2[1];
  }
  return src;
}

// ---------- Helpers ----------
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
function escapeHtml(s) {
  return String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
function seasonOf(month) {
  if (month === 12 || month <= 2) return "зима";
  if (month <= 5) return "весна";
  if (month <= 8) return "лето";
  return "осень";
}
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function uniqueBy(arr, fn) {
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    const key = fn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}
function waitUntil(cond, ms, step) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (cond()) {
        clearInterval(timer);
        resolve(true);
      } else if (Date.now() - t0 > (ms || 600000)) {
        clearInterval(timer);
        reject(new Error("жду ответа слишком долго"));
      }
    }, step || 200);
  });
}

const TIME_RU = { morning: "утро", day: "день", evening: "вечер", night: "ночь" };
const SEASON_EN = { "зима": "winter", "весна": "spring", "лето": "summer", "осень": "autumn" };

// ---------- Rubrics ----------
const RUBRICS = {
  "Приключения": {
    formula: "Кот ведёт себя так, будто перед ним серьёзное освоение пространства, но среда отвечает мелким и приземлённым сопротивлением.",
    engine: "серьёзное чувство освоения пространства сталкивается с унизительно точным мелким сопротивлением",
    negative: "Без реальной опасности, героизации и большой угрозы.",
    pseudo: [
      "просто плохая погода без плана кота",
      "просто кот идёт и ему неудобно",
      "просто красивый пейзаж вместо смешного слома"
    ]
  },
  "Соседи": {
    formula: "Кот считает себя главным на территории, но другое животное действует по своей логике и ломает его план.",
    engine: "намерение кота не совпадает с логикой другого животного",
    negative: "Без людей, жестокости и катастроф.",
    pseudo: [
      "два животных просто стоят рядом",
      "сосед не меняет смысл действия",
      "милота без столкновения логик"
    ]
  },
  "Миссии": {
    formula: "Кот ставит перед собой конкретную малую цель и идёт к ней с полной серьёзностью; мешают среда, устройство места и ход действия.",
    engine: "ясная цель + серьёзный метод + препятствие, делающее способ несоразмерным цели",
    negative: "Без аномалий мира, без катастроф, без товара, без участия другого животного как необходимого партнёра.",
    pseudo: [
      "цель расплывчата",
      "кот просто существует в среде",
      "нет наблюдаемого исхода"
    ]
  },
  "Дневниковые зарисовки": {
    formula: "Абсурдность обыденного: кот существует нелепо или мило, но с полной уверенностью, что так и надо.",
    engine: "котячья уверенность делает нелепый момент нормой",
    negative: "Без обязательного сквозного сюжета и развязки.",
    pseudo: [
      "просто милая картинка без точного момента",
      "случайная поза без характера",
      "четыре кадра одного и того же состояния"
    ]
  },
  "Работа": {
    formula: "Кот работает частным детективом: берётся за маленькое бытовое дело, применяет кошачьи методы и старается выглядеть собранным профессионалом, но среда, бытовая техника, собственная кошачья физика или слишком самоуверенное толкование улик ломают его рабочий контроль.",
    engine: "серьёзный профессиональный метод рождает комическую ложную значительность или неловкость",
    negative: "Без тяжёлого криминала, людей, полиции, настоящего оружия, корма, миски и питомьего быта. Очки и синее худи неизменны. В каждой идее нужен детективный инструмент в действии. Кот действует один.",
    pseudo: [
      "просто кот в роли детектива без рабочего слома",
      "инструмент есть, но не создаёт кадр",
      "юмор держится на подписи, а не на картинке"
    ]
  },
  "Подписчики": {
    formula: "Популярность как визуальный перекос. Слава проявляется через один ясный носитель; смешон разрыв между уровнем признания и конкретным моментом.",
    engine: "слава материализуется в одном носителе и оказывается несоразмерной моменту",
    negative: "Фанаты только коты, кошки и котята в одежде. Без людей. Цифра подписчиков встроена в сцену как объект мира. Не открытка и не нейтральный постер.",
    pseudo: [
      "красивая картинка с цифрой без смешного перекоса",
      "толпа не связана с числом",
      "нет одного ясного носителя славы"
    ]
  }
};

// ЧИСТАЯ СИСТЕМА МЕХАНИК РУБРИК (01.01.2027): носитель панча, тип панча,
// второй слой смеха, риск мотора. Словарь и тест выверены с владельцем.
const RUBRIC_SYSTEM = {
  "Приключения": {
    carrier: "маленькое препятствие, непропорциональное масштабу позы или маршрута",
    punch: "событие или состояние",
    second: "кот сохраняет исследовательское достоинство посреди унизительной мелочи",
    riskM: "сливается с Миссиями; без препятствия — просто «кот застрял»"
  },
  "Соседи": {
    carrier: "действие или присутствие соседа, ломающее план кота своей собственной нормальностью",
    punch: "событие",
    second: "кот продолжает мыслить ситуацию в своей логике, не замечая чужую",
    riskM: "сосед становится просто странным, а кот пассивен; обе логики внешние — смеха над котом нет"
  },
  "Миссии": {
    carrier: "слишком тяжёлый, сложный или торжественный метод ради мелкой задачи",
    punch: "событие или вердикт",
    second: "кот абсолютно убеждён в адекватности процедуры (несоразмерность способа смеётся и над самим котом)",
    riskM: "путается с Работой; задача выглядит пустяковой без комического контраста; способ, соразмерный задаче, НЕ даёт мотор — метод обязан быть чрезмерным или торжественным, иначе сцена съезжает в контраст Приключений"
  },
  "Дневниковые зарисовки": {
    carrier: "само зафиксированное состояние плюс спокойная уверенность кота",
    punch: "состояние",
    second: "кот держит нелепость как норму, достижение или обычность",
    riskM: "низкая событийность; легко получить просто милую картинку"
  },
  "Работа": {
    carrier: "инструмент в действии + причинный слом + финальная профессиональная трактовка",
    punch: "вердикт, иногда событие+вердикт",
    second: "кот интерпретирует абсурд как полноценный кейс (самонадеянное толкование улик)",
    riskM: "без инструмента распадается; без профессиональной рамки превращается в Миссию"
  },
  "Подписчики": {
    carrier: "физический объект мира, в который встроено число подписчиков",
    punch: "состояние или событие",
    second: "кот ведёт себя так, будто это естественная часть жизни и статуса",
    riskM: "число становится декором, масштаб не влияет на сцену"
  }
};

// ---------- Seasons / holiday ----------
const seasonGuide = {
  "зима": "среда холодная, плотная, с ограничением комфорта и свободы действия",
  "весна": "среда переходная, влажная и неустойчивая",
  "лето": "среда перегретая, вязкая и утомляющая",
  "осень": "среда сырая, ветреная и менее удобная"
};

function holidayActive() {
  const d = new Date();
  const m = d.getMonth(), day = d.getDate();
  if (m === 10 && day >= 20) return true;
  if (m === 11) return true;
  if (m === 0 && day <= 14) return true;
  return false;
}
function holidayBlockRu() {
  return holidayActive()
    ? "ПРАЗДНИЧНЫЙ ПЕРИОД (20 ноября — 14 января). ИВЕНТ — это мир, а не аксессуар: ёлки, гирлянды, шары на деревьях, снеговики, коробки-подарки, огни — легальные и обычные части мира в этот период. Ритм праздника в пачке: 2–4 из 5 идей дышат праздником ПО СМЫСЛУ — через объекты мира и события (ёлка, подарки, огни), а не словесно; хотя бы одна идея живёт обычной жизнью места без праздничных объектов. Новогодняя шапка на коте — ОБЯЗАТЕЛЬНА во всех идеях и кадрах праздничного периода (канон владельца), но шапку в текстах идей НЕ упоминай: она пасхалка и вшивается в кадры автоматически. Не превращай ВСЕ идеи в праздник; но и не вычищай праздник из идей — в этот период он часть мира."
    : "ПРАЗДНИЧНОГО ДЕКОРА НЕТ: ёлки, гирлянды, огоньки, венки, подарочные коробки и новогодняя шапка запрещены.";
}

// ---------- Seeds ----------
const SEED_MECHANICS = [
  "пропажа или странность в мире",
  "скрытая зависимость раскрывается",
  "ошибка масштаба",
  "слишком серьёзный метод для малой цели",
  "инструмент создаёт неловкость",
  "ложная простота",
  "преждевременная уверенность",
  "не тот отклик от среды",
  "устройство места важнее силы",
  "точность мешает больше, чем помогает",
  "контроль ломается от одной мелочи"
];
const SEED_VISUALS = [
  "искажённое лицо через инструмент",
  "кот застрял в слишком точной геометрии",
  "важная поза разбивается о мелкую физику",
  "маленькая вещь выглядит чрезмерно значительной",
  "кот слишком серьёзен в явно неудобной ситуации",
  "внимание кота сосредоточено не там, где зритель уже видит катастрофу"
];

// ---------- Memory ----------
const MEMORY_SCHEMA = "2.0.0";
const MEMORY_DRAFT_KEY = "caton_memory_draft_v2_0";
let MEMORY = null;
let lastSeedMechanic = "";
let lastSeedVisual = "";
let CATON_PROFILE = null;

const memoryStatusEl = document.getElementById("memory-status");
const publishedBtn = document.getElementById("publishedBtn");
const downloadMemoryBtn = document.getElementById("downloadMemoryBtn");

function createEmptyMemory() {
  return {
    schema_version: MEMORY_SCHEMA,
    updated_at: new Date().toISOString(),
    posts: [],
    choices: [],
    title_history: []
  };
}
function memoryFromServer(data) {
  if (!data || typeof data !== "object") return createEmptyMemory();
  if (!Array.isArray(data.posts)) data.posts = [];
  if (!Array.isArray(data.choices)) data.choices = [];
  if (!Array.isArray(data.title_history)) data.title_history = [];
  return {
    schema_version: MEMORY_SCHEMA,
    updated_at: data.updated_at || new Date().toISOString(),
    posts: data.posts,
    choices: data.choices,
    title_history: data.title_history
  };
}
function loadMemoryDraft() {
  try {
    const raw = localStorage.getItem(MEMORY_DRAFT_KEY);
    if (!raw) return null;
    return memoryFromServer(JSON.parse(raw));
  } catch (e) {
    return null;
  }
}
function saveMemoryDraft() {
  try {
    if (!MEMORY) return;
    MEMORY.updated_at = new Date().toISOString();
    localStorage.setItem(MEMORY_DRAFT_KEY, JSON.stringify(MEMORY));
  } catch (e) {}
}
async function loadMemory() {
  let server = null;
  try {
    const r = await fetch("./memory.json", { cache: "no-cache" });
    if (r.ok) server = memoryFromServer(JSON.parse(stripHtmlWrapper(await r.text())));
  } catch (e) {}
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
      idea: it.text || "",
      chosen: i === chosenIdx,
      passport: it.passport || null
    }))
  });
  saveMemoryDraft();
}
function appendPublishedPostToMemory(surprise) {
  const m = ensureMemory();
  const idx = ideas.findIndex(x => x.text === currentIdea);
  const now = new Date().toISOString();
  const chosen = idx >= 0 ? ideas[idx] : null;
  const rec = {
    id: now.replace(/[:.]/g, "-").slice(0, 19),
    created_at: now,
    published: true,
    rubric: currentData.rubric,
    location: currentData.place === "any" ? "" : currentData.place,
    season: seasonOf(new Date().getMonth() + 1),
    panels: currentData.panels === "1" ? 1 : 4,
    title: currentIdeaTitle || "",
    idea: currentIdea || "",
    source: {
      seed_mechanic: lastSeedMechanic || "",
      seed_visual: lastSeedVisual || "",
      was_author_choice: surprise ? false : idx >= 0
    },
    selection_mode: surprise ? "surprise_accept" : "choice",
    passport: chosen?.passport || currentIdeaPassport || null
  };
  m.posts.push(rec);
  if (rec.title) m.title_history.push({ title: rec.title, post_id: rec.id, created_at: now });
  saveMemoryDraft();
  return rec;
}
function memoryRecentPosts(limit) {
  return ensureMemory().posts
    .filter(p => p.published)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, limit || 16);
}
function buildMemorySummary() {
  const recent = memoryRecentPosts(14);
  if (!recent.length) {
    return "Память пуста: избегай буквальных дублей внутри текущей пятёрки и не повторяй один и тот же визуальный пик дважды.";
  }
  const sameRubric = recent.filter(p => p.rubric === currentData.rubric);
  const lines = [];
  if (sameRubric.length) {
    lines.push("Недавние публикации этой рубрики — не повторяй близко:");
    sameRubric.slice(0, 8).forEach(p => {
      const pp = p.passport || {};
      const parts = [
        p.title ? `«${p.title}»` : "без названия",
        pp.visual_peak ? `пик: ${pp.visual_peak}` : "",
        pp.error_or_resistance ? `сбой: ${pp.error_or_resistance}` : ""
      ].filter(Boolean);
      lines.push("- " + parts.join(" — "));
    });
  }
  const titleDupes = recent.map(p => p.title).filter(Boolean);
  if (titleDupes.length) {
    lines.push("Не повторяй заголовки и слишком близкие формулировки: " + titleDupes.slice(0, 10).join("; ") + ".");
  }
  return lines.join("\n");
}
function pickBiasedSeedMechanic() {
  const recent = memoryRecentPosts(20);
  if (!recent.length) return pickRandom(SEED_MECHANICS);
  const counts = new Map();
  recent.forEach(p => {
    const e = p.passport?.error_or_resistance || "";
    if (e) counts.set(e, (counts.get(e) || 0) + 1);
  });
  const weighted = SEED_MECHANICS.map(seed => {
    let heat = 0;
    for (const [k, v] of counts.entries()) {
      if (k.toLowerCase().includes(seed.toLowerCase()) || seed.toLowerCase().includes(k.toLowerCase())) heat += v;
    }
    return { seed, w: 1 / (1 + heat * 0.4) };
  });
  const total = weighted.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return item.seed;
  }
  return weighted[weighted.length - 1].seed;
}
function pickBiasedSeedVisual() {
  return pickRandom(SEED_VISUALS);
}

// ---------- Places ----------
const PLACES_BASE = "https://sketlaver.github.io/caton-blog-wizard/places/";
const STYLE_REF_URL = "https://sketlaver.github.io/caton-blog-wizard/style_ref.png";
const HAT_REF_URL = "https://sketlaver.github.io/caton-blog-wizard/hat_ref.jpg";
const GROUP_RU = { house: "Дом", town: "Городок", park: "Парк", mountains: "Горы и лес", beach: "Пляж и море" };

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

let PLACE_INDEX = null;
const PLACE_DESCRIPTIONS = {};
const PLACE_IMAGE_EXT = {};

function activePlaces() { return PLACE_INDEX || PLACE_REFS; }
function placeFind(name) {
  return activePlaces().find(p => p.name === name) || PLACE_REFS.find(p => p.name === name) || null;
}
function placeFilePath(p, ext) {
  return PLACES_BASE + (p.group ? p.group + "/" : "") + p.name + ext;
}
async function loadPlaceIndex() {
  try {
    const r = await fetch(PLACES_BASE + "index.json", { cache: "no-cache" });
    if (r.ok) {
      const data = JSON.parse(stripHtmlWrapper(await r.text()));
      if (Array.isArray(data) && data.length && data.every(x => x && x.name && x.ru)) PLACE_INDEX = data;
    }
  } catch (e) {}
  try {
    const rp = await fetch("https://sketlaver.github.io/caton-blog-wizard/caton_profile.txt", { cache: "no-cache" });
    if (rp.ok) CATON_PROFILE = stripHtmlWrapper(await rp.text());
  } catch (e) {}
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
    } catch (e) {}
    if (!(n in PLACE_IMAGE_EXT)) {
      for (const ext of [".jpeg", ".jpg", ".png"]) {
        try {
          const rr = await fetch(placeFilePath(p, ext), { method: "HEAD", cache: "no-cache" });
          if (rr.ok) { PLACE_IMAGE_EXT[n] = ext; break; }
        } catch (e) {}
      }
      if (!(n in PLACE_IMAGE_EXT)) PLACE_IMAGE_EXT[n] = null;
    }
  }));
}
function placeDescription(name) {
  return PLACE_DESCRIPTIONS[name] || null;
}
function rebuildPlaceSelect() {
  if (!placeSelect) return;
  const prev = currentData.place || "any";
  placeSelect.innerHTML = "";
  const anyOpt = document.createElement("option");
  anyOpt.value = "any";
  anyOpt.textContent = "Любое";
  placeSelect.appendChild(anyOpt);
  const groups = [];
  activePlaces().forEach(p => {
    const g = p.group || "house";
    if (!groups.includes(g)) groups.push(g);
  });
  groups.forEach(g => {
    const og = document.createElement("optgroup");
    og.label = GROUP_RU[g] || g;
    activePlaces().filter(p => (p.group || "house") === g).forEach(p => {
      const opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = p.ru;
      og.appendChild(opt);
    });
    placeSelect.appendChild(og);
  });
  currentData.place = (prev === "any" || activePlaces().some(p => p.name === prev)) ? prev : "any";
  placeSelect.value = currentData.place;
}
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

// ---------- UI extra ----------
function getTextModel() {
  let m = "";
  try { m = localStorage.getItem("caton_text_model") || ""; } catch (e) {}
  return m || "openai/gpt-6-luna";
}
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
  holidayCheckbox.addEventListener("change", () => { holidayEnabled = holidayCheckbox.checked; });
  holidayToggle.appendChild(holidayCheckbox);
  holidayToggle.appendChild(document.createTextNode("Праздничный период (декор и шапка)"));
  step1.insertBefore(holidayToggle, step1.firstChild);

  const tmLabel = document.createElement("span");
  tmLabel.textContent = "Текстовая модель:";
  const tmSel = document.createElement("select");
  tmSel.style.cssText = "padding:6px;font-size:13px;color:#333;";
  CONFIG.TEXT_MODELS.forEach(m => {
    const o = document.createElement("option");
    o.value = m.id;
    o.textContent = m.label;
    tmSel.appendChild(o);
  });
  tmSel.value = getTextModel();
  tmSel.addEventListener("change", () => {
    try { localStorage.setItem("caton_text_model", tmSel.value); } catch (e) {}
  });
  const tmWrap = document.createElement("label");
  tmWrap.style.cssText = "display:flex;align-items:center;gap:8px;color:#999;font-size:12px;margin-bottom:12px;";
  tmWrap.appendChild(tmLabel);
  tmWrap.appendChild(tmSel);
  step1.insertBefore(tmWrap, holidayToggle.nextSibling);

  const lyLabel = document.createElement("span");
  lyLabel.textContent = "Вёрстка:";
  const lySel = document.createElement("select");
  lySel.style.cssText = "padding:6px;font-size:13px;color:#333;";
  [
    ["auto", "Пусть раскадровщик решит (дефолт — ЛЮБИМАЯ)"],
    ["ASYMMETRIC CLASSIC", "ЛЮБИМАЯ (ASYMMETRIC CLASSIC)"],
    ["DYNAMIC TILT", "ДИНАМИКА (DYNAMIC TILT)"],
    ["DIAGONAL CASCADE", "ЛЕСЕНКА (DIAGONAL CASCADE)"],
    ["SHARDS", "ОСКОЛКИ (SHARDS)"],
    ["ROUNDED SOFT", "МЯГКИЙ АЛЬБОМ (ROUNDED SOFT)"],
    ["SPLASH PIVOT", "СПЛЭШ (SPLASH PIVOT)"]
  ].forEach(pair => {
    const o = document.createElement("option");
    o.value = pair[0];
    o.textContent = pair[1];
    lySel.appendChild(o);
  });
  lySel.value = currentData.layout || "auto";
  lySel.addEventListener("change", () => {
    currentData.layout = lySel.value;
    updateContextBar();
  });
  const lyWrap = document.createElement("label");
  lyWrap.style.cssText = "display:flex;align-items:center;gap:8px;color:#999;font-size:12px;margin-bottom:12px;";
  lyWrap.appendChild(lyLabel);
  lyWrap.appendChild(lySel);
  step1.insertBefore(lyWrap, holidayToggle.nextSibling);

  const rgLabel = document.createElement("span");
  rgLabel.textContent = "Регистр:";
  const rgSel = document.createElement("select");
  rgSel.style.cssText = "padding:6px;font-size:13px;color:#333;";
  [
    ["auto", "Решает автор идей"],
    ["hero", "Герой (всерьёз)"],
    ["comic", "Комик (бытовой)"]
  ].forEach(pair => {
    const o = document.createElement("option");
    o.value = pair[0];
    o.textContent = pair[1];
    rgSel.appendChild(o);
  });
  rgSel.value = currentData.register || "auto";
  rgSel.addEventListener("change", () => {
    currentData.register = rgSel.value;
    updateContextBar();
  });
  const rgWrap = document.createElement("label");
  rgWrap.style.cssText = "display:flex;align-items:center;gap:8px;color:#999;font-size:12px;margin-bottom:12px;";
  rgWrap.appendChild(rgLabel);
  rgWrap.appendChild(rgSel);
  step1.insertBefore(rgWrap, holidayToggle.nextSibling);

  const osOpt = document.createElement("option");
  osOpt.value = "os";
  osOpt.textContent = "Оси";
  rubricSelect.appendChild(osOpt);
  Array.from(rubricSelect.options).forEach(o => { if (o.value !== "os") o.remove(); });
  rubricSelect.value = "os";
  const rubLabel = rubricSelect.closest("label");
  if (rubLabel) rubLabel.style.display = "none"; else rubricSelect.style.display = "none";

  const axesBox = document.createElement("div");
  axesBox.style.cssText = "margin:10px 0 12px;";
  const axesSels = [];
  const mkAxesSel = (labelText, key, opts) => {
    const wrap = document.createElement("label");
    wrap.style.cssText = "display:flex;align-items:center;gap:8px;color:#999;font-size:12px;margin-bottom:6px;";
    const lb = document.createElement("span");
    lb.textContent = labelText;
    const sel = document.createElement("select");
    sel.style.cssText = "padding:6px;font-size:13px;color:#333;";
    opts.forEach(pair => {
      const o = document.createElement("option");
      o.value = pair[0];
      o.textContent = pair[1];
      sel.appendChild(o);
    });
    sel.dataset.key = key;
    axesSels.push(sel);
    sel.value = currentData.axes[key];
    sel.addEventListener("change", () => {
      currentData.axes[key] = sel.value;
      initContextBar();
    });
    wrap.appendChild(lb);
    wrap.appendChild(sel);
    axesBox.appendChild(wrap);
  };
  mkAxesSel("Масштаб:", "scale", [["city", "Город (кино)"], ["daily", "Быт"], ["cosmic", "Вселенная"], ["dream", "Сон"]]);
  mkAxesSel("Напряжение:", "tension", [["laugh", "Смех"], ["aww", "Милота"], ["suspense", "Тревога"]]);
  mkAxesSel("Двигатель:", "motor", [["auto", "Решит модель"], ["question", "ЗАГАДКА"], ["method", "НЕСОРОВЕРМЕННЫЙ МЕТОД"], ["pull", "ЗАТЯГИВАНИЕ"], ["expedition", "НАВЯЗАННАЯ ЭКСПЕДИЦИЯ"], ["simplify", "ЛОЖНОЕ УПРОЩЕНИЕ"], ["reflex", "ПРОВЕРКА ПО РЕФЛЕКСУ"], ["order", "ПОРЯДОК СВОИМИ РУКАМИ"], ["rival", "СОПЕРНИК"], ["chase", "ПОГОНЯ"], ["rescue", "СПАСЕНИЕ"], ["neighbor", "СОСЕД СО СВОЕЙ ЖИЗНЬЮ"]]);
  rubricSelect.parentNode.insertBefore(axesBox, rubricSelect.nextSibling);

  const diceBtn = document.createElement("button");
  diceBtn.textContent = "🎲 Кости";
  diceBtn.style.cssText = "width:100%;padding:10px;margin-top:6px;background:#37474f;color:#ffffff;border:none;border-radius:10px;font-weight:700;cursor:pointer;font-size:14px;";
  diceBtn.addEventListener("click", () => {
    const rnd = arr => arr[Math.floor(Math.random() * arr.length)];
    currentData.axes.scale = rnd(["city", "daily", "cosmic", "dream"]);
    currentData.axes.tension = rnd(["laugh", "aww", "suspense"]);
    const concrete = Object.keys(MOTOR_RU).filter(k => k !== "auto");
    currentData.axes.motor = Math.random() < 0.34 ? "auto" : rnd(concrete);
    axesSels.forEach(sel => { sel.value = currentData.axes[sel.dataset.key]; });
    // Кадры — всегда 4
    if (panelSelect.querySelector('option[value="4"]')) panelSelect.value = "4";
    currentData.panels = "4";
    // Время — случайное конкретное (ивент не трогаем)
    const timeOpts = ["morning", "day", "evening", "night"].filter(t => timeOfDaySelect.querySelector('option[value="' + t + '"]'));
    if (timeOpts.length) { currentData.timeOfDay = rnd(timeOpts); timeOfDaySelect.value = currentData.timeOfDay; }
    // Место — случайное конкретное
    const placeOpts = Array.from(placeSelect.options).map(o => o.value).filter(v => v && v !== "any");
    if (placeOpts.length) { currentData.place = rnd(placeOpts); placeSelect.value = currentData.place; }
    // Регистр — случайный из auto/герой/комик
    currentData.register = rnd(["auto", "hero", "comic"]);
    rgSel.value = currentData.register;
    // Вёрстка — случайный шаблон (не auto)
    const lyKeys = Array.from(lySel.options).map(o => o.value).filter(v => v !== "auto");
    if (lyKeys.length) { currentData.layout = rnd(lyKeys); lySel.value = currentData.layout; }
    // Рубрику (оси) и подписчиков не трогаем; ивент не трогаем
    initContextBar();
  });
  axesBox.insertBefore(diceBtn, axesBox.firstChild);
  const axesVisibility = () => { axesBox.style.display = "block"; };
  axesVisibility();

  if (subscribersBox) {
    subscribersBox.style.display = rubricSelect.value === "Подписчики" ? "block" : "none";
    rubricSelect.addEventListener("change", () => {
      subscribersBox.style.display = rubricSelect.value === "Подписчики" ? "block" : "none";
    });
  }
})();
loadPlaceIndex();

// ---------- Memory UI ----------
(function ensureMemoryUI() {
  if (document.getElementById("memory-status")) return;
  const host = step2.querySelector(".info-block") || step2;

  const box = document.createElement("div");
  box.style.cssText = "margin-top:10px;display:flex;flex-direction:column;gap:8px;";

  const st = document.createElement("div");
  st.id = "memory-status";
  st.style.cssText = "font-size:13px;color:#666;line-height:1.4;";
  box.appendChild(st);

  const pub = document.createElement("button");
  pub.id = "publishedBtn";
  pub.textContent = "Пост опубликован — записать в память";
  pub.style.cssText = "display:none;width:100%;padding:10px;";
  box.appendChild(pub);

  const dl = document.createElement("button");
  dl.id = "downloadMemoryBtn";
  dl.textContent = "Скачать память";
  dl.className = "secondary";
  dl.style.cssText = "width:100%;padding:10px;";
  box.appendChild(dl);

  host.parentNode.insertBefore(box, host.nextSibling);

  window.publishedBtn = pub;
  window.downloadMemoryBtn = dl;
})();
const publishedBtn2 = document.getElementById("publishedBtn");
const downloadMemoryBtn2 = document.getElementById("downloadMemoryBtn");
const memoryStatusEl2 = document.getElementById("memory-status");

if (publishedBtn2) {
  publishedBtn2.addEventListener("click", () => {
    const rec = appendPublishedPostToMemory();
    if (memoryStatusEl2) memoryStatusEl2.textContent = "Записано в память: «" + (rec.title || "без названия") + "». Теперь скачай memory.json и залей его в GitHub.";
    publishedBtn2.style.display = "none";
  });
}
if (downloadMemoryBtn2) {
  downloadMemoryBtn2.addEventListener("click", () => {
    downloadMemoryJson();
    if (memoryStatusEl2) memoryStatusEl2.textContent = "Файл memory.json скачан. Залей его в GitHub в корень репозитория.";
  });
}

// ---------- Surprise ----------
(function ensureSurpriseBtn() {
  const sBtn = document.createElement("button");
  sBtn.id = "surpriseBtn";
  sBtn.textContent = "🎲 Генерация картинки";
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

async function surpriseMe() {
  const sBtn = document.getElementById("surpriseBtn");
  const st = document.getElementById("surpriseStatus");
  const out = document.getElementById("surpriseOut");
  sBtn.disabled = true;
  document.getElementById("surpriseBox").style.display = "block";
  out.innerHTML = "";
  st.textContent = "думаю...";
  try {
    rubricSelect.value = "os";
    const panels = "4";
    panelSelect.value = panels;
    const placeRu = (placeFind(currentData.place) || {}).ru || "";
    const ax = currentData.axes || { scale: "city", tension: "laugh", motor: "auto" };
    const scaleRu = ax.scale === "daily" ? "быт" : ax.scale === "cosmic" ? "вселенная" : ax.scale === "dream" ? "сон" : "город";
    const tensionRu = ax.tension === "aww" ? "милота" : ax.tension === "suspense" ? "тревога" : "смех";
    const motorRu = MOTOR_RU[ax.motor] || ax.motor;
    st.textContent = "думаю... (оси: " + scaleRu + " · " + tensionRu + " · " + motorRu + (placeRu ? " · " + placeRu : "") + ")";
    nextBtn.click();

    step2.style.display = "none";
    step1.style.display = "block";

    await waitUntil(() => ideas.length > 0 || errorEl.textContent !== "");
    if (errorEl.textContent) throw new Error("идеи не пришли: " + errorEl.textContent);

    const pick = pickRandom(ideas);
    currentIdeaTitle = pick.title || "";
    currentIdea = pick.text;
    currentIdeaPassport = pick.passport || null;
    document.querySelectorAll("#ideas .idea").forEach(c => c.style.background = "#fff");

    genStoryboardBtn.click();
    await waitUntil(() => currentStoryboard.length > 0 || storyboardError.textContent !== "");
    if (storyboardError.textContent) throw new Error("раскадровка не пришла: " + storyboardError.textContent);

    approveStoryboardBtn.click();

    st.textContent = "думаю... рисую картинку (это минута-две)";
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
      if (memoryStatusEl2) memoryStatusEl2.textContent = "Записано в память (сюрприз). Теперь скачай memory.json и залей его в GitHub.";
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
document.getElementById("surpriseBtn").addEventListener("click", surpriseMe);

// ---------- Step 1 -> 2 ----------
nextBtn.addEventListener("click", () => {
  currentData.rubric = rubricSelect.value;
  currentData.panels = panelSelect.value;
  currentData.timeOfDay = timeOfDaySelect.value;
  currentData.place = placeSelect.value;
  if (subscribersInput) currentData.subscribers = Math.max(1, parseInt(subscribersInput.value, 10) || 1);

  const timeRu = TIME_RU[currentData.timeOfDay] || "";
  const placeRu = (placeFind(currentData.place) || {}).ru || "";
  displayRubric.textContent =
    [(currentData.rubric === "os" ? "Оси: " + (currentData.axes.scale === "daily" ? "быт" : currentData.axes.scale === "cosmic" ? "вселенная" : currentData.axes.scale === "dream" ? "сон" : "город") + " · " + (currentData.axes.tension === "aww" ? "милота" : currentData.axes.tension === "suspense" ? "тревога" : "смех") : currentData.rubric), currentData.timeOfDay !== "any" ? timeRu : "", currentData.place !== "any" ? placeRu : ""].filter(Boolean).join(" · ")
    + (currentData.rubric === "Подписчики" ? " · " + currentData.subscribers + " подписчик(ов)" : "");
  initContextBar();

  step1.style.display = "none";
  step2.style.display = "block";
  refreshIdeas();
});

backBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step1.style.display = "block";
  initContextBar();
});

// ---------- Оси (свободная сборка) ----------
const MOTOR_RU = { auto: "решит модель", question: "загадка", method: "несоразмерный метод", pull: "затягивание", expedition: "навязанная экспедиция", simplify: "ложное упрощение", reflex: "проверка по рефлексу", order: "порядок своими руками", rival: "соперник", chase: "погоня", rescue: "спасение", neighbor: "сосед со своей жизнью" };

function osFormulaRu() {
  const a = currentData.axes || (currentData.axes = { scale: "city", tension: "laugh", motor: "auto" });
  const scale = a.scale === "daily"
    ? "МАСШТАБ: БЫТ — малый мир: вещи, привычки, микрособытия; объекты по масштабу не больше кота."
    : a.scale === "cosmic"
    ? "МАСШТАБ: ВСЕЛЕННАЯ — масштаб ЗАДАЧИ, а не фона: задача огромнее кота на порядки, и среда не соразмерна его усилиям — путешествие, горный кряж, небоскрёб в облаках, штормовое небо; кот — точка против мира: он не может «дойти и дотянуться», он может выдержать, направить, повести; тропинка, мелкая помощь соседу, вещи — уровень БЫТА, не сюда; небесный ряд (луна, звёзды, сияние) допустим как фон, но не обязателен; почва не рвётся: это по-прежнему мир CATON без космических кораблей и фантастики."
    : a.scale === "dream"
    ? "МАСШТАБ: СОН — сновидческая сцена; ОБЯЗАТЕЛЬНЫЙ КАДР-РАМКА: один из кадров (первый или последний) — кот ложится спать или просыпается, этот кадр обозначает сон зрителю; внутри сна физика свободна: небо ниже, лестница уходит в облака, снег летит вверх — это изображение сновидения, и оно не обязано быть объяснимым; МИХАНИЗМ СНА: мир сна построен из чувств кота — чувство становится ландшафтом (тревога — сползающее небо, страх — гигантская тень, желание — дорожка в облака); задача во сне — метафора, ставшая предметом; правила сна зритель читает из кадра-рамки."
    : "МАСШТАБ: ГОРОД (КИНО) — событие значимо для мира и по масштабу не меньше кота, а лучше больше него; проверка: «если это постер фильма — его пойдут смотреть?» Пуговицы, пятна, оградки — уровень быта, не сюда.";
  const tension = a.tension === "aww"
    ? "НАПРЯЖЕНИЕ: МИЛОТА — цель тёплый «ааа»-эффект, ярко выраженный; смех не обязателен."
    : a.tension === "suspense"
    ? "НАПРЯЖЕНИЕ: ТРЕВОГА (напряжение ожидания) — «что сейчас случится?»; зритель напряжён раньше кота; исход всегда безобидный; жуть показывается, но не осуществляется."
    : "НАПРЯЖЕНИЕ: СМЕХ — комедия; смех живёт в разнице знания, несоразмерности или событиях мира; в каждой идее есть момент, смешной БЕЗ подписи: зритель видит то, чего не видят герой или звери, нелепость мира, несоразмерность; удачный итог без смешного момента не засчитывается; РАЗВОДКА СМЕХ И МОТОРА: смешон соседний слой — метод, страх, знание, спасаемый, мир; механизм события (спасение, дело, порядок) остаётся честным: реальная опасность, настоящая физика, объяснимый пик; смешить самим механизмом события нельзя.";
  const motors = { question: "ЗАГАДКА", method: "НЕСОРОВЕРМЕННЫЙ МЕТОД", pull: "ЗАТЯГИВАНИЕ", expedition: "НАВЯЗАННАЯ ЭКСПЕДИЦИЯ", simplify: "ЛОЖНОЕ УПРОЩЕНИЕ", reflex: "ПРОВЕРКА ПО РЕФЛЕКСУ", order: "ПОРЯДОК СВОИМИ РУКАМИ", rival: "СОПЕРНИК", chase: "ПОГОНЯ", rescue: "СПАСЕНИЕ", neighbor: "СОСЕД СО СВОЕЙ ЖИЗНЬЮ" };
  const motor = a.motor === "auto"
    ? "ДВИГАТЕЛЬ: решает модель — разнообразие обязательно, не более 2 идей на одном двигателе."
    : "ДВИГАТЕЛЬ: задан — " + (motors[a.motor] || a.motor) + "; ВСЕ моторы и все идеи обязаны принадлежать этому двигателю; проверь каждую идею на принадлежность — чужую перепиши на месте; вариации между собой обязательны.";
  return [scale, tension, motor].join("\n");
}

function rubricCtx(r) {
  if (r === "os") {
    const a = currentData.axes || (currentData.axes = { scale: "city", tension: "laugh", motor: "auto" });
    const aww = a.tension === "aww";
    const susp = a.tension === "suspense";
    return {
      label: "Оси: " + (a.scale === "daily" ? "быт" : a.scale === "cosmic" ? "вселенная" : a.scale === "dream" ? "сон" : "город") + " · " + (aww ? "милота" : susp ? "тревога" : "смех"),
      formula: "СБОРКА ПО ОСЯМ:\n" + osFormulaRu(),
      engine: "двигатель по оси (см. формулу осей)",
      negative: "",
      pseudo: [
        "пик без объяснимой физики («случилось так»)",
        "событие с масштабом меньше кота при масштабе «город»",
        "конфликт, который читается только с подписью"
      ],
      system: {
        carrier: aww ? "милое действие или состояние кота" : susp ? "источник тревоги — видимость" : "объект, действие или поза, несущие панч",
        punch: aww ? "состояние" : susp ? "событие → снятие тревоги (безобидный исход)" : "событие или вердикт",
        second: aww ? "тёплый «ааа»-эффект" : susp ? "жуть видимости → безобидная физика" : "смешон способ, которым кот держит себя в ситуации",
        riskM: "не повторять визуальный пик; пик обязан быть объяснимой физикой"
      }
    };
  }
  const rb = Object.assign({}, RUBRICS[r] || {});
  rb.label = r;
  rb.system = RUBRIC_SYSTEM[r] || null;
  return rb;
}

function testKind() {
  if (currentData.rubric === "Дневниковые зарисовки") return "aww";
  if (currentData.rubric === "os") return (currentData.axes || {}).tension || "laugh";
  return "laugh";
}

// ---------- Idea system ----------
function buildMotorPrompt() {
  const r = currentData.rubric;
  const season = seasonOf(new Date().getMonth() + 1);
  const seasonText = seasonGuide[season];
  const rubric = rubricCtx(r);
  const sys = rubric.system ? [
    "- НОСИТЕЛЬ ПАНЧА: " + rubric.system.carrier,
    "- ТИП ПАНЧА: " + rubric.system.punch,
    "- ВТОРОЙ СЛОЙ: " + rubric.system.second,
    "- РИСК МОТОРА (не повторяй): " + rubric.system.riskM
  ].join("\n") : "";
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";
  const registerBlock = currentData.register === "hero"
    ? "РЕГИСТР ГЕРОЯ: ГЕРОЙ — кот компетентен и отважен; слежка, расследование, спасение, экспедиция — всерьёз; ставки настоящие в рамках мира; победа настоящая; смешон мир и обстоятельства, а не кот. Разводка: торжественная поза и официальный вердикт над мелочью — это приём КОМИКА, в регистре героя он запрещён; смех здесь живёт в событиях мира — соперник, погоня, тревога, непредвиденное; весомость объекта не означает торжественность кота."
    : currentData.register === "comic"
    ? "РЕГИСТР ГЕРОЯ: КОМИК — смешон сам кот несоразмерностью: чрезмерный метод, преждевременная уверенность, самообман, парадокс храбрости (не трус, но осторожен)."
    : "РЕГИСТР ГЕРОЯ: РЕШИ САМ по замыслу, времени суток и почве — ГЕРОЙ (кот компетентен, ставки настоящие; смешон мир и обстоятельства: соперник, погоня, тревога, непредвиденное) или КОМИК (смешон сам кот несоразмерностью: чрезмерный метод, преждевременная уверенность, самообман, торжественная поза над мелочью). Торжественная поза и официальный вердикт над мелочью — приём КОМИКА, в регистре героя он запрещён. Оба легальны; милота — подтекст даже в серьёзном посте.";
  const tk = testKind();
  const testBlock = tk === "aww"
    ? `ТЕСТ ОТБОРА ДЛЯ ДНЕВНИКОВЫХ (милота, а не смех):
- есть узнаваемая эмоция или рутина кота
- есть милое действие в норме кота — не «кот мил, потому что кот»
- есть микроповорот: состояние перевернулось или проявилось иначе; если поворота нет — само состояние и есть панч
- ясно, что видит зритель и что видит кот
- тёплый «ааа»-эффект читается без подписи
Шкала: 5/5 — сильная; 4/5 — рабочая; 3 и ниже — не выдавай.`
    : tk === "suspense" ? `ТЕСТ ОТБОРА ТРЕВОГИ (напряжение ожидания):
- тревога настоящая: зритель напряжён — «что сейчас случится?»
- зритель опережает кота или разделение знания ясно
- страшное — видимость, исход всегда безобидный
- развязка объяснима физикой, а не «случилась»
- есть завершение
Шкала: 5/5 — сильная; 4/5 — рабочая; 3 и ниже — не выдавай.`
    : `ТЕСТ ОТБОРА (каждая из 5 идей обязана его пройти):
- конфликт считывается без подписи за 3 секунды
- в кадре один главный носитель панча (объект, действие, поза или связка элементов)
- есть второй слой: смешон способ, которым кот держит себя в ситуации
- есть завершение: переворот, фиксация абсурда или вердикт
- если убрать подпись, сохраняется не менее 70% эффекта
- сцена принадлежит именно мотору этой рубрики, а не соседней
Шкала: 6/6 — сильная идея; 5/6 — рабочая, если провал НЕ в пунктах 1 или 6; 4/6 и ниже — НЕ выдавай, замени.`;
  const memorySummary = buildMemorySummary();
  const seedMechanic = pickBiasedSeedMechanic();
  const seedVisual = pickBiasedSeedVisual();
  lastSeedMechanic = seedMechanic;
  lastSeedVisual = seedVisual;

  return `${CATON_PROFILE ? `ПРОФИЛЬ CATON:
${CATON_PROFILE}

` : ""}Ты придумываешь СЫРЬЁ для комедийных идей CATON — не готовые сцены, а сильные комедийные моторы.

ГЕРОЙ И МИР:
- антропоморфный рыжий кот в круглых очках и синем худи
- в мире CATON нет людей
- кот смешон не потому, что кривляется, а потому что серьёзно занят делом
- ставка мала: под угрозой удобство, порядок, план или самоощущение
- кот сохраняет достоинство

${registerBlock}

РУБРИКА: ${rubric.label}
ФОРМУЛА РУБРИКИ: ${rubric.formula}
КОМЕДИЙНЫЙ ДВИГАТЕЛЬ РУБРИКИ: ${rubric.engine}
ЗАПРЕЩЕНО: ${rubric.negative}

ЧТО СЧИТАТЬ ЛОЖНОЙ ИДЕЕЙ:
${rubric.pseudo.map(x => "- " + x).join("\n")}
- просто среда мешает коту, но у него нет ясного намерения
- просто есть предмет, но нет конфликта
- просто милая картинка без точного смешного слома
- просто сезон или декор сам по себе

ЧИСТАЯ СИСТЕМА РУБРИКИ:
${sys}

${testBlock}

КАРКАСЫ КОМЕДИЙНОГО МОТОРА (каждый мотор принадлежит одному каркасу; минимум 3 из 12 моторов — на каркасе ЗАГАДКА):
- ЗАГАДКА: в мире есть странность или пропажа — что-то не там, не видно, ведёт себя не так → кот проводит ряд проверок с полной серьёзностью (смешные места, позы, методы) → физическая разгадка, объясняющая странность → вердикт или выполнение
- РИСУЕМЫЙ ДЕТЕКТИВ: кот МОЖЕТ мыслить, решать загадки и вычислять — он детектив, ограничений на ум нет; но каждый умственный ход обязан иметь видимый носитель в кадре: мерит кромку палкой, сопоставляет две точки взгляда, помечает мелом, щурится на свет, ведёт взглядом от причины к следствию; «вычислил закономерность» — нормально, если видно КАК он это делает; если звено истории нельзя нарисовать — его не существует; каждое звено — фотогеничное и кинематографичное.
- НЕСОРОВЕРМЕННЫЙ МЕТОД: малая цель → чрезмерно тяжёлый, сложный или торжественный способ → способ сам создаёт новую проблему → финал
- ЛОЖНОЕ УПРОЩЕНИЕ: кот упрощает трудность → упрощение ломает скрытую зависимость → она раскрывается
- ПРОВЕРКА ПО РЕФЛЕКСУ: кот действует по привычке → среда изменилась и не отвечает как раньше → осознание и вердикт
- ПОРЯДОК СВОИМИ РУКАМИ: кот наводит или восстанавливает порядок → порядок требует больше усилий, чем сам повод
Запрещённый каркас: ДЕЛО + ОДНА ПОМЕХА: кот делает мелкое бытовое дело → случается одна неудача → оправдание. Это не мотор, а сцена — НЕ выдавай такие моторы.
Дополнительно: ЗАТЯГИВАНИЕ — кот начинает малое дело, процесс его увлекает, он идёт по течению без единой ошибки, финал-состояние в неожиданном масштабе; контроль не сломан — он добровольно ушёл с головой. НАВЯЗАННАЯ ЭКСПЕДИЦИЯ — обстоятельства или любопытство заводят кота туда, куда он сам бы не пошёл, путь через пространства, цель навязана или обнаружена, не выбрана.

РЕКВИЗИТ-АКТИВАТОР: в рутине героя найди предметы; предмет — не декорация, а активатор: в нём сидит цель, проблема или история; он обременяет кота делом до всякого происшествия. Не обязателен в каждой идее, но минимум 3 из 12 моторов держатся на предмете.

ПРИНЦИП ТРЕВОГИ (ожидания): всё страшное — видимость, разрешающаяся безобидной физикой: пугающий силуэт, замах, тень; раскрытие показывает обычный предмет и обычный мотив. Тревога настоящая, исход всегда безобидный. Кровь, жертвы и реальный вред — НИКОГДА; жуть показывается, но не осуществляется.

СОБЫТИЕ ДАЁТ МИССИЮ — МИССИЯ ДАЁТ ПУТЬ: в регистре ГЕРОЯ событие мира ставит коту задачу, и выполнение задачи требует перемещения — пусть локального (за угол, во двор, на крышу), но обязательного; кот не «обследует объект», а выполняет навязанное задание. Минимум половина моторов в регистре героя обязана начинаться с события мира, которое кот обязан разрулить. Пример структуры (не сцена): увидел нужду соседа → задача требует предмета из другого места → кот перемещается за ним → выполняет и возвращается.

СЕРЬЁЗНАЯ ПОДАЧА: регистр героя допускает серьёзную интригу; визуальная ночь, тени, тёмные тона — легальны; мрачный тон (безысходность, жестокость) — нет.

ОБЪЯСНИМОСТЬ ПИКА: визуальный пик обязан быть объяснимой физикой — у идеи есть ответ «почему так вышло»; пик-курьёз без причины («случилось так») — не идея, а картинка.

СТРУКТУРА ФИЛЬМА: идея собирается по обязательным полям — заполни каждое, прежде чем описывать сцену:
- КОГДА: время суток и сезон — одно на всю идею;
- ГДЕ: место и его физика именно в этом сезоне (по описанию места);
- КТО: кот; каждый дополнительный персонаж — с занятием в мире и мотивом (продавец хотдогов, почтальон, сторож): занятие даёт собственность, собственность даёт историю (обокрали — спасаем);
- ЗАЧЕМ: желание или долг кота в этот день — не «заметил странность»;
- ЧТО МЕШАЕТ: одна сила — событие, соперник, стихия/погода, техника, сосед;
- КАК: способ действия — один каркас;
- ЦЕНА: усилие или риск, которыми кот платит;
- ПИК: объяснимая физика, в которой кот действует;
- РАЗВЯЗКА: меняет мир, а не только радует глаз.
Проверка: перескажи идею одним предложением «однажды кот…». Пустое поле, противоречие сезону или месту — идея отклоняется. Склейка двух несвязанных событий («ловил венок и спасал хорька») — отклонить: одна идея — одна цепочка причин.
СПАСЕНИЕ: спасаемому угрожает реальная опасность — зажало, уносит, падает, замерзает, несёт ветер; кот платит ценой — риск, усилие, потеря; «заблудился и вывожу» — сопровождение, а не спасение: это сосед со своей жизнью, либо добавь настоящую угрозу.
ПОГОДА КАК ПРИЧИНА: стихия — источник события с видимой физикой: метель закрывает путь, ветер роняет ветки, оттепель ослабляет лёд, град гонит зверей под навес; погода видима в кадре и честна.

ТЕКСТ ИДЕИ — РАССКАЗ: поля заполни про себя, в тексте идеи их не перечисляй (без строк «КАК:», «ЦЕНА:», «КОГДА:» внутри текста); читается история, а не отчёт по форме.

ДЕЙСТВИЕ, НЕ ФИКСАЦИЯ: в пиковой части кот действует — прыгает, бежит, тащит, откапывает, удерживает, падает и поднимается. «Заметил и пошёл» — не пик.

ЛИЦО У СПАСАЕМОГО: кого кот спасает или кому помогает — персонаж с характером и поведением (как паникует, как не слушается, как благодарит), а не безликие «звери» и «мыши».

ФИЗИКА СЕЗОНА (проверяй перед идеями): назови про себя, что реально существует на месте в этот сезон, и опирайся только на это. Всё, что вне сезона, не существует: текущая вода и видимая трава зимой невозможны — скрытое под снегом для зрителя не существует. Спящие жители не участвуют: рептилии и насекомые зимой спят — активны только млекопитающие и птицы. Каждый движимый объект имеет владельца или понятное состояние (оставлен у крыльца, забыт, унесён) — никаких объектов из ниоткуда. Кот действует только тем, что на нём, или предметом с понятным владельцем и состоянием: у кота нет карманов и он не носит инструменты «просто так».

УСЛОВИЯ:
- формат поста: ${currentData.panels === "1" ? "одна панель" : "четыре панели"}
- сезон: ${season} (${seasonText})
- время суток: ${currentData.timeOfDay === "any" ? "не зафиксировано" : TIME_RU[currentData.timeOfDay]}
- место (почва): ${currentData.place === "any" ? "не зафиксировано" : placeRu}
- ОБЯЗАТЕЛЬНО — мотивы обязаны существовать в заданных условиях, иначе идея бракованная:
- время суток: если задана ночь — свет в сцене только искусственный или лунный (фонари, окна, светящиеся вывески, гирлянды); тени, отражения, тишина — ночные атрибуты; дневной свет в ночной идее запрещён. Если задан день — темнота и фонарь как единственный источник света запрещены. Если время «не зафиксировано» — выбери одно значение и держи его во всех кадрах идеи. Если время суток задано — минимум 3 из 5 идей должны строить гэг на мотивах этого времени суток (для ночи: свет фонарей и окон, тени, отражения); объект-фонарь без света в гэге не считается.
- сезон: мотив обязан физически существовать в текущем сезоне. В зимнем сезоне открытая вода замёрзла: ручьи с рябью, лужи с отражениями, дождь, роса, летающие насекомые — запрещены; лёд, сугробы, иней, пар изо рта — легальны. Проверяй физику каждого мотива по сезону, а не по привычке.
- место (почва): место — стартовая почва, а не жёсткая рамка: из неё вытекают логика соседей, физика среды и предметы; действие может начаться в другом месте и прибыть к почве; но свойства почвы (сезон, логика места, предметы) игнорировать нельзя.
- ОБЪЕКТЫ И ПОЧВА: вводить объекты можно. Каждый объект проходит проверку: он существует в этом месте и в этом сезоне, либо сюжет объясняет, как он здесь оказался. Объект-однодневка (втащен под гэг и брошен) — противоречие. Например: на чердаке не бывает туалета; лестница бывает везде, где нужен путь. И слова, и объекты подчинены сезону: то, что скрыто под снегом, для зрителя не существует — не называй невидимое как видимое.
- праздник: если праздничный период активен — учитывай его по правилам блока праздника ниже.
${placeDesc ? `- описание места:
${placeDesc}
` : ""}
${holidayEnabled ? holidayBlockRu() : ""}

${r === "Работа" ? `СПЕЦПРАВИЛА РУБРИКИ «РАБОТА»:
- кот — частный детектив
- в каждом моторе есть маленькое дело, наблюдение, проверка, улика или версия
- в каждом моторе есть детективный инструмент в действии
- смешон не сам факт профессии, а то, как метод создаёт ложную значительность или неловкость
- кот действует один
` : ""}

${r === "Подписчики" ? `СПЕЦПРАВИЛА РУБРИКИ «ПОДПИСЧИКИ»:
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
- ЛЕГКО НАРИСОВАТЬ: простая геометрия, один кадр — одна мысль. Если формат — зарисовка, вся идея живёт в одном кадре. Кино-эффекты (луч, драматичный ракурс) уместны. Механика «кто-то следит за котом — и кот это замечает» — легальный тип хода.
` : ""}

ЗАДАЧА:
Придумай 12 РАЗНЫХ КОМЕДИЙНЫХ МОТОРОВ.
Каждый мотор — это не готовая литературная идея, а короткая драматургическая машина.

У каждого мотора должны быть поля:
- goal — чего конкретно хочет кот
- error_or_resistance — в чём его ошибочная уверенность или какое сопротивление ломает план
- visual_peak — что именно зритель видит в самый смешной момент
- ending_mode — как кот сохраняет лицо
- why_not_banal — почему это не сводится к банальности вроде «коту просто неудобно»

ПРАВИЛА:
- goal должен быть конкретным, наблюдаемым, не абстрактным
- visual_peak должен быть сразу рисуемым
- visual_peak не должен требовать подписи
- как минимум 4 мотора должны строиться НЕ на телесном срыве, а на контроле, логике, ритуале, ложной важности, неверном отклике среды
- избегай повторения одного и того же ощущения шутки
- один мотор пусть слегка вдохновляется затравкой механики: «${seedMechanic}»
- другой мотор пусть слегка вдохновляется типом визуального пика: «${seedVisual}»
- не используй товарную логику
- не добавляй людей

ПАМЯТЬ:
${memorySummary}

ФОРМАТ ОТВЕТА: только JSON без markdown.
{
  "motors": [
    {
      "index": 1,
      "goal": "...",
      "error_or_resistance": "...",
      "visual_peak": "...",
      "ending_mode": "...",
      "why_not_banal": "..."
    }
  ]
}
Верни ровно 12 моторов.`;
}

function buildPackIdeasPrompt(motors) {
  const r = currentData.rubric;
  const season = seasonOf(new Date().getMonth() + 1);
  const rubric = rubricCtx(r);
  const registerPackBlock = currentData.register === "hero"
    ? "РЕГИСТР ГЕРОЯ: держи кота ГЕРОЕМ — компетентным и отважным, всё всерьёз; смешон мир и обстоятельства, а не кот; торжественная поза и официальный вердикт над мелочью запрещены."
    : currentData.register === "comic"
    ? "РЕГИСТР ГЕРОЯ: держи кота КОМИКОМ — смешна его несоразмерность: чрезмерный метод, преждевременная уверенность, самообман, торжественная поза над мелочью."
    : "РЕГИСТР ГЕРОЯ: как в моторах — сохраняй выбранный там регистр; торжественная поза и официальный вердикт над мелочью — только в КОМИКЕ.";
  const tk2 = testKind();
  const sysTest = (tk2 === "aww" ? [
    "- есть узнаваемая эмоция или рутина кота",
    "- есть милое действие в норме кота — не «кот мил, потому что кот»",
    "- есть микроповорот: состояние перевернулось или проявилось иначе; если поворота нет — само состояние и есть панч",
    "- ясно, что видит зритель и что видит кот",
    "- тёплый «ааа»-эффект читается без подписи"
  ] : tk2 === "suspense" ? [
    "- тревога настоящая: зритель напряжён — «что сейчас случится?»",
    "- зритель опережает кота или разделение знания ясно",
    "- страшное — видимость, исход всегда безобидный",
    "- развязка объяснима физикой, а не «случилась»",
    "- есть завершение"
  ] : [
    "- конфликт считывается без подписи за 3 секунды",
    "- в кадре один главный носитель панча",
    "- есть второй слой: смешон способ, которым кот держит себя в ситуации",
    "- есть завершение: переворот, фиксация абсурда или вердикт",
    "- без подписи сохраняется не менее 70% эффекта",
    "- сцена принадлежит именно мотору этой рубрики, а не соседней"
  ]).join("\n");
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";

  const packSixthBlock = `ШЕСТАЯ ИДЕЯ (СВОБОДНАЯ СЦЕНА) — только для шестой идеи:
- ниже идёт СПИСОК МЕСТ. Этап 1: сначала оси (масштаб, напряжение, двигатель). Этап 2: реши, какое место из списка лучше всего подходит по смыслу (спасение вряд ли в спальне; загадка ищет место со странностью; путешествие — в масштабе природы). Этап 3: собери идею в этой локации.
- реквизит выбранного места читается ПОЗЖЕ, при раскадровке; здесь полные описания мест не даются — опирайся на типовой реквизит такой локации и не выдумывай лишнего.
- правила те же: сезонная физика, объекты с владельцем или состоянием, строгие поля, рисуемость.
- первая строка текста шестой идеи: «Место: <название из списка>».
- в паспорте шестой идеи поле place = это название; в паспортах пяти обычных идей place = текущее место из УСЛОВИЙ.
СПИСОК МЕСТ:
${activePlaces().map(p => "- " + p.ru).join("\n")}`;

  const motorsText = motors.map((m, i) =>
    `${i + 1}. goal: ${m.goal}; error_or_resistance: ${m.error_or_resistance}; visual_peak: ${m.visual_peak}; ending_mode: ${m.ending_mode}; why_not_banal: ${m.why_not_banal}`
  ).join("\n");

  return `Ты — редактор и упаковщик идей CATON.

Твоя задача: из 12 комедийных моторов выбрать 5 лучших и превратить их в ГОТОВЫЕ ИДЕИ для поста.
Рубрика: ${rubric.label}
Формула рубрики: ${rubric.formula}
Комедийный двигатель рубрики: ${rubric.engine}
Запрещено: ${rubric.negative}

${registerPackBlock}

СТРУКТУРА ФИЛЬМА (обязательна в каждой идее, поля заполняются все): КОГДА (время и сезон) / ГДЕ (место и его физика в сезоне) / КТО (кот и каждый персонаж — с занятием и мотивом) / ЗАЧЕМ (желание или долг кота) / ЧТО МЕШАЕТ (одна сила: событие, соперник, стихия/погода, техника, сосед) / КАК (один каркас) / ЦЕНА (усилие или риск) / ПИК (объяснимая физика, кот действует) / РАЗВЯЗКА (меняет мир).
Пустое поле или противоречие сезону и месту — идея отклоняется. Одна идея — одна цепочка причин: склейка двух несвязанных событий («ловил венок и спасал хорька»). РИСУЕМЫЙ ДЕТЕКТИВ: кот может мыслить, решать и вычислять, но каждый умственный ход имеет видимый носитель в кадре (действие, жест, инструмент, сопоставление); звенья, которые нельзя нарисовать, не существуют; всё — фотогенично и кинематографично. СПАСЕНИЕ: реальная опасность (зажало, уносит, падает, замерзает) плюс цена (риск, усилие); «заблудился и вывожу» — сопровождение, не спасение. ПОГОДА КАК ПРИЧИНА: стихия как источник «ЧТО МЕШАЕТ» — метель, ветер, оттепель, град, ливень; видима в кадре, сезонна, честна — отклонить. Спасаемые — персонажи с занятием и характером. Проверка: перескажи идею как «однажды кот…».

УСЛОВИЯ СЦЕНЫ:
- формат: ${currentData.panels === "1" ? "зарисовка, 1 панель" : "комикс, 4 панели"}
- сезон: ${season}
- время суток: ${currentData.timeOfDay === "any" ? "свободно, но единообразно внутри идеи" : TIME_RU[currentData.timeOfDay]}
- место (почва): ${currentData.place === "any" ? "свободно" : placeRu}
- место — почва, не рамка: из неё вытекают логика соседа и физика; действие может начаться в другом месте и прибыть к почве; свойства почвы игнорировать нельзя
- ОБЪЕКТЫ И ПОЧВА: объекты можно вводить, если они существуют в этом месте и сезоне либо сюжет объясняет их появление; объект-однодневка под гэг — противоречие
${placeDesc ? `- описание места:
${placeDesc}
` : ""}${packSixthBlock}
${holidayEnabled ? holidayBlockRu() : ""}

ПРАВИЛА:
- сначала отбракуй моторы класса C: размытые, банальные, плохо рисуемые
- выбери 5 лучших моторов классов A/B и добавь шестую идею — СВОБОДНУЮ СЦЕНУ (правило ниже)
- каждая идея — мини-история, а не одиночная сцена: в основе каркас (загадка, несоразмерный способ, ложное упрощение, проверка по рефлексу или раскрытие скрытой зависимости); «дело + одна помеха + оправдание» — не идея
${r === "Дневниковые зарисовки" ? "- исключение для этой рубрики: идея может быть застывшим состоянием без сюжета" : "- идея на каркасе ЗАГАДКА содержит коротко все три слоя: странность, путь, разгадку"}
- ТЕСТ ОТБОРА (каждая идея обязана пройти все пункты):
${sysTest}
- провал в ${tk2 === "aww" || tk2 === "suspense" ? "пункте 1 или 5" : "пункте 1 (конфликт за 3 секунды) или 6 (принадлежность мотору рубрики)"} — замени идею без жалости
- идея должна быть видимой: смешное читается глазами
- идея = одно предложение до 24 слов
- у каждой идеи есть заголовок 2–4 слова
- не делай косметические дубли
- не повторяй один и тот же visual_peak
- не повторяй один и тот же тип ощущения шутки
- хотя бы 2 идеи должны строиться не на срыве телесного контроля
- если рубрика «Работа»: в каждой идее есть маленькое дело и детективный инструмент в действии
- если рубрика «Подписчики»: в каждой идее один ясный носитель славы и крупная простая цифра N в мире сцены
- если формат 1 панель: каждая идея должна жить в одном моменте, без “сначала-потом”
- если формат 4 панели: идея должна легко раскладываться в 4 фазы, но сама фраза остаётся короткой

ДЛЯ КАЖДОЙ ИДЕИ ДАЙ ПАСПОРТ:
- place (название места этой идеи: текущее место из УСЛОВИЙ или место шестой идеи)
- price (цена: усилие или риск кота)
- role_of_caton
- goal
- error_or_resistance
- visual_peak
- ending_mode
- why_this_is_not_banal
- drawability_risk
- class_rating (A или B)

МОТОРЫ:
${motorsText}

ФОРМАТ ОТВЕТА: только JSON без markdown.
{
  "ideas": [
    {
      "title": "заголовок",
      "text": "идея",
      "passport": {
        "place": "<название места этой идеи>",
        "price": "<цена: усилие или риск кота>",
        "role_of_caton": "...",
        "goal": "...",
        "error_or_resistance": "...",
        "visual_peak": "...",
        "ending_mode": "...",
        "why_this_is_not_banal": "...",
        "drawability_risk": "...",
        "class_rating": "A"
      }
    }
  ]
}
Верни ровно 6 идей: пять лучших моторов как обычные идеи (место из УСЛОВИЙ) и шестую — свободную сцену.`;
}

function buildIdeaRepairPrompt(badIdeas) {
  const r = currentData.rubric;
  const rubric = rubricCtx(r);
  const list = badIdeas.map((x, i) => `${i + 1}. ${x.title ? x.title + " | " : ""}${x.text}\nпаспорт: ${JSON.stringify(x.passport || {})}`).join("\n\n");

  return `Ты — жёсткий редактор идей CATON.

Рубрика: ${rubric.label}
Формула: ${rubric.formula}
Двигатель: ${rubric.engine}
Формат: ${currentData.panels === "1" ? "1 панель" : "4 панели"}

Ниже слабые или средние идеи. Перепиши каждую так, чтобы:
- цель кота стала яснее
- визуальный пик стал рисуемее
- банальность исчезла
- идея стала конкретнее и сильнее
- заголовок не спойлерил, но был живым

Если идея уже почти хороша — усили её, не ломая ядро.
Если идея плохая — придумай новую на том же месте в рубрике.

СЛАБЫЕ ИДЕИ:
${list}

Верни только JSON:
{
  "ideas": [
    {
      "title": "...",
      "text": "...",
      "passport": {
        "place": "...",
        "price": "...",
        "role_of_caton": "...",
        "goal": "...",
        "error_or_resistance": "...",
        "visual_peak": "...",
        "ending_mode": "...",
        "why_this_is_not_banal": "...",
        "drawability_risk": "...",
        "class_rating": "A"
      }
    }
  ]
}
Верни столько же идей, сколько было дано на вход.`;
}

function sanitizePassport(p) {
  p = p || {};
  return {
    role_of_caton: String(p.role_of_caton || "").trim(),
    place: String(p.place || "").trim(),
    price: String(p.price || "").trim(),
    goal: String(p.goal || "").trim(),
    error_or_resistance: String(p.error_or_resistance || "").trim(),
    visual_peak: String(p.visual_peak || "").trim(),
    ending_mode: String(p.ending_mode || "").trim(),
    why_this_is_not_banal: String(p.why_this_is_not_banal || "").trim(),
    drawability_risk: String(p.drawability_risk || "").trim(),
    class_rating: String(p.class_rating || "B").trim().toUpperCase() === "A" ? "A" : "B"
  };
}
function parseJsonLoose(text) {
  const raw = String(text || "").replace(/```json|```/g, "").trim();
  return JSON.parse(raw);
}
function localIdeaHeuristicScore(idea) {
  const p = idea.passport || {};
  let score = 0;
  if (p.goal && p.goal.length > 12) score += 2;
  if (p.visual_peak && p.visual_peak.length > 16) score += 3;
  if (p.error_or_resistance && p.error_or_resistance.length > 10) score += 2;
  if (p.why_this_is_not_banal && p.why_this_is_not_banal.length > 10) score += 2;
  if (p.class_rating === "A") score += 3;

  const txt = (idea.text || "").toLowerCase();
  const bad = [
    "просто",
    "мило",
    "неудобно",
    "стоит",
    "сидит"
  ];
  bad.forEach(x => { if (txt === x || txt.includes(" " + x + " ")) score -= 1; });

  if ((p.visual_peak || "").toLowerCase() === (p.goal || "").toLowerCase()) score -= 2;
  if ((p.visual_peak || "").length < 12) score -= 2;
  return score;
}
function normalizeIdeas(arr) {
  return uniqueBy((arr || []).map(x => ({
    title: String(x.title || "").trim(),
    text: String(x.text || "").trim(),
    passport: sanitizePassport(x.passport)
  })).filter(x => x.text), x => (x.title + "|" + x.text).toLowerCase());
}

async function generateIdeaPack() {
  if (currentData.place !== "any") await ensurePlaceDescriptions([currentData.place]);
  try { await ensurePlaceDescriptions(activePlaces().map(p => p.name)); } catch (e) {}

  const motorsRes = await zvenoFetch("text", {
    model: getTextModel(),
    messages: [{ role: "user", content: [{ type: "text", text: buildMotorPrompt() }] }]
  });
  const motorsJson = parseJsonLoose(motorsRes.choices?.[0]?.message?.content || "");
  const motors = Array.isArray(motorsJson.motors) ? motorsJson.motors.slice(0, 12) : [];
  if (motors.length < 8) throw new Error("модель вернула слишком мало моторов");

  const ideasRes = await zvenoFetch("text", {
    model: getTextModel(),
    messages: [{ role: "user", content: [{ type: "text", text: buildPackIdeasPrompt(motors) }] }]
  });
  const ideasJson = parseJsonLoose(ideasRes.choices?.[0]?.message?.content || "");
  let packed = normalizeIdeas(ideasJson.ideas || []);

  if (packed.length < 5) throw new Error("не удалось собрать 5 идей");

  const weak = packed.slice(0, 5)
    .map((idea, idx) => ({ idx, score: localIdeaHeuristicScore(idea), idea }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 2)
    .filter(x => x.score < 7);

  if (weak.length) {
    const repairedRes = await zvenoFetch("text", {
      model: getTextModel(),
      messages: [{ role: "user", content: [{ type: "text", text: buildIdeaRepairPrompt(weak.map(x => x.idea)) }] }]
    });
    const repairedJson = parseJsonLoose(repairedRes.choices?.[0]?.message?.content || "");
    const repaired = normalizeIdeas(repairedJson.ideas || []);
    repaired.forEach((it, i) => {
      if (weak[i]) packed[weak[i].idx] = it;
    });
  }

  packed = normalizeIdeas(packed);
  let freeIdea = null;
  if (packed.length >= 6) {
    freeIdea = packed[5];
    packed = packed.slice(0, 5);
  }
  packed = packed
    .sort((a, b) => localIdeaHeuristicScore(b) - localIdeaHeuristicScore(a))
    .slice(0, 5);

  if (packed.length < 5) throw new Error("после редакции осталось меньше 5 идей");
  return freeIdea ? packed.concat([freeIdea]) : packed;
}

async function refreshIdeas() {
  const seq = ++ideaReqSeq;
  statusEl.textContent = "Собираю идеи…";
  errorEl.textContent = "";
  ideasList.innerHTML = "";
  ideas = [];
  currentIdea = "";
  currentIdeaTitle = "";
  currentIdeaPassport = null;
  toStoryboardBtn.disabled = true;
  refreshBtn.disabled = true;
  genBtn.disabled = true;

  try {
    const packed = await generateIdeaPack();
    if (seq !== ideaReqSeq) return;
    ideas = packed;
    renderIdeas();
    if (memoryStatusEl2) memoryStatusEl2.textContent = "Идеи собраны через два этапа: моторы → отбор → упаковка.";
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

function renderIdeas() {
  ideasList.innerHTML = "";
  ideas.forEach((idea, idx) => {
    const row = document.createElement("div");
    row.className = "idea";

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "ideaChoice";

    const box = document.createElement("span");
    box.style.cssText = "flex:1;";

    const t = document.createElement("div");
    t.style.cssText = "font-weight:600;font-size:14px;margin-bottom:2px;";
    const curRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
    const isFree = currentData.place !== "any" && idea.passport && idea.passport.place && idea.passport.place !== curRu;
    t.textContent = (idea.title || `Идея ${idx + 1}`) + (isFree ? "  · свободная сцена" : "");
    box.appendChild(t);

    const p = document.createElement("div");
    p.style.cssText = "font-size:14px;";
    p.textContent = idea.text;
    box.appendChild(p);

    if (idea.passport?.visual_peak) {
      const v = document.createElement("div");
      v.style.cssText = "font-size:12px;color:#777;margin-top:6px;";
      v.textContent = "Пик: " + idea.passport.visual_peak;
      box.appendChild(v);
    }

    row.appendChild(radio);
    row.appendChild(box);

    const select = () => {
      currentIdeaTitle = idea.title || "";
      currentIdea = idea.text;
      currentIdeaPassport = idea.passport || null;
      customIdea.value = "";
      radio.checked = true;
      document.querySelectorAll("#ideas .idea").forEach(c => c.style.background = "#fff");
      row.style.background = "#e8f5e9";
      toStoryboardBtn.disabled = false;
    };

    row.addEventListener("click", select);
    ideasList.appendChild(row);
  });
}

toStoryboardBtn.addEventListener("click", () => {
  initContextBar();
  const custom = customIdea.value.trim();
  if (custom) {
    currentIdea = custom;
    currentIdeaTitle = "";
    currentIdeaPassport = {
      role_of_caton: "",
      goal: "",
      error_or_resistance: "",
      visual_peak: "",
      ending_mode: "",
      why_this_is_not_banal: "авторская идея пользователя",
      drawability_risk: "",
      class_rating: "B"
    };
  }
  if (!currentIdea) return;

  if (ideas && ideas.length) {
    const chosenIdx = ideas.findIndex(x => x.text === currentIdea);
    if (chosenIdx >= 0) appendChoiceToMemory(ideas, chosenIdx, "choice");
  }

  if (publishedBtn2) publishedBtn2.style.display = "none";
  displayIdea.textContent = currentIdeaTitle ? currentIdeaTitle + " — " + currentIdea : currentIdea;
  step2.style.display = "none";
  step3.style.display = "block";
});

// ---------- Storyboard ----------
backToIdeasBtn.addEventListener("click", () => {
  step3.style.display = "none";
  step2.style.display = "block";
  initContextBar();
});

const LAYOUT_LIBRARY = [
  { key: "ASYMMETRIC CLASSIC", ru: "«ЛЮБИМАЯ» (ASYMMETRIC CLASSIC): асимметричная страница — панель 1: большая горизонтальная вверху слева (около 2/3 ширины страницы); панель 2: высокая вертикальная вдоль правого края рядом с панелью 1; панель 3: широкая во всю ширину страницы; панель 4: нижняя — финальная, полноценная отдельная панель. Тонкие белые отступы между панелями и тонкая внешняя рамка всей страницы; НЕ толстые чёрные борды вокруг каждой панели.", en: "Template ASYMMETRIC CLASSIC (owner's signature layout): asymmetric 4-panel page — panel 1: large horizontal panel in the TOP-LEFT area (about two thirds of the page width); panel 2: tall vertical panel along the RIGHT edge beside panel 1; panel 3: wide panel spanning the FULL page width; panel 4: bottom panel — the finale, a full standalone panel. Thin WHITE gutters between panels and a thin outer border around the whole page; NO thick black borders around individual panels. Panels NEVER overlap; ALWAYS a visible gap of free space between panels; thin outlines are fine. Objects may break out of their own panel and reach into a neighboring one (the artist decides which object and where)." },
  { key: "DYNAMIC TILT", ru: "«ДИНАМИКА» (DYNAMIC TILT): вся страница слегка наклонена (~5–8°) вдоль одной общей наклонной оси; панели — трапеции; доминантная панель — самая крупная (~40–60% страницы).", en: "Template DYNAMIC TILT: the whole page is slightly tilted (~5-8 degrees) along one shared slanted axis; panels are trapezoids with separator lines following that axis; the DOMINANT panel is the largest (~40-60% of the page). Panels NEVER overlap each other; ALWAYS leave a visible gap of free space between panels; thin outlines around panels are fine. Objects may break out of their own panel and reach into a neighboring one (the artist decides which object and where)." },
  { key: "DIAGONAL CASCADE", ru: "«ЛЕСЕНКА» (DIAGONAL CASCADE): 3–4 параллельных наклонных разделителя; панели идут ступенями сверху вниз; доминант — одна из ступеней, самая крупная.", en: "Template DIAGONAL CASCADE: 3-4 parallel slanted separator lines; panels form descending steps from top to bottom; the DOMINANT panel is the largest step. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." },
  { key: "SHARDS", ru: "«ОСКОЛКИ» (SHARDS): разделители под разными непараллельными углами, как осколки стекла; доминантная панель заметно крупнее остальных.", en: "Template SHARDS: separator lines run at DIFFERENT, non-parallel angles like broken glass shards; the DOMINANT panel is noticeably larger than the others. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." },
  { key: "ROUNDED SOFT", ru: "«МЯГКИЙ АЛЬБОМ» (ROUNDED SOFT): панели со скруглёнными мягкими краями и слегка неровными границами, без острых углов; доминант крупнее остальных; самый спокойный и уютный шаблон.", en: "Template ROUNDED SOFT: panels with soft rounded corners and slightly imperfect, gently curved borders; no sharp corners anywhere; the DOMINANT panel is larger than the rest; calm and cozy page." },
  { key: "SPLASH PIVOT", ru: "«СПЛЭШ» (SPLASH PIVOT): одна большая наклонная доминантная панель пронизывает центр страницы по диагонали, вокруг неё три небольших кадра.", en: "Template SPLASH PIVOT: one large tilted DOMINANT panel cuts diagonally through the center of the page, surrounded by three smaller panels. Panels NEVER overlap; ALWAYS a visible gap between panels; thin outlines are fine. Objects may break out across panel borders (artist decides)." }
];
function getLayoutEn() {
  const t = LAYOUT_LIBRARY.find(x => (currentLayout || "").toUpperCase().includes(x.key));
  return t ? `${t.en} The DOMINANT panel is part of the layout, not a separate poster. Panel placement: ${currentLayout}` : currentLayout;
}

function buildStoryboardPrompt() {
  const singlePanel = currentData.panels === "1";
  const r = currentData.rubric;
  const rubric = rubricCtx(r);
  const season = seasonOf(new Date().getMonth() + 1);
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";

  const pp = currentIdeaPassport || {};

  const ideaPlaceRu = (pp.place || "").trim();
  const ideaPlaceName = ideaPlaceRu ? ((activePlaces().find(p => p.ru === ideaPlaceRu) || {}).name || "") : "";
  const effPlaceRu = ideaPlaceRu || placeRu;
  const effPlaceDesc = ideaPlaceName ? (placeDescription(ideaPlaceName) || placeDesc) : placeDesc;

  const layoutBlock = currentData.layout && currentData.layout !== "auto"
    ? `ВЁРСТКА (страница) — ЗАДАНА ВЛАДЕЛЬЦЕМ:
- используй РОВНО шаблон ${currentData.layout} из библиотеки ниже; НЕ выбирай другой шаблон
- раскладку кадров делай строго по описанию этого шаблона
- в поле layout пиши НАЗВАНИЕ шаблона (латиницей) и раскладку кадров
${LAYOUT_LIBRARY.map(x => "- " + x.ru).join("\n")}`
    : `ВЁРСТКА (страница):
- выбери один шаблон из библиотеки и укажи его НАЗВАНИЕ в поле layout (латиницей, как в шаблоне) и как разложены панели
- ПО УМОЛЧАНИЮ — шаблон ASYMMETRIC CLASSIC (фирменный лейаут владельца): большая горизонтальная панель вверху слева + вертикальная справа + широкая во всю ширину + нижняя финальная; выбирай его ВСЕГДА, другой шаблон — только если сцена принципиально не работает в нём
- в поле layout пиши: ASYMMETRIC CLASSIC: panel 1 — top-left (large horizontal); panel 2 — right (tall vertical); panel 3 — full width; panel 4 — bottom (finale)
${LAYOUT_LIBRARY.map(x => "- " + x.ru).join("\n")}`;

  return `${singlePanel ? "Ты — раскадровщик одно-кадровой зарисовки CATON." : "Ты — раскадровщик 4-кадрового комикса CATON."}

ГЕРОЙ:
- антропоморфный рыжий кот в круглых очках и синем худи
- людей в мире нет
- кот серьёзен внутри ситуации
- смешное рождается из действия и устройства сцены, а не из кривляния

РУБРИКА: ${rubric.label}
ФОРМУЛА: ${rubric.formula}
ДВИГАТЕЛЬ: ${rubric.engine}

ВЫБРАННАЯ ИДЕЯ:
Заголовок: ${currentIdeaTitle || "без названия"}
Идея: ${currentIdea}

ПАСПОРТ ИДЕИ:
- role_of_caton: ${pp.role_of_caton || ""}
- goal: ${pp.goal || ""}
- error_or_resistance: ${pp.error_or_resistance || ""}
- price: ${pp.price || ""}
- visual_peak: ${pp.visual_peak || ""}
- ending_mode: ${pp.ending_mode || ""}
- why_this_is_not_banal: ${pp.why_this_is_not_banal || ""}
- drawability_risk: ${pp.drawability_risk || ""}

САМЫЙ ВАЖНЫЙ ПРИНЦИП:
- Ты НЕ изобретаешь шутку заново.
- Ты раскладываешь уже найденный visual_peak в понятную сцену.
- Кадр 3 (или единственный кадр) обязан привести зрителя именно к visual_peak.

УСЛОВИЯ:
- формат: ${singlePanel ? "1 панель" : "4 панели"}
- сезон: ${season}
- время суток: ${currentData.timeOfDay === "any" ? "можно выбрать, но держать последовательно" : TIME_RU[currentData.timeOfDay]}
- ФИЗИКА СЕЗОНА (проверяй перед кадрами): опирайся только на то, что реально существует на месте в этот сезон; всё вне сезона не существует: текущая вода и видимая трава зимой невозможны — скрытое под снегом для зрителя не существует; рептилии и насекомые зимой спят — активны млекопитающие и птицы; у кота нет карманов, инструменты — только с понятным владельцем и состоянием.
- место (почва): ${currentData.place === "any" ? "можно выбрать" : effPlaceRu}
${effPlaceDesc ? `- описание места:
${effPlaceDesc}
` : ""}
${holidayEnabled ? holidayBlockRu() : ""}
${r === "Подписчики" ? `- подписчики: ${currentData.subscribers || 1}, режим: ${subscribersRegime()}` : ""}

ПРАВИЛА КАДРИРОВАНИЯ:
- у каждого кадра одно простое состояние
- кадры связаны причинно
- кадр служит истории, а не витрине кота: кадр может быть БЕЗ кота, с ЧАСТЬЮ кота (лапа, передающая вещь, хвост из-за дерева) или с котом в беде — если это несёт историю (застревание, помеха, следствие, передача); красивая пустая сцена-магнит и самый простой вариант не принимаются; кадр пика всегда с котом — там его действие и цена
- не распыляйся: один сильный визуальный центр
- ЯКОРЬ КАДРА (обязательное поле anchor в каждом кадре): один факт механики кадра — то, без чего смысл кадра ломается; 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости («лапа затянута в петле, верёвка натянута вверх, тело ниже петли — связь должна быть отчётливо читаема»); один якорь на кадр; план кадра обязан давать якорю экранный вес — мелкую механику не прятать в дальний план.
- СЦЕНА (action) — свободное описание остального: свет, фон, настроение, движение; сцена не дублирует якорь и не превращается в чек-лист — чем свободнее, тем красивее кадр.
- ЗАПРЕТЫ — только как анти-подмена против известного шаблонного промаха: одна короткая строка после якоря («не заменять ситуацию на ворону, спокойно сидящую на ветку»); позитивное описание сильнее запрета.
- кадр 1: завязка истории; если история построена на застревании, зажиме или пропаже — кадр 1 это крупный или детальный план САМОГО ЗАСТРЕВАНИЯ («ворона висит на верёвке одной лапой, петля видна, тело ниже ветки»), без конкурирующих объектов; инструмент кота в кадре 1 не появляется — он входит в кадр действия позже
- кадр 2: видимая помеха или рост неловкости
- кадр 3: visual_peak в полную силу
- при 4 кадрах: кадр 3 не должен повторять действие или сбой кадра 2 — если в кадре 2 кот уже споткнулся, промахнулся или съехал, кадр 3 показывает РАЗВИТИЕ этой неприятности или новый поворот, а не то же самое движение второй раз
- кадр 4: достоинство восстановлено по ending_mode
- настроение финала совпадает с достоинством: освобождённый или решённое — спокойно (расправленные крылья, ровный полёт), не паника и не бегство
- если 1 панель: сразу давай пик ситуации, без пролога

ЧИСТАЯ СИСТЕМА РАСКАДРОВКИ:
- Миссии = операция: в кадрах видна цель и несоразмерный способ; Приключения = экспедиция: в кадрах видно переживание пути и мелкое сопротивление среды
- кот — активный интерпретатор сцены, а не жертва обстоятельств
- подпись не несёт ключевого причинного моста: она может усилить, но не объяснить основу
- все элементы панча кадра видимы ВНУТРИ кадра: то, чего кот не видит или прячет, обязано быть видно зрителю (вне поля зрения кота, но в кадре); никогда «за спиной», «за кадром», «не видно»
- финальный кадр самодостаточен: его смысл не зависит от соседнего кадра
- если идея построена на загадке или пропаже: поиск читается как ряд видимых проверок (разные места, позы, попытки), разгадка — видимое изменение мира в кадре, а не слова; финал — вердикт или выполнение миссии
- финал сцены имеет форму события, фиксации состояния или вердикта; «просто набор милых деталей» не принимается
${holidayEnabled && holidayActive() ? "- праздничный период активен: на коте новогодняя шапка во ВСЕХ кадрах (канон владельца); праздничный декор — естественный фон или помеха, не навязанная тема" : ""}

- СПЕЦ-ЭФФЕКТЫ (язык комиксов): в кадрах помехи и пика — видимый след помехи и звуковая надпись: маленькая, аккуратная, НА РУССКОМ ЯЗЫКЕ, в кавычках. ЗВУК — ТОЛЬКО ИЗ ЗАКРЫТОГО СЛОВАРЯ: БАМ, БУМ, ШМЯХ, ШУХ, ТРЕСЬ, ХРУСЬ, ПШШ, ВЖЖ, ФШШ, ДЗЫНЬ, КАП, ХЛЮП, ТУК-ТУК, ВЖУХ. Не придумывай новые звуки («ПЛЕСК», «СКРИП», «БАЦ» и прочие запрещены); если у события нет словарного звука — НЕ ПИШИ про звук вовсе: ни строки «Звуковой эффект», ни «—» в тексте кадра; тишина кадра — это отсутствие надписи, а не строка в описании. Один звук на кадр; один и тот же звук не используй дважды в одной раскадровке — если такой звук уже прозвучал в другом кадре, подбери другой; звук впиши в описание кадра как естественную часть действия (например: «...рядом с упавшей веткой надпись «ШУХ»»), без служебной фразы «Звуковой эффект:». Реакции кота значками («?!», «Оо», «#$%@») — только в кадре пика; если кот должен сохранять серьёзное лицо (Миссии) — только «?». В кадре 4 (достоинство) — никаких надписей и эффектов: тишина после шума — пуант. Формулы эффектов: «Приключения» — линии ветра, «ВЖУХ», «ШУХ», снежные брызги; «Соседи» — «БАМ», «?!», летающие пёрышки; «Миссии» — «СКРИП» с полосами скольжения, «ХРУСТЬ» с трещинами, «?!» в пике; «Дневниковые зарисовки» — тихая сцена, без эффектов..

ПРАВИЛА ДЛЯ ХУДОЖНИКА:
- action должен быть физически рисуемым
- place — коротко и по делу
- mood — простая рисуемая эмоция кота одним словом или короткой фразой («тревожно», «сосредоточен», «удивлён», «обрадован»); без детальной анатомии лица
- КОНТРОЛЬНЫЕ ВОПРОСЫ МОРДЫ (ответь про себя перед выбором mood каждого кадра): если кот в регистре ГЕРОЯ — какая у него морда в этом кадре и что она рисует?; если кадр в режиме КОМИКА — какая морда (уверенный, смущённый, застывший)?; если в сцене есть страх — какая морда в этом кадре (испуг, замирание, оглядка)?
- морды меняются по сюжету: одна и та же эмоция в соседних кадрах запрещена, если это не сознательный приём
- избегай литературности
- не добавляй людей
- если в кадре есть другое животное, оно должно быть видно
- если рубрика «Работа», детективный инструмент участвует в действии
- если рубрика «Подписчики», цифра N встроена в сцену как объект мира

КАМЕРА:
- shot_size (план камеры): деталь | крупный | поясной | средний | общий | дальний
- camera_angle (ракурс): на уровне глаз | сверху | снизу | с плеча кота | из-за объекта | в профиль | фронтально | три четверти
- focus_subject (фокус): свободная строка НА РУССКОМ — конкретный объект или деталь, на которой держится камера и что главное в кадре («след на скамейке», «лупа в лапе», «замёрзшая табличка»). Никогда не отвечай общим словом («предмет», «место») — только конкретика.
- cinematic_accent: none | impact | world_falloff | epic_wide | silhouette_finish | spotlight_focus

${!singlePanel ? layoutBlock + `
- вёрстка — единая страница комикса: панели соприкасаются тонкими гуттерами; это НЕ коллаж из фотографий и НЕ слайд-шоу на белом фоне
- доминантная панель — самая крупная часть ЕДИНОЙ сетки, не отдельный постер
- финальный кадр (4-й) — отдельная полноценная панель, равноправная часть сетки, а НЕ маленькая вставка в углу или на краю другой панели
- никакая панель не рисуется как вставка внутри другой панели
` : ""}

ПРАВИЛО ЖИВОТНЫХ:
- В мире CATON нет людей. Только антропоморфные животные.
- Соседи — это всегда звери (пёс, белка, голубь).
- Других животных описывай абстрактно: без имён и деталей породы — художник нарисует их в том же стиле.
- Другие животные — соседи, а не жильцы. Собака, белка, голубь живут в своих местах (двор, дерево, крыша), а не в доме кота. В доме кота — только кот.

ЯЗЫК РАСКАДРОВКИ:
- КАМЫШИНОЕ ПРАВИЛО: эти поля читает художник-ИИ — он видит только текст и рисует по нему; абстракции («решимость», «настороженность») для него пустой звук. Пиши только то, что можно нарисовать: позы, сигналы лица, положение тел.
- ВСЕ поля кадров (action, place, mood, focus_subject) пиши ТОЛЬКО на русском языке — хозяин будет читать и редактировать их.
- Единственное английское поле — scene.season_details (оно идёт художнику напрямую).
- РЕЖИССУРА КАЖДОГО КАДРА: в описании кадра всегда ясно, что видит КАМЕРА и что видит КОТ; если они различаются — это главный момент кадра, подчеркни расхождение.
- Внутренние состояния словами не описывай («заметил», «понял», «захотел», «испугался»): вместо них — поза, тело, направление взгляда; если морда не видна — так и укажи (со спины, из-за объекта).

ПЛАНЫ КАДРОВ:
- Соседние кадры должны отличаться планом (не «кот там же, тот же размер»).
- В 4-кадровой странице используй разнообразие планов: когда сюжет позволяет, хотя бы один «общий» или «дальний» и хотя бы один «крупный» или «деталь». Не повторяй одну композицию четыре раза.

${singlePanel
  ? `Верни только JSON:
{
  "scene": {"season_details": "english short scene-wide season details"},
  "frame1": {
    "anchor": "якорь кадра: факт механики кадра, 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости",
    "action": "...",
    "place": "...",
    "mood": "one simple drawable emotion of CATON (e.g. worried, focused, startled, relieved), distinct in each panel",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  }
}`
  : `Верни только JSON:
{
  "scene": {"season_details": "english short scene-wide season details"},
  "layout": "name in English and panel placement",
  "frame1": {
    "anchor": "якорь кадра: факт механики кадра, 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости",
    "action": "...",
    "place": "...",
    "mood": "one simple drawable emotion of CATON (e.g. worried, focused, startled, relieved), distinct in each panel",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame2": {
    "anchor": "якорь кадра: факт механики кадра, 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости",
    "action": "...",
    "place": "...",
    "mood": "one simple drawable emotion of CATON (e.g. worried, focused, startled, relieved), distinct in each panel",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame3": {
    "anchor": "якорь кадра: факт механики кадра, 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости",
    "action": "...",
    "place": "...",
    "mood": "one simple drawable emotion of CATON (e.g. worried, focused, startled, relieved), distinct in each panel",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame4": {
    "anchor": "якорь кадра: факт механики кадра, 1 факт + 2–3 конкретных наблюдаемых признака + требование ясной видимости",
    "action": "...",
    "place": "...",
    "mood": "one simple drawable emotion of CATON (e.g. worried, focused, startled, relieved), distinct in each panel",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  }
}`}`;
}

genStoryboardBtn.addEventListener("click", refreshStoryboard);

async function refreshStoryboard() {
  const seq = ++storyboardReqSeq;
  storyboardError.textContent = "";
  storyboardEl.innerHTML = "";
  storyboardStatus.textContent = "Собираю раскадровку…";
  genStoryboardBtn.disabled = true;

  try {
    const passPlaceRu = ((currentIdeaPassport && currentIdeaPassport.place) || "").trim();
    const passPlaceName = passPlaceRu ? ((activePlaces().find(p => p.ru === passPlaceRu) || {}).name || "") : "";
    await ensurePlaceDescriptions([currentData.place, passPlaceName].filter(Boolean));

    const data = await zvenoFetch("text", {
      model: getTextModel(),
      messages: [{ role: "user", content: buildStoryboardPrompt() }]
    });
    const sb = parseJsonLoose(data.choices?.[0]?.message?.content || "");
    if (seq !== storyboardReqSeq) return;

    const panelCount = currentData.panels === "1" ? 1 : 4;
    currentLayout = sb.layout || "";
    currentStoryboard = Array.from({ length: panelCount }, (_, idx) => {
      const i = idx + 1;
      return {
        anchor: sb[`frame${i}`]?.anchor || "",
        action: sb[`frame${i}`]?.action || "",
        place: sb[`frame${i}`]?.place || "",
        mood: sb[`frame${i}`]?.mood || "",
        time_of_day: sb[`frame${i}`]?.time_of_day || (currentData.timeOfDay !== "any" ? currentData.timeOfDay : ""),
        shot_size: sb[`frame${i}`]?.shot_size || "",
        camera_angle: sb[`frame${i}`]?.camera_angle || "",
        focus_subject: sb[`frame${i}`]?.focus_subject || "",
        cinematic_accent: sb[`frame${i}`]?.cinematic_accent || "none"
      };
    });
    currentScene.timeOfDay = currentStoryboard[0]?.time_of_day || "";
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

  const badge = (text, bg) => `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:700;background:${bg};color:#37474f;">${escapeHtml(text)}</span>`;

  const passParts = [];
  const addPart = (label, value, bg) => { if (value) passParts.push([label, value, bg]); };
  const g = (currentIdeaPassport && currentIdeaPassport.goal) || "";
  const whenM = g.match(/КОГДА\s*:\s*([^;]*)/);
  const whereM = g.match(/ГДЕ\s*:\s*([^;]*)/);
  const whoM = g.match(/КТО\s*:\s*([^;]*)/);
  const whyM = g.match(/ЗАЧЕМ\s*:\s*([^;]*)/);
  const whoText = whoM ? whoM[1].trim() : "";
  if (whenM || whereM || whoM || whyM) {
    addPart("КОГДА", whenM ? whenM[1].trim() : "", "#e8eaf6");
    addPart("ГДЕ", whereM ? whereM[1].trim() : "", "#e8f5e9");
    addPart("КТО", whoText, "#fff3e0");
    addPart("ЗАЧЕМ", whyM ? whyM[1].trim() : "", "#fce4ec");
  } else if (g) {
    addPart("ЦЕЛЬ", g, "#e8eaf6");
  }
  addPart("ЧТО МЕШАЕТ", currentIdeaPassport && currentIdeaPassport.error_or_resistance, "#ede7f6");
  addPart("ЦЕНА", currentIdeaPassport && currentIdeaPassport.price, "#e3f2fd");
  addPart("ПИК", currentIdeaPassport && currentIdeaPassport.visual_peak, "#fffde7");
  addPart("РАЗВЯЗКА", currentIdeaPassport && currentIdeaPassport.ending_mode, "#e0f2f1");

  if (passParts.length) {
    const pass = document.createElement("div");
    pass.style.cssText = "background:#fff;border:1px solid #e3e3e3;border-radius:12px;padding:14px;margin-bottom:16px;";
    pass.innerHTML =
      `<div style="font-size:12px;color:#999;margin-bottom:10px;letter-spacing:1px;">ПАСПОРТ ИДЕИ</div>` +
      passParts.map(pp =>
        `<div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:8px;">` +
        `<div style="min-width:104px;flex-shrink:0;padding-top:2px;">${badge(pp[0], pp[2])}</div>` +
        `<div style="font-size:14px;line-height:1.45;flex:1;">${escapeHtml(pp[1])}</div>` +
        `</div>`).join("");
    storyboardEl.appendChild(pass);
  }

  currentStoryboard.forEach((f, i) => {
    const block = document.createElement("div");
    block.style.cssText = "width:100%;margin-bottom:16px;background:#fff;border:1px solid #e3e3e3;border-radius:12px;overflow:hidden;";

    const head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;background:#fafafa;border-bottom:1px solid #eee;";
    const title = document.createElement("div");
    title.style.cssText = "font-weight:800;font-size:15px;color:#333;margin-right:auto;";
    title.textContent = "КАДР " + (i + 1);
    head.appendChild(title);

    const mkSel = (labelText, pairs, cur, setter) => {
      const wrap = document.createElement("span");
      wrap.style.cssText = "display:flex;align-items:center;gap:4px;";
      const lbl = document.createElement("span");
      lbl.style.cssText = "font-size:12px;color:#888;";
      lbl.textContent = labelText;
      const sel = document.createElement("select");
      sel.style.cssText = "padding:3px 6px;font-size:12px;color:#333;";
      pairs.forEach(pair => {
        const o = document.createElement("option");
        o.value = pair[0];
        o.textContent = pair[1] || "—";
        sel.appendChild(o);
      });
      sel.value = cur;
      sel.addEventListener("change", () => { setter(sel.value); });
      wrap.appendChild(lbl);
      wrap.appendChild(sel);
      head.appendChild(wrap);
    };
    mkSel("План:", [["", ""], ["деталь", "деталь"], ["крупный", "крупный"], ["поясной", "поясной"], ["средний", "средний"], ["общий", "общий"], ["дальний", "дальний"]], SHOT_EN[f.shot_size] ? f.shot_size : "", v => { f.shot_size = v; });
    mkSel("Ракурс:", [["", ""], ["на уровне глаз", "на уровне глаз"], ["сверху", "сверху"], ["снизу", "снизу"], ["с плеча кота", "с плеча кота"], ["из-за объекта", "из-за объекта"], ["в профиль", "в профиль"], ["фронтально", "фронтально"], ["три четверти", "три четверти"]], ANGLE_EN[f.camera_angle] ? f.camera_angle : "", v => { f.camera_angle = v; });
    mkSel("Время:", [["", ""], ["morning", TIME_RU.morning], ["day", TIME_RU.day], ["evening", TIME_RU.evening], ["night", TIME_RU.night]], f.time_of_day || "", v => { f.time_of_day = v; });

    const body = document.createElement("div");
    body.style.cssText = "padding:10px 12px;";

    if (whoText) {
      const faces = document.createElement("div");
      faces.style.cssText = "display:flex;gap:8px;align-items:flex-start;margin-bottom:8px;";
      faces.innerHTML =
        `<span style="flex-shrink:0;padding-top:3px;">${badge("В КАДРЕ", "#fff3e0")}</span>` +
        `<div style="font-size:13px;color:#555;line-height:1.45;">${escapeHtml(whoText)}</div>`;
      body.appendChild(faces);
    }

    if (f.anchor) {
      const ancWrap = document.createElement("div");
      ancWrap.style.cssText = "margin-bottom:8px;";
      const ancLbl = document.createElement("div");
      ancLbl.style.cssText = "font-size:12px;color:#888;margin-bottom:4px;";
      ancLbl.textContent = "Якорь:";
      const anc = document.createElement("textarea");
      anc.rows = 3;
      anc.style.cssText = "width:100%;padding:8px;font-size:14px;line-height:1.45;resize:vertical;box-sizing:border-box;border:1px solid #ddd;border-radius:8px;";
      anc.value = f.anchor || "";
      anc.addEventListener("change", () => { f.anchor = anc.value; });
      ancWrap.appendChild(ancLbl);
      ancWrap.appendChild(anc);
      body.appendChild(ancWrap);
    }

    const actWrap = document.createElement("div");
    actWrap.style.cssText = "margin-bottom:8px;";
    const actLbl = document.createElement("div");
    actLbl.style.cssText = "font-size:12px;color:#888;margin-bottom:4px;";
    actLbl.textContent = "Камера и действие:";
    const act = document.createElement("textarea");
    act.rows = 10;
    act.style.cssText = "width:100%;padding:8px;font-size:14px;line-height:1.45;resize:vertical;box-sizing:border-box;border:1px solid #ddd;border-radius:8px;";
    act.value = f.action || "";
    act.addEventListener("change", () => { f.action = act.value; });
    actWrap.appendChild(actLbl);
    actWrap.appendChild(act);
    body.appendChild(actWrap);

    const fWrap = document.createElement("div");
    fWrap.style.cssText = "display:flex;align-items:center;gap:8px;";
    const fLbl = document.createElement("span");
    fLbl.style.cssText = "font-size:12px;color:#888;flex-shrink:0;";
    fLbl.textContent = "Фокус:";
    const fInput = document.createElement("input");
    fInput.type = "text";
    fInput.value = f.focus_subject || "";
    fInput.style.cssText = "flex:1;padding:6px;font-size:13px;border:1px solid #ddd;border-radius:8px;";
    fInput.addEventListener("change", () => { f.focus_subject = fInput.value; });
    fWrap.appendChild(fLbl);
    fWrap.appendChild(fInput);
    body.appendChild(fWrap);

    block.appendChild(head);
    block.appendChild(body);
    storyboardEl.appendChild(block);
  });
}
approveStoryboardBtn.addEventListener("click", () => {
  initContextBar();
  approveStoryboardBtn.style.display = "none";
  generateComicBtn.style.display = "block";
  document.getElementById("modelSelect").style.display = "block";
  const vw = document.getElementById("variantWrap");
  if (vw) vw.style.display = "flex";
});

// ---------- Comic UI ----------
(function ensureModelSelect() {
  let sel = document.getElementById("modelSelect");
  if (!sel) {
    sel = document.createElement("select");
    sel.id = "modelSelect";
    sel.style.cssText = "width:100%;padding:10px;margin-bottom:8px;display:none;";
    generateComicBtn.parentNode.insertBefore(sel, generateComicBtn);
    CONFIG.COMIC_MODELS.forEach(m => {
      const o = document.createElement("option");
      o.value = m.id;
      o.textContent = m.label;
      sel.appendChild(o);
    });
  }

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

  comicStatus = document.createElement("div");
  comicStatus.style.cssText = "color:#777;font-size:14px;margin-top:12px;display:none;";
  generateComicBtn.parentNode.insertBefore(comicStatus, generateComicBtn.nextSibling);

  comicError = document.createElement("div");
  comicError.style.cssText = "color:#c00;font-size:14px;margin-top:10px;";
  generateComicBtn.parentNode.insertBefore(comicError, comicStatus.nextSibling);
})();

// ---------- Translation ----------// ---------- Art prompt ----------
function getCatReference() {
  return `Orange tabby cat CATON: round head, large amber eyes, small black nose, prominent white whiskers, thin-framed glasses, dark blue hoodie. He always walks upright on two legs like a human; he may crouch or sit cat-style only when the scene requires it. Character: an unflappable intellectual, a gentleman betrayed by physics. His demeanor stays composed. FACIAL EXPRESSION RULE: in every panel CATON's face matches its emotion line. Emotions MUST differ between panels and follow the story (focused, worried, startled, relieved); avoid the same neutral face everywhere.

NEIGHBORS: the world is Zootopia-style. Mammal neighbors are anthropomorphic like CATON, upright on two legs, in simple everyday clothes. Birds are just birds. Fish are just fish. No humans anywhere.

IDENTITY LOCK: proportions, head and muzzle shape, fur color and pattern, eye and ear shape, glasses and hoodie — strictly per the FIRST reference photo.`;
}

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

// ---------- Перевод для художника (v3.32): художнику уходит только английский ----------
function collectRuPieces() {
  const pieces = [
    { key: "idea", text: currentIdea },
    { key: "seasonDetails", text: currentScene.seasonDetails }
  ].filter(p => p.text);

  if (currentIdeaPassport) {
    Object.entries(currentIdeaPassport).forEach(([k, v]) => {
      if (v) pieces.push({ key: `passport_${k}`, text: v });
    });
  }
  currentStoryboard.forEach((f, i) => {
    if (f.anchor) pieces.push({ key: `f${i}_anchor`, text: f.anchor });
    if (f.action) pieces.push({ key: `f${i}_action`, text: f.action });
    if (f.place) pieces.push({ key: `f${i}_place`, text: f.place });
    if (f.mood) pieces.push({ key: `f${i}_mood`, text: f.mood });
    if (f.focus_subject) pieces.push({ key: `f${i}_focus`, text: f.focus_subject });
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
    model: getTextModel(),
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

// ---------- Старт ----------

const WORK_ART_EN = `WORK RUBRIC: CATON is a private detective. Small personal office or everyday location, never police, never noir movie excess. A detective tool must be visibly in use when the storyboard implies it. CAMERA RULE: a compact photo camera is allowed only as a small practical tool in CATON's paw (e.g. photographing a clue); the lens points at the clue; the small back panel is not a scene — no readable interface, no screen-centered composition. CATON may look dramatically serious, but he has no superpowers. No humans, no police, no real weapons, no crime-scene tape, no pet-bowl logic.`;

const ACCENT_EN = {
  impact: "comic-book IMPACT: make the movement feel excessive and powerful, with visible force",
  world_falloff: "THE WORLD FALLS AWAY: the background darkens, only CATON and the object of attention stay lit",
  epic_wide: "EPIC WIDE SHOT: the environment dominates scale, CATON is smaller in it",
  silhouette_finish: "SILHOUETTE FINISH: strong backlight, CATON reads as a memorable silhouette",
  spotlight_focus: "SPOTLIGHT OF SIGNIFICANCE: the background dims and a clear pool of light isolates the important moment"
};

const SHOT_EN = { "деталь": "extreme close-up detail", "крупный": "close-up", "поясной": "medium close shot", "средний": "medium shot", "общий": "wide shot", "дальний": "long shot" };
const ANGLE_EN = { "на уровне глаз": "eye-level view", "сверху": "high angle view", "снизу": "low angle view", "с плеча кота": "over-the-shoulder view", "из-за объекта": "peek-from-behind-object view", "в профиль": "profile view", "фронтально": "front view", "три четверти": "three-quarter view" };

function buildFramesText(T) {
  T = T || {};
  return currentStoryboard.map((f, i) => {
    const anchor = T[`f${i}_anchor`] || f.anchor || "";
    const parts = [];
    if (anchor) parts.push(`VISUAL ANCHOR (must be clearly visible, exactly as described): ${anchor}`);
    parts.push(`frame ${i + 1}: ${T[`f${i}_action`] || f.action}`);
    if (f.shot_size) parts.push(`shot: ${SHOT_EN[f.shot_size] || f.shot_size}`);
    if (f.camera_angle) parts.push(`camera: ${ANGLE_EN[f.camera_angle] || f.camera_angle}`);
    if (f.focus_subject) parts.push(`focus: ${T[`f${i}_focus`] || f.focus_subject}`);
    if (T[`f${i}_place`] || f.place) parts.push(`place: ${T[`f${i}_place`] || f.place}`);
    if (T[`f${i}_mood`] || f.mood) parts.push(`expression: ${T[`f${i}_mood`] || f.mood}`);
    if (f.time_of_day) parts.push(`time of day: ${f.time_of_day}`);
    if (ACCENT_EN[f.cinematic_accent]) parts.push(`cinematic accent: ${ACCENT_EN[f.cinematic_accent]}`);
    if (holidayEnabled && holidayActive()) {
      parts.push("CATON still wears the EXACT SAME long red Santa hat with white trim and one large white pompom — clearly visible in this frame, not a beanie, not a short knit cap, not replaced by any other hat");
      if (i === currentStoryboard.length - 1) parts.push("IMPORTANT: in the FINAL frame the same Santa hat is still on CATON's head and clearly visible");
    } else {
      parts.push("CATON wears no hat");
    }
    return "- " + parts.join(", ");
  }).join("\n");
}

function buildImagePrompt(placeRefs, modelId, T) {
  placeRefs = placeRefs || [];
  T = T || {};
  const singlePanel = currentData.panels === "1";
  const isLite = (modelId || "").toLowerCase().includes("lite");

  const styleLine = isLite
    ? "Pure 2D cel-shaded comic style, not 3D, with soft volume and clean outlines."
    : "Pure 2D cel-shaded comic style, not 3D, with soft volume, clean outlines and gentle shading. No photoreal gloss, no 3D look.";

  const placeRefText = placeRefs.length
    ? `Attached place references: ${placeRefs.map((p, i) => `reference ${i + 2} = ${p.label}`).join("; ")}.`
    : "No extra place reference attached.";

  const pp = currentIdeaPassport || {};
  const frameTimes = Array.from(new Set(currentStoryboard.map(f => f.time_of_day).filter(Boolean)));
  const singleTime = frameTimes.length === 1 ? frameTimes[0] : "";

  return `${singlePanel
    ? `Single-panel illustration on a PURE WHITE page. Vertical 3:4. One complete scene fills the whole page: no panel borders, no gutters, no grid, no page layout, no collage. ${styleLine}`
    : `Comic book page, FOUR panels on a PURE WHITE page with visible gutters between panels. Vertical 3:4. ${styleLine}`}

${singlePanel ? "" : `CRITICAL PAGE LAYOUT RULES — HIGHEST PRIORITY AFTER CHARACTER IDENTITY:
- This must read as ONE continuous COMIC BOOK PAGE, not as four separate pictures.
- The four panels belong to the SAME shared page layout with SHARED GUTTERS and CONNECTED DIVIDER LINES.
- The page must feel VERTICAL and read from top to bottom, using the natural 3:4 portrait format.
- Avoid a balanced square 2x2 grid look.
- Avoid making the page feel like two equal rows of similar weight.
- The DOMINANT panel must be obviously larger than every other panel, not just slightly larger.
- The dominant panel should control the page rhythm and make the composition feel tall, not boxy.
- At least one smaller panel should feel clearly secondary in size, so the hierarchy is unmistakable.
- Prefer a cascading or vertically flowing composition over a balanced checkerboard arrangement.
- Do not make all four panels feel equally important.
- NEVER draw the page as a collage of separate images, screenshots, film stills, postcards, cards, or photos laid on white paper.
- NEVER make panels look like independent floating rectangles with empty white space around each one.
- The viewer must instantly read the result as a designed comic page, not a set of separate vertical illustrations.
- All panels are parts of one page grid. They touch the same layout system and are separated only by comic gutters/divider lines.
- Panel borders are boundaries BETWEEN NEIGHBORING PANELS, not frames around isolated pictures.
- No inset panels: a panel must NEVER be drawn as a small rectangle inside another panel, in its corner, or along its edge. Every panel occupies its own separate full area on the shared page.
- The FINAL panel (panel 4) is a full standalone panel of its own — never a small inset squeezed into the corner of panel 3.
- If borders are angled or rounded, they still function as connected comic panel borders inside one shared page.
- Keep visible comic gutters between panels.
- One panel must be CLEARLY DOMINANT in size — substantially larger than the other three, not just a little larger — while still remaining part of the same connected page grid.
- No film-strip look, no storyboard sheet look, no moodboard look, no collage look.

ANTI-COLLAGE ENFORCEMENT:
- No floating postcard-like images.
- No separate tilted cards on a white page.
- No isolated framed scenes with big white margins around each one.
- No “four phone wallpapers stacked together”.
- No “photo collage”.
- No “four separate screenshots”.
- The whole image is ONE comic page first, and only then four scenes.

PANEL SHAPE RULE:
- Use lively comic panel borders: angled, slightly irregular, rounded when appropriate.
- Avoid rigid boring equal rectangles if possible.
- But panels must remain readable and connected into one page composition.
- Panels never overlap each other as separate cards.
- Thin panel outlines are allowed; thick poster frames are not.

OBJECT BREAK-OUT RULE:
- If any object breaks a panel border, it crosses into a neighboring panel or gutter INSIDE the same page.
- Never let a panel element float into empty white page space as if it were a detached poster.

LAYOUT TO FOLLOW:
${currentLayout ? getLayoutEn() : "Create a dynamic connected four-panel comic layout with one dominant panel and connected gutters."}
`}

TOP PRIORITIES:
1. CATON identity
2. one continuous comic page layout ${singlePanel ? "" : "with four connected panels"}
3. the exact action of the storyboard
4. the readable visual peak of the idea
5. no humans

SECONDARY:
6. place consistency
7. season consistency
8. festive decor only if active
9. cinematic flavor

BRAND SIGN:
The red neon sign "CATON" must be visible exactly once somewhere naturally in the image.
- The sign is background world detail: never in the center of the peak panel, never dominating attention over the story.

CHARACTER:
${getCatReference()}
${currentData.rubric === "Работа" ? WORK_ART_EN : ""}
${currentData.rubric === "Подписчики" ? subscribersArtEn() : ""}

PLACE:
Quiet American suburb house and nearby spaces. ${placeRefText}
A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

STYLE REFERENCE:
The final reference image is style-only. Take only rendering language from it, not composition.

SCENE:
- season: ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]} — MANDATORY. Open locations must match the season: in winter the outdoors is fully snow-covered except spots where snow does not settle (cliffs, trodden paths); interiors stay exactly as described; the view through windows follows the season
- SEASON PHYSICS: draw only what actually exists in this season at this place: in winter there is no visible grass (it is hidden under snow) and no running water; reptiles and insects are asleep, only mammals and birds are active.
- ${singleTime ? `same time of day in all panels: ${singleTime}` : "time of day follows each frame separately"}
- holiday mode: ${holidayEnabled && holidayActive() ? "active" : "inactive"}
- storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "none — the code-set season above is MANDATORY, do not drift from it"}

IDEA CORE:
- idea: ${T.idea || currentIdea}
${pp.goal ? `- cat's goal: ${T.passport_goal || pp.goal}` : ""}
${pp.error_or_resistance ? `- error or resistance: ${T.passport_error_or_resistance || pp.error_or_resistance}` : ""}
${pp.visual_peak ? `- visual peak: ${T.passport_visual_peak || pp.visual_peak}` : ""}
${pp.ending_mode ? `- ending mode: ${T.passport_ending_mode || pp.ending_mode}` : ""}
${pp.drawability_risk ? `- avoid this misunderstanding: ${T.passport_drawability_risk || pp.drawability_risk}` : ""}

STORYBOARD:
${buildFramesText(T)}
${!singlePanel && currentLayout ? `- page layout reminder: ${getLayoutEn()}` : ""}

DRAWING PRINCIPLES:
- One clear readable action per panel
- The visual peak is the center of the page's humor
- Do not invent a different joke than the storyboard
- Keep CATON serious inside the scene
- If another animal appears, it must be readable and belong to the same world
- Draw motion as mid-action, not static posing
- Recurring objects stay consistent across panels
- Keep scale believable: CATON is about human-sized relative to the room
- If a tool is central, it must be visible and active
- For Subscribers: the digits of the subscriber count are part of the world, not overlay text
- For Work: the detective tool helps create the gag visually
${singlePanel ? "" : "- Readability test: if you squint at the result, it should still clearly read as a COMIC PAGE, not a collage of four separate pictures."}

TEXT RULE:
No text except:
- the neon sign CATON
- small Russian sound captions if the storyboard clearly implies them
- simple number digits for subscribers rubric when needed

NEGATIVE:
- no humans
- no photorealism
- no 3D render look
- no floating separate postcard panels
- no photo collage
- no storyboard sheet
- no set of separate screenshots
- no detached framed mini-posters
- no magazine contact sheet look
- no film strip look
- no independent vertical cards on white background
- do not sacrifice page layout unity for prettier individual panels`;
}

// ---------- Generate image ----------
generateComicBtn.addEventListener("click", async () => {
  const count = Math.min(5, Math.max(1, parseInt(variantCountInput && variantCountInput.value, 10) || 1));
  comicStatus.textContent = count > 1 ? `Рисую комикс — вариантов: ${count}…` : "Рисую комикс…";
  comicStatus.style.display = "block";
  comicError.textContent = "";
  comicResult.innerHTML = "";
  generateComicBtn.disabled = true;

  let placeRefs = getPlaceRefs(3);
  const passPlaceRu3 = ((currentIdeaPassport && currentIdeaPassport.place) || "").trim();
  const passPlaceName3 = passPlaceRu3 ? ((activePlaces().find(p => p.ru === passPlaceRu3) || {}).name || "") : "";
  try { await ensurePlaceDescriptions([currentData.place, passPlaceName3].concat(placeRefs.map(p => p.name)).filter(Boolean)); } catch (e) {}

  let T = null;
  try { T = await translateToEn(); } catch (e) {}

  const model = document.getElementById("modelSelect").value;
  const body = {
    model,
    prompt: buildImagePrompt(placeRefs, model, T),
    input_references: [
      { image_url: "https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg" },
      ...placeRefs.filter(p => PLACE_IMAGE_EXT[p.name] !== null).map(p => ({ image_url: placeFilePath(p, PLACE_IMAGE_EXT[p.name] || ".jpeg") })),
      ...(holidayEnabled && holidayActive() ? [{ image_url: HAT_REF_URL }] : []),
      { image_url: STYLE_REF_URL }
    ],
    n: 1,
    aspect_ratio: "3:4"
  };

  let selected = false;
  function extractNbText(data) {
    try {
      const c = data && data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null;
      let txt = "";
      if (typeof c === "string") txt = c;
      else if (Array.isArray(c)) txt = c.filter(p => p && p.type === "text" && p.text).map(p => p.text).join("\n");
      txt = (txt || "")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+\/=]+/g, "[image]")
        .trim();
      return txt.slice(0, 1500);
    } catch (e) { return ""; }
  }

  const renderVariant = (k, src, note) => {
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
      comicError.textContent = (comicError.textContent ? comicError.textContent + " | " : "") + `Вариант ${k}: картинка не загрузилась.`;
    });
    const select = () => {
      lastComicImage = src;
      comicResult.querySelectorAll("img").forEach(x => x.style.borderColor = "transparent");
      img.style.borderColor = "#4caf50";
      selected = true;
    };
    img.addEventListener("click", select);
    if (k === 1 || !selected) select();
    if (note) {
      const nb = document.createElement("div");
      nb.style.cssText = "font-size:11px;color:#888;margin-top:4px;white-space:pre-wrap;max-height:120px;overflow:auto;background:#fafafa;border-radius:6px;padding:6px;";
      nb.textContent = "NB-пересказ: " + note;
      wrap.appendChild(nb);
    }
    wrap.appendChild(img);
    comicResult.appendChild(wrap);
    historyVisionLabel.style.display = "block";
    historyVision.style.display = "block";
    historyBtn.style.display = "block";
  };

  const isGoogle = /^google\//.test(model);
  const googleCall = () => zvenoFetch("text", {
    model,
    messages: [{ role: "user", content: [
      ...body.input_references.map(r => ({ type: "image_url", image_url: { url: r.image_url } })),
      { type: "text", text: body.prompt }
    ]}],
    modalities: ["image", "text"]
  });
  // NB (google/): идёт через images-эндпоинт — chat-путь не передаёт референсы в Gemini.
  // googleCall (chat-ветка) сохранена как запасная и не вызывается.
  const NB_STYLE_RULES = "\n\nSTYLE RULES (must follow): cute storybook webcomic style, chibi proportions (large head, short paws), soft cel shading, thin dark-grey outlines, no hard black contour lines, soft gradients, simplified soft textures — fur as soft patches, snow with light grain. Cold winter palette with a warm orange accent on the cat. Storybook light; shadows must be clearly visible on snow and ground. NO glossy plastic rendering. Follow the style reference image strictly.";

  // Загрузка референса и «вшивание» в запрос как data URI (Vertex не тянет внешние URL).
  // При превышении maxBytes — сжатие через canvas: пропорции сохраняются, качество 0.85.
  async function refToDataUri(url, maxBytes) {
    try {
      const resp = await fetch(url, { mode: "cors" });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!/^image\//.test(blob.type)) return null;
      const bmp = await new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error("референс не открылся"));
        img.src = URL.createObjectURL(blob);
      });
      let w = bmp.naturalWidth || bmp.width, h = bmp.naturalHeight || bmp.height;
      let canvas = document.createElement("canvas");
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
      let uri = canvas.toDataURL("image/jpeg", 0.92);
      if (uri.length > maxBytes) {
        const scale = Math.min(1, Math.sqrt(maxBytes / uri.length) * 0.9);
        w = Math.max(64, Math.round(w * scale));
        h = Math.max(64, Math.round(h * scale));
        const c2 = document.createElement("canvas");
        c2.width = w; c2.height = h;
        c2.getContext("2d").drawImage(bmp, 0, 0, w, h);
        uri = c2.toDataURL("image/jpeg", 0.85);
      }
      return uri;
    } catch (e) { return null; }
  }

  const NB_LAYOUT_RULES = "\n\nLAYOUT RULES (must follow): the image must contain EXACTLY the number of panels described above, arranged as a 2x2 grid: panel 1 top-left, panel 2 top-right, panel 3 bottom-left, panel 4 bottom-right. Clean straight panel borders and even white gutters between panels. Each panel shows ONLY its own scene in its own full rectangular area. NEVER overlap or squeeze panel 4 into the corner of panel 3. No panel bleeds into another. Do not add extra panels. If only one panel is described: a single full-bleed image, no frames, no borders.";

  // NB-тело: референсы как data URI, порядок: стиль → кот → шапка → места (по остатку бюджета)
  const REF_BUDGET = 2600000;
  const googleImageBody = async () => {
    const refs = body.input_references;
    const ordered = refs.length ? [refs[refs.length - 1], ...refs.slice(0, -1)] : [];
    let budget = REF_BUDGET;
    const payload = [];
    for (let i = 0; i < ordered.length; i++) {
      const maxB = i < 2 ? 1000000 : budget;
      const uri = await refToDataUri(ordered[i].image_url, maxB);
      if (uri && (i < 2 || uri.length <= budget)) {
        payload.push({ url: uri });
        budget -= uri.length;
      } else if (i < 2) {
        payload.push({ url: ordered[i].image_url }); // запасной путь: стиль/кот хотя бы ссылками
      } else {
        break; // бюджет референсов исчерпан
      }
    }
    return {
      model,
      prompt: body.prompt + NB_STYLE_RULES + NB_LAYOUT_RULES,
      n: 1,
      resolution: "2K",
      aspect_ratio: "3:4",
      input_references: payload
    };
  };
  const jobs = [];
  for (let k = 1; k <= count; k++) {
    jobs.push(
      Promise.resolve(isGoogle ? googleImageBody().then(b => zvenoFetch("images", b)) : zvenoFetch("images", body))
        .then(data => {
          let src = extractImageSrc(data);
          if (src && !src.startsWith("data:")) {
            if (src.startsWith("//")) src = "https:" + src;
            else if (src.startsWith("/")) {
              try { src = new URL(CONFIG.WORKER_URL).origin + src; } catch (e) {}
            }
          }
          const nbText = isGoogle ? extractNbText(data) : "";
          if (!src) throw new Error("модель не вернула картинку. Сырой ответ: " + dataSnippet(data));
          renderVariant(k, src, nbText);
        })
        .catch(e => {
          comicError.textContent = (comicError.textContent ? comicError.textContent + " | " : "") + `Вариант ${k}: ` + e.message;
        })
    );
  }

  await Promise.all(jobs);
  generateComicBtn.disabled = false;
  if (publishedBtn2) publishedBtn2.style.display = "inline-block";
  comicStatus.textContent = "";
  comicStatus.style.display = "none";
});

// ---------- History UI ----------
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

// ---------- History prompt ----------
function buildStoryPrompt(userVision) {
  const r = currentData.rubric;
  const rubricPrompt = rubricCtx(r).formula;
  const storyboardText = currentStoryboard.map((f, i) => {
    const extras = [f.place, f.mood].filter(Boolean).join(", ");
    return `Кадр ${i + 1}: ${f.action}${extras ? ` (${extras})` : ""}`;
  }).join("\n");

  const pp = currentIdeaPassport || {};

  const visionText = userVision && userVision.trim()
    ? `ВИДЕНИЕ ХОЗЯИНА:
${userVision.trim()}
Если видение расходится с раскадровкой — верь видению.
`
    : "";

  return `Ты — голос дневника CATON.

РАСКАДРОВКА:
${`Сцена: ${[currentScene.timeOfDay, `сезон: ${seasonOf(new Date().getMonth() + 1)}`, currentScene.seasonDetails].filter(Boolean).join(", ")}\n`}${storyboardText}

ИДЕЯ:
${currentIdeaTitle ? currentIdeaTitle + " — " : ""}${currentIdea}

ПАСПОРТ ИДЕИ:
- цель: ${pp.goal || ""}
- сбой: ${pp.error_or_resistance || ""}
- пик: ${pp.visual_peak || ""}
- финал: ${pp.ending_mode || ""}

${visionText}
РУБРИКА: ${rubricCtx(r).label}
ФОРМУЛА: ${rubricPrompt}

ПРАВИЛА МИРА:
- людей нет
- соседи — только животные
- кот серьёзен внутри ситуации
- он не унижает себя первым
- юмор сухой, мемуарный, слегка высокомерный

ЗАПРЕЩЕНО:
- чат-сленг
- суетливая паника
- клоунада
- слова «панель» и «кадр»
- слово «быт» и однокоренные

${currentData.panels === "1"
  ? `ШАБЛОН:
ДНЕВНИК CATON.
Тема: <короткая тема>
<3–5 коротких строк одного живого момента>
Пы.Сы. <короткий второй панч>`
  : `ШАБЛОН:
ДНЕВНИК CATON.
Тема: <короткая тема>
<завязка 1–2 строки>
<развитие 2–3 строки>
<пик 1–2 строки>
<восстановление достоинства 1 строка>
Пы.Сы. <второй панч>`}

ТРЕБОВАНИЯ:
- это история, не описание картинки
- минимум две строки должны добавлять мысли кота, которых на картинке не видно
- объём: ${currentData.panels === "1" ? "6–10" : "8–14"} коротких строк
- эмодзи: немного, по делу
- Пы.Сы. не повторяет финальную шутку

Выдай только текст поста.`;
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
      model: getTextModel(),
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

// Контекстный бар — создаётся при загрузке визарда
initContextBar();
