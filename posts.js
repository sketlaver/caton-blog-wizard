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

const WIZARD_VERSION = "2.1.0";
// v2.1.0: текстовые модели — дипсик по умолчанию, GPT-6 Luna и GPT-5.4 по требованию
CONFIG.TEXT_MODELS = [
  { id: "", label: "Дипсик (по умолчанию)" },
  { id: "openai/gpt-6-luna", label: "GPT-6 Luna (дешёвая)" },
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

// ---------- State ----------
let currentData = {
  rubric: "",
  panels: "4",
  timeOfDay: "any",
  place: "any",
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
    ? "ПРАЗДНИЧНЫЙ ПЕРИОД (20 ноября — 14 января): праздничный декор и новогодняя шапка ДОПУСТИМЫ как фон или дополнительная деталь, если они естественно подходят сцене. Но это не обязательная тема идеи. Не строй все идеи вокруг праздника, шапки, гирлянды, ёлки или подарков. Сначала придумай комедийный двигатель сцены, и только потом решай, нужен ли в ней праздничный слой. Если идея работает без праздника — не добавляй праздник насильно."
    : "ПРАЗДНИЧНОГО ДЕКОРА НЕТ: ёлки, гирлянды, огоньки, венки, подарочные коробки и новогодняя шапка запрещены.";
}

// ---------- Seeds ----------
const SEED_MECHANICS = [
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
  return m || CONFIG.MODEL;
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

async function surpriseMe() {
  const sBtn = document.getElementById("surpriseBtn");
  const st = document.getElementById("surpriseStatus");
  const out = document.getElementById("surpriseOut");
  sBtn.disabled = true;
  document.getElementById("surpriseBox").style.display = "block";
  out.innerHTML = "";
  st.textContent = "думаю...";
  try {
    const rubric = pickRandom(Object.keys(RUBRICS).filter(r => r !== "Соседи" && r !== "Подписчики"));
    const panels = "4";
    let placePool = activePlaces().map(p => p.name);
    if (!placePool.length) placePool = Array.from(placeSelect.options).map(o => o.value).filter(v => v !== "any");
    const place = pickRandom(placePool);
    const placeRu = (placeFind(place) || {}).ru || place;

    rubricSelect.value = rubric;
    panelSelect.value = panels;
    timeOfDaySelect.value = "any";
    placeSelect.value = place;
    st.textContent = "думаю... (" + rubric + " · " + placeRu + ")";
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
    [currentData.rubric, currentData.timeOfDay !== "any" ? timeRu : "", currentData.place !== "any" ? placeRu : ""].filter(Boolean).join(" · ")
    + (currentData.rubric === "Подписчики" ? " · " + currentData.subscribers + " подписчик(ов)" : "");

  step1.style.display = "none";
  step2.style.display = "block";
  refreshIdeas();
});

backBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step1.style.display = "block";
});

// ---------- Idea system ----------
function subscribersRegime() {
  const N = currentData.subscribers || 1;
  if (N < 10) return "КАМЕРНЫЙ";
  if (N < 100) return "РАЙОННЫЙ";
  if (N < 1000) return "ОФИЦИАЛЬНЫЙ";
  if (N < 10000) return "ЛЕГЕНДА";
  return "МИФ";
}

function buildMotorPrompt() {
  const r = currentData.rubric;
  const season = seasonOf(new Date().getMonth() + 1);
  const seasonText = seasonGuide[season];
  const rubric = RUBRICS[r];
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";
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

РУБРИКА: ${r}
ФОРМУЛА РУБРИКИ: ${rubric.formula}
КОМЕДИЙНЫЙ ДВИГАТЕЛЬ РУБРИКИ: ${rubric.engine}
ЗАПРЕЩЕНО: ${rubric.negative}

ЧТО СЧИТАТЬ ЛОЖНОЙ ИДЕЕЙ:
${rubric.pseudo.map(x => "- " + x).join("\n")}
- просто среда мешает коту, но у него нет ясного намерения
- просто есть предмет, но нет конфликта
- просто милая картинка без точного смешного слома
- просто сезон или декор сам по себе

УСЛОВИЯ:
- формат поста: ${currentData.panels === "1" ? "одна панель" : "четыре панели"}
- сезон: ${season} (${seasonText})
- время суток: ${currentData.timeOfDay === "any" ? "не зафиксировано" : TIME_RU[currentData.timeOfDay]}
- место: ${currentData.place === "any" ? "не зафиксировано" : placeRu}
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
  const rubric = RUBRICS[r];
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";

  const motorsText = motors.map((m, i) =>
    `${i + 1}. goal: ${m.goal}; error_or_resistance: ${m.error_or_resistance}; visual_peak: ${m.visual_peak}; ending_mode: ${m.ending_mode}; why_not_banal: ${m.why_not_banal}`
  ).join("\n");

  return `Ты — редактор и упаковщик идей CATON.

Твоя задача: из 12 комедийных моторов выбрать 5 лучших и превратить их в ГОТОВЫЕ ИДЕИ для поста.
Рубрика: ${r}
Формула рубрики: ${rubric.formula}
Комедийный двигатель рубрики: ${rubric.engine}
Запрещено: ${rubric.negative}

УСЛОВИЯ СЦЕНЫ:
- формат: ${currentData.panels === "1" ? "зарисовка, 1 панель" : "комикс, 4 панели"}
- сезон: ${season}
- время суток: ${currentData.timeOfDay === "any" ? "свободно, но единообразно внутри идеи" : TIME_RU[currentData.timeOfDay]}
- место: ${currentData.place === "any" ? "свободно" : placeRu}
${placeDesc ? `- описание места:
${placeDesc}
` : ""}
${holidayEnabled ? holidayBlockRu() : ""}

ПРАВИЛА:
- сначала отбракуй моторы класса C: размытые, банальные, плохо рисуемые
- выбери 5 лучших моторов классов A/B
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
Верни ровно 5 идей.`;
}

function buildIdeaRepairPrompt(badIdeas) {
  const r = currentData.rubric;
  const rubric = RUBRICS[r];
  const list = badIdeas.map((x, i) => `${i + 1}. ${x.title ? x.title + " | " : ""}${x.text}\nпаспорт: ${JSON.stringify(x.passport || {})}`).join("\n\n");

  return `Ты — жёсткий редактор идей CATON.

Рубрика: ${r}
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

  const weak = packed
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

  packed = normalizeIdeas(packed)
    .sort((a, b) => localIdeaHeuristicScore(b) - localIdeaHeuristicScore(a))
    .slice(0, 5);

  if (packed.length < 5) throw new Error("после редакции осталось меньше 5 идей");
  return packed;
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
    t.textContent = idea.title || `Идея ${idx + 1}`;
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
});

const LAYOUT_LIBRARY = [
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
  const rubric = RUBRICS[r];
  const season = seasonOf(new Date().getMonth() + 1);
  const placeRu = currentData.place !== "any" ? ((placeFind(currentData.place) || {}).ru || currentData.place) : "";
  const placeDesc = currentData.place !== "any" ? placeDescription(currentData.place) : "";

  const pp = currentIdeaPassport || {};

  return `${singlePanel ? "Ты — раскадровщик одно-кадровой зарисовки CATON." : "Ты — раскадровщик 4-кадрового комикса CATON."}

ГЕРОЙ:
- антропоморфный рыжий кот в круглых очках и синем худи
- людей в мире нет
- кот серьёзен внутри ситуации
- смешное рождается из действия и устройства сцены, а не из кривляния

РУБРИКА: ${r}
ФОРМУЛА: ${rubric.formula}
ДВИГАТЕЛЬ: ${rubric.engine}

ВЫБРАННАЯ ИДЕЯ:
Заголовок: ${currentIdeaTitle || "без названия"}
Идея: ${currentIdea}

ПАСПОРТ ИДЕИ:
- role_of_caton: ${pp.role_of_caton || ""}
- goal: ${pp.goal || ""}
- error_or_resistance: ${pp.error_or_resistance || ""}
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
- место: ${currentData.place === "any" ? "можно выбрать" : placeRu}
${placeDesc ? `- описание места:
${placeDesc}
` : ""}
${holidayEnabled ? holidayBlockRu() : ""}
${r === "Подписчики" ? `- подписчики: ${currentData.subscribers || 1}, режим: ${subscribersRegime()}` : ""}

ПРАВИЛА КАДРИРОВАНИЯ:
- у каждого кадра одно простое состояние
- кадры связаны причинно
- не распыляйся: один сильный визуальный центр
- кадр 1: ясная завязка намерения
- кадр 2: видимая помеха или рост неловкости
- кадр 3: visual_peak в полную силу
- кадр 4: достоинство восстановлено по ending_mode
- если 1 панель: сразу давай пик ситуации, без пролога

- СПЕЦ-ЭФФЕКТЫ (язык комиксов): в кадрах помехи и пика — видимый след помехи и звуковая надпись: маленькая, аккуратная, НА РУССКОМ ЯЗЫКЕ, в кавычках («ХРУСТЬ», «СКРИП», «БАЦ»). Один звук на кадр; впиши его в описание кадра вместе с тем, где он стоит и что нарисовано рядом. Реакции кота значками («?!», «Оо», «#$%@») — только в кадре пика; если кот должен сохранять серьёзное лицо (Миссии) — только «?». В кадре 4 (достоинство) — никаких надписей и эффектов: тишина после шума — пуант. Формулы эффектов: «Приключения» — линии ветра, «ВЖУХ», «ШУХ», снежные брызги; «Соседи» — «БАМ», «?!», летающие пёрышки; «Миссии» — «СКРИП» с полосами скольжения, «ХРУСТЬ» с трещинами, «?!» в пике; «Дневниковые зарисовки» — тихая сцена, без эффектов..

ПРАВИЛА ДЛЯ ХУДОЖНИКА:
- action должен быть физически рисуемым
- place — коротко и по делу
- mood — короткая физическая эмоция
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

${!singlePanel ? `ВЁРСТКА (страница):
- выбери один шаблон из библиотеки и укажи его НАЗВАНИЕ в поле layout (латиницей, как в шаблоне) и как разложены панели
${LAYOUT_LIBRARY.map(x => "- " + x.ru).join("\n")}
- вёрстка — единая страница комикса: панели соприкасаются тонкими гуттерами; это НЕ коллаж из фотографий и НЕ слайд-шоу на белом фоне
- доминантная панель — самая крупная часть ЕДИНОЙ сетки, не отдельный постер
` : ""}

ПРАВИЛО ЖИВОТНЫХ:
- В мире CATON нет людей. Только антропоморфные животные.
- Соседи — это всегда звери (пёс, белка, голубь).
- Других животных описывай абстрактно: без имён и деталей породы — художник нарисует их в том же стиле.
- Другие животные — соседи, а не жильцы. Собака, белка, голубь живут в своих местах (двор, дерево, крыша), а не в доме кота. В доме кота — только кот.

ЯЗЫК РАСКАДРОВКИ:
- ВСЕ поля кадров (action, place, mood, focus_subject) пиши ТОЛЬКО на русском языке — хозяин будет читать и редактировать их.
- Единственное английское поле — scene.season_details (оно идёт художнику напрямую).

ПЛАНЫ КАДРОВ:
- Соседние кадры должны отличаться планом (не «кот там же, тот же размер»).
- В 4-кадровой странице используй разнообразие планов: когда сюжет позволяет, хотя бы один «общий» или «дальний» и хотя бы один «крупный» или «деталь». Не повторяй одну композицию четыре раза.

${singlePanel
  ? `Верни только JSON:
{
  "scene": {"season_details": "english short scene-wide season details"},
  "frame1": {
    "action": "...",
    "place": "...",
    "mood": "...",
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
    "action": "...",
    "place": "...",
    "mood": "...",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame2": {
    "action": "...",
    "place": "...",
    "mood": "...",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame3": {
    "action": "...",
    "place": "...",
    "mood": "...",
    "time_of_day": "morning|day|evening|night",
    "shot_size": "...",
    "camera_angle": "...",
    "focus_subject": "...",
    "cinematic_accent": "none|impact|world_falloff|epic_wide|silhouette_finish|spotlight_focus"
  },
  "frame4": {
    "action": "...",
    "place": "...",
    "mood": "...",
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
    if (currentData.place !== "any") await ensurePlaceDescriptions([currentData.place]);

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

  if (currentIdeaPassport) {
    const pass = document.createElement("div");
    pass.style.cssText = "background:#fff;border:1px solid #e3e3e3;border-radius:8px;padding:12px;margin-bottom:16px;";
    pass.innerHTML = `
      <div style="font-size:12px;color:#999;margin-bottom:8px;">Паспорт идеи</div>
      ${currentIdeaPassport.goal ? `<div style="font-size:14px;margin-bottom:4px;"><strong>Цель:</strong> ${escapeHtml(currentIdeaPassport.goal)}</div>` : ""}
      ${currentIdeaPassport.error_or_resistance ? `<div style="font-size:14px;margin-bottom:4px;"><strong>Сбой:</strong> ${escapeHtml(currentIdeaPassport.error_or_resistance)}</div>` : ""}
      ${currentIdeaPassport.visual_peak ? `<div style="font-size:14px;margin-bottom:4px;"><strong>Пик:</strong> ${escapeHtml(currentIdeaPassport.visual_peak)}</div>` : ""}
      ${currentIdeaPassport.ending_mode ? `<div style="font-size:14px;"><strong>Финал:</strong> ${escapeHtml(currentIdeaPassport.ending_mode)}</div>` : ""}
    `;
    storyboardEl.appendChild(pass);
  }

  currentStoryboard.forEach((f, i) => {
    const block = document.createElement("div");
    block.style.cssText = "width:100%;margin-bottom:20px;";

    const card = document.createElement("div");
    card.className = "storyboard-card";
    const extras = [
      f.place,
      f.mood,
      f.shot_size ? "план: " + f.shot_size : "",
      f.camera_angle ? "ракурс: " + f.camera_angle : "",
      f.focus_subject ? "фокус: " + f.focus_subject : ""
    ].filter(Boolean).join(" · ");
    card.innerHTML = `
      <div class="content">
        <strong>Кадр ${i + 1}</strong>
        ${escapeHtml(f.action)}
        ${extras ? `<div style="color:#666;font-size:13px;margin-top:6px;">${escapeHtml(extras)}</div>` : ""}
      </div>
    `;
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

    const eRow = document.createElement("div");
    eRow.style.cssText = "margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;";
    const eLabel = document.createElement("span");
    eLabel.style.cssText = "font-size:13px;color:#666;";
    eLabel.textContent = "Действие:";
    const eInput = document.createElement("input");
    eInput.type = "text";
    eInput.value = f.action || "";
    eInput.style.cssText = "flex:1;padding:6px;font-size:13px;";
    eInput.addEventListener("change", () => { f.action = eInput.value; });
    eRow.appendChild(eLabel);
    eRow.appendChild(eInput);
    block.appendChild(eRow);

    const sRow = document.createElement("div");
    sRow.style.cssText = "margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;";
    const sLabel = document.createElement("span");
    sLabel.style.cssText = "font-size:13px;color:#666;";
    sLabel.textContent = "План:";
    const sSel = document.createElement("select");
    sSel.style.cssText = "padding:4px 6px;font-size:13px;";
    ["", "деталь", "крупный", "поясной", "средний", "общий", "дальний"].forEach(s => {
      const o = document.createElement("option");
      o.value = s;
      o.textContent = s || "—";
      sSel.appendChild(o);
    });
    sSel.value = SHOT_EN[f.shot_size] ? f.shot_size : "";
    sSel.addEventListener("change", () => { f.shot_size = sSel.value; });
    sRow.appendChild(sLabel);
    sRow.appendChild(sSel);

    const aLabel = document.createElement("span");
    aLabel.style.cssText = "font-size:13px;color:#666;margin-left:8px;";
    aLabel.textContent = "Ракурс:";
    const aSel = document.createElement("select");
    aSel.style.cssText = "padding:4px 6px;font-size:13px;";
    ["", "на уровне глаз", "сверху", "снизу", "с плеча кота", "из-за объекта", "в профиль", "фронтально", "три четверти"].forEach(a => {
      const o = document.createElement("option");
      o.value = a;
      o.textContent = a || "—";
      aSel.appendChild(o);
    });
    aSel.value = ANGLE_EN[f.camera_angle] ? f.camera_angle : "";
    aSel.addEventListener("change", () => { f.camera_angle = aSel.value; });
    sRow.appendChild(aLabel);
    sRow.appendChild(aSel);
    block.appendChild(sRow);

    const fRow = document.createElement("div");
    fRow.style.cssText = "margin-top:6px;display:flex;align-items:center;gap:8px;";
    const fLabel = document.createElement("span");
    fLabel.style.cssText = "font-size:13px;color:#666;";
    fLabel.textContent = "Фокус:";
    const fInput = document.createElement("input");
    fInput.type = "text";
    fInput.value = f.focus_subject || "";
    fInput.style.cssText = "flex:1;padding:6px;font-size:13px;";
    fInput.addEventListener("change", () => { f.focus_subject = fInput.value; });
    fRow.appendChild(fLabel);
    fRow.appendChild(fInput);
    block.appendChild(fRow);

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

// ---------- Translation ----------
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
    if (f.action) pieces.push({ key: `f${i}_action`, text: f.action });
    if (f.place) pieces.push({ key: `f${i}_place`, text: f.place });
    if (f.mood) pieces.push({ key: `f${i}_mood`, text: f.mood });
    if (f.focus_subject) pieces.push({ key: `f${i}_focus`, text: f.focus_subject });
  });
  return pieces;
}
async function translateToEn() {
  const pieces = collectRuPieces();
  if (!pieces.length) return null;

  const list = pieces.map((p, i) => `${i + 1}. ${p.text}`).join("\n");
  const prompt = "Translate each numbered line to English. Keep the meaning exact. Do NOT add details, do NOT explain, do NOT embellish. If there is a Russian sound caption in quotes, keep it in Russian exactly. Reply with a numbered list only.\n\n" + list;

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

// ---------- Art prompt ----------
function getCatReference() {
  return `Orange tabby cat CATON: round head, large amber eyes, small black nose, prominent white whiskers, thin-framed glasses, dark blue hoodie. He always walks upright on two legs like a human; he may crouch or sit cat-style only when the scene requires it. Character: an unflappable intellectual, a gentleman betrayed by physics. His demeanor stays composed; his facial expression follows the storyboard.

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

BRAND SIGN (HIGHEST PRIORITY): the red neon sign "CATON" is the blog's brand mark — it MUST be visible in EVERY image, exactly ONCE. Place it naturally: on a wall in the background of one panel, on the page itself, or in a window reflection. If it comes down to choosing between a special effect and the sign — keep the sign.

CHARACTER (match the FIRST attached reference photo EXACTLY):
${getCatReference()}${currentData.rubric === "Работа" ? `\n\n${WORK_ART_EN}` : currentData.rubric === "Подписчики" ? `\n\n${subscribersArtEn()}` : ""}

PLACE: a quiet AMERICAN SUBURB house — cozy interiors (living room with fireplace, kitchen, bedroom, bathroom, hallway, attic, basement), front yard with porch, small park. NO rural village, NO barns. ${placeRefText} A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

STYLE REFERENCE: ${styleRefText}

SCENE: ${singleTime ? `time of day — ${singleTime} for EVERY panel, one lighting.` : "time of day is set per panel in the frames below — follow it panel by panel."} Season — ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}: background only (windows, outdoors, decor). Open locations must match the season: in winter the outdoors is fully snow-covered except spots where snow does not settle (cliffs, trodden paths); interiors stay exactly as described; the view through windows follows the season. ${holidayActive() ? "HOLIDAY PERIOD (Nov 20 — Jan 14) is ON: festive decor (tree, garlands, window lights, wreaths, gift boxes) is present by default in the house (all rooms and the yard), in the park and in town; keep decor IDENTICAL across panels (CONSISTENT DETAILS). No decor in forest, mountains or beach — nature stays undecorated. The cat wears a red Santa-style hat with a long folded tail ending in a large white pompom by default in EVERY panel, in any location. HAT LOCK: the hat is MANDATORY and clearly visible in EVERY panel, from the first to the final one — never remove it, never replace it with a beanie, a short knit cap, a small-pompom hat or any other headwear, never change its shape or color between panels, never forget it in any panel; the only exceptions are a clear story reason (bathing, sleeping). Treat the Santa hat as part of CATON's character identity for this page, on the same priority level as glasses and hoodie. Use the hat_ref image as the ONLY source of the hat (shape, color, trim, pompom) — take ONLY the hat from it, ignore whatever is wearing it; keep the SAME hat identical in all frames. MANDATORY: when the hat is worn, the cat's ears must NOT be visible or drawn anywhere — the hat covers them completely; show mood through eyes, mouth and body posture. The whiskers on the muzzle are always visible — the hat never covers them." : "HOLIDAY PERIOD is OFF: NO festive decor (no tree, garlands, window lights, wreaths, gift boxes) and NO winter hat, even if the season is winter."} Storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "choose fitting details yourself"}. If the time of day is evening: depict a golden SUNSET more often than darkness (low sun, warm orange-gold light); darkness only when the story truly requires night. Dramatic cinematic effects named in the frames (darkened background, spotlight beam on the cat, cracked ground after a jump, wind tearing something away, snow falling from a branch) are MANDATORY and clearly visible — they are part of the event, not decoration; otherwise camera, pose and light stay free with you. If the story involves a festive tree, garland or gifts: evening or night with the garland lights ON — daylight in such a scene is a mistake.

STORY:
- Idea: ${T.idea || currentIdea}
- What happens in the ${singlePanel ? "panel" : "panels"}:
${buildFramesText(T)}
${!singlePanel && currentLayout ? `- Page layout: ${getLayoutEn()}\n` : ""}
- The scene contains ONLY animals: no humans anywhere.
- CINEMATIC ACCENT is a directorial device: one panel per page may feel like a frame from a big animated film. Follow the per-panel "CINEMATIC ACCENT" cues in STORY; do not add smoke, wind or spray unless the scene itself calls for it — the accent enhances the scene, it never replaces the event.
- Anything carried in the mouth (icicle, sausage, toy) must be CLAMPED BETWEEN THE TEETH: the teeth visibly grip the object. The object NEVER floats or hangs beside the mouth without contact.
PRINCIPLES:
- SIMPLE AND READABLE: one clear action per panel. Give the artist freedom: poses, dynamics, camera angles and comic effects (speed lines, arcs, snow spray, flying debris) are his choice — a lively drawing beats a rule-following one.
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
      ...(holidayActive() ? [{ image_url: HAT_REF_URL }] : []),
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
    const parts = [`frame ${i + 1}: ${T[`f${i}_action`] || f.action}`];
    if (f.shot_size) parts.push(`shot: ${SHOT_EN[f.shot_size] || f.shot_size}`);
    if (f.camera_angle) parts.push(`camera: ${ANGLE_EN[f.camera_angle] || f.camera_angle}`);
    if (f.focus_subject) parts.push(`focus: ${T[`f${i}_focus`] || f.focus_subject}`);
    if (T[`f${i}_place`] || f.place) parts.push(`place: ${T[`f${i}_place`] || f.place}`);
    if (T[`f${i}_mood`] || f.mood) parts.push(`expression: ${T[`f${i}_mood`] || f.mood}`);
    if (f.time_of_day) parts.push(`time of day: ${f.time_of_day}`);
    if (ACCENT_EN[f.cinematic_accent]) parts.push(`cinematic accent: ${ACCENT_EN[f.cinematic_accent]}`);
    if (holidayEnabled && holidayActive()) {
      parts.push("CATON wears the SAME Santa hat in this frame, clearly visible");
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

CHARACTER:
${getCatReference()}
${currentData.rubric === "Работа" ? WORK_ART_EN : ""}
${currentData.rubric === "Подписчики" ? subscribersArtEn() : ""}

PLACE:
Quiet American suburb house and nearby spaces. ${placeRefText}
A place reference shows what exists there, not the camera angle.

STYLE REFERENCE:
The final reference image is style-only. Take only rendering language from it, not composition.

SCENE:
- season: ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}
- ${singleTime ? `same time of day in all panels: ${singleTime}` : "time of day follows each frame separately"}
- holiday mode: ${holidayEnabled && holidayActive() ? "active" : "inactive"}
- storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "fit the season naturally"}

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
  try { await ensurePlaceDescriptions([currentData.place].concat(placeRefs.map(p => p.name)).filter(Boolean)); } catch (e) {}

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
              try { src = new URL(CONFIG.WORKER_URL).origin + src; } catch (e) {}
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
  const rubricPrompt = RUBRICS[r]?.formula || "";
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
${currentScene.timeOfDay ? `Сцена: ${currentScene.timeOfDay}${currentScene.seasonDetails ? `, ${currentScene.seasonDetails}` : ""}\n` : ""}${storyboardText}

ИДЕЯ:
${currentIdeaTitle ? currentIdeaTitle + " — " : ""}${currentIdea}

ПАСПОРТ ИДЕИ:
- цель: ${pp.goal || ""}
- сбой: ${pp.error_or_resistance || ""}
- пик: ${pp.visual_peak || ""}
- финал: ${pp.ending_mode || ""}

${visionText}
РУБРИКА: ${r}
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
