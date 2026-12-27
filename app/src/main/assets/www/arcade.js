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
    hit: function () { tone(235, .15, "sine", .08); },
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
  function drawSnakeHead(g, x, y, s, angle, faceRight, sk) {
    const obj=fxObj();
    const age=obj.t-obj.cheerAt;
    const joy=age>=0 && age<.42 ? Math.sin(age/.42*Math.PI) : 0;
    Jelly.head(g,x,y,42*s,sk,faceRight?1:clamp(obj.vx/300,-1,1),0,obj.t*1000,joy,angle);
  }
  function drawStorm(g,x,y,r,t) {
    if (y < -70 || y > H+70) return;
    if (idx===2) {
      const h=g.createRadialGradient(x,y,r*.45,x,y,r*1.34);
      h.addColorStop(0,"#fff6fcbd");h.addColorStop(1,"#e8dbff00");
      Jelly.oval(g,x,y,r*1.34,r*1.34,h);
    }
    if (!Worlds.item(g,"storm",x,y,r*2.18)) Jelly.oval(g,x,y,r,r*.8,"#794694");
    if (Math.sin(t*4)>.35) Worlds.sparkle(g,x-6,y+r*.86,5,"#fff7a1");
  }
  function drawBird(g,x,y,t) {
    if (y < -60 || y > H+60) return;
    g.save();g.translate(x,y);g.scale(-1,1);
    for(let i=0;i<2;i++) {
      Worlds.box(g,-43+5*i,-5+i*9+Math.cos(t*9)*2,15,2,1,"#fffafaab");
    }
    if (!Worlds.item(g,"bird",0,0,50)) Jelly.oval(g,0,0,23,18,"#f57d9f");
    g.restore();
  }
  function collectible(g,x,y,t) {
    if (y < -35 || y > H+35) return;
    const pulse=Math.sin(t*2.2);
    const halo=g.createRadialGradient(x,y,9,x,y,28+pulse);
    halo.addColorStop(0,"#fffedc");halo.addColorStop(1,"#fff7ba00");
    Jelly.oval(g,x,y,30,30,halo);
    if (!Worlds.item(g,"star",x,y,40)) drawSparkStar(g,x,y,16,0,"#ffbc26","#fff7ac");
    Worlds.sparkle(g,x+15,y-13,5+3*pulse,"white");
    Worlds.sparkle(g,x-16,y+12,4-2*pulse,"white");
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
    if (f.steered && f.starCount>0) stars++;
    if (f.steered && f.starCount >= starGoal) stars++;
    return stars;
  }

  function startFlight(i) {
    var L = FLIGHT_LEVELS[i];
    var f = {
      L: L, t: 0, dist: 0, speed: L.speed,
      lane: 2, targetLane: 2,
      hist: [], obs: [], stars: [], parts: [], floats: [],
      hearts: 100, score: 0, starCount: 0, inv: 0, shake: 0, flash: 0,
      waveAt: 1.1, freeLane: 2, lastLaneAt: -1, finishAt: -1, steered: false,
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
    if (!active || resultShown || paused || mode !== "flight" || !flight || flight.finishAt>=0) return;
    var next = clamp(flight.targetLane + dir, 0, FLIGHT_LANES - 1);
    if (next === flight.targetLane) {
      flight.bump = .18;
      flight.bumpDir = dir;
      tone(300, .04, "square", .035);
      return;
    }
    flight.targetLane = next; flight.steered=true;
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
    f.shake = 3;
    f.flash = .08;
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
    if (racing) f.dist = Math.min(f.L.target,f.dist + f.speed*dt);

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
      if (racing && (o.kind==="bird"||f.t >= f.inv) && hitCircle(F_HEAD_X, headY, F_HEAD_R, o.x, o.y, o.r * .82)) {
        if (o.kind==="bird") {
          f.obs.splice(i,1); f.starCount++; f.score+=10; f.cheerAt=f.t;
          asfx.star(); burst(o.x,o.y,10,"#ff91cc",145);
          floatText(o.x,o.y-24,"+10","#b84974");continue;
        }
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
        f.starCount++;f.cheerAt=f.t;
        f.score += 10;
        asfx.star();
        burst(s.x, s.y, 8, "#ffd34e", 160);
        floatText(s.x, s.y - 10, "+10", "#e8a400");
      }
    }

    updateEffects(f, dt);

    if (f.dist >= f.L.target && f.finishAt < 0) {
      f.finishAt = f.t; f.cheerAt=f.t;
      // 冲线瞬间就锁定并保存成绩：即使 1 秒庆祝期退出也不会丢最佳分
      f.lockedScore = flightScore(f);
      f.lockedStars = flightStars(f);
      setBest("flight", idx, f.lockedScore);
      f.reward=awardCoins(5+5*f.lockedStars);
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

  function sceneName(name) {
    if (idx===2) return "night";
    return name==="landing" && idx===0 ? "meadow" : name;
  }
  function sky(g,name,t,scroll) {
    const night=idx===2;
    Worlds.backdrop(g,sceneName(name));
    if (night) {
      for(let i=0;i<28;i++){
        const x=(i*179+Math.cos(i)*87+1030)%1024,y=36+i*77%430;
        Worlds.sparkle(g,x,y,3+2*Math.sin(t*1.6+i),"#fff8dcac");
      }
    }
    g.save();g.lineCap="round";
    if (name==="flight") {
      if (idx===1) {
        const bands=["#ffa7b9","#ffd693","#fff0ac","#8de9b4","#95cfff","#d4b4ff"];
        g.lineWidth=11;g.globalAlpha=.32;
        bands.forEach((color,j)=>{
          g.strokeStyle=color;g.beginPath();g.arc(540,739,578-j*10,Math.PI,Math.PI*2);g.stroke();
        });
        g.globalAlpha=1;
      }
      for(let i=0;i<19;i++){
        const x=1100-(i*137+scroll*(.28+.11*(i%4)))%1180;
        Worlds.box(g,x,92+i*81%383,17+i%4*13,3,1.5,"#ffffff55");
      }
      // Five faint dotted paths keep lane changes legible without a grid over the sky.
      g.setLineDash([1,23]);g.lineDashOffset=scroll*.62;g.lineWidth=3.5;
      for(let i=0;i<FLIGHT_LANES;i++){
        g.strokeStyle= i===Math.round(flight.lane) ? "#ffffffc2" : "#ffffff59";
        g.beginPath();g.moveTo(0,laneY(i));g.lineTo(W,laneY(i));g.stroke();
      }
    } else {
      for(let i=0;i<28;i++){
        const x=16+i*233%1000+Math.sin(t*.75+i)*39;
        const y=((800+i*79+t*24-scroll*(.12+.06*(i%4)))%640+640)%640-30;
        g.save();g.translate(x,y);g.rotate(i+t*.9);
        Jelly.oval(g,0,0,4+i%5,2+i%3,night?"#c7dfff8c":i%2?"#fffdf3bc":"#ff90ac94");g.restore();
      }
    }
    g.restore();
  }
  function drawFlightSky(f,t) { sky(ctx,"flight",t,f.dist); }

  function drawFinishGate(f, t) {
    var g = ctx;
    var gx = F_HEAD_X + (f.L.target - f.dist);
    if (gx < -220 || gx > W + 220) return;
    var cy = laneY(2);
    var R = 178;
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
      const rad=R-i*12;
      const band=g.createRadialGradient(gx,cy,rad-8,gx,cy,rad+8);
      band.addColorStop(0,colors[i]);band.addColorStop(.65,colors[i]);band.addColorStop(1,"#fff8ed");
      g.strokeStyle=band;g.beginPath();g.arc(gx,cy,rad,0,TAU);g.stroke();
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
    Worlds.item(g,"cup",gx,cy-78,63);
    for (var k = 0; k < 6; k++) {
      var a = t * 1.4 + k * TAU / 6;
      drawSparkStar(g, gx + Math.cos(a) * (R + 16), cy + Math.sin(a) * (R + 16), 5, a, "#fff3b0");
    }
    g.restore();
  }

  function drawFlightWings(g,x,y,t,tilt) {
    g.save(); g.translate(x-12,y);g.rotate(tilt);
    // Red windblown scarf and layered feathers.
    const wave=Math.sin(t*8)*5;
    g.fillStyle="#ef4634";g.beginPath();g.moveTo(-2,4);
    g.bezierCurveTo(-28,12,-46,-24+wave,-77,-16+wave);
    g.lineTo(-66,-8+wave);g.lineTo(-79,-1+wave);
    g.bezierCurveTo(-44,-12+wave,-35,26,-4,14);g.fill();
    for(const side of [-1,1]){
      g.save();g.translate(0,side*7);g.scale(1,side);
      g.rotate(-.35-.26*Math.sin(t*11));
      for(let j=0;j<3;j++){
        g.rotate(-.23);
        const r=26-j*4;
        Jelly.oval(g,-r+1,1,r,8,"#96bfce");
        Jelly.oval(g,-r,0,r,7,Worlds.fade(g,-7,14,"#cae6ff","#fffdf6","#fff"));
      }
      g.restore();
    }
    g.restore();
  }
  function goggles(g,x,y,tilt) {
    g.save();g.translate(x,y);g.rotate(tilt);
    Worlds.box(g,-18,-20,36,7,3,"#88431d");
    for(const dx of [-7,8]){
      Jelly.oval(g,dx,-18,8.6,7.6,"#81401d");
      Jelly.oval(g,dx,-19,7.7,6.9,"#ffce57");
      Jelly.oval(g,dx,-19,5.8,5.4,Worlds.fade(g,-25,12,"#2e4972","#36b5e8","#bdf9ff"));
      Jelly.oval(g,dx-2,-21,2,1.2,"white");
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
    // Sample a fixed length along the trail; steep dives never pull segments apart.
    const trail=[{x:F_HEAD_X,y:headY}];
    let remaining=161;
    for(let j=1;j<=48 && remaining>0;j++){
      const prev=trail[trail.length-1];
      const wiggle=Math.sin(t*5-j*.23)*Math.min(1,j/25)*10;
      const dy=sampleFlightHist(f.t-j/80)+wiggle-prev.y;
      const length=Math.hypot(4,dy), scale=Math.min(1,remaining/length);
      trail.push({x:prev.x-4*scale,y:prev.y+dy*scale});
      remaining-=length;
    }
    // Paint the outline before the fill, so joints stay seamless.
    g.save(); g.lineCap="round";
    for(const pass of [[1,sk.edge],[.91,sk.deep],[.78,sk.mid],[.21,sk.light]]) {
      for (let j=trail.length-1;j>=1;j--) {
        const p=trail[j], q=trail[j-1], r=14-9*j/trail.length;
        const shift=pass[0]<.3 ? -r*.44 : pass[0]<.8 ? -r*.1 : 0;
        g.beginPath();g.moveTo(p.x,p.y+shift);g.lineTo(q.x,q.y+shift);
        g.strokeStyle=pass[1];g.lineWidth=r*2*pass[0];g.stroke();
      }
    }
    for(let j=9;j<trail.length-1;j+=5){
      const p=trail[j],r=4.3-j/trail.length*2.5;
      Jelly.oval(g,p.x,p.y+r*.32,r*1.27,r,sk.deep);
    }
    g.restore();
    drawFlightWings(g, F_HEAD_X - 2, headY, t, tilt);
    var alpha = 1;
    if (f.t < f.inv && Math.floor(f.t * 12) % 2 === 0) alpha = .45;
    g.save();
    g.globalAlpha = alpha;
    drawSnakeHead(g, F_HEAD_X, headY, 1.06, tilt, true, sk);
    if (!sk.price) goggles(g,F_HEAD_X,headY,tilt);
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
      collectible(g,s.x,s.y,t+s.phase);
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
      stars: stars,
      line: "得分 " + score + " · 星星 " + f.starCount + " · 生命 " + f.hearts + "/100",
      best: "最佳 " + prevBest,
      canNext: won && idx < FLIGHT_LEVELS.length - 1,
      hint: won ? "换道并收集 " + Math.ceil(f.L.target/700) + " 颗星，就能点亮三星！" : "别灰心，再来一次！",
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
      l.cheerAt=l.t;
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
      l.cheerAt=l.t;
    }
    l.score += bonus;
    if (p.final) {
      // 落地瞬间锁定并保存最佳分与星级
      l.lockedScore = l.score + l.hearts + 150;
      l.lockedStars = landingStars(l);
      setBest("landing", idx, l.lockedScore);
      l.reward=awardCoins(5+5*l.lockedStars);
    }
    burst(l.x, p.y - l.cam - 6, 16, p.final ? "#ffd34e" : "#d8f7c0", 220);
    floatText(clamp(l.x + 100, 110, W - 110), p.y - l.cam - 40, label, color);
  }

  function landingHit(h) {
    var l = landing;
    if (l.finished) return;   // 已落进花园门，庆祝阶段不再判定伤害
    l.hearts--;
    l.inv = l.t + 1.5;
    l.shake = 3;
    l.flash = .08;
    asfx.hit();
    burst(h.cx, h.cy - l.cam, 14, "#ffb35a", 220);
    if (l.hearts <= 0) { endLanding(false, "生命耗尽了…"); return; }
    showArcToast("小心乌云！还剩 " + l.hearts + " 颗心");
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
      if (Math.abs(steer)>.12) l.steered=true;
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

    if (!l.finished) {
      for (var h2 = 0; h2 < l.hazards.length; h2++) {
        var hz2 = l.hazards[h2];
        if (hitCircle(l.x, l.y, 24, hz2.cx, hz2.cy, hz2.r * .78)) {
          if (hz2.kind==="bird") {
            l.hazards.splice(h2,1);l.score+=10;l.cheerAt=l.t;asfx.star();
            burst(hz2.cx,hz2.cy-l.cam,10,"#ff91cc",140);
            floatText(hz2.cx,hz2.cy-l.cam-22,"+10","#b84974");break;
          }
          if(l.t<l.inv) continue;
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
        l.starCount++;l.cheerAt=l.t;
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

  function drawLandingSky(l,t) { sky(ctx,"landing",t,l.cam); }

  function drawPad(l,p,t) {
    const g=ctx,y=p.y-l.cam,w=p.w;
    if (y<-65 || y>H+50) return;
    g.save();g.translate(p.x,y);
    // Keep the upper lip aligned exactly with the collision surface.
    const cloud=Worlds.fade(g,8,39,"#ffd1e3","#fff9fe","#e1cdff");
    for(let i=-3;i<=3;i++) Jelly.oval(g,w*.133*i,21,w*.098,25-Math.abs(i)*3,cloud);
    Worlds.box(g,-w/2,0,w,29,14,"#447e44");
    Worlds.box(g,-w/2,0,w,25,12,Worlds.fade(g,0,25,"#e9ff9c","#92d93c","#69b430"));
    Worlds.box(g,-w/2+6,2,w-12,6,3,"#eaffb3");
    Jelly.oval(g,0,5,w*.21,10,"#388c55");
    Jelly.oval(g,0,3,w*.2,10,"#fffbe6");
    Jelly.oval(g,0,3,w*.15,7,p.hit?"#95df38":"#ff8cac");
    for(const sign of [-1,1]){
      Jelly.flower(g,sign*(w/2-18),-2,13,"#ff88ae");
      Jelly.flower(g,sign*(w/2-37),1,9);
    }
    if(p.hit) Worlds.sparkle(g,0,-9,11,"#fff37b");
    else {
      const y=-19+Math.sin(t*4)*3;
      g.lineCap="round";g.lineJoin="round";g.beginPath();g.moveTo(-10,y-7);g.lineTo(0,y);g.lineTo(10,y-7);
      g.lineWidth=10;g.strokeStyle="#fff";g.stroke();
      g.lineWidth=6;g.strokeStyle="#ef5884";g.stroke();
    }
    g.restore();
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
    grad.addColorStop(0, "#eeff9b");
    grad.addColorStop(.38, "#9fe555");
    grad.addColorStop(1, "#6cc159");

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
    for(let i=0;i<62;i++){
      const x=(i*177)%1024, y=sy+75+(i*119)%293;
      if(i%4===0) Jelly.flower(g,x,y,7+i%6,i%3?"#fff7de":"#ff95ad");
      else Jelly.oval(g,x,y,7,3,"#8cde54");
    }
    if (!Worlds.doorway(g,512,sy-62,148,true,t)) drawGardenGate(g,512,sy,true,t);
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

      g.strokeStyle = "rgba(255,255,255,.72)";
      g.lineWidth = 2;
      g.lineCap = "round";
      for (var i = 0; i < 9; i++) {
        var yy = top + ((i * 83 + t * 120) % bandH);
        var xx = ((i * 149 + t * 190 * w.dir) % (W + 120) + W + 120) % (W + 120) - 60;
        g.beginPath();
        g.moveTo(xx, yy);
        g.lineTo(xx + 34 * w.dir, yy);
        g.lineTo(xx + 27 * w.dir, yy-5);
        g.moveTo(xx + 34 * w.dir, yy);
        g.lineTo(xx + 27 * w.dir, yy+5);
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
    const settle=landed ? Math.sin(Math.min(1,(l.t-l.landedAt)/.36)*Math.PI) : 0;
    const cx=sx+sway-tilt*52,cy=sy-106+settle*19;
    const angle=tilt*.46, inflate=1-.2*settle+Math.sin(t*3)*.016;
    // Rigging is attached to the rotating scallop seams, then anchored to the sling.
    g.save();
    for(let j=-2;j<=2;j++){
      const x=j*28;
      g.beginPath();g.moveTo(cx+x*Math.cos(angle),cy+x*Math.sin(angle));
      g.lineTo(sx+j*9,sy+5);g.lineWidth=3;g.strokeStyle="#ae5b4b";g.stroke();
      g.lineWidth=1.4;g.strokeStyle="#ffeaa4";g.stroke();
    }
    g.translate(cx,cy);g.rotate(angle);g.scale(1,inflate);
    Jelly.oval(g,0,3,70,10,"#c85578");
    for(let j=-2;j<=2;j++){
      const x=j*28;
      const color=j%2 ? ["#fff6ef","#ffbccc","#ff96b9"] : ["#ffc5d6","#ff709e","#db3973"];
      g.beginPath();g.moveTo(0,-56);
      g.quadraticCurveTo((x-14)*1.04,-54,x-14,0);
      g.quadraticCurveTo(x,22,x+14,0);
      g.quadraticCurveTo((x+14)*1.04,-54,0,-56);
      g.fillStyle=Worlds.fade(g,-56,68,...color);g.fill();
      g.strokeStyle="#ffe28e";g.lineWidth=2;g.stroke();
      Jelly.oval(g,x,10,3,3,"#ffcd45");
    }
    Jelly.flower(g,0,-55,14,"#fff7ef");
    Jelly.flower(g,0,-20,9);
    g.restore();

    const tail=[{x:sx,y:sy}];
    for (var b = 1; b <= 5; b++) {
      var bx = sx - 12 - b * 7 + Math.sin(t * 3 - b * .7) * 3;
      var by = sy + 11 + Math.sin(b * .88) * 5 + Math.sin(t * 2.4 - b * .5) * 3;
      tail.push({x:bx,y:by});
    }
    Jelly.ribbon(g,tail,16,sk);
    for (const i of [2,4]) Jelly.oval(g,tail[i].x,tail[i].y,3,2.4,sk.deep);
    Worlds.box(g,sx-22,sy+8,44,13,6,Worlds.fade(g,sy+8,13,"#ffb576","#d55735"));
    Jelly.flower(g,sx+19,sy+11,6);
    if (landed) {
      const k=settle;
      g.save(); g.translate(sx,sy+20);g.scale(1+.16*k,1-.19*k);g.translate(-sx,-sy-20);
    }
    var alpha = 1;
    if (l.t < l.inv && Math.floor(l.t * 12) % 2 === 0) alpha = .45;
    g.save();
    g.globalAlpha = alpha;
    drawSnakeHead(g, sx, sy, 1.15, tilt, false, sk);
    if (!sk.price) Jelly.flower(g,sx-14,sy-16,8,"#ff9cbd");
    g.restore(); if (landed) g.restore();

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
      collectible(g,st.x,st.y-l.cam,t+st.phase);
    }
    for (var h = 0; h < l.hazards.length; h++) {
      var hz = l.hazards[h];
      if (hz.kind === "bird") drawBird(g, hz.cx, hz.cy - l.cam, t + hz.phase);
      else drawStorm(g, hz.cx, hz.cy - l.cam, hz.r, t + hz.phase);
    }
    const below=l.pads.find(p=>!p.hit && p.y>l.y);
    if(below && l.state==="falling" && below.y-l.y<360) {
      const inside=Math.abs(l.x-below.x)<=below.w/2-6;
      Jelly.oval(g,l.x,below.y-l.cam-4,23,6,inside?"rgba(41,127,64,.45)":"rgba(123,93,66,.23)");
      if(inside) Jelly.flower(g,l.x,below.y-l.cam-12,8);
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
    if (l.steered && l.padsLanded >= Math.ceil(l.L.pads * .6)) stars++;
    if (l.steered && l.padsLanded >= l.L.pads) stars++;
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
      stars: stars,
      line: "得分 " + score + " · 着陆 " + l.padsLanded + "/" + l.L.pads + " · 完美 " + l.perfect,
      best: "最佳 " + prevBest,
      canNext: won && idx < LANDING_LEVELS.length - 1,
      hint: won ? "左右移动，踩到所有花台就能点亮三星！" : "按住左右，对准花台再落下去～",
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
    renderArcHearts(hearts);
    setHudText("arcStat", statText.replace(/^★ /,""));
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
    resultShown = true; clearAllHeld(); hudEl("arcToast").classList.remove("show");
    var title = document.getElementById("arcResTitle");
    var stars = document.getElementById("arcResStars");
    var line = document.getElementById("arcResLine");
    var bestEl = document.getElementById("arcResBest");
    var hint = document.getElementById("arcResHint");
    var next = document.getElementById("arcResNext");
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
    const payout=hudEl("arcReward");
    payout.classList.toggle("hidden",!o.won);
    payout.querySelector("strong").textContent="+"+(fxObj().reward || 0);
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
    ++sessionId; hudEl("arcToast").classList.remove("show");
    mode = m;
    idx = i;
    Worlds.select(m,sceneName(m));
    hudEl("arcStat").classList.toggle("stars", m==="flight");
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
      if(resultShown) showScreen("home"); else togglePause();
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
    Worlds.select(m);
    var home = document.getElementById("homeScreen");
    if (home) home.classList.toggle("arcade-home", m !== "classic");
    var tabs = document.querySelectorAll("#modeTabs .mode-tab");
    for (var i = 0; i < tabs.length; i++) {
      const chosen=tabs[i].dataset.mode===m;
      tabs[i].classList.toggle("sel", chosen);
      tabs[i].setAttribute("aria-pressed", String(chosen));
    }
    var lg = document.getElementById("lvlGrid");
    var ag = document.getElementById("arcadeGrid");
    if (lg) lg.classList.toggle("hidden", m !== "classic");
    if (ag) ag.classList.toggle("hidden", m === "classic");
    var txt = document.getElementById("btnPlayText");
    if (txt) txt.textContent = m === "classic" ? "开始游戏" : (m === "flight" ? "开始飞行" : "开始降落");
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
    // The shared window.pauseJelly handler pauses the active engine on blur.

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
