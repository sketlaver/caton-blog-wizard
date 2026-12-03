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
    const res = await fetch(CONFIG.API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CONFIG.API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: CONFIG.MODEL,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

    const data = await res.json();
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

let currentStoryboard = [];

async function generateStoryboard() {
  storyboardError.textContent = "";
  storyboardStatus.textContent = "Генерирую раскадровку…";
  genStoryboardBtn.disabled = true;
  approveStoryboardBtn.style.display = 'none';
  generateComicBtn.style.display = 'none';
  comicResult.innerHTML = "";
  storyboardEl.innerHTML = "";

  const prompt = `Ты — раскадровщик комикса "CATON". 
Персонаж: рыжий кот в очках, 3D Pixar, серьёзный.
Идея: ${currentIdea}.
Товар: ${currentData.product}.
Рубрика: ${currentData.rubric}.

Твоя задача: разбить идею на 4 кадра. Пиши только физические действия (что видит камера). 
Максимум 7 слов на кадр.

Ответ должен быть строго в формате JSON:
{"frame1": "действие", "frame2": "действие", "frame3": "действие", "frame4": "действие"}

Пример хорошего ответа:
{"frame1": "Кот пытается запихнуть коробку под диван", "frame2": "Коробка выпирает, кот давит лапой", "frame3": "Из коробки летит конфетти", "frame4": "Кот в конфетти поправляет очки"}

Выдай только JSON, без лишних слов.`;

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CONFIG.API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: CONFIG.MODEL,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || "";

    // Извлекаем JSON из ответа (на случай если модель добавила лишний текст)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("Модель не вернула JSON");

    const parsed = JSON.parse(jsonMatch[0]);
    currentStoryboard = [parsed.frame1, parsed.frame2, parsed.frame3, parsed.frame4];

    if (currentStoryboard.some(f => !f || !String(f).trim())) {
      throw new Error("Модель вернула раскадровку не в том формате");
    }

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
    content.innerHTML = `<strong>Кадр ${index + 1}</strong><span>${frame}</span>`;

    const refreshBtn = document.createElement("button");
    refreshBtn.textContent = "Обновить";
    refreshBtn.onclick = (e) => refreshFrame(index, e.target);

    card.appendChild(content);
    card.appendChild(refreshBtn);
    storyboardEl.appendChild(card);
  });
}

async function refreshFrame(index, btn) {
  btn.disabled = true;
  btn.textContent = "…";

  const context = currentStoryboard.map((f, i) => `Кадр ${i+1}: ${f}`).join("\n");

  const prompt = `Ты — раскадровщик комикса "CATON".
Идея: ${currentIdea}.
Товар: ${currentData.product}.

Вот текущая раскадровка:
${context}

Придумай ПОЛНОСТЬЮ НОВЫЙ вариант кадра ${index + 1}.
- НЕ перефразируй старый кадр. Нужно новое действие или новый поворот события.
- Кадр должен по-прежнему соединять предыдущий и следующий кадры (если они есть).
- Пиши только то, что видно в кадре. Максимум 7 слов.

Выдай только новый текст кадра, без пояснений и без слов "Кадр ${index + 1}:".`;

  try {
    const res = await fetch(CONFIG.API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CONFIG.API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: CONFIG.MODEL,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    let newFrame = data.choices?.[0]?.message?.content?.trim();

    if (newFrame) {
      currentStoryboard[index] = newFrame;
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
  approveStoryboardBtn.style.display = 'none';
});

generateComicBtn.addEventListener('click', async () => {
  if (!currentStoryboard.length) return;

  generateComicBtn.disabled = true;
  generateComicBtn.textContent = "Рисую комикс...";
  comicResult.innerHTML = "";

  // Формируем сюжет: просто строки действий, без нумерации.
  // Порядок строк = порядок чтения (слева-направо, сверху-вниз).
  const framesText = currentStoryboard.join("\n");

  const imagePrompt = `Create a comic page in high-quality 3D Pixar style.

  LAYOUT & COMPOSITION (MUST FOLLOW):
  - 4 asymmetric panels of different sizes and shapes. No grid, no equal squares.
  - Invent a FRESH composition for this generation: vary panel sizes, shapes, positions, reading order and which panel is dominant. Never default to the same layout twice.
  - One dominant panel (the largest) for the most dramatic/emotional moment of the story.
  - Clean, thin black borders for each panel. Slightly rounded corners are allowed.
  - Elements (cat's tail, paws, objects) can extend beyond the panel borders for dynamic effect.

  STORY & CONTENT:
  - The story unfolds chronologically across the 4 panels.
  - Character: The ginger cat CATON (from reference), wearing glasses and a hoodie. Consistent design across all panels.
  - Product: ${currentData.product} (from reference). Integrate it naturally into the action.
  - Background: American suburban street in autumn/winter. Include the pink neon "CATON" sign in the background of 1-2 panels as part of the environment (not a sticker).

  STORY DETAILS:
  ${framesText}

  VISUAL STYLE:
  - Pixar 3D animation style, cinematic lighting, soft shadows, depth of field.
  - Atmospheric particles (falling leaves, steam, dust) to connect the panels visually.
  - High detail, 8k quality, sharp focus on the cat's face and key actions.

  STRICT NEGATIVE INSTRUCTIONS (CRITICAL):
  - NO TEXT of any kind on the image: no numbers, no captions, no speech bubbles, no labels, no watermarks.
  - No extra characters or people.
  - No blurry faces or distorted limbs.
  - No grid layout or uniform panel sizes.`;

  const refs = ["https://sketlaver.github.io/caton-blog-wizard/cat_ref.jpg"];
  if (currentData.productImageBase64) {
    refs.push(currentData.productImageBase64);
  }

  try {
    const res = await fetch('https://api.zveno.ai/v1/images/generations', {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CONFIG.API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "bytedance-seed/seedream-5-0-lite",
        prompt: imagePrompt,
        input_references: refs,
        n: 1
      })
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);

    const data = await res.json();
    const item = data.data && data.data[0];
    const imageUrl = item?.url || item?.b64_json;

    if (imageUrl) {
      const src = imageUrl.startsWith('http') ? imageUrl : `data:image/png;base64,${imageUrl}`;
      comicResult.innerHTML = `<p>Готово! Это страница комикса на английском промте.</p><img src="${src}" style="max-width: 100%; border-radius: 8px; margin-top: 12px;">`;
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
