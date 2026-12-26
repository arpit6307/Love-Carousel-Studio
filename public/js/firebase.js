/*
 * Love Carousel - Firebase Modular SDK Wrapper
 * Project: Love Carousel Saas (love-carousel-saas-a6a1b)
 * Supports Email/Password, Forgot Password, and Google Sign-In.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDopw0OUPqbiUZph35fylUn9ycxkvbOpV8",
  authDomain: "love-carousel-saas-a6a1b.firebaseapp.com",
  databaseURL: "https://love-carousel-saas-a6a1b-default-rtdb.firebaseio.com",
  projectId: "love-carousel-saas-a6a1b",
  storageBucket: "love-carousel-saas-a6a1b.firebasestorage.app",
  messagingSenderId: "988013158915",
  appId: "1:988013158915:web:af14153793188cb755a436"
};

export function isFirebaseConfigured() {
  return Boolean(FIREBASE_CONFIG.apiKey && !FIREBASE_CONFIG.apiKey.startsWith("YOUR_"));
}

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured()) {
  app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });
}

export { auth, db };

export function observeAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function loginAdmin(email, password) {
  if (!auth) throw new Error("Firebase is not configured yet.");
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function loginWithGoogle() {
  if (!auth || !googleProvider) throw new Error("Firebase is not configured yet.");
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function resetAdminPassword(email) {
  if (!auth) throw new Error("Firebase is not configured yet.");
  if (!email || !email.trim()) throw new Error("Please enter your email address first.");
  await sendPasswordResetEmail(auth, email.trim());
  return true;
}

export async function logoutAdmin() {
  if (!auth) return;
  await signOut(auth);
}

export async function fetchLiveSite() {
  if (!db) return null;
  const snap = await getDoc(doc(db, "site", "live"));
  return snap.exists() ? snap.data() : null;
}

export async function fetchDraftSite() {
  if (!db) return null;
  const snap = await getDoc(doc(db, "site", "draft"));
  return snap.exists() ? snap.data() : null;
}

export async function saveDraftSite(data) {
  if (!db) throw new Error("Firebase is not configured yet.");
  await setDoc(doc(db, "site", "draft"), { ...data, updatedAt: serverTimestamp() });
  return true;
}

export async function publishLiveSite(data) {
  if (!db) throw new Error("Firebase is not configured yet.");
  const payload = { ...data, updatedAt: serverTimestamp() };
  await setDoc(doc(db, "site", "live"), payload);
  await setDoc(doc(db, "site", "draft"), payload);
  try {
    await addDoc(collection(db, "history"), {
      publishedAt: serverTimestamp(),
      summary: `${data.slides?.filter((s) => s.visible !== false).length || 0} photos • ${data.general?.name || "Site"}`,
      data
    });
  } catch (err) {
    console.warn("History snapshot skipped:", err);
  }
  return true;
}

export async function fetchCloudinaryConfig() {
  if (!db) return { cloudName: "oio2efzd", preset: "Love Carousel Saas" };
  const snap = await getDoc(doc(db, "adminConfig", "cloudinary"));
  if (!snap.exists()) return { cloudName: "oio2efzd", preset: "Love Carousel Saas" };
  const d = snap.data();
  return {
    cloudName: typeof d.cloudName === "string" ? d.cloudName.trim() : "",
    preset: typeof d.preset === "string" ? d.preset.trim() : ""
  };
}

export async function saveCloudinaryConfig({ cloudName, preset }) {
  if (!db) throw new Error("Firebase is not configured yet.");
  await setDoc(doc(db, "adminConfig", "cloudinary"), {
    cloudName: (cloudName || "").trim(),
    preset: (preset || "").trim(),
    updatedAt: serverTimestamp()
  });
  return true;
}

export async function fetchPublishHistory(maxItems = 8) {
  if (!db) return [];
  const q = query(collection(db, "history"), orderBy("publishedAt", "desc"), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
}

export async function recordProposalYes({ name = "Her", device = "Unknown" } = {}) {
  if (!db) return false;
  await addDoc(collection(db, "responses"), {
    answer: "YES",
    name: String(name).slice(0, 120),
    device: String(device).slice(0, 40),
    answeredAt: serverTimestamp()
  });
  return true;
}

export async function fetchProposalResponses(maxItems = 10) {
  if (!db) return [];
  const q = query(collection(db, "responses"), orderBy("answeredAt", "desc"), limit(maxItems));
  const snap = await getDocs(q);
  return snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
}

export async function deleteProposalResponse(id) {
  if (!db || !id) return;
  await deleteDoc(doc(db, "responses", id));
}

export function formatTimestamp(ts) {
  if (!ts) return "Never";
  try {
    const d = typeof ts.toDate === "function" ? ts.toDate() : typeof ts.seconds === "number" ? new Date(ts.seconds * 1000) : new Date(ts);
    if (Number.isNaN(d.getTime())) return "Unknown";
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "Unknown";
  }
}
