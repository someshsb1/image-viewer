const canvas = document.querySelector("#viewerCanvas");
const ctx = canvas.getContext("2d");

const imageInput = document.querySelector("#imageInput");
const overlayInput = document.querySelector("#overlayInput");
const imageMeta = document.querySelector("#imageMeta");
const overlayList = document.querySelector("#overlayList");
const statusLog = document.querySelector("#statusLog");
const cursorReadout = document.querySelector("#cursorReadout");
const emptyState = document.querySelector("#emptyState");
const clearOverlays = document.querySelector("#clearOverlays");
const zoomIn = document.querySelector("#zoomIn");
const zoomOut = document.querySelector("#zoomOut");
const resetView = document.querySelector("#resetView");
const showImage = document.querySelector("#showImage");
const showOverlays = document.querySelector("#showOverlays");

const state = {
  image: null,
  imageName: "",
  overlays: [],
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  dragging: false,
  lastX: 0,
  lastY: 0,
};

const overlayColors = [
  "#4cc9f0",
  "#f72585",
  "#ffd166",
  "#8ac926",
  "#ff7b00",
  "#bdb2ff",
  "#06d6a0",
];

function logStatus(message, kind = "info") {
  const stamp = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const prefix = kind === "error" ? "Error" : kind === "warn" ? "Warning" : "Info";
  statusLog.textContent = `[${stamp}] ${prefix}: ${message}\n${statusLog.textContent}`;
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}

function imageSize() {
  if (!state.image) return { width: 1000, height: 1000 };
  return {
    width: state.image.naturalWidth || state.image.width,
    height: state.image.naturalHeight || state.image.height,
  };
}

function resetViewport() {
  const rect = canvas.getBoundingClientRect();
  const { width, height } = imageSize();
  const padding = 48;
  const fitScale = Math.min(
    (rect.width - padding) / width,
    (rect.height - padding) / height,
  );
  state.scale = Number.isFinite(fitScale) && fitScale > 0 ? Math.min(fitScale, 1) : 1;
  state.offsetX = (rect.width - width * state.scale) / 2;
  state.offsetY = (rect.height - height * state.scale) / 2;
  draw();
}

function screenToImage(x, y) {
  return {
    x: (x - state.offsetX) / state.scale,
    y: (y - state.offsetY) / state.scale,
  };
}

function zoomAt(screenX, screenY, factor) {
  const before = screenToImage(screenX, screenY);
  state.scale = Math.max(0.02, Math.min(80, state.scale * factor));
  state.offsetX = screenX - before.x * state.scale;
  state.offsetY = screenY - before.y * state.scale;
  draw();
}

function draw() {
  const rect = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.save();
  ctx.translate(state.offsetX, state.offsetY);
  ctx.scale(state.scale, state.scale);

  if (state.image && showImage.checked) {
    ctx.drawImage(state.image, 0, 0);
  }

  if (showOverlays.checked) {
    state.overlays.forEach((overlay, index) => {
      drawOverlay(overlay, overlayColors[index % overlayColors.length]);
    });
  }

  ctx.restore();
  emptyState.classList.toggle("hidden", Boolean(state.image));
  updateReadout();
}

function drawOverlay(overlay, color) {
  ctx.save();
  ctx.lineWidth = Math.max(1 / state.scale, 1.4);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = overlay.kind === "atlas" ? 0.74 : 0.95;

  overlay.lines.forEach((line) => {
    ctx.beginPath();
    ctx.moveTo(line[0].x, line[0].y);
    for (let i = 1; i < line.length; i += 1) {
      ctx.lineTo(line[i].x, line[i].y);
    }
    ctx.stroke();
  });

  overlay.polygons.forEach((polygon) => {
    if (polygon.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(polygon[0].x, polygon[0].y);
    for (let i = 1; i < polygon.length; i += 1) {
      ctx.lineTo(polygon[i].x, polygon[i].y);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.stroke();
  });

  const radius = Math.max(2 / state.scale, 1.6);
  overlay.points.forEach((point) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.radius || radius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function updateReadout(point) {
  const zoom = Math.round(state.scale * 100);
  if (!point) {
    cursorReadout.textContent = `x: -, y: -, zoom: ${zoom}%`;
    return;
  }
  const imagePoint = screenToImage(point.x, point.y);
  cursorReadout.textContent = `x: ${Math.round(imagePoint.x)}, y: ${Math.round(
    imagePoint.y,
  )}, zoom: ${zoom}%`;
}

async function loadImage(file) {
  return loadImageBlob(file, file.name, file.size);
}

async function loadImageBlob(blob, name, size = 0) {
  const ext = name.split(".").pop().toLowerCase();
  const url = URL.createObjectURL(blob);
  try {
    const bitmap = await decodeImage(blob, url, name);
    state.image = bitmap;
    state.imageName = name;
    const { width, height } = imageSize();
    imageMeta.classList.remove("empty");
    imageMeta.textContent = `${name}\n${width} x ${height}px, ${formatBytes(size)}`;
    logStatus(`Loaded image ${name}`);
    resetViewport();
  } catch (error) {
    const details = ext === "jp2" || ext === "j2k" || ext === "tif" || ext === "tiff"
      ? "This browser does not expose a native decoder for that file. Convert to PNG/WebP or run this app with a browser build that supports the format."
      : error.message;
    logStatus(`${name} could not be decoded. ${details}`, "error");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function decodeImage(blob, url, name) {
  if ("ImageDecoder" in window) {
    try {
      const decoder = new ImageDecoder({
        data: await blob.arrayBuffer(),
        type: blob.type || mimeFromName(name),
      });
      const { image } = await decoder.decode();
      return image;
    } catch {
      // Fall through to the browser image element path.
    }
  }

  try {
    return await createImageBitmap(blob);
  } catch {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  }
}

function mimeFromName(name) {
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "tif" || ext === "tiff") return "image/tiff";
  if (ext === "jp2" || ext === "j2k" || ext === "jpf" || ext === "jpx") return "image/jp2";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

async function loadOverlays(files) {
  const entries = [];
  for (const file of files) {
    entries.push({ name: file.name, text: await file.text() });
  }
  loadOverlayEntries(entries);
}

function loadOverlayEntries(entries) {
  const loaded = [];
  for (const entry of entries) {
    try {
      loaded.push(parseOverlay(entry.name, entry.text));
    } catch (error) {
      logStatus(`${entry.name} overlay failed: ${error.message}`, "error");
    }
  }
  state.overlays.push(...loaded);
  if (loaded.length) {
    logStatus(`Loaded ${loaded.length} overlay file${loaded.length === 1 ? "" : "s"}`);
  }
  renderOverlayList();
  draw();
}

async function loadStartupInputs() {
  const params = new URLSearchParams(window.location.search);
  const imageUrl = params.get("imageUrl");
  const imageName = params.get("imageName") || filenameFromUrl(imageUrl) || "startup-image";
  if (imageUrl) {
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const blob = await response.blob();
      await loadImageBlob(blob, imageName, blob.size);
    } catch (error) {
      logStatus(`Startup image failed: ${error.message}`, "error");
    }
  }

  const overlayUrls = params.getAll("overlayUrl");
  const overlayNames = params.getAll("overlayName");
  const entries = [];
  for (let index = 0; index < overlayUrls.length; index += 1) {
    const url = overlayUrls[index];
    const name = overlayNames[index] || filenameFromUrl(url) || `overlay-${index + 1}`;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      entries.push({ name, text: await response.text() });
    } catch (error) {
      logStatus(`${name} startup overlay failed: ${error.message}`, "error");
    }
  }
  if (entries.length) loadOverlayEntries(entries);
}

function parseOverlay(name, text) {
  const ext = name.split(".").pop().toLowerCase();
  if (ext === "swc") return parseSwc(name, text);
  return parseJsonOverlay(name, text);
}

function parseSwc(name, text) {
  const nodes = new Map();
  const points = [];
  const lines = [];

  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .forEach((line) => {
      const parts = line.split(/\s+/).map(Number);
      if (parts.length < 7 || parts.some((value) => Number.isNaN(value))) return;
      const [id, type, x, y, z, radius, parentId] = parts;
      const point = { id, type, x, y, z, radius: Math.max(radius, 1) };
      nodes.set(id, point);
      points.push(point);
      if (parentId !== -1 && nodes.has(parentId)) {
        lines.push([nodes.get(parentId), point]);
      }
    });

  if (!points.length) throw new Error("No valid SWC nodes found.");
  return { name, kind: "swc", points, lines, polygons: [] };
}

function parseJsonOverlay(name, text) {
  const data = JSON.parse(text);
  const kind = detectJsonKind(name, data);
  const overlay = { name, kind, points: [], lines: [], polygons: [] };
  collectGeometry(data, overlay);
  if (!overlay.points.length && !overlay.lines.length && !overlay.polygons.length) {
    throw new Error("No supported point, line, polygon, node, edge, or contour geometry found.");
  }
  return overlay;
}

function detectJsonKind(name, data) {
  const lowerName = name.toLowerCase();
  const declared = String(data.type || data.kind || data.format || "").toLowerCase();
  if (lowerName.includes("atlas") || declared.includes("atlas") || data.regions) return "atlas";
  if (lowerName.includes("skeleton") || declared.includes("skeleton") || data.skeleton) {
    return "skeleton";
  }
  if (data.nodes || data.edges || data.vertices) return "skeleton";
  return "json";
}

function collectGeometry(value, overlay, parent = null) {
  if (!value) return;

  if (Array.isArray(value)) {
    if (isPointArray(value)) {
      overlay.points.push(toPoint(value));
      return;
    }
    if (value.every(isPointLike)) {
      const line = value.map(toPoint);
      overlay.lines.push(line);
      if (line.length > 2 && closesShape(line)) overlay.polygons.push(line);
      return;
    }
    value.forEach((item) => collectGeometry(item, overlay, parent));
    return;
  }

  if (typeof value !== "object") return;

  const nodes = normalizeNodeList(value.nodes || value.vertices || value.points);
  const edges = value.edges || value.links || value.segments;
  if (nodes.length && Array.isArray(edges)) {
    const nodeMap = new Map(nodes.map((node, index) => [String(node.id ?? index), node]));
    nodes.forEach((node) => overlay.points.push(node));
    edges.forEach((edge) => {
      const pair = Array.isArray(edge)
        ? edge
        : [edge.source ?? edge.from ?? edge.a, edge.target ?? edge.to ?? edge.b];
      const first = nodeMap.get(String(pair[0]));
      const second = nodeMap.get(String(pair[1]));
      if (first && second) overlay.lines.push([first, second]);
    });
  }

  if (isPointLike(value)) overlay.points.push(toPoint(value));
  if (Array.isArray(value.line) && value.line.every(isPointLike)) {
    overlay.lines.push(value.line.map(toPoint));
  }
  if (Array.isArray(value.polyline) && value.polyline.every(isPointLike)) {
    overlay.lines.push(value.polyline.map(toPoint));
  }
  if (Array.isArray(value.polygon) && value.polygon.every(isPointLike)) {
    overlay.polygons.push(value.polygon.map(toPoint));
  }
  if (Array.isArray(value.contour) && value.contour.every(isPointLike)) {
    overlay.polygons.push(value.contour.map(toPoint));
  }

  Object.entries(value).forEach(([key, child]) => {
    if (["nodes", "vertices", "points", "edges", "links", "segments"].includes(key)) return;
    collectGeometry(child, overlay, value);
  });
}

function normalizeNodeList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter(isPointLike).map(toPoint);
}

function isPointArray(value) {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.length <= 4 &&
    value.every((item) => typeof item === "number")
  );
}

function isPointLike(value) {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    ((Number.isFinite(value.x) && Number.isFinite(value.y)) ||
      isPointArray(value) ||
      (Number.isFinite(value[0]) && Number.isFinite(value[1])))
  );
}

function toPoint(value) {
  if (Array.isArray(value)) {
    return { x: Number(value[0]), y: Number(value[1]), z: Number(value[2] || 0) };
  }
  return {
    ...value,
    x: Number(value.x ?? value[0]),
    y: Number(value.y ?? value[1]),
    z: Number(value.z ?? value[2] ?? 0),
    radius: Number(value.radius ?? value.r ?? 0) || undefined,
  };
}

function closesShape(line) {
  const first = line[0];
  const last = line[line.length - 1];
  return Math.abs(first.x - last.x) < 0.001 && Math.abs(first.y - last.y) < 0.001;
}

function renderOverlayList() {
  if (!state.overlays.length) {
    overlayList.className = "overlay-list empty";
    overlayList.textContent = "No overlays loaded";
    return;
  }
  overlayList.className = "overlay-list";
  overlayList.replaceChildren(
    ...state.overlays.map((overlay) => {
      const item = document.createElement("div");
      item.className = "overlay-item";
      const text = document.createElement("div");
      const name = document.createElement("div");
      name.className = "overlay-name";
      name.textContent = overlay.name;
      const kind = document.createElement("div");
      kind.className = "overlay-kind";
      kind.textContent = overlay.kind.toUpperCase();
      text.append(name, kind);
      const count = document.createElement("div");
      count.className = "overlay-count";
      count.textContent = `${overlay.points.length + overlay.lines.length + overlay.polygons.length}`;
      item.append(text, count);
      return item;
    }),
  );
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function filenameFromUrl(url) {
  if (!url) return "";
  const path = new URL(url, window.location.href).pathname;
  return decodeURIComponent(path.split("/").filter(Boolean).pop() || "");
}

imageInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) loadImage(file);
});

overlayInput.addEventListener("change", (event) => {
  loadOverlays([...event.target.files]);
  overlayInput.value = "";
});

clearOverlays.addEventListener("click", () => {
  state.overlays = [];
  renderOverlayList();
  draw();
  logStatus("Cleared overlays");
});

zoomIn.addEventListener("click", () => {
  const rect = canvas.getBoundingClientRect();
  zoomAt(rect.width / 2, rect.height / 2, 1.25);
});

zoomOut.addEventListener("click", () => {
  const rect = canvas.getBoundingClientRect();
  zoomAt(rect.width / 2, rect.height / 2, 0.8);
});

resetView.addEventListener("click", resetViewport);
showImage.addEventListener("change", draw);
showOverlays.addEventListener("change", draw);

canvas.addEventListener("pointerdown", (event) => {
  state.dragging = true;
  state.lastX = event.clientX;
  state.lastY = event.clientY;
  canvas.classList.add("dragging");
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  updateReadout(point);
  if (!state.dragging) return;
  state.offsetX += event.clientX - state.lastX;
  state.offsetY += event.clientY - state.lastY;
  state.lastX = event.clientX;
  state.lastY = event.clientY;
  draw();
});

canvas.addEventListener("pointerup", (event) => {
  state.dragging = false;
  canvas.classList.remove("dragging");
  canvas.releasePointerCapture(event.pointerId);
});

canvas.addEventListener("pointerleave", () => {
  if (!state.dragging) updateReadout();
});

canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const factor = event.deltaY < 0 ? 1.12 : 0.89;
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, factor);
  },
  { passive: false },
);

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
renderOverlayList();
loadStartupInputs();
