let productsData = null;
let promptsData = null;
let currentData = { rubric: '', product: '', article: '', link: '', adlink: '', productImageBase64: null };

// --- ЗАГРУЗКА ДАННЫХ ---
async function loadData() {
  try {
    const resProducts = await fetch('products.json');
    productsData = await resProducts.json();

    const resPrompts = await fetch('prompts.json');
    promptsData = await resPrompts.json();
  } catch (e) {
    console.error('Ошибка загрузки данных', e);
  }
}
loadData();

// --- ЗАПРОС К ЗВЕНУ ЧЕРЕЗ ПРОКСИ ---
// zvenoEndpoint: "text" — чат-модель, "images" — генерация картинок
async function zvenoFetch(zvenoEndpoint, body) {
  const res = await fetch(CONFIG.WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ zvenoEndpoint, body })
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

// --- ЭЛЕМЕНТЫ ШАГА 1 ---
const rubricSelect = document.getElementById('rubric');
const hintText = document.getElementById('hint-text');
const productInput = document.getElementById('product');
const productImageInput = document.getElementById('productImage');
const articleInput = document.getElementById('article');
const linkInput = document.getElementById('link');
const adlinkInput = document.getElementById('adlink');
const nextBtn = document.getElementById('nextBtn');

// Обновление подсказок
rubricSelect.addEventListener('change', () => {
  const month = new Date().getMonth() + 1;
  const rubric = rubricSelect.value;

  if (productsData && productsData[month] && productsData[month][rubric]) {
    const items = productsData[month][rubric];
    hintText.innerHTML = Array.isArray(items) ? items.map(i => `• ${i}`).join('<br>') : items;
  } else {
    hintText.textContent = "Для этого месяца список еще не добавлен. Ищи по своему вкусу!";
  }
});

// Чтение фото товара в Base64
productImageInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (event) => {
    currentData.productImageBase64 = event.target.result;
  };
  reader.readAsDataURL(file);
});

// Проверка полей
function checkForm() {
  const isFilled = productInput.value.trim() && articleInput.value.trim() && linkInput.value.trim() && adlinkInput.value.trim();
  nextBtn.disabled = !isFilled;
}

[productInput, articleInput, linkInput, adlinkInput].forEach(el => {
  el.addEventListener('input', checkForm);
});

// --- ПЕРЕХОДЫ МЕЖДУ ЭКРАНАМИ ---
const step1 = document.getElementById('step-1');
const step2 = document.getElementById('step-2');
const step3 = document.getElementById('step-3');
const displayProduct = document.getElementById('displayProduct');
const displayRubric = document.getElementById('displayRubric');
const displayIdea = document.getElementById('displayIdea');
const backBtn = document.getElementById('backBtn');
const backToIdeasBtn = document.getElementById('backToIdeasBtn');

nextBtn.addEventListener('click', () => {
  currentData = {
    ...currentData,
    rubric: rubricSelect.value,
    product: productInput.value.trim(),
    article: articleInput.value.trim(),
    link: linkInput.value.trim(),
    adlink: adlinkInput.value.trim()
  };

  displayProduct.textContent = currentData.product;
  displayRubric.textContent = currentData.rubric;
  step1.style.display = 'none';
  step2.style.display = 'block';
});

backBtn.addEventListener('click', () => {
  step2.style.display = 'none';
  step1.style.display = 'block';
});

backToIdeasBtn.addEventListener('click', () => {
  step3.style.display = 'none';
  step2.style.display = 'block';
});

// --- ЛОГИКА ИДЕЙ (ШАГ 2) ---
const genBtn = document.getElementById('genBtn');
const refreshBtn = document.getElementById('refreshBtn');
const statusEl = document.getElementById('status');
const errorEl = document.getElementById('error');
const ideasEl = document.getElementById('ideas');
const customIdeaInput = document.getElementById('customIdea');
const toStoryboardBtn = document.getElementById('toStoryboardBtn');

let currentIdea = "";

async function fetchIdeas() {
  errorEl.textContent = "";
  statusEl.textContent = "Генерирую идеи…";
  genBtn.disabled = true;
  refreshBtn.disabled = true;

  const rubricPrompt = promptsData ? promptsData[currentData.rubric] : "";

  const prompt = `Ты — сценарист проекта "CATON". 
Персонаж: рыжий кот в очках, 3D Pixar, серьёзный, с достоинством. Стиль: сухой, драматичный, с тонкой самоиронией. Без клоунады.

Твоя задача:
${rubricPrompt}

Товар: ${currentData.product}.

ПРАВИЛА:
1. Каждая идея — до 7 слов.
2. Никаких крон, тронов, магии, луны и философии. Только быт.
3. Идея должна быть смешной и абсурдной, но в рамках твоей рубрики.

Формат ответа: строго список, каждая идея с новой строки, без нумерации, без кавычек, без тире.`;

  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: prompt }]
    });

    const text = data.choices?.[0]?.message?.content || "";

    let ideas = text.split("\n")
      .map(s => s.replace(/^[-*•\d.]+\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 5);

    renderIdeas(ideas);
    statusEl.textContent = "Готово. Выбери идею или обнови список.";
  } catch (e) {
    errorEl.textContent = "Ошибка: " + e.message;
    statusEl.textContent = "";
  } finally {
    genBtn.disabled = false;
    refreshBtn.disabled = false;
  }
}

function renderIdeas(ideas) {
  ideasEl.innerHTML = "";
  if (!ideas.length) return ideasEl.innerHTML = "<p>Пусто.</p>";

  ideas.forEach((idea, i) => {
    const label = document.createElement("label");
    label.className = "idea";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "idea";
    radio.value = idea;
    radio.addEventListener("change", () => {
      customIdeaInput.value = "";
      toStoryboardBtn.disabled = false;
      currentIdea = idea;
    });
    const span = document.createElement("span");
    span.textContent = idea;
    label.appendChild(radio);
    label.appendChild(span);
    ideasEl.appendChild(label);
  });
}

genBtn.addEventListener("click", fetchIdeas);
refreshBtn.addEventListener("click", fetchIdeas);
customIdeaInput.addEventListener("input", () => {
  document.querySelectorAll('input[name="idea"]').forEach(r => r.checked = false);
  toStoryboardBtn.disabled = true;
  if (customIdeaInput.value.trim()) {
    toStoryboardBtn.disabled = false;
    currentIdea = customIdeaInput.value.trim();
  }
});

toStoryboardBtn.addEventListener('click', () => {
  if (!currentIdea) return;
  displayIdea.textContent = currentIdea;
  step2.style.display = 'none';
  step3.style.display = 'block';
  generateStoryboard();
});

// --- ЛОГИКА РАСКАДРОВКИ (ШАГ 3) ---
const genStoryboardBtn = document.getElementById('genStoryboardBtn');
const approveStoryboardBtn = document.getElementById('approveStoryboardBtn');
const storyboardEl = document.getElementById('storyboard');
const storyboardStatus = document.getElementById('storyboard-status');
const storyboardError = document.getElementById('storyboard-error');
const generateComicBtn = document.getElementById('generateComicBtn');
const comicResult = document.getElementById('comicResult');

// Раскадровка — массив объектов {action, camera, place, mood, layout}
let currentStoryboard = [];
let dominantFrame = null;

// --- ВЫБОР МОДЕЛИ КАРТИНКИ (появляется на шаге 3) ---
const modelSelect = document.createElement("select");
modelSelect.style.cssText = "width: 100%; padding: 8px; margin-bottom: 12px; display: none;";

const modelOptions = [
  { value: "bytedance-seed/seedream-5-0-lite", label: "Seedream 5.0 Lite (дешёвая)" },
  { value: "google/gemini-3-pro-image-preview", label: "Nano Banana 3 Pro (~30₽ за картинку)" }
];

modelOptions.forEach(o => {
  const opt = document.createElement("option");
  opt.value = o.value;
  opt.textContent = o.label;
  modelSelect.appendChild(opt);
});

generateComicBtn.parentNode.insertBefore(modelSelect, generateComicBtn);

async function generateStoryboard() {
  storyboardError.textContent = "";
  storyboardStatus.textContent = "Генерирую раскадровку…";
  genStoryboardBtn.disabled = true;
  approveStoryboardBtn.style.display = 'none';
  generateComicBtn.style.display = 'none';
  modelSelect.style.display = 'none';
  comicResult.innerHTML = "";
  storyboardEl.innerHTML = "";

  const prompt = `Ты — раскадровщик и дизайнер вёрстки комикса "CATON".
Персонаж: рыжий кот в очках, 3D Pixar, серьёзный.
Идея: ${currentIdea}.
Товар: ${currentData.product}.
Рубрика: ${currentData.rubric}.

Разбей идею на 4 кадра и сверстай страницу комикса. Для каждого кадра укажи:
- frame: действие (только то, что видит камера, максимум 7 слов);
- camera: ракурс камеры (крупный план, средний план, вид сбоку, снизу, сверху, через плечо, от двери и т.п.);
- place: место действия (улица, крыльцо, комната, кухня и т.п.);
- mood: выражение морды кота в этом кадре (довольный, сосредоточенный, невозмутимый, удивлённый, сохраняет достоинство и т.п.);
- layout: панель на странице — ориентация и положение (например: "вертикальная, левая верхняя треть", "широкая во всю ширину, нижняя половина", "маленький квадрат справа сверху"). Формы и размеры панелей должны быть РАЗНЫМИ, без равномерной сетки 2x2. Компонуй как стильный разворот журнала.

ПРАВИЛА НЕПРЕРЫВНОСТИ:
- Место действия и физика последовательны между кадрами: если кот на столе — он падает на пол; не меняй место без причины в сюжете. История должна читаться как одно непрерывное событие.
- Фирменная невозмутимость CATON: когда вокруг хаос — лицо кота спокойное и гордое. Паника на морде запрещена всегда.

Затем сам реши, какой кадр самый важный и эмоциональный — он получит самую большую панель (dominant_frame).

Ответ строго в JSON:
{"frame1": "...", "camera1": "...", "place1": "...", "mood1": "...", "layout1": "...", "frame2": "...", "camera2": "...", "place2": "...", "mood2": "...", "layout2": "...", "frame3": "...", "camera3": "...", "place3": "...", "mood3": "...", "layout3": "...", "frame4": "...", "camera4": "...", "place4": "...", "mood4": "...", "layout4": "...", "dominant_frame": 3}

Пример хорошего ответа:
{"frame1": "Кот стоит на крыльце с коробкой", "camera1": "средний план", "place1": "крыльцо дома", "mood1": "сосредоточенный", "layout1": "большая горизонтальная панель слева вверху, треть страницы", "frame2": "Кот видит спящего кота на кресле", "camera2": "вид через плечо", "place2": "комната", "mood2": "невозмутимый", "layout2": "вертикальная панель справа вверху, треть страницы", "frame3": "Кот молча кладёт коробку на пол", "camera3": "крупный план лап", "place3": "комната", "mood3": "спокойный", "layout3": "широкая панель во всю ширину, середина страницы", "frame4": "Кот уходит в дверь, второй кот держит коробку", "camera4": "общий план от двери", "place4": "комната", "mood4": "сохраняет достоинство", "layout4": "горизонтальная панель внизу страницы", "dominant_frame": 3}

Каждая новая раскадровка должна иметь НОВУЮ вёрстку, не повторяющую прошлую.

Выдай только JSON, без лишних слов.`;

  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: prompt }]
    });

    const text = data.choices?.[0]?.message?.content || "";

    // Извлекаем JSON из ответа (на случай если модель добавила лишний текст)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Модель не вернула JSON");

    const parsed = JSON.parse(jsonMatch[0]);
    currentStoryboard = [1, 2, 3, 4].map(i => ({
      action: (parsed["frame" + i] || "").trim(),
      camera: (parsed["camera" + i] || "").trim(),
      place: (parsed["place" + i] || "").trim(),
      mood: (parsed["mood" + i] || "").trim(),
      layout: (parsed["layout" + i] || "").trim()
    }));

    if (currentStoryboard.some(f => !f.action)) {
      throw new Error("Модель вернула раскадровку не в том формате");
    }
    dominantFrame = parsed.dominant_frame || null;

    renderStoryboard();
    storyboardStatus.textContent = "Готово. Проверь кадры.";
    approveStoryboardBtn.style.display = 'block';
  } catch (e) {
    storyboardError.textContent = "Ошибка: " + e.message;
    storyboardStatus.textContent = "";
  } finally {
    genStoryboardBtn.disabled = false;
  }
}

function renderStoryboard() {
  storyboardEl.innerHTML = "";
  currentStoryboard.forEach((frame, index) => {
    const card = document.createElement("div");
    card.className = "storyboard-card";

    const content = document.createElement("div");
    content.className = "content";
    const meta = [frame.camera, frame.place, frame.mood, frame.layout].filter(Boolean).join(" · ");
    content.innerHTML = `<strong>Кадр ${index + 1}</strong><span>${frame.action}</span>` +
      (meta ? `<span style="display:block; color:#888; font-size:12px; margin-top:4px;">${meta}</span>` : "");

    // Ручной ввод своего варианта кадра
    const input = document.createElement("input");
    input.type = "text";
    input.value = frame.action;
    input.placeholder = "Свой вариант кадра…";
    input.style.cssText = "width: 100%; margin-top: 8px; padding: 8px; box-sizing: border-box;";
    input.addEventListener("input", () => {
      if (input.value.trim()) {
        currentStoryboard[index].action = input.value.trim();
      }
    });

    const refreshBtn = document.createElement("button");
    refreshBtn.textContent = "Обновить";
    refreshBtn.onclick = (e) => refreshFrame(index, e.target);

    card.appendChild(content);
    card.appendChild(input);
    card.appendChild(refreshBtn);
    storyboardEl.appendChild(card);
  });
}

async function refreshFrame(index, btn) {
  btn.disabled = true;
  btn.textContent = "…";

  const context = currentStoryboard.map((f, i) => {
    const extras = [f.camera, f.place, f.mood, f.layout].filter(Boolean).join(", ");
    return `Кадр ${i + 1}: ${f.action}${extras ? ` (${extras})` : ""}`;
  }).join("\n");

  const prompt = `Ты — раскадровщик комикса "CATON".
Идея: ${currentIdea}.
Товар: ${currentData.product}.

Вот текущая раскадровка:
${context}

Придумай ПОЛНОСТЬЮ НОВЫЙ вариант кадра ${index + 1}.
- НЕ перефразируй старый кадр. Нужно новое действие или новый поворот события.
- Можно также сменить ракурс камеры или место действия — это приветствуется.
- Кадр должен по-прежнему соединять предыдущий и следующий кадры (если они есть).
- Место действия и физика должны оставаться последовательными (если кот на столе — падает на пол).
- Пиши только то, что видно в кадре. Максимум 7 слов.

Выдай только новый текст кадра, без пояснений и без слов "Кадр ${index + 1}:".`;

  try {
    const data = await zvenoFetch("text", {
      model: CONFIG.MODEL,
      messages: [{ role: "user", content: prompt }]
    });

    let newFrame = data.choices?.[0]?.message?.content?.trim();

    if (newFrame) {
      currentStoryboard[index].action = newFrame;
      renderStoryboard();
    } else {
      throw new Error("пустой ответ");
    }
  } catch (e) {
    alert("Ошибка обновления кадра: " + e.message);
    btn.disabled = false;
    btn.textContent = "Обновить";
  }
}

genStoryboardBtn.addEventListener("click", generateStoryboard);

// --- ЛОГИКА ГЕНЕРАЦИИ КОМИКСА (ШАГ 4) ---
approveStoryboardBtn.addEventListener('click', () => {
  generateComicBtn.style.display = 'block';
  modelSelect.style.display = 'block';
  approveStoryboardBtn.style.display = 'none';
});

generateComicBtn.addEventListener('click', async () => {
  if (!currentStoryboard.length) return;

  generateComicBtn.disabled = true;
  generateComicBtn.textContent = "Рисую комикс...";
  comicResult.innerHTML = "";

  const framesText = currentStoryboard.map((f, i) => {
    const extras = [];
    if (f.camera) extras.push(`camera: ${f.camera}`);
    if (f.place) extras.push(`setting: ${f.place}`);
    if (f.mood) extras.push(`expression: ${f.mood}`);
    return `Panel ${i + 1}: ${f.action}${extras.length ? ` — ${extras.join(", ")}` : ""}`;
  }).join("\n");

  const layoutsText = currentStoryboard.map((f, i) => {
    return `Panel ${i + 1}: ${f.layout || "not specified — decide yourself"}`;
  }).join("\n");

  const imagePrompt = `Create a comic page in high-quality 3D Pixar style.

  PAGE FORMAT:
  - Vertical page, aspect ratio 3:4.

  LAYOUT (MUST FOLLOW):
  - Exactly 4 panels telling the story chronologically in reading order.
  - The shapes, orientations, sizes and positions of the 4 panels are ALREADY DECIDED for you — follow LAYOUT DETAILS below exactly.
  - Panels must differ in size and shape, arranged as a stylish magazine spread. A uniform 2x2 grid of equal panels is FORBIDDEN.
  - Gutters between panels and the page background must be PURE WHITE (#FFFFFF), no cream or beige tones.
  - Thin outer border around the whole page. No heavy black comic-style borders around individual panels.
  - Elements (cat's tail, paws, objects) may extend beyond panel edges for dynamic effect.

  LAYOUT DETAILS:
  ${layoutsText}

  CAMERA & BACKGROUNDS (MUST FOLLOW):
  - Every panel uses a DIFFERENT camera angle: mix wide establishing shots, medium shots, close-ups, close-ups from below or above, over-the-shoulder, side and back tracking shots — fresh mix each generation.
  - Backgrounds change from panel to panel as long as the story stays coherent. Follow the camera and setting hints in STORY DETAILS. The action must stay physically continuous between panels (if the cat is on a table in one panel, he falls onto the floor in the next).

  LIGHT & MOOD:
  - Cozy cinematic contrast: cold grey-blue outdoor tones versus warm light, steam and glow around the product. Soft shadows, depth of field, atmospheric particles (leaves, dust, steam).

  STORY & CONTENT:
  - Character: The ginger cat CATON (from reference), wearing glasses and a hoodie. Consistent design across all panels.
  - The cat's facial expression is unique in every panel and matches the story hints (STORY DETAILS, "expression"). Signature trait: unflappable deadpan — even when the world collapses around him, his face stays calm and dignified. The cat NEVER looks panicked.
  - Any other animals, if present, must be rendered in the same stylized 3D Pixar animation style as CATON — never photorealistic.
  - Product: ${currentData.product} (from reference). Integrate it naturally into the action.
  - Street scenes: American suburban street in autumn/winter. Include the pink neon "CATON" sign in the background of 1-2 panels as part of the environment (not a sticker).

  STORY DETAILS (follow these hints):
  ${framesText}

  VISUAL STYLE:
  - Pixar 3D animation style, cinematic lighting, soft shadows, depth of field.
  - High detail, 8k quality, sharp focus on the cat's face and key actions.

  STRICT NEGATIVE INSTRUCTIONS (CRITICAL):
  - NO invented text on the image: no numbers on panels, no captions, no speech bubbles, no labels, no watermarks. Only inscriptions that actually exist on the product photo are allowed.
  - No extra characters or people.
  - No blurry faces or distorted limbs.
  - No photorealistic animals.`;

  const refs = ["https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg"];
  if (currentData.productImageBase64) {
    refs.push(currentData.productImageBase64);
  }

  // Параметры зависят от выбранной модели:
  // - у gemini-3-pro есть resolution, у seedream-lite его нельзя слать (HTTP 400)
  const imageModel = modelSelect.value;
  const requestBody = {
    model: imageModel,
    prompt: imagePrompt,
    input_references: refs,
    n: 1,
    aspect_ratio: "3:4"
  };
  if (imageModel.startsWith("google/")) {
    requestBody.resolution = "1K";
  }

  try {
    const data = await zvenoFetch("images", requestBody);

    const item = data.data && data.data[0];
    const imageUrl = item?.url || item?.b64_json;

    if (imageUrl) {
      const src = imageUrl.startsWith('http') ? imageUrl : `data:image/png;base64,${imageUrl}`;

      // Показываем картинку и её реальные размеры — чтобы видеть, применился ли формат 3:4
      const img = new Image();
      img.src = src;
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        comicResult.innerHTML = `<p>Готово (${imageModel})! Формат: <strong>${w}×${h}</strong> — это ${w === h ? "квадрат 1:1 (параметр формата не сработал)" : Math.round(w / h * 100) / 100 + " — вертикаль, всё хорошо"}</p><img src="${src}" style="max-width: 100%; border-radius: 8px; margin-top: 12px;">`;
      };
      img.onerror = () => {
        comicResult.innerHTML = `<p>Готово!</p><img src="${src}" style="max-width: 100%; border-radius: 8px; margin-top: 12px;">`;
      };
    } else {
      comicResult.innerHTML = `<p style="color: #c00;">Модель вернула неожиданный ответ: ${JSON.stringify(data)}</p>`;
    }
  } catch (e) {
    comicResult.innerHTML = `<p style="color: #c00;">Ошибка: ${e.message}</p>`;
  } finally {
    generateComicBtn.disabled = false;
    generateComicBtn.textContent = "Нарисовать комикс";
  }
});
