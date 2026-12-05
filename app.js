// ============================================================
// CATON Blog Wizard — app.js v3.0
// Шаги: 1 Товар → 2 Идеи → 3 Раскадровка → Комикс → История
// ============================================================

const WIZARD_VERSION = "v3.0";
const CONFIG = {
  WORKER_URL: "https://d5db3r95sijvc4tetpci.kocrdvxt.apigw.yandexcloud.net",
  MODEL: "deepseek/deepseek-v4.1-flash",
  COMIC_MODELS: [
    { id: "bytedance-seed/seedream-5-0-lite", label: "Seedream Lite (быстро, дешевле)" },
    { id: "google/gemini-3-pro-image", label: "Gemini Image (дороже, детали)" }
  ]
};

// ---------- Элементы ----------
const rubricSelect = document.getElementById("rubric");
const productInput = document.getElementById("product");
const articleInput = document.getElementById("article");
const linkInput = document.getElementById("link");
const adlinkInput = document.getElementById("adlink");
const productImage = document.getElementById("productImage");
const productPreview = document.getElementById("productPreview");
const nextBtn = document.getElementById("nextBtn");
const step1 = document.getElementById("step1");
const step2 = document.getElementById("step2");
const step3 = document.getElementById("step3");
const ideaLabel = document.getElementById("ideaLabel");
const ideaInput = document.getElementById("idea");
const ideaStatus = document.getElementById("ideaStatus");
const ideaError = document.getElementById("ideaError");
const refreshIdeaBtn = document.getElementById("refreshIdeaBtn");
const ideasList = document.getElementById("ideasList");
const backToFormBtn = document.getElementById("backToFormBtn");
const toStoryboardBtn = document.getElementById("toStoryboardBtn");
const storyboardEl = document.getElementById("storyboard");
const comicBtn = document.getElementById("comicBtn");
const comicStatus = document.getElementById("comicStatus");
const comicError = document.getElementById("comicError");
const comicResult = document.getElementById("comicResult");
const backToIdeasBtn = document.getElementById("backToIdeasBtn");

let currentData = { rubric: "", product: "", article: "", link: "", adlink: "", productImageBase64: "" };
let ideas = [];
let currentIdea = "";
let currentStoryboard = [];
let lastComicImage = null;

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
  const [p, pr] = await Promise.all([
    fetch("products.json").then(r => r.json()),
    fetch("prompts.json").then(r => r.json())
  ]);
  products = p;
  prompts = pr;
  Object.keys(pr).forEach(r => {
    const opt = document.createElement("option");
    opt.value = r; opt.textContent = r;
    rubricSelect.appendChild(opt);
  });
}

let products = {};
let prompts = {};

// ---------- Шаг 1: версия и подсказки ----------
(function injectStep1Extras() {
  const versionTag = document.createElement("div");
  versionTag.style.cssText = "text-align:center;color:#999;font-size:12px;margin-bottom:12px;letter-spacing:0.5px;";
  versionTag.textContent = `CATON Wizard ${WIZARD_VERSION}`;
  step1.insertBefore(versionTag, step1.firstChild);

  const optNote = document.createElement("p");
  optNote.style.cssText = "font-size:12px;color:#888;margin-top:10px;";
  optNote.textContent = "Поля «Артикул», «Ссылка Ozon» и «Рекламная строка» можно пропустить. Фото товара — обязательно.";
  step1.appendChild(optNote);
})();

function checkForm() {
  // Обязательно: название товара + фото. Остальное — опционально.
  const ok = productInput.value.trim().length > 0 && currentData.productImageBase64;
  nextBtn.disabled = !ok;
}

productInput.addEventListener("input", checkForm);
productImage.addEventListener("change", checkForm);
checkForm();

productImage.addEventListener("change", e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    currentData.productImageBase64 = ev.target.result;
    productPreview.src = ev.target.result;
    productPreview.style.display = "block";
    checkForm();
  };
  r.readAsDataURL(f);
});

// ---------- Шаг 2: идеи ----------
nextBtn.addEventListener("click", () => {
  currentData.rubric = rubricSelect.value;
  currentData.product = productInput.value.trim();
  currentData.article = articleInput.value.trim();
  currentData.link = linkInput.value.trim();
  currentData.adlink = adlinkInput.value.trim();
  step1.style.display = "none";
  step2.style.display = "block";
  refreshIdeas();
});

backToFormBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step1.style.display = "block";
});

function buildIdeaPrompt() {
  const r = currentData.rubric;
  const rubricPrompt = prompts[r] || "";
  const ad = currentData.adlink ? `\nРекламная строка (можно использовать): ${currentData.adlink}` : "";
  return `${rubricPrompt}

Товар: ${currentData.product}${ad}

Ты придумываешь ИДЕЮ поста для блога кота CATON.

ПРАВИЛА:
1. Идея — это короткий сюжет: уверенный старт → раздражение → недоумение → катастрофа эпического масштаба → возвращение достоинства в финале.
2. Товар встроен в сюжет как артефакт с чрезмерной мощностью, а не показан как витрина.
3. Не используй слово «быт» и однокоренные.
4. Юмор — это ЭМОЦИОНАЛЬНАЯ ЛОГИКА КОТА: CATON реагирует как кот. Ему плевать на человеческие ценности. Подарок? Мелочь. Коробка? Вот это событие. Смешно не «что случилось», а «как на это реагирует кот» и что он при этом ценит.

Верни 3 идеи. Каждая: заголовок-тема одной строкой + краткое описание (2–3 предложения).
Формат:
1. [Тема] — [описание]
2. ...
3. ...`;
}

async function refreshIdeas() {
  ideaStatus.textContent = "Придумываю идеи…";
  ideaError.textContent = "";
  ideasList.innerHTML = "";
  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: buildIdeaPrompt() }]
    });
    const text = data.choices?.[0]?.message?.content || "";
    ideas = parseIdeas(text);
    renderIdeas();
  } catch (e) {
    ideaError.textContent = "Ошибка: " + e.message;
  } finally {
    ideaStatus.textContent = "";
  }
}
refreshIdeaBtn.addEventListener("click", refreshIdeas);

function parseIdeas(text) {
  const lines = text.split("\n").filter(l => /^\s*\d+[.)]/.test(l));
  const list = lines.map(l => l.replace(/^\s*\d+[.)]\s*/, "").trim());
  return list.length ? list : [text.trim()];
}

function renderIdeas() {
  ideas.forEach((idea, i) => {
    const card = document.createElement("div");
    card.className = "idea-card";
    const t = document.createElement("p");
    t.textContent = idea;
    card.appendChild(t);
    const btn = document.createElement("button");
    btn.textContent = "Выбрать";
    btn.addEventListener("click", () => {
      currentIdea = idea;
      card.style.borderColor = "#4caf50";
      document.querySelectorAll(".idea-card").forEach(c => c.style.borderColor = "");
      card.style.borderColor = "#4caf50";
      toStoryboardBtn.disabled = false;
    });
    card.appendChild(btn);
    ideasList.appendChild(card);
  });
}

toStoryboardBtn.addEventListener("click", () => {
  step2.style.display = "none";
  step3.style.display = "block";
  refreshStoryboard();
});

// ---------- Шаг 3: раскадровка ----------
backToIdeasBtn.addEventListener("click", () => {
  step3.style.display = "none";
  step2.style.display = "block";
});

function buildStoryboardPrompt() {
  const r = currentData.rubric;
  const rubricPrompt = prompts[r] || "";
  return `Ты — раскадровщик комикса CATON (4 кадра, вертикаль 3:4, один пост — одна картинка).
Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Товар: ${currentData.product}
Идея: ${currentIdea}
${currentData.adlink ? `Рекламная строка: ${currentData.adlink}` : ""}

Ты придумываешь ЗАМЫСЕЛ страницы. Своими решениями: композиция, ракурсы, места действия, вёрстка панелей.

ДРАМАТУРГИЯ (обязательна):
- 4 кадра: завязка → нарастание → кульминация (самый яркий кадр) → финал.
- Первый кадр — уверенный CATON, последний — возвращение достоинства.
- Товар встроен в события, а не показан как витрина.
- Не используй слово «быт» и однокоренные.

ПРАВИЛА ВЁРСТКИ:
- Никакой равномерной сетки 2x2. Панели разного размера, их части могут выходить за границы, могут быть вложенные или перекрывающиеся зоны, пустые пространства, асимметрия.
- Один кадр — DOMИНАНТНЫЙ (занимает заметную площадь страницы). Это кадр-кульминация.
- ФИНАЛ: 4-й кадр — отдельная ПОЛНОЦЕННАЯ панель (минимум четверть страницы), не вставка в углу. Панели не вкладываются друг в друга так, чтобы финал оказался «маркой на конверте».

ЭМОЦИИ КОТА:
- Выражение морды уникально в каждом кадре и идёт ПО ДУГЕ истории: уверенный или ироничный в начале, раздражённый или недовольный при проблеме, недоумевающий или шокированный в катастрофе, восстанавливающий достоинство в финале.
- Шок и удивление — можно. Суетливая паника и клоунада — нет. В финальном кадре — всегда достоинство.

ЗВУКИ (словарь):
БАМ, БУМ, ШМЯХ (удар, падение) | ШУХ, ТРЕСЬ (скольжение, рывок) | ХРУСЬ (хруст, треск) | ПШШ (лопание, шипение, поток воздуха) | ВЖЖ, ФШШ (гудение, поток воздуха) | ДЗЫНЬ (звон, металл, стекло) | КАП, ХЛЮП (капли, лужа) | ТУК-ТУК (шаги, стук) | ВЖУХ (внезапное появление или исчезновение).
Правила: максимум ОДИН звук на всю страницу; звук должен физически соответствовать событию кадра; в тихих моментах — "—"; никаких других звуков.

Верни СТРОГО JSON без markdown:
{
  "layout": "краткое описание вёрстки страницы",
  "dominant_frame": 1-4,
  "frame1": {"action": "...", "camera": "...", "place": "...", "mood": "...", "sound": "—"},
  "frame2": {"action": "...", "camera": "...", "place": "...", "mood": "...", "sound": "—"},
  "frame3": {"action": "...", "camera": "...", "place": "...", "mood": "...", "sound": "ШУХ"},
  "frame4": {"action": "...", "camera": "...", "place": "...", "mood": "...", "sound": "—"}
}
Пример действия: "кот держит коробку, готовится открыть" — не полные предложения, а короткие действия.`;
}

async function refreshStoryboard() {
  comicError.textContent = "";
  storyboardEl.innerHTML = "";
  const r = currentData.rubric;
  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: buildStoryboardPrompt() }]
    });
    let raw = data.choices?.[0]?.message?.content || "";
    raw = raw.replace(/```json|```/g, "").trim();
    const sb = JSON.parse(raw);
    currentStoryboard = [1, 2, 3, 4].map(i => ({
      action: sb[`frame${i}`]?.action || "",
      camera: sb[`frame${i}`]?.camera || "",
      place: sb[`frame${i}`]?.place || "",
      mood: sb[`frame${i}`]?.mood || "",
      sound: sb[`frame${i}`]?.sound || "—"
    }));
    renderStoryboard();
  } catch (e) {
    comicError.textContent = "Ошибка: " + e.message;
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
    const soundLabel = f.sound && f.sound !== "—" ? `<div style="color:#c47f00;font-size:12px;margin-top:4px;">звук: ${f.sound}</div>` : "";
    card.innerHTML = `<div style="font-size:12px;color:#999;">Кадр ${i + 1}</div>
      <p><strong>${f.action}</strong></p>
      ${extras ? `<div style="color:#666;font-size:13px;">${extras}</div>` : ""}
      ${soundLabel}`;
    block.appendChild(card);

    // Поле своего варианта — ПОД карточкой, на всю ширину
    const editor = document.createElement("div");
    editor.style.cssText = "width:100%;margin-top:10px;box-sizing:border-box;";
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Свой вариант кадра…";
    input.style.cssText = "width:100%;box-sizing:border-box;padding:10px;";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;margin-top:8px;";
    const btn = document.createElement("button");
    btn.textContent = "Обновить кадр";
    btn.addEventListener("click", () => refreshFrame(i, input.value));
    row.appendChild(btn);
    editor.appendChild(input);
    editor.appendChild(row);
    block.appendChild(editor);

    storyboardEl.appendChild(block);
  });
}

async function refreshFrame(index, customAction) {
  comicError.textContent = "";
  comicStatus.textContent = "Обновляю кадр…";
  try {
    const action = customAction && customAction.trim() ? customAction.trim() : currentStoryboard[index].action;
    if (customAction && customAction.trim()) currentStoryboard[index].action = customAction.trim();
    const r = currentData.rubric;
    const rubricPrompt = prompts[r] || "";
    const prompt = `Обнови раскадровку комикса CATON. Придумай СВЕЖИЙ вариант для кадра ${index + 1} (полностью новая сцена, не перефраз).

Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Товар: ${currentData.product}
Идея: ${currentIdea}
Текущая раскадровка: ${JSON.stringify(currentStoryboard)}

Обнови ТОЛЬКО кадр ${index + 1}: новое действие, ракурс, место, эмоция по дуге истории (уверенность → раздражение → недоумение → катастрофа → достоинство). Не меняй остальные кадры.
Верни СТРОГО JSON: {"action": "...", "camera": "...", "place": "...", "mood": "...", "sound": "—"}`;
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: prompt }]
    });
    let raw = (data.choices?.[0]?.message?.content || "").replace(/```json|```/g, "").trim();
    const f = JSON.parse(raw);
    currentStoryboard[index] = {
      action: f.action || currentStoryboard[index].action,
      camera: f.camera || "",
      place: f.place || "",
      mood: f.mood || "",
      sound: f.sound || "—"
    };
    renderStoryboard();
  } catch (e) {
    comicError.textContent = "Ошибка: " + e.message;
  } finally {
    comicStatus.textContent = "";
  }
}

// ---------- Генерация комикса ----------
const modelSelectId = "modelSelect";
(function ensureModelSelect() {
  let sel = document.getElementById(modelSelectId);
  if (!sel) {
    sel = document.createElement("select");
    sel.id = modelSelectId;
    sel.style.cssText = "width:100%;padding:10px;margin-bottom:8px;";
    comicBtn.parentNode.insertBefore(sel, comicBtn);
    CONFIG.COMIC_MODELS.forEach(m => {
      const o = document.createElement("option");
      o.value = m.id; o.textContent = m.label;
      sel.appendChild(o);
    });
  }
})();

function buildFramesText() {
  return currentStoryboard.map((f, i) => {
    const parts = [`frame ${i + 1}: ${f.action}`];
    if (f.camera) parts.push(`camera: ${f.camera}`);
    if (f.place) parts.push(`place: ${f.place}`);
    if (f.mood) parts.push(`expression: ${f.mood}`);
    if (f.sound && f.sound !== "—") parts.push(`sound: ${f.sound}`);
    return "- " + parts.join(", ");
  }).join("\n");
}

function buildImagePrompt() {
  const r = currentData.rubric;
  const rubricPrompt = prompts[r] || "";
  const sounds = currentStoryboard.map((f, i) => ({ panel: i + 1, sound: f.sound })).filter(s => s.sound && s.sound !== "—");
  const soundText = sounds.length === 0
    ? "No sound captions on this page."
    : `Draw the onomatopoeia "${sounds[0].sound}" in panel ${sounds[0].panel}, in bold comic lettering. Placement, color and style of the lettering are entirely up to you — make it beautiful and consistent with the page. It must be readable and must not overlap the cat's face.`;

  return `Comic book page, 4 panels, asymmetric editorial layout on a PURE WHITE page background with thin white gutters. 3D Pixar animation style. Vertical 3:4 aspect ratio.

MAIN CHARACTER (STRICT REFERENCE):
${getCatReference()}

STORY DETAILS:
- Product shown: ${currentData.product}
- Rubric: ${r}. Rubric prompt: ${rubricPrompt}
- Idea: ${currentIdea}
- Panels:
${buildFramesText()}
- Dominant panel: panel ${currentStoryboard.indexOf(currentStoryboard[0]) !== -1 ? getDominant() : 3}

LAYOUT RULES:
- STRICTLY follow the panel layout: varying panel sizes, asymmetric composition. NO uniform 2x2 grid. NO thick black borders — use thin white gutters between panels and a thin outer frame.
- The dominant panel is the visually largest and most detailed.
- Change camera angles and locations between panels; backgrounds must differ.
- The neon sign "CATON" may appear in the background of 1-2 panels (not all).
- Between panels: continuous place, lighting and physics — it is one scene evolving.

CHARACTER & CONSEQUENCE RULES:
- The cat's facial expression is unique in every panel, follows the story hints ("expression" in the panel list) and the emotional arc: confident start, mild irritation at the problem, puzzlement or comic shock during the catastrophe, dignity restored in the finale. Expressions must differ from panel to panel. The finale always shows composure and dignity.
- The cat NEVER looks like a hysterical meme cat: no slobbering panic, no cartoonish clowning. Even shock must be stylish.
- The product is part of the story, shown in use, not as a showcase.

COMIC EFFECTS (ALLOWED AND ENCOURAGED):
- Classic comic visual effects are welcome: speed lines, small impact stars, sparkles, glow, steam, sweat drops, motion trails.
- Use them sparingly and with taste: effects should highlight the key moment (usually the dominant panel), not fill every panel.
- Effects are pure graphics only.

SOUND EFFECT (FOLLOW EXACTLY):
${soundText}

STRICT NEGATIVE:
- NO text of any kind EXCEPT: (a) inscriptions that actually exist on the product photo, (b) the neon "CATON" sign, (c) the single sound word specified in SOUND EFFECT (if any). No numbers on panels, no captions, no speech bubbles, no labels, no watermarks, no invented words.
- No photorealistic other animals; any other animals must be 3D Pixar style, not photoreal.
- The cat must be clearly recognizable in every panel: same face, glasses, hoodie, confident dignity.`;
}

function getDominant() {
  // dominant_frame больше не хранится отдельно — роль выполняет кадр-кульминация (3-й)
  return 3;
}

function getCatReference() {
  // Краткий референс-блок (полная версия — в библии персонажа)
  return `Рыжий кот CATON: круглая голова, большие янтарные глаза, маленький чёрный нос, крупные белые усы, уши торчком, очки с тонкой оправой, синее худи. 3D Pixar render, мягкое студийное освещение, характер: невозмутимый интеллектуал, джентльмен, которого предаёт физика. Всегда серьёзное лицо с лёгкой иронией.`;
}

comicBtn.addEventListener("click", async () => {
  comicStatus.textContent = "Рисую комикс…";
  comicError.textContent = "";
  comicResult.innerHTML = "";
  comicBtn.disabled = true;
  const model = document.getElementById(modelSelectId).value;
  const body = {
    model,
    prompt: buildImagePrompt(),
    input_references: [
      { image_url: "https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg" },
      { image_url: currentData.productImageBase64 }
    ],
    n: 1,
    aspect_ratio: "3:4"
  };
  if (model.startsWith("google/")) body.resolution = "1K";
  try {
    const data = await zvenoFetch("images", body);
    const item = data?.data?.[0];
    const src = item?.url || (item?.b64_json ? `data:image/jpeg;base64,${item.b64_json}` : null);
    if (!src) throw new Error("не найден URL картинки");
    lastComicImage = src;
    const img = document.createElement("img");
    img.src = src;
    img.style.cssText = "width:100%;border-radius:12px;";
    comicResult.appendChild(img);
    historyBtn.style.display = "block";
  } catch (e) {
    comicError.textContent = "Ошибка: " + e.message;
  } finally {
    comicBtn.disabled = false;
    comicStatus.textContent = "";
  }
});

// ---------- Шаг «История» ----------
let historyBtn, historyStatus, historyError, historyResult, historyRefreshBtn;

(function injectHistoryUI() {
  historyBtn = document.createElement("button");
  historyBtn.textContent = "Написать историю";
  historyBtn.style.cssText = "display:none;width:100%;margin-top:16px;padding:12px;";
  historyBtn.addEventListener("click", () => generateHistory());
  comicResult.parentNode.insertBefore(historyBtn, comicResult.nextSibling);

  historyStatus = document.createElement("div");
  historyStatus.style.cssText = "color:#666;font-size:13px;margin-top:8px;";
  comicResult.parentNode.insertBefore(historyStatus, historyBtn.nextSibling);

  historyError = document.createElement("div");
  historyError.style.cssText = "color:#d32f2f;font-size:13px;margin-top:6px;";
  comicResult.parentNode.insertBefore(historyError, historyStatus.nextSibling);

  historyResult = document.createElement("div");
  historyResult.style.cssText = "display:none;margin-top:12px;padding:16px;background:#fafafa;border-radius:12px;line-height:1.6;white-space:pre-wrap;";
  comicResult.parentNode.insertBefore(historyResult, historyError.nextSibling);

  historyRefreshBtn = document.createElement("button");
  historyRefreshBtn.textContent = "Обновить историю";
  historyRefreshBtn.style.cssText = "display:none;width:100%;margin-top:8px;padding:10px;";
  historyRefreshBtn.addEventListener("click", () => generateHistory(true));
  comicResult.parentNode.insertBefore(historyRefreshBtn, historyResult.nextSibling);
})();



function buildStoryPrompt() {
  const r = currentData.rubric;
  const rubricPrompt = prompts[r] || "";
  const storyboardText = currentStoryboard.map((f, i) => {
    const extras = [f.camera, f.place, f.mood, f.sound !== "—" ? `звук: ${f.sound}` : ""]
      .filter(x => x).join(", ");
    return `Кадр ${i + 1}: ${f.action}${extras ? ` (${extras})` : ""}`;
  }).join("\n");

  const adPart = currentData.adlink
    ? `5. В самом конце, отдельной строкой, добавь рекламную строку-мостик и ссылку: ${currentData.adlink}. Панч перед ссылкой — шутка, продолжающая историю, а не «купите».`
    : `5. Рекламной ссылки нет: финальный панч просто самозакрывается шуткой.`;

  return `Ты — голос CATON, летописец его дневника. На входе: готовая страница комикса (приложена как картинка) и раскадровка (ЗАМЫСЕЛ сцены).

РАСКРАДРОВКА (замысел):
${storyboardText}

Рубрика: ${r}
Промт рубрики: ${rubricPrompt}
Товар: ${currentData.product}
Идея: ${currentIdea}

ГОЛОС (карточка персонажа):
— CATON — серьёзный герой в несерьёзной вселенной. Не клоун: клоунский мир вокруг него. Он не побеждает абсурд — он сохраняет достоинство внутри него.
— Драматургия дугой: уверенный старт → раздражение → недоумение → катастрофа эпического масштаба → возвращение достоинства в финале.
— Товар — не вещь, а артефакт с чрезмерной мощностью: решает проблему абсурдным способом. Правильная подача: «это был всего лишь вентилятор, пока он не решил изменить климат района».
— Тон: сухой, мемуарный, слегка высокомерный хроникёр собственных бедствий. Короткие фразы, лёгкий пафос, дозированная самоирония. Он не унижает себя первым: не «я дурак», а «некоторые обстоятельства были недооценены».
— Примеры интонации: «Сначала всё выглядело прилично. Это была ошибка.», «Я не паниковал. Времени не было.», «У товара оказался характер.», «Всё под контролем. Почти.», «Я рассчитывал на вечер. Получил легенду.»
— Словарь: ситуация, обстоятельства, план, регламент, достойно, неприемлемо, уровень, комфорт, контроль, мощность, характер, последствия, крайне, избыточно, чрезмерно, «к вещи появились вопросы», «дальше началось странное».
— Запрещено: «жесть», «капец», «лол», «офигел» и любой чат-сленг; суетливая паника; клоунада; слово «быт» и однокоренные; объяснять шутку слишком длинно.
— Фишки: поправляет очки после хаоса; пауза перед реакцией; поза победителя в финале; короткий холодный комментарий после катастрофы.

ТРЕБОВАНИЯ К ТЕКСТУ:
1. Это ИСТОРИЯ, а не описание картинки. Не пересказывай, что нарисовано. Опиши события, причины, последствия и эмоцию кота. Картинка — иллюстрация, а не сюжет.
2. История первична. Товар — часть истории, не реклама. Никаких «этот товар…», «купите», «отличный».
3. Заголовок строго: «ДНЕВНИК CATON.» и следующей строкой «Тема: <короткая ироничная тема>». Без номера записи.
4. Объём: 6–10 коротких строк.
${adPart}
6. Если картинка расходится с замыслом — пиши так, чтобы история читалась по картинке.
7. Не используй слова «панель», «кадр» и нумерацию кадров.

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
  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{
        role: "user",
        content: [
          { type: "text", text: buildStoryPrompt() },
          { type: "image_url", image_url: { url: lastComicImage } }
        ]
      }]
    });
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("пустой ответ");
    historyResult.textContent = text;
    historyResult.style.display = "block";
    historyRefreshBtn.style.display = "block";
  } catch (e) {
    historyError.textContent = "Ошибка: " + e.message;
  } finally {
    historyBtn.disabled = false;
    historyBtn.style.display = "block";
    historyStatus.textContent = "";
    historyRefreshBtn.disabled = false;
  }
}

// ---------- Старт ----------
loadData().catch(e => {
  ideaError.textContent = "Не удалось загрузить данные: " + e.message;
});
