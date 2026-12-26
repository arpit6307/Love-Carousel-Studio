/*
 * Love Admin - Mobile-First Studio Logic
 * Features:
 * - Email/Password + Forgot Password + Google Sign-In + Error Shake
 * - Bottom 5-tab navigation (Home, Photos, Song, Text, Style)
 * - Publish confirm sheet + Confetti celebration
 * - Save mini heart animation + Debounced auto-save
 * - Photo bottom sheet editor + Reorder + Delete Undo toast + Upload Retry
 * - Song pre-upload size warning + inline player
 * - Ready theme presets (Lavender, Rose, Midnight)
 * - Instant real-time Live Preview sync
 */

import {
  DEFAULT_SITE_DATA,
  FONT_OPTIONS,
  READY_THEMES,
  MAX_SLIDES,
  MIN_SLIDES,
  cloneData,
  generateId,
  normalizeSiteData,
  optimizeCloudinaryUrl
} from "./defaults.js";
import {
  isFirebaseConfigured,
  observeAuth,
  loginAdmin,
  loginWithGoogle,
  resetAdminPassword,
  logoutAdmin,
  fetchLiveSite,
  fetchDraftSite,
  saveDraftSite,
  publishLiveSite,
  fetchCloudinaryConfig,
  saveCloudinaryConfig,
  fetchPublishHistory,
  fetchProposalResponses,
  deleteProposalResponse,
  formatTimestamp
} from "./firebase.js";
import { uploadToCloudinary, formatBytes } from "./upload.js";

const $ = (id) => document.getElementById(id);

let draftData = cloneData(DEFAULT_SITE_DATA);
let liveSnapshot = null;
let savedDraftStr = "";
let lastPublishedAt = null;
let cloudinaryCfg = { cloudName: "oio2efzd", preset: "Love Carousel Saas" };
let currentUser = null;
let activeTab = "dashboard";
let editingSlideIndex = -1;
let replaceTargetIndex = -1;
let pendingAudioFile = null;
let lastFailedUpload = null;
let autoSaveTimer = null;
let dragSourceIndex = null;
let undoSnapshot = null;

/* ---------- Fun FX: Confetti & Mini Heart ---------- */
function fireConfetti() {
  const layer = $("fxLayer");
  const colors = ["#ff2e88", "#a855f7", "#34d399", "#fbbf24", "#60a5fa", "#f472b6"];
  for (let i = 0; i < 42; i++) {
    const piece = document.createElement("div");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.top = "-14px";
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
    piece.style.animationDuration = `${(1.2 + Math.random() * 0.8).toFixed(2)}s`;
    layer.appendChild(piece);
    setTimeout(() => piece.remove(), 2200);
  }
}

function popHeart() {
  const h = document.createElement("div");
  h.className = "save-heart";
  h.textContent = "💖";
  $("fxLayer").appendChild(h);
  setTimeout(() => h.remove(), 950);
}

/* ---------- Toast (with optional Undo button) ---------- */
function showToast(msg, { error = false, undo = null, duration = 3500 } = {}) {
  const el = document.createElement("div");
  el.className = `toast${error ? " error" : ""}`;
  const span = document.createElement("span");
  span.textContent = msg;
  el.appendChild(span);
  if (typeof undo === "function") {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-undo";
    btn.textContent = "Undo";
    btn.addEventListener("click", () => {
      undo();
      el.remove();
    });
    el.appendChild(btn);
  }
  $("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), duration);
}

/* ---------- Confirm Bottom Sheet ---------- */
function askConfirm({ title = "Publish changes?", message = "Visitors ko ab naye changes dikhenge.", okText = "Publish karo" }) {
  return new Promise((resolve) => {
    $("confirmTitle").textContent = title;
    $("confirmMessage").textContent = message;
    $("confirmOkBtn").textContent = okText;
    $("confirmSheet").classList.remove("hidden");
    const done = (val) => {
      $("confirmSheet").classList.add("hidden");
      $("confirmOkBtn").removeEventListener("click", onOk);
      $("confirmCancelBtn").removeEventListener("click", onCancel);
      resolve(val);
    };
    const onOk = () => done(true);
    const onCancel = () => done(false);
    $("confirmOkBtn").addEventListener("click", onOk);
    $("confirmCancelBtn").addEventListener("click", onCancel);
  });
}

/* ---------- Real-Time Live Preview Sync ---------- */
function pushPreview(extra = {}) {
  const frame = $("previewFrame");
  if (!frame?.contentWindow) return;
  const targetOrigin = window.location.origin === "null" ? "*" : window.location.origin;
  const showProp = activeTab === "proposal";
  try {
    frame.contentWindow.postMessage(
      {
        type: "LOVE_CAROUSEL_PREVIEW",
        payload: draftData,
        previewProposal: Boolean(extra.previewProposal ?? showProp),
        slideIndex: typeof extra.slideIndex === "number" ? extra.slideIndex : -1
      },
      targetOrigin
    );
  } catch (err) {
    console.warn("Preview sync skipped:", err);
  }
}

/* ---------- Change Counting & Auto-Save ---------- */
function comparable(data) {
  const c = cloneData(data);
  delete c.updatedAt;
  return JSON.stringify(c);
}

function countChanges() {
  if (!liveSnapshot) return 0;
  let count = 0;
  ["general", "slides", "song", "birthday", "footer", "theme", "effects", "extra"].forEach((k) => {
    if (JSON.stringify(draftData[k]) !== JSON.stringify(liveSnapshot[k])) count += 1;
  });
  return count;
}

function setChecklistItem(id, ok, text) {
  const el = $(id);
  if (!el) return;
  el.innerHTML = "";
  const dot = document.createElement("span");
  dot.className = `chk-dot ${ok ? "ok" : "warn"}`;
  const span = document.createElement("span");
  span.textContent = text;
  el.appendChild(dot);
  el.appendChild(span);
}

function updateHomeStats() {
  const vis = draftData.slides.filter((s) => s.visible !== false).length;
  const cloudReady = Boolean(cloudinaryCfg.cloudName && cloudinaryCfg.preset);
  $("homeLastPublish").textContent = `Last publish: ${formatTimestamp(lastPublishedAt)}`;
  $("homeMediaCount").textContent = `${vis} photos`;
  $("homeSongCount").textContent = draftData.song.url ? "1 song" : "No song";
  const changes = countChanges();
  if (changes > 0) {
    $("homeChangesTitle").textContent = `${changes} badlav baaki`;
    $("homeChangesSub").textContent = "Draft mein saved";
  } else {
    $("homeChangesTitle").textContent = "Sab synced hai";
    $("homeChangesSub").textContent = "Live aur draft same hain";
  }
  setChecklistItem("chkFirebase", isFirebaseConfigured(), isFirebaseConfigured() ? "Firebase connected" : "Firebase not configured");
  setChecklistItem("chkAuth", Boolean(currentUser), currentUser ? `Signed in as ${currentUser.email}` : "Admin not signed in");
  setChecklistItem("chkCloudinary", cloudReady, cloudReady ? "Cloudinary configured" : "Cloudinary missing (Style tab)");
  setChecklistItem("chkSlides", vis >= MIN_SLIDES, `${vis} visible photo card(s)`);
}

function markChanged(previewExtra = {}) {
  updateHomeStats();
  pushPreview(previewExtra);
  updateCharCounts();
  if (!currentUser || !isFirebaseConfigured()) return;
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(async () => {
    if (comparable(draftData) === savedDraftStr) return;
    try {
      await saveDraftSite(draftData);
      savedDraftStr = comparable(draftData);
      const pill = $("autoSavePill");
      pill.textContent = "Saved";
      pill.classList.remove("hidden");
      setTimeout(() => pill.classList.add("hidden"), 1800);
    } catch {
      // silent auto-save retry on manual save
    }
  }, 1500);
}

function updateCharCounts() {
  $("cntHeader").textContent = `${($("genHeaderText").value || "").length}`;
  $("cntProposalTitle").textContent = `${($("bdayTitle").value || "").length}`;
  $("cntLoveMsg").textContent = `${($("bdayMessage").value || "").length}`;
}

/* ---------- Navigation (9 Tabs) ---------- */
const TAB_TITLES = {
  dashboard: "Dashboard",
  general: "General",
  photos: "Photos",
  song: "Song",
  proposal: "Proposal",
  footer: "Footer",
  design: "Design",
  effects: "Effects",
  extra: "Extra"
};
function setMobileDrawer(open) {
  const drawer = $("adminNavDrawer");
  const backdrop = $("drawerBackdrop");
  const btn = $("mobileMenuBtn");
  drawer?.classList.toggle("open", open);
  backdrop?.classList.toggle("hidden", !open);
  btn?.setAttribute("aria-expanded", String(open));
}

function switchTab(tab) {
  activeTab = tab;
  $("topbarTitle").textContent = TAB_TITLES[tab] || "Admin";
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === tab));
  $("editorPane").scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "smooth" });
  setMobileDrawer(false);
  if (tab === "proposal") renderTriggerSlideOptions();
  pushPreview();
}
document.querySelectorAll(".tab-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
$("dashGoPhotosBtn")?.addEventListener("click", () => switchTab("photos"));
$("dashGoExtraBtn")?.addEventListener("click", () => switchTab("extra"));
$("mobileMenuBtn")?.addEventListener("click", () => setMobileDrawer(true));
$("closeDrawerBtn")?.addEventListener("click", () => setMobileDrawer(false));
$("drawerBackdrop")?.addEventListener("click", () => setMobileDrawer(false));
$("drawerLogoutBtn")?.addEventListener("click", () => logoutAdmin());
$("topbarPreviewBtn")?.addEventListener("click", () => { $("previewPane").classList.add("open"); pushPreview(); });

/* ---------- Login (Email + Forgot Password + Google + Shake) ---------- */
function shakeLogin(msg) {
  const card = $("loginCard");
  $("loginError").textContent = msg;
  $("loginError").classList.remove("hidden");
  $("loginSuccess").classList.add("hidden");
  card.classList.remove("shake");
  void card.offsetWidth;
  card.classList.add("shake");
}

$("togglePasswordBtn").addEventListener("click", () => {
  const inp = $("loginPassword");
  inp.type = inp.type === "password" ? "text" : "password";
});

$("forgotPasswordBtn").addEventListener("click", async () => {
  try {
    await resetAdminPassword($("loginEmail").value);
    $("loginError").classList.add("hidden");
    $("loginSuccess").textContent = "Password reset link aapke email par bhej diya gaya hai.";
    $("loginSuccess").classList.remove("hidden");
  } catch (err) {
    shakeLogin(err.message || "Email enter karke dubara try karein.");
  }
});

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").classList.add("hidden");
  $("loginSuccess").classList.add("hidden");
  const btn = $("loginSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Logging in…";
  try {
    await loginAdmin($("loginEmail").value, $("loginPassword").value);
  } catch (err) {
    shakeLogin(err.code === "auth/invalid-credential" ? "Email ya password galat hai." : (err.message || "Login fail hua."));
  } finally {
    btn.disabled = false;
    btn.textContent = "Login";
  }
});

$("googleLoginBtn").addEventListener("click", async () => {
  $("loginError").classList.add("hidden");
  $("googleLoginBtn").disabled = true;
  try {
    await loginWithGoogle();
  } catch (err) {
    shakeLogin(err.code === "auth/popup-closed-by-user" ? "Google login popup band ho gaya." : (err.message || "Google login fail hua."));
  } finally {
    $("googleLoginBtn").disabled = false;
  }
});

/* ---------- Load Data ---------- */
async function loadData() {
  try {
    const [live, draft, cloud] = await Promise.all([
      fetchLiveSite().catch(() => null),
      fetchDraftSite().catch(() => null),
      fetchCloudinaryConfig().catch(() => cloudinaryCfg)
    ]);
    cloudinaryCfg = cloud || cloudinaryCfg;
    liveSnapshot = live ? normalizeSiteData(live) : cloneData(DEFAULT_SITE_DATA);
    draftData = draft ? normalizeSiteData(draft) : cloneData(liveSnapshot);
    lastPublishedAt = live?.updatedAt || null;
    savedDraftStr = comparable(draftData);
    populateForms();
    updateHomeStats();
    pushPreview();
    loadResponses();
  } catch (err) {
    showToast(`Data load fail: ${err.message}`, { error: true });
  }
}

async function loadResponses() {
  const box = $("responsesList");
  if (!box) return;
  try {
    const items = await fetchProposalResponses(10);
    box.innerHTML = "";
    if (!items.length) {
      box.innerHTML = '<p class="muted">Abhi tak koi response nahi aaya hai. Jaise hi woh "Yes!" dabayengi, exact time aur device yahan dikhega.</p>';
      return;
    }
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "response-row";
      const meta = document.createElement("div");
      meta.className = "response-meta";
      const title = document.createElement("strong");
      title.textContent = `${item.name || "She"} said YES!`;
      const sub = document.createElement("span");
      sub.textContent = `${formatTimestamp(item.answeredAt)} • ${item.device || "Unknown"}`;
      meta.appendChild(title);
      meta.appendChild(sub);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn btn-ghost btn-sm";
      del.textContent = "Clear";
      del.addEventListener("click", async () => {
        try {
          await deleteProposalResponse(item.id);
          loadResponses();
        } catch (err) {
          showToast(`Clear failed: ${err.message}`, { error: true });
        }
      });

      row.appendChild(meta);
      row.appendChild(del);
      box.appendChild(row);
    });
  } catch (err) {
    box.innerHTML = `<p class="muted">Could not load responses: ${err.message}</p>`;
  }
}

$("refreshResponsesBtn")?.addEventListener("click", loadResponses);

/* ---------- Populate Forms ---------- */
function populateFontSelects() {
  ["headingFont", "bodyFont"].forEach((id) => {
    const sel = $(id);
    sel.innerHTML = "";
    FONT_OPTIONS.forEach((f) => {
      const o = document.createElement("option");
      o.value = f.value;
      o.textContent = f.label;
      sel.appendChild(o);
    });
  });
}

function populateForms() {
  $("genTabTitle").value = draftData.general.tabTitle || "";
  $("genHeaderText").value = draftData.general.headerText || "";
  $("genName").value = draftData.general.name || "";
  $("genEmoji").value = draftData.general.emoji || "";
  $("genFaviconUrl").value = draftData.general.faviconUrl || "";

  $("bdayEnabled").checked = draftData.birthday.enabled !== false;
  $("bdayTitle").value = draftData.birthday.title || "";
  $("bdayMessage").value = draftData.birthday.message || "";
  $("bdayYesText").value = draftData.birthday.yesText || "Yes! 💕";
  $("bdayYesReply").value = draftData.birthday.yesReply || "";
  $("bdayCloseText").value = draftData.birthday.closeText || "Close";
  $("bdayDelay").value = String(draftData.birthday.delaySec ?? 5);
  $("bdayDelayVal").textContent = `${draftData.birthday.delaySec ?? 5} sec`;
  renderTriggerSlideOptions();

  $("footerVisible").checked = draftData.footer.visible !== false;
  $("footerText").value = draftData.footer.text || "";
  $("footerName").value = draftData.footer.name || "";

  $("songUrl").value = draftData.song.url || "";
  $("adminAudioPreview").src = draftData.song.url || "song.mp3";
  $("songCardName").textContent = draftData.song.title || "song.mp3";
  $("songTitle").value = draftData.song.title || "";
  $("songPlayText").value = draftData.song.playText || "Play Music";
  $("songPauseText").value = draftData.song.pauseText || "Pause Music";
  const vol = Math.round((draftData.song.volume ?? 0.7) * 100);
  $("songVolume").value = String(vol);
  $("songVolumeVal").textContent = `${vol}%`;
  $("songLoop").checked = draftData.song.loop !== false;
  $("songShowTitle").checked = Boolean(draftData.song.showTitle);

  $("darkBg1").value = draftData.theme.dark.bg1 || "#000000";
  $("darkBg2").value = draftData.theme.dark.bg2 || "#220033";
  $("darkText").value = draftData.theme.dark.text || "#ffffff";
  $("darkHighlight").value = draftData.theme.dark.highlight || "#ff2e88";
  $("headingFont").value = draftData.theme.headingFont || "Playfair Display";
  $("bodyFont").value = draftData.theme.bodyFont || "Roboto";
  $("captionSize").value = String(draftData.theme.captionSize || 24);
  $("captionSizeVal").textContent = `${draftData.theme.captionSize || 24}px`;

  $("snowOn").checked = draftData.effects.snow.on !== false;
  $("snowColor").value = draftData.effects.snow.color || "#f0abfc";
  $("snowRate").value = String(draftData.effects.snow.rate || 150);
  $("snowRateVal").textContent = `${draftData.effects.snow.rate || 150}ms`;
  $("heartsOn").checked = draftData.effects.hearts.on !== false;
  $("heartsEmoji").value = draftData.effects.hearts.emoji || "❤️";
  $("heartsCount").value = String(draftData.effects.hearts.count || 5);
  $("heartsCountVal").textContent = String(draftData.effects.hearts.count || 5);
  $("shakeOn").checked = draftData.effects.shake !== false;
  $("fireworksOn").checked = draftData.effects.fireworks.on !== false;
  $("fireworksDuration").value = String(draftData.effects.fireworks.durationSec || 20);
  $("fireworksDurationVal").textContent = `${draftData.effects.fireworks.durationSec || 20} sec`;

  $("menuTitleInput").value = draftData.extra?.menuTitle || "Our Little World";
  renderMenuLinks();
  $("countdownEnabled").checked = Boolean(draftData.extra?.countdown?.enabled);
  $("countdownUnlockAt").value = draftData.extra?.countdown?.unlockAt || "";
  $("countdownTitleInput").value = draftData.extra?.countdown?.title || "";
  $("countdownMsgInput").value = draftData.extra?.countdown?.message || "";

  $("cloudName").value = cloudinaryCfg.cloudName || "";
  $("cloudPreset").value = cloudinaryCfg.preset || "";

  renderSlidesList();
  updateCharCounts();
}

/* ---------- Photos Tab (Inline Full-Card Editor + Drag/Arrow Reorder + Undo) ---------- */
function renderSlidesList() {
  const list = $("slidesList");
  list.innerHTML = "";
  $("slideLimitHint").textContent = `${draftData.slides.length} / ${MAX_SLIDES} cards • Drag to reorder`;

  draftData.slides.forEach((slide, idx) => {
    const card = document.createElement("div");
    card.className = `slide-card-full${slide.visible === false ? " is-hidden" : ""}`;
    card.draggable = true;
    card.addEventListener("dragstart", () => { dragSourceIndex = idx; card.classList.add("dragging"); });
    card.addEventListener("dragend", () => { dragSourceIndex = null; card.classList.remove("dragging"); });
    card.addEventListener("dragover", (e) => e.preventDefault());
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      if (dragSourceIndex === null || dragSourceIndex === idx) return;
      const [moved] = draftData.slides.splice(dragSourceIndex, 1);
      draftData.slides.splice(idx, 0, moved);
      dragSourceIndex = null;
      renderSlidesList();
      renderTriggerSlideOptions();
      markChanged({ slideIndex: idx });
    });

    const thumbCol = document.createElement("div");
    thumbCol.className = "slide-thumb-col";
    const img = document.createElement("img");
    img.className = "slide-thumb-lg";
    img.src = optimizeCloudinaryUrl(slide.imageUrl, 240) || "";
    img.alt = slide.alt || `Slide ${idx + 1}`;
    const dragHint = document.createElement("span");
    dragHint.className = "drag-hint";
    dragHint.textContent = "⋮⋮ Drag";
    thumbCol.appendChild(img);
    thumbCol.appendChild(dragHint);

    const body = document.createElement("div");
    body.className = "slide-card-body";

    const topRow = document.createElement("div");
    topRow.className = "slide-top-row";
    const badge = document.createElement("span");
    badge.className = "card-badge";
    badge.textContent = `Card ${String(idx + 1).padStart(2, "0")}`;

    const actions = document.createElement("div");
    actions.className = "slide-action-btns";

    const mkBtn = (label, cls, fn, disabled = false) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener("click", fn);
      return b;
    };

    actions.appendChild(mkBtn("↑", "mini-arrow", () => {
      [draftData.slides[idx - 1], draftData.slides[idx]] = [draftData.slides[idx], draftData.slides[idx - 1]];
      renderSlidesList();
      markChanged({ slideIndex: idx - 1 });
    }, idx === 0));
    actions.appendChild(mkBtn("↓", "mini-arrow", () => {
      [draftData.slides[idx + 1], draftData.slides[idx]] = [draftData.slides[idx], draftData.slides[idx + 1]];
      renderSlidesList();
      markChanged({ slideIndex: idx + 1 });
    }, idx >= draftData.slides.length - 1));
    actions.appendChild(mkBtn(slide.visible === false ? "Show" : "Hide", "btn btn-surface btn-xs", () => {
      const visCount = draftData.slides.filter((x) => x.visible !== false).length;
      if (slide.visible !== false && visCount <= MIN_SLIDES) {
        showToast("Kam se kam 1 photo visible rehni chahiye.", { error: true });
        return;
      }
      slide.visible = slide.visible === false;
      renderSlidesList();
      markChanged();
    }));
    actions.appendChild(mkBtn("Replace", "btn btn-surface btn-xs", () => {
      replaceTargetIndex = idx;
      $("replaceSlideFileInput").click();
    }));
    actions.appendChild(mkBtn("Delete", "btn btn-danger-soft btn-xs", () => {
      if (draftData.slides.length <= MIN_SLIDES) {
        showToast("Kam se kam 1 photo card zaroori hai.", { error: true });
        return;
      }
      undoSnapshot = cloneData(draftData.slides);
      draftData.slides.splice(idx, 1);
      renderSlidesList();
      renderTriggerSlideOptions();
      markChanged();
      showToast(`Card ${String(idx + 1).padStart(2, "0")} hata diya`, {
        undo: () => {
          if (undoSnapshot) {
            draftData.slides = undoSnapshot;
            undoSnapshot = null;
            renderSlidesList();
            renderTriggerSlideOptions();
            markChanged();
            showToast("Photo wapas aa gayi!");
          }
        },
        duration: 5000
      });
    }));

    topRow.appendChild(badge);
    topRow.appendChild(actions);

    const capInput = document.createElement("input");
    capInput.type = "text";
    capInput.placeholder = "Caption shown on photo…";
    capInput.value = slide.caption || "";
    capInput.addEventListener("focus", () => pushPreview({ slideIndex: idx }));
    capInput.addEventListener("input", () => {
      slide.caption = capInput.value;
      markChanged({ slideIndex: idx });
    });

    const subGrid = document.createElement("div");
    subGrid.className = "slide-sub-grid";
    const altInput = document.createElement("input");
    altInput.type = "text";
    altInput.placeholder = "Alt text (accessibility)";
    altInput.value = slide.alt || "";
    altInput.addEventListener("input", () => {
      slide.alt = altInput.value;
      markChanged();
    });
    const urlInput = document.createElement("input");
    urlInput.type = "url";
    urlInput.placeholder = "Image URL (https://…)";
    urlInput.value = slide.imageUrl || "";
    urlInput.addEventListener("input", () => {
      slide.imageUrl = urlInput.value.trim();
      img.src = optimizeCloudinaryUrl(slide.imageUrl, 240) || "";
      markChanged({ slideIndex: idx });
    });
    subGrid.appendChild(altInput);
    subGrid.appendChild(urlInput);

    body.appendChild(topRow);
    body.appendChild(capInput);
    body.appendChild(subGrid);

    card.appendChild(thumbCol);
    card.appendChild(body);
    list.appendChild(card);
  });
}

function openPhotoSheet(idx) {
  editingSlideIndex = idx;
  const s = draftData.slides[idx];
  if (!s) return;
  $("sheetTitle").textContent = `Card ${String(idx + 1).padStart(2, "0")}`;
  $("sheetThumb").src = optimizeCloudinaryUrl(s.imageUrl, 600) || "";
  $("sheetCaption").value = s.caption || "";
  $("sheetAlt").value = s.alt || "";
  $("sheetUrl").value = s.imageUrl || "";
  $("sheetToggleVisBtn").textContent = s.visible === false ? "Show" : "Hide";
  $("photoSheet").classList.remove("hidden");
  pushPreview({ slideIndex: idx });
}

function closePhotoSheet() {
  $("photoSheet").classList.add("hidden");
  editingSlideIndex = -1;
}

$("closeSheetBtn").addEventListener("click", closePhotoSheet);
$("sheetCaption").addEventListener("input", () => {
  if (editingSlideIndex < 0) return;
  draftData.slides[editingSlideIndex].caption = $("sheetCaption").value;
  renderSlidesList();
  markChanged({ slideIndex: editingSlideIndex });
});
$("sheetAlt").addEventListener("input", () => {
  if (editingSlideIndex < 0) return;
  draftData.slides[editingSlideIndex].alt = $("sheetAlt").value;
  markChanged();
});
$("sheetUrl").addEventListener("input", () => {
  if (editingSlideIndex < 0) return;
  draftData.slides[editingSlideIndex].imageUrl = $("sheetUrl").value.trim();
  $("sheetThumb").src = optimizeCloudinaryUrl($("sheetUrl").value.trim(), 600) || "";
  renderSlidesList();
  markChanged({ slideIndex: editingSlideIndex });
});
$("sheetReplaceBtn").addEventListener("click", () => {
  if (editingSlideIndex < 0) return;
  replaceTargetIndex = editingSlideIndex;
  $("replaceSlideFileInput").click();
});
$("sheetToggleVisBtn").addEventListener("click", () => {
  if (editingSlideIndex < 0) return;
  const s = draftData.slides[editingSlideIndex];
  const visCount = draftData.slides.filter((x) => x.visible !== false).length;
  if (s.visible !== false && visCount <= MIN_SLIDES) {
    showToast("Kam se kam 1 photo visible rehni chahiye.", { error: true });
    return;
  }
  s.visible = s.visible === false;
  $("sheetToggleVisBtn").textContent = s.visible === false ? "Show" : "Hide";
  renderSlidesList();
  markChanged();
});
$("sheetDeleteBtn").addEventListener("click", () => {
  if (editingSlideIndex < 0) return;
  if (draftData.slides.length <= MIN_SLIDES) {
    showToast("Kam se kam 1 photo card zaroori hai.", { error: true });
    return;
  }
  undoSnapshot = cloneData(draftData.slides);
  draftData.slides.splice(editingSlideIndex, 1);
  closePhotoSheet();
  renderSlidesList();
  renderTriggerSlideOptions();
  markChanged();
  showToast("Photo hata di gayi", {
    undo: () => {
      if (undoSnapshot) {
        draftData.slides = undoSnapshot;
        undoSnapshot = null;
        renderSlidesList();
        renderTriggerSlideOptions();
        markChanged();
        showToast("Photo wapas aa gayi!");
      }
    },
    duration: 5000
  });
});
$("sheetDoneBtn").addEventListener("click", () => {
  closePhotoSheet();
  popHeart();
  showToast("Photo updated!");
});

/* ---------- Upload with Progress + Retry ---------- */
function showUploadProgress(label, pct, errMsg = "") {
  $("uploadWrap").classList.remove("hidden");
  $("uploadLabel").textContent = label;
  $("uploadPct").textContent = `${pct}%`;
  $("uploadBar").style.width = `${pct}%`;
  $("uploadErrorRow").classList.toggle("hidden", !errMsg);
  $("uploadErrorMsg").textContent = errMsg;
}

async function runImageUpload(files) {
  const list = Array.from(files || []);
  if (!list.length) return;
  const remain = MAX_SLIDES - draftData.slides.length;
  if (remain <= 0) { showToast(`Limit ${MAX_SLIDES} photos poori ho chuki hai.`, { error: true }); return; }
  for (let i = 0; i < Math.min(list.length, remain); i++) {
    const file = list[i];
    try {
      showUploadProgress(`Uploading ${file.name}…`, 0);
      const res = await uploadToCloudinary(file, "image", cloudinaryCfg, (p) => showUploadProgress(`Uploading ${file.name}…`, p));
      draftData.slides.push({ id: generateId("slide"), imageUrl: res.url, publicId: res.publicId, caption: "", alt: file.name.replace(/\.[^.]+$/, ""), visible: true });
      lastFailedUpload = null;
    } catch (err) {
      lastFailedUpload = () => runImageUpload([file]);
      showUploadProgress(`Failed: ${file.name}`, 0, err.message);
      return;
    }
  }
  $("uploadWrap").classList.add("hidden");
  renderSlidesList();
  renderTriggerSlideOptions();
  markChanged();
  popHeart();
  showToast("Photos upload ho gayi!");
}

$("photoDropzone").addEventListener("click", () => $("photoFileInput").click());
$("photoFileInput").addEventListener("change", (e) => { runImageUpload(e.target.files); e.target.value = ""; });
$("replaceSlideFileInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file || replaceTargetIndex < 0) return;
  const idx = replaceTargetIndex;
  try {
    showUploadProgress(`Replacing card ${idx + 1}…`, 0);
    const res = await uploadToCloudinary(file, "image", cloudinaryCfg, (p) => showUploadProgress(`Replacing card ${idx + 1}…`, p));
    draftData.slides[idx].imageUrl = res.url;
    draftData.slides[idx].publicId = res.publicId;
    if (editingSlideIndex === idx) {
      $("sheetThumb").src = optimizeCloudinaryUrl(res.url, 600);
      $("sheetUrl").value = res.url;
    }
    $("uploadWrap").classList.add("hidden");
    renderSlidesList();
    markChanged({ slideIndex: idx });
    popHeart();
    showToast("Image replace ho gayi!");
  } catch (err) {
    lastFailedUpload = () => $("replaceSlideFileInput").click();
    showUploadProgress("Replace failed", 0, err.message);
  }
});
$("retryUploadBtn").addEventListener("click", () => { if (lastFailedUpload) lastFailedUpload(); });

/* ---------- Song Tab + Pre-Upload Size Warning ---------- */
$("audioDropzone").addEventListener("click", () => $("audioFileInput").click());
$("audioFileInput").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  pendingAudioFile = file;
  const sizeText = formatBytes(file.size);
  const big = file.size > 6 * 1024 * 1024;
  $("songSizeInfo").textContent = big
    ? `${file.name} (${sizeText}) — Yeh file thodi badi hai; mobile par slow chalegi (128 kbps best hai). Phir bhi upload karein?`
    : `${file.name} (${sizeText}) — Upload karne ke liye ready hai!`;
  $("songSizeConfirm").classList.remove("hidden");
});
$("cancelAudioUploadBtn").addEventListener("click", () => { pendingAudioFile = null; $("songSizeConfirm").classList.add("hidden"); });
$("confirmAudioUploadBtn").addEventListener("click", async () => {
  if (!pendingAudioFile) return;
  const file = pendingAudioFile;
  $("songSizeConfirm").classList.add("hidden");
  try {
    showUploadProgress(`Uploading ${file.name}…`, 0);
    const res = await uploadToCloudinary(file, "video", cloudinaryCfg, (p) => showUploadProgress(`Uploading ${file.name}…`, p));
    draftData.song.url = res.url;
    draftData.song.publicId = res.publicId;
    $("songUrl").value = res.url;
    $("adminAudioPreview").src = res.url;
    $("songCardName").textContent = draftData.song.title || file.name;
    $("uploadWrap").classList.add("hidden");
    markChanged();
    popHeart();
    showToast("Naya song upload ho gaya!");
  } catch (err) {
    lastFailedUpload = () => $("confirmAudioUploadBtn").click();
    showUploadProgress("Song upload failed", 0, err.message);
  }
});

$("adminSongPlayBtn").addEventListener("click", () => {
  const a = $("adminAudioPreview");
  if (a.paused) { a.play().catch(() => {}); $("adminSongPlayBtn").textContent = "Pause"; }
  else { a.pause(); $("adminSongPlayBtn").textContent = "Play"; }
});
$("adminAudioPreview").addEventListener("loadedmetadata", () => {
  const d = $("adminAudioPreview").duration;
  if (Number.isFinite(d)) {
    $("songDurationText").textContent = `${Math.floor(d / 60)}:${String(Math.floor(d % 60)).padStart(2, "0")} • Preview ready`;
  }
});

/* ---------- Trigger Options & Menu Links ---------- */
function renderTriggerSlideOptions() {
  const sel = $("bdayTriggerSlide");
  const cur = draftData.birthday.triggerSlideId || "last";
  sel.innerHTML = '<option value="last">Last visible card</option>';
  draftData.slides.forEach((s, i) => {
    const o = document.createElement("option");
    o.value = s.id;
    o.textContent = `${String(i + 1).padStart(2, "0")}: ${(s.caption || "Photo").slice(0, 26)}`;
    sel.appendChild(o);
  });
  sel.value = cur;
}

function renderMenuLinks() {
  const box = $("menuLinksList");
  box.innerHTML = "";
  (draftData.extra.menuLinks || []).forEach((link, idx) => {
    const row = document.createElement("div");
    row.className = "stack-gap-sm";
    const lbl = document.createElement("input");
    lbl.type = "text"; lbl.placeholder = "Button label"; lbl.value = link.label || "";
    lbl.addEventListener("input", () => { link.label = lbl.value; markChanged(); });
    const url = document.createElement("input");
    url.type = "url"; url.placeholder = "https://..."; url.value = link.url || "";
    url.addEventListener("input", () => { link.url = url.value.trim(); markChanged(); });
    const del = document.createElement("button");
    del.type = "button"; del.className = "btn btn-danger-soft btn-sm"; del.textContent = "Remove";
    del.addEventListener("click", () => { draftData.extra.menuLinks.splice(idx, 1); renderMenuLinks(); markChanged(); });
    row.appendChild(lbl); row.appendChild(url); row.appendChild(del);
    box.appendChild(row);
  });
}
$("addMenuLinkBtn").addEventListener("click", () => {
  draftData.extra.menuLinks.push({ id: generateId("link"), label: "", url: "" });
  renderMenuLinks();
  markChanged();
});

/* ---------- Bind All Inputs ---------- */
const bind = (id, fn, ev = "input") => $(id).addEventListener(ev, () => { fn($(id).value); markChanged(); });
const bindChk = (id, fn) => $(id).addEventListener("change", () => { fn($(id).checked); markChanged(); });

bind("genTabTitle", (v) => (draftData.general.tabTitle = v));
bind("genHeaderText", (v) => (draftData.general.headerText = v));
bind("genName", (v) => (draftData.general.name = v));
bind("genEmoji", (v) => (draftData.general.emoji = v));
bind("genFaviconUrl", (v) => (draftData.general.faviconUrl = v.trim()));

bindChk("bdayEnabled", (v) => (draftData.birthday.enabled = v));
bind("bdayTitle", (v) => (draftData.birthday.title = v));
bind("bdayMessage", (v) => (draftData.birthday.message = v));
bind("bdayYesText", (v) => (draftData.birthday.yesText = v));
bind("bdayYesReply", (v) => (draftData.birthday.yesReply = v));
bind("bdayCloseText", (v) => (draftData.birthday.closeText = v));
bind("bdayTriggerSlide", (v) => (draftData.birthday.triggerSlideId = v), "change");
bind("bdayDelay", (v) => { draftData.birthday.delaySec = Number(v); $("bdayDelayVal").textContent = `${v} sec`; });

bindChk("footerVisible", (v) => (draftData.footer.visible = v));
bind("footerText", (v) => (draftData.footer.text = v));
bind("footerName", (v) => (draftData.footer.name = v));

bind("songUrl", (v) => { draftData.song.url = v.trim(); $("adminAudioPreview").src = v.trim(); });
bind("songTitle", (v) => { draftData.song.title = v; $("songCardName").textContent = v || "song.mp3"; });
bind("songPlayText", (v) => (draftData.song.playText = v));
bind("songPauseText", (v) => (draftData.song.pauseText = v));
bind("songVolume", (v) => { draftData.song.volume = Number(v) / 100; $("songVolumeVal").textContent = `${v}%`; });
bindChk("songLoop", (v) => (draftData.song.loop = v));
bindChk("songShowTitle", (v) => (draftData.song.showTitle = v));

bind("darkBg1", (v) => (draftData.theme.dark.bg1 = v));
bind("darkBg2", (v) => (draftData.theme.dark.bg2 = v));
bind("darkText", (v) => (draftData.theme.dark.text = v));
bind("darkHighlight", (v) => (draftData.theme.dark.highlight = v));
bind("headingFont", (v) => (draftData.theme.headingFont = v), "change");
bind("bodyFont", (v) => (draftData.theme.bodyFont = v), "change");
bind("captionSize", (v) => { draftData.theme.captionSize = Number(v); $("captionSizeVal").textContent = `${v}px`; });

bindChk("snowOn", (v) => (draftData.effects.snow.on = v));
bind("snowColor", (v) => (draftData.effects.snow.color = v));
bind("snowRate", (v) => { draftData.effects.snow.rate = Number(v); $("snowRateVal").textContent = `${v}ms`; });
bindChk("heartsOn", (v) => (draftData.effects.hearts.on = v));
bind("heartsEmoji", (v) => (draftData.effects.hearts.emoji = v));
bind("heartsCount", (v) => { draftData.effects.hearts.count = Number(v); $("heartsCountVal").textContent = String(v); });
bindChk("shakeOn", (v) => (draftData.effects.shake = v));
bindChk("fireworksOn", (v) => (draftData.effects.fireworks.on = v));
bind("fireworksDuration", (v) => { draftData.effects.fireworks.durationSec = Number(v); $("fireworksDurationVal").textContent = `${v} sec`; });

bind("menuTitleInput", (v) => (draftData.extra.menuTitle = v));
bindChk("countdownEnabled", (v) => (draftData.extra.countdown.enabled = v));
bind("countdownUnlockAt", (v) => (draftData.extra.countdown.unlockAt = v));
bind("countdownTitleInput", (v) => (draftData.extra.countdown.title = v));
bind("countdownMsgInput", (v) => (draftData.extra.countdown.message = v));

/* Ready Theme Presets */
document.querySelectorAll(".theme-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const t = READY_THEMES[chip.dataset.preset];
    if (!t) return;
    document.querySelectorAll(".theme-chip").forEach((c) => c.classList.toggle("active", c === chip));
    draftData.theme.dark = { bg1: t.bg1, bg2: t.bg2, text: t.text, highlight: t.highlight };
    draftData.effects.snow.color = t.snowColor;
    populateForms();
    markChanged();
    popHeart();
    showToast(`${t.name} theme applied!`);
  });
});

/* Save Draft helper */
async function saveDraftAction(label = "Draft saved!") {
  try {
    await saveDraftSite(draftData);
    savedDraftStr = comparable(draftData);
    popHeart();
    showToast(label);
    updateHomeStats();
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
}

/* ---------- Save buttons across tabs ---------- */
$("savePhotosOrderBtn").addEventListener("click", () => saveDraftAction("Order save ho gaya!"));
$("saveSongBtn").addEventListener("click", () => saveDraftAction("Song settings saved!"));
$("saveGeneralBtn")?.addEventListener("click", () => saveDraftAction("General settings saved!"));
$("saveProposalBtn")?.addEventListener("click", () => saveDraftAction("Proposal settings saved!"));
$("saveFooterBtn")?.addEventListener("click", () => saveDraftAction("Footer settings saved!"));
$("saveEffectsBtn")?.addEventListener("click", () => saveDraftAction("Effects settings saved!"));
$("topbarSaveDraftBtn")?.addEventListener("click", () => saveDraftAction("Draft saved!"));
$("topbarPublishBtn")?.addEventListener("click", () => $("homePublishBtn")?.click());

$("homePublishBtn").addEventListener("click", async () => {
  const vis = draftData.slides.filter((s) => s.visible !== false && s.imageUrl.trim()).length;
  if (vis < MIN_SLIDES) { showToast("Publish se pehle kam se kam 1 photo add karein.", { error: true }); return; }
  const ok = await askConfirm({ title: "Publish karo?", message: `${vis} photos aur saari settings ab live visitors ko dikhengi.`, okText: "Publish karo" });
  if (!ok) return;
  try {
    $("homePublishBtn").disabled = true;
    await publishLiveSite(draftData);
    liveSnapshot = cloneData(draftData);
    savedDraftStr = comparable(draftData);
    lastPublishedAt = new Date().toISOString();
    updateHomeStats();
    fireConfetti();
    showToast("Site LIVE ho gayi!");
  } catch (err) {
    showToast(`Publish fail: ${err.message}`, { error: true });
  } finally {
    $("homePublishBtn").disabled = false;
  }
});

$("saveCloudinaryBtn").addEventListener("click", async () => {
  const cloudName = $("cloudName").value.trim();
  const preset = $("cloudPreset").value.trim();
  try {
    await saveCloudinaryConfig({ cloudName, preset });
    cloudinaryCfg = { cloudName, preset };
    popHeart();
    showToast("Cloudinary config saved!");
  } catch (err) {
    showToast(`Save failed: ${err.message}`, { error: true });
  }
});

/* Backup & History */
$("downloadBackupBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(draftData, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `love-carousel-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  URL.revokeObjectURL(url);
  showToast("Backup downloaded!");
});
$("restoreBackupBtn").addEventListener("click", () => $("restoreBackupInput").click());
$("restoreBackupInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0]; e.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    draftData = normalizeSiteData(parsed);
    populateForms();
    markChanged();
    showToast("Backup restored to draft!");
  } catch {
    showToast("Invalid JSON backup file.", { error: true });
  }
});
$("resetDefaultsBtn").addEventListener("click", async () => {
  const ok = await askConfirm({ title: "Reset to defaults?", message: "Saare draft edits original default content par revert ho jayenge.", okText: "Reset" });
  if (!ok) return;
  draftData = cloneData(DEFAULT_SITE_DATA);
  populateForms();
  markChanged();
  showToast("Draft defaults par reset ho gaya!");
});
$("refreshHistoryBtn").addEventListener("click", async () => {
  const box = $("historyList");
  box.classList.toggle("hidden");
  if (box.classList.contains("hidden")) return;
  try {
    const items = await fetchPublishHistory(6);
    box.innerHTML = "";
    if (!items.length) { box.innerHTML = '<p class="muted">No publish history yet.</p>'; return; }
    items.forEach((item) => {
      const row = document.createElement("div"); row.className = "history-row";
      const txt = document.createElement("span"); txt.textContent = formatTimestamp(item.publishedAt);
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn btn-surface btn-sm"; btn.textContent = "Restore";
      btn.addEventListener("click", () => {
        if (!item.data) return;
        draftData = normalizeSiteData(item.data);
        populateForms();
        markChanged();
        showToast("Old version restored to draft!");
      });
      row.appendChild(txt); row.appendChild(btn); box.appendChild(row);
    });
  } catch (err) {
    box.innerHTML = `<p class="muted">History load fail: ${err.message}</p>`;
  }
});

/* Preview Viewport Toggles + Open / Close / Reload */
const setViewport = (mode) => {
  const pane = $("previewPane");
  pane.classList.remove("tablet-frame", "mobile-frame");
  $("previewDesktopBtn")?.classList.toggle("active", mode === "desktop");
  $("previewTabletBtn")?.classList.toggle("active", mode === "tablet");
  $("previewMobileBtn")?.classList.toggle("active", mode === "mobile");
  if (mode === "tablet") pane.classList.add("tablet-frame");
  if (mode === "mobile") pane.classList.add("mobile-frame");
};
$("previewDesktopBtn")?.addEventListener("click", () => setViewport("desktop"));
$("previewTabletBtn")?.addEventListener("click", () => setViewport("tablet"));
$("previewMobileBtn")?.addEventListener("click", () => setViewport("mobile"));

const openMobilePreview = () => { $("previewPane").classList.add("open"); pushPreview(); };
$("homePreviewBtn").addEventListener("click", openMobilePreview);
$("stylePreviewBtn").addEventListener("click", openMobilePreview);
$("closePreviewBtn").addEventListener("click", () => $("previewPane").classList.remove("open"));
$("previewReloadBtn").addEventListener("click", () => { $("previewLiveDot").classList.remove("connected"); $("previewFrame").src = `index.html?preview=1&t=${Date.now()}`; });
$("openSiteBtn").addEventListener("click", () => window.open("index.html", "_blank", "noopener"));
$("logoutBtn").addEventListener("click", () => logoutAdmin());

$("previewFrame").addEventListener("load", () => {
  $("previewLiveDot").classList.add("connected");
  pushPreview();
  setTimeout(pushPreview, 180);
});
window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin && event.origin !== "null") return;
  if (event.data?.type === "LOVE_CAROUSEL_PREVIEW_READY") {
    $("previewLiveDot").classList.add("connected");
    pushPreview();
  }
});

/* Bootstrap */
populateFontSelects();
observeAuth(async (user) => {
  currentUser = user;
  if (user) {
    $("loginView").classList.add("hidden");
    $("adminApp").classList.remove("hidden");
    await loadData();
  } else {
    $("adminApp").classList.add("hidden");
    $("loginView").classList.remove("hidden");
  }
});
