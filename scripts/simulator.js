var COLS = 24;
var ROWS = 16;
var DETECTION_RADIUS_TILES = 14;
var ASTAR_WEIGHT = 1.5;

var TILE_GRASS = 0;
var TILE_WALL = 1;
var TILE_WATER = 2;
var TILE_FIRE = 3;

var ZOMBIE_MALUS = {
  0: 0,
  2: 8,
  3: 16,
  1: -1
};

var container = document.getElementById("canvasContainer");
var canvas = document.getElementById("simCanvas");
var ctx = canvas.getContext("2d");

var tileSize = 32;
var grid = [];
var grassNoise = [];

for (var r = 0; r < ROWS; r++) {
  var rowTiles = [];
  var rowNoise = [];
  for (var c = 0; c < COLS; c++) {
    rowTiles.push(TILE_GRASS);
    rowNoise.push((r * 37 + c * 17) % 5);
  }
  grid.push(rowTiles);
  grassNoise.push(rowNoise);
}

var player = { x: 18, y: 8 };
var mobs = [];
var activeBrush = TILE_WALL;
var isPlaying = true;
var zombieSpeed = 2.2;
var showPath = true;
var showExplored = true;
var showRadius = true;
var isPointerDown = false;
var activePointerButton = 0;
var lastTime = 0;
var toastTimer = null;
var animClock = 0;
var stepAccumulator = 0;
var lastFireSignature = "";

var toastMsg = document.getElementById("toastMsg");
var btnPlayPause = document.getElementById("btnPlayPause");
var playPauseIcon = document.getElementById("playPauseIcon");
var playPauseText = document.getElementById("playPauseText");
var speedSlider = document.getElementById("speedSlider");
var speedValue = document.getElementById("speedValue");
var fireOverlayLayer = document.getElementById("fireOverlayLayer");

var ASSET_PATHS = {
  grass: "./assets/grass.png",
  stone: "./assets/stone_block.png",
  player: "./assets/steve_face.png",
  zombie: "./assets/zombie_face.png",
  fire: "./assets/fire_500x656px.gif"
};

var assets = {};
var assetLoaded = {
  grass: false,
  player: false,
  zombie: false,
  fire: false,
  stone: false
};

function preloadAssets() {
  var keys = ["grass", "stone", "player", "zombie", "fire"];
  for (var i = 0; i < keys.length; i++) {
    (function (keyName) {
      var img = new Image();
      img.onload = function () {
        assetLoaded[keyName] = true;
        syncFireOverlay();
      };
      img.onerror = function () {
        assetLoaded[keyName] = false;
      };
      img.src = ASSET_PATHS[keyName];
      assets[keyName] = img;
    })(keys[i]);
  }
}

function isAssetReady(keyName) {
  var img = assets[keyName];
  return assetLoaded[keyName] && img && img.complete && img.naturalWidth > 0;
}

function syncFireOverlay(force) {
  if (!isAssetReady("fire")) {
    if (fireOverlayLayer.childElementCount > 0) {
      fireOverlayLayer.innerHTML = "";
    }
    lastFireSignature = "";
    return;
  }

  var fireCoords = [];
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      if (grid[y][x] === TILE_FIRE) {
        fireCoords.push(x + "," + y);
      }
    }
  }

  var sig = tileSize.toFixed(1) + "|" + fireCoords.join(";");
  if (!force && sig === lastFireSignature) {
    return;
  }
  lastFireSignature = sig;

  fireOverlayLayer.innerHTML = "";
  for (var i = 0; i < fireCoords.length; i++) {
    var parts = fireCoords[i].split(",");
    var fx = Number(parts[0]);
    var fy = Number(parts[1]);
    var el = document.createElement("img");
    el.src = ASSET_PATHS.fire;
    el.alt = "Fire";
    el.style.position = "absolute";
    el.style.left = fx * tileSize + "px";
    el.style.top = fy * tileSize + "px";
    el.style.width = tileSize + "px";
    el.style.height = tileSize + "px";
    el.style.objectFit = "cover";
    el.style.imageRendering = "pixelated";
    fireOverlayLayer.appendChild(el);
  }
}

function showToast(text, duration) {
  if (duration === undefined) duration = 2600;
  toastMsg.textContent = text;
  toastMsg.classList.remove("opacity-0");
  toastMsg.classList.add("opacity-100");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toastMsg.classList.remove("opacity-100");
    toastMsg.classList.add("opacity-0");
  }, duration);
}

function getBlockPenalty(tile) {
  return ZOMBIE_MALUS[tile];
}

function createMob(tx, ty) {
  return {
    x: tx,
    y: ty,
    rx: tx,
    ry: ty,
    path: [],
    closedSet: [],
    openSet: [],
    totalCost: 0,
    stuck: false
  };
}

function resetMobs(startX, startY) {
  if (startX === undefined) startX = 4;
  if (startY === undefined) startY = 8;
  mobs = [createMob(startX, startY)];
  updateAllPaths();
}

function buildFireTrap() {
  clearBlocks(false);
  player.x = 17;
  player.y = 8;
  resetMobs(5, 8);

  for (var y = 5; y <= 11; y++) {
    grid[y][11] = TILE_FIRE;
  }
  grid[7][12] = TILE_WATER;
  grid[8][12] = TILE_WATER;
  grid[9][12] = TILE_WATER;
  grid[4][11] = TILE_WALL;
  grid[12][11] = TILE_WALL;

  updateAllPaths();
}

function buildLShapeTrap() {
  clearBlocks(false);
  player.x = 18;
  player.y = 8;
  resetMobs(4, 8);

  for (var y = 4; y <= 12; y++) {
    grid[y][12] = TILE_WALL;
  }
  for (var x = 9; x <= 12; x++) {
    grid[4][x] = TILE_WALL;
    grid[12][x] = TILE_WALL;
  }
  updateAllPaths();
  showToast("L-Shape Trap loaded.");
}

function clearBlocks(notify) {
  if (notify === undefined) notify = true;
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      grid[y][x] = TILE_GRASS;
    }
  }
  updateAllPaths();
  if (notify) showToast("Cleared grid to grass.");
}

function makeKey(x, y) {
  return x + "," + y;
}

function heuristic(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function computeAStar(startX, startY, goalX, goalY, weight) {
  if (weight === undefined) weight = ASTAR_WEIGHT;

  var sx = Math.round(startX);
  var sy = Math.round(startY);
  var gx = Math.round(goalX);
  var gy = Math.round(goalY);

  if (sx === gx && sy === gy) {
    return { path: [], closedSet: [], openSet: [], totalCost: 0 };
  }

  var openList = [];
  var openLookup = {};
  var closedLookup = {};
  var closedList = [];
  var cameFrom = {};
  var gScore = {};

  var startKey = makeKey(sx, sy);
  gScore[startKey] = 0;
  var startNode = {
    x: sx,
    y: sy,
    g: 0,
    f: weight * heuristic(sx, sy, gx, gy)
  };
  openList.push(startNode);
  openLookup[startKey] = startNode;

  var dirs = [
    { dx: 1, dy: 0 },
    { dx: -1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 0, dy: -1 }
  ];

  var iterations = 0;
  var maxIterations = 800;

  while (openList.length > 0 && iterations++ < maxIterations) {
    var bestIdx = 0;
    for (var i = 1; i < openList.length; i++) {
      if (openList[i].f < openList[bestIdx].f) {
        bestIdx = i;
      }
    }

    var current = openList.splice(bestIdx, 1)[0];
    var cKey = makeKey(current.x, current.y);
    delete openLookup[cKey];
    closedLookup[cKey] = true;
    closedList.push(current);

    if (current.x === gx && current.y === gy) {
      var path = [];
      var traceKey = cKey;
      while (traceKey !== startKey) {
        var parts = traceKey.split(",");
        path.unshift({ x: Number(parts[0]), y: Number(parts[1]) });
        traceKey = cameFrom[traceKey];
        if (!traceKey) break;
      }

      var openRemaining = [];
      for (var k in openLookup) {
        openRemaining.push(openLookup[k]);
      }

      return {
        path: path,
        closedSet: closedList,
        openSet: openRemaining,
        totalCost: current.g
      };
    }

    for (var d = 0; d < dirs.length; d++) {
      var nx = current.x + dirs[d].dx;
      var ny = current.y + dirs[d].dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;

      var penalty = getBlockPenalty(grid[ny][nx]);
      if (penalty === -1) continue;

      var nKey = makeKey(nx, ny);
      if (closedLookup[nKey]) continue;

      var tentativeG = current.g + 1 + penalty;
      var existingG = gScore[nKey];

      if (existingG === undefined || tentativeG < existingG) {
        cameFrom[nKey] = cKey;
        gScore[nKey] = tentativeG;
        var f = tentativeG + weight * heuristic(nx, ny, gx, gy);

        if (!openLookup[nKey]) {
          var nNode = { x: nx, y: ny, g: tentativeG, f: f };
          openList.push(nNode);
          openLookup[nKey] = nNode;
        } else {
          openLookup[nKey].g = tentativeG;
          openLookup[nKey].f = f;
        }
      }
    }
  }

  var openEnd = [];
  for (var ok in openLookup) {
    openEnd.push(openLookup[ok]);
  }

  return {
    path: [],
    closedSet: closedList,
    openSet: openEnd,
    totalCost: 0
  };
}

function updateAllPaths() {
  for (var i = 0; i < mobs.length; i++) {
    var m = mobs[i];
    var dist = Math.hypot(player.x - m.x, player.y - m.y);
    if (dist > DETECTION_RADIUS_TILES) {
      m.path = [];
      m.closedSet = [];
      m.openSet = [];
      m.totalCost = 0;
      m.stuck = false;
      continue;
    }

    var res = computeAStar(m.x, m.y, player.x, player.y, ASTAR_WEIGHT);
    m.path = res.path;
    m.closedSet = res.closedSet;
    m.openSet = res.openSet;
    m.totalCost = res.totalCost;
    m.stuck = res.path.length === 0 && dist > 0.5;
  }
}

function stepMobs() {
  for (var i = 0; i < mobs.length; i++) {
    var m = mobs[i];
    var dist = Math.hypot(player.x - m.x, player.y - m.y);
    if (dist > DETECTION_RADIUS_TILES || (m.x === player.x && m.y === player.y)) {
      continue;
    }

    var res = computeAStar(m.x, m.y, player.x, player.y, ASTAR_WEIGHT);
    if (res.path.length > 0) {
      m.x = res.path[0].x;
      m.y = res.path[0].y;
      m.stuck = false;
    } else {
      m.stuck = true;
    }
  }
  updateAllPaths();
}

function movePlayer(dx, dy) {
  var nx = player.x + dx;
  var ny = player.y + dy;
  if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) return;
  if (grid[ny][nx] === TILE_WALL) return;
  player.x = nx;
  player.y = ny;
  updateAllPaths();
}

window.addEventListener("keydown", function (e) {
  var k = e.key.toLowerCase();
  if (k === "arrowup" || k === "arrowdown" || k === "arrowleft" || k === "arrowright" || k === " ") {
    e.preventDefault();
  }
  if (k === "w" || k === "arrowup") movePlayer(0, -1);
  else if (k === "s" || k === "arrowdown") movePlayer(0, 1);
  else if (k === "a" || k === "arrowleft") movePlayer(-1, 0);
  else if (k === "d" || k === "arrowright") movePlayer(1, 0);
  else if (k === " ") togglePlayPause();
});

var brushMap = {
  wall: TILE_WALL,
  water: TILE_WATER,
  fire: TILE_FIRE,
  grass: TILE_GRASS
};

var brushButtons = document.querySelectorAll(".brush-btn");
for (var b = 0; b < brushButtons.length; b++) {
  brushButtons[b].addEventListener("click", function () {
    activeBrush = brushMap[this.dataset.brush];
    for (var j = 0; j < brushButtons.length; j++) {
      brushButtons[j].className = "brush-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 transition flex items-center gap-1.5";
    }
    this.className = "brush-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-700 border border-amber-400 text-white transition flex items-center gap-1.5 shadow";
  });
}

function getTileFromEvent(e) {
  var rect = canvas.getBoundingClientRect();
  return {
    x: Math.floor((e.clientX - rect.left) / tileSize),
    y: Math.floor((e.clientY - rect.top) / tileSize)
  };
}

function applyBrushAt(x, y, forceGrass) {
  if (forceGrass === undefined) forceGrass = false;
  if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
  var tile = forceGrass ? TILE_GRASS : activeBrush;
  if (tile === TILE_WALL) {
    if (x === player.x && y === player.y) return;
    for (var i = 0; i < mobs.length; i++) {
      if (mobs[i].x === x && mobs[i].y === y) return;
    }
  }
  grid[y][x] = tile;
  updateAllPaths();
}

canvas.addEventListener("contextmenu", function (e) {
  e.preventDefault();
});

canvas.addEventListener("pointerdown", function (e) {
  isPointerDown = true;
  activePointerButton = e.button;
  var pos = getTileFromEvent(e);
  applyBrushAt(pos.x, pos.y, e.button === 2 || e.shiftKey);
});

canvas.addEventListener("pointermove", function (e) {
  if (!isPointerDown) return;
  var pos = getTileFromEvent(e);
  applyBrushAt(pos.x, pos.y, activePointerButton === 2 || e.shiftKey);
});

window.addEventListener("pointerup", function () {
  isPointerDown = false;
});

function togglePlayPause() {
  isPlaying = !isPlaying;
  if (playPauseIcon) {
    playPauseIcon.textContent = isPlaying ? "⏸" : "▶";
  }
  playPauseText.textContent = isPlaying ? "Pause" : "Play";
}

btnPlayPause.addEventListener("click", togglePlayPause);

document.getElementById("btnStep").addEventListener("click", function () {
  if (isPlaying) togglePlayPause();
  stepMobs();
});

speedSlider.addEventListener("input", function (e) {
  zombieSpeed = parseFloat(e.target.value);
  speedValue.textContent = zombieSpeed.toFixed(1) + " blocks / second";
});

document.getElementById("togglePath").addEventListener("change", function (e) {
  showPath = e.target.checked;
});

document.getElementById("toggleExplored").addEventListener("change", function (e) {
  showExplored = e.target.checked;
});

document.getElementById("toggleRadius").addEventListener("change", function (e) {
  showRadius = e.target.checked;
});

document.getElementById("btnAddMob").addEventListener("click", function () {
  for (var tries = 0; tries < 100; tries++) {
    var rx = Math.floor(Math.random() * COLS);
    var ry = Math.floor(Math.random() * ROWS);
    if (grid[ry][rx] === TILE_GRASS && (rx !== player.x || ry !== player.y)) {
      mobs.push(createMob(rx, ry));
      updateAllPaths();
      showToast("Spawned zombie #" + mobs.length + ".");
      return;
    }
  }
});

document.getElementById("btnKillAllMobs").addEventListener("click", function () {
  mobs = [];
  updateAllPaths();
  showToast("Killed all mobs.");
});

document.getElementById("btnClearWorld").addEventListener("click", function () {
  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      grid[y][x] = TILE_GRASS;
    }
  }
  mobs = [];
  updateAllPaths();
  showToast("Cleared world.");
});

function resizeCanvas() {
  var rect = container.getBoundingClientRect();
  var dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  tileSize = Math.min(rect.width / COLS, rect.height / ROWS);
  syncFireOverlay(true);
}

window.addEventListener("resize", resizeCanvas);

function drawBadge(x, y, size, label, color) {
  if (size < 22) return;
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x + size - 19, y + 2, 17, 11);
  ctx.fillStyle = color;
  ctx.font = "bold " + Math.max(8, Math.floor(size * 0.22)) + "px monospace";
  ctx.textAlign = "right";
  ctx.fillText(label, x + size - 3, y + 10);
}

function drawGrass(x, y, size, noise) {
  if (isAssetReady("grass")) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(assets.grass, x, y, size, size);
  } else {
    var shades = ["#3a6e29", "#3f762c", "#356625", "#427c2e", "#386b27"];
    ctx.fillStyle = shades[noise];
    ctx.fillRect(x, y, size, size);
  }
  ctx.strokeStyle = "rgba(0,0,0,0.16)";
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
}

function drawCobble(x, y, size) {
  if (isAssetReady("stone")) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(assets.stone, x, y, size, size);
  } else {
    ctx.fillStyle = "#57534e";
    ctx.fillRect(x, y, size, size);
    var p = size / 4;
    ctx.fillStyle = "#78716c";
    ctx.fillRect(x + 1, y + 1, p * 2 - 2, p * 2 - 2);
    ctx.fillRect(x + p * 2 + 1, y + 1, p * 2 - 2, p * 2 - 2);
    ctx.fillRect(x + 1, y + p * 2 + 1, p * 1.4 - 1, p * 2 - 2);
    ctx.fillRect(x + p * 1.4 + 1, y + p * 2 + 1, p * 2.6 - 2, p * 2 - 2);
  }
  ctx.strokeStyle = "#292524";
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  drawBadge(x, y, size, "-1", "#fda4af");
}

function drawWater(x, y, size) {
  ctx.fillStyle = "#0284c7";
  ctx.fillRect(x, y, size, size);
  var wave = Math.sin(animClock * 4 + x * 0.1) * 2;
  ctx.fillStyle = "rgba(186, 230, 253, 0.35)";
  ctx.fillRect(x + 3, y + size * 0.25 + wave, size * 0.45, 3);
  ctx.fillRect(x + size * 0.4, y + size * 0.65 - wave, size * 0.45, 3);
  ctx.strokeStyle = "#0369a1";
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  drawBadge(x, y, size, "+8", "#bae6fd");
}

function drawFire(x, y, size) {
  if (isAssetReady("fire")) {
    ctx.fillStyle = "#7c2d12";
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = "#7c2d12";
    ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
    drawBadge(x, y, size, "+16", "#fef08a");
    return;
  }
  ctx.fillStyle = "#9a3412";
  ctx.fillRect(x, y, size, size);
  var flicker = Math.sin(animClock * 12 + x * 0.5 + y * 0.3) * (size * 0.08);
  ctx.fillStyle = "#f97316";
  ctx.fillRect(x + size * 0.12, y + size * 0.2 + flicker, size * 0.76, size * 0.72 - flicker);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(x + size * 0.28, y + size * 0.42 - flicker * 0.5, size * 0.44, size * 0.46 + flicker * 0.5);
  ctx.strokeStyle = "#7c2d12";
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  drawBadge(x, y, size, "+16", "#fef08a");
}

function drawPlayer(size) {
  var px = player.x * size;
  var py = player.y * size;
  var pad = size * 0.1;
  var s = size - pad * 2;

  if (isAssetReady("player")) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(assets.player, px + pad, py + pad, s, s);
    ctx.restore();
  } else {
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(px + pad, py + pad, s, s);
  }
}

function drawMob(m, size) {
  var cx = m.rx * size;
  var cy = m.ry * size;
  var pad = size * 0.1;
  var s = size - pad * 2;

  ctx.fillStyle = m.stuck ? "#f43f5e" : "#14532d";
  ctx.fillRect(cx + pad - 1.5, cy + pad - 1.5, s + 3, s + 3);

  if (isAssetReady("zombie")) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(assets.zombie, cx + pad, cy + pad, s, s);
    ctx.restore();
  } else {
    ctx.fillStyle = "#4f8b37";
    ctx.fillRect(cx + pad, cy + pad, s, s);
    ctx.fillStyle = "#3b6e28";
    ctx.fillRect(cx + pad, cy + pad, s, s * 0.25);
    ctx.fillStyle = "#18181b";
    ctx.fillRect(cx + pad + s * 0.16, cy + pad + s * 0.40, s * 0.22, s * 0.15);
    ctx.fillRect(cx + pad + s * 0.62, cy + pad + s * 0.40, s * 0.22, s * 0.15);
  }

  if (m.stuck) {
    ctx.fillStyle = "#fb7185";
    ctx.font = "bold " + Math.max(10, Math.floor(size * 0.36)) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("?", cx + size / 2, cy - 2);
  }
}

function render() {
  var w = canvas.width / (window.devicePixelRatio || 1);
  var h = canvas.height / (window.devicePixelRatio || 1);
  ctx.clearRect(0, 0, w, h);
  syncFireOverlay();

  for (var y = 0; y < ROWS; y++) {
    for (var x = 0; x < COLS; x++) {
      var px = x * tileSize;
      var py = y * tileSize;
      var t = grid[y][x];
      if (t === TILE_WALL) drawCobble(px, py, tileSize);
      else if (t === TILE_WATER) drawWater(px, py, tileSize);
      else if (t === TILE_FIRE) drawFire(px, py, tileSize);
      else drawGrass(px, py, tileSize, grassNoise[y][x]);
    }
  }

  if (showExplored) {
    for (var i = 0; i < mobs.length; i++) {
      var m = mobs[i];
      ctx.fillStyle = "rgba(251, 191, 36, 0.26)";
      for (var c = 0; c < m.closedSet.length; c++) {
        var cn = m.closedSet[c];
        ctx.fillRect(cn.x * tileSize + 2, cn.y * tileSize + 2, tileSize - 4, tileSize - 4);
      }
      ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
      for (var o = 0; o < m.openSet.length; o++) {
        var on = m.openSet[o];
        ctx.fillRect(on.x * tileSize + 2, on.y * tileSize + 2, tileSize - 4, tileSize - 4);
      }
    }
  }

  if (showRadius) {
    ctx.save();
    ctx.strokeStyle = "rgba(34, 211, 238, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc((player.x + 0.5) * tileSize, (player.y + 0.5) * tileSize, DETECTION_RADIUS_TILES * tileSize, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (showPath) {
    for (var p = 0; p < mobs.length; p++) {
      var pm = mobs[p];
      if (pm.path.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = "rgba(163, 230, 53, 0.95)";
      ctx.lineWidth = Math.max(2.5, tileSize * 0.1);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo((pm.rx + 0.5) * tileSize, (pm.ry + 0.5) * tileSize);
      for (var s = 0; s < pm.path.length; s++) {
        var step = pm.path[s];
        ctx.lineTo((step.x + 0.5) * tileSize, (step.y + 0.5) * tileSize);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPlayer(tileSize);
  for (var z = 0; z < mobs.length; z++) {
    drawMob(mobs[z], tileSize);
  }
}

function animate(timestamp) {
  if (!lastTime) lastTime = timestamp;
  var dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;
  animClock += dt;

  if (isPlaying) {
    stepAccumulator += dt * zombieSpeed;
    while (stepAccumulator >= 1) {
      stepAccumulator -= 1;
      stepMobs();
    }
  }

  var lerpSpeed = Math.min(1, dt * 14);
  for (var i = 0; i < mobs.length; i++) {
    mobs[i].rx += (mobs[i].x - mobs[i].rx) * lerpSpeed;
    mobs[i].ry += (mobs[i].y - mobs[i].ry) * lerpSpeed;
  }

  render();
  requestAnimationFrame(animate);
}

window.onload = function () {
  resizeCanvas();
  preloadAssets();
  buildFireTrap();
  requestAnimationFrame(animate);
};