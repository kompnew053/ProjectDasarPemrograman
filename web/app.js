const SUPABASE_URL = "https://xanxnmsqtreibtkweoch.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_llyzZ8A00-imLxHZL0AVzg_QLXb5V7i";
const STORAGE_BUCKET = "works";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const USERNAME_PATTERN = /^[a-z0-9_.-]{3,20}$/;

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const escapeHtml = value =>
  String(value ?? "").replace(
    /[&<>"']/g,
    character =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );

let supabaseClient;
let currentUser = null;
let currentProfile = null;
let publicProfile = null;
let currentWorks = [];
let currentWorkId = null;
let pendingImage = null;
let toastTimer;

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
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
    button.textContent = busyText;
  } else {
    button.disabled = false;
    button.textContent = button.dataset.originalText || button.textContent;
    delete button.dataset.originalText;
  }
}

function getPublicUsername() {
  return new URLSearchParams(location.search).get("user")?.toLowerCase() || null;
}

function getPublicGalleryUrl(username) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("user", username);
  return url.toString();
}

function getVoterKey() {
  const keyName = "creativspace-voter-key";
  let key = localStorage.getItem(keyName);
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem(keyName, key);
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
  return supabaseClient.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data
    .publicUrl;
}

function closeMenu() {
  $("#menu").hidden = true;
  $("#menu-button").setAttribute("aria-expanded", "false");
}

function parseHash() {
  const [route = "", id = ""] = location.hash
    .replace(/^#\/?/, "")
    .split("/");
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

async function getProfileForUser(userId) {
  const { data, error } = await supabaseClient
    .from("gallery_profiles")
    .select("id, username, display_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function loadWorks(profileId) {
  const { data, error } = await supabaseClient
    .from("works")
    .select(
      "id, owner_id, title, work_date, description, file_path, created_at",
    )
    .eq("owner_id", profileId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  currentWorks = data || [];
}

async function loadRatings() {
  if (currentWorks.length === 0) return new Map();
  const { data, error } = await supabaseClient
    .from("ratings")
    .select("work_id, score")
    .in(
      "work_id",
      currentWorks.map(work => work.id),
    );
  if (error) throw error;

  const ratings = new Map();
  for (const rating of data || []) {
    const scores = ratings.get(rating.work_id) || [];
    scores.push(rating.score);
    ratings.set(rating.work_id, scores);
  }
  return ratings;
}

function ratingLabel(scores) {
  if (!scores.length) return "Belum dinilai";
  const average =
    scores.reduce((total, score) => total + score, 0) / scores.length;
  return `★ ${average.toFixed(1).replace(".", ",")}`;
}

async function renderGallery() {
  const profile = publicProfile || currentProfile;
  if (!profile) return;

  $("#gallery-name").textContent = profile.display_name;
  $("#gallery-handle").textContent = `@${profile.username}`;
  $("#upload-link").hidden = Boolean(publicProfile);

  try {
    await loadWorks(profile.id);
    const ratings = await loadRatings();
    const grid = $("#gallery-grid");

    if (currentWorks.length === 0) {
      grid.innerHTML = `<p class="empty">${
        publicProfile
          ? "Galeri ini belum memiliki karya."
          : "Belum ada karya. Tekan tombol + untuk mengunggah karya pertama."
      }</p>`;
      return;
    }

    grid.innerHTML = currentWorks
      .map(work => {
        const scores = ratings.get(work.id) || [];
        return `
          <a class="card" href="#/karya/${encodeURIComponent(work.id)}">
            <div class="thumb">
              <img src="${escapeHtml(getImageUrl(work.file_path))}" alt="${escapeHtml(work.title)}" loading="lazy">
            </div>
            <div class="card-meta">
              <div class="card-top">
                <h3>${escapeHtml(work.title)}</h3>
                <span class="rate">${ratingLabel(scores)}</span>
              </div>
              <p>${escapeHtml(formatDate(work.work_date))}</p>
            </div>
          </a>`;
      })
      .join("");
  } catch (error) {
    showToast(`Galeri gagal dimuat: ${error.message}`);
  }
}

async function renderDetail() {
  const profile = publicProfile || currentProfile;
  if (!profile) {
    $("#work-detail").innerHTML =
      '<p class="empty">Galeri tidak ditemukan.</p>';
    return;
  }

  let work;
  let scores = [];
  try {
    await loadWorks(profile.id);
    work = currentWorks.find(item => item.id === currentWorkId);
    if (!work) {
      $("#work-detail").innerHTML =
        '<p class="empty">Karya ini tidak ditemukan.</p>';
      return;
    }

    const ratings = await loadRatings();
    scores = ratings.get(work.id) || [];
  } catch (error) {
    $("#work-detail").innerHTML =
      '<p class="empty">Detail karya gagal dimuat.</p>';
    showToast(`Detail karya gagal dimuat: ${error.message}`);
    return;
  }

  const isOwner = !publicProfile && Boolean(currentUser);
  const alreadyRated = localStorage.getItem(
    `creativspace-rated-${work.id}`,
  );

  $("#work-detail").innerHTML = `
    <div class="detail-art">
      <img src="${escapeHtml(getImageUrl(work.file_path))}" alt="${escapeHtml(work.title)}">
    </div>
    <div class="detail-info">
      <div class="card-top">
        <h1>${escapeHtml(work.title)}</h1>
        <div class="rate-block">
          <span class="rate">${ratingLabel(scores)}</span>
          ${scores.length ? `<small>dari ${scores.length} penilaian</small>` : ""}
        </div>
      </div>
      <p class="muted">${escapeHtml(formatDate(work.work_date))}</p>
      <p class="description">${escapeHtml(work.description || "")}</p>
      ${
        isOwner
          ? '<button class="delete-button" id="delete-work" type="button">Hapus karya</button>'
          : `
            <div class="vote">
              <p class="vote-title">Beri rating 1-5</p>
              <div class="stars" role="group" aria-label="Beri rating 1 sampai 5">
                ${[1, 2, 3, 4, 5]
                  .map(
                    score =>
                      `<button type="button" class="star-btn" data-vote="${score}" ${
                        alreadyRated ? "disabled" : ""
                      }>${score}</button>`,
                  )
                  .join("")}
              </div>
              <p class="vote-note">${
                alreadyRated
                  ? "Terima kasih! Rating Anda sudah tersimpan."
                  : "Pilih angka untuk memberi rating."
              }</p>
            </div>`
      }
    </div>`;

  $("#work-detail").querySelectorAll("[data-vote]").forEach(button => {
    button.addEventListener("click", () =>
      submitRating(work.id, Number(button.dataset.vote)),
    );
  });
  $("#delete-work")?.addEventListener("click", () => deleteWork(work));
}

async function submitRating(workId, score) {
  try {
    const { error } = await supabaseClient.from("ratings").insert({
      work_id: workId,
      voter_key: getVoterKey(),
      score,
    });
    if (error) throw error;
    localStorage.setItem(`creativspace-rated-${workId}`, "true");
    showToast("Rating Anda tersimpan");
    await renderDetail();
  } catch (error) {
    showToast(`Rating gagal disimpan: ${error.message}`);
  }
}

async function deleteWork(work) {
  if (!window.confirm(`Hapus karya "${work.title}"?`)) return;
  try {
    const { data: removedFiles, error: fileError } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .remove([work.file_path]);
    if (fileError) throw fileError;
    if (!(removedFiles || []).some(file => file.name === work.file_path)) {
      throw new Error("File gambar tidak dikonfirmasi terhapus.");
    }

    const { data: deletedWork, error: rowError } = await supabaseClient
      .from("works")
      .delete()
      .eq("id", work.id)
      .select("id")
      .maybeSingle();
    if (rowError) throw rowError;
    if (!deletedWork) throw new Error("Baris karya tidak terhapus.");

    showToast("Karya berhasil dihapus");
    navigate("galeri");
  } catch (error) {
    showToast(`Karya gagal dihapus: ${error.message}`);
  }
}

function updateLinkPreview() {
  const username = $("#username").value.trim().toLowerCase();
  $("#link-preview").textContent = `Link Anda: creativspace/@${username || "username"}`;
}

async function saveProfile(event) {
  event.preventDefault();
  const displayName = $("#display-name").value.trim();
  const username = $("#username").value.trim().toLowerCase();
  const nameIsValid = displayName.length > 0;
  const usernameIsValid = USERNAME_PATTERN.test(username);

  setError(
    "#display-name-error",
    nameIsValid ? "" : "Nama tampilan wajib diisi.",
  );
  setError(
    "#username-error",
    usernameIsValid
      ? ""
      : "Gunakan 3–20 huruf, angka, titik, strip, atau garis bawah.",
  );
  if (!nameIsValid || !usernameIsValid) return;

  const button = event.currentTarget.querySelector('button[type="submit"]');
  setBusy(button, true, "Menyimpan...");
  try {
    const { data, error } = await supabaseClient
      .from("gallery_profiles")
      .upsert(
        { id: currentUser.id, username, display_name: displayName },
        { onConflict: "id" },
      )
      .select("id, username, display_name")
      .single();
    if (error) throw error;
    currentProfile = data;
    showToast("Profil tersimpan");
    navigate("galeri");
  } catch (error) {
    showToast(`Profil gagal disimpan: ${error.message}`);
  } finally {
    setBusy(button, false);
  }
}

function resetUploadForm() {
  pendingImage = null;
  $("#upload-form").reset();
  $("#work-date").value = new Date().toISOString().slice(0, 10);
  $("#image-preview").className = "drop-text";
  $("#image-preview").textContent = "Pilih karya";
  setError("#image-error", "");
  setError("#title-error", "");
  $("#upload-button").disabled = false;
}

function safeFileName(name) {
  return name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-");
}

async function uploadWork(event) {
  event.preventDefault();
  const file = $("#work-image").files[0];
  const title = $("#work-title").value.trim();
  const date = $("#work-date").value || null;
  const description = $("#work-description").value.trim() || null;

  setError("#image-error", file ? "" : "Pilih karya terlebih dahulu.");
  setError("#title-error", title ? "" : "Judul wajib diisi.");
  if (!file || !title) return;
  if (!file.type.startsWith("image/")) {
    setError("#image-error", "File yang dipilih harus berupa gambar.");
    return;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    setError("#image-error", "Ukuran gambar maksimal 5 MB.");
    return;
  }

  const button = $("#upload-button");
  setBusy(button, true, "Mengunggah...");
  const filePath = `${currentUser.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  let uploaded = false;

  try {
    const { error: uploadError } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, { upsert: false, contentType: file.type });
    if (uploadError) throw uploadError;
    uploaded = true;

    const { error: insertError } = await supabaseClient.from("works").insert({
      owner_id: currentUser.id,
      title,
      work_date: date,
      description,
      file_path: filePath,
    });
    if (insertError) throw insertError;

    showToast("Karya berhasil diunggah");
    navigate("galeri");
  } catch (error) {
    if (uploaded) {
      await supabaseClient.storage.from(STORAGE_BUCKET).remove([filePath]);
    }
    showToast(`Karya gagal diunggah: ${error.message}`);
  } finally {
    setBusy(button, false);
  }
}

async function renderRoute() {
  const { route, id } = parseHash();
  const publicUsername = getPublicUsername();
  const isPublic = Boolean(publicUsername);
  let targetRoute = route;

  if (isPublic) {
    if (!["galeri", "karya"].includes(route)) targetRoute = "galeri";
  } else if (!currentUser) {
    targetRoute = "masuk";
  } else if (!currentProfile) {
    targetRoute = "profil";
  } else if (!["galeri", "karya", "unggah", "profil"].includes(route)) {
    targetRoute = "galeri";
  }

  if (targetRoute !== route) {
    location.hash = `#/${targetRoute}`;
    return;
  }

  document.body.classList.toggle("is-masuk", targetRoute === "masuk");
  $("#menu-wrap").hidden = isPublic || !currentUser;
  $$(".page").forEach(page =>
    page.classList.toggle("active", page.dataset.route === targetRoute),
  );
  closeMenu();

  if (targetRoute === "profil" && currentProfile) {
    $("#display-name").value = currentProfile.display_name;
    $("#username").value = currentProfile.username;
    updateLinkPreview();
  }

  if (targetRoute === "galeri") {
    await renderGallery();
  }

  if (targetRoute === "karya") {
    currentWorkId = id;
    await renderDetail();
  }

  if (targetRoute === "unggah") resetUploadForm();
  window.scrollTo(0, 0);
}

async function handleSession(session) {
  currentUser = session?.user || null;
  currentProfile = null;

  if (!currentUser) {
    publicProfile = null;
    await renderRoute();
    return;
  }

  try {
    currentProfile = await getProfileForUser(currentUser.id);
    await renderRoute();
  } catch (error) {
    showToast(`Profil gagal dimuat: ${error.message}`);
  }
}

async function startApp() {
  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
  );

  const publicUsername = getPublicUsername();
  if (publicUsername) {
    try {
      const { data, error } = await supabaseClient
        .from("gallery_profiles")
        .select("id, username, display_name")
        .eq("username", publicUsername)
        .maybeSingle();
      if (error) throw error;
      publicProfile = data;
      if (!publicProfile) {
        $("#gallery-grid").innerHTML =
          '<p class="empty">Galeri tidak ditemukan.</p>';
      }
      await renderRoute();
    } catch (error) {
      showToast(`Galeri gagal dimuat: ${error.message}`);
    }
  } else {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) {
      showToast(`Sesi gagal dimuat: ${error.message}`);
    } else {
      await handleSession(data.session);
    }
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (!getPublicUsername()) {
      handleSession(session).catch(error =>
        showToast(`Akun gagal dimuat: ${error.message}`),
      );
    }
  });
}

$("#google-sign-in").addEventListener("click", async () => {
  const button = $("#google-sign-in");
  const label = $("#google-button-label");
  button.disabled = true;
  label.textContent = "Menghubungkan ke Google...";
  try {
    const redirectTo = new URL(location.pathname, location.origin).toString();
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw error;
  } catch (error) {
    showToast(`Gagal masuk dengan Google: ${error.message}`);
    button.disabled = false;
    label.textContent = "Masuk dengan Google";
  }
});

$("#profile-form").addEventListener("submit", saveProfile);
$("#username").addEventListener("input", updateLinkPreview);
$("#upload-form").addEventListener("submit", uploadWork);
$("#work-image").addEventListener("change", event => {
  const file = event.target.files[0];
  setError("#image-error", "");
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    $("#image-preview").className = "";
    $("#image-preview").innerHTML = `<img src="${reader.result}" alt="Pratinjau karya">`;
  };
  reader.onerror = () =>
    setError("#image-error", "File ini tidak bisa dibuka. Pilih gambar lain.");
  reader.readAsDataURL(file);
});

$("#menu-button").addEventListener("click", event => {
  event.stopPropagation();
  const open = $("#menu").hidden;
  $("#menu").hidden = !open;
  $("#menu-button").setAttribute("aria-expanded", String(open));
});

document.addEventListener("click", event => {
  if (!$("#menu-wrap").contains(event.target)) closeMenu();
});

$("#share-button").addEventListener("click", async () => {
  closeMenu();
  const url = getPublicGalleryUrl(currentProfile.username);
  try {
    await navigator.clipboard.writeText(url);
    showToast("Tautan galeri disalin");
  } catch {
    showToast(url);
  }
});

$("#logout-button").addEventListener("click", async () => {
  closeMenu();
  const { error } = await supabaseClient.auth.signOut();
  if (error) showToast(`Gagal keluar: ${error.message}`);
});

window.addEventListener("hashchange", renderRoute);
startApp();
