"use strict";

const JSON_PATH = "./items.json";

const PROGRESS_KEY = "itemsdle_progress_v3";
const STATS_KEY = "itemsdle_stats_v3";
const LANG_KEY = "itemsdle_lang_v1";

const input = document.getElementById("itemInput");
const suggestions = document.getElementById("suggestions");
const sendBtn = document.getElementById("sendBtn");
const board = document.getElementById("board");
const guessesEl = document.getElementById("guesses");
const guessHeader = document.getElementById("guessHeader");
const messageEl = document.getElementById("message");
const streakNumber = document.getElementById("streakNumber");

const helpBtn = document.getElementById("helpBtn");
const statsBtn = document.getElementById("statsBtn");
const streakBtn = document.getElementById("streakBtn");
const langBtn = document.getElementById("langBtn");
const logoImg = document.getElementById("logoImg");
const fallbackLogo = document.getElementById("fallbackLogo");

const modalBackdrop = document.getElementById("modalBackdrop");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");
const modalClose = document.getElementById("modalClose");

let lang = localStorage.getItem(LANG_KEY) || "ru";
let items = [];
let answer = null;
let guessed = new Set();
let selectedSuggestionIndex = -1;
let currentSuggestions = [];
let alreadyWonToday = false;
let modalTrigger = null;

const columns = {
  ru: ["ПРЕДМЕТ", "ЦЕНА", "ТИП", "ТЕГИ", "ДАЛЬНОСТЬ", "КУЛДАУН", "МАНА", "КАЧЕСТВО"],
  en: ["ITEM", "COST", "TYPE", "TAGS", "RANGE", "COOLDOWN", "MANA", "QUALITY"]
};

const text = {
  ru: {
    title: "УГАДАЙ СЕГОДНЯШНИЙ<br>ПРЕДМЕТ ИЗ DOTA 2!",
    subtitle: "ВВЕДИТЕ ЛЮБОЙ ПРЕДМЕТ,<br>ЧТОБЫ НАЧАТЬ.",
    placeholder: "Введите имя предмета...",
    noItem: "Такого предмета нет в списке.",
    duplicate: "Ты уже вводил этот предмет.",
    correct: "Верно. Сегодняшний предмет — ",
    wrong: "Нет, пробуй дальше.",
    loadError: "Не смог загрузить items.json. Открой через локальный сервер или GitHub Pages.",
    stats: "Статистика",
    help: "Как играть",
    streak: "Текущий винстрик: ",
    played: "Игр",
    wins: "Побед",
    winrate: "Винрейт",
    currentStreak: "Винстрик",
    maxStreak: "Макс. серия",
    guesses: "Попыток всего",
    resetStats: "Сбросить статистику",
    resetDone: "Статистика сброшена."
  },
  en: {
    title: "GUESS TODAY'S<br>DOTA 2 ITEM!",
    subtitle: "TYPE ANY ITEM<br>TO START.",
    placeholder: "Type item name...",
    noItem: "Item not found.",
    duplicate: "You already guessed this item.",
    correct: "Correct. Today's item is ",
    wrong: "No, try again.",
    loadError: "Could not load items.json. Open it via local server or GitHub Pages.",
    stats: "Statistics",
    help: "How to play",
    streak: "Current streak: ",
    played: "Played",
    wins: "Wins",
    winrate: "Winrate",
    currentStreak: "Streak",
    maxStreak: "Max streak",
    guesses: "Total guesses",
    resetStats: "Reset stats",
    resetDone: "Stats reset."
  }
};

function todayId(offsetDays = 0) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function seedFromDate(dateString) {
  return Number(dateString.replaceAll("-", ""));
}

function seededIndex(seed, length) {
  const x = Math.sin(seed) * 10000;
  return Math.abs(Math.floor((x - Math.floor(x)) * length)) % length;
}

function normalizeItem(raw, key) {
  const image = raw.image || raw.img || raw.icon || "";

  return {
    key: raw.key || key,
    name: raw.name || key,
    image: fixImagePath(image),
    cost: raw.ItemCost ?? raw.cost ?? "",
    behavior: raw.AbilityBehavior ?? raw.behavior ?? "",
    quality: raw.ItemQuality ?? raw.quality ?? "",
    cooldown: raw.AbilityCooldown ?? raw.cooldown ?? "",
    mana: raw.AbilityManaCost ?? raw.mana ?? "",
    range: raw.AbilityCastRange ?? raw.range ?? "",
    tags: raw.ItemShopTags ?? raw.tags ?? ""
  };
}

function fixImagePath(path) {
  if (!path) return "";
  path = String(path).replace(/\\/g, "/");

  if (path.startsWith("http")) return path;
  if (path.startsWith("./")) return path;
  if (path.startsWith("/")) return "." + path;

  return "./" + path;
}

function loadProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    if (data.date !== todayId()) return null;
    return data;
  } catch {
    return null;
  }
}

function saveProgress() {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({
    date: todayId(),
    guesses: [...guessed],
    won: alreadyWonToday
  }));
}

function defaultStats() {
  return {
    played: 0,
    wins: 0,
    currentStreak: 0,
    maxStreak: 0,
    totalGuesses: 0,
    lastWinDate: null,
    countedToday: false,
    countedDate: null
  };
}

function loadStats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
    const stats = { ...defaultStats(), ...saved };

    if (stats.countedDate !== todayId()) {
      stats.countedToday = false;
    }

    return stats;
  } catch {
    return defaultStats();
  }
}

function saveStats(stats) {
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  renderStreak();
}

function renderStreak() {
  const stats = loadStats();
  streakNumber.textContent = String(stats.currentStreak || 0);
}

function countWinResult() {
  const stats = loadStats();

  if (stats.countedToday && stats.countedDate === todayId()) return;

  stats.played += 1;
  stats.wins += 1;
  stats.totalGuesses += guessed.size;
  stats.countedToday = true;
  stats.countedDate = todayId();

  const yesterday = todayId(-1);

  if (stats.lastWinDate === yesterday) {
    stats.currentStreak += 1;
  } else if (stats.lastWinDate === todayId()) {
    stats.currentStreak = Math.max(1, stats.currentStreak);
  } else {
    stats.currentStreak = 1;
  }

  stats.lastWinDate = todayId();
  stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);

  saveStats(stats);
}

function applyLang() {
  document.documentElement.lang = lang;
  langBtn.textContent = lang.toUpperCase();

  document.querySelector("[data-i18n='title']").innerHTML = text[lang].title;
  document.querySelector("[data-i18n='subtitle']").innerHTML = text[lang].subtitle;

  input.placeholder = text[lang].placeholder;
  localStorage.setItem(LANG_KEY, lang);

  renderHeader();
}

function renderHeader() {
  guessHeader.innerHTML = columns[lang]
    .map(name => `<div class="guess-head-cell">${escapeHtml(name)}</div>`)
    .join("");
}

async function init() {
  applyLang();
  renderStreak();

  const res = await fetch(JSON_PATH);
  if (!res.ok) throw new Error("items.json not found");

  const json = await res.json();

  items = Object.entries(json)
    .map(([key, value]) => normalizeItem(value, key))
    .filter(item => item.name && item.key);

  items.sort((a, b) => a.name.localeCompare(b.name));

  if (!items.length) {
    throw new Error("items.json is empty");
  }

  answer = items[seededIndex(seedFromDate(todayId()), items.length)];

  const progress = loadProgress();
  if (progress) {
    guessed = new Set(progress.guesses || []);
    alreadyWonToday = Boolean(progress.won);

    rerenderGuesses();

    if (alreadyWonToday) {
      setMessage(`${text[lang].correct}${answer.name}.`, "win");
      lockWin();
    }
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[s]));
}

function showSuggestions() {
  const q = input.value.trim().toLowerCase();
  suggestions.innerHTML = "";
  selectedSuggestionIndex = -1;
  currentSuggestions = [];

  if (!q) {
    suggestions.classList.remove("visible");
    return;
  }

  currentSuggestions = items
    .filter(item => item.name.toLowerCase().includes(q))
    .slice(0, 9);

  if (!currentSuggestions.length) {
    suggestions.classList.remove("visible");
    return;
  }

    currentSuggestions.forEach((item, index) => {
      const el = document.createElement("div");
      el.className = "suggestion";
      el.setAttribute("role", "option");
    el.dataset.index = index;
    el.innerHTML = `
      <img src="${item.image}" alt="">
      <span>${escapeHtml(item.name)}</span>
    `;
    el.onclick = () => {
      input.value = item.name;
      suggestions.classList.remove("visible");
      input.focus();
    };
    suggestions.appendChild(el);
  });

  suggestions.classList.add("visible");
}

function updateSuggestionSelection() {
  const nodes = [...suggestions.querySelectorAll(".suggestion")];

  nodes.forEach((node, index) => {
    node.classList.toggle("active", index === selectedSuggestionIndex);
  });

  if (selectedSuggestionIndex >= 0 && currentSuggestions[selectedSuggestionIndex]) {
    input.value = currentSuggestions[selectedSuggestionIndex].name;
  }
}

function submitGuess() {
  const q = input.value.trim().toLowerCase();

  if (!q || !answer) return;

  const item = items.find(i => i.name.toLowerCase() === q);

  if (!item) {
    setMessage(text[lang].noItem, "lose");
    return;
  }

  if (guessed.has(item.key)) {
    setMessage(text[lang].duplicate, "lose");
    return;
  }

  guessed.add(item.key);
  renderGuess(item);
  board.classList.add("visible");

  input.value = "";
  suggestions.classList.remove("visible");
  selectedSuggestionIndex = -1;
  currentSuggestions = [];

  if (item.key === answer.key) {
    alreadyWonToday = true;
    setMessage(`${text[lang].correct}${answer.name}.`, "win");
    saveProgress();
    countWinResult();
    lockWin();
  } else {
    setMessage(text[lang].wrong, "");
    saveProgress();
  }
}

function lockWin() {
  input.disabled = true;
  sendBtn.disabled = true;
  suggestions.classList.remove("visible");
}

function setMessage(message, type) {
  messageEl.textContent = message;
  messageEl.className = `message ${type || ""}`;
}

function compareText(a, b) {
  a = cleanValue(a);
  b = cleanValue(b);

  if (!a && !b) return "ok";
  if (!a || !b) return "bad";

  if (a.toLowerCase() === b.toLowerCase()) return "ok";

  const left = a.toLowerCase();
  const right = b.toLowerCase();

  if (left.includes(right) || right.includes(left)) return "near";

  return "bad";
}

function compareNumber(a, b) {
  a = firstNumber(a);
  b = firstNumber(b);

  if (a === null && b === null) return "ok";
  if (a === null || b === null) return "bad";
  if (a === b) return "ok";

  const diff = Math.abs(a - b);

  if (diff <= 500 && Math.max(a, b) >= 1000) return "near";
  if (diff <= 10 && Math.max(a, b) < 1000) return "near";

  return "bad";
}

function tagsOverlap(a, b) {
  const aa = String(a || "").split(";").map(x => x.trim()).filter(Boolean);
  const bb = String(b || "").split(";").map(x => x.trim()).filter(Boolean);

  if (!aa.length && !bb.length) return "ok";
  if (!aa.length || !bb.length) return "bad";

  const overlap = aa.filter(x => bb.includes(x));

  if (overlap.length === aa.length && aa.length === bb.length) return "ok";
  if (overlap.length) return "near";

  return "bad";
}

function renderGuess(item) {
  const row = document.createElement("div");
  row.className = "guess-row";

  row.append(
    square(`<img src="${item.image}" alt="${escapeHtml(item.name)}">`, "square-img"),
    square(numWithArrow(item.cost, answer.cost), compareNumber(item.cost, answer.cost)),
    square(typeLabel(item.behavior), compareText(typeLabel(item.behavior), typeLabel(answer.behavior))),
    square(tagsLabel(item.tags), tagsOverlap(item.tags, answer.tags)),
    square(numWithArrow(item.range, answer.range), compareNumber(item.range, answer.range)),
    square(numWithArrow(item.cooldown, answer.cooldown), compareNumber(item.cooldown, answer.cooldown)),
    square(numWithArrow(item.mana, answer.mana), compareNumber(item.mana, answer.mana)),
    square(qualityLabel(item.quality), compareText(item.quality, answer.quality))
  );

  guessesEl.prepend(row);
  board.classList.add("visible");
}

function rerenderGuesses() {
  guessesEl.innerHTML = "";

  for (const key of guessed) {
    const item = items.find(i => i.key === key);
    if (item) renderGuess(item);
  }

  board.classList.toggle("visible", guessed.size > 0);
}

function square(content, result = "") {
  const div = document.createElement("div");

  let cls = "square";

  if (result === "ok") cls += " square-good";
  else if (result === "near") cls += " square-near";
  else if (result === "bad") cls += " square-bad";
  else if (result) cls += " " + result;

  div.className = cls;
  div.innerHTML = `<div class="square-content"><div>${content}</div></div>`;

  return div;
}

function cleanValue(value) {
  const v = String(value ?? "").trim();
  if (!v || v === "-") return "";
  return v;
}

function firstNumber(value) {
  const match = String(value ?? "").match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function numWithArrow(guessValue, answerValue) {
  const g = firstNumber(guessValue);
  const a = firstNumber(answerValue);

  if (g === null) return "-";
  if (a === null || g === a) return String(trimNumber(g));

  const arrow = a > g ? "⬆" : "⬇";
  return `${trimNumber(g)} <span class="square-arrow">${arrow}</span>`;
}

function trimNumber(n) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

function typeLabel(behavior) {
  const b = String(behavior || "").toLowerCase();

  if (b.includes("passive")) return "Passive";
  if (b.includes("toggle")) return "Toggle";
  if (b.includes("point")) return "Point";
  if (b.includes("unit_target")) return "Unit";
  if (b.includes("no_target")) return "No target";

  return "-";
}

function tagsLabel(tags) {
  const arr = String(tags || "")
    .split(";")
    .map(x => x.trim())
    .filter(Boolean);

  if (!arr.length) return "-";

  return arr
    .slice(0, 2)
    .map(tag => tag.replaceAll("_", " "))
    .join("<br>");
}

function qualityLabel(value) {
  if (!value || value === "-") return "-";

  const map = {
    common: "Common",
    component: "Component",
    rare: "Rare",
    epic: "Epic",
    artifact: "Artifact",
    consumable: "Consumable"
  };

  return map[String(value).toLowerCase()] || escapeHtml(value);
}

function openModal(title, html) {
  modalTrigger = document.activeElement;
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.classList.add("visible");
  modalClose.focus();
}

function closeModal() {
  modalBackdrop.classList.remove("visible");
  if (modalTrigger instanceof HTMLElement) modalTrigger.focus();
}

function markdownToHtml(md) {
  const lines = String(md).split("\n");
  let html = "";
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      continue;
    }

    if (line.startsWith("## ")) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      html += `<h2>${formatInline(line.slice(3))}</h2>`;
      continue;
    }

    if (line.startsWith("# ")) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      html += `<h1>${formatInline(line.slice(2))}</h1>`;
      continue;
    }

    if (line.startsWith("- ")) {
      if (!inList) {
        html += "<ul>";
        inList = true;
      }
      html += `<li>${formatInline(line.slice(2))}</li>`;
      continue;
    }

    if (line.startsWith("> ")) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      html += `<p>${formatInline(line.slice(2))}</p>`;
      continue;
    }

    if (inList) {
      html += "</ul>";
      inList = false;
    }

    html += `<p>${formatInline(line)}</p>`;
  }

  if (inList) html += "</ul>";

  return html;
}

function formatInline(str) {
  return escapeHtml(str)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/_(.*?)_/g, "<em>$1</em>");
}

async function showHelp() {
  const path = lang === "ru" ? "./assets/howtoplay_ru.md" : "./assets/howtoplay_en.md";

  try {
    const res = await fetch(path);
    if (!res.ok) throw new Error("help file not found");

    const md = await res.text();
    openModal(text[lang].help, markdownToHtml(md));
  } catch {
    openModal(text[lang].help, `
      <p>${lang === "ru"
        ? "Файл howtoplay не загрузился. Проверь путь assets/howtoplay_ru.md."
        : "Could not load howtoplay file. Check assets/howtoplay_en.md."}</p>
    `);
  }
}

function showStats() {
  const stats = loadStats();
  const winrate = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;

  openModal(text[lang].stats, `
    <div class="stat-grid">
      <div class="stat-card">
        <span class="stat-num">${stats.played}</span>
        <span class="stat-label">${text[lang].played}</span>
      </div>
      <div class="stat-card">
        <span class="stat-num">${stats.wins}</span>
        <span class="stat-label">${text[lang].wins}</span>
      </div>
      <div class="stat-card">
        <span class="stat-num">${winrate}%</span>
        <span class="stat-label">${text[lang].winrate}</span>
      </div>
      <div class="stat-card">
        <span class="stat-num">${stats.currentStreak}</span>
        <span class="stat-label">${text[lang].currentStreak}</span>
      </div>
      <div class="stat-card">
        <span class="stat-num">${stats.maxStreak}</span>
        <span class="stat-label">${text[lang].maxStreak}</span>
      </div>
      <div class="stat-card">
        <span class="stat-num">${stats.totalGuesses}</span>
        <span class="stat-label">${text[lang].guesses}</span>
      </div>
    </div>
    <div class="modal-actions">
      <button type="button" id="resetStatsBtn" class="reset-stats-btn">
        ${text[lang].resetStats}
      </button>
    </div>
  `);

  document.getElementById("resetStatsBtn").addEventListener("click", () => {
    localStorage.removeItem(STATS_KEY);
    renderStreak();
    openModal(text[lang].stats, `<p>${text[lang].resetDone}</p>`);
  });
}

input.addEventListener("input", showSuggestions);

input.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    submitGuess();
    return;
  }

  if (e.key === "Escape") {
    suggestions.classList.remove("visible");
    selectedSuggestionIndex = -1;
    return;
  }

  if (!suggestions.classList.contains("visible")) return;

  if (e.key === "ArrowDown") {
    e.preventDefault();
    selectedSuggestionIndex = Math.min(selectedSuggestionIndex + 1, currentSuggestions.length - 1);
    updateSuggestionSelection();
  }

  if (e.key === "ArrowUp") {
    e.preventDefault();
    selectedSuggestionIndex = Math.max(selectedSuggestionIndex - 1, 0);
    updateSuggestionSelection();
  }
});

sendBtn.addEventListener("click", submitGuess);
helpBtn.addEventListener("click", showHelp);
statsBtn.addEventListener("click", showStats);

streakBtn.addEventListener("click", () => {
  const stats = loadStats();
  openModal("Streak", `<p>${text[lang].streak}<strong>${stats.currentStreak}</strong></p>`);
});

langBtn.addEventListener("click", () => {
  lang = lang === "ru" ? "en" : "ru";
  applyLang();
  rerenderGuesses();
  if (alreadyWonToday) {
    setMessage(`${text[lang].correct}${answer.name}.`, "win");
  }
});

modalClose.addEventListener("click", closeModal);

logoImg.addEventListener("error", () => {
  logoImg.hidden = true;
  fallbackLogo.style.display = "block";
});

modalBackdrop.addEventListener("click", e => {
  if (e.target === modalBackdrop) closeModal();
});

document.addEventListener("click", e => {
  if (!e.target.closest(".search-wrap")) {
    suggestions.classList.remove("visible");
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && modalBackdrop.classList.contains("visible")) {
    closeModal();
  }
});

init().catch(err => {
  console.error(err);
  setMessage(text[lang].loadError, "lose");
});
