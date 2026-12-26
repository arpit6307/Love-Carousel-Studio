/*
 * Love Carousel - Cloudinary Upload Helper
 * Images -> /image/upload | Audio -> /video/upload
 * Supports real progress reporting & strict size/type validation.
 */

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_AUDIO_BYTES = 100 * 1024 * 1024; // 100 MB
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const ALLOWED_AUDIO_TYPES = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/ogg", "audio/mp4", "audio/x-m4a", "audio/aac"];

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function validateImageFile(file) {
  if (!file) return "Koi image file select nahi hui.";
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `Galat image format (${file.type || "unknown"}). JPG, PNG, WebP ya GIF use karein.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `Image bahut badi hai (${formatBytes(file.size)}). Max 10 MB allowed hai.`;
  }
  return null;
}

export function validateAudioFile(file) {
  if (!file) return "Koi audio file select nahi hui.";
  const nameLower = (file.name || "").toLowerCase();
  const extOk = /\.(mp3|wav|ogg|m4a|aac)$/.test(nameLower);
  if (!ALLOWED_AUDIO_TYPES.includes(file.type) && !extOk) {
    return `Galat audio format (${file.type || nameLower}). MP3, WAV, M4A ya OGG use karein.`;
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return `Audio bahut bada hai (${formatBytes(file.size)}). Max 100 MB allowed hai.`;
  }
  return null;
}

export function uploadToCloudinary(file, type, cfg, onProgress) {
  return new Promise((resolve, reject) => {
    if (!cfg || !cfg.cloudName || !cfg.preset) {
      reject(new Error("Cloudinary config missing hai. Style / Settings mein Cloud Name & Preset check karein."));
      return;
    }
    const err = type === "image" ? validateImageFile(file) : validateAudioFile(file);
    if (err) {
      reject(new Error(err));
      return;
    }
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${type}/upload`;
    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", cfg.preset);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onerror = () => reject(new Error("Network error: internet check karke Retry karein."));
    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error(`Upload fail hua (HTTP ${xhr.status}).`));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.secure_url) {
        if (typeof onProgress === "function") onProgress(100);
        resolve({ url: data.secure_url, publicId: data.public_id || "" });
      } else {
        reject(new Error(data?.error?.message || `Upload fail hua (HTTP ${xhr.status}).`));
      }
    };

    xhr.send(form);
  });
}
