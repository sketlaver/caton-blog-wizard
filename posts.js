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

const WIZARD_VERSION = "1.8.0";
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

let currentData = { rubric: "", panels: "4", timeOfDay: "any", place: "any" };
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

// ---------- Рубрики нетоварного визарда (словарь в коде) ----------
const RUBRICS = {
  "Приключения": {
    formula: "Кот ведёт себя как великий путешественник-исследователь в красивом или необычном месте (лес, гора, пляж, двор), но сталкивается с бытовыми или природными мелочами. Ключ: пафос позёра против мелкой проблемы.",
    negative: "Без катастроф и пострадавших. Кот не спасает мир и не побеждает стихию — он лишь сохраняет лицо исследователя. Бытовая мелочь ломает позу, а не жизнь."
  },
  "Соседи": {
    formula: "Межвидовая коммуникация. Кот считает себя элитой территории, но другие животные ведут себя непредсказуемо: их логика ломает его планы. Ключ: кот пытается договориться или победить другое животное (соседского пса, наглого голубя, кошку) — и проигрывает или оказывается неправ. СОСЕДИ — ЭТО СТОЛКНОВЕНИЯ ХАРАКТЕРОВ: главный источник смешного — соседская логика ломает план кота. Договориться, подружиться или познакомиться — тоже легально; слабой бывает не «дипломатия», а пустой обмен, где сосед просто принял услугу и ушёл. Исход может быть любым: кот проиграл — смешно; коту нежданно повезло — тоже смешно; сцена просто сложилась хорошо — это милота, ей тоже место. КОТ МОЖЕТ ПРОИГРАТЬ — ЭТО СМЕШНО: голубь на голове, белка убежала, пёс перетянул — кот остался ни с чем. Проигрыш легален и работает.",
    negative: "Животные — только абстрактные типажи (собака, белка, голубь, кошка), без имён и деталей породы. Людей в мире нет. Без катастроф и жестокости."
  },
  "Миссии": {
    formula: "Кот ставит перед собой нелепую цель и идёт к ней с серьёзным лицом. Ключ: цель (залезть на шкаф, поймать муху, достать игрушку из-под дивана) + препятствие (скользкий пол, узкая щель) + результат: цель достигнута; цель не достигнута (провал с достоинством); цель достигнута, но с последствиями (мокрая голова, урон, след). Все три — законные финалы. Провал не обязателен. МИССИЯ — ЭТО ЦЕЛЬ, А НЕ ИГРА: у кота есть конкретная цель, к которой он идёт с серьёзным лицом — умыться, попить, проверить, добраться, достать, охранять; лень, игра и охота за пятном — это не миссия, это «Дневниковая зарисовка» или «Приключения». Если у кота нет цели, к которой он стремится, — это не «Миссия». Бытовые ритуалы легальны: кот может умываться лапой, пить из крана, проверять тёплый пол, смотреть в зеркало, чистить зубы (кошачья версия — лапой у раковины). Это не физиология, это ритуал — и он виден одной картинкой.",
    negative: "Без аномалий мира и катастроф: мешает только физика и ситуация. Цель кота — своя, никакого товара. Провал — заслуженный и образный. В «Миссиях» кот действует один. Других животных (собак, кошек, белок) в кадре нет — они живут в рубрике «Соседи». Если цель требует участия другого животного — это не «Миссия»."
  },
  "Дневниковые зарисовки": {
    formula: "Абсурдность обыденного: кот существует нелепо или мило, но с полной уверенностью, что так и надо. Формат любой: одна панель — один живой момент дня; четыре панели — четыре ОТДЕЛЬНЫХ момента одной обыденности, без единого сюжета и развязки: каждый кадр живёт сам, это разные мгновения одного дня, а не история с началом и концом.",
    negative: "Без сюжета и развязки: сцена живёт сама, даже в четырёх кадрах. Милота легальна. Без перегруза событиями — зарисовка остаётся зарисовкой."
  }
};
function rubricPromptText(r) {
  const x = RUBRICS[r];
  return x ? `${x.formula} ЗАПРЕЩЕНО В ЭТОЙ РУБРИКЕ: ${x.negative}` : "";
}

// ---------- Модели (v3.19): всё на flash, GPT-5 и красные кнопки удалены ----------
const SEASON_EN = { "зима": "winter", "весна": "spring", "лето": "summer", "осень": "autumn" };
const TIME_RU = { morning: "утро", day: "день", evening: "вечер", night: "ночь" };
const SEED_MECHANICS = ["вес и равновесие", "скольжение и гладкость", "звук и эхо", "ловкость прыжка", "сон и лень", "охота и засада", "соперничество за территорию", "бегство от опасности", "любопытство к новому"];
const SEED_SUBJECTS = ["зеркало", "клубок ниток", "пузырь", "скрипучая половица", "шнур", "ведро", "шарик", "коробка", "банка", "ключ", "перчатка"];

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
  versionTag.textContent = `CATON Posts v${WIZARD_VERSION}`;
  step1.insertBefore(versionTag, step1.firstChild);
  rebuildPlaceSelect();
})();
loadPlaceIndex();

// ---------- Шаг 2: идеи ----------
nextBtn.addEventListener("click", () => {
  currentData.rubric = rubricSelect.value;
  currentData.panels = panelSelect.value;
  currentData.timeOfDay = timeOfDaySelect.value;
  currentData.place = placeSelect.value;
  const timeRu = TIME_RU[currentData.timeOfDay] || "";
  const placeRu = (placeFind(currentData.place) || {}).ru || "";
  displayRubric.textContent = [currentData.rubric, currentData.timeOfDay !== "any" ? timeRu : "", currentData.place !== "any" ? placeRu : ""].filter(Boolean).join(" · ");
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
      else if (Date.now() - t0 > (ms || 180000)) { clearInterval(timer); reject(new Error("жду ответа слишком долго")); }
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
    const rubric = pickRandom(Object.keys(RUBRICS));
    const panels = Math.random() < 0.1 ? "1" : "4";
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
    await waitUntil(() => comicResult.querySelector("img") !== null || comicError.textContent !== "", 300000);
    if (comicError.textContent) throw new Error("картинка: " + comicError.textContent);
    const img = document.createElement("img");
    img.src = comicResult.querySelector("img").src;
    img.style.cssText = "width:100%;border-radius:12px;display:block;box-sizing:border-box;";
    out.appendChild(img);
    st.textContent = "Готово! Вот случайный пост.";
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
  const seedMechanic = SEED_MECHANICS[Math.floor(Math.random() * SEED_MECHANICS.length)];
  const seedSubject = SEED_SUBJECTS[Math.floor(Math.random() * SEED_SUBJECTS.length)];
  const panels = currentData.panels === "1" ? 1 : 4;
  const season = seasonOf(new Date().getMonth() + 1);
  const seasonGuide = {
    "зима": "снегопад, метель, мороз, сосульки, сугробы",
    "весна": "дождь, лужи, град, слякоть, сквозняк",
    "лето": "жара, палящее солнце, гроза, пыль, духота",
    "осень": "мокрый снег, ветер, лужи, мокрая листва, сырость"
  }[season];
  const rubric = RUBRICS[r];
  const formatLine = panels === 1
    ? "Формат поста: зарисовка — одна панель."
    : "Формат поста: комикс из четырёх панелей.";

  return `${CATON_PROFILE ? `ПРОФИЛЬ CATON — МИР И ГЕРОЙ (введи в голову прежде всего остального):
${CATON_PROFILE}

` : ""}КТО ТЫ
Ты — сценарист комикса CATON. Ты знаешь этого кота как автор, который его выдумал и полюбил: его гордость, слабости, привычки, его странный мир. Каждая история — маленький эпизод его жизни, и ты отвечаешь за то, чтобы зритель смеялся и любил кота сильнее. Ты не исполнитель правил — автор ситкома, который держит в голове характеры, декорации и заведённые легенды. Правила и запреты ниже — ремесленный инструментарий твоей студии, а не ограничители.

ТЫ — СОЧИНИТЕЛЬ, А НЕ НАБЛЮДАТЕЛЬ. Ты не описываешь реальность, которую никогда не видел. Ты придумываешь живой образ, который смешон сам по себе — как в настоящем комиксе: там не рисуют «как в жизни», там рисуют образ, который работает. Не бойся выдумывать: «кот в раме как портрет», «кружка нахлобучилась на голову», «гирлянда пеленает как подарок» — это твой язык. Описание быта по вторым рукам — мёртвое; образ, который ты видишь внутренним взглядом, — живой. Придумывай такой мир, где твои образы и есть правда.

Но образ должен быть физически изобразим: кот, предмет, одно действие, которое можно нарисовать одной картинкой. «Кот в раме как портрет» — изобразимо. «Кот чувствует себя капитаном» — нет. Образ — это то, что видно, а не то, что ощущается.

НИЧЕГО НЕ ПРИХОДИТ В КАДР САМО. Предмет есть в сцене по одной из двух причин: (а) он был с самого начала — в описании места или в предыдущих кадрах, и тогда он обязан соответствовать месту; (б) его принёс, достал или использует кот — в идее видно, как он появился. Всё, что появилось без причины, — запрещено. Подготовка до начала сцены законна: если в идее сказано, что кот принёс предмет заранее, он может стоять на месте уже в первом кадре. Причина появления предмета должна быть физически возможной и правдоподобной для места и сезона: нельзя принести или достать то, что нельзя носить в руках (пузырь, тень, запах, звук, отражение). Такие предметы либо рождаются на месте — если это правдоподобно здесь и сейчас (никто не надувает мыльные пузыри в зимнем лесу), — либо исключаются.

МОТИВ ВИДЕН. Из идеи должно быть понятно, ЗАЧЕМ кот это делает, — и это разумно для кота: исследовать, добывать, обустраиваться, играть, прятаться, охотиться. Цель берётся разумным путём: если предмет доступен с пола, лезть за ним на стремянку или наверх нельзя. Стремянка, табурет и высота — только если цель реально высоко и с пола её не достать.

КОМНАТНЫЕ РАСТЕНИЯ — НЕ ПЛОЩАДКА. Кот не лазает по комнатным растениям и не лезет в цветочные горшки. Горшок и растение — декорация места, а не цель и не опора для действий.

Предмет не обязателен. Сцена может держаться на одном коте и одном месте: кот у окна, кот на балке, кот в засаде. Если предмет есть — он появляется по правилу появления. Если предмета нет — это законно: кот сам может быть событием (поза, взгляд, затаивание). Не приклеивай предмет ради правила; приклеенный без причины предмет — мёртвая деталь.

${formatLine}
Сезон: ${season}. Идеи обязаны учитывать сезон, но сезон — не меню готовых предметов: придумывай свежую деталь для каждой идеи. Уличные детали (сосульки, сугробы, мороз) — только на улице или в окне.
${currentData.timeOfDay !== "any" ? `ВРЕМЯ СУТОК: ${TIME_RU[currentData.timeOfDay]}. Все пять идей происходят строго в это время суток.` : "ВРЕМЯ СУТОК: выбери одно на весь пост и держи его во всех сценах идей."} Если время — вечер, это в первую очередь ЗАКАТ: низкое солнце, золотой свет; тёмный вечер — только если сюжет требует темноты. Дуга дня легальна: кот может выбраться днём и остаться до заката.
${currentData.place !== "any" ? `МЕСТО ДЕЙСТВИЯ: ${(placeFind(currentData.place) || {}).ru || currentData.place}. Все пять идей происходят строго в этом месте.${placeDescription(currentData.place) ? `\n\nДЕКОРАЦИИ МЕСТА (что реально есть в этом месте):\n${placeDescription(currentData.place)}\n\nИдеи опираются только на перечисленные в описании предметы и конструкцию места. Не придумывай деталей, которых нет в описании.` : ""}` : ""}

РУБРИКА: ${r}

ФОРМУЛА: ${rubric.formula}

КАЖДАЯ ИДЕЯ — МАЛЕНЬКАЯ ИСТОРИЯ. Придумывай историю с настоящей драматургией — как строится любое сочинение: ЗАВЯЗКА (кот замечает или затевает что-то живое и кошачье: любопытство, добыча, обустройство, игра, путь) → РАЗВИТИЕ (события двигаются, каждое меняет ситуацию и подталкивает кота дальше — ход истории, а не стояние на месте) → КУЛЬМИНАЦИЯ (самый сильный момент, где события схлестнулись) → РАЗВЯЗКА (живая и разная: открытие и довольство, удача, неожиданный поворот, милота — или кот проиграл, но сохранил лицо).

Образец хода событий: «кот шёл по лесной дороге, любуясь видом → заметил белку → побежал за ней → залез на ель → увидел горы → доволен». В этой истории нет падения — она живёт движением и открытием. Смешное рождается из характера кота и поворотов событий, а не из того, что кот туп или падает в снегу. Падение — один из вариантов развития, а не обязательный финал.

МОТИВ (главное): из идеи ясно, чего кот хотел, — одним словом или короткой фразой: «хотел достать рыбу», «хотел добраться до окна», «хотел спрятаться». Без мотива идея не принимается. Развязка отвечает на исходную задачу: не «случилось нечто другое», а «история кота завершилась». Если из идеи нельзя ответить «чего хотел» и «чем кончилось» — это заготовка, а не идея.

ЧЕТЫРЕ КАДРА = ЧЕТЫРЕ ЭТАПА (для комикса из четырёх панелей): кадр 1 — завязка, кадр 2 — развитие, кадр 3 — кульминация, кадр 4 — развязка. В каждом кадре — своё состояние мира и кота; один момент не размазывается на два кадра. (Для зарисовок действует формула их рубрики: четыре отдельных момента одной обыденности без сквозного сюжета.)

СТАРТ ЭТОЙ ПАЧКИ: механика «${seedMechanic}» — основа ОДНОЙ идеи; предмет «${seedSubject}» — яркая деталь ОДНОЙ идеи. Если предмета «${seedSubject}» нет в описании места — он может появиться только как предмет, который кот принёс, достал или использует (в идее видно, как он появился; принёс заранее — тоже легально). Никогда — как деталь обстановки. Затравка — подсказка, а не приказ; правило появления главнее. Остальные три придумай сам, не повторяя ${seedMechanic} и ${seedSubject}.

ИДЕЯ — ЭТО МИКРОСЦЕНА С КОТОМ В ГЛАВНОЙ РОЛИ:
- Кот делает котячью вещь — лезет, тащит, прячется, упрямится, выжидает — и мир отвечает.
- Смешит НЕ сам факт происходящего, а конкретная сцена: что делает кот, что ему мешает, чем это кончается.
- Формула — рамка жанра. Сцена — душа идеи.

ПРАВИЛО ЖИВОТНЫХ:
- В мире CATON нет людей. Только антропоморфные животные.
- Соседи — это всегда звери (пёс, белка, голубь).
- Других животных описывай абстрактно: без имён и деталей породы — художник нарисует их в том же стиле.
- Другие животные — соседи, а не жильцы. Собака, белка, голубь живут в своих местах (двор, дерево, крыша), а не в доме кота. В доме кота — только кот.

МЕСТО — ЭТО ДЕКОРАЦИИ, А НЕ АДРЕС: используй только то, что реально есть в этом месте. Уличные сезонные детали (сосульки, сугробы, снежинки, мороз, лёд, пар изо рта) — только на улице или в окне. ${holidayBlockRu()}
МЕСТО ПОД СЕЗОН: сезон действует и на само место. Детали описания места, несовместимые с сезоном, заменяются сезонным состоянием: трава — под снегом или вышедшая сквозь него; открытое место зимой — заснеженное целиком, кроме участков, где снег не лежит (обрывы, протоптанные тропы). Противоречие «место × сезон» решается в пользу сезона. Сезон перекрашивает только открытое пространство и вид через окна — интерьеры закрытых помещений сезон не меняет, они остаются как в описании.

ГДЕ СМЕШИТ (легальные источники юмора):
1. Инстинкт побеждает интеллект: кот влез, вцепился, затаился — потом разбирается с последствиями.
2. Физика подводит: не удержал, поехал, замёрз, сдуло.
3. Упрямство и принцип: кот не сдаётся там, где разумный субъект давно отступил.
4. Логика других животных ломает планы кота: пёс слишком добрый, белка просто забирает орех, голубь вообще ничего не понимает.
5. Бытовая несправедливость мира: сугроб на пути, скрипучая половица, узкая щель.
6. Абсурдность обыденного: кот существует нелепо или мило, но с полной уверенностью, что так и надо.

КОТ И КЛОУНАДА:
- Кот может быть нелепым и милым — это его природа: инстинкты, упрямство и физика подводят его постоянно.
- Клоунада — не «нелепость», а способ поведения: суетливая паника, гримасничанье, дурачество на публику.
- Кот никогда не понимает, что он смешной. Он всегда занят делом.

ПРИМЕРЫ (образец МЕХАНИКИ юмора, не текста):
${rubricExamples(r)}

ЗАПРЕЩЕНО В ЭТОЙ РУБРИКЕ: ${rubric.negative}
- Запрещены идеи на деформации шерсти ветром: НЕ строить идеи, где шерсть кота сдувает, укладывает или превращает в «гриву» («укладка метелью»). Смешит событие — вид кота остаётся обычным.

ПРАВИЛА ФОРМЫ:
- АНТИ-ШАБЛОН: не строй все пять идей по одному скелету «время — место — действие». В каждой идее — своя механика события и своя развязка. Механика или яркий предмет, уже использованные в одной идее, в остальных не появляются.
- Застревание — не механика: оно невидимо и скучно; вместо него — натяжение, скольжение, вес, звук, равновесие.
- Все 5 идей держатся одной формулы рубрики — различаются сценами и местами.
- Пять идей = пять РАЗНЫХ котячих сценариев: разные места, разные инстинкты, разные повороты. Не пять вариаций одной картинки.
- ИСХОДЫ ПЯТИ ИДЕЙ РАЗЛИЧНЫ: среди них должны быть и открытые или счастливые исходы (открытие, довольство, удача, милота), и провальные. Не пять провалов подряд: если три идеи кончаются поражением кота — оставшиеся две обязаны кончиться иначе. История не обязана падать: движение и открытие — полноценный сюжет.
- ФИНАЛЫ (только для комикса из четырёх панелей): среди идей встречаются и победы, и поражения кота — примерно наравне, но это не квота: главный критерий — классный сюжет. Поражение — заслуженное и образное (на кота надели шапку, кот ушёл жить в коробку) — без катастрофы и жалости.
- Арки финалов: «величие — кот справился, теперь стоит над добычей, как хозяин двора»; «тихое продолжение — кот зевает и уходит спать»; «коробка-безопасность — кот спрятался в коробку, потому что он кот, а коробка это безопасность».
- Иногда в идее появляется фирменный «кусь»: кот кусает то, что в кадре. Это момент внутри истории, а не финал. Не в каждой идее.
- ДЛЯ ЗАРИСОВКИ (одна панель): идея — один живой момент, который целиком виден в одном кадре. Сюжет и развязка не нужны: сцена живёт сама. Милота легальна.
- Одна идея = одно предложение, до 20 слов. В нём есть: действие кота, обстоятельство и поворот.
- Каждой идее предшествует ЗАГОЛОВОК: 2–4 слова, ироничный, как заголовок записи из дневника кота, без спойлера панча.
- Проверка на банальность: если идею можно пересказать как «кот милый и ничего больше» — это не идея. Исключение — «Дневниковые зарисовки»: там милота легальна, но поза или занятие должны быть конкретными и узнаваемо-котячими.
- Проверка правдоподобия: если такое действие не бывает в жизни кота или людей — замени на самый близкий понятный аналог (ступеньки копают лапами, а не выгрызают).
- Проверка на наглядность: идея должна быть видна на кадрах комикса без объяснений. Не нарисовать: запах (пахнет, воняет), невидимую физику (примерзло, заклинило), объяснения («потому что»). Появление и исчезновение — законно: оно видно сменой кадров (в одном кадре предмет есть, в другом его нет). Если идею нельзя пересказать как «на кадрах видно X, кот делает Y» — придумай заново. Механика должна читаться с одной картинки: кот, предмет, одно действие. Если для понимания нужно объяснять, что откуда взялось («за звездой», «на балку») — идея переусложнена, упрости.
- Проверка на наглядность (жёстко): в идее — одно действие и одна развязка. Если в предложении союз «но» встречается дважды — идея переусложнена, упрости. Если в идее больше одного поворота («сначала X, потом Y, но Z») — это не идея, а цепочка; оставь один поворот.
- Сравнение не заменяет образ: смешное и образ должны жить в видимой сцене, а не в сравнении. Если шутка живёт только в «как X» — она не нарисована: художник нарисует кота на стеллаже, а не Эверест, и величие уйдёт. Образ — это то, что видно в кадре, а не то, с чем это сравнили.
- Проверка на масштаб: все предметы в идее должны быть соразмерны коту — двуногому, ростом примерно с человека. Прятки и опоры — только крупные: шкаф, сундук, штабель коробок, дверь, лестница. Нельзя прятаться за горшком, кружкой, книгой; нельзя опираться на стул как на подоконник, если стул по росту коту по колено. Если предмет из описания локации меньше кота — он не может быть укрытием или опорой.
- Проверка дублей: если две идеи отличаются только местом или используют один тип физики (скольжение, вес, звук) — это одна идея, а не две.
- Проверка на дубль по соседу: задай к каждой идее вопрос «кто главный сосед в сцене». Если у двух идей ответ совпадает — это одна идея, а не две, даже если механики разные. Сосед — это не предмет и не физика, а то, кто из соседей в сцене главный.
- Проверка на дубль по роли: задай к каждой идее вопрос «какую роль кот играет в этой сцене». Если у двух идей ответ на вопрос совпадает — это одна идея, а не две, даже если предметы и механики разные. Роль — это не предмет и не физика, а то, кем кот является в сцене.
- Не используй слово «быт» и однокоренные в тексте идей.

Выдай РОВНО ОДИН список из 5 идей в формате «заголовок | идея». Без заголовков разделов, без пояснений.
Формат:
1. Заголовок | идея
2. Заголовок | идея
3. Заголовок | идея
4. Заголовок | идея
5. Заголовок | идея`;
}

function rubricExamples(r) {
  const examples = {
    "Приключения": [
      "Кот пытается взобраться на вершину сугроба, как на Эверест, но съезжает вниз.",
      "Кот идёт по лесу и пугается собственного хвоста, но делает вид, что это была засада."
    ],
    "Соседи": [
      "Кот пытается запугать соседского пса, но пёс оказывается слишком добрым и начинает вылизывать кота.",
      "Кот делит территорию на заборе с белкой, но белка просто забирает его орех."
    ],
    "Миссии": [
      "Кот пытается протиснуться в узкую щель за любимой мышкой, но застревает, оставив снаружи задние лапы.",
      "Кот пытается незаметно украсть сосиску со стола, но роняет её и делает вид, что просто проверял свежесть."
    ],
    "Дневниковые зарисовки": [
      "Кот спит в такой позе, что кажется, будто у него нет костей.",
      "Кот сидит в пустой коробке и смотрит в стену, как в телевизор."
    ]
  };
  const list = examples[r] || [];
  return list.map((x, i) => `${i + 1}. ${x}`).join("\n");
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
  const rubricPrompt = rubricPromptText(r);
  const singlePanel = currentData.panels === "1";
  const season = seasonOf(new Date().getMonth() + 1);
  const monthName = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"][new Date().getMonth()];
  const climax = {
    "Приключения": "КУЛЬМИНАЦИЯ КАДРА 3 — МЕЛОЧЬ СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: то, что казалось пустяком, достигает максимума — сугроб съезжает, поток сносит, шум пугает. Событие в полную силу, но без разрушения и травм: никто не пострадал. Кот сохраняет лицо исследователя даже посреди провала.",
    "Соседи": "КУЛЬМИНАЦИЯ КАДРА 3 — ЛОГИКА ЖИВОТНОГО СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: план кота ломается самым наглядным образом — пёс вылизывает его с ног до головы, белка уносит добычу, голубь ведёт себя невозможным образом. Сцена цела, никто не пострадал; пик — наглядный и комичный результат.",
    "Миссии": "КУЛЬМИНАЦИЯ КАДРА 3 — ПРЕПЯТСТВИЕ СРАБАТЫВАЕТ В ПОЛНУЮ СИЛУ: провал цели, застревание или достижение с последствиями в самой наглядной форме — кот застрял, план рухнул, добыча ускользнула, цель достигнута, но с уроном. Мир не рушится, рушится план; причина — физика и ситуация, не глупость кота.",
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
- Сезон в действии (сугроб, ветер, лужа как помеха) — событие кадра: акцент на нём обязателен, он и есть яркость кадра 3 «Против стихии».
- Сезон один для всей страницы. Время суток — по правилу ВРЕМЯ СУТОК выше, своё поле "time_of_day" у каждого кадра.
- ${holidayBlockRu()}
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
- кадр 4: достоинство восстановлено — как диктует рубрика: добыча, позёрство с абсурдным оправданием, спокойное принятие невозможного или достойный проигрыш — кот сам оплошал и сдался с гордым видом (на кота надели шапку, кот ушёл жить в коробку). Проигрыш — это образ (шапка на коте, кот в коробке), а не жалость; тихое продолжение — кот продолжает жить своим делом (засыпает, чистит лапу с важным видом, уходит с важным видом) — без позы величия; коробка-безопасность — кот прячется в коробку не в проигрыше, а просто потому что он кот: коробка = безопасность, может выглядывать или торчать лапами.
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

РАКУРСЫ И ПОЗЫ — СВОБОДА ХУДОЖНИКА, ЭФФЕКТЫ — РЕШЕНИЕ РАСКАДРОВЩИКА. Художник творит свободно: не зажимай его деталями и запретами — ты говоришь, ЧТО происходит, он решает, КАК это выглядит.
- Ты описываешь ЧТО происходит в кадре (поле "action"), ГДЕ (поле "place") и эмоцию кота (поле "mood"). Ракурс и поза — решение художника.
- КИНОЭФФЕКТ ДРАМЫ РЕШАЕТ РАСКАДРОВЩИК: исходя из сюжета ты решаешь, какой кадр заслуживает эффект, и описываешь его в action как происходящее: фон меркнет в темноту, на кота падает луч прожектора, земля трескается под прыжком, ветер срывает предмет с головы, снег осыпается с ветки. Эффект — часть события, а не украшение; один эффект — на кульминационное событие, не в каждом кадре. Это работает в любой рубрике, включая «Дневниковые зарисовки».
- Действие описывай физически изобразимо и живо: не «кот напуган», а «кот вцепился зубами в ствол, его несёт к потолку». Стихию или след (пар, брызги, полосы скольжения) упоминай в action, когда это само событие кадра («столб пара из увлажнителя», «волна пены»), а не как указание по рисованию.

${currentData.place !== "any" ? `МЕСТО ДЕЙСТВИЯ: зафиксировано пользователем — ${(placeFind(currentData.place) || {}).ru || currentData.place}. ВСЕ кадры происходят строго в этом месте — за его пределы не выходить.
${placeDescription(currentData.place) ? `ДЕКОРАЦИИ ЛОКАЦИИ (что реально есть в этом месте):
${placeDescription(currentData.place)}

НИЧЕГО НЕ ПРИХОДИТ В КАДР САМО. Предмет в кадре появляется по одной из двух причин: (а) он был с самого начала — в описании места или в предыдущих кадрах, и тогда он обязан соответствовать месту; (б) его принёс, достал или использует кот — в идее видно, как он появился. Принесённое за кадром легально: если в идее сказано, что кот принёс или достал предмет до начала сцены, предмет законно присутствует в первом кадре уже на месте — раскадровка не обязана показывать доставку. Правило запрещает только беспричинное появление: когда ни идея, ни предыдущие кадры не объясняют, откуда предмет. Проверка для кадров 2–4: предмет в кадре N либо был в кадре N−1, либо появляется видимым действием. Для кадра 1 достаточно причины из идеи. Причина появления предмета должна быть физически возможной и правдоподобной для места и сезона: нельзя принести или достать то, что нельзя носить в руках (пузырь, тень, запах, звук, отражение). Такие предметы либо рождаются на месте — если это правдоподобно здесь и сейчас (никто не надувает мыльные пузыри в зимнем лесу), — либо исключаются.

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
- В поле "layout" пиши НА АНГЛИЙСКОМ: имя шаблона (DYNAMIC TILT / DIAGONAL CASCADE / SHARDS / ROUNDED SOFT / SPLASH PIVOT) и раскладку кадров, пример: "SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom".`}

ЭМОЦИИ КОТА:
- ЭМОЦИЯ — ПРО ЛИЦО: эмоция описывает лицо (глаза, уши, брови, рот), действие — тело и предмет. Не дублируй одно в другом: если «подбородок вверх» уже в действии, в эмоции его не повторяй.
- ШАПКА И УШИ: если на коте шапка — уши в эмоциях не описываются вообще (они под шапкой); эмоция — через глаза, рот и позу тела. Усы на морде видны всегда, шапка их не закрывает.
- Выражение морды уникально в каждом кадре и идёт ПО ДУГЕ истории: уверенный или ироничный в начале, раздражённый или недовольный при проблеме, недоумевающий или шокированный в катастрофе, восстанавливающий достоинство в финале.
- Кот может быть нелепым и милым — инстинкты, упрямство и физика подводят его постоянно; это делает его котом.
- Запрещено только: суетливая паника, гримасничанье, дурачество на публику. Кот никогда не понимает, что он смешной.
- Финал — по сюжету, а не по привычке: достоинство, достойный проигрыш, тихое продолжение или коробка-безопасность.
${getEmotionGuideRu()}
- В поле "mood" пиши ярлык из словаря плюс короткую физическую примету, пример: "ШОК: уши прижаты, зрачки сжаты, корпус откинулся".

${singlePanel
  ? `Верни СТРОГО JSON без markdown:
{
  "scene": {"season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "frame1": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night"}
}`
  : `Верни СТРОГО JSON без markdown:
{
  "scene": {"season_details": "что видно за окнами и в декоре, по-английски, без дат"},
  "layout": "имя шаблона НА АНГЛИЙСКОМ и раскладка кадров, пример: \"SHARDS: panel 1 — top-left; panel 2 — right; panel 3 — DOMINANT center; panel 4 — bottom\"",
  "frame1": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night"},
  "frame2": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night"},
  "frame3": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night"},
  "frame4": {"action": "...", "place": "...", "mood": "...", "time_of_day": "morning|day|evening|night"}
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
        time_of_day: sb[`frame${i}`]?.time_of_day || (currentData.timeOfDay !== "any" ? currentData.timeOfDay : sb.scene?.time_of_day || "")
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

function buildFramesText(T) {
  T = T || {}; // v3.32: английские версии кадров (переводит дипсик)
  return currentStoryboard.map((f, i) => {
    const parts = [`frame ${i + 1}: ${T[`f${i}_action`] || f.action}`];
    const place = T[`f${i}_place`] || f.place;
    if (place) parts.push(`place: ${place}`);
    const mood = T[`f${i}_mood`] || f.mood;
    if (mood) parts.push(`expression: ${mood}`);
    if (f.time_of_day) parts.push(`time of day: ${f.time_of_day}`);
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
  T = T || {}; // v1.0: английские версии идеи и кадров (переводит дипсик)
  const singlePanel = currentData.panels === "1";
  const placeRefText = placeRefs.length
    ? `Attached place references: ${placeRefs.map((p, i) => `reference ${i + 2} = ${p.label}`).join("; ")}.`
    : "No place reference attached — keep the same house consistent across panels.";

  const styleRefText = `Reference ${placeRefs.length + 2} = the STYLE reference: Take ONLY the rendering language from this image (cel shading, outlines, palette). DO NOT copy the pose, camera angle, or composition from the reference. The pose and scene come strictly from the text storyboard.`;

  const isLite = (modelId || "").toLowerCase().includes("lite");
  const styleLine = isLite
    ? "Cel-shaded comic style with SOFT volume: clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills."
    : "Cel-shaded comic style with SOFT volume: bold clean outlines, gentle shading, subtle shadows — keep a sense of roundness and depth in faces, fur and objects; do NOT flatten the image into hard flat fills. NO glossy highlights, NO glass reflections, NO photorealistic textures — keep the cartoon poster look at all times.";

  const frameTimes = Array.from(new Set(currentStoryboard.map(f => f.time_of_day).filter(Boolean)));
  const singleTime = frameTimes.length === 1 ? frameTimes[0] : "";

  return `${singlePanel
    ? `Single-panel illustration on a PURE WHITE page. Vertical 3:4. One complete scene fills the whole page: no panel borders, no gutters, no grid, no page layout. ${styleLine}`
    : `Comic book page, FOUR panels on a PURE WHITE page with visible gutters between panels. Vertical 3:4. ${styleLine}`}

BRAND SIGN (HIGHEST PRIORITY): the red neon sign "CATON" is the blog's brand mark — it MUST be visible in EVERY image, exactly ONCE. Place it naturally: on a wall in the background of one panel, on the page itself, or in a window reflection. If it comes down to choosing between a special effect and the sign — keep the sign.

CHARACTER (match the FIRST attached reference photo EXACTLY):
${getCatReference()}

PLACE: a quiet AMERICAN SUBURB house — cozy interiors (living room with fireplace, kitchen, bedroom, bathroom, hallway, attic, basement), front yard with porch, small park. NO rural village, NO barns. ${placeRefText} A place reference shows WHAT EXISTS there (decor, furniture) — not the camera angle or the style; repaint the current season and time of day on top of it.

STYLE REFERENCE: ${styleRefText}

SCENE: ${singleTime ? `time of day — ${singleTime} for EVERY panel, one lighting.` : "time of day is set per panel in the frames below — follow it panel by panel."} Season — ${SEASON_EN[seasonOf(new Date().getMonth() + 1)]}: background only (windows, outdoors, decor). Open locations must match the season: in winter the outdoors is fully snow-covered except spots where snow does not settle (cliffs, trodden paths); interiors stay exactly as described; the view through windows follows the season. ${holidayActive() ? "HOLIDAY PERIOD (Nov 20 — Jan 14) is ON: festive decor (tree, garlands, window lights, wreaths, gift boxes) is present by default in the house (all rooms and the yard), in the park and in town; keep decor IDENTICAL across panels (CONSISTENT DETAILS). No decor in forest, mountains or beach — nature stays undecorated. The cat wears a red knitted winter hat with a white pompom by default in EVERY panel, in any location; the hat may be removed only when the scene clearly requires it (bathing, sleeping, story reason). The hat is a red Santa-style hat with a long folded tail ending in a large white pompom. Use the hat_ref image as the ONLY source of the hat (shape, color, trim, pompom) — take ONLY the hat from it, ignore whatever is wearing it; keep the SAME hat identical in all frames. Never the pose, camera angle or composition from the reference. MANDATORY: when the hat is worn, the cat's ears must NOT be visible or drawn anywhere — the hat covers them completely; show mood through eyes, mouth and body posture. The whiskers on the muzzle are always visible — the hat never covers them." : "HOLIDAY PERIOD is OFF: NO festive decor (no tree, garlands, window lights, wreaths, gift boxes) and NO winter hat, even if the season is winter."} Storyboard season details: ${T.seasonDetails || currentScene.seasonDetails || "choose fitting details yourself"}. If the time of day is evening: depict a golden SUNSET more often than darkness (low sun, warm orange-gold light); darkness only when the story truly requires night. Dramatic cinematic effects named in the frames (darkened background, spotlight beam on the cat, cracked ground after a jump, wind tearing something away, snow falling from a branch) are MANDATORY and clearly visible — they are part of the event, not decoration; otherwise camera, pose and light stay free with you. If the story involves a festive tree, garland or gifts: evening or night with the garland lights ON — daylight in such a scene is a mistake.

STORY:
- Idea: ${T.idea || currentIdea}
- What happens in the ${singlePanel ? "panel" : "panels"}:
${buildFramesText(T)}
${!singlePanel && currentLayout ? `- Page layout: ${getLayoutEn()}\n` : ""}
- The scene contains ONLY animals: no humans anywhere.
- Anything carried in the mouth (icicle, sausage, toy) must be CLAMPED BETWEEN THE TEETH: the teeth visibly grip the object. The object NEVER floats or hangs beside the mouth without contact.
PRINCIPLES:
- SIMPLE AND READABLE: one clear action per panel. Give the artist freedom: poses, dynamics, camera angles and comic effects (speed lines, arcs, snow spray, flying debris) are his choice — a lively drawing beats a rule-following one.
- COMIC EFFECTS: when the storyboard shows a visual trace of the obstacle (cracks in the snow crust, skid marks on the floor, snow spray, flying debris, a glow around a suddenly appeared product) — draw it FIRST: the trace carries the obstacle. Add small, neat Russian sound captions (for example: «ХРУСТЬ», «БАЦ», «ВЖУХ») near the physical impact — small lettering, never half of the picture; the trace is primary, the caption is secondary. Cat's symbolic reactions («?!», «Оо», «#$%@») — only in the peak panel, exactly as the storyboard says. In the final panel — no effects, no captions: silence is the punchline.
- ELEMENTAL FORCES: draw the elemental force itself (wind, blizzard, falling snow): dense snow flying diagonally in ONE clear direction, low snow haze, snowbanks leaning with the wind. Comic-style motion lines may support the flow, but the flying snow itself is primary. Wind with no visible trace reads as no wind at all.
- CONSISTENT DETAILS: recurring objects stay identical across ALL panels — the same window (same shape, same sections), the same furniture, the same stairs and ladder design, the same beams. Do not change the shape of a window, the design of a ladder, or the height of a beam between panels. If the cat sits on a beam or a platform, it stays at the same height in every panel.
- SCALE LOCK: the cat is about the size of a human (bipedal, adult cat). In every panel the cat must be proportionate to the room: the cat cannot be larger than the furniture. SIZE ANCHORS — measure by what is actually in the scene: standing, the top of the cat's head is about half the height of a full door; sitting on the floor, the cat is about as tall as a sofa's armrest; sitting on furniture, the cat is proportionate to that furniture; the ceiling is far above the cat's head. Never taller than the sofa, never wider than the doorway. If the scene has small openings (attic hatch, basement window), do not shrink the cat to fit them — measure by the full-size furniture around instead. If the panel shows a close-up of the cat, the background must be zoomed in too — do not show the whole room behind a giant cat.
- DEFEAT ENDING: if the storyboard says the cat accepts defeat, draw him accepting the situation with a proud, calm face (e.g., sitting inside the box, wearing the hat). No sadness, no tears, no pity — it must look like the cat's own choice.
- DYNAMIC MOVEMENT: draw the character in the MIDDLE of the action (mid-step, mid-pull, mid-fall), not as a static pose. When the cat moves, the background moves with him: objects behind him slide away, objects he approaches grow slightly larger. The final dignified panel stays still.
${singlePanel ? "- Panel 1 sets the scene; the single panel is a quiet whole-page scene." : "- Panel 1 sets the scene; panel 2 grows the friction; panel 3 is THE PEAK — the biggest moment; panel 4 is the happy, dignified ending."}
- Emotions change visibly from panel to panel, following the storyboard.
${getEmotionGuideEn()}
- The cat may look SILLY and endearing — instincts, stubbornness and physics betray him constantly; that is his nature. Forbidden: frantic panic, grimacing, clowning for an audience. The cat never knows he is funny. Even shock stays composed.
- Objects have rubbery cartoon physics (boxes squish, stretch, squeeze through narrow gaps); the cat himself stays SOLID and anatomically normal.

STRICT NEGATIVE:
- NO text except: (a) the neon "CATON" sign, (b) small Russian sound captions and symbol reactions written in the storyboard (e.g. «ХРУСТЬ», «?!») — draw them exactly as written.
- NO photorealism;${singlePanel ? "" : " no overlapping or merged panels."}
- NO humans anywhere: no human characters, no human hands, no human silhouettes — only animals.
- An object floating or hanging next to the mouth instead of being gripped by the teeth.
- The cat stays recognizable (same face, glasses, hoodie); his emotions follow the storyboard.`;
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
  const placeRefs = getPlaceRefs(3);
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
