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

// Проверка полей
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

async function fetchIdeas() {
  errorEl.textContent = "";
  statusEl.textContent = "Генерирую идеи…";
  genBtn.disabled = true;
  refreshBtn.disabled = true;

  // Берем промпт для текущей рубрики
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
    radio.addEventListener("change", () => customIdeaInput.value = "");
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
});
