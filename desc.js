// CATON · Визард описаний мест (отдельная страница, posts.js не задействован)
// CONFIG уже объявлен в config.js (WORKER_URL, MODEL) — только используем его.

// ---------- Константы ----------
const REPO = "sketlaver/caton-blog-wizard";
const BRANCH = "main";
const INBOX_PATH = "places/inbox";
const RAW_BASE = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/";
const API_BASE = "https://api.github.com/repos/" + REPO + "/contents/";
const PROGRESS_KEY = "caton_desc_results_v1";

// Маппинг русских подпапок inbox → путь в репо (пустой path = корень places/)
const FOLDER_MAP = {
  "дом": { path: "places", ru: "Дом" },
  "горы и лес": { path: "places/mountains", ru: "Горы и лес" },
  "парк": { path: "places/park", ru: "Парк" },
  "город": { path: "places/city", ru: "Город" }
};

const PROMPT_PLACE = [
  "Тебе даётся фотография места для визарда комикса CATON.",
  "",
  "Напиши всё, что ты видишь: какие объекты есть, как выглядит место.",
  "",
  "Это декорации. Место — пустая сцена, где потом будет жить кот. Перечисли предметы, строения и рельеф — каждый предмет отдельной строкой, с материалом и цветом.",
  "",
  "Правила:",
  "— Не упоминай время суток и время года. За окном — просто дерево, а не «зелёная крона»: сезон определяется сценой, не описанием.",
  "— Описывай только то, что реально видно на фото. Не добавляй предметы, которых нет.",
  "— Никаких котов, людей, животных и надписей — место хранится пустым.",
  "— Структура описания: сначала общий вид (стиль, поверхность, свет), потом по зонам — левая часть, центр, правая часть, фон, передний план.",
  "",
  "Формат ответа (строго):",
  "ИМЯ: <суть места одно-два английских слова через подчёркивание; только латиница, цифры и подчёркивание, без пробелов>. Если ниже указан обязательный префикс — имя начинается с него: <префикс><суть>.",
  "ПАПКА: <английский перевод названия папки из заголовка ниже, латиницей через подчёркивание — ТОЛЬКО если название папки не входит в список известных: Дом, Горы и лес, Парк, Город>",
  "<описание места по правилам выше>",
  "",
  "Занятые имена (не повторяй): {usedNames}"
].join("\n");

// ---------- Состояние ----------
let files = [];        // {folder (рус), name, rawUrl, key, status, placeName, groupPath, desc, error}
let running = false;
// перевод русских нестандартных подпапок запоминается один раз на папку
let savedFolderProposals = {};

// ---------- DOM ----------
const el = id => document.getElementById(id);
const statusBox = el("status");
const bar = el("bar"), barFill = el("barFill");
const logBox = el("log");

function showStatus(text) {
  statusBox.textContent = text;
  statusBox.style.display = text ? "block" : "none";
}
function logLine(text, cls) {
  logBox.style.display = "block";
  const d = document.createElement("div");
  d.textContent = text;
  if (cls) d.className = cls;
  logBox.appendChild(d);
  logBox.scrollTop = logBox.scrollHeight;
}

// ---------- Загрузка прогресса ----------
function loadResults() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || "[]"); }
  catch (e) { return []; }
}
function saveResults(list) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(list)); } catch (e) { /* хранилище недоступно — работаем без сохранения */ }
}
let results = loadResults(); // массив {key, folder, name, placeName, groupPath, desc}

function resultByKey(key) {
  return results.find(r => r.key === key) || null;
}

// ---------- GitHub API ----------
async function ghJson(url) {
  const res = await fetch(url, { headers: { "Accept": "application/vnd.github+json" } });
  if (!res.ok) throw new Error("GitHub HTTP " + res.status);
  return res.json();
}

async function listInbox() {
  const entries = await ghJson(API_BASE + INBOX_PATH);
  const out = [];
  for (const e of entries) {
    if (e.type === "file") {
      if (/\.(jpe?g|png)$/i.test(e.name)) out.push({ folder: "", name: e.name, outside: true });
      continue;
    }
    if (e.type !== "dir") continue;
    const sub = await ghJson(API_BASE + INBOX_PATH + "/" + encodeURIComponent(e.name));
    for (const f of sub) {
      if (f.type === "file" && /\.(jpe?g|png)$/i.test(f.name)) out.push({ folder: e.name, name: f.name });
    }
  }
  return out;
}

function rawUrl(folder, name) {
  const enc = s => encodeURIComponent(s).replace(/%2C/g, ",");
  const parts = [];
  if (folder) parts.push(enc(folder));
  parts.push(enc(name));
  return RAW_BASE + INBOX_PATH + "/" + parts.join("/");
}

function mapFolder(folder) {
  const key = (folder || "").trim().toLowerCase();
  if (FOLDER_MAP[key]) return FOLDER_MAP[key];
  // латинская подпапка = группа сразу: имя папки — путь без вопросов
  if (/^[a-z0-9_]+$/.test(key)) return { path: "places/" + key, ru: key };
  return null;
}

// общий корень имени и группы >= 4 букв: префикс не размножать (mountain_meadow при группе mountains — оставить)
function hasCommonRoot(name, groupEng) {
  const n = 4;
  return name.slice(0, n) === groupEng.slice(0, n);
}
function ensurePrefix(name, groupEng) {
  if (!name) return name;
  if (name.startsWith(groupEng + "_") || hasCommonRoot(name, groupEng)) return name;
  return groupEng + "_" + name;
}
function groupEnglishName(groupPath) {
  return groupPath === "places" ? "house" : groupPath.split("/").pop();
}

// ---------- Сжатие фото ----------
async function compressedDataUrl(url, maxSide) {
  const max = maxSide || 1280;
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

// ---------- Прокси ----------
async function zvenoFetch(endpoint, body) {
  const res = await fetch(CONFIG.WORKER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ zvenoEndpoint: endpoint, body })
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${t.slice(0, 200)}`);
  }
  return res.json();
}

// ---------- Разбор ответа дипсика ----------
function slugifyName(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9_]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function parseResult(text) {
  const t = String(text || "");
  const m = t.match(/ИМЯ\s*:?\s*([^\n]+)/);
  if (!m) return null;
  const placeName = slugifyName(m[1]);
  const pm = t.match(/ПАПКА\s*:?\s*([a-z_]+)/i);
  let desc = t.slice(m.index + m[0].length);
  if (pm) {
    const idx = desc.indexOf(pm[0]);
    if (idx >= 0) desc = desc.slice(0, idx) + desc.slice(idx + pm[0].length);
  }
  desc = desc.replace(/^\s*(?:---+|\*\*?)+\s*/g, "").trim();
  return { placeName, folderProposal: pm ? pm[1].toLowerCase() : null, desc };
}

// ---------- Основной проход ----------
function updateProgress(done, total) {
  bar.style.display = "block";
  barFill.style.width = total ? Math.round(done / total * 100) + "%" : "0%";
}

async function runAll() {
  if (running) return;
  running = true;
  el("btnRun").disabled = true;
  el("btnZip").disabled = true;
  el("btnCheck").disabled = true;
  logBox.innerHTML = "";

  const pending = files.filter(f => f.status !== "done");
  const total = files.length;
  let done = total - pending.length;

  for (const f of pending) {
    if (f.outside) {
      f.status = "skipped";
      logLine("→ " + f.name + " — файл лежит прямо в inbox без подпапки. Перенеси его в подпапку группы (Дом, Горы и лес, Парк, Город).", "skip");
      done++;
      updateProgress(done, total);
      showStatus(done + "/" + total + " · пропущен " + f.name);
      continue;
    }
    showStatus(done + "/" + total + " · описываю: " + f.folder + "/" + f.name);
    try {
      const known = mapFolder(f.folder);
      const knownGroupEng = known ? groupEnglishName(known.path) : null;
      const usedNames = results.map(r => r.placeName);
      let prompt = PROMPT_PLACE.replace("{usedNames}", usedNames.length ? usedNames.join(", ") : "— пока нет —");
      prompt += "\n\nПапка места: " + f.folder;
      if (knownGroupEng) prompt += "\nОбязательный префикс имени: " + knownGroupEng + "_";
      const dataUrl = await compressedDataUrl(rawUrl(f.folder, f.name));
      const data = await zvenoFetch("text", {
        model: CONFIG.MODEL,
        messages: [{ role: "user", content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUrl } }
        ]}]
      });
      const content = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
      const parsed = parseResult(content);
      if (!parsed || !parsed.placeName || !parsed.desc) throw new Error("модель вернула ответ без ИМЯ или описания");
      let groupPath = mapFolder(f.folder);
      let groupRu = f.folder;
      if (!groupPath) {
        // нестандартная русская папка: первый перевод запоминается на всю папку
        const proposal = savedFolderProposals[f.folder] || parsed.folderProposal;
        if (!proposal) throw new Error("неизвестная подпапка «" + f.folder + "» и модель не предложила имя группы");
        savedFolderProposals[f.folder] = proposal;
        groupPath = { path: "places/" + proposal, ru: proposal };
        groupRu = proposal;
      }
      const groupEng = groupEnglishName(groupPath.path);
      const placeName = ensurePrefix(parsed.placeName, groupEng);
      const dup = results.find(r => r.placeName === placeName);
      if (dup) throw new Error("дубль имени " + placeName + " (уже занят файлом " + dup.name + ")");
      const record = {
        key: f.folder + "/" + f.name,
        folder: f.folder,
        name: f.name,
        placeName: placeName,
        groupPath: groupPath.path,
        groupRu: groupRu,
        desc: parsed.desc
      };
      results.push(record);
      saveResults(results);
      f.status = "done";
      f.placeName = placeName;
      f.groupPath = groupPath.path;
      f.groupRu = groupRu;
      f.desc = parsed.desc;
      logLine("✓ " + placeName + " — " + groupRu + " (" + f.folder + "/" + f.name + ")", "ok");
    } catch (e) {
      f.status = "error";
      f.error = String(e.message || e);
      logLine("✗ " + f.folder + "/" + f.name + " — ошибка: " + f.error, "err");
    }
    done++;
    updateProgress(done, total);
    await new Promise(r => setTimeout(r, 500));
  }

  showStatus("Готово: " + results.length + " из " + total + ". " + (results.length ? "Можно скачивать архив." : "Ни одного описания не удалось получить — попробуй ещё раз."));
  el("btnZip").disabled = !results.length;
  el("btnRun").disabled = false;
  el("btnCheck").disabled = false;
  running = false;
}

// ---------- Архив ----------
async function buildZip() {
  if (!results.length || !(window.JSZip)) return;
  const JSZipLib = window.JSZip;
  el("btnZip").disabled = true;
  showStatus("Собираю архив…");
  try {
    const zip = new JSZipLib();
    for (const r of results) {
      const src = rawUrl(r.folder, r.name);
      const buf = await (await fetch(src)).arrayBuffer();
      const ext = /\.(png)$/i.test(r.name) ? ".png" : ".jpeg";
      zip.file(r.groupPath + "/" + r.placeName + ext, buf);
      zip.file(r.groupPath + "/" + r.placeName + ".txt", r.desc);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "caton_places_ready.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    showStatus("Архив скачан. Заливай содержимое в корень репозитория, потом почисти inbox и скажи «обнови индекс мест».");
  } catch (e) {
    showStatus("Архив не собрался: " + (e.message || e));
  }
  el("btnZip").disabled = false;
}

// ---------- Проверка папки ----------
async function checkInbox() {
  el("btnCheck").disabled = true;
  showStatus("Читаю places/inbox…");
  try {
    const list = await listInbox();
    // переводы папок вшиты в сохранённые результаты — при новой проверке начинаем заново
    savedFolderProposals = {};
    // сопоставление с уже сохранённым прогрессом
    files = list.map(f => {
      const key = f.folder + "/" + f.name;
      const done = resultByKey(key);
      return {
        folder: f.folder,
        name: f.name,
        outside: !!f.outside,
        key,
        status: done ? "done" : "pending",
        placeName: done ? done.placeName : null,
        groupPath: done ? done.groupPath : null,
        groupRu: done ? done.groupRu : null,
        desc: done ? done.desc : null
      };
    });
    const total = files.length;
    if (!total) {
      showStatus("Папка places/inbox пуста или отсутствует. Залей фото в подпапки (Горы и лес, Парк, Дом, Город) и нажми «Проверить папку».");
      el("btnRun").disabled = true;
    } else {
      const doneCount = files.filter(f => f.status === "done").length;
      updateProgress(doneCount, total);
      showStatus(total + " файлов найдено" + (doneCount ? ", из них " + doneCount + " уже описано (продолжим с места остановки)" : "") + ". Жми «Запустить описание файлов».");
      el("btnRun").disabled = running;
      el("btnZip").disabled = !results.length;
      logBox.innerHTML = "";
      files.forEach(f => logLine(f.folder ? f.folder + "/" + f.name : f.name, ""));
    }
  } catch (e) {
    showStatus("Не удалось прочитать inbox: " + (e.message || e) + ". Проверь, что папка places/inbox существует в репозитории.");
  }
  el("btnCheck").disabled = false;
}

// ---------- Кнопки ----------
el("btnCheck").addEventListener("click", checkInbox);
el("btnRun").addEventListener("click", runAll);
el("btnZip").addEventListener("click", buildZip);
el("btnReset").addEventListener("click", () => {
  if (running) return;
  if (!confirm("Удалить сохранённый прогресс описаний? Сами файлы на GitHub не пострадают.")) return;
  results = [];
  saveResults(results);
  files = [];
  savedFolderProposals = {};
  logBox.innerHTML = "";
  logBox.style.display = "none";
  bar.style.display = "none";
  el("btnRun").disabled = true;
  el("btnZip").disabled = true;
  showStatus("Прогресс сброшен. Проверь папку заново.");
});

// автозагрузка прогресса при открытии
if (results.length) {
  showStatus("В памяти сохранено описаний: " + results.length + ". Нажми «Проверить папку», чтобы продолжить.");
  el("btnZip").disabled = false;
}
