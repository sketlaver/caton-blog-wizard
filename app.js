let productsData = null;
let promptsData = null;
let currentData = { rubric: '', product: '', article: '', link: '', adlink: '' };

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
const articleInput = document.getElementById('article');
const linkInput = document.getElementById('link');
const adlinkInput = document.getElementById('adlink');
const nextBtn = document.getElementById('nextBtn');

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

function checkForm() {
  const isFilled = productInput.value.trim() && articleInput.value.trim() && linkInput.value.trim() && adlinkInput.value.trim();
  nextBtn.disabled = !isFilled;
}

[productInput, articleInput, linkInput, adlinkInput].forEach(el => {
  el.addEventListener('input', checkForm);
});

// --- ПЕРЕХОД К ШАГУ 2 ---
const step1 = document.getElementById('step-1');
const step2 = document.getElementById('step-2');
const displayProduct = document.getElementById('displayProduct');
const displayRubric = document.getElementById('displayRubric');
const backBtn = document.getElementById('backBtn');

nextBtn.addEventListener('click', () => {
  currentData = {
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

// --- ЛОГИКА ИДЕЙ ---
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
  toStoryboardBtn.disabled = true;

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
    refreshBtn.disabled = false;
  } catch (e) {
    errorEl.textContent = "Ошибка: " + e.message;
    statusEl.textContent = "";
  } finally {
    genBtn.disabled = false;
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
customIdeaInput.addEventListener("input", (e) => {
  document.querySelectorAll('input[name="idea"]').forEach(r => r.checked = false);
  toStoryboardBtn.disabled = e.target.value.trim() === '';
  currentIdea = e.target.value.trim();
});

// --- ЛОГИКА ШАГА 3 (Раскадровка) ---
const displayIdea = document.getElementById('displayIdea');
const sbDisplayProduct = document.getElementById('sbDisplayProduct');
const sbDisplayRubric = document.getElementById('sbDisplayRubric');
const step3 = document.getElementById('step-3');
const genStoryboardBtn = document.getElementById('genStoryboardBtn');
const approveStoryboardBtn = document.getElementById('approveStoryboardBtn');
const backToIdeasBtn = document.getElementById('backToIdeasBtn');
const storyboardEl = document.getElementById('storyboard');
const storyboardStatus = document.getElementById('storyboard-status');
const storyboardError = document.getElementById('storyboard-error');

let currentStoryboard = [];

async function generateStoryboard() {
  storyboardError.textContent = "";
  storyboardStatus.textContent = "Генерирую раскадровку…";
  genStoryboardBtn.disabled = true;
  approveStoryboardBtn.style.display = 'none';
  storyboardEl.innerHTML = "";

  const prompt = `Ты — сценарист комикса "CATON". 
Персонаж: рыжий кот в очках, 3D Pixar, серьёзный.
Идея: ${currentIdea}.
Товар: ${currentData.product}.
Рубрика: ${currentData.rubric}.

Твоя задача: разбить эту идею на 4 кадра для комикса (сетка 2x2).
Каждый кадр — это КОРОТКОЕ (до 15 слов) описание визуальной сцены. 

ВАЖНО: 
- Пиши только то, что можно нарисовать в одном кадре. 
- Никаких сложных полетов, городов, толп людей или технических деталей (патронов, розеток). 
- Только кот, товар и простой фон (комната, стол, окно, улица).
- 1-й кадр: Завязка (что кот делает).
- 2-й кадр: Проблема или появление товара.
- 3-й кадр: Абсурдная кульминация.
- 4-й кадр: Финал (кот сохраняет лицо, поправляет очки).
Не пиши текст поста, только раскадровку.

Формат ответа: строго 4 пункта, каждый с новой строки. Начинай каждый кадр со слов "Кадр 1:", "Кадр 2:" и т.д.`;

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
    
    currentStoryboard = text.split("\n")
      .map(s => s.replace(/^Кадр \d+:\s*/i, '').trim())
      .filter(Boolean)
      .slice(0, 4);

    renderStoryboard();
    storyboardStatus.textContent = "Готово. Проверь 4 кадра.";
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
    refreshBtn.onclick = () => refreshFrame(index, refreshBtn);
    
    card.appendChild(content);
    card.appendChild(refreshBtn);
    storyboardEl.appendChild(card);
  });
}

async function refreshFrame(index, btn) {
  btn.disabled = true;
  btn.textContent = "…";
  
  const context = currentStoryboard.map((f, i) => `Кадр ${i+1}: ${f}`).join("\n");
  
  const prompt = `Ты — сценарист комикса "CATON". 
Идея: ${currentIdea}.
Товар: ${currentData.product}.

Вот текущая раскадровка:
${context}

Перепиши ТОЛЬКО кадр ${index + 1}. Сделай его проще, визуальнее и короче (МАКСИМУМ 15 СЛОВ). Не меняй остальные кадры.
Выдай только новый текст для кадра ${index + 1}, без слов "Кадр ${index + 1}:".`;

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
    const newFrame = data.choices?.[0]?.message?.content?.trim();
    
    if (newFrame) {
      currentStoryboard[index] = newFrame;
      renderStoryboard();
    }
  } catch (e) {
    alert("Ошибка обновления кадра: " + e.message);
    btn.disabled = false;
    btn.textContent = "Обновить";
  }
}

genStoryboardBtn.addEventListener("click", generateStoryboard);

toStoryboardBtn.addEventListener('click', () => {
  if (!currentIdea) return;
  
  // Заполняем шапку Шага 3
  sbDisplayProduct.textContent = currentData.product;
  sbDisplayRubric.textContent = currentData.rubric;
  displayIdea.textContent = currentIdea;
  
  step2.style.display = 'none';
  step3.style.display = 'block';
  generateStoryboard(); // Автозапуск
});

backToIdeasBtn.addEventListener('click', () => {
  step3.style.display = 'none';
  step2.style.display = 'block';
});
