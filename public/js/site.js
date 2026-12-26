/*
 * Love Carousel - Public Site Logic
 * Permanent Night Mode, Mobile Swipe vs Tap, Dynamic Slide Count (1-30),
 * Proposal Yes Celebration, 7-Click Footer Admin Shortcut, Real-Time Preview Sync.
 */

import { DEFAULT_SITE_DATA, normalizeSiteData, isSafeUrl, optimizeCloudinaryUrl } from "./defaults.js";
import { fetchLiveSite, isFirebaseConfigured, recordProposalYes } from "./firebase.js";

const DRAG_THRESHOLD_PX = 10;
const isPreviewMode = new URLSearchParams(window.location.search).get("preview") === "1";

let siteData = normalizeSiteData(DEFAULT_SITE_DATA);
let visibleSlides = [];
let activeIndex = 0;
let isDown = false;
let pointerStartX = 0;
let pointerLastX = 0;
let dragDistance = 0;
let wheelAccum = 0;
let wheelLocked = false;

let snowTimer = null;
let snowConfigKey = "";
let fireworkInterval = null;
let fireworkStopTimer = null;
let birthdayTimer = null;
let countdownInterval = null;

const carousel = document.getElementById("carousel");
const bgMusic = document.getElementById("bgMusic");
const bgMusicSource = document.getElementById("bgMusicSource");
const playPauseBtn = document.getElementById("playPauseBtn");
const playPauseLabel = document.getElementById("playPauseLabel");
const songTitleDisplay = document.getElementById("songTitleDisplay");
const snowContainer = document.getElementById("snowContainer");
const fireworksContainer = document.getElementById("fireworksContainer");

const birthdayOverlay = document.getElementById("birthday-overlay");
const birthdayTitle = document.getElementById("birthdayTitle");
const birthdayMessage = document.getElementById("birthdayMessage");
const closeBirthdayBtn = document.getElementById("closeBirthdayBtn");
const proposalYesBtn = document.getElementById("proposalYesBtn");
const proposalReply = document.getElementById("proposalReply");

const menuToggle = document.getElementById("menuToggle");
const slideMenu = document.getElementById("slideMenu");
const menuCloseBtn = document.getElementById("menuCloseBtn");
const menuTitle = document.getElementById("menuTitle");
const menuLinks = document.getElementById("menuLinks");

const countdownOverlay = document.getElementById("countdownOverlay");
const swipeHint = document.getElementById("swipeHint");
let hasInteracted = false;

function dismissSwipeHint() {
  if (hasInteracted) return;
  hasInteracted = true;
  swipeHint?.classList.add("hide");
}
const countdownTitle = document.getElementById("countdownTitle");
const countdownMessage = document.getElementById("countdownMessage");
const cdDays = document.getElementById("cdDays");
const cdHours = document.getElementById("cdHours");
const cdMins = document.getElementById("cdMins");
const cdSecs = document.getElementById("cdSecs");
const previewBadge = document.getElementById("previewBadge");

function applyNightThemeColors() {
  document.documentElement.setAttribute("data-theme", "dark");
  const p = siteData.theme.dark || { bg1: "#000000", bg2: "#220033", text: "#ffffff", highlight: "#ff2e88" };
  const root = document.documentElement.style;
  root.setProperty("--bg-1", p.bg1 || "#000000");
  root.setProperty("--bg-2", p.bg2 || "#220033");
  root.setProperty("--text-color", p.text || "#ffffff");
  root.setProperty("--highlight-color", p.highlight || "#ff2e88");
}

function loadGoogleFonts(headingFont, bodyFont) {
  const fonts = Array.from(new Set([headingFont, bodyFont].filter(Boolean)));
  if (!fonts.length) return;
  const params = fonts.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&");
  const href = `https://fonts.googleapis.com/css2?${params}&display=swap`;
  const link = document.getElementById("googleFontsLink");
  if (link && link.getAttribute("href") !== href) link.setAttribute("href", href);
  document.documentElement.style.setProperty("--heading-font", `"${headingFont}", Georgia, serif`);
  document.documentElement.style.setProperty("--body-font", `"${bodyFont}", system-ui, sans-serif`);
}

function renderSite(data) {
  siteData = normalizeSiteData(data);

  document.title = siteData.general.tabTitle || "Love Carousel";
  const fav = document.getElementById("faviconLink");
  if (fav) fav.setAttribute("href", isSafeUrl(siteData.general.faviconUrl) ? siteData.general.faviconUrl : "favicon.svg");

  document.getElementById("headerText").textContent = siteData.general.headerText || "";
  document.getElementById("headerName").textContent = siteData.general.name ? ` ${siteData.general.name}` : "";
  document.getElementById("headerEmoji").textContent = siteData.general.emoji ? ` ${siteData.general.emoji}` : "";

  const footer = document.getElementById("siteFooter");
  footer.classList.toggle("hidden", siteData.footer.visible === false);
  document.getElementById("footerText").textContent = siteData.footer.text || "";
  document.getElementById("footerName").textContent = siteData.footer.name || "";

  loadGoogleFonts(siteData.theme.headingFont, siteData.theme.bodyFont);
  document.documentElement.style.setProperty("--caption-size", `${siteData.theme.captionSize}px`);
  applyNightThemeColors();

  const audioUrl = isSafeUrl(siteData.song.url) ? siteData.song.url : "song.mp3";
  if (bgMusicSource.getAttribute("src") !== audioUrl) {
    const wasPlaying = !bgMusic.paused;
    bgMusicSource.setAttribute("src", audioUrl);
    bgMusic.load();
    if (wasPlaying) bgMusic.play().catch(() => {});
  }
  bgMusic.loop = siteData.song.loop !== false;
  bgMusic.volume = Math.max(0, Math.min(1, Number(siteData.song.volume ?? 0.7)));
  updatePlayLabel();
  if (siteData.song.showTitle && siteData.song.title) {
    songTitleDisplay.textContent = siteData.song.title;
    songTitleDisplay.classList.remove("hidden");
  } else {
    songTitleDisplay.classList.add("hidden");
  }

  birthdayTitle.textContent = siteData.birthday.title || "Will You Be Mine? 💖";
  birthdayMessage.textContent = siteData.birthday.message || "";
  closeBirthdayBtn.textContent = siteData.birthday.closeText || "Close";
  if (proposalYesBtn) {
    proposalYesBtn.textContent = siteData.birthday.yesText || "Yes! 💕";
    proposalYesBtn.classList.remove("hidden");
  }
  if (proposalReply) {
    proposalReply.textContent = siteData.birthday.yesReply || "Yay! You just made me the happiest person alive! ❤️✨";
    proposalReply.classList.add("hidden");
  }

  renderMenu();

  visibleSlides = siteData.slides.filter((s) => s.visible !== false && isSafeUrl(s.imageUrl));
  if (activeIndex >= visibleSlides.length) activeIndex = Math.max(0, visibleSlides.length - 1);
  renderCarouselSlides();
  restartSnow();
  setupCountdown();
}

function renderMenu() {
  const links = (siteData.extra?.menuLinks || []).filter((l) => l.label && isSafeUrl(l.url));
  if (!links.length) {
    menuToggle.classList.add("hidden");
    slideMenu.classList.remove("open");
    return;
  }
  menuToggle.classList.remove("hidden");
  menuTitle.textContent = siteData.extra?.menuTitle || "Our Little World";
  menuLinks.innerHTML = "";
  links.forEach((link) => {
    const a = document.createElement("a");
    a.className = "menu-button";
    a.href = link.url;
    a.textContent = link.label;
    if (link.url.startsWith("http")) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    menuLinks.appendChild(a);
  });
}

function renderCarouselSlides() {
  carousel.innerHTML = "";
  if (!visibleSlides.length) {
    const empty = document.createElement("div");
    empty.className = "empty-carousel";
    empty.textContent = "No photos yet.";
    carousel.appendChild(empty);
    return;
  }
  visibleSlides.forEach((slide, idx) => {
    const item = document.createElement("div");
    item.className = "carousel-item";
    item.style.setProperty("--items", String(visibleSlides.length));

    const box = document.createElement("div");
    box.className = "carousel-box";

    const num = document.createElement("div");
    num.className = "num";
    num.textContent = String(idx + 1).padStart(2, "0");

    const title = document.createElement("div");
    title.className = "title";
    title.textContent = slide.caption || "";
    if (!slide.caption) title.style.display = "none";

    const img = document.createElement("img");
    img.src = optimizeCloudinaryUrl(slide.imageUrl, 600);
    img.alt = slide.alt || slide.caption || `Photo ${idx + 1}`;
    img.loading = idx < 3 ? "eager" : "lazy";
    img.decoding = "async";

    box.appendChild(num);
    box.appendChild(title);
    box.appendChild(img);
    item.appendChild(box);
    item.addEventListener("click", (e) => handleCardClick(e, idx, slide, item));
    carousel.appendChild(item);
  });
  updatePositions();
}

function updatePositions() {
  const items = carousel.querySelectorAll(".carousel-item");
  const total = items.length;
  if (!total) return;
  activeIndex = Math.max(0, Math.min(total - 1, activeIndex));
  items.forEach((item, i) => {
    const zIndex = i === activeIndex ? total : total - Math.abs(activeIndex - i);
    const offset = total === 1 ? 0 : (i - activeIndex) / total;
    item.style.setProperty("--zIndex", String(zIndex));
    item.style.setProperty("--active", String(offset));
    item.style.setProperty("--items", String(total));
  });
}

function goToSlide(idx) {
  if (!visibleSlides.length) return;
  const next = Math.max(0, Math.min(visibleSlides.length - 1, idx));
  if (next !== activeIndex) dismissSwipeHint();
  activeIndex = next;
  updatePositions();
}

function isTriggerSlide(idx, slide) {
  const trig = siteData.birthday.triggerSlideId || "last";
  return trig === "last" ? idx === visibleSlides.length - 1 : slide.id === trig;
}

function handleCardClick(event, idx, slide, el) {
  if (dragDistance > DRAG_THRESHOLD_PX) return;
  goToSlide(idx);
  el.classList.add("bounce");
  setTimeout(() => el.classList.remove("bounce"), 400);

  if (siteData.effects.shake) {
    carousel.classList.remove("shake-effect");
    void carousel.offsetWidth;
    carousel.classList.add("shake-effect");
    setTimeout(() => carousel.classList.remove("shake-effect"), 300);
  }
  if (siteData.effects.hearts?.on) spawnHearts(event.clientX, event.clientY);

  if (isTriggerSlide(idx, slide)) {
    if (siteData.effects.fireworks?.on) startFireworks(siteData.effects.fireworks.durationSec || 20);
    if (siteData.birthday.enabled) scheduleProposal(siteData.birthday.delaySec ?? 5);
  }
}

function getClientX(e) {
  if (typeof e.clientX === "number") return e.clientX;
  if (e.touches && e.touches[0]) return e.touches[0].clientX;
  if (e.changedTouches && e.changedTouches[0]) return e.changedTouches[0].clientX;
  return 0;
}

function onPointerDown(e) {
  if (birthdayOverlay.classList.contains("show") || slideMenu.classList.contains("open")) return;
  if (e.target.closest("button, a, .music-player")) return;
  isDown = true;
  dragDistance = 0;
  pointerStartX = getClientX(e);
  pointerLastX = pointerStartX;
}

function onPointerMove(e) {
  if (!isDown) return;
  const x = getClientX(e);
  dragDistance += Math.abs(x - pointerLastX);
  pointerLastX = x;
}

function onPointerUp(e) {
  if (!isDown) return;
  isDown = false;
  const dx = getClientX(e) - pointerStartX;
  if (Math.abs(dx) > 36) goToSlide(activeIndex + (dx < 0 ? 1 : -1));
  setTimeout(() => { dragDistance = 0; }, 50);
}

function onWheel(e) {
  if (birthdayOverlay.classList.contains("show") || slideMenu.classList.contains("open")) return;
  if (e.target.closest(".title, .birthday-content")) return;
  e.preventDefault();
  wheelAccum += e.deltaY + e.deltaX;
  if (!wheelLocked && Math.abs(wheelAccum) > 35) {
    goToSlide(activeIndex + (wheelAccum > 0 ? 1 : -1));
    wheelAccum = 0;
    wheelLocked = true;
    setTimeout(() => { wheelLocked = false; }, 220);
  }
}

function onKeyDown(e) {
  if (e.key === "Escape") {
    if (birthdayOverlay.classList.contains("show")) closeProposal();
    if (slideMenu.classList.contains("open")) toggleMenu(false);
    return;
  }
  if (birthdayOverlay.classList.contains("show") || slideMenu.classList.contains("open")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); goToSlide(activeIndex + 1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); goToSlide(activeIndex - 1); }
}

function updatePlayLabel() {
  const raw = bgMusic.paused ? (siteData.song.playText || "Play Music") : (siteData.song.pauseText || "Pause Music");
  // Strip leading emoji so it never duplicates the crisp SVG music icon
  const cleaned = raw.replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "").trim();
  playPauseLabel.textContent = cleaned || (bgMusic.paused ? "Play Music" : "Pause Music");
}

playPauseBtn.addEventListener("click", () => {
  if (bgMusic.paused) bgMusic.play().catch((err) => console.warn("Audio failed:", err));
  else bgMusic.pause();
});
bgMusic.addEventListener("play", updatePlayLabel);
bgMusic.addEventListener("pause", updatePlayLabel);

function restartSnow() {
  const isOn = Boolean(siteData.effects.snow?.on);
  const color = siteData.effects.snow.color || "#f0abfc";
  const rate = Math.max(40, Math.min(1000, Number(siteData.effects.snow.rate || 150)));
  const key = `${isOn}|${color}|${rate}`;
  if (key === snowConfigKey) return;
  snowConfigKey = key;
  if (snowTimer) { clearInterval(snowTimer); snowTimer = null; }
  if (!isOn) { snowContainer.innerHTML = ""; return; }
  document.documentElement.style.setProperty("--snow-color", color);
  snowTimer = setInterval(createSnowflake, rate);
}

function createSnowflake() {
  if (document.hidden) return;
  const f = document.createElement("div");
  f.className = "snowflake";
  const size = Math.random() * 4 + 2;
  f.style.width = `${size}px`;
  f.style.height = `${size}px`;
  f.style.left = `${Math.random() * 100}vw`;
  const fall = Math.random() * 7 + 6;
  f.style.animationDuration = `${fall}s, ${(Math.random() * 3 + 2.5).toFixed(1)}s`;
  f.style.filter = `blur(${(Math.random() * 1.8).toFixed(1)}px)`;
  snowContainer.appendChild(f);
  setTimeout(() => f.remove(), fall * 1000);
}

function spawnHearts(x, y) {
  const count = Math.max(1, Math.min(20, Number(siteData.effects.hearts.count || 5)));
  const emoji = siteData.effects.hearts.emoji || "❤️";
  for (let i = 0; i < count; i++) {
    const h = document.createElement("div");
    h.className = "floating-heart";
    h.textContent = emoji;
    h.style.left = `${x + (Math.random() - 0.5) * 60}px`;
    h.style.top = `${y + (Math.random() - 0.5) * 40}px`;
    h.style.animationDelay = `${(Math.random() * 0.3).toFixed(2)}s`;
    document.body.appendChild(h);
    setTimeout(() => h.remove(), 1600);
  }
}

function createSpark(x, y) {
  const p = document.createElement("div");
  p.className = "spark";
  p.style.left = `${x}px`;
  p.style.top = `${y}px`;
  const size = Math.random() * 4 + 2;
  p.style.width = `${size}px`;
  p.style.height = `${size}px`;
  const color = `hsl(${Math.random() * 360}, 100%, 70%)`;
  p.style.background = color;
  p.style.boxShadow = `0 0 8px ${color}`;
  fireworksContainer.appendChild(p);
  const angle = Math.random() * Math.PI * 2;
  const speed = Math.random() * 6 + 2.5;
  let vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
  const frames = [];
  for (let i = 0; i < 52; i++) {
    vx *= 0.98; vy = vy * 0.98 + 0.085;
    frames.push({ transform: `translate(${i * vx}px, ${i * vy}px)`, opacity: 1 - i / 52 });
  }
  p.animate(frames, { duration: 1000, easing: "linear" }).onfinish = () => p.remove();
}

function launchRocket() {
  const r = document.createElement("div");
  r.className = "rocket";
  const x = Math.random() * window.innerWidth;
  r.style.left = `${x}px`;
  r.style.bottom = "0px";
  fireworksContainer.appendChild(r);
  const endY = Math.random() * (window.innerHeight * 0.45) + 60;
  const duration = Math.random() * 650 + 650;
  r.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(-${window.innerHeight - endY}px)`, opacity: 0.6 }], { duration, easing: "ease-out" }).onfinish = () => {
    r.remove();
    for (let i = 0; i < 40; i++) createSpark(x, endY);
  };
}

function startFireworks(sec = 20) {
  if (fireworkInterval) return;
  launchRocket();
  fireworkInterval = setInterval(launchRocket, 550);
  if (fireworkStopTimer) clearTimeout(fireworkStopTimer);
  fireworkStopTimer = setTimeout(stopFireworks, sec * 1000);
}

function stopFireworks() {
  if (fireworkInterval) { clearInterval(fireworkInterval); fireworkInterval = null; }
  if (fireworkStopTimer) { clearTimeout(fireworkStopTimer); fireworkStopTimer = null; }
}

function scheduleProposal(delaySec = 5) {
  if (birthdayTimer) clearTimeout(birthdayTimer);
  birthdayTimer = setTimeout(() => { birthdayTimer = null; openProposal(); }, Math.max(0, delaySec) * 1000);
}

function openProposal() {
  birthdayOverlay.classList.add("show");
  birthdayOverlay.setAttribute("aria-hidden", "false");
}

function closeProposal() {
  if (birthdayTimer) { clearTimeout(birthdayTimer); birthdayTimer = null; }
  birthdayOverlay.classList.remove("show");
  birthdayOverlay.setAttribute("aria-hidden", "true");
  stopFireworks();
}

function handleProposalYes() {
  proposalYesBtn?.classList.add("hidden");
  proposalReply?.classList.remove("hidden");
  startFireworks(siteData.effects.fireworks?.durationSec || 20);
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  for (let i = 0; i < 16; i++) {
    setTimeout(() => spawnHearts(cx + (Math.random() - 0.5) * 240, cy + (Math.random() - 0.5) * 140), i * 80);
  }
  // Save response silently to Firestore (skip in Admin preview mode)
  if (!isPreviewMode && isFirebaseConfigured()) {
    const device = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobile" : "Desktop";
    recordProposalYes({ name: siteData.general?.name || "Her", device }).catch((err) => {
      console.warn("Could not record response:", err);
    });
  }
}

function toggleMenu(open) {
  const next = typeof open === "boolean" ? open : !slideMenu.classList.contains("open");
  slideMenu.classList.toggle("open", next);
  slideMenu.setAttribute("aria-hidden", String(!next));
  menuToggle.setAttribute("aria-expanded", String(next));
}

function setupCountdown() {
  if (countdownInterval) { clearInterval(countdownInterval); countdownInterval = null; }
  const cd = siteData.extra?.countdown;
  if (isPreviewMode || !cd?.enabled || !cd.unlockAt) { countdownOverlay.classList.add("hidden"); return; }
  const target = new Date(cd.unlockAt).getTime();
  if (Number.isNaN(target) || target <= Date.now()) { countdownOverlay.classList.add("hidden"); return; }
  countdownTitle.textContent = cd.title || "A Special Surprise Awaits";
  countdownMessage.textContent = cd.message || "Come back when the timer hits zero!";
  countdownOverlay.classList.remove("hidden");
  const tick = () => {
    const diff = target - Date.now();
    if (diff <= 0) { clearInterval(countdownInterval); countdownOverlay.classList.add("hidden"); return; }
    cdDays.textContent = String(Math.floor(diff / 86400000)).padStart(2, "0");
    cdHours.textContent = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, "0");
    cdMins.textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
    cdSecs.textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
  };
  tick();
  countdownInterval = setInterval(tick, 1000);
}

closeBirthdayBtn.addEventListener("click", closeProposal);
proposalYesBtn?.addEventListener("click", handleProposalYes);
menuToggle.addEventListener("click", () => toggleMenu(true));
menuCloseBtn.addEventListener("click", () => toggleMenu(false));
document.addEventListener("keydown", onKeyDown);
document.addEventListener("wheel", onWheel, { passive: false });
document.addEventListener("mousedown", onPointerDown);
document.addEventListener("mousemove", onPointerMove);
document.addEventListener("mouseup", onPointerUp);
document.addEventListener("touchstart", onPointerDown, { passive: true });
document.addEventListener("touchmove", onPointerMove, { passive: true });
document.addEventListener("touchend", onPointerUp, { passive: true });

/* Secret 7-click footer trigger for Admin Studio */
const siteFooter = document.getElementById("siteFooter");
let footerClicks = 0, footerTimer = null;
siteFooter?.addEventListener("click", () => {
  if (isPreviewMode) return;
  footerClicks += 1;
  if (footerTimer) clearTimeout(footerTimer);
  if (footerClicks >= 7) { footerClicks = 0; window.location.href = "admin.html"; return; }
  footerTimer = setTimeout(() => { footerClicks = 0; }, 3000);
});

/* Live Preview Message Listener */
if (isPreviewMode) {
  previewBadge?.classList.remove("hidden");
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin && event.origin !== "null") return;
    if (event.data?.type === "LOVE_CAROUSEL_PREVIEW" && event.data.payload) {
      renderSite(event.data.payload);
      if (event.data.previewProposal) openProposal();
      else { birthdayOverlay.classList.remove("show"); birthdayOverlay.setAttribute("aria-hidden", "true"); }
      if (typeof event.data.slideIndex === "number" && event.data.slideIndex >= 0) goToSlide(event.data.slideIndex);
    }
  });
}

async function init() {
  renderSite(DEFAULT_SITE_DATA);
  if (isPreviewMode) {
    window.parent?.postMessage({ type: "LOVE_CAROUSEL_PREVIEW_READY" }, window.location.origin === "null" ? "*" : window.location.origin);
    return;
  }
  if (!isFirebaseConfigured()) return;
  try {
    const live = await fetchLiveSite();
    if (live) renderSite(live);
  } catch (err) {
    console.warn("Firestore unavailable; using defaults.js fallback:", err);
  }
}
init();
