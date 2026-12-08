const STORAGE_KEY = "jepangin_mastered_v1";
const MANUAL_KOTOBA_KEY = "jepangin_manual_kotoba_v1";

const CATEGORY_PREFIX_MAP = {
  kata_kerja: "kk",
  kata_sifat: "ks",
  kata_benda: "kb",
  tempat: "tm",
  waktu: "wk",
  angka: "ag",
  satuan: "st",
  transportasi: "tr",
  sayuran: "sy",
  buah: "bh",
  peralatan: "pr",
  elektronik: "el"
};

const state = {
  categories: [],
  currentCategorySlug: "",
  currentCategoryName: "",
  baseItems: [],
  allItems: [],
  filteredItems: [],
  selectedLevel: "ALL",
  currentIndex: 0,
  isFlipped: false,
  masteredIds: new Set(),
  manualByCategory: {}
};

const dom = {
  categorySelect: document.getElementById("categorySelect"),
  levelPills: document.getElementById("levelPills"),
  shuffleBtn: document.getElementById("shuffleBtn"),
  resetProgressBtn: document.getElementById("resetProgressBtn"),
  openManualModalBtn: document.getElementById("openManualModalBtn"),
  downloadCategoryJsonBtn: document.getElementById("downloadCategoryJsonBtn"),
  activeCategoryLabel: document.getElementById("activeCategoryLabel"),
  activeCardLevel: document.getElementById("activeCardLevel"),
  cardCounter: document.getElementById("cardCounter"),
  flashcard: document.getElementById("flashcard"),
  cardPos: document.getElementById("cardPos"),
  cardStatusBadge: document.getElementById("cardStatusBadge"),
  backStatusBadge: document.getElementById("backStatusBadge"),
  cardKanji: document.getElementById("cardKanji"),
  cardKana: document.getElementById("cardKana"),
  cardRomaji: document.getElementById("cardRomaji"),
  speakWordBtn: document.getElementById("speakWordBtn"),
  speakExampleBtn: document.getElementById("speakExampleBtn"),
  backWord: document.getElementById("backWord"),
  cardMeaning: document.getElementById("cardMeaning"),
  exampleJp: document.getElementById("exampleJp"),
  exampleKana: document.getElementById("exampleKana"),
  exampleRomaji: document.getElementById("exampleRomaji"),
  exampleId: document.getElementById("exampleId"),
  prevBtn: document.getElementById("prevBtn"),
  nextBtn: document.getElementById("nextBtn"),
  masterBtn: document.getElementById("masterBtn"),
  masteredCount: document.getElementById("masteredCount"),
  totalCount: document.getElementById("totalCount"),
  statusMessage: document.getElementById("statusMessage"),
  fireworksCanvas: document.getElementById("fireworksCanvas"),
  manualVocabModal: document.getElementById("manualVocabModal"),
  closeManualModalBtn: document.getElementById("closeManualModalBtn"),
  cancelManualModalBtn: document.getElementById("cancelManualModalBtn"),
  manualVocabForm: document.getElementById("manualVocabForm"),
  manualCategorySelect: document.getElementById("manualCategorySelect"),
  manualLevelSelect: document.getElementById("manualLevelSelect"),
  manualKana: document.getElementById("manualKana"),
  manualRomaji: document.getElementById("manualRomaji"),
  manualKanji: document.getElementById("manualKanji"),
  manualMeaning: document.getElementById("manualMeaning"),
  manualExJp: document.getElementById("manualExJp"),
  manualExKana: document.getElementById("manualExKana"),
  manualExRomaji: document.getElementById("manualExRomaji"),
  manualExId: document.getElementById("manualExId")
};

/* ---------------- Penyimpanan Lokal (Hafalan & Kotoba Manual) ---------------- */
function loadMasteredFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function saveMasteredToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.masteredIds]));
  } catch {
    // Abaikan jika penyimpanan penuh atau diblokir
  }
}

function loadManualKotobaFromStorage() {
  try {
    const raw = localStorage.getItem(MANUAL_KOTOBA_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveManualKotobaToStorage() {
  try {
    localStorage.setItem(MANUAL_KOTOBA_KEY, JSON.stringify(state.manualByCategory));
  } catch {
    // Abaikan jika penyimpanan penuh atau diblokir
  }
}

function mergeKotobaWithManual(slug, baseItems) {
  const manualList = Array.isArray(state.manualByCategory[slug])
    ? state.manualByCategory[slug]
    : [];
  const existingIds = new Set(baseItems.map((item) => item.id));
  const uniqueManual = manualList.filter((item) => !existingIds.has(item.id));
  return [...baseItems, ...uniqueManual];
}

function generateNextKotobaId(slug, level, baseItems) {
  const prefixBase =
    CATEGORY_PREFIX_MAP[slug] ||
    slug.replace(/[^a-z]/gi, "").slice(0, 2).toLowerCase() ||
    "kt";
  const prefix = `${prefixBase}-${level.toLowerCase()}-`;
  const manualList = Array.isArray(state.manualByCategory[slug])
    ? state.manualByCategory[slug]
    : [];
  const combined = [...baseItems, ...manualList];

  const maxSeq = combined
    .filter((item) => item.id && item.id.startsWith(prefix))
    .reduce((max, item) => {
      const num = parseInt(item.id.slice(prefix.length), 10);
      return Number.isNaN(num) ? max : Math.max(max, num);
    }, 0);

  return `${prefix}${maxSeq + 1}`;
}

/* ---------------- Fitur Suara Bahasa Jepang (Web Speech API) ---------------- */
let japaneseVoice = null;

function initJapaneseVoice() {
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  japaneseVoice =
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("ja")) || null;
}

function speakJapanese(text, labelForStatus = "teks Jepang") {
  if (!text || text === "-") return;

  if (!("speechSynthesis" in window)) {
    dom.statusMessage.textContent =
      "Browser ini belum mendukung fitur speechSynthesis untuk memutar suara.";
    return;
  }

  if (!japaneseVoice) {
    initJapaneseVoice();
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  utterance.rate = 0.92;
  if (japaneseVoice) {
    utterance.voice = japaneseVoice;
  }

  utterance.onstart = () => {
    dom.statusMessage.textContent = `Memutar suara ${labelForStatus}: "${text}"`;
  };
  utterance.onerror = () => {
    dom.statusMessage.textContent =
      "Suara ja-JP tidak tersedia di perangkat ini. Pastikan paket bahasa Jepang (ja-JP) terpasang di OS/browser.";
  };

  window.speechSynthesis.speak(utterance);
}

/* ---------------- Animasi Kembang Api ---------------- */
const fwCtx = dom.fireworksCanvas.getContext("2d");
let particles = [];
let fwAnimationId = null;

function resizeFireworksCanvas() {
  dom.fireworksCanvas.width = window.innerWidth;
  dom.fireworksCanvas.height = window.innerHeight;
}

function launchFireworks() {
  resizeFireworksCanvas();
  const palette = ["#6db6eb", "#7fd8be", "#ffd166", "#ff8fab", "#a0c4ff", "#bdb2ff"];
  const bursts = 3;

  for (let b = 0; b < bursts; b++) {
    const cx = window.innerWidth * (0.22 + Math.random() * 0.56);
    const cy = window.innerHeight * (0.18 + Math.random() * 0.35);
    const count = 34;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 2.2 + Math.random() * 4.6;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.015 + Math.random() * 0.012,
        radius: 2.5 + Math.random() * 2.5,
        color: palette[Math.floor(Math.random() * palette.length)]
      });
    }
  }

  if (!fwAnimationId) {
    renderFireworks();
  }
}

function renderFireworks() {
  fwCtx.clearRect(0, 0, dom.fireworksCanvas.width, dom.fireworksCanvas.height);

  particles = particles.filter((p) => p.alpha > 0.02);
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.06;
    p.vx *= 0.985;
    p.alpha -= p.decay;

    fwCtx.save();
    fwCtx.globalAlpha = Math.max(0, p.alpha);
    fwCtx.beginPath();
    fwCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    fwCtx.fillStyle = p.color;
    fwCtx.fill();
    fwCtx.restore();
  }

  if (particles.length > 0) {
    fwAnimationId = requestAnimationFrame(renderFireworks);
  } else {
    fwCtx.clearRect(0, 0, dom.fireworksCanvas.width, dom.fireworksCanvas.height);
    fwAnimationId = null;
  }
}

/* ---------------- Pemuatan Data JSON ---------------- */
async function loadCategoryIndex() {
  const res = await fetch("./data/index.json");
  if (!res.ok) throw new Error("Gagal memuat data/index.json");
  const data = await res.json();
  state.categories = data.categories || [];

  dom.categorySelect.innerHTML = "";
  for (const cat of state.categories) {
    const opt = document.createElement("option");
    opt.value = cat.slug;
    opt.textContent = cat.name;
    dom.categorySelect.appendChild(opt);
  }

  if (state.categories.length > 0) {
    await selectCategory(state.categories[0].slug);
  }
}

async function selectCategory(slug) {
  const catMeta = state.categories.find((c) => c.slug === slug);
  if (!catMeta) return;

  state.currentCategorySlug = catMeta.slug;
  state.currentCategoryName = catMeta.name;
  dom.categorySelect.value = slug;
  dom.activeCategoryLabel.textContent = catMeta.name;

  try {
    dom.statusMessage.textContent = `Memuat kosakata ${catMeta.name}...`;
    const res = await fetch(`./data/${catMeta.slug}.json`);
    if (!res.ok) throw new Error(`Gagal memuat ./data/${catMeta.slug}.json`);
    const items = await res.json();

    state.baseItems = Array.isArray(items) ? items : [];
    state.allItems = mergeKotobaWithManual(catMeta.slug, state.baseItems);
    applyLevelFilter();
    dom.statusMessage.textContent = `Kategori "${catMeta.name}" (${state.allItems.length} kata) siap dipelajari.`;
  } catch (err) {
    console.error(err);
    state.baseItems = [];
    state.allItems = mergeKotobaWithManual(catMeta.slug, []);
    applyLevelFilter();
    dom.statusMessage.textContent =
      "Gagal memuat file JSON awal. Menampilkan kotoba tersimpan lokal jika tersedia.";
  }
}

function applyLevelFilter() {
  if (state.selectedLevel === "ALL") {
    state.filteredItems = [...state.allItems];
  } else {
    state.filteredItems = state.allItems.filter((item) => item.level === state.selectedLevel);
  }
  state.currentIndex = 0;
  setFlipped(false);
  renderCard();
  updateStats();
}

function shuffleCurrentDeck() {
  for (let i = state.filteredItems.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.filteredItems[i], state.filteredItems[j]] = [
      state.filteredItems[j],
      state.filteredItems[i]
    ];
  }
  state.currentIndex = 0;
  setFlipped(false);
  renderCard();
  dom.statusMessage.textContent = "Urutan kartu diacak.";
}

function resetCategoryMastery() {
  if (!state.allItems.length) return;
  for (const item of state.allItems) {
    state.masteredIds.delete(item.id);
  }
  saveMasteredToStorage();
  renderCard();
  updateStats();
  dom.statusMessage.textContent = `Status hafalan pada kategori "${state.currentCategoryName}" telah direset.`;
}

/* ---------------- Jendela Mengambang Input Kotoba Baru ---------------- */
function syncManualCategoryOptions() {
  if (!dom.manualCategorySelect) return;
  dom.manualCategorySelect.innerHTML = "";
  for (const cat of state.categories) {
    const opt = document.createElement("option");
    opt.value = cat.slug;
    opt.textContent = cat.name;
    dom.manualCategorySelect.appendChild(opt);
  }
  if (state.currentCategorySlug) {
    dom.manualCategorySelect.value = state.currentCategorySlug;
  }
}

function openManualModal() {
  syncManualCategoryOptions();
  if (dom.manualLevelSelect && state.selectedLevel !== "ALL") {
    dom.manualLevelSelect.value = state.selectedLevel;
  }
  dom.manualVocabModal?.classList.add("is-open");
  dom.manualVocabModal?.setAttribute("aria-hidden", "false");
  dom.manualKana?.focus();
}

function closeManualModal() {
  dom.manualVocabModal?.classList.remove("is-open");
  dom.manualVocabModal?.setAttribute("aria-hidden", "true");
}

async function fetchBaseItemsForSlug(slug) {
  if (slug === state.currentCategorySlug && Array.isArray(state.baseItems)) {
    return state.baseItems;
  }
  try {
    const res = await fetch(`./data/${slug}.json`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function handleAddKotobaSubmit(event) {
  event.preventDefault();
  const targetSlug = dom.manualCategorySelect?.value || state.currentCategorySlug;
  if (!targetSlug) return;

  const kana = dom.manualKana?.value.trim() || "";
  const romaji = dom.manualRomaji?.value.trim() || "";
  const kanjiInput = dom.manualKanji?.value.trim() || "";
  const meaning = dom.manualMeaning?.value.trim() || "";

  if (!kana || !romaji || !meaning) {
    dom.statusMessage.textContent = "Harap isi Hiragana/Katakana, Romaji, dan Arti.";
    return;
  }

  const catMeta = state.categories.find((c) => c.slug === targetSlug);
  const level = dom.manualLevelSelect?.value || "N5";
  const baseForTarget = await fetchBaseItemsForSlug(targetSlug);
  const displayKanji = kanjiInput || kana;

  const newKotoba = {
    id: generateNextKotobaId(targetSlug, level, baseForTarget),
    level,
    pos: catMeta?.name || "Kosakata",
    kanji: displayKanji,
    kana,
    romaji,
    meaning,
    example: {
      jp: dom.manualExJp?.value.trim() || `${displayKanji}。`,
      kana: dom.manualExKana?.value.trim() || `${kana}。`,
      romaji: dom.manualExRomaji?.value.trim() || romaji,
      id: dom.manualExId?.value.trim() || meaning
    }
  };

  if (!Array.isArray(state.manualByCategory[targetSlug])) {
    state.manualByCategory[targetSlug] = [];
  }
  state.manualByCategory[targetSlug].push(newKotoba);
  saveManualKotobaToStorage();

  if (targetSlug === state.currentCategorySlug) {
    state.allItems = mergeKotobaWithManual(targetSlug, state.baseItems);
    applyLevelFilter();
  } else {
    updateStats();
  }

  dom.manualVocabForm?.reset();
  closeManualModal();
  dom.statusMessage.textContent = `Kotoba "${displayKanji}" (${newKotoba.id}) tersimpan ke penyimpanan lokal.`;
}

function downloadActiveCategoryJson() {
  if (!state.currentCategorySlug) return;
  const jsonText = JSON.stringify(state.allItems, null, 2);
  const blob = new Blob([jsonText], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${state.currentCategorySlug}.json`;
  link.click();
  URL.revokeObjectURL(url);
  dom.statusMessage.textContent = `File ${state.currentCategorySlug}.json berhasil diunduh.`;
}

/* ---------------- Render Kartu & Statistik ---------------- */
function setFlipped(flipState) {
  state.isFlipped = flipState;
  dom.flashcard.classList.toggle("is-flipped", state.isFlipped);
}

function updateStats() {
  const total = state.allItems.length;
  let mastered = 0;
  for (const item of state.allItems) {
    if (state.masteredIds.has(item.id)) mastered++;
  }
  dom.masteredCount.textContent = mastered;
  dom.totalCount.textContent = total;
}

function renderCard() {
  const deck = state.filteredItems;
  const total = deck.length;

  if (total === 0) {
    dom.cardCounter.textContent = "0 / 0";
    dom.activeCardLevel.textContent = state.selectedLevel;
    dom.cardPos.textContent = "-";
    dom.cardKanji.textContent = "Kosong";
    dom.cardKana.textContent = "Tidak ada kosakata untuk filter ini";
    dom.cardRomaji.textContent = "";
    dom.backWord.textContent = "-";
    dom.cardMeaning.textContent = "-";
    dom.exampleJp.textContent = "-";
    dom.exampleKana.textContent = "";
    dom.exampleRomaji.textContent = "";
    dom.exampleId.textContent = "";
    dom.prevBtn.disabled = true;
    dom.nextBtn.disabled = true;
    dom.masterBtn.disabled = true;
    dom.speakWordBtn.disabled = true;
    dom.speakExampleBtn.disabled = true;
    updateStatusBadges(false);
    return;
  }

  const card = deck[state.currentIndex];
  const isMastered = state.masteredIds.has(card.id);

  dom.cardCounter.textContent = `${state.currentIndex + 1} / ${total}`;
  dom.activeCardLevel.textContent = card.level;
  dom.cardPos.textContent = card.pos || state.currentCategoryName;

  dom.cardKanji.textContent = card.kanji;
  dom.cardKana.textContent = card.kana;
  dom.cardRomaji.textContent = card.romaji;

  dom.backWord.textContent = `${card.kanji} (${card.kana})`;
  dom.cardMeaning.textContent = card.meaning;

  const ex = card.example || {};
  dom.exampleJp.textContent = ex.jp || "-";
  dom.exampleKana.textContent = ex.kana || "";
  dom.exampleRomaji.textContent = ex.romaji || "";
  dom.exampleId.textContent = ex.id || "";

  dom.prevBtn.disabled = state.currentIndex === 0;
  dom.nextBtn.disabled = state.currentIndex === total - 1;
  dom.masterBtn.disabled = false;
  dom.speakWordBtn.disabled = false;
  dom.speakExampleBtn.disabled = !ex.jp;

  updateStatusBadges(isMastered);
}

function updateStatusBadges(isMastered) {
  const label = isMastered ? "Sudah Hafal" : "Belum Hafal";
  for (const badge of [dom.cardStatusBadge, dom.backStatusBadge]) {
    badge.textContent = label;
    badge.classList.toggle("is-mastered", isMastered);
  }

  dom.masterBtn.textContent = isMastered ? "✓ Sudah Hafal (Batalkan)" : "✓ Tandai Sudah Hafal";
  dom.masterBtn.classList.toggle("is-mastered", isMastered);
}

function toggleMasterCurrentCard() {
  const card = state.filteredItems[state.currentIndex];
  if (!card) return;

  const wasMastered = state.masteredIds.has(card.id);
  if (wasMastered) {
    state.masteredIds.delete(card.id);
    dom.statusMessage.textContent = `"${card.kanji}" ditandai belum hafal.`;
  } else {
    state.masteredIds.add(card.id);
    dom.statusMessage.textContent = `Hebat! "${card.kanji}" (${card.meaning}) sudah hafal!`;
    launchFireworks();
  }

  saveMasteredToStorage();
  updateStatusBadges(!wasMastered);
  updateStats();
}

/* ---------------- Event Listeners ---------------- */
function bindEvents() {
  window.addEventListener("resize", resizeFireworksCanvas);

  if ("speechSynthesis" in window) {
    window.speechSynthesis.addEventListener("voiceschanged", initJapaneseVoice);
  }

  dom.speakWordBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = state.filteredItems[state.currentIndex];
    if (!card) return;
    speakJapanese(card.kana || card.kanji, "kosakata");
  });

  dom.speakExampleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = state.filteredItems[state.currentIndex];
    if (!card || !card.example) return;
    speakJapanese(card.example.kana || card.example.jp, "contoh kalimat");
  });

  dom.categorySelect.addEventListener("change", (e) => {
    selectCategory(e.target.value);
  });

  dom.levelPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".level-btn");
    if (!btn) return;
    state.selectedLevel = btn.dataset.level;
    dom.levelPills.querySelectorAll(".level-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    applyLevelFilter();
  });

  dom.flashcard.addEventListener("click", () => {
    if (!state.filteredItems.length) return;
    setFlipped(!state.isFlipped);
  });

  dom.flashcard.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!state.filteredItems.length) return;
      setFlipped(!state.isFlipped);
    }
  });

  dom.prevBtn.addEventListener("click", () => {
    if (state.currentIndex > 0) {
      state.currentIndex--;
      setFlipped(false);
      renderCard();
    }
  });

  dom.nextBtn.addEventListener("click", () => {
    if (state.currentIndex < state.filteredItems.length - 1) {
      state.currentIndex++;
      setFlipped(false);
      renderCard();
    }
  });

  dom.masterBtn.addEventListener("click", toggleMasterCurrentCard);
  dom.shuffleBtn.addEventListener("click", shuffleCurrentDeck);
  dom.resetProgressBtn.addEventListener("click", resetCategoryMastery);

  dom.openManualModalBtn?.addEventListener("click", openManualModal);
  dom.closeManualModalBtn?.addEventListener("click", closeManualModal);
  dom.cancelManualModalBtn?.addEventListener("click", closeManualModal);
  dom.downloadCategoryJsonBtn?.addEventListener("click", downloadActiveCategoryJson);
  dom.manualVocabForm?.addEventListener("submit", handleAddKotobaSubmit);

  dom.manualVocabModal?.addEventListener("click", (e) => {
    if (e.target === dom.manualVocabModal) {
      closeManualModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dom.manualVocabModal?.classList.contains("is-open")) {
      closeManualModal();
      return;
    }
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
    if (e.key === "ArrowLeft" && !dom.prevBtn.disabled) {
      dom.prevBtn.click();
    } else if (e.key === "ArrowRight" && !dom.nextBtn.disabled) {
      dom.nextBtn.click();
    }
  });
}

async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("./sw.js");
    } catch (err) {
      console.warn("Registrasi SW gagal:", err);
    }
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  state.masteredIds = loadMasteredFromStorage();
  state.manualByCategory = loadManualKotobaFromStorage();
  initJapaneseVoice();
  resizeFireworksCanvas();
  bindEvents();
  await loadCategoryIndex();
  await registerServiceWorker();
});