// Replace these with the Project URL and anon/public key from Supabase Project Settings > API.
const SUPABASE_URL = "https://xanxnmsqtreibtkweoch.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_llyzZ8A00-imLxHZL0AVzg_QLXb5V7i";
const STORAGE_BUCKET = "works";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const elements = {
  notice: document.querySelector("#notice"),
  setupPanel: document.querySelector("#setup-panel"),
  authPanel: document.querySelector("#auth-panel"),
  profilePanel: document.querySelector("#profile-panel"),
  dashboard: document.querySelector("#dashboard"),
  publicGallery: document.querySelector("#public-gallery"),
  signOut: document.querySelector("#sign-out"),
  shareLink: document.querySelector("#share-link"),
  authForm: document.querySelector("#auth-form"),
  authSubmit: document.querySelector("#auth-submit"),
  loginTab: document.querySelector("#login-tab"),
  signupTab: document.querySelector("#signup-tab"),
  profileForm: document.querySelector("#profile-form"),
  uploadForm: document.querySelector("#upload-form"),
  myWorks: document.querySelector("#my-works"),
  publicWorks: document.querySelector("#public-works"),
};

let supabaseClient;
let currentUser;
let currentProfile;
let authMode = "login";

function showNotice(message, type) {
  elements.notice.textContent = message;
  elements.notice.className = `notice visible ${type || ""}`;
}

function hideNotice() {
  elements.notice.textContent = "";
  elements.notice.className = "notice";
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

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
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

function safeFileName(name) {
  return name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-");
}

function formatDate(value) {
  if (!value) return "Tanggal tidak dicantumkan";
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(date);
}

async function loadMyWorks() {
  const { data, error } = await supabaseClient
    .from("works")
    .select(
      "id, owner_id, title, work_date, description, file_path, created_at",
    )
    .eq("owner_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) throw error;
  await renderWorks(elements.myWorks, data || [], true);
  document.querySelector("#my-work-count").textContent =
    `${(data || []).length} karya`;
}

async function loadPublicGallery(username) {
  elements.publicGallery.hidden = false;
  elements.dashboard.hidden = true;
  elements.authPanel.hidden = true;
  elements.profilePanel.hidden = true;

  const { data: profile, error: profileError } = await supabaseClient
    .from("gallery_profiles")
    .select("id, username, display_name")
    .eq("username", username)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile) {
    document.querySelector("#public-gallery-title").textContent =
      "Galeri tidak ditemukan";
    elements.publicWorks.replaceChildren(
      makeElement("p", "empty-state", "Username ini belum memiliki galeri."),
    );
    document.querySelector("#public-work-count").textContent = "";
    return;
  }

  document.querySelector("#public-gallery-title").textContent =
    `Galeri ${profile.display_name}`;
  const { data: works, error: worksError } = await supabaseClient
    .from("works")
    .select(
      "id, owner_id, title, work_date, description, file_path, created_at",
    )
    .eq("owner_id", profile.id)
    .order("created_at", { ascending: false });

  if (worksError) throw worksError;
  const items = works || [];
  await renderWorks(elements.publicWorks, items, false);
  document.querySelector("#public-work-count").textContent =
    `${items.length} karya`;
}

async function renderWorks(container, works, isOwner) {
  container.replaceChildren();
  if (works.length === 0) {
    container.append(
      makeElement(
        "p",
        "empty-state",
        isOwner
          ? "Belum ada karya. Unggah karya pertamamu di atas."
          : "Galeri ini belum memiliki karya.",
      ),
    );
    return;
  }

  const workIds = works.map((work) => work.id);
  const { data: ratings, error } = await supabaseClient
    .from("ratings")
    .select("work_id, score")
    .in("work_id", workIds);
  if (error) throw error;

  const ratingByWork = new Map();
  for (const rating of ratings || []) {
    const values = ratingByWork.get(rating.work_id) || [];
    values.push(rating.score);
    ratingByWork.set(rating.work_id, values);
  }

  for (const work of works) {
    const card = makeElement("article", "work-card");
    const { data: image } = supabaseClient.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(work.file_path);
    const img = makeElement("img", "work-image");
    img.src = image.publicUrl;
    img.alt = `Karya: ${work.title}`;
    img.loading = "lazy";
    img.addEventListener(
      "error",
      () => {
        img.alt = "Gambar tidak dapat dimuat";
        img.classList.add("image-error");
      },
      { once: true },
    );

    const content = makeElement("div", "work-content");
    content.append(
      makeElement("h3", "", work.title),
      makeElement("p", "work-meta", formatDate(work.work_date)),
      makeElement(
        "p",
        "work-description",
        work.description || "Tidak ada deskripsi.",
      ),
    );

    const scores = ratingByWork.get(work.id) || [];
    const average = scores.length
      ? (
          scores.reduce((total, score) => total + score, 0) / scores.length
        ).toFixed(1)
      : "—";
    const ratingLine = makeElement("div", "rating-line");
    ratingLine.append(
      makeElement(
        "span",
        "rating-summary",
        `★ ${average} · ${scores.length} rating`,
      ),
    );

    if (!isOwner) {
      const form = makeElement("form", "rating-form");
      const select = makeElement("select");
      select.setAttribute("aria-label", `Pilih rating untuk ${work.title}`);
      select.required = true;
      select.append(new Option("Nilai", ""));
      for (let score = 1; score <= 5; score++) {
        select.append(new Option(`${score} bintang`, String(score)));
      }
      const submit = makeElement("button", "rating-button", "Kirim");
      submit.type = "submit";
      form.append(select, submit);
      if (localStorage.getItem(`creativspace-rated-${work.id}`)) {
        select.disabled = true;
        submit.disabled = true;
        submit.textContent = "Sudah dinilai";
      }
      form.addEventListener("submit", (event) =>
        submitRating(event, work.id, select, submit),
      );
      ratingLine.append(form);
    }

    content.append(ratingLine);
    if (isOwner) {
      const remove = makeElement("button", "delete-button", "Hapus karya");
      remove.type = "button";
      remove.addEventListener("click", () => deleteWork(work, remove));
      content.append(remove);
    }
    card.append(img, content);
    container.append(card);
  }
}

async function submitRating(event, workId, select, button) {
  event.preventDefault();
  hideNotice();
  setBusy(button, true, "Mengirim...");
  try {
    const { error } = await supabaseClient.from("ratings").insert({
      work_id: workId,
      voter_key: getVoterKey(),
      score: Number(select.value),
    });
    if (error) throw error;
    localStorage.setItem(`creativspace-rated-${workId}`, "true");
    showNotice("Terima kasih, ratingmu sudah tersimpan.", "success");
    const username = new URLSearchParams(location.search).get("user");
    if (username) await loadPublicGallery(username);
  } catch (error) {
    showNotice(`Rating gagal disimpan: ${error.message}`, "error");
    setBusy(button, false);
  }
}

async function deleteWork(work, button) {
  if (!window.confirm(`Hapus karya "${work.title}"?`)) return;
  hideNotice();
  setBusy(button, true, "Menghapus...");
  try {
    const { data: removedFiles, error: fileError } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .remove([work.file_path]);
    if (fileError) throw fileError;

    const fileWasRemoved = (removedFiles || []).some(
      file => file.name === work.file_path,
    );
    if (!fileWasRemoved) {
      throw new Error(
        "Supabase Storage tidak mengonfirmasi penghapusan gambar. Pastikan policy SELECT dan DELETE untuk bucket 'works' sudah dibuat, lalu coba lagi.",
      );
    }

    const { data: deletedWork, error: rowError } = await supabaseClient
      .from("works")
      .delete()
      .eq("id", work.id)
      .select("id")
      .maybeSingle();
    if (rowError) throw rowError;
    if (!deletedWork) {
      throw new Error(
        "Gambar berhasil dihapus, tetapi baris karya tidak terhapus. Periksa policy DELETE pada tabel works.",
      );
    }

    showNotice("Karya dan file gambarnya berhasil dihapus.", "success");
    await loadMyWorks();
  } catch (error) {
    showNotice(`Karya gagal dihapus: ${error.message}`, "error");
    setBusy(button, false);
  }
}

async function saveProfile(event) {
  event.preventDefault();
  hideNotice();
  const button = elements.profileForm.querySelector("button[type='submit']");
  setBusy(button, true, "Menyimpan...");
  try {
    const username = document
      .querySelector("#username")
      .value.trim()
      .toLowerCase();
    const displayName = document.querySelector("#display-name").value.trim();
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
    showNotice("Profil tersimpan. Link galeri siap dibagikan.", "success");
    await showDashboard();
  } catch (error) {
    showNotice(`Profil gagal disimpan: ${error.message}`, "error");
  } finally {
    setBusy(button, false);
  }
}

async function uploadWork(event) {
  event.preventDefault();
  hideNotice();
  const button = elements.uploadForm.querySelector("button[type='submit']");
  const file = document.querySelector("#work-image").files[0];
  if (!file) {
    showNotice("Pilih file gambar terlebih dahulu.", "error");
    return;
  }
  if (!file.type.startsWith("image/")) {
    showNotice("File yang dipilih harus berupa gambar.", "error");
    return;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    showNotice("Ukuran gambar maksimal 5 MB.", "error");
    return;
  }

  setBusy(button, true, "Mengunggah...");
  hideNotice();
  const filePath = `${currentUser.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  let uploadCompleted = false;
  try {
    const { error: uploadError } = await supabaseClient.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, { upsert: false, contentType: file.type });
    if (uploadError) throw uploadError;
    uploadCompleted = true;

    const { error: insertError } = await supabaseClient.from("works").insert({
      owner_id: currentUser.id,
      title: document.querySelector("#work-title").value.trim(),
      work_date: document.querySelector("#work-date").value || null,
      description:
        document.querySelector("#work-description").value.trim() || null,
      file_path: filePath,
    });
    if (insertError) throw insertError;

    elements.uploadForm.reset();
    showNotice("Karya berhasil diunggah.", "success");
    await loadMyWorks();
  } catch (error) {
    if (uploadCompleted) {
      const { error: cleanupError } = await supabaseClient.storage
        .from(STORAGE_BUCKET)
        .remove([filePath]);
      if (cleanupError) {
        showNotice(
          `Data karya gagal disimpan (${error.message}) dan file sementara belum terhapus (${cleanupError.message}).`,
          "error",
        );
      } else {
        showNotice(`Karya gagal disimpan: ${error.message}`, "error");
      }
    } else {
      showNotice(`Gambar gagal diunggah: ${error.message}`, "error");
    }
  } finally {
    setBusy(button, false);
  }
}

async function showDashboard() {
  elements.authPanel.hidden = true;
  elements.publicGallery.hidden = true;
  elements.profilePanel.hidden = Boolean(currentProfile);
  elements.dashboard.hidden = !currentProfile;
  elements.signOut.hidden = false;
  elements.shareLink.hidden = !currentProfile;

  if (!currentProfile) return;

  document.querySelector("#username").value = currentProfile.username;
  document.querySelector("#display-name").value = currentProfile.display_name;
  document.querySelector("#my-gallery-title").textContent =
    `Karya ${currentProfile.display_name}`;
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("user", currentProfile.username);
  elements.shareLink.href = url.toString();
  await loadMyWorks();
}

async function handleSession(session) {
  currentUser = session ? session.user : null;
  currentProfile = null;
  elements.signOut.hidden = !currentUser;

  if (!currentUser) {
    elements.dashboard.hidden = true;
    elements.profilePanel.hidden = true;
    elements.shareLink.hidden = true;
    if (!new URLSearchParams(location.search).has("user"))
      elements.authPanel.hidden = false;
    return;
  }

  const { data, error } = await supabaseClient
    .from("gallery_profiles")
    .select("id, username, display_name")
    .eq("id", currentUser.id)
    .maybeSingle();
  if (error) throw error;
  currentProfile = data;
  await showDashboard();
}

async function handleAuth(event) {
  event.preventDefault();
  hideNotice();
  setBusy(elements.authSubmit, true, "Memproses...");
  const email = document.querySelector("#email").value.trim();
  const password = document.querySelector("#password").value;
  try {
    if (authMode === "signup") {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
      });
      if (error) throw error;
      if (!data.session) {
        showNotice(
          "Akun dibuat. Periksa email untuk konfirmasi, lalu masuk dengan akun tersebut.",
          "success",
        );
      } else {
        showNotice(
          "Akun berhasil dibuat. Lengkapi profil galerimu.",
          "success",
        );
        await handleSession(data.session);
      }
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      await handleSession(data.session);
      showNotice("Berhasil masuk.", "success");
    }
  } catch (error) {
    showNotice(`Proses akun gagal: ${error.message}`, "error");
  } finally {
    setBusy(elements.authSubmit, false);
  }
}

function setAuthMode(mode) {
  authMode = mode;
  const isLogin = mode === "login";
  elements.loginTab.classList.toggle("active", isLogin);
  elements.signupTab.classList.toggle("active", !isLogin);
  elements.loginTab.setAttribute("aria-selected", String(isLogin));
  elements.signupTab.setAttribute("aria-selected", String(!isLogin));
  elements.authSubmit.textContent = isLogin ? "Masuk" : "Buat akun";
  document.querySelector("#password").autocomplete = isLogin
    ? "current-password"
    : "new-password";
}

async function startApp() {
  if (
    SUPABASE_URL.includes("PASTE_YOUR") ||
    SUPABASE_ANON_KEY.includes("PASTE_YOUR")
  ) {
    elements.setupPanel.hidden = false;
    elements.authPanel.hidden = true;
    return;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
  );
  const username = new URLSearchParams(location.search).get("user");
  if (username) {
    try {
      await loadPublicGallery(username.toLowerCase());
    } catch (error) {
      showNotice(`Galeri gagal dimuat: ${error.message}`, "error");
    }
  } else {
    elements.authPanel.hidden = false;
    try {
      const { data, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      await handleSession(data.session);
    } catch (error) {
      showNotice(`Sesi gagal dimuat: ${error.message}`, "error");
    }
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleSession(session).catch((error) =>
      showNotice(`Akun gagal dimuat: ${error.message}`, "error"),
    );
  });
}

elements.authForm.addEventListener("submit", handleAuth);
elements.loginTab.addEventListener("click", () => setAuthMode("login"));
elements.signupTab.addEventListener("click", () => setAuthMode("signup"));
elements.profileForm.addEventListener("submit", saveProfile);
elements.uploadForm.addEventListener("submit", uploadWork);
elements.signOut.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) showNotice(`Gagal keluar: ${error.message}`, "error");
  else {
    elements.publicGallery.hidden = true;
    elements.authPanel.hidden = false;
    hideNotice();
  }
});
elements.shareLink.addEventListener("click", async (event) => {
  event.preventDefault();
  try {
    await navigator.clipboard.writeText(elements.shareLink.href);
    showNotice("Link galeri berhasil disalin.", "success");
  } catch (error) {
    showNotice(
      `Tidak bisa menyalin link otomatis. Salin alamat ini: ${elements.shareLink.href}`,
      "error",
    );
  }
});

startApp();
