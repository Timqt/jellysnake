(function () {
  "use strict";

  /* ============================================================
     果冻蛇 · 街机玩法（飞行 / 降落）
     作为 index.html 的独立脚本加载，使用同一块 1024x576 Canvas。
     经典模式的数据、关卡和逻辑完全不改动。
     ============================================================ */

  var W = 1024, H = 576, TAU = Math.PI * 2;
  var cv = document.getElementById("cv");
  var ctx = cv.getContext("2d");

  var active = false;
  var mode = "flight";          // flight | landing
  var idx = 0;
  var resultShown = false;
  var homeMode = "classic";     // classic | flight | landing
  var held = { up: false, down: false, left: false, right: false };
  var pointerSteer = null;
  var flight = null, landing = null;

  var HAS_PTR = "PointerEvent" in window;
  function pointerIdOf(e) {
    if (e.changedTouches && e.changedTouches.length) return "t" + e.changedTouches[0].identifier;
    return e.pointerId !== undefined ? e.pointerId : "mouse";
  }

  var BEST_KEY = "jelly_arcade_v1";
  var best = {};
  try {
    var storedBest = JSON.parse(localStorage.getItem(BEST_KEY) || "{}");
    best = storedBest && typeof storedBest === "object" && !Array.isArray(storedBest) ? storedBest : {};
  } catch (e) { best = {}; }
  function saveBest() {
    try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) {}
  }
  function getBest(m, i) {
    var v = best[m + "-" + i];
    return typeof v === "number" && isFinite(v) && v > 0 ? v : 0;
  }
  function setBest(m, i, v) {
    var k = m + "-" + i;
    v = Math.max(0, Math.floor(Number(v) || 0));
    if (v > getBest(m, i)) { best[k] = v; saveBest(); }
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 皮肤：读取主页面选好的配色 ---------- */
  function skin() {
    var fallback = { hi: "#D8FFEC", light: "#8CF6C5", mid: "#45DE9B", deep: "#16A96B", edge: "#074532" };
    try {
      var reg = window.JELLY_SNAKE_SKINS;
      if (reg && reg.get) { var g = reg.get(save.skin); if (g && g.light && g.mid) return g; }
      if (reg && reg.byId && Object.prototype.hasOwnProperty.call(reg.byId, save.skin)) return reg.byId[save.skin];
    } catch (e) {}
    return fallback;
  }
  function rgba(hex, a) {
    try {
      if (window.JELLY_SNAKE_SKINS && window.JELLY_SNAKE_SKINS.rgba) return window.JELLY_SNAKE_SKINS.rgba(hex, a);
    } catch (e) {}
    return "rgba(20,110,70," + a + ")";
  }
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function hitCircle(ax, ay, ar, bx, by, br) {
    var dx = ax - bx, dy = ay - by, r = ar + br;
    return dx * dx + dy * dy <= r * r;
  }
  function starPath(g, x, y, r, rot) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = rot + i * Math.PI / 5 - Math.PI / 2;
      var rad = i % 2 ? r * .44 : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- 音效：复用主游戏的 beep / 静音设置 ---------- */
  function tone(freq, dur, type, vol) {
    try {
      if (typeof beep === "function") beep(freq, dur, type, vol);
    } catch (e) {}
  }
  var asfx = {
    star: function () { tone(880, .12, "triangle", .07); setTimeout(function () { tone(1320, .1, "triangle", .05); }, 60); },
    hit: function () { tone(160, .18, "sawtooth", .09); setTimeout(function () { tone(110, .2, "sawtooth", .07); }, 80); },
    land: function () { tone(520, .1, "sine", .07); setTimeout(function () { tone(780, .14, "sine", .06); }, 80); },
    perfect: function () { [660, 880, 1180].forEach(function (f, i) { setTimeout(function () { tone(f, .12, "triangle", .06); }, i * 70); }); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, .16, "triangle", .07); }, i * 100); }); },
    lose: function () { [330, 260, 200].forEach(function (f, i) { setTimeout(function () { tone(f, .2, "sawtooth", .07); }, i * 130); }); },
    puff: function () { tone(420, .08, "sine", .05); }
  };

  /* ---------- 通用绘制 ---------- */
  function drawCloud(g, x, y, s, color, alpha) {
    g.save();
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.translate(x, y); g.scale(s, s);
    g.fillStyle = color || "rgba(255,253,246,.95)";
    [[0, 0, 28, 13], [24, -8, 21, 11], [-25, -4, 19, 10], [7, 6, 24, 10]].forEach(function (p) {
      g.beginPath(); g.ellipse(p[0], p[1], p[2], p[3], 0, 0, TAU); g.fill();
    });
    g.restore();
  }
  function drawSun(g, x, y, r, t) {
    g.save();
    g.fillStyle = "rgba(255,225,130,.18)";
    g.beginPath(); g.arc(x, y, r * 2.3, 0, TAU); g.fill();
    g.strokeStyle = "rgba(240,180,60,.62)"; g.lineWidth = 2; g.lineCap = "round";
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * TAU + (t || 0) * .05;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
      g.lineTo(x + Math.cos(a) * (r + 15), y + Math.sin(a) * (r + 15));
      g.stroke();
    }
    var grad = g.createRadialGradient(x - r * .3, y - r * .35, r * .15, x, y, r);
    grad.addColorStop(0, "#fff9d2"); grad.addColorStop(.7, "#ffe17d"); grad.addColorStop(1, "#ffc94f");
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = "#c98a1f";
    g.beginPath(); g.arc(x - r * .32, y - r * .12, r * .09, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + r * .32, y - r * .12, r * .09, 0, TAU); g.fill();
    g.strokeStyle = "#c98a1f"; g.lineWidth = 2;
    g.beginPath(); g.arc(x, y + r * .08, r * .4, .25, Math.PI - .25); g.stroke();
    g.restore();
  }
  function drawFlower(g, x, y, s, petal, center) {
    g.save();
    g.translate(x, y); g.scale(s, s);
    g.strokeStyle = "#6fbf73"; g.lineWidth = 2; g.lineCap = "round";
    g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo(-3, 18, 2, 30); g.stroke();
    g.fillStyle = "#7ecb7a";
    g.beginPath(); g.ellipse(-5, 19, 5, 2.4, -.6, 0, TAU); g.fill();
    for (var i = 0; i < 5; i++) {
      var a = i / 5 * TAU - Math.PI / 2;
      g.fillStyle = petal;
      g.beginPath(); g.ellipse(Math.cos(a) * 6, Math.sin(a) * 6, 4.4, 6.2, a, 0, TAU); g.fill();
    }
    g.fillStyle = center;
    g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill();
    g.restore();
  }
  function drawButterfly(g, x, y, t, s, color) {
    var flap = .5 + .5 * Math.abs(Math.sin(t * 6));
    g.save();
    g.translate(x, y); g.rotate(Math.sin(t * .7) * .12); g.scale(s, s * flap);
    g.fillStyle = color;
    g.beginPath(); g.ellipse(-5, 0, 5, 7, -.35, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(5, 0, 5, 7, .35, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,255,255,.55)";
    g.beginPath(); g.arc(-5, -1.5, 1.8, 0, TAU); g.fill();
    g.beginPath(); g.arc(5, -1.5, 1.8, 0, TAU); g.fill();
    g.fillStyle = "#6b4a32";
    g.beginPath(); g.ellipse(0, 0, 1.2, 5, 0, 0, TAU); g.fill();
    g.restore();
  }
  function drawHills(g, baseY, t) {
    g.fillStyle = "#d3eba9";
    g.beginPath(); g.ellipse(W * .2, baseY + 70, W * .38, 150, 0, 0, TAU); g.fill();
    g.fillStyle = "#c3e49b";
    g.beginPath(); g.ellipse(W * .82, baseY + 90, W * .42, 170, 0, 0, TAU); g.fill();
    g.fillStyle = "#b4d98c";
    g.beginPath(); g.ellipse(W * .5, baseY + 110, W * .34, 140, 0, 0, TAU); g.fill();
    var flowers = [[80, baseY - 20, .8, "#fffdf4"], [160, baseY - 10, .6, "#ffe4ef"],
      [W - 90, baseY - 16, .75, "#fffdf4"], [W - 170, baseY - 8, .55, "#ffe4ef"]];
    for (var i = 0; i < flowers.length; i++) {
      var f = flowers[i];
      drawFlower(g, f[0], f[1], f[2], f[3], "#ffcf5c");
    }
  }
  function drawSparkStar(g, x, y, r, rot, fill, glow) {
    g.save();
    if (glow) { g.shadowColor = glow; g.shadowBlur = 16; }
    g.fillStyle = fill;
    starPath(g, x, y, r, rot);
    g.fill();
    g.restore();
    g.strokeStyle = "rgba(255,255,255,.8)";
    g.lineWidth = 1.5;
    starPath(g, x, y, r, rot);
    g.stroke();
  }
  function drawSnakeHead(g, x, y, s, angle, faceRight, skIn) {
    var sk = skIn || skin();
    g.save();
    g.translate(x, y); g.rotate(angle || 0); g.scale(s || 1, s || 1);
    g.fillStyle = rgba(sk.edge, .16);
    rr(g, -21, -15, 42, 32, 15); g.fill();
    var grad = g.createLinearGradient(0, -18, 0, 18);
    grad.addColorStop(0, sk.light);
    grad.addColorStop(.55, sk.mid);
    grad.addColorStop(1, sk.deep);
    g.fillStyle = grad;
    rr(g, -23, -18, 46, 36, 16); g.fill();
    g.strokeStyle = rgba(sk.edge, .35); g.lineWidth = 2; g.stroke();
    g.fillStyle = "rgba(255,255,255,.32)";
    rr(g, -18, -13, 30, 9, 4.5); g.fill();
    var ex1 = faceRight ? 4 : -8, ex2 = faceRight ? 16 : 7;
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(ex1, -5, 7, 0, TAU); g.fill();
    g.beginPath(); g.arc(ex2, -5, 6.2, 0, TAU); g.fill();
    g.fillStyle = "#173a2a";
    g.beginPath(); g.arc(ex1 + 1.5, -5, 3.1, 0, TAU); g.fill();
    g.beginPath(); g.arc(ex2 + 1, -5, 2.8, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,255,255,.92)";
    g.beginPath(); g.arc(ex1 - .4, -6.8, 1.1, 0, TAU); g.fill();
    g.beginPath(); g.arc(ex2 - .6, -6.6, 1, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,140,170,.55)";
    g.beginPath(); g.ellipse(-14, 6, 5, 3, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(18, 6, 4.5, 2.8, 0, 0, TAU); g.fill();
    g.strokeStyle = "#173a2a"; g.lineWidth = 2.2; g.lineCap = "round";
    g.beginPath(); g.arc(3, 4, 6, .25, Math.PI - .3); g.stroke();
    if (faceRight) {
      g.strokeStyle = "#ff7a8a"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(24, 5); g.lineTo(31, 5); g.stroke();
      g.beginPath(); g.moveTo(31, 5); g.lineTo(34, 2); g.stroke();
      g.beginPath(); g.moveTo(31, 5); g.lineTo(34, 8); g.stroke();
    }
    g.restore();
  }
  function drawStorm(g, x, y, r, t) {
    g.save();
    var glow = g.createRadialGradient(x, y, r * .2, x, y, r * 1.3);
    glow.addColorStop(0, "rgba(90,110,170,.22)");
    glow.addColorStop(1, "rgba(90,110,170,0)");
    g.fillStyle = glow;
    g.beginPath(); g.arc(x, y, r * 1.3, 0, TAU); g.fill();
    g.fillStyle = "#7b8bb5";
    [[0, 0, 1.15, .8], [-.62, -.18, .62, .52], [.6, -.16, .6, .5], [-.3, .35, .55, .45], [.34, .34, .55, .44]].forEach(function (p) {
      g.beginPath(); g.ellipse(x + p[0] * r, y + p[1] * r, p[2] * r, p[3] * r, 0, 0, TAU); g.fill();
    });
    g.fillStyle = "#5b6b96";
    [[-.34, .34, .46, .3], [.2, .38, .5, .3]].forEach(function (p) {
      g.beginPath(); g.ellipse(x + p[0] * r, y + p[1] * r, p[2] * r, p[3] * r, 0, 0, TAU); g.fill();
    });
    g.fillStyle = "#ffd37a";
    g.beginPath(); g.ellipse(x - r * .24, y - r * .06, r * .11, r * .13, .2, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x + r * .24, y - r * .06, r * .11, r * .13, -.2, 0, TAU); g.fill();
    g.fillStyle = "#3a3550";
    g.beginPath(); g.arc(x - r * .21, y - r * .04, r * .05, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + r * .27, y - r * .04, r * .05, 0, TAU); g.fill();
    g.strokeStyle = "#3a3550"; g.lineWidth = 3; g.lineCap = "round";
    g.beginPath(); g.moveTo(x - r * .36, y - r * .24); g.lineTo(x - r * .12, y - r * .16); g.stroke();
    g.beginPath(); g.moveTo(x + r * .36, y - r * .24); g.lineTo(x + r * .12, y - r * .16); g.stroke();
    g.beginPath(); g.arc(x + r * .02, y + r * .34, r * .15, Math.PI + .3, TAU - .3); g.stroke();
    if (Math.sin(t * 3) > .72) {
      g.fillStyle = "#ffe066";
      g.beginPath();
      g.moveTo(x + r * .55, y + r * .1);
      g.lineTo(x + r * .34, y + r * .5);
      g.lineTo(x + r * .55, y + r * .42);
      g.lineTo(x + r * .3, y + r * .95);
      g.lineTo(x + r * .66, y + r * .4);
      g.lineTo(x + r * .46, y + r * .46);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function drawBird(g, x, y, t) {
    var flap = Math.sin(t * 10) * .7;
    g.save();
    g.translate(x, y);
    g.fillStyle = "#c9a2ff";
    g.beginPath(); g.ellipse(-2, -6 - flap * 8, 16, 7, -.4 + flap * .3, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(-2, 6 + flap * 8, 16, 7, .4 - flap * .3, 0, TAU); g.fill();
    g.fillStyle = "#ff9fc4";
    g.beginPath(); g.ellipse(0, 0, 16, 12, 0, 0, TAU); g.fill();
    g.fillStyle = "#ffe1ef";
    g.beginPath(); g.ellipse(2, 3, 8, 6, 0, 0, TAU); g.fill();
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(7, -3, 4.5, 0, TAU); g.fill();
    g.fillStyle = "#3a2a35";
    g.beginPath(); g.arc(8, -3, 2.2, 0, TAU); g.fill();
    g.fillStyle = "#ffb35a";
    g.beginPath(); g.moveTo(15, 0); g.lineTo(25, 2); g.lineTo(15, 5); g.closePath(); g.fill();
    g.restore();
  }

  /* ---------- 粒子 / 飘字 ---------- */
  function fxObj() { return mode === "flight" ? flight : landing; }
  function burst(x, y, n, color, spread) {
    var obj = fxObj();
    if (!obj) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = rand(spread * .22, spread);
      obj.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(.4, .9), max: .9,
        size: rand(3, 7), color: color
      });
    }
  }
  function floatText(x, y, text, color) {
    var obj = fxObj();
    if (!obj) return;
    obj.floats.push({ x: x, y: y, text: text, color: color || "#5f8f52", life: 1.15, max: 1.15 });
  }
  function updateEffects(obj, dt) {
    for (var i = obj.parts.length - 1; i >= 0; i--) {
      var p = obj.parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) obj.parts.splice(i, 1);
    }
    for (var j = obj.floats.length - 1; j >= 0; j--) {
      var f = obj.floats[j];
      f.y -= 46 * dt;
      f.life -= dt;
      if (f.life <= 0) obj.floats.splice(j, 1);
    }
    obj.shake *= Math.pow(.02, dt);
    if (obj.shake < .4) obj.shake = 0;
    if (obj.flash > 0) obj.flash = Math.max(0, obj.flash - dt * 1.8);
  }
  function drawEffects(obj) {
    var g = ctx;
    for (var i = 0; i < obj.parts.length; i++) {
      var p = obj.parts[i];
      var a = clamp(p.life / p.max, 0, 1);
      g.save();
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.size * (.5 + a * .6), 0, TAU); g.fill();
      g.restore();
    }
    for (var j = 0; j < obj.floats.length; j++) {
      var f = obj.floats[j];
      var al = clamp(f.life / f.max, 0, 1);
      g.save();
      g.globalAlpha = al;
      g.font = 'bold 22px "Microsoft YaHei", sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 5;
      g.strokeStyle = "rgba(255,253,244,.92)";
      g.strokeText(f.text, f.x, f.y);
      g.fillStyle = f.color;
      g.fillText(f.text, f.x, f.y);
      g.restore();
    }
  }

  /* ================= 飞行模式：云朵航线 ================= */
  var FLIGHT_LANES = 5;
  var FLIGHT_TOP = 150;
  var FLIGHT_LANE_H = 68;
  var F_HEAD_X = 198;
  var F_HEAD_R = 21;
  var FLIGHT_LEVELS = [
    { name: "云端练习", target: 3000, speed: 190, gap: 1.25, density: .72, birds: false },
    { name: "彩虹峡谷", target: 5200, speed: 240, gap: 1.08, density: .84, birds: true },
    { name: "星空冲刺", target: 7600, speed: 295, gap: .94, density: .92, birds: true }
  ];
  function laneY(i) { return FLIGHT_TOP + i * FLIGHT_LANE_H; }

  function flightScore(f) {
    return Math.floor(f.dist / 10) * 2 + f.starCount * 10 + 100 + f.hearts;
  }
  function flightStars(f) {
    var starGoal = Math.ceil(f.L.target / 700);
    var stars = 1;
    if (f.hearts >= 80) stars++;
    if (f.starCount >= starGoal) stars++;
    return stars;
  }

  function startFlight(i) {
    var L = FLIGHT_LEVELS[i];
    var f = {
      L: L, t: 0, dist: 0, speed: L.speed,
      lane: 2, targetLane: 2,
      hist: [], obs: [], stars: [], parts: [], floats: [],
      hearts: 100, score: 0, starCount: 0, inv: 0, shake: 0, flash: 0,
      waveAt: 1.1, freeLane: 2, lastLaneAt: -1, finishAt: -1, bodyLen: 10,
      lockedScore: -1, lockedStars: 0,
      bump: 0, bumpDir: 0
    };
    for (var k = 0; k < 120; k++) {
      f.hist.push({ t: -3 + k * .025, y: laneY(2) });
    }
    flight = f;
    renderHud("flight", 100, 0, "★ 0", 0, "0 / " + Math.floor(L.target / 10) + " m");
  }

  function moveFlight(dir) {
    if (!active || resultShown || paused || mode !== "flight" || !flight) return;
    var next = clamp(flight.targetLane + dir, 0, FLIGHT_LANES - 1);
    if (next === flight.targetLane) {
      flight.bump = .18;
      flight.bumpDir = dir;
      tone(300, .04, "square", .035);
      return;
    }
    flight.targetLane = next;
    flight.lastLaneAt = flight.t;
  }

  function spawnFlightWave(f) {
    if (Math.random() < .65) {
      f.freeLane = clamp(f.freeLane + (Math.random() < .5 ? -1 : 1), 0, FLIGHT_LANES - 2);
    }
    var free = [f.freeLane, f.freeLane + 1];
    for (var lane = 0; lane < FLIGHT_LANES; lane++) {
      if (free.indexOf(lane) >= 0) continue;
      if (Math.random() > f.L.density) continue;
      var bird = f.L.birds && Math.random() < .28;
      f.obs.push({
        kind: bird ? "bird" : "storm",
        lane: lane,
        x: W + 70 + rand(0, 40),
        y: laneY(lane),
        r: bird ? 20 : 30,
        phase: rand(0, TAU),
        bob: bird ? rand(9, 16) : 0
      });
    }
    if (Math.random() < .85) {
      var sl = free[Math.random() < .5 ? 0 : 1];
      f.stars.push({ lane: sl, x: W + 100 + rand(0, 80), y: laneY(sl), phase: rand(0, TAU) });
    }
    if (Math.random() < .18) {
      var sl2 = free[Math.random() < .5 ? 0 : 1];
      f.stars.push({ lane: sl2, x: W + 190 + rand(0, 70), y: laneY(sl2), phase: rand(0, TAU) });
    }
  }

  function sampleFlightHist(target) {
    var h = flight.hist;
    if (!h.length) return laneY(2);
    if (target <= h[0].t) return h[0].y;
    for (var i = h.length - 1; i >= 0; i--) {
      if (h[i].t <= target) {
        var a = h[i], b = h[Math.min(i + 1, h.length - 1)];
        if (b.t === a.t) return a.y;
        return lerp(a.y, b.y, clamp((target - a.t) / (b.t - a.t), 0, 1));
      }
    }
    return h[0].y;
  }

  function flightHit(o) {
    var f = flight;
    if (f.finishAt >= 0) return;   // 冲线后的庆祝飞行不再判定伤害
    f.hearts--;
    f.inv = f.t + 1.4;
    f.shake = 13;
    f.flash = .45;
    asfx.hit();
    burst(o.x, o.y, 14, "#ffb35a", 220);
    if (f.hearts <= 0) { endFlight(false); return; }
    showArcToast("小心！还剩 " + f.hearts + " 颗心");
  }

  function updateFlight(dt) {
    var f = flight;
    if (!f) return;
    f.t += dt;
    // 冲线后进入 1 秒庆祝飞行：冻结距离，不再刷怪/判定碰撞/吃星
    var racing = f.finishAt < 0;
    var prog = clamp(f.dist / f.L.target, 0, 1);
    f.speed = f.L.speed * (1 + .3 * prog);
    if (racing) f.dist += f.speed * dt;

    if (racing) {
      if (held.up && f.targetLane > 0 && f.t - f.lastLaneAt > .19) moveFlight(-1);
      if (held.down && f.targetLane < FLIGHT_LANES - 1 && f.t - f.lastLaneAt > .19) moveFlight(1);
    }

    var diff = f.targetLane - f.lane;
    if (Math.abs(diff) > .001) {
      f.lane += Math.sign(diff) * Math.min(Math.abs(diff), dt * 10);
    } else {
      f.lane = f.targetLane;
    }
    if (f.bump > 0) f.bump = Math.max(0, f.bump - dt);

    var headY = laneY(f.lane) + Math.sin(f.t * 4) * 1.4;
    f.hist.push({ t: f.t, y: headY });
    while (f.hist.length > 240) f.hist.shift();

    f.waveAt -= dt;
    if (racing && f.waveAt <= 0) {
      spawnFlightWave(f);
      f.waveAt = f.L.gap * rand(.9, 1.15);
    }

    for (var i = f.obs.length - 1; i >= 0; i--) {
      var o = f.obs[i];
      o.x -= (f.speed + (o.kind === "bird" ? 55 : 0)) * dt;
      o.y = laneY(o.lane) + (o.kind === "bird"
        ? Math.sin(f.t * 3.2 + o.phase) * o.bob
        : Math.sin(f.t * 2 + o.phase) * 3);
      if (o.x < -110) { f.obs.splice(i, 1); continue; }
      if (racing && f.t >= f.inv && hitCircle(F_HEAD_X, headY, F_HEAD_R, o.x, o.y, o.r * .82)) {
        flightHit(o);
        if (!active || resultShown) return;
      }
    }

    for (var j = f.stars.length - 1; j >= 0; j--) {
      var s = f.stars[j];
      s.x -= f.speed * dt;
      s.y = laneY(s.lane) + Math.sin(f.t * 2.5 + s.phase) * 10;
      if (s.x < -60) { f.stars.splice(j, 1); continue; }
      if (racing && hitCircle(F_HEAD_X, headY, F_HEAD_R + 8, s.x, s.y, 16)) {
        f.stars.splice(j, 1);
        f.starCount++;
        f.score += 10;
        asfx.star();
        burst(s.x, s.y, 8, "#ffd34e", 160);
        floatText(s.x, s.y - 10, "+10", "#e8a400");
      }
    }

    updateEffects(f, dt);

    if (f.dist >= f.L.target && f.finishAt < 0) {
      f.finishAt = f.t;
      // 冲线瞬间就锁定并保存成绩：即使 1 秒庆祝期退出也不会丢最佳分
      f.lockedScore = flightScore(f);
      f.lockedStars = flightStars(f);
      setBest("flight", idx, f.lockedScore);
      for (var k = 0; k < 5; k++) {
        burst(F_HEAD_X + rand(0, 90), headY + rand(-60, 60), 14, "#ffd34e", 260);
      }
    }
    if (f.finishAt >= 0 && f.t - f.finishAt > 1 && active) {
      endFlight(true);
      return;
    }

    renderHud("flight", f.hearts, f.score,
      "★ " + f.starCount,
      f.dist / f.L.target,
      Math.floor(f.dist / 10) + " / " + Math.floor(f.L.target / 10) + " m");
  }

  function drawFlightSky(f, t) {
    var g = ctx;
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#d8f2ff");
    grad.addColorStop(.52, "#fff7e6");
    grad.addColorStop(1, "#ffe7c4");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    drawSun(g, W - 196, 128, 28, t);

    for (var i = 0; i < 8; i++) {
      var span = W + 360;
      var x = (i * 173 + 40 - f.dist * .16 - t * 9) % span;
      if (x < 0) x += span;
      x -= 180;
      var y = 66 + (i % 4) * 52 + Math.sin(t * .35 + i) * 5;
      drawCloud(g, x, y, .5 + (i % 3) * .2, "#ffffff", .55);
    }

    for (var lane = 0; lane < FLIGHT_LANES; lane++) {
      for (var k = 0; k < 5; k++) {
        var span2 = W + 300;
        var xx = (k * 247 + lane * 97 - f.dist * .42) % span2;
        if (xx < 0) xx += span2;
        drawCloud(g, xx - 150, laneY(lane) + 20, .32, "#ffffff", .26);
      }
    }

    g.save();
    g.setLineDash([8, 20]);
    g.strokeStyle = "rgba(110,150,110,.14)";
    g.lineWidth = 2;
    for (var l2 = 0; l2 < FLIGHT_LANES; l2++) {
      g.beginPath(); g.moveTo(0, laneY(l2)); g.lineTo(W, laneY(l2)); g.stroke();
    }
    g.restore();

    drawHills(g, H, t);
    drawButterfly(g, 120 + Math.sin(t * .8) * 16, 330 + Math.cos(t * .9) * 10, t, .8, "#ffb7d5");
    drawButterfly(g, 840 + Math.sin(t * .6 + 2) * 20, 200 + Math.cos(t * .8) * 12, t, .7, "#ffd9a8");
  }

  function drawFinishGate(f, t) {
    var g = ctx;
    var gx = F_HEAD_X + (f.L.target - f.dist);
    if (gx < -220 || gx > W + 220) return;
    var cy = laneY(2);
    var R = 186;
    var colors = ["#ff9fc4", "#ffd166", "#9be08a", "#8fd0ff", "#c9a2ff"];
    g.save();
    var glow = g.createRadialGradient(gx, cy, R * .3, gx, cy, R * 1.15);
    glow.addColorStop(0, "rgba(255,250,210,0)");
    glow.addColorStop(.75, "rgba(255,240,170,.18)");
    glow.addColorStop(1, "rgba(255,240,170,0)");
    g.fillStyle = glow;
    g.beginPath(); g.arc(gx, cy, R * 1.15, 0, TAU); g.fill();
    g.lineWidth = 16;
    for (var i = 0; i < colors.length; i++) {
      g.strokeStyle = colors[i];
      g.beginPath(); g.arc(gx, cy, R - i * 13, 0, TAU); g.stroke();
    }
    drawCloud(g, gx - R + 18, cy + R - 12, .9, "#fffdf6", .95);
    drawCloud(g, gx + R - 18, cy + R - 12, .9, "#fffdf6", .95);
    g.fillStyle = "rgba(255,253,244,.96)";
    rr(g, gx - 58, cy - R - 38, 116, 34, 17); g.fill();
    g.strokeStyle = "#ead7b6"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#5f8f52";
    g.font = 'bold 18px "Microsoft YaHei", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("彩虹门", gx, cy - R - 21);
    for (var k = 0; k < 6; k++) {
      var a = t * 1.4 + k * TAU / 6;
      drawSparkStar(g, gx + Math.cos(a) * (R + 16), cy + Math.sin(a) * (R + 16), 5, a, "#fff3b0");
    }
    g.restore();
  }

  function drawFlightWings(g, x, y, t, tilt) {
    var flap = Math.sin(t * 17) * .6;
    g.save();
    g.translate(x - 6, y);
    g.rotate(tilt);
    for (var sgn = -1; sgn <= 1; sgn += 2) {
      g.save();
      g.translate(0, sgn * 10);
      g.rotate(-sgn * (.12 + flap * .12));
      g.scale(1, -sgn);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-6, -16, -26, -27, -40, -18);
      g.bezierCurveTo(-51, -10, -36, 1, -16, 2);
      g.closePath();
      g.fillStyle = "rgba(255,253,246,.98)";
      g.fill();
      g.strokeStyle = "rgba(160,205,182,.95)";
      g.lineWidth = 2;
      g.stroke();
      g.beginPath();
      g.moveTo(-3, 1);
      g.bezierCurveTo(-9, -12, -25, -20, -35, -13);
      g.bezierCurveTo(-42, -8, -30, -1, -14, 0);
      g.closePath();
      g.fillStyle = "rgba(190,240,216,.9)";
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.8)";
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-5, -2); g.quadraticCurveTo(-19, -11, -33, -13); g.stroke();
      g.beginPath(); g.moveTo(-5, 1); g.quadraticCurveTo(-18, -3, -29, -5); g.stroke();
      g.restore();
    }
    g.restore();
  }

  function drawFlightSnake(f, t) {
    var g = ctx;
    var sk = skin();
    var headY = laneY(f.lane) + Math.sin(t * 4) * 1.4;
    if (f.bump > 0) headY += Math.sin((1 - f.bump / .18) * Math.PI) * f.bumpDir * -5;
    var prevY = sampleFlightHist(f.t - .13);
    var tilt = clamp((headY - prevY) * .014, -.38, .38);
    for (var i = f.bodyLen - 1; i >= 1; i--) {
      var by = sampleFlightHist(f.t - i * .05);
      var bx = F_HEAD_X - i * 18;
      var r = Math.max(2, 15 - i * .62);
      g.fillStyle = "rgba(40,100,60,.12)";
      g.beginPath(); g.arc(bx + 2, by + 3, r, 0, TAU); g.fill();
      var grad = g.createLinearGradient(bx, by - r, bx, by + r);
      grad.addColorStop(0, i % 2 ? sk.light : sk.hi);
      grad.addColorStop(1, sk.mid);
      g.fillStyle = grad;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill();
      g.strokeStyle = rgba(sk.edge, .18); g.lineWidth = 1.5; g.stroke();
      g.fillStyle = "rgba(255,255,255,.35)";
      g.beginPath(); g.arc(bx - r * .3, by - r * .35, r * .32, 0, TAU); g.fill();
    }
    var tailY = sampleFlightHist(f.t - f.bodyLen * .05);
    var tailX = F_HEAD_X - f.bodyLen * 18;
    g.save();
    g.translate(tailX, tailY);
    g.rotate(-.4 + Math.sin(t * 5) * .15);
    g.fillStyle = sk.mid;
    g.beginPath(); g.ellipse(-10, 0, 13, 6, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,255,255,.4)";
    g.beginPath(); g.ellipse(-12, -1, 7, 2.5, 0, 0, TAU); g.fill();
    g.restore();
    drawFlightWings(g, F_HEAD_X - 2, headY, t, tilt);
    var alpha = 1;
    if (f.t < f.inv && Math.floor(f.t * 12) % 2 === 0) alpha = .45;
    g.save();
    g.globalAlpha = alpha;
    drawSnakeHead(g, F_HEAD_X, headY, 1.06, tilt, true, sk);
    g.restore();
  }

  function drawFlight(t) {
    var g = ctx;
    var f = flight;
    drawFlightSky(f, t);
    drawFinishGate(f, t);
    for (var i = 0; i < f.obs.length; i++) {
      var o = f.obs[i];
      if (o.kind === "storm") drawStorm(g, o.x, o.y, o.r, t + o.phase);
      else drawBird(g, o.x, o.y, t + o.phase);
    }
    for (var j = 0; j < f.stars.length; j++) {
      var s = f.stars[j];
      drawSparkStar(g, s.x, s.y, 16, t * 2 + s.phase, "#ffd34e", "#ffeaa0");
    }
    drawFlightSnake(f, t);
    drawEffects(f);
    if (f.flash > 0) {
      g.fillStyle = "rgba(255,80,70," + f.flash + ")";
      g.fillRect(0, 0, W, H);
    }
  }

  function endFlight(won) {
    if (resultShown) return;
    var f = flight;
    var stars = won ? (f.lockedStars || flightStars(f)) : 0;
    var score = won && f.lockedScore >= 0 ? f.lockedScore : (Math.floor(f.dist / 10) * 2 + f.starCount * 10 + (won ? 100 : 0) + f.hearts);
    if (won) setBest("flight", idx, score);
    var prevBest = Math.max(getBest("flight", idx), won ? score : 0);
    showArcResult({
      won: won,
      title: won ? "飞抵彩虹门！" : "撞晕啦…",
      icon: won ? "🌈" : "💫",
      stars: stars,
      line: "得分 " + score + " · 星星 " + f.starCount + " · 生命 " + f.hearts + "/100",
      best: "最佳 " + prevBest,
      canNext: won && idx < FLIGHT_LEVELS.length - 1,
      hint: won ? "多收集星星、保持生命 80 以上，可以拿到 3 颗星！" : "别灰心，再来一次！",
      nextMode: "flight",
      nextIdx: idx + 1
    });
    if (won) asfx.win(); else asfx.lose();
  }

  /* ================= 降落模式：蒲公英降落伞 ================= */
  var LANDING_LEVELS = [
    { name: "花园降落", speed: 112, pads: 4, padW: 230, gap: 470, step: 210, hazards: 2, birds: 0, wind: 0, finalGap: 560 },
    { name: "风车山谷", speed: 130, pads: 5, padW: 208, gap: 460, step: 240, hazards: 3, birds: 1, wind: 1, finalGap: 600 },
    { name: "星空着陆", speed: 150, pads: 6, padW: 190, gap: 450, step: 270, hazards: 4, birds: 2, wind: 2, finalGap: 640 }
  ];
  var LAND_FOOT = 20;

  function startLanding(i) {
    var L = LANDING_LEVELS[i];
    var rng = mulberry32(20261019 + i * 977);
    var pads = [], hazards = [], stars = [], winds = [];
    var x = 512, y = 640;

    for (var p = 0; p < L.pads; p++) {
      if (p > 0) {
        y += L.gap + rng() * 90;
        var dir = rng() < .5 ? -1 : 1;
        x = clamp(x + dir * (L.step * .45 + rng() * L.step * .55), 210, W - 210);
      }
      pads.push({ x: x, y: y, w: L.padW, hit: false, idx: p, final: false });
      stars.push({ x: x + (rng() * 2 - 1) * 22, y: y - 120, got: false, phase: rng() * TAU });
    }

    var finalY = y + L.finalGap;
    // 最终地面画满全屏，碰撞也按全宽算：落在两侧草地上同样算安全着陆（靠近花园门中心有额外奖励）
    pads.push({ x: 512, y: finalY, w: W + 40, gateW: 560, hit: false, idx: pads.length, final: true });
    var segCount = pads.length - 1;

    for (var h = 0; h < L.hazards; h++) {
      var seg = 1 + Math.floor(rng() * (segCount - 1));
      var a = pads[seg - 1], b = pads[seg];
      var hy = a.y + 160 + rng() * Math.max(50, b.y - a.y - 280);
      var side = rng() < .5 ? -1 : 1;
      var hx = clamp((a.x + b.x) / 2 + side * (150 + rng() * 200), 100, W - 100);
      hazards.push({
        kind: "storm", x: hx, y: hy, cx: hx, cy: hy, r: 42,
        phase: rng() * TAU, baseX: hx, ampX: 0, ampY: 7 + rng() * 8
      });
    }
    for (var b2 = 0; b2 < L.birds; b2++) {
      var seg2 = 1 + Math.floor(rng() * (segCount - 1));
      var a2 = pads[seg2 - 1], b3 = pads[seg2];
      var hy2 = a2.y + 220 + rng() * Math.max(40, b3.y - a2.y - 340);
      var hx2 = 220 + rng() * (W - 440);
      hazards.push({
        kind: "bird", x: hx2, y: hy2, cx: hx2, cy: hy2, r: 22,
        phase: rng() * TAU, baseX: hx2, ampX: 110 + rng() * 120, ampY: 0
      });
    }
    for (var w = 0; w < L.wind; w++) {
      var seg3 = 1 + Math.floor(rng() * (segCount - 1));
      var a3 = pads[seg3 - 1], b4 = pads[seg3];
      winds.push({
        y1: a3.y + 60, y2: b4.y - 60,
        dir: rng() < .5 ? -1 : 1, force: 320,
        phase: rng() * TAU, notified: false
      });
    }

    landing = {
      L: L, t: 0, y: -40, x: 512, vx: 0, cam: -280,
      hearts: 100, score: 0, starCount: 0, padsLanded: 0, perfect: 0,
      state: "falling", landedAt: 0, landPad: null,
      inv: 0, shake: 0, flash: 0, parts: [], floats: [],
      pads: pads, hazards: hazards, stars: stars, winds: winds,
      finalY: finalY, finishAt: -1, finished: false, lockedScore: -1, lockedStars: 0
    };
    renderHud("landing", 100, 0, "着陆 0/" + L.pads, 0, "下降 0%");
  }

  function landOnPad(p) {
    var l = landing;
    if (p.hit) return;
    p.hit = true;
    l.state = "landed";
    l.landedAt = l.t;
    l.landPad = p;
    l.y = p.y - LAND_FOOT;
    l.vx *= .25;

    var off = Math.abs(l.x - p.x);
    var bonus = 10, label = "着陆 +10", color = "#5f8f52";
    if (p.final) {
      bonus = off <= 280 ? 150 : 120;
      label = off <= 280 ? "安全着陆！" : "草地着陆！";
      color = "#4f8a3f";
      l.finished = true;
      l.finishAt = l.t;
      l.flash = .2;
      l.shake = 8;
      for (var i = 0; i < 4; i++) {
        burst(l.x + rand(-110, 110), p.y - l.cam - rand(0, 70), 12, "#ffd34e", 260);
      }
    } else {
      l.padsLanded++;
      var ratio = off / (p.w / 2);
      if (ratio < .18) {
        bonus = 50; label = "完美着陆 +50"; color = "#e8a400";
        l.perfect++;
        asfx.perfect();
      } else if (ratio < .6) {
        bonus = 25; label = "稳稳落地 +25"; color = "#4f8a3f";
        asfx.land();
      } else {
        bonus = 10; label = "着陆 +10";
        asfx.land();
      }
      l.shake = 4;
    }
    l.score += bonus;
    if (p.final) {
      // 落地瞬间锁定并保存最佳分与星级
      l.lockedScore = l.score + l.hearts + 150;
      l.lockedStars = landingStars(l);
      setBest("landing", idx, l.lockedScore);
    }
    burst(l.x, p.y - l.cam - 6, 16, p.final ? "#ffd34e" : "#d8f7c0", 220);
    floatText(clamp(l.x + 100, 110, W - 110), p.y - l.cam - 40, label, color);
  }

  function landingHit(h) {
    var l = landing;
    if (l.finished) return;   // 已落进花园门，庆祝阶段不再判定伤害
    l.hearts--;
    l.inv = l.t + 1.5;
    l.shake = 14;
    l.flash = .45;
    asfx.hit();
    burst(h.cx, h.cy - l.cam, 14, "#ffb35a", 220);
    if (l.hearts <= 0) { endLanding(false, "生命耗尽了…"); return; }
    showArcToast((h.kind === "bird" ? "小心小鸟！还剩 " : "小心乌云！还剩 ") + l.hearts + " 颗心");
  }

  function updateLanding(dt) {
    var l = landing;
    if (!l) return;
    l.t += dt;
    var prevY = l.y;

    if (l.state === "falling") {
      l.y += l.L.speed * dt;
      var steer = 0;
      if (held.left) steer -= 1;
      if (held.right) steer += 1;
      if (pointerSteer !== null) {
        steer += clamp((pointerSteer - l.x) / 65, -1.25, 1.25);
      }
      var windForce = 0;
      for (var i = 0; i < l.winds.length; i++) {
        var w = l.winds[i];
        if (l.y >= w.y1 && l.y <= w.y2) {
          windForce += w.dir * w.force;
          if (!w.notified) {
            w.notified = true;
            showArcToast(w.dir < 0 ? "风从右边吹过来！" : "风从左边吹过来！");
          }
        }
      }
      l.vx += (steer * 1450 + windForce) * dt;
      l.vx *= Math.pow(.02, dt);
      l.vx = clamp(l.vx, -430, 430);
      l.x += l.vx * dt;
      if (l.x < 72) { l.x = 72; if (l.vx < 0) l.vx = 0; }
      if (l.x > W - 72) { l.x = W - 72; if (l.vx > 0) l.vx = 0; }
    } else if (l.state === "landed") {
      l.vx *= Math.pow(.001, dt);
      if (l.landPad && !l.landPad.final && l.t - l.landedAt > .8) {
        var p = l.landPad;
        l.state = "falling";
        l.landPad = null;
        l.y = p.y - LAND_FOOT + 2;
        asfx.puff();
        burst(l.x, p.y - l.cam - 16, 9, "#e8ffd6", 130);
      }
    }

    for (var h = 0; h < l.hazards.length; h++) {
      var hz = l.hazards[h];
      if (hz.kind === "bird") hz.cx = hz.baseX + Math.sin(l.t * 1.15 + hz.phase) * hz.ampX;
      else hz.cx = hz.x;
      hz.cy = hz.y + (hz.ampY ? Math.sin(l.t * 1.5 + hz.phase) * hz.ampY : 0);
    }

    if (!l.finished && l.t >= l.inv) {
      for (var h2 = 0; h2 < l.hazards.length; h2++) {
        var hz2 = l.hazards[h2];
        if (hitCircle(l.x, l.y, 24, hz2.cx, hz2.cy, hz2.r * .78)) {
          landingHit(hz2);
          break;
        }
      }
      if (!active || resultShown) return;
    }

    for (var s = l.stars.length - 1; s >= 0; s--) {
      var st = l.stars[s];
      if (!l.finished && hitCircle(l.x, l.y, 28, st.x, st.y, 24)) {
        l.stars.splice(s, 1);
        l.starCount++;
        l.score += 10;
        asfx.star();
        burst(st.x, st.y - l.cam, 9, "#ffd34e", 160);
        floatText(st.x, st.y - l.cam - 16, "+10", "#e8a400");
      }
    }

    if (l.state === "falling") {
      for (var pi = 0; pi < l.pads.length; pi++) {
        var pad = l.pads[pi];
        if (pad.hit) continue;
        var top = pad.y;
        var prevBottom = prevY + LAND_FOOT;
        var newBottom = l.y + LAND_FOOT;
        if (prevBottom <= top && newBottom >= top && Math.abs(l.x - pad.x) <= pad.w / 2 - 6) {
          landOnPad(pad);
          break;
        }
      }
    }
    if (!active || resultShown) return;

    if (l.y > l.finalY + 20 && !l.finished) {
      endLanding(false, "错过了花园…");
      return;
    }
    if (l.finished && l.t - l.finishAt > 1 && active) {
      endLanding(true);
      return;
    }

    var targetCam = l.y - 240;
    l.cam = lerp(l.cam, targetCam, 1 - Math.exp(-7 * dt));
    updateEffects(l, dt);

    var prog = clamp((l.y + 40) / (l.finalY + 40), 0, 1);
    renderHud("landing", l.hearts, l.score,
      "着陆 " + l.padsLanded + "/" + l.L.pads,
      prog,
      "下降 " + Math.round(prog * 100) + "%");
  }

  function drawLandingSky(l, t) {
    var g = ctx;
    var depth = clamp(l.y / l.finalY, 0, 1);
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, depth > .72 ? "#dcd6ff" : "#d8f2ff");
    grad.addColorStop(.5, "#fff5e6");
    grad.addColorStop(1, "#ffe4c4");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    drawSun(g, 128, 132, 26, t);

    for (var i = 0; i < 10; i++) {
      var span = H + 420;
      var y = (i * 137 - l.cam * .22 - t * 10) % span;
      if (y < 0) y += span;
      y -= 210;
      var x = 70 + ((i * 191) % (W - 140));
      drawCloud(g, x + Math.sin(t * .3 + i) * 8, y, .55 + (i % 3) * .18, "#ffffff", .55);
    }

    drawButterfly(g, 180 + Math.sin(t * .7) * 24, 160 + Math.cos(t * .9) * 12, t, .75, "#ffb7d5");
    drawButterfly(g, W - 180 + Math.sin(t * .5 + 1) * 20, 320 + Math.cos(t * .8) * 10, t, .65, "#ffd9a8");

    if (depth > .05) {
      g.fillStyle = "rgba(255,240,215," + (depth * .08) + ")";
      g.fillRect(0, 0, W, H);
    }
  }

  function drawPad(l, p, t) {
    var g = ctx;
    var sy = p.y - l.cam;
    if (sy < -160 || sy > H + 160) return;
    var w = p.w, x = p.x;

    g.save();
    g.globalAlpha = .18;
    g.fillStyle = "#8a6a4a";
    g.beginPath(); g.ellipse(x, sy + 28, w * .48, 12, 0, 0, TAU); g.fill();
    g.restore();

    g.fillStyle = "#fffdf6";
    for (var i = -2; i <= 2; i++) {
      g.beginPath(); g.ellipse(x + i * w * .19, sy + 20, w * .15, 20, 0, 0, TAU); g.fill();
    }

    var grad = g.createLinearGradient(0, sy, 0, sy + 26);
    if (p.hit) {
      grad.addColorStop(0, "#b7eb96");
      grad.addColorStop(1, "#6dbf5f");
    } else {
      grad.addColorStop(0, "#9adf7c");
      grad.addColorStop(1, "#5aa64f");
    }
    g.fillStyle = grad;
    rr(g, x - w / 2, sy, w, 26, 13);
    g.fill();
    g.strokeStyle = "rgba(40,100,40,.3)"; g.lineWidth = 2; g.stroke();

    g.strokeStyle = "#3f8a45"; g.lineWidth = 2; g.lineCap = "round";
    for (var k = 0; k < 5; k++) {
      var gx = x - w * .36 + k * w * .18;
      g.beginPath(); g.moveTo(gx, sy + 2); g.quadraticCurveTo(gx - 4, sy - 6, gx - 7, sy - 10); g.stroke();
      g.beginPath(); g.moveTo(gx + 2, sy + 2); g.quadraticCurveTo(gx + 6, sy - 5, gx + 9, sy - 8); g.stroke();
    }

    g.save();
    g.setLineDash([5, 7]);
    g.strokeStyle = "rgba(255,255,255,.75)";
    g.lineWidth = 2;
    g.beginPath(); g.ellipse(x, sy + 2, w * .16, 9, 0, 0, TAU); g.stroke();
    g.restore();

    drawFlower(g, x, sy - 4, .85, p.hit ? "#fff3b0" : "#fffdf4", "#ffcf5c");
    if (p.hit) drawSparkStar(g, x, sy + 2, 7, t * 2, "#fff3b0");
  }

  function drawGardenGate(g, x, sy, open, t) {
    var w = 150, h = 130;
    if (open) {
      var glow = g.createRadialGradient(x, sy - 60, 10, x, sy - 60, 130);
      glow.addColorStop(0, "rgba(255,246,190,.85)");
      glow.addColorStop(1, "rgba(255,215,120,0)");
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, sy - 60, 130, 0, TAU); g.fill();
    }
    g.fillStyle = "#b78a5e";
    g.beginPath();
    g.moveTo(x - w / 2, sy);
    g.lineTo(x - w / 2, sy - h * .55);
    g.quadraticCurveTo(x - w / 2, sy - h, x, sy - h);
    g.quadraticCurveTo(x + w / 2, sy - h, x + w / 2, sy - h * .55);
    g.lineTo(x + w / 2, sy);
    g.closePath(); g.fill();
    g.strokeStyle = "rgba(90,55,30,.4)"; g.lineWidth = 3; g.stroke();

    var inner = g.createLinearGradient(0, sy - h, 0, sy);
    inner.addColorStop(0, open ? "#fffbe0" : "#7a5030");
    inner.addColorStop(1, open ? "#ffdf9a" : "#5a3820");
    g.fillStyle = inner;
    g.beginPath();
    g.moveTo(x - w / 2 + 16, sy);
    g.lineTo(x - w / 2 + 16, sy - h * .52);
    g.quadraticCurveTo(x - w / 2 + 16, sy - h + 20, x, sy - h + 20);
    g.quadraticCurveTo(x + w / 2 - 16, sy - h + 20, x + w / 2 - 16, sy - h * .52);
    g.lineTo(x + w / 2 - 16, sy);
    g.closePath(); g.fill();
    g.strokeStyle = "rgba(80,45,20,.3)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, sy - h + 20); g.lineTo(x, sy); g.stroke();

    g.fillStyle = "#fffdf4";
    rr(g, x - 48, sy - h - 34, 96, 30, 15); g.fill();
    g.strokeStyle = "#ead7b6"; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#5f8f52";
    g.font = 'bold 17px "Microsoft YaHei", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("花园", x, sy - h - 19);

    drawFlower(g, x - 42, sy - h + 8, .68, "#fffdf4", "#ffcf5c");
    drawFlower(g, x + 42, sy - h + 8, .68, "#ffe4ef", "#ffcf5c");

    if (open) {
      for (var i = 0; i < 4; i++) {
        var a = t * 1.5 + i * 1.7;
        drawSparkStar(g, x + Math.cos(a) * 70, sy - 70 + Math.sin(a) * 40, 5, a, "#fff3b0");
      }
    }
  }

  function drawFinalGround(l, p, t) {
    var g = ctx;
    var sy = p.y - l.cam;
    if (sy < -420 || sy > H + 520) return;

    g.fillStyle = "#d3eba9";
    g.beginPath(); g.ellipse(W * .18, sy + 240, W * .45, 260, 0, 0, TAU); g.fill();
    g.fillStyle = "#c3e49b";
    g.beginPath(); g.ellipse(W * .82, sy + 280, W * .5, 280, 0, 0, TAU); g.fill();
    g.fillStyle = "#b4d98c";
    g.beginPath(); g.ellipse(W * .5, sy + 340, W * .55, 300, 0, 0, TAU); g.fill();

    var grad = g.createLinearGradient(0, sy, 0, sy + 80);
    grad.addColorStop(0, "#a9e087");
    grad.addColorStop(1, "#7cc268");

    g.beginPath();
    g.moveTo(0, sy + 4);
    for (var x = 0; x < W; x += 64) {
      g.quadraticCurveTo(x + 32, sy - 9, x + 64, sy + 4);
    }
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fillStyle = grad;
    g.fill();

    g.beginPath();
    g.moveTo(0, sy + 4);
    for (var x2 = 0; x2 < W; x2 += 64) {
      g.quadraticCurveTo(x2 + 32, sy - 9, x2 + 64, sy + 4);
    }
    g.strokeStyle = "#5aa64f";
    g.lineWidth = 3;
    g.stroke();

    g.save();
    g.setLineDash([9, 10]);
    g.strokeStyle = "rgba(255,255,255,.8)";
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(512, sy + 2, 218, 17, 0, 0, TAU); g.stroke();
    g.restore();

    for (var i = 0; i < 9; i++) {
      var fx = 70 + i * 112 + Math.sin(i * 2.1) * 18;
      drawFlower(g, fx, sy + 34, .8 + (i % 3) * .12, i % 2 ? "#ffe4ef" : "#fffdf4", "#ffcf5c");
    }
    drawGardenGate(g, 512, sy, true, t);
  }

  function drawWind(l, t) {
    var g = ctx;
    for (var wi = 0; wi < l.winds.length; wi++) {
      var w = l.winds[wi];
      var y1 = w.y1 - l.cam, y2 = w.y2 - l.cam;
      if (y2 < -40 || y1 > H + 40) continue;
      var top = Math.max(-40, y1), bottom = Math.min(H + 40, y2);
      var bandH = Math.max(1, bottom - top);
      g.fillStyle = "rgba(160,210,255,.10)";
      g.fillRect(0, top, W, bandH);

      g.strokeStyle = "rgba(255,255,255,.38)";
      g.lineWidth = 2;
      g.lineCap = "round";
      for (var i = 0; i < 9; i++) {
        var yy = top + ((i * 83 + t * 120) % bandH);
        var xx = ((i * 149 + t * 190 * w.dir) % (W + 120) + W + 120) % (W + 120) - 60;
        g.beginPath();
        g.moveTo(xx, yy);
        g.lineTo(xx + 34 * w.dir, yy);
        g.stroke();
      }
      for (var k = 0; k < 6; k++) {
        var yy2 = top + ((k * 131 + t * 90) % bandH);
        var xx2 = ((k * 211 + t * 240 * w.dir) % (W + 100) + W + 100) % (W + 100) - 50;
        g.save();
        g.translate(xx2, yy2);
        g.rotate(t * 3 * w.dir);
        g.fillStyle = k % 2 ? "#bfe88f" : "#ffd9a8";
        g.beginPath(); g.ellipse(0, 0, 7, 3, 0, 0, TAU); g.fill();
        g.restore();
      }
    }
  }

  function drawLandingSnake(l, t) {
    var g = ctx;
    var sk = skin();
    var sx = l.x, sy = l.y - l.cam;
    var tilt = clamp(l.vx / 700, -.32, .32) + Math.sin(t * 1.6) * .035;
    var sway = Math.sin(t * 2.2) * 5;
    var landed = l.state === "landed";
    var cx = sx + sway * .5, cy = sy - 128;

    g.save();
    g.strokeStyle = "rgba(150,110,80,.45)";
    g.lineWidth = 1.6;
    var stringX = [-54, -27, 0, 27, 54];
    for (var i = 0; i < stringX.length; i++) {
      var dx = stringX[i];
      g.beginPath();
      g.moveTo(cx + dx, cy + 6);
      g.lineTo(sx + dx * .1, sy - 24);
      g.stroke();
    }
    g.restore();

    g.save();
    g.translate(cx, cy);
    g.rotate(tilt * .6);
    g.scale(1, landed ? .82 : 1);

    g.fillStyle = "rgba(120,80,100,.13)";
    g.beginPath(); g.ellipse(0, 8, 64, 16, 0, 0, TAU); g.fill();

    var grad = g.createLinearGradient(0, -64, 0, 10);
    grad.addColorStop(0, "#ffe6f0");
    grad.addColorStop(.55, "#ffb7d5");
    grad.addColorStop(1, "#f28fb4");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-64, 0);
    g.bezierCurveTo(-64, -72, 64, -72, 64, 0);
    for (var j = 0; j < 5; j++) {
      var x1 = 64 - j * 25.6, x2 = 64 - (j + 1) * 25.6;
      g.quadraticCurveTo((x1 + x2) / 2, 18, x2, 0);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(200,100,140,.4)";
    g.lineWidth = 2;
    g.stroke();

    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = 1.6;
    var ribs = [-32, 0, 32];
    for (var k = 0; k < ribs.length; k++) {
      g.beginPath();
      g.moveTo(0, -60);
      g.quadraticCurveTo(ribs[k] * 1.1, -30, ribs[k], 0);
      g.stroke();
    }
    drawFlower(g, 0, -66, .65, "#fffdf4", "#ffcf5c");
    g.restore();

    for (var b = 1; b <= 5; b++) {
      var bx = sx - 14 - b * 9 + Math.sin(t * 3 - b * .7) * 3;
      var by = sy + 4 + b * 3 + Math.sin(t * 2.4 - b * .5) * 4;
      var r = Math.max(3, 9 - b * .9);
      g.fillStyle = b % 2 ? sk.light : sk.mid;
      g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill();
      g.strokeStyle = rgba(sk.edge, .15); g.lineWidth = 1; g.stroke();
    }

    var alpha = 1;
    if (l.t < l.inv && Math.floor(l.t * 12) % 2 === 0) alpha = .45;
    g.save();
    g.globalAlpha = alpha;
    drawSnakeHead(g, sx, sy, 1.12, tilt, false, sk);
    g.restore();

    if (landed) drawSparkStar(g, sx + 36, sy - 10, 7, t * 3, "#fff3b0");
  }

  function drawLanding(t) {
    var g = ctx;
    var l = landing;
    drawLandingSky(l, t);
    drawWind(l, t);
    for (var i = 0; i < l.pads.length; i++) {
      if (l.pads[i].final) drawFinalGround(l, l.pads[i], t);
      else drawPad(l, l.pads[i], t);
    }
    for (var s = 0; s < l.stars.length; s++) {
      var st = l.stars[s];
      drawSparkStar(g, st.x, st.y - l.cam, 16, t * 2 + st.phase, "#ffd34e", "#ffeaa0");
    }
    for (var h = 0; h < l.hazards.length; h++) {
      var hz = l.hazards[h];
      if (hz.kind === "bird") drawBird(g, hz.cx, hz.cy - l.cam, t + hz.phase);
      else drawStorm(g, hz.cx, hz.cy - l.cam, hz.r, t + hz.phase);
    }
    drawLandingSnake(l, t);
    drawEffects(l);
    if (l.flash > 0) {
      g.fillStyle = "rgba(255,80,70," + l.flash + ")";
      g.fillRect(0, 0, W, H);
    }
  }

  function landingStars(l) {
    var stars = 1;
    if (l.padsLanded >= Math.ceil(l.L.pads * .6)) stars++;
    if (l.padsLanded >= l.L.pads) stars++;
    return stars;
  }

  function endLanding(won, reason) {
    if (resultShown) return;
    var l = landing;
    var score = won && l.lockedScore >= 0 ? l.lockedScore : (l.score + l.hearts + (won ? 150 : 0));
    var stars = won ? (l.lockedStars || landingStars(l)) : 0;
    if (won) setBest("landing", idx, score);
    var prevBest = Math.max(getBest("landing", idx), won ? score : 0);
    showArcResult({
      won: won,
      title: won ? "安全着陆！" : (reason || "掉进云海了…"),
      icon: won ? "🌸" : "☁️",
      stars: stars,
      line: "得分 " + score + " · 着陆 " + l.padsLanded + "/" + l.L.pads + " · 完美 " + l.perfect,
      best: "最佳 " + prevBest,
      canNext: won && idx < LANDING_LEVELS.length - 1,
      hint: won ? "尽量踩到沿途所有花台，可以拿到 3 颗星！" : "按住左右，对准花台再落下去～",
      nextMode: "landing",
      nextIdx: idx + 1
    });
    if (won) asfx.win(); else asfx.lose();
  }

  /* ================= 街机 HUD / 首页 / 输入 ================= */
  function showArcToast(msg) {
    var t = document.getElementById("arcToast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.classList.remove("show"); }, 1800);
  }

  var hudEls = {};
  function hudEl(id) { return hudEls[id] || (hudEls[id] = document.getElementById(id)); }
  function setHudText(id, text) {
    var el = hudEl(id);
    if (el && el._jellyText !== text) { el._jellyText = text; el.textContent = text; }
  }

  function renderArcHearts(n) {
    var box = hudEl("arcHearts");
    if (box && box._jellyHp !== n) { box._jellyHp = n; box.title = "生命 " + n + "/100"; }
    setHudText("arcHeartNum", n);
  }

  function renderHud(m, hearts, score, statText, progress, progText) {
    var level = m === "flight" ? FLIGHT_LEVELS[idx] : LANDING_LEVELS[idx];
    var lv = hudEl("arcLevelText") || hudEl("arcLevel");
    if (lv && lv._jellyText !== ((m === "flight" ? "飞行 · " : "降落 · ") + level.name)) {
      lv.textContent = (m === "flight" ? "飞行 · " : "降落 · ") + level.name;
      lv._jellyText = lv.textContent;
    }
    var lvi = hudEl("arcLevelIco");
    var src = "assets/svg/ui/mode-" + (m === "flight" ? "flight" : "landing") + ".svg";
    if (lvi && lvi._jellySrc !== src) { lvi._jellySrc = src; lvi.src = src; }
    renderArcHearts(hearts);
    setHudText("arcStat", statText);
    setHudText("arcScore", score);
    var fill = hudEl("arcProgFill");
    var width = (clamp(progress, 0, 1) * 100).toFixed(1) + "%";
    if (fill && fill._jellyWidth !== width) { fill._jellyWidth = width; fill.style.width = width; }
    setHudText("arcProgText", progText);
  }

  function showControls(m) {
    var f = document.getElementById("arcFlightCtl");
    var ll = document.getElementById("arcLandingLeft");
    var lr = document.getElementById("arcLandingRight");
    if (f) f.classList.toggle("hidden", m !== "flight");
    if (ll) ll.classList.toggle("hidden", m !== "landing");
    if (lr) lr.classList.toggle("hidden", m !== "landing");
  }

  function showArcResult(o) {
    resultShown = true;
    var ico = document.getElementById("arcResIco");
    var title = document.getElementById("arcResTitle");
    var stars = document.getElementById("arcResStars");
    var line = document.getElementById("arcResLine");
    var bestEl = document.getElementById("arcResBest");
    var hint = document.getElementById("arcResHint");
    var next = document.getElementById("arcResNext");
    if (ico) ico.textContent = o.icon;
    if (title) {
      title.textContent = o.title;
      title.className = o.won ? "" : "lose";
    }
    if (stars) {
      var html = "";
      for (var i = 0; i < 3; i++) {
        html += '<span class="' + (i < o.stars ? "" : "off") + '">★</span>';
      }
      stars.innerHTML = html;
    }
    if (line) line.textContent = o.line;
    if (bestEl) bestEl.textContent = o.best;
    if (hint) hint.textContent = o.hint || "";
    if (next) next.classList.toggle("hidden", !o.canNext);
    var box = document.getElementById("arcResult");
    if (box) box.classList.remove("hidden");
    buildArcGrid();
  }

  /* ---------- 开始 / 停止 ---------- */
  function start(m, i) {
    var levels = m === "flight" ? FLIGHT_LEVELS : LANDING_LEVELS;
    i = clamp(i, 0, levels.length - 1);
    mode = m;
    idx = i;
    active = true;
    resultShown = false;
    paused = false;
    pointerSteer = null;
    clearAllHeld();
    var ps = document.getElementById("pauseScreen");
    if (ps) ps.classList.add("hidden");
    var res = document.getElementById("arcResult");
    if (res) res.classList.add("hidden");
    showScreen("game");
    var classic = document.getElementById("gameUI");
    if (classic) classic.classList.add("hidden");
    var arc = document.getElementById("arcadeUI");
    if (arc) arc.classList.remove("hidden");
    showControls(m);
    updateArcMute();
    if (m === "flight") startFlight(i); else startLanding(i);
  }

  function stop() {
    active = false;
    resultShown = false;
    pointerSteer = null;
    clearAllHeld();
    var arc = document.getElementById("arcadeUI");
    if (arc) arc.classList.add("hidden");
    var res = document.getElementById("arcResult");
    if (res) res.classList.add("hidden");
    var ps = document.getElementById("pauseScreen");
    if (ps) ps.classList.add("hidden");
  }

  function onScreenChange(name) {
    var arc = document.getElementById("arcadeUI");
    if (arc) arc.classList.add("hidden");
    if (name !== "game") stop();
  }

  function togglePause(force) {
    if (!active || resultShown) return;
    var p = typeof force === "boolean" ? force : !paused;
    paused = p;
    var ps = document.getElementById("pauseScreen");
    if (ps) ps.classList.toggle("hidden", !p);
    if (p) {
      clearAllHeld();
      pointerSteer = null;
    }
  }

  function restart() {
    paused = false;
    var ps = document.getElementById("pauseScreen");
    if (ps) ps.classList.add("hidden");
    start(mode, idx);
  }

  function updateArcMute() {
    var im = document.getElementById("arcMuteIco");
    if (!im) return;
    im.src = "assets/svg/ui/" + (save.muted ? "ic-sound-off.svg" : "ic-sound-on.svg");
  }

  function toggleMuteArc() {
    save.muted = !save.muted;
    persist();
    if (typeof updateHUD === "function") updateHUD();
    updateArcMute();
    if (!save.muted) tone(660, .08, "sine", .05);
  }

  /* ---------- 输入 ---------- */
  function clearAllHeld() {
    held.up = held.down = held.left = held.right = false;
    for (var k in dirPointers) dirPointers[k] = {};
    pointerSteer = null;
    steerPid = null;
    var acts = document.querySelectorAll("#arcControls .act");
    for (var i = 0; i < acts.length; i++) acts[i].classList.remove("act");
  }

  // 每个方向记录按住它的指针 ID，多指同时按多个键或按住 A 键松 B 指都不会互相打断
  var dirPointers = { up: {}, down: {}, left: {}, right: {} };
  function syncHeld() {
    for (var k in dirPointers) {
      held[k] = Object.keys(dirPointers[k]).length > 0;
    }
  }

  function bindCtrl(id, dir) {
    var b = document.getElementById(id);
    if (!b) return;
    function down(e) {
      if (e && e.cancelable) e.preventDefault();
      var pid = e ? pointerIdOf(e) : ("k" + dir);
      if (dirPointers[dir][pid]) return;
      dirPointers[dir][pid] = true;
      syncHeld();
      if (mode === "flight" && active && !resultShown && !paused) {
        if (dir === "up") moveFlight(-1);
        if (dir === "down") moveFlight(1);
      }
      b.classList.add("act");
    }
    function up(e) {
      var pid = e ? pointerIdOf(e) : ("k" + dir);
      delete dirPointers[dir][pid];
      syncHeld();
      if (!held[dir]) b.classList.remove("act");
    }
    if (HAS_PTR) {
      b.addEventListener("pointerdown", function (e) {
        try { if (b.setPointerCapture) b.setPointerCapture(e.pointerId); } catch (_) {}
        down(e);
      });
      b.addEventListener("pointerup", function (e) {
        up(e);
        try { if (b.releasePointerCapture && b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId); } catch (_) {}
      });
      b.addEventListener("pointercancel", up);
      b.addEventListener("lostpointercapture", up);   // 仅捕获丢失（如弹窗/切后台）时兜底释放，滑出按钮不松手
    } else {
      b.addEventListener("touchstart", down, { passive: false });
      b.addEventListener("touchend", up);
      b.addEventListener("touchcancel", up);
      b.addEventListener("mousedown", down);
      b.addEventListener("mouseup", up);
      b.addEventListener("mouseleave", up);
    }
  }

  function logicalPoint(e, pid) {
    var t = null;
    if (e.changedTouches && e.changedTouches.length) {
      for (var i = 0; i < e.changedTouches.length; i++) {
        if (pid === undefined || "t" + e.changedTouches[i].identifier === pid) { t = e.changedTouches[i]; break; }
      }
      if (!t) return null;
    } else {
      t = e;
    }
    var r = cv.getBoundingClientRect();
    return {
      x: (t.clientX - r.left) / Math.max(1, r.width) * W,
      y: (t.clientY - r.top) / Math.max(1, r.height) * H
    };
  }

  var steerPid = null;
  function pointerDown(e) {
    if (!active || resultShown || paused) return;
    if (steerPid !== null) return;   // 画布只跟踪第一根操作手指
    var pid = pointerIdOf(e);
    var p = logicalPoint(e, pid);
    if (!p) return;
    steerPid = pid;
    if (mode === "flight") {
      moveFlight(p.y < H * .5 ? -1 : 1);
    } else if (mode === "landing") {
      pointerSteer = p.x;
    }
  }
  function pointerUp(e) {
    if (steerPid === null) return;
    if (pointerIdOf(e) !== steerPid) return;
    steerPid = null;
    pointerSteer = null;
  }
  function pointerMove(e) {
    if (!active || mode !== "landing" || steerPid === null || resultShown || paused) return;
    var p = logicalPoint(e, steerPid);
    if (p) pointerSteer = p.x;
  }

  function onKey(e) {
    var k = e.key;
    if (k === "p" || k === "P" || k === "Escape") {
      e.preventDefault();
      togglePause();
      return;
    }
    if (k === "r" || k === "R") {
      e.preventDefault();
      restart();
      return;
    }
    if (k === "Enter" && resultShown) {
      e.preventDefault();
      if (document.getElementById("arcResNext") && !document.getElementById("arcResNext").classList.contains("hidden")) start(mode, idx + 1);
      else restart();
      return;
    }
    if (k === "m" || k === "M") {
      toggleMuteArc();
      return;
    }
    if (resultShown || paused) return;
    if (mode === "flight") {
      if (k === "ArrowUp" || k === "w" || k === "W") {
        e.preventDefault();
        if (!e.repeat) moveFlight(-1);
        dirPointers.up.kb = true; syncHeld();
      } else if (k === "ArrowDown" || k === "s" || k === "S") {
        e.preventDefault();
        if (!e.repeat) moveFlight(1);
        dirPointers.down.kb = true; syncHeld();
      }
    } else {
      if (k === "ArrowLeft" || k === "a" || k === "A") {
        e.preventDefault();
        dirPointers.left.kb = true; syncHeld();
      } else if (k === "ArrowRight" || k === "d" || k === "D") {
        e.preventDefault();
        dirPointers.right.kb = true; syncHeld();
      }
    }
  }
  function onKeyUp(e) {
    if (!active) return;
    var k = e.key;
    if (k === "ArrowUp" || k === "w" || k === "W") { delete dirPointers.up.kb; syncHeld(); }
    if (k === "ArrowDown" || k === "s" || k === "S") { delete dirPointers.down.kb; syncHeld(); }
    if (k === "ArrowLeft" || k === "a" || k === "A") { delete dirPointers.left.kb; syncHeld(); }
    if (k === "ArrowRight" || k === "d" || k === "D") { delete dirPointers.right.kb; syncHeld(); }
  }

  /* ---------- 首页模式切换 ---------- */
  function setHomeMode(m) {
    homeMode = m;
    var home = document.getElementById("homeScreen");
    if (home) home.classList.toggle("arcade-home", m !== "classic");
    var tabs = document.querySelectorAll("#modeTabs .mode-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("sel", tabs[i].getAttribute("data-mode") === m);
    }
    var lg = document.getElementById("lvlGrid");
    var ag = document.getElementById("arcadeGrid");
    if (lg) lg.classList.toggle("hidden", m !== "classic");
    if (ag) ag.classList.toggle("hidden", m === "classic");
    var txt = document.getElementById("btnPlayText");
    if (txt) txt.textContent = m === "classic" ? "开始游戏" : (m === "flight" ? "开始飞行" : "开始降落");
    var ico = document.getElementById("btnPlayIco");
    if (ico) ico.src = "assets/svg/ui/mode-" + m + ".svg";
    buildArcGrid();
  }

  function buildArcGrid() {
    var grid = document.getElementById("arcadeGrid");
    if (!grid) return;
    if (homeMode === "classic") return;
    grid.innerHTML = "";
    var levels = homeMode === "flight" ? FLIGHT_LEVELS : LANDING_LEVELS;
    for (var i = 0; i < levels.length; i++) {
      (function (i2) {
        var b = document.createElement("button");
        b.className = "arc-lvl" + (homeMode === "landing" ? " landing" : "");
        var bScore = getBest(homeMode, i2);
        b.innerHTML = "<b>" + (i2 + 1) + "</b><span>" + levels[i2].name + "</span><i></i>";
        var bestLabel = b.querySelector("i");
        if (bestLabel) bestLabel.textContent = bScore ? "最佳 " + bScore : "未挑战";
        b.addEventListener("click", function () {
          start(homeMode, i2);
        });
        grid.appendChild(b);
      })(i);
    }
  }

  function refreshHome() {
    setHomeMode(homeMode);
  }

  function playSelected() {
    if (homeMode === "classic") return false;
    var levels = homeMode === "flight" ? FLIGHT_LEVELS : LANDING_LEVELS;
    var pick = 0;
    for (var i = 0; i < levels.length; i++) {
      if (!getBest(homeMode, i)) { pick = i; break; }
      if (i === levels.length - 1) pick = 0;
    }
    start(homeMode, pick);
    return true;
  }

  function getHomeMode() { return homeMode; }
  function isActive() { return active; }

  function step(dt) {
    if (!active || paused || resultShown) return;
    if (mode === "flight") updateFlight(dt); else updateLanding(dt);
  }

  function render() {
    if (!active) return;
    var obj = mode === "flight" ? flight : landing;
    if (!obj) return;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (obj.shake > .4) {
      ctx.translate(rand(-obj.shake, obj.shake), rand(-obj.shake, obj.shake));
    }
    if (mode === "flight") drawFlight(obj.t); else drawLanding(obj.t);
    ctx.restore();
  }

  /* ---------- 初始化 ---------- */
  function init() {
    var back = document.getElementById("arcBack");
    if (back) back.addEventListener("click", function () { showScreen("home"); });
    var pause = document.getElementById("arcPause");
    if (pause) pause.addEventListener("click", function () { togglePause(); });
    var mute = document.getElementById("arcMute");
    if (mute) mute.addEventListener("click", toggleMuteArc);

    var rh = document.getElementById("arcResHome");
    if (rh) rh.addEventListener("click", function () { showScreen("home"); });
    var rr = document.getElementById("arcResReplay");
    if (rr) rr.addEventListener("click", restart);
    var rn = document.getElementById("arcResNext");
    if (rn) rn.addEventListener("click", function () { start(mode, idx + 1); });

    bindCtrl("arcUp", "up");
    bindCtrl("arcDown", "down");
    bindCtrl("arcLeft", "left");
    bindCtrl("arcRight", "right");

    var tabs = document.querySelectorAll("#modeTabs .mode-tab");
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].addEventListener("click", function () {
        setHomeMode(this.getAttribute("data-mode"));
      });
    }

    if (HAS_PTR) {
      cv.addEventListener("pointermove", pointerMove);
      window.addEventListener("pointerup", pointerUp);
      window.addEventListener("pointercancel", pointerUp);
    } else {
      cv.addEventListener("touchmove", function (e) { if (active && mode === "landing" && e.cancelable) e.preventDefault(); pointerMove(e); }, { passive: false });
      cv.addEventListener("mousemove", pointerMove);
      window.addEventListener("touchend", pointerUp);
      window.addEventListener("touchcancel", pointerUp);
      window.addEventListener("mouseup", pointerUp);
    }
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearAllHeld);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden && active && !paused && !resultShown) togglePause();
    });

    updateArcMute();
    setHomeMode("classic");

    window.Arcade = {
      isActive: isActive,
      step: step,
      render: render,
      start: start,
      stop: stop,
      onScreenChange: onScreenChange,
      onKey: onKey,
      pointerDown: pointerDown,
      pointerUp: pointerUp,
      togglePause: togglePause,
      restart: restart,
      getHomeMode: getHomeMode,
      playSelected: playSelected,
      refreshHome: refreshHome,
      getBest: getBest,
      isResultShown: function () { return resultShown; },
      isPaused: function () { return paused; },
      debug: function () {
        return { mode: mode, idx: idx, active: active, paused: paused, homeMode: homeMode, flight: flight, landing: landing };
      }
    };
  }

  init();
})();
