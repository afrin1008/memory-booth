// ---------- Filter list (used for the live preview) ----------
const FILTERS = {
  natural:  { label: "Natural",       css: "none" },
  vintage:  { label: "Vintage",       css: "sepia(0.45) contrast(1.05) saturate(1.2) brightness(1.05) hue-rotate(-10deg)" },
  bw:       { label: "Black & White", css: "grayscale(1) contrast(1.1)" },
  warm:     { label: "Warm",          css: "sepia(0.25) saturate(1.2) hue-rotate(-8deg) brightness(1.04)" },
  cool:     { label: "Cool",          css: "saturate(1.05) hue-rotate(12deg) brightness(1.03) contrast(1.02)" },
  retro:    { label: "Retro",         css: "sepia(0.6) contrast(1.2) saturate(1.4) hue-rotate(-15deg)" },
  softfilm: { label: "Soft Film",     css: "contrast(0.88) brightness(1.08) saturate(0.85) sepia(0.12)" },
  classic:  { label: "Classic",       css: "contrast(1.12) saturate(0.9) sepia(0.15) brightness(1.02)" }
};

let currentFilter = "natural";

function getFilter() {
  return FILTERS[currentFilter].css;
}

function setFilter(key) {
  currentFilter = key;
  const videoEl = document.getElementById("video");
  if (videoEl) videoEl.style.filter = getFilter();

  document.querySelectorAll(".filter-chip").forEach(function (chip) {
    chip.classList.toggle("active", chip.dataset.filter === key);
  });
}

function buildFilterBar() {
  const bar = document.getElementById("filter-bar");
  if (!bar) {
    console.error("filter-bar element not found in booth.html");
    return;
  }
  bar.innerHTML = "";
  Object.keys(FILTERS).forEach(function (key) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "filter-chip";
    chip.dataset.filter = key;
    chip.textContent = FILTERS[key].label;
    chip.addEventListener("click", function () { setFilter(key); });
    bar.appendChild(chip);
  });
  setFilter("natural");
}

// ---------- Pixel filters (used when the photo is captured) ----------
const PIXEL_FILTERS = {
  natural:  null,
  vintage:  { sepia: 0.4,  contrast: 1.05, saturation: 1.1,  brightness: 1.05, tint: [8, 2, -8] },
  bw:       { gray: 1,     contrast: 1.1 },
  warm:     { sepia: 0.2,  saturation: 1.15, brightness: 1.04, tint: [12, 2, -10] },
  cool:     { saturation: 1.05, brightness: 1.03, tint: [-10, 0, 14] },
  retro:    { sepia: 0.55, contrast: 1.2,  saturation: 1.35, tint: [10, 0, -6] },
  softfilm: { sepia: 0.12, contrast: 0.88, saturation: 0.85, brightness: 1.08, tint: [4, 2, 0] },
  classic:  { sepia: 0.15, contrast: 1.12, saturation: 0.9,  brightness: 1.02 }
};

function applyPixelFilter(canvas, key) {
  const f = PIXEL_FILTERS[key];
  if (!f) return;

  const ctx = canvas.getContext("2d");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;

  const gray = f.gray || 0;
  const sepia = f.sepia || 0;
  const contrast = f.contrast || 1;
  const saturation = f.saturation || 1;
  const brightness = f.brightness || 1;
  const tint = f.tint || [0, 0, 0];

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * brightness;
    let g = d[i + 1] * brightness;
    let b = d[i + 2] * brightness;

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const s = saturation * (1 - gray);
    r = lum + (r - lum) * s;
    g = lum + (g - lum) * s;
    b = lum + (b - lum) * s;

    if (sepia > 0) {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r += (sr - r) * sepia;
      g += (sg - g) * sepia;
      b += (sb - b) * sepia;
    }

    d[i]     = (r - 128) * contrast + 128 + tint[0];
    d[i + 1] = (g - 128) * contrast + 128 + tint[1];
    d[i + 2] = (b - 128) * contrast + 128 + tint[2];
  }

  ctx.putImageData(img, 0, 0);
}

// ---------- Start ----------
buildFilterBar();