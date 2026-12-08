// ---------- Options ----------
const LAYOUTS = {
  vertical:   "Vertical strip",
  grid:       "Grid",
  horizontal: "Wide strip"
};

const FRAMES = {
  none:     "No frame",
  thin:     "Thin line",
  double:   "Double line",
  thick:    "Thick border",
  polaroid: "Photo borders"
};

const BACKGROUNDS = [
  { name: "Cream",       color: "#faf5ee" },
  { name: "Soft pink",   color: "#f1d9d6" },
  { name: "Dusty rose",  color: "#c98f8f" },
  { name: "Lavender",    color: "#cfc4dc" },
  { name: "Beige",       color: "#eadfce" },
  { name: "White",       color: "#ffffff" },
  { name: "Warm brown",  color: "#6b4f3f" },
  { name: "Ink",         color: "#3b2c25" }
];

const STICKERS = {
  heart:    "♥ Heart",
  star:     "★ Star",
  flower:   "✿ Flower",
  sparkle:  "✦ Sparkle",
  squiggle: "∿ Squiggle",
  swirl:    "◎ Swirl"
};

const STICKER_COLORS = [
  { name: "Dusty rose", color: "#c98f8f" },
  { name: "Lavender",   color: "#a999c0" },
  { name: "Gold",       color: "#d9a441" },
  { name: "Warm brown", color: "#6b4f3f" },
  { name: "White",      color: "#ffffff" }
];

// ---------- State ----------
const stripState = {
  layout: "vertical",
  frame: "thin",
  bg: "#faf5ee",
  text: "Memory Booth",
  showDate: true,
  images: [],
  adj: [],
  selectedPhoto: 0,
  stickers: [],
  selectedSticker: -1,
  stickerColor: "#c98f8f",
  stickerSize: 0.14
};

const stripEl = document.getElementById("strip-canvas");
let dragging = null;

// ---------- Helpers ----------
function isDarkColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
}

function loadStripImage(src) {
  return new Promise(function (resolve, reject) {
    const img = new Image();
    img.onload = function () { resolve(img); };
    img.onerror = reject;
    img.src = src;
  });
}

async function setBuilderPhotos(srcList) {
  stripState.images = await Promise.all(srcList.map(loadStripImage));
  stripState.adj = stripState.images.map(function () {
    return { rot: 0, zoom: 1, x: 0, y: 0 };
  });
  stripState.selectedPhoto = 0;
  stripState.stickers = [];
  stripState.selectedSticker = -1;
  buildPhotoChips();
  syncPhotoControls();
  drawStrip();
}

// ---------- Sticker drawing ----------
function drawSticker(ctx, st, width, height) {
  const size = st.size * width;
  const r = size / 2;

  ctx.save();
  ctx.translate(st.x * width, st.y * height);
  ctx.rotate(st.rot);
  ctx.fillStyle = st.color;
  ctx.strokeStyle = st.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
  ctx.shadowBlur = size * 0.06;

  if (st.type === "heart") {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.7, -r * 1.1, 0, -r * 0.4);
    ctx.bezierCurveTo(r * 0.7, -r * 1.1, r * 1.5, -r * 0.1, 0, r * 0.9);
    ctx.fill();

  } else if (st.type === "star") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

  } else if (st.type === "flower") {
    for (let i = 0; i < 6; i++) {
      const ang = i * Math.PI / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 0.55, Math.sin(ang) * r * 0.55, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#f3d27a";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

  } else if (st.type === "sparkle") {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();

  } else if (st.type === "squiggle") {
    ctx.lineWidth = Math.max(3, size * 0.08);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const px = -r + t * size;
      const py = Math.sin(t * Math.PI * 3) * r * 0.3;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

  } else if (st.type === "swirl") {
    ctx.lineWidth = Math.max(3, size * 0.07);
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const ang = t * 2.5 * Math.PI * 2;
      const rad = r * t;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  ctx.restore();
}

// ---------- Photo drawing (crop + rotate) ----------
function drawPhoto(ctx, img, a, x, y, pw, ph) {
  const turned = a.rot % 180 === 90;
  const ew = turned ? img.height : img.width;
  const eh = turned ? img.width : img.height;
  const s = Math.max(pw / ew, ph / eh) * a.zoom;
  const maxX = Math.max(0, (ew * s - pw) / 2);
  const maxY = Math.max(0, (eh * s - ph) / 2);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, pw, ph);
  ctx.clip();
  ctx.translate(x + pw / 2 + a.x * maxX, y + ph / 2 + a.y * maxY);
  ctx.rotate(a.rot * Math.PI / 180);
  ctx.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  ctx.restore();
}

// ===== END OF PART 1 =====
// ===== PART 2 =====

// ---------- Whole strip ----------
function drawStrip(forExport) {
  const imgs = stripState.images;
  if (!imgs.length) return;

  const editing = !forExport;
  const n = imgs.length;
  const layout = stripState.layout;
  let cols, rows, pw, ph;

  if (layout === "vertical")      { cols = 1; rows = n;                pw = 520; ph = 390; }
  else if (layout === "grid")     { cols = 2; rows = Math.ceil(n / 2); pw = 420; ph = 315; }
  else                            { cols = n; rows = 1;                pw = 380; ph = 285; }

  const pad = 50;
  const gap = 30;
  const width = pad * 2 + cols * pw + (cols - 1) * gap;

  const titleSize = Math.max(30, Math.min(64, Math.round(width / 16)));
  const dateSize = Math.round(titleSize * 0.55);
  const text = stripState.text.trim();
  const hasText = text !== "";
  const hasDate = stripState.showDate;

  let footer = 0;
  if (hasText) footer += 20 + titleSize;
  if (hasDate) footer += hasText ? dateSize * 1.5 : 20 + dateSize;

  const photosH = rows * ph + (rows - 1) * gap;
  const height = Math.round(pad * 2 + photosH + footer);

  stripEl.width = width;
  stripEl.height = height;
  const ctx = stripEl.getContext("2d");

  const ink = isDarkColor(stripState.bg) ? "#faf5ee" : "#6b4f3f";

  ctx.fillStyle = stripState.bg;
  ctx.fillRect(0, 0, width, height);

  imgs.forEach(function (img, i) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    let x = pad + c * (pw + gap);
    const y = pad + r * (ph + gap);

    if (layout === "grid" && n % 2 === 1 && i === n - 1) {
      x = (width - pw) / 2;
    }

    if (stripState.frame === "polaroid") {
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0, 0, 0, 0.2)";
      ctx.shadowBlur = 12;
      ctx.fillRect(x - 10, y - 10, pw + 20, ph + 20);
      ctx.restore();
    }

    drawPhoto(ctx, img, stripState.adj[i], x, y, pw, ph);

    if (editing && i === stripState.selectedPhoto) {
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "#c98f8f";
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, pw, ph);
      ctx.restore();
    }
  });

  ctx.strokeStyle = ink;
  if (stripState.frame === "thin") {
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, width - 32, height - 32);
  } else if (stripState.frame === "double") {
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, width - 52, height - 52);
  } else if (stripState.frame === "thick") {
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, width - 24, height - 24);
  }

  const y0 = pad + photosH;
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  let lastBaseline = y0;

  if (hasText) {
    let size = titleSize;
    ctx.font = "600 " + size + "px Georgia, serif";
    while (ctx.measureText(text).width > width - pad * 2 && size > 14) {
      size -= 2;
      ctx.font = "600 " + size + "px Georgia, serif";
    }
    lastBaseline = y0 + 20 + titleSize;
    ctx.fillText(text, width / 2, lastBaseline);
  }

  if (hasDate) {
    const today = new Date().toLocaleDateString(undefined, {
      year: "numeric", month: "long", day: "numeric"
    });
    ctx.font = dateSize + "px Georgia, serif";
    const dateBaseline = hasText ? lastBaseline + dateSize * 1.5 : y0 + 20 + dateSize;
    ctx.fillText(today, width / 2, dateBaseline);
  }

  stripState.stickers.forEach(function (st, i) {
    drawSticker(ctx, st, width, height);
    if (editing && i === stripState.selectedSticker) {
      const rad = st.size * width * 0.62;
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = "#6b4f3f";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(st.x * width, st.y * height, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  });
}

// ---------- Chips and swatches ----------
function makeChips(containerId, items, key) {
  const box = document.getElementById(containerId);
  if (!box) return;
  box.innerHTML = "";
  Object.keys(items).forEach(function (value) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "opt-chip";
    b.textContent = items[value];
    if (stripState[key] === value) b.classList.add("active");
    b.addEventListener("click", function () {
      stripState[key] = value;
      box.querySelectorAll(".opt-chip").forEach(function (el) { el.classList.remove("active"); });
      b.classList.add("active");
      drawStrip();
    });
    box.appendChild(b);
  });
}

function makeSwatchRow(containerId, list, isActive, onPick) {
  const box = document.getElementById(containerId);
  if (!box) return;
  box.innerHTML = "";
  list.forEach(function (item) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.style.background = item.color;
    b.title = item.name;
    b.setAttribute("aria-label", item.name);
    if (isActive(item.color)) b.classList.add("active");
    b.addEventListener("click", function () {
      box.querySelectorAll(".swatch").forEach(function (el) { el.classList.remove("active"); });
      b.classList.add("active");
      onPick(item.color);
    });
    box.appendChild(b);
  });
}

function setupTextControls() {
  const input = document.getElementById("text-input");
  const check = document.getElementById("date-check");
  if (input) {
    input.value = stripState.text;
    input.addEventListener("input", function () {
      stripState.text = input.value;
      drawStrip();
    });
  }
  if (check) {
    check.checked = stripState.showDate;
    check.addEventListener("change", function () {
      stripState.showDate = check.checked;
      drawStrip();
    });
  }
}

// ---------- Stickers: controls ----------
function addSticker(type) {
  stripState.stickers.push({
    type: type,
    color: stripState.stickerColor,
    x: 0.5 + (Math.random() - 0.5) * 0.25,
    y: 0.5 + (Math.random() - 0.5) * 0.25,
    size: stripState.stickerSize,
    rot: (Math.random() - 0.5) * 0.5
  });
  stripState.selectedSticker = stripState.stickers.length - 1;
  drawStrip();
}

function setupStickerControls() {
  const box = document.getElementById("sticker-opts");
  if (box) {
    box.innerHTML = "";
    Object.keys(STICKERS).forEach(function (type) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "opt-chip";
      b.textContent = STICKERS[type];
      b.addEventListener("click", function () { addSticker(type); });
      box.appendChild(b);
    });
  }

  makeSwatchRow(
    "sticker-colors",
    STICKER_COLORS,
    function (c) { return c === stripState.stickerColor; },
    function (c) {
      stripState.stickerColor = c;
      const sel = stripState.stickers[stripState.selectedSticker];
      if (sel) { sel.color = c; drawStrip(); }
    }
  );

  const size = document.getElementById("sticker-size");
  if (size) {
    size.addEventListener("input", function () {
      const v = parseInt(size.value, 10) / 100;
      stripState.stickerSize = v;
      const sel = stripState.stickers[stripState.selectedSticker];
      if (sel) { sel.size = v; drawStrip(); }
    });
  }

  const del = document.getElementById("remove-sticker");
  if (del) {
    del.addEventListener("click", function () {
      if (stripState.selectedSticker >= 0) {
        stripState.stickers.splice(stripState.selectedSticker, 1);
        stripState.selectedSticker = -1;
        drawStrip();
      }
    });
  }

  const clear = document.getElementById("clear-stickers");
  if (clear) {
    clear.addEventListener("click", function () {
      stripState.stickers = [];
      stripState.selectedSticker = -1;
      drawStrip();
    });
  }
}

// ---------- Stickers: dragging ----------
function canvasPoint(e) {
  const rect = stripEl.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * stripEl.width / rect.width,
    y: (e.clientY - rect.top) * stripEl.height / rect.height
  };
}

function setupDragging() {
  stripEl.addEventListener("pointerdown", function (e) {
    const p = canvasPoint(e);
    const w = stripEl.width, h = stripEl.height;
    let hit = -1;

    for (let i = stripState.stickers.length - 1; i >= 0; i--) {
      const st = stripState.stickers[i];
      const dx = p.x - st.x * w;
      const dy = p.y - st.y * h;
      if (Math.sqrt(dx * dx + dy * dy) < st.size * w * 0.62) { hit = i; break; }
    }

    stripState.selectedSticker = hit;
    if (hit >= 0) {
      const st = stripState.stickers[hit];
      dragging = { dx: st.x * w - p.x, dy: st.y * h - p.y };
      stripEl.setPointerCapture(e.pointerId);
      const size = document.getElementById("sticker-size");
      if (size) size.value = Math.round(st.size * 100);
    }
    drawStrip();
  });

  stripEl.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    const st = stripState.stickers[stripState.selectedSticker];
    if (!st) return;
    const p = canvasPoint(e);
    st.x = Math.min(1, Math.max(0, (p.x + dragging.dx) / stripEl.width));
    st.y = Math.min(1, Math.max(0, (p.y + dragging.dy) / stripEl.height));
    drawStrip();
  });

  function stopDrag() { dragging = null; }
  stripEl.addEventListener("pointerup", stopDrag);
  stripEl.addEventListener("pointercancel", stopDrag);
}

// ---------- Photo adjust: crop + rotate ----------
function buildPhotoChips() {
  const box = document.getElementById("photo-opts");
  if (!box) return;
  box.innerHTML = "";
  stripState.images.forEach(function (img, i) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "opt-chip";
    b.textContent = "Photo " + (i + 1);
    if (i === stripState.selectedPhoto) b.classList.add("active");
    b.addEventListener("click", function () {
      stripState.selectedPhoto = i;
      box.querySelectorAll(".opt-chip").forEach(function (el) { el.classList.remove("active"); });
      b.classList.add("active");
      syncPhotoControls();
      drawStrip();
    });
    box.appendChild(b);
  });
}

function syncPhotoControls() {
  const a = stripState.adj[stripState.selectedPhoto];
  if (!a) return;
  const z = document.getElementById("zoom-range");
  const px = document.getElementById("panx-range");
  const py = document.getElementById("pany-range");
  if (z) z.value = a.zoom;
  if (px) px.value = a.x;
  if (py) py.value = a.y;
}

function setupPhotoControls() {
  function current() { return stripState.adj[stripState.selectedPhoto]; }

  const left = document.getElementById("rotate-left");
  const right = document.getElementById("rotate-right");
  const reset = document.getElementById("reset-photo");
  const z = document.getElementById("zoom-range");
  const px = document.getElementById("panx-range");
  const py = document.getElementById("pany-range");

  if (left) left.addEventListener("click", function () {
    const a = current(); if (!a) return;
    a.rot = (a.rot + 270) % 360;
    drawStrip();
  });
  if (right) right.addEventListener("click", function () {
    const a = current(); if (!a) return;
    a.rot = (a.rot + 90) % 360;
    drawStrip();
  });
  if (reset) reset.addEventListener("click", function () {
    const a = current(); if (!a) return;
    a.rot = 0; a.zoom = 1; a.x = 0; a.y = 0;
    syncPhotoControls();
    drawStrip();
  });
  if (z) z.addEventListener("input", function () {
    const a = current(); if (!a) return;
    a.zoom = parseFloat(z.value);
    drawStrip();
  });
  if (px) px.addEventListener("input", function () {
    const a = current(); if (!a) return;
    a.x = parseFloat(px.value);
    drawStrip();
  });
  if (py) py.addEventListener("input", function () {
    const a = current(); if (!a) return;
    a.y = parseFloat(py.value);
    drawStrip();
  });
}

// ---------- Start ----------
makeChips("layout-opts", LAYOUTS, "layout");
makeChips("frame-opts", FRAMES, "frame");
makeSwatchRow(
  "bg-opts",
  BACKGROUNDS,
  function (c) { return c === stripState.bg; },
  function (c) { stripState.bg = c; drawStrip(); }
);
setupTextControls();
setupStickerControls();
setupDragging();
setupPhotoControls();

// ---------- Download Photo Strip ----------
function setupDownload() {
  const downloadBtn = document.getElementById("download-btn");

  if (!downloadBtn) return;

  downloadBtn.addEventListener("click", function () {
    if (!stripState.images.length) {
      alert("Please take your photos first!");
      return;
    }

    // Draw a clean version without selection outlines
    drawStrip(true);

    const link = document.createElement("a");
    link.download = "my-memory-booth-strip.png";
    link.href = stripEl.toDataURL("image/png");

    link.click();

    // Restore editing view
    drawStrip(false);
  });
}

setupDownload();
