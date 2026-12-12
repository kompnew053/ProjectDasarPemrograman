"use strict";

/* =====================================================================
   KONFIGURASI
   ===================================================================== */
const SUPABASE_URL = "https://xanxnmsqtreibtkweoch.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_llyzZ8A00-imLxHZL0AVzg_QLXb5V7i";
const STORAGE_BUCKET = "works";
const AVATAR_BUCKET = "avatars";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // batas gambar setelah dikompres
const MAX_FILE_SIZE = 25 * 1024 * 1024; // batas file non-gambar (video, PDF, dll)
const MAX_ORIGINAL_SIZE = 15 * 1024 * 1024; // batas file asli (sebelum dikompres)
const MAX_IMAGE_DIMENSION = 1920; // sisi terpanjang setelah dikompres
const COMPRESS_THRESHOLD = 1024 * 1024; // file < 1 MB tidak dikompres
const USERNAME_PATTERN = /^[a-z0-9_.-]{3,20}$/;
const BASE_PROFILE_COLUMNS = "id, username, display_name, avatar_path";
const PROFILE_COLUMNS = "id, username, display_name, avatar_path, bio";
const BASE_WORK_COLUMNS =
  "id, owner_id, title, work_date, description, file_path, created_at";
const WORK_COLUMNS =
  "id, owner_id, title, work_date, description, medium, tags, file_path, created_at";
const RATING_LABELS = [
  "Kurang",
  "Cukup",
  "Bagus",
  "Sangat bagus",
  "Luar biasa",
];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/* =====================================================================
   HELPER UMUM
   ===================================================================== */
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

const debounce = (fn, wait = 200) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
};

// "Kopi Susu" dan "kopi susu" dan "Kópi" dianggap sama saat pencarian
const normalizeText = (value) =>
  String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const formatBytes = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

// localStorage bisa melempar error (mode privat), jadi dibungkus
const store = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* diabaikan */
    }
  },
};

function friendlyError(error) {
  const message = error?.message || String(error);
  if (error?.code === "23505") return "Data tersebut sudah ada.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Periksa koneksi internet Anda.";
  return message;
}

/* =====================================================================
   TIPE FILE (gambar, video, audio, PDF, dan file lain)
   ===================================================================== */
const FILE_KINDS = {
  image: ["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "bmp"],
  video: ["mp4", "webm", "mov", "m4v", "ogv"],
  audio: ["mp3", "wav", "ogg", "m4a", "aac", "flac"],
};

function fileExt(path) {
  return (
    String(path)
      .split("?")[0]
      .match(/\.([a-z0-9]+)$/i)?.[1] || "file"
  ).toLowerCase();
}

function fileKind(path) {
  const ext = fileExt(path);
  for (const [kind, list] of Object.entries(FILE_KINDS)) {
    if (list.includes(ext)) return kind;
  }
  return "file";
}

/* =====================================================================
   STATE (semua data aplikasi dikumpulkan di satu tempat)
   ===================================================================== */
const state = {
  client: null,
  user: null,
  profile: null, // profil pengguna yang login
  publicProfile: null, // profil galeri yang sedang dilihat tamu
  works: [], // karya milik galeri aktif
  stats: new Map(), // workId -> { sum, count }
  worksFor: null, // id profil yang datanya sedang tersimpan di works
  sort: "newest",
  draftSort: "newest",
  activeTag: null,
  hasMetadataColumns: true,
  hasProfileBioColumn: true,
  shareContext: null,
  currentWorkId: null,
  activeRoute: null,
  galleryScroll: 0,
  renderToken: 0, // mencegah render lama menimpa render baru
  highlightId: null,
  pendingFile: null,
  previewUrl: null,
  pendingAvatarFile: null,
  avatarPreviewUrl: null,
  editingWorkId: null,
  imageTicket: 0,
  usernameTicket: 0,
  usernameTaken: null,
  channel: null,
  channelFor: null,
  live: false,
};

const cardCache = new Map(); // workId -> elemen kartu (dipakai ulang, tidak dibuat ulang)
const ratingTimers = new Map();
const activeProfile = () => state.publicProfile || state.profile;
const getStat = (id) => state.stats.get(id) || { sum: 0, count: 0 };

/* =====================================================================
   NOTIFIKASI (TOAST)
   ===================================================================== */
const TOAST_ICONS = { success: "✓", error: "!", info: "i" };

function showToast(message, type = "info", duration) {
  const stack = $("#toast-stack");
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.innerHTML = `
    <span class="toast-icon" aria-hidden="true">${TOAST_ICONS[type] || "i"}</span>
    <span class="toast-msg"></span>
    <button class="toast-close" type="button" aria-label="Tutup notifikasi">×</button>`;
  toast.querySelector(".toast-msg").textContent = message;

  const dismiss = () => {
    if (!toast.isConnected || toast.classList.contains("leaving")) return;
    toast.classList.add("leaving");
    setTimeout(() => toast.remove(), 260);
  };
  toast.querySelector(".toast-close").addEventListener("click", dismiss);
  stack.append(toast);
  while (stack.children.length > 3) stack.firstElementChild.remove();
  setTimeout(dismiss, duration ?? (type === "error" ? 5000 : 2800));
}

/* =====================================================================
   DIALOG KONFIRMASI (memakai elemen <dialog> bawaan browser)
   ===================================================================== */
function confirmDialog({
  title,
  message,
  confirmText = "Ya",
  cancelText = "Batal",
  danger = false,
}) {
  const dialog = $("#confirm-dialog");
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  $("#confirm-cancel").textContent = cancelText;
  const ok = $("#confirm-ok");
  ok.textContent = confirmText;
  ok.classList.toggle("danger", danger);
  dialog.returnValue = "";
  return new Promise((resolve) => {
    dialog.addEventListener(
      "close",
      () => resolve(dialog.returnValue === "ok"),
      {
        once: true,
      },
    );
    dialog.showModal();
  });
}

// Klik di area gelap (backdrop) menutup dialog
$$("dialog").forEach((dialog) =>
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || dialog.classList.contains("lightbox"))
      dialog.close("cancel");
  }),
);

function openLightbox(src, alt) {
  $("#lightbox-img").src = src;
  $("#lightbox-img").alt = alt || "";
  $("#lightbox").showModal();
}
$("#lightbox-close").addEventListener("click", () => $("#lightbox").close());

/* =====================================================================
   LOADING STATE
   ===================================================================== */
let loadCount = 0;
function startLoading() {
  loadCount++;
  document.body.classList.add("is-loading");
}
function stopLoading() {
  loadCount = Math.max(0, loadCount - 1);
  if (!loadCount) document.body.classList.remove("is-loading");
}

function setError(selector, message) {
  const element = $(selector);
  element.textContent = message || "";
  element.hidden = !message;
}

function setBusy(button, busy, busyText) {
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.disabled = true;
    button.classList.add("is-busy");
    button.textContent = busyText;
  } else {
    button.disabled = false;
    button.classList.remove("is-busy");
    button.textContent = button.dataset.originalText || button.textContent;
    delete button.dataset.originalText;
  }
}

const SKELETON_CARD = `
  <div class="skeleton-card" aria-hidden="true">
    <div class="sk sk-thumb"></div>
    <div class="sk sk-line"></div>
    <div class="sk sk-line short"></div>
  </div>`;

const DETAIL_SKELETON = `
  <div class="detail-art sk" aria-hidden="true"></div>
  <div class="detail-info" aria-hidden="true">
    <div class="sk sk-line big"></div>
    <div class="sk sk-line" style="margin:14px 20px 0"></div>
    <div class="sk sk-line short" style="margin:14px 20px 0"></div>
  </div>`;

const errorMarkup = (message) =>
  `<p class="empty">${escapeHtml(message)}<br><button class="btn-ghost" type="button" data-retry>Coba lagi</button></p>`;

/* =====================================================================
   URL, ROUTER
   ===================================================================== */
function getPublicUsername() {
  return (
    new URLSearchParams(location.search).get("user")?.toLowerCase() || null
  );
}

function getPublicGalleryUrl(username) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("user", username);
  return url.toString();
}

function getPublicWorkUrl(username, workId) {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("user", username);
  url.hash = `#/karya/${encodeURIComponent(workId)}`;
  return url.toString();
}

function getVoterKey() {
  const keyName = "creativspace-voter-key";
  let key = store.get(keyName);
  if (!key) {
    key = crypto.randomUUID();
    store.set(keyName, key);
  }
  return key;
}

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function getImageUrl(filePath) {
  return state.client.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data
    .publicUrl;
}

function getAvatarUrl(filePath) {
  return state.client.storage.from(AVATAR_BUCKET).getPublicUrl(filePath).data
    .publicUrl;
}

function closeMenu() {
  $("#menu").hidden = true;
  $("#menu-button").setAttribute("aria-expanded", "false");
}

function closeSortPopover() {
  const popover = $("#sort-popover");
  if (!popover || popover.hidden) return;
  popover.hidden = true;
  $("#sort-button").setAttribute("aria-expanded", "false");
}

function openSortPopover() {
  state.draftSort = state.sort;
  $$('#sort-popover input[name="work-sort"]').forEach((input) => {
    input.checked = input.value === state.draftSort;
  });
  $("#sort-popover").hidden = false;
  $("#sort-button").setAttribute("aria-expanded", "true");
}

function parseHash() {
  const [route = "", id = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { route, id: decodeURIComponent(id) };
}

function navigate(route, id = "") {
  const hash = id ? `#/${route}/${encodeURIComponent(id)}` : `#/${route}`;
  if (location.hash !== hash) {
    location.hash = hash;
    return;
  }
  renderRoute();
}

/* =====================================================================
   LAPISAN DATA (Supabase)
   ===================================================================== */
async function fetchProfileBy(column, value) {
  const { data, error } = await state.client
    .from("gallery_profiles")
    .select(PROFILE_COLUMNS)
    .eq(column, value)
    .maybeSingle();
  if (!error) {
    state.hasProfileBioColumn = true;
    return data;
  }
  if (!isMissingColumnError(error)) throw error;

  // Fallback sementara jika kolom bio belum dimigrasi di Supabase
  state.hasProfileBioColumn = false;
  const { data: baseData, error: baseError } = await state.client
    .from("gallery_profiles")
    .select(BASE_PROFILE_COLUMNS)
    .eq(column, value)
    .maybeSingle();
  if (baseError) throw baseError;
  return baseData;
}

function getProfileForUser(userId) {
  return fetchProfileBy("id", userId);
}

function isMissingColumnError(error) {
  const msg = error?.message || "";
  return (
    error?.code === "42703" ||
    error?.code === "PGRST204" ||
    /column .* does not exist|could not find the '.*' column/i.test(msg)
  );
}

async function fetchWorks(profileId) {
  const { data, error } = await state.client
    .from("works")
    .select(WORK_COLUMNS)
    .eq("owner_id", profileId)
    .order("created_at", { ascending: false });
  if (!error) {
    state.hasMetadataColumns = true;
    return data || [];
  }
  if (!isMissingColumnError(error)) throw error;

  // Fallback sementara jika kolom medium/tags belum dimigrasi di Supabase
  state.hasMetadataColumns = false;
  const { data: baseData, error: baseError } = await state.client
    .from("works")
    .select(BASE_WORK_COLUMNS)
    .eq("owner_id", profileId)
    .order("created_at", { ascending: false });
  if (baseError) throw baseError;
  return baseData || [];
}

async function fetchStats(workIds) {
  const stats = new Map();
  if (!workIds.length) return stats;
  const { data, error } = await state.client
    .from("ratings")
    .select("work_id, score")
    .in("work_id", workIds);
  if (error) throw error;
  for (const { work_id, score } of data || []) {
    const stat = stats.get(work_id) || { sum: 0, count: 0 };
    stat.sum += score;
    stat.count += 1;
    stats.set(work_id, stat);
  }
  return stats;
}

// Hitung ulang rating SATU karya dari server (aman dipanggil berulang)
async function refreshStat(workId) {
  const { data, error } = await state.client
    .from("ratings")
    .select("score")
    .eq("work_id", workId);
  if (error) throw error;
  const stat = { sum: 0, count: 0 };
  for (const row of data || []) {
    stat.sum += row.score;
    stat.count += 1;
  }
  state.stats.set(workId, stat);
  updateRatingUI(workId, true);
}

// Data dimuat SEKALI lalu disimpan (cache). Realtime menjaganya tetap segar.
async function ensureWorks(profile, force = false) {
  if (!force && state.worksFor === profile.id) return;
  const works = await fetchWorks(profile.id);
  const stats = await fetchStats(works.map((work) => work.id));
  if (state.worksFor !== profile.id) cardCache.clear();
  state.works = works;
  state.stats = stats;
  state.worksFor = profile.id;
}

function resetGalleryState() {
  unsubscribeRealtime();
  state.works = [];
  state.stats = new Map();
  state.worksFor = null;
  state.sort = "newest";
  state.draftSort = "newest";
  state.activeTag = null;
  cardCache.clear();
  $("#gallery-grid").replaceChildren();
  syncToolbar();
}

function addWorkLocally(row) {
  if (state.worksFor !== row.owner_id) return;
  if (state.works.some((work) => work.id === row.id)) return;
  state.works.unshift(row);
  state.stats.set(row.id, { sum: 0, count: 0 });
}

function removeWorkLocally(id) {
  state.works = state.works.filter((work) => work.id !== id);
  state.stats.delete(id);
  cardCache.get(id)?.remove();
  cardCache.delete(id);
}

/* =====================================================================
   REAL-TIME (Supabase Realtime)
   ===================================================================== */
function setLive(on) {
  state.live = on;
}

function unsubscribeRealtime() {
  if (state.channel) state.client.removeChannel(state.channel);
  state.channel = null;
  state.channelFor = null;
  setLive(false);
}

function subscribeRealtime(profileId) {
  if (state.channelFor === profileId) return;
  unsubscribeRealtime();
  state.channelFor = profileId;

  const channel = state.client.channel(`gallery-${profileId}`);
  channel
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "works",
        filter: `owner_id=eq.${profileId}`,
      },
      (payload) => onWorkInsert(payload.new),
    )
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "works",
        filter: `owner_id=eq.${profileId}`,
      },
      (payload) => onWorkUpdate(payload.new),
    )
    // Supabase tidak mendukung filter untuk DELETE, jadi disaring manual di onWorkDelete
    .on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "works" },
      (payload) => onWorkDelete(payload.old?.id),
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "ratings" },
      (payload) => onRatingInsert(payload.new?.work_id),
    )
    .subscribe((status) => {
      if (state.channel === channel) setLive(status === "SUBSCRIBED");
    });
  state.channel = channel;
}

function onWorkInsert(row) {
  if (!row || state.worksFor !== row.owner_id) return;
  if (state.works.some((work) => work.id === row.id)) return;
  addWorkLocally(row);
  if (state.activeRoute === "galeri") {
    state.highlightId = row.id;
    renderGrid();
  }
  if (state.publicProfile) showToast(`Karya baru: ${row.title}`, "info");
}

function onWorkUpdate(row) {
  if (!row) return;
  const index = state.works.findIndex((work) => work.id === row.id);
  if (index === -1) return;
  state.works[index] = row;
  if (state.activeRoute === "galeri") renderGrid();
  if (state.activeRoute === "karya" && state.currentWorkId === row.id)
    renderDetail(row.id, state.renderToken);
}

function onWorkDelete(id) {
  if (!id || !state.works.some((work) => work.id === id)) return;
  const wasViewing =
    state.activeRoute === "karya" && state.currentWorkId === id;
  removeWorkLocally(id);
  if (state.activeRoute === "galeri") renderGrid();
  if (wasViewing) {
    showToast("Karya ini telah dihapus", "info");
    navigate("galeri");
  }
}

function onRatingInsert(workId) {
  if (!workId || !state.stats.has(workId)) return;
  clearTimeout(ratingTimers.get(workId));
  ratingTimers.set(
    workId,
    setTimeout(() => refreshStat(workId).catch(() => {}), 250),
  );
}

/* =====================================================================
   RATING
   ===================================================================== */
function ratingLabel(stat) {
  if (!stat.count) return "Belum dinilai";
  return `★ ${(stat.sum / stat.count).toFixed(1).replace(".", ",")}`;
}

const ratedKey = (id) => `creativspace-rated-${id}`;
function getMyScore(id) {
  const value = store.get(ratedKey(id));
  if (!value) return null; // belum menilai
  const score = Number(value);
  return Number.isInteger(score) && score >= 1 && score <= 5 ? score : 0; // 0 = data lama ("true")
}

function setRate(element, text, pulse = false) {
  if (!element) return;
  const changed = element.textContent !== text;
  element.textContent = text;
  if (pulse && changed) {
    element.classList.remove("pulse");
    void element.offsetWidth; // paksa animasi diulang
    element.classList.add("pulse");
  }
}

// Perbarui HANYA bagian rating yang berubah (kartu + halaman detail)
function updateRatingUI(workId, pulse = false) {
  const stat = getStat(workId);
  const label = ratingLabel(stat);
  setRate(cardCache.get(workId)?.querySelector(".rate"), label, pulse);

  if (state.activeRoute === "karya" && state.currentWorkId === workId) {
    const box = $("#work-detail");
    setRate(box.querySelector("[data-rate]"), label, pulse);
    const count = box.querySelector("[data-rate-count]");
    if (count) {
      count.hidden = !stat.count;
      count.textContent = `dari ${stat.count} penilaian`;
    }
  }
  if (state.activeRoute === "galeri" && state.sort === "rating") renderGrid();
}

function previewStars(n) {
  const wrap = $("#work-detail .stars");
  if (!wrap) return;
  wrap
    .querySelectorAll(".star-btn")
    .forEach((button) =>
      button.classList.toggle(
        "is-preview",
        n > 0 && Number(button.dataset.vote) <= n,
      ),
    );
  const note = $("#vote-note");
  if (note && note.dataset.default)
    note.textContent = n
      ? `${n} · ${RATING_LABELS[n - 1]}`
      : note.dataset.default;
}

function markVoted(score) {
  $$("#work-detail .star-btn").forEach((button) => {
    const chosen = Number(button.dataset.vote) === score;
    button.disabled = true;
    button.classList.remove("is-preview");
    button.setAttribute("aria-pressed", String(chosen));
    if (chosen) button.classList.add("pop");
  });
  const note = $("#vote-note");
  if (note) {
    note.dataset.default = "";
    note.textContent = "Terima kasih! Rating Anda sudah tersimpan.";
  }
}

async function submitRating(workId, score) {
  const buttons = $$("#work-detail .star-btn");
  buttons.forEach((button) => (button.disabled = true));
  try {
    const { error } = await state.client.from("ratings").insert({
      work_id: workId,
      voter_key: getVoterKey(),
      score,
    });
    if (error) throw error;
    store.set(ratedKey(workId), String(score));

    // Tampilkan hasilnya langsung, lalu cocokkan dengan data server
    const stat = getStat(workId);
    state.stats.set(workId, { sum: stat.sum + score, count: stat.count + 1 });
    updateRatingUI(workId, true);
    markVoted(score);
    showToast("Rating Anda tersimpan", "success");
    refreshStat(workId).catch(() => {});
  } catch (error) {
    if (error?.code === "23505") {
      store.set(ratedKey(workId), "0");
      markVoted(0);
      showToast("Anda sudah menilai karya ini", "info");
      return;
    }
    buttons.forEach((button) => (button.disabled = false));
    showToast(`Rating gagal disimpan: ${friendlyError(error)}`, "error");
  }
}

/* =====================================================================
   GALERI: kartu, grid, pencarian, filter, urutan
   ===================================================================== */
// Thumbnail kartu sesuai jenis file: gambar, video, atau kotak berlabel ekstensi
function thumbNode(work) {
  const kind = fileKind(work.file_path);
  const url = getImageUrl(work.file_path);
  const thumb = document.createElement("div");
  thumb.className = "thumb";

  if (kind === "image") {
    const img = document.createElement("img");
    const markLoaded = () => img.classList.add("loaded");
    img.alt = work.title;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("load", markLoaded, { once: true });
    img.addEventListener("error", markLoaded, { once: true });
    img.src = url;
    thumb.append(img);
    if (img.complete && img.naturalWidth) markLoaded();
  } else if (kind === "video") {
    const video = document.createElement("video");
    video.className = "loaded";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.setAttribute("aria-label", work.title);
    video.src = `${url}#t=0.1`;
    thumb.append(video);
  } else {
    thumb.innerHTML = `<div class="file-tile"><span class="file-badge">${escapeHtml(
      fileExt(work.file_path).toUpperCase(),
    )}</span><span>${kind === "audio" ? "Audio" : "File"}</span></div>`;
  }
  return thumb;
}

function createCard(work) {
  const card = document.createElement("a");
  card.className = "card enter";
  card.href = `#/karya/${encodeURIComponent(work.id)}`;
  card.dataset.id = work.id;
  card.innerHTML = `
    <div class="card-meta">
      <div class="card-top">
        <h3></h3>
        <span class="rate"></span>
      </div>
      <p class="card-date"></p>
    </div>`;
  // Animasi masuk hanya sekali; setelah itu kartu boleh dipindah tanpa berkedip
  card.addEventListener("animationend", () => card.classList.remove("enter"), {
    once: true,
  });
  updateCard(card, work);
  return card;
}

function updateCard(card, work) {
  if (card.dataset.path !== work.file_path) {
    card.dataset.path = work.file_path;
    const thumb = thumbNode(work);
    const old = card.querySelector(".thumb");
    if (old) old.replaceWith(thumb);
    else card.prepend(thumb);
  }
  const img = card.querySelector(".thumb img");
  if (img) img.alt = work.title;
  card.querySelector("h3").textContent = work.title;
  card.querySelector(".card-date").textContent = formatDate(work.work_date);
  setRate(card.querySelector(".rate"), ratingLabel(getStat(work.id)));
}

function parseTagsInput(value) {
  const seen = new Set();
  const result = [];
  for (const raw of String(value || "").split(",")) {
    const tag = raw.trim().replace(/^#+/, "").replace(/\s+/g, " ");
    if (!tag) continue;
    const key = normalizeText(tag);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag.slice(0, 30));
    if (result.length >= 10) break;
  }
  return result;
}

function getGalleryTags() {
  const map = new Map();
  for (const work of state.works) {
    if (!Array.isArray(work.tags)) continue;
    for (const raw of work.tags) {
      const label = String(raw || "").trim();
      if (!label) continue;
      const key = normalizeText(label);
      if (!map.has(key)) map.set(key, label);
    }
  }
  return Array.from(map.entries())
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "id"));
}

function renderTagFilters() {
  const container = $("#tag-filters");
  if (!container) return;
  const tags = getGalleryTags();
  if (!tags.length) {
    state.activeTag = null;
    container.hidden = true;
    container.replaceChildren();
    return;
  }
  if (state.activeTag && !tags.some((tag) => tag.key === state.activeTag)) {
    state.activeTag = null;
  }

  const fragment = document.createDocumentFragment();
  const makeChip = (label, key, active) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tag-chip${active ? " active" : ""}`;
    button.dataset.tag = key;
    button.setAttribute("aria-pressed", String(active));
    button.textContent = label;
    return button;
  };

  fragment.append(makeChip("Semua", "", !state.activeTag));
  for (const tag of tags) {
    fragment.append(
      makeChip(`#${tag.label}`, tag.key, state.activeTag === tag.key),
    );
  }
  container.replaceChildren(fragment);
  container.hidden = false;
}

function getVisibleWorks() {
  const list = state.activeTag
    ? state.works.filter(
        (work) =>
          Array.isArray(work.tags) &&
          work.tags.some((tag) => normalizeText(tag) === state.activeTag),
      )
    : [...state.works];

  const average = (work) => {
    const { sum, count } = getStat(work.id);
    return count ? sum / count : 0;
  };
  const sorters = {
    newest: (a, b) => (a.created_at < b.created_at ? 1 : -1),
    oldest: (a, b) => (a.created_at > b.created_at ? 1 : -1),
    rating: (a, b) =>
      average(b) - average(a) || getStat(b.id).count - getStat(a.id).count,
    title: (a, b) => a.title.localeCompare(b.title, "id"),
  };
  return list.sort(sorters[state.sort] || sorters.newest);
}

function emptyNode() {
  const element = document.createElement("p");
  element.className = "empty";
  element.textContent = state.publicProfile
    ? "Galeri ini belum memiliki karya."
    : "Belum ada karya. Tekan tombol + untuk mengunggah karya pertama.";
  return element;
}

// Render ulang grid TANPA membuat ulang kartu yang sudah ada
function renderGrid() {
  const grid = $("#gallery-grid");
  const total = state.works.length;
  renderTagFilters();
  const list = getVisibleWorks();
  grid.setAttribute("aria-busy", "false");
  $("#toolbar").hidden = total === 0;

  const alive = new Set(state.works.map((work) => work.id));
  for (const [id, card] of cardCache) {
    if (!alive.has(id)) {
      card.remove();
      cardCache.delete(id);
    }
  }

  if (!list.length) {
    grid.replaceChildren(emptyNode());
    $("#result-count").textContent = total ? `0 dari ${total} karya` : "";
    return;
  }

  const highlight = state.highlightId;
  state.highlightId = null;
  const fragment = document.createDocumentFragment();
  list.forEach((work, index) => {
    let card = cardCache.get(work.id);
    if (!card) {
      card = createCard(work);
      card.style.setProperty("--i", Math.min(index, 12));
      cardCache.set(work.id, card);
    } else {
      updateCard(card, work);
    }
    if (work.id === highlight) {
      card.classList.add("is-new");
      setTimeout(() => card.classList.remove("is-new"), 2000);
    }
    fragment.append(card);
  });
  grid.replaceChildren(fragment);
  $("#result-count").textContent = state.activeTag
    ? `${list.length} dari ${total} karya`
    : `${total} karya`;
}

function showSkeleton(count = 4) {
  const grid = $("#gallery-grid");
  grid.setAttribute("aria-busy", "true");
  grid.innerHTML = SKELETON_CARD.repeat(count);
  $("#toolbar").hidden = true;
  $("#tag-filters").hidden = true;
  $("#result-count").textContent = "";
}

function syncToolbar() {
  const button = $("#sort-button");
  if (button) button.classList.toggle("has-active", state.sort !== "newest");
  $$('#sort-popover input[name="work-sort"]').forEach((input) => {
    input.checked = input.value === state.sort;
  });
}

async function renderGallery(token) {
  const profile = activeProfile();
  const grid = $("#gallery-grid");

  if (!profile) {
    $("#gallery-name").textContent = "Galeri tidak ditemukan";
    $("#gallery-handle").textContent = "";
    $("#gallery-bio").textContent = "";
    $("#gallery-bio").hidden = true;
    $("#share-button").hidden = true;
    $("#toolbar").hidden = true;
    setLive(false);
    grid.innerHTML = '<p class="empty">Galeri tidak ditemukan.</p>';
    return;
  }

  $("#gallery-name").textContent = profile.display_name;
  $("#gallery-handle").textContent = `@${profile.username}`;
  const bioText = profile.bio?.trim() || "";
  $("#gallery-bio").textContent = bioText;
  $("#gallery-bio").hidden = !bioText;
  $("#share-button").hidden = false;
  const avatar = $("#gallery-avatar");
  avatar.hidden = !profile.avatar_path;
  if (profile.avatar_path) {
    avatar.src = getAvatarUrl(profile.avatar_path);
    avatar.alt = `Foto profil ${profile.display_name}`;
  } else {
    avatar.removeAttribute("src");
    avatar.alt = "";
  }
  $("#upload-link").hidden = Boolean(state.publicProfile);
  document.title = `${profile.display_name} · CreativSpace`;

  const cached = state.worksFor === profile.id;
  if (cached) {
    renderGrid(); // tampil seketika dari cache
    syncToolbar();
  } else {
    showSkeleton();
  }

  startLoading();
  try {
    // Jika realtime belum aktif, muat ulang diam-diam agar data tidak basi
    await ensureWorks(profile, cached && !state.live);
    if (token !== state.renderToken) return;
    renderGrid();
    syncToolbar();
    subscribeRealtime(profile.id);
  } catch (error) {
    if (token !== state.renderToken) return;
    if (!cached) grid.innerHTML = errorMarkup("Galeri gagal dimuat.");
    showToast(`Galeri gagal dimuat: ${friendlyError(error)}`, "error");
  } finally {
    stopLoading();
  }
}

/* =====================================================================
   DETAIL KARYA
   ===================================================================== */
// Tampilan karya sesuai jenis file
function detailMediaMarkup(work) {
  const kind = fileKind(work.file_path);
  const url = escapeHtml(getImageUrl(work.file_path));
  const title = escapeHtml(work.title);
  if (kind === "image")
    return `<div class="detail-art"><img class="zoomable" src="${url}" alt="${title}" decoding="async"></div>`;
  if (kind === "video")
    return `<div class="detail-art"><video src="${url}" controls playsinline preload="metadata" aria-label="${title}"></video></div>`;
  const player =
    kind === "audio"
      ? `<audio src="${url}" controls preload="metadata"></audio>`
      : "";
  return `<div class="detail-art is-file"><span class="file-badge">${escapeHtml(
    fileExt(work.file_path).toUpperCase(),
  )}</span>${player}<a class="btn-solid" href="${url}" target="_blank" rel="noopener">Buka / unduh file</a></div>`;
}

function detailTemplate(work, isOwner) {
  const stat = getStat(work.id);
  const mine = getMyScore(work.id);
  const voteNote =
    mine !== null
      ? "Terima kasih! Rating Anda sudah tersimpan."
      : "Pilih angka untuk memberi rating.";

  const stars = [1, 2, 3, 4, 5]
    .map(
      (score) =>
        `<button type="button" class="star-btn" data-vote="${score}" aria-label="Beri nilai ${score} dari 5" aria-pressed="${mine === score}" ${
          mine !== null ? "disabled" : ""
        }>${score}</button>`,
    )
    .join("");

  const tags = Array.isArray(work.tags) ? work.tags.filter(Boolean) : [];
  const metaHtml =
    work.medium || tags.length
      ? `<div class="detail-meta-list">
          ${
            work.medium
              ? `<p class="detail-medium"><strong>Medium / Alat:</strong> ${escapeHtml(work.medium)}</p>`
              : ""
          }
          ${
            tags.length
              ? `<div class="detail-tags" aria-label="Tag karya">${tags
                  .map(
                    (tag) =>
                      `<span class="detail-tag">#${escapeHtml(tag)}</span>`,
                  )
                  .join("")}</div>`
              : ""
          }
        </div>`
      : "";

  return `
    ${detailMediaMarkup(work)}
    <div class="detail-info">
      <div class="card-top">
        <h1>${escapeHtml(work.title)}</h1>
        <div class="rate-block">
          <span class="rate" data-rate>${ratingLabel(stat)}</span>
          <small data-rate-count ${stat.count ? "" : "hidden"}>dari ${stat.count} penilaian</small>
        </div>
      </div>
      <p class="muted">${escapeHtml(formatDate(work.work_date))}</p>
      ${metaHtml}
      <p class="description">${escapeHtml(work.description || "")}</p>
      ${
        isOwner
          ? ""
          : `
            <div class="vote">
              <p class="vote-title">Beri rating 1-5</p>
              <div class="stars" role="group" aria-label="Beri rating 1 sampai 5">${stars}</div>
              <p class="vote-note" id="vote-note" data-default="${mine === null ? voteNote : ""}">${voteNote}</p>
            </div>`
      }
    </div>`;
}

async function renderDetail(id, token) {
  const profile = activeProfile();
  const box = $("#work-detail");
  state.currentWorkId = id;
  $("#detail-actions").replaceChildren();

  if (!profile) {
    box.innerHTML = '<p class="empty">Galeri tidak ditemukan.</p>';
    return;
  }

  if (state.worksFor !== profile.id) {
    box.innerHTML = DETAIL_SKELETON;
    startLoading();
    try {
      await ensureWorks(profile);
    } catch (error) {
      if (token === state.renderToken) {
        box.innerHTML = errorMarkup("Detail karya gagal dimuat.");
        showToast(
          `Detail karya gagal dimuat: ${friendlyError(error)}`,
          "error",
        );
      }
      return;
    } finally {
      stopLoading();
    }
    if (token !== state.renderToken) return;
  }

  const work = state.works.find((item) => item.id === id);
  if (!work) {
    box.innerHTML = '<p class="empty">Karya ini tidak ditemukan.</p>';
    return;
  }

  document.title = `${work.title} · CreativSpace`;
  const isOwner = !state.publicProfile && Boolean(state.user);
  box.innerHTML = detailTemplate(work, isOwner);
  // Urutan tombol bawah: Edit karya | Bagikan karya | Hapus karya
  $("#detail-actions").innerHTML = isOwner
    ? '<a class="edit-button" id="edit-work" href="#/edit/' +
      encodeURIComponent(work.id) +
      '">Edit karya</a><button class="share-work-button" id="share-work" type="button">Bagikan karya</button><button class="delete-button" id="delete-work" type="button">Hapus karya</button>'
    : '<button class="share-work-button" id="share-work" type="button">Bagikan karya</button>';

  const img = box.querySelector(".detail-art img");
  if (img) {
    const markLoaded = () => img.classList.add("loaded");
    img.addEventListener("load", markLoaded, { once: true });
    img.addEventListener("error", markLoaded, { once: true });
    if (img.complete) markLoaded();
  }

  subscribeRealtime(profile.id);
}

async function deleteWork(work) {
  const confirmed = await confirmDialog({
    title: "Hapus karya ini?",
    message: `“${work.title}” akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
    confirmText: "Hapus",
    danger: true,
  });
  if (!confirmed) return;

  const button = $("#delete-work");
  if (button) setBusy(button, true, "Menghapus...");
  startLoading();
  try {
    const { data: removedFiles, error: fileError } = await state.client.storage
      .from(STORAGE_BUCKET)
      .remove([work.file_path]);
    if (fileError) throw fileError;
    if (!(removedFiles || []).some((file) => file.name === work.file_path)) {
      throw new Error("File gambar tidak dikonfirmasi terhapus.");
    }

    const { data: deletedWork, error: rowError } = await state.client
      .from("works")
      .delete()
      .eq("id", work.id)
      .select("id")
      .maybeSingle();
    if (rowError) throw rowError;
    if (!deletedWork) throw new Error("Baris karya tidak terhapus.");

    removeWorkLocally(work.id);
    showToast("Karya berhasil dihapus", "success");
    navigate("galeri");
  } catch (error) {
    showToast(`Karya gagal dihapus: ${friendlyError(error)}`, "error");
    if (button?.isConnected) setBusy(button, false);
  } finally {
    stopLoading();
  }
}

/* =====================================================================
   PROFIL
   ===================================================================== */
function updateBioCounter() {
  const bioInput = $("#artist-bio");
  const counter = $("#bio-counter");
  if (bioInput && counter) {
    counter.textContent = `${bioInput.value.length}/300`;
  }
}

function updateLinkPreview() {
  const username = $("#username").value.trim().toLowerCase();
  $("#link-preview").textContent =
    `Link Anda: creativspace/@${username || "username"}`;
}

function clearAvatarSelection() {
  state.pendingAvatarFile = null;
  if (state.avatarPreviewUrl) URL.revokeObjectURL(state.avatarPreviewUrl);
  state.avatarPreviewUrl = null;
  $("#profile-photo").value = "";
  setError("#profile-photo-error", "");
}

function showCurrentProfileAvatar() {
  const path = state.profile?.avatar_path;
  if (path) {
    $("#profile-photo-preview").src = getAvatarUrl(path);
    $("#profile-photo-preview").hidden = false;
    $("#profile-photo-placeholder").hidden = true;
  } else {
    $("#profile-photo-preview").removeAttribute("src");
    $("#profile-photo-preview").hidden = true;
    $("#profile-photo-placeholder").hidden = false;
  }
}

async function handleAvatarFile(file) {
  clearAvatarSelection();
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    showCurrentProfileAvatar();
    return setError(
      "#profile-photo-error",
      "Pilih gambar JPG, PNG, atau WebP.",
    );
  }
  if (file.size > MAX_ORIGINAL_SIZE) {
    showCurrentProfileAvatar();
    return setError("#profile-photo-error", "Ukuran file maksimal 15 MB.");
  }

  let prepared = file;
  try {
    prepared = await prepareImage(file);
  } catch {
    /* gagal kompres: pakai file asli */
  }
  if (prepared.size > MAX_IMAGE_SIZE) {
    showCurrentProfileAvatar();
    return setError(
      "#profile-photo-error",
      "Foto terlalu besar (maksimal 5 MB setelah dioptimalkan).",
    );
  }

  state.pendingAvatarFile = prepared;
  state.avatarPreviewUrl = URL.createObjectURL(prepared);
  $("#profile-photo-preview").src = state.avatarPreviewUrl;
  $("#profile-photo-preview").hidden = false;
  $("#profile-photo-placeholder").hidden = true;
}

function setUsernameStatus(message, kind = "") {
  const element = $("#username-status");
  element.textContent = message;
  element.className = `hint-small status ${kind}`.trim();
}

// Cek ketersediaan username saat mengetik (setelah berhenti mengetik 400 ms)
const checkUsernameAvailability = debounce(async () => {
  const username = $("#username").value.trim().toLowerCase();
  const ticket = ++state.usernameTicket;
  state.usernameTaken = null;
  if (!USERNAME_PATTERN.test(username)) return setUsernameStatus("");
  if (state.profile?.username === username)
    return setUsernameStatus("Ini username Anda saat ini.", "ok");

  setUsernameStatus("Memeriksa…");
  try {
    const { data, error } = await state.client
      .from("gallery_profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle();
    if (error) throw error;
    if (ticket !== state.usernameTicket) return;
    if (data && data.id !== state.user?.id) {
      state.usernameTaken = username;
      setUsernameStatus("Username sudah dipakai.", "bad");
    } else {
      setUsernameStatus("Username tersedia ✓", "ok");
    }
  } catch {
    if (ticket === state.usernameTicket) setUsernameStatus("");
  }
}, 400);

async function saveProfile(event) {
  event.preventDefault();
  const displayName = $("#display-name").value.trim();
  const username = $("#username").value.trim().toLowerCase();
  const bio = $("#artist-bio").value.trim() || null;
  const nameIsValid = displayName.length > 0;
  const usernameIsValid = USERNAME_PATTERN.test(username);
  const usernameIsFree = state.usernameTaken !== username;

  setError(
    "#display-name-error",
    nameIsValid ? "" : "Nama tampilan wajib diisi.",
  );
  setError(
    "#username-error",
    !usernameIsValid
      ? "Gunakan 3–20 huruf, angka, titik, strip, atau garis bawah."
      : usernameIsFree
        ? ""
        : "Username sudah dipakai. Coba yang lain.",
  );
  if (!nameIsValid || !usernameIsValid || !usernameIsFree) return;

  const button = event.currentTarget.querySelector('button[type="submit"]');
  setBusy(button, true, "Menyimpan...");
  let avatarPath = state.profile?.avatar_path || null;
  let uploadedAvatarPath = null;
  try {
    if (state.pendingAvatarFile) {
      uploadedAvatarPath = `${state.user.id}/${crypto.randomUUID()}-${safeFileName(
        state.pendingAvatarFile.name,
      )}`;
      const { error: uploadError } = await state.client.storage
        .from(AVATAR_BUCKET)
        .upload(uploadedAvatarPath, state.pendingAvatarFile, {
          upsert: false,
          contentType: state.pendingAvatarFile.type || "image/jpeg",
        });
      if (uploadError) throw uploadError;
      avatarPath = uploadedAvatarPath;
    }

    const includeBio = state.hasProfileBioColumn || Boolean(bio);
    const profilePayload = {
      id: state.user.id,
      username,
      display_name: displayName,
      avatar_path: avatarPath,
      ...(includeBio ? { bio } : {}),
    };
    const { data, error } = await state.client
      .from("gallery_profiles")
      .upsert(profilePayload, { onConflict: "id" })
      .select(includeBio ? PROFILE_COLUMNS : BASE_PROFILE_COLUMNS)
      .single();
    if (error) throw error;

    if (
      uploadedAvatarPath &&
      state.profile?.avatar_path &&
      state.profile.avatar_path !== uploadedAvatarPath
    ) {
      const { error: removeError } = await state.client.storage
        .from(AVATAR_BUCKET)
        .remove([state.profile.avatar_path]);
      if (removeError) {
        showToast(
          "Profil tersimpan, tetapi foto lama gagal dihapus.",
          "info",
        );
      }
    }

    state.profile = data;
    clearAvatarSelection();
    showToast("Profil tersimpan", "success");
    navigate("galeri");
  } catch (error) {
    if (uploadedAvatarPath) {
      await state.client.storage.from(AVATAR_BUCKET).remove([uploadedAvatarPath]);
    }
    const message =
      error?.code === "23505"
        ? "Username sudah dipakai."
        : isMissingColumnError(error)
          ? "Kolom bio belum tersedia di database. Jalankan file web/profile-constraints.sql di Supabase."
          : friendlyError(error);
    showToast(`Profil gagal disimpan: ${message}`, "error");
  } finally {
    setBusy(button, false);
  }
}

/* =====================================================================
   UNGGAH KARYA: pratinjau, seret-lepas, kompres gambar
   ===================================================================== */
function updateCounters() {
  $("#title-counter").textContent = `${$("#work-title").value.length}/60`;
  $("#description-counter").textContent =
    `${$("#work-description").value.length}/600`;
}

function clearImage() {
  state.imageTicket++;
  state.pendingFile = null;
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
  state.previewUrl = null;
  $("#work-image").value = "";
  $("#image-preview").className = "drop-text";
  $("#image-preview").textContent = "Pilih karya";
  $("#drop-zone").classList.remove("has-image", "is-working");
  $("#file-info").hidden = true;
}

function resetUploadForm() {
  clearImage();
  $("#upload-form").reset();
  $("#work-date").value = new Date().toISOString().slice(0, 10);
  setError("#image-error", "");
  setError("#title-error", "");
  updateCounters();
  $("#upload-button").disabled = false;
}

function showExistingWorkPreview(work) {
  const url = getImageUrl(work.file_path);
  const kind = fileKind(work.file_path);
  $("#image-preview").className = "";
  if (kind === "image") {
    $("#image-preview").innerHTML = `<img src="${escapeHtml(url)}" alt="Pratinjau karya">`;
  } else if (kind === "video") {
    $("#image-preview").innerHTML = `<video src="${escapeHtml(url)}#t=0.1" muted playsinline preload="metadata"></video>`;
  } else {
    $("#image-preview").innerHTML = `<span class="file-badge">${escapeHtml(
      fileExt(work.file_path).toUpperCase(),
    )}</span>`;
  }
  $("#drop-zone").classList.add("has-image");
  $("#file-name").textContent = "File saat ini";
  $("#file-info").hidden = false;
  $("#remove-image").hidden = true;
}

// Mengecilkan foto besar (mis. foto HP 8 MB) agar upload cepat dan hemat kuota
async function prepareImage(file) {
  if (
    file.size < COMPRESS_THRESHOLD ||
    !/^image\/(jpeg|png|webp)$/.test(file.type)
  )
    return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (!blob || blob.size >= file.size) return file; // tidak lebih kecil, pakai aslinya
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, {
    type: "image/webp",
  });
}

async function handleImageFile(file) {
  clearImage();
  setError("#image-error", "");
  if (!file) return;

  const isImage = file.type.startsWith("image/");
  const limit = isImage ? MAX_ORIGINAL_SIZE : MAX_FILE_SIZE;
  if (file.size > limit)
    return setError(
      "#image-error",
      `Ukuran file maksimal ${limit / 1024 / 1024} MB.`,
    );

  const ticket = state.imageTicket;
  $("#image-preview").textContent = "Memproses file…";
  $("#drop-zone").classList.add("is-working");

  // Hanya gambar yang dikompres; file lain diunggah apa adanya
  let prepared = file;
  if (isImage) {
    try {
      prepared = await prepareImage(file);
    } catch {
      /* gagal kompres: pakai file asli */
    }
  }
  if (ticket !== state.imageTicket) return; // pengguna sudah memilih file lain
  $("#drop-zone").classList.remove("is-working");

  if (isImage && prepared.size > MAX_IMAGE_SIZE) {
    clearImage();
    return setError(
      "#image-error",
      "Gambar terlalu besar (maksimal 5 MB setelah dioptimalkan).",
    );
  }

  state.pendingFile = prepared;
  state.previewUrl = URL.createObjectURL(prepared);
  const preview = $("#image-preview");
  preview.className = "";
  if (isImage) {
    preview.innerHTML = `<img src="${state.previewUrl}" alt="Pratinjau karya">`;
  } else if (prepared.type.startsWith("video/")) {
    preview.innerHTML = `<video src="${state.previewUrl}#t=0.1" muted playsinline preload="metadata"></video>`;
  } else {
    preview.innerHTML = `<span class="file-badge">${escapeHtml(
      fileExt(prepared.name).toUpperCase(),
    )}</span>`;
  }
  $("#drop-zone").classList.add("has-image");
  $("#file-name").textContent =
    prepared === file
      ? `${file.name} · ${formatBytes(file.size)}`
      : `${prepared.name} · ${formatBytes(prepared.size)} (dari ${formatBytes(file.size)})`;
  $("#file-info").hidden = false;
  $("#remove-image").hidden = false;
}

function safeFileName(name) {
  return name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-");
}

async function uploadWork(event) {
  event.preventDefault();
  const file = state.pendingFile;
  const title = $("#work-title").value.trim();
  const date = $("#work-date").value || null;
  const medium = $("#work-medium").value.trim() || null;
  const tags = parseTagsInput($("#work-tags").value);
  const description = $("#work-description").value.trim() || null;

  const editing = Boolean(state.editingWorkId);
  setError(
    "#image-error",
    file || editing ? "" : "Pilih karya terlebih dahulu.",
  );
  setError("#title-error", title ? "" : "Judul wajib diisi.");
  if ((!file && !editing) || !title) {
    (file ? $("#work-title") : $("#work-image")).focus();
    return;
  }

  const button = $("#upload-button");
  setBusy(button, true, editing ? "Menyimpan..." : "Mengunggah...");
  startLoading();
  const work = editing
    ? state.works.find((item) => item.id === state.editingWorkId)
    : null;
  if (editing && !work) {
    setBusy(button, false);
    stopLoading();
    showToast("Karya tidak ditemukan.", "error");
    return;
  }
  const filePath = file
    ? `${state.user.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`
    : work.file_path;
  let uploaded = false;

  try {
    if (file) {
      const { error: uploadError } = await state.client.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, file, {
          upsert: false,
          contentType: file.type || "application/octet-stream",
        });
      if (uploadError) throw uploadError;
      uploaded = true;
    }

    const includeMetadata =
      state.hasMetadataColumns || Boolean(medium || tags.length);
    const selectColumns = includeMetadata ? WORK_COLUMNS : BASE_WORK_COLUMNS;
    const basePayload = {
      title,
      work_date: date,
      description,
      file_path: filePath,
    };
    const payload = includeMetadata
      ? { ...basePayload, medium, tags }
      : basePayload;

    let row;
    if (editing) {
      const { data, error } = await state.client
        .from("works")
        .update(payload)
        .eq("id", work.id)
        .eq("owner_id", state.user.id)
        .select(selectColumns)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Karya tidak dapat diperbarui.");
      row = data;
    } else {
      const { data, error } = await state.client
        .from("works")
        .insert({
          owner_id: state.user.id,
          ...payload,
        })
        .select(selectColumns)
        .single();
      if (error) throw error;
      row = data;
    }

    if (editing && file && work.file_path !== filePath) {
      const { error: removeError } = await state.client.storage
        .from(STORAGE_BUCKET)
        .remove([work.file_path]);
      if (removeError) {
        showToast(
          "Karya tersimpan, tetapi file lama gagal dihapus.",
          "info",
        );
      }
    }

    if (editing) {
      const index = state.works.findIndex((item) => item.id === row.id);
      if (index !== -1) state.works[index] = row;
      cardCache.delete(row.id);
      showToast("Karya berhasil diperbarui", "success");
    } else {
      addWorkLocally(row);
      state.highlightId = row.id;
      showToast("Karya berhasil diunggah", "success");
    }
    navigate("galeri");
  } catch (error) {
    if (uploaded) {
      await state.client.storage.from(STORAGE_BUCKET).remove([filePath]);
    }
    const detailMessage = isMissingColumnError(error)
      ? "Kolom medium/tag belum tersedia di database. Jalankan file web/work-metadata-columns.sql di Supabase."
      : friendlyError(error);
    showToast(
      `Karya gagal ${editing ? "diperbarui" : "diunggah"}: ${detailMessage}`,
      "error",
    );
  } finally {
    setBusy(button, false);
    stopLoading();
  }
}

/* =====================================================================
   ROUTER UTAMA (dengan transisi halaman)
   ===================================================================== */
const PAGE_TITLES = {
  masuk: "Masuk · CreativSpace",
  profil: "Profil · CreativSpace",
  unggah: "Unggah karya · CreativSpace",
  edit: "Edit karya · CreativSpace",
};

async function renderRoute() {
  const token = ++state.renderToken;
  const { route, id } = parseHash();
  const isPublic = Boolean(getPublicUsername());
  let targetRoute = route;

  if (isPublic) {
    if (!["galeri", "karya"].includes(route)) targetRoute = "galeri";
  } else if (!state.user) {
    targetRoute = "masuk";
  } else if (!state.profile) {
    targetRoute = "profil";
  } else if (route === "edit") {
    targetRoute = "unggah";
  } else if (!["galeri", "karya", "unggah", "edit", "profil"].includes(route)) {
    targetRoute = "galeri";
  }

  const editMode = route === "edit" && targetRoute === "unggah";
  if (!editMode && targetRoute !== route) {
    location.hash = `#/${targetRoute}`;
    return;
  }

  const previous = state.activeRoute;
  if (previous === "galeri" && targetRoute !== "galeri")
    state.galleryScroll = window.scrollY;
  state.activeRoute = targetRoute;

  const swapPage = () => {
    document.body.classList.toggle("is-masuk", targetRoute === "masuk");
    $("#menu-wrap").hidden =
      isPublic || !state.user || targetRoute === "profil";
    $$(".page").forEach((page) =>
      page.classList.toggle(
        "active",
        page.dataset.route.split(" ").includes(targetRoute),
      ),
    );
    if (PAGE_TITLES[targetRoute])
      document.title =
        route === "edit" ? PAGE_TITLES.edit : PAGE_TITLES[targetRoute];
    closeMenu();
    closeSortPopover();
  };

  // Transisi halus antar halaman (jika browser mendukung)
  if (
    document.startViewTransition &&
    previous &&
    previous !== targetRoute &&
    !reducedMotion.matches
  ) {
    const transition = document.startViewTransition(swapPage);
    await transition.updateCallbackDone.catch(() => {});
  } else {
    swapPage();
  }
  if (token !== state.renderToken) return;

  let restoreScroll = 0;

  if (targetRoute === "profil") {
    $("#profile-back-link").hidden = !state.profile;
    setUsernameStatus("");
    setError("#display-name-error", "");
    setError("#username-error", "");
    if (state.profile) {
      $("#display-name").value = state.profile.display_name;
      $("#username").value = state.profile.username;
      $("#artist-bio").value = state.profile.bio || "";
      showCurrentProfileAvatar();
    } else {
      $("#artist-bio").value = "";
    }
    updateBioCounter();
    updateLinkPreview();
  }

  if (targetRoute === "unggah") {
    if (route === "edit") {
      state.editingWorkId = id;
      resetUploadForm();
      $("#work-form-title").textContent = "Edit karya";
      $("#upload-button").textContent = "Simpan perubahan";
      if (state.worksFor !== state.profile.id) {
        startLoading();
        try {
          await ensureWorks(state.profile);
        } catch (error) {
          showToast(`Karya gagal dimuat: ${friendlyError(error)}`, "error");
          navigate("galeri");
          return;
        } finally {
          stopLoading();
        }
      }
      if (token !== state.renderToken) return;
      const work = state.works.find((item) => item.id === id);
      if (!work) {
        showToast("Karya tidak ditemukan.", "error");
        navigate("galeri");
        return;
      }
      $("#work-title").value = work.title;
      $("#work-date").value = work.work_date || "";
      $("#work-medium").value = work.medium || "";
      $("#work-tags").value = Array.isArray(work.tags)
        ? work.tags.join(", ")
        : "";
      $("#work-description").value = work.description || "";
      showExistingWorkPreview(work);
      updateCounters();
    } else {
      state.editingWorkId = null;
      resetUploadForm();
      $("#work-form-title").textContent = "Unggah karya";
      $("#upload-button").textContent = "Unggah";
      $("#remove-image").hidden = false;
    }
  }

  if (targetRoute === "galeri") {
    if (previous === "karya") restoreScroll = state.galleryScroll;
    const pending = renderGallery(token); // bagian sinkronnya (cache) langsung tampil
    window.scrollTo(0, restoreScroll);
    await pending;
    return;
  }

  window.scrollTo(0, 0);
  if (targetRoute === "karya") await renderDetail(id, token);
}

/* =====================================================================
   SESI LOGIN
   ===================================================================== */
async function handleSession(session, redirectExistingUserToGallery = false) {
  const user = session?.user || null;
  if (user?.id !== state.user?.id) resetGalleryState(); // ganti akun: buang data lama
  state.user = user;
  state.profile = null;

  if (!user) {
    state.publicProfile = null;
    await renderRoute();
    return;
  }

  try {
    state.profile = await getProfileForUser(user.id);

    if (
      redirectExistingUserToGallery &&
      state.profile &&
      ["", "masuk", "profil"].includes(parseHash().route)
    ) {
      navigate("galeri");
      return;
    }
    await renderRoute();
  } catch (error) {
    showToast(`Profil gagal dimuat: ${friendlyError(error)}`, "error");
  }
}

async function startApp() {
  if (!window.supabase) {
    showToast(
      "Gagal memuat Supabase. Periksa koneksi internet Anda.",
      "error",
      8000,
    );
    return;
  }
  state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  if (document.startViewTransition)
    document.documentElement.classList.add("has-vt");

  startLoading();
  try {
    const publicUsername = getPublicUsername();
    if (publicUsername) {
      state.publicProfile = await fetchProfileBy("username", publicUsername);
      await renderRoute();
    } else {
      const { data, error } = await state.client.auth.getSession();
      if (error) throw error;
      await handleSession(data.session, true);
    }
  } catch (error) {
    showToast(`Aplikasi gagal dimuat: ${friendlyError(error)}`, "error");
  } finally {
    stopLoading();
  }

  state.client.auth.onAuthStateChange((event, session) => {
    if (getPublicUsername()) return;
    const sameUser = session?.user?.id && session.user.id === state.user?.id;
    // Supabase memicu event ini juga saat tab kembali aktif / token diperbarui.
    // Jika pengguna sama, abaikan supaya form yang sedang diisi tidak ter-reset.
    if (sameUser && event !== "USER_UPDATED") {
      state.user = session.user;
      return;
    }
    handleSession(session).catch((error) =>
      showToast(`Akun gagal dimuat: ${friendlyError(error)}`, "error"),
    );
  });
}

/* =====================================================================
   EVENT LISTENER
   ===================================================================== */
// --- Login / keluar ---
$("#google-sign-in").addEventListener("click", async () => {
  const button = $("#google-sign-in");
  const label = $("#google-button-label");
  button.disabled = true;
  button.classList.add("is-busy");
  label.textContent = "Menghubungkan ke Google...";
  try {
    const redirectTo = new URL(location.pathname, location.origin).toString();
    const { error } = await state.client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw error;
  } catch (error) {
    showToast(`Gagal masuk dengan Google: ${friendlyError(error)}`, "error");
    button.disabled = false;
    button.classList.remove("is-busy");
    label.textContent = "Masuk dengan Google";
  }
});

$("#logout-button").addEventListener("click", async () => {
  closeMenu();
  const confirmed = await confirmDialog({
    title: "Keluar dari CreativSpace?",
    message: "Anda perlu masuk lagi dengan Google untuk mengelola galeri.",
    confirmText: "Keluar",
  });
  if (!confirmed) return;
  startLoading();
  const { error } = await state.client.auth.signOut();
  stopLoading();
  if (error) showToast(`Gagal keluar: ${friendlyError(error)}`, "error");
  else showToast("Anda telah keluar", "success");
});

// --- Menu ---
$("#menu-button").addEventListener("click", (event) => {
  event.stopPropagation();
  const open = $("#menu").hidden;
  $("#menu").hidden = !open;
  $("#menu-button").setAttribute("aria-expanded", String(open));
});

document.addEventListener("click", (event) => {
  if (!$("#menu-wrap").contains(event.target)) closeMenu();
  if (!$("#sort-wrap").contains(event.target)) closeSortPopover();
  if (event.target.closest("[data-retry]")) renderRoute();
});

// --- Bagikan galeri / karya ---
function openShareDialog({ url, title, desc, toast, shareText }) {
  state.shareContext = { url, title, desc, toast, shareText };
  $("#share-title").textContent = title;
  $("#share-desc").textContent = desc;
  $("#share-url").value = url;
  $("#share-native").hidden = !navigator.share;
  $("#share-dialog").showModal();
}

$("#share-button").addEventListener("click", () => {
  const profile = activeProfile();
  if (!profile) return;
  openShareDialog({
    url: getPublicGalleryUrl(profile.username),
    title: "Bagikan galeri",
    desc: "Siapa pun yang memiliki tautan ini dapat melihat dan menilai karya di galeri ini.",
    toast: "Tautan galeri disalin",
    shareText: `Lihat galeri ${profile.display_name} di CreativSpace`,
  });
});

$("#share-url").addEventListener("focus", (event) => event.target.select());
$("#share-close").addEventListener("click", () => $("#share-dialog").close());
$("#share-copy").addEventListener("click", async () => {
  const input = $("#share-url");
  try {
    await navigator.clipboard.writeText(input.value);
  } catch {
    input.select();
    document.execCommand("copy");
  }
  showToast(state.shareContext?.toast || "Tautan disalin", "success");
});
$("#share-native").addEventListener("click", () =>
  navigator
    .share({
      title: state.shareContext?.title || "CreativSpace",
      text: state.shareContext?.shareText || "Lihat di CreativSpace",
      url: $("#share-url").value,
    })
    .catch(() => {}),
);

// --- Urutkan & filter tag ---
$("#sort-button").addEventListener("click", (event) => {
  event.stopPropagation();
  if ($("#sort-popover").hidden) openSortPopover();
  else closeSortPopover();
});
$("#sort-close").addEventListener("click", closeSortPopover);
$("#sort-popover").addEventListener("change", (event) => {
  const radio = event.target.closest('input[name="work-sort"]');
  if (radio) state.draftSort = radio.value;
});
$("#sort-reset").addEventListener("click", () => {
  state.sort = "newest";
  state.draftSort = "newest";
  renderGrid();
  syncToolbar();
  closeSortPopover();
});
$("#sort-apply").addEventListener("click", () => {
  state.sort = state.draftSort;
  renderGrid();
  syncToolbar();
  closeSortPopover();
});
$("#tag-filters").addEventListener("click", (event) => {
  const chip = event.target.closest(".tag-chip");
  if (!chip) return;
  const tag = chip.dataset.tag || null;
  state.activeTag = state.activeTag === tag ? null : tag;
  renderGrid();
});

// --- Detail karya (satu listener untuk semua tombol di dalamnya) ---
const detailBox = $("#work-detail");
detailBox.addEventListener("click", (event) => {
  const vote = event.target.closest("[data-vote]");
  if (vote && !vote.disabled)
    return submitRating(state.currentWorkId, Number(vote.dataset.vote));

  const image = event.target.closest(".detail-art img");
  if (image) openLightbox(image.src, image.alt);
});
detailBox.addEventListener("mouseover", (event) => {
  const star = event.target.closest(".star-btn");
  if (star && !star.disabled) previewStars(Number(star.dataset.vote));
});
detailBox.addEventListener("mouseout", (event) => {
  if (!event.relatedTarget?.closest?.(".stars")) previewStars(0);
});
detailBox.addEventListener("focusin", (event) => {
  const star = event.target.closest(".star-btn");
  if (star && !star.disabled) previewStars(Number(star.dataset.vote));
});
detailBox.addEventListener("focusout", () => previewStars(0));

// --- Tombol aksi di bagian bawah halaman detail ---
$("#detail-actions").addEventListener("click", (event) => {
  const work = state.works.find((item) => item.id === state.currentWorkId);
  if (!work) return;
  if (event.target.closest("#share-work")) {
    const profile = activeProfile();
    if (!profile) return;
    openShareDialog({
      url: getPublicWorkUrl(profile.username, work.id),
      title: "Bagikan karya",
      desc: "Siapa pun yang memiliki tautan ini dapat membuka dan menilai karya ini.",
      toast: "Tautan karya disalin",
      shareText: `Lihat karya “${work.title}” di CreativSpace`,
    });
    return;
  }
  if (event.target.closest("#delete-work")) deleteWork(work);
});

// --- Profil ---
$("#profile-form").addEventListener("submit", saveProfile);
$("#profile-photo").addEventListener("change", (event) =>
  handleAvatarFile(event.target.files[0]),
);
$("#username").addEventListener("input", () => {
  updateLinkPreview();
  setError("#username-error", "");
  checkUsernameAvailability();
});
$("#display-name").addEventListener("input", () =>
  setError("#display-name-error", ""),
);
$("#artist-bio").addEventListener("input", updateBioCounter);

// --- Unggah ---
$("#upload-form").addEventListener("submit", uploadWork);
$("#work-image").addEventListener("change", (event) =>
  handleImageFile(event.target.files[0]),
);
$("#remove-image").addEventListener("click", () => {
  clearImage();
  if (state.editingWorkId) {
    const work = state.works.find((item) => item.id === state.editingWorkId);
    if (work) showExistingWorkPreview(work);
  }
  setError("#image-error", "");
});
$("#work-title").addEventListener("input", () => {
  updateCounters();
  if ($("#work-title").value.trim()) setError("#title-error", "");
});
$("#work-description").addEventListener("input", updateCounters);

const dropZone = $("#drop-zone");
["dragenter", "dragover"].forEach((type) =>
  dropZone.addEventListener(type, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragover");
  }),
);
["dragleave", "drop"].forEach((type) =>
  dropZone.addEventListener(type, () =>
    dropZone.classList.remove("is-dragover"),
  ),
);
dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  if (file) handleImageFile(file);
});

// --- Keyboard ---
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!$("#menu").hidden) {
    closeMenu();
    $("#menu-button").focus();
  }
  if (!$("#sort-popover").hidden) {
    closeSortPopover();
    $("#sort-button").focus();
  }
});

window.addEventListener("hashchange", renderRoute);
window.addEventListener("beforeunload", () => {
  if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
});

startApp();
