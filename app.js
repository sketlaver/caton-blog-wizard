let productsData = null;
let currentData = { rubric: '', product: '', article: '', link: '', adlink: '' };

// --- ЗАГРУЗКА ДАННЫХ ---
async function loadProducts() {
  try {
    const res = await fetch('products.json');
    if (!res.ok) throw new Error('Ошибка загрузки JSON');
    productsData = await res.json();
  } catch (e) {
    console.error('Не удалось загрузить products.json', e);
  }
}
loadProducts();

// --- ЭЛЕМЕНТЫ ШАГА 1 ---
const rubricSelect = document.getElementById('rubric');
const hintText = document.getElementById('hint-text');
const productInput = document.getElementById('product');
const articleInput = document.getElementById('article');
const linkInput = document.getElementById('link');
const adlinkInput = document.getElementById('adlink');
const nextBtn = document.getElementById('nextBtn');

// Обновление подсказок при выборе рубрики
rubricSelect.addEventListener('change', () => {
  const month = new Date().getMonth() + 1; // 1-12
  const rubric = rubricSelect.value;
  
  if (productsData && productsData[month] && productsData[month][rubric]) {
    const items = productsData[month][rubric];
    // Если это массив, объединяем, если строка - просто выводим
    if (Array.isArray(items)) {
      hintText.innerHTML = items.map(i => `• ${i}`).join('<br>');
    } else {
      hintText.innerHTML = items;
    }
  } else {
    hintText.textContent = "Для этого месяца список еще не добавлен. Ищи по своему вкусу!";
  }
});

// Проверка заполнения всех полей для активации кнопки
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
  step1.style.display = 'none';
  step2.style.display = 'block';
});

backBtn.addEventListener('click', () => {
  step2.style.display = 'none';
  step1.style.display = 'block';
});

// --- ЛОГИКА ИДЕЙ (без изменений) ---
const genBtn = document.getElementById('genBtn');
const refreshBtn = document.getElementById('refreshBtn');
const statusEl = document.getElementById('status');
const errorEl = document.getElementById('error');
const ideasEl = document.getElementById('ideas');
const customIdeaInput = document.getElementById('customIdea');

const SHORT_BIBLE = `
Ты — сценарист блога "CATON". 
Персонаж: рыжий кот в очках, 3D Pixar, серьёзный, с достоинством.
Стиль: сухой, драматичный, с тонкой самоиронией. Без клоунады.
Мир: обычные бытовые предметы ведут себя как АРТЕФАКТЫ (магия), а не как сломанная техника.

ЗАПРЕЩЕНО:
- Писать про физические поломки (плавится, дымится, замыкает, кипит, ломается).
- Использовать абстракции и философию (судьба, предчувствие, ожидания, память).
- Оставлять кота в стороне от сюжета.

РАЗРЕШЕНО И НУЖНО:
- Абсурдная магия и гипербола (гирлянда заменяет солнце, плед создаёт портал, лампа будит соседей в другом городе).
- Конкретные визуальные сцены (кот в шапке, кот и ураган).
- Бытовая вещь с ненормальной силой.
`;

async function fetchIdeas() {
  errorEl.textContent = "";
  statusEl.textContent = "Генерирую идеи…";
  genBtn.disabled = true;
  refreshBtn.disabled = true;

  const prompt = `${SHORT_BIBLE}
Рубрика: ${currentData.rubric}.
Товар: ${currentData.product}.

Твоя задача: придумать 5 коротких идей для поста.
Каждая идея — не более 3–6 слов. Это должна быть КОНКРЕТНАЯ ВИЗУАЛЬНАЯ СЦЕНА с абсурдным преувеличением.

Проверь каждую идею по чек-листу:
1. Это выглядит смешно и абсурдно (а не как поломка)?
2. Товар здесь как магический артефакт?
3. Кот — главный герой этой сцены?

Формат ответа: строго список, каждая идея с новой строки, без нумерации, без кавычек, без тире.

Примеры ХОРОШИХ идей:
Гирлянда заменяет солнце
Кот и портал из пледа
Термос хранит чай с прошлой зимы
Лампа пугает луну
Шапка делает кота невидимым для соседей

Примеры ПЛОХИХ идей (физика, техника, скука):
Гирлянда плавит снеговика
Розетка плавит вилку
Кот в сварочной маске
Счётчик дымится

Выдай только список из 5 ХОРОШИХ идей.
`;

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
  if (!ideas.length) return ideasEl.innerHTML = "<p>Пусто. Попробуй обновить.</p>";
  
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
