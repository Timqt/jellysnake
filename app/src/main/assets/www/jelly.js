/* Shared portrait and continuous ribbon for both grid sizes and the arcade. */
const Jelly = (function () {
  const turn = Math.PI * 2;
  function oval(g, x, y, rx, ry, fill) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, turn);
    g.fillStyle = fill; g.fill();
  }
  function flower(g, x, y, size, color) {
    g.save(); g.translate(x, y); g.scale(size, size);
    for (let i = 0; i < 5; i++) {
      oval(g, 0, -.55, .41, .53, color || "#fffef1");
      g.rotate(turn / 5);
    }
    oval(g, 0, 0, .44, .44, "#ec8b15"); oval(g, 0, -.06, .4, .38, "#ffd437");
    oval(g, -.12, -.2, .13, .09, "#fff9ad"); g.restore();
  }
  function ears(g,sk,time) {
    for (const d of [-1,1]) {
      g.save();g.translate(d*.31,-.28);
      if (sk.id==="bunny") {
        g.rotate(d*.24+Math.sin(time/280)*.065);
        oval(g,0,-.14,.122,.268,sk.edge);
        oval(g,0,-.14,.1,.245,"#fff5fc");
        oval(g,0,-.12,.061,.19,"#ff89ac");
      } else if (sk.id==="bear" || sk.id==="panda") {
        oval(g,d*.033,-.018,.176,.172,sk.edge);
        oval(g,d*.033,-.022,.14,.137,sk.id==="bear"?"#ffc974":"#524d66");
        oval(g,d*.033,0,.099,.108,sk.id==="bear"?"#b56535":"#342e41");
      } else if (sk.id==="dragon") {
        g.rotate(d*.25);
        g.lineCap="round";
        for (const [w,c] of [[.124,"#b5651a"],[.09,"#ffd550"]]) {
          g.beginPath(); g.moveTo(0,.05);g.lineTo(0,-.27);
          g.moveTo(0,-.14);g.lineTo(d*.1,-.2);
          g.lineWidth=w;g.strokeStyle=c;g.stroke();
        }
      }
      g.restore();
    }
  }
  function hat(g,sk,player) {
    if (!sk.price) {
      flower(g,-.306,-.31,.146,player ? "#ffc2e2" : "#fffdea");
      return;
    }
    if (sk.id==="bunny") {
      for (const d of [-1,1]) oval(g,-.32+d*.086,-.308,.08,.09,"#e83559");
      oval(g,-.32,-.305,.062,.062,"#ffcf45");
    } else if (sk.id==="bear" || sk.id==="panda") {
      flower(g,-.34,-.28,.112,sk.id==="panda"?"#ff93a5":"#fff3bd");
    } else if (sk.id==="royal") {
      g.lineWidth=.026;g.lineJoin="round";g.strokeStyle="#b06118";g.fillStyle="#ffca30";
      g.beginPath();g.moveTo(-.19,-.33);g.lineTo(-.255,-.552);g.lineTo(-.11,-.477);
      g.lineTo(0,-.638);g.lineTo(.11,-.477);g.lineTo(.255,-.552);g.lineTo(.19,-.33);
      g.closePath();g.fill();g.stroke();
      for(const d of [-1,0,1]) oval(g,d*.25,d?-.554:-.634,.044,.044,"#ffe875");
      oval(g,0,-.433,.058,.073,"#fffce5");oval(g,0,-.433,.043,.056,"#ef3261");
    } else if (sk.id==="wizard") {
      g.save();g.rotate(-.24);
      g.beginPath();g.moveTo(-.235,-.373);g.quadraticCurveTo(-.14,-.773,.116,-.674);
      g.lineTo(.214,-.373);g.closePath();g.fillStyle="#473797";g.fill();
      oval(g,0,-.382,.342,.065,"#302468");oval(g,0,-.406,.32,.043,"#8762ea");
      oval(g,0,-.459,.196,.035,"#ffb936");
      star(g,.114,-.659,.118,"#ffe242");star(g,-.04,-.55,.058,"#fff6a1");
      g.restore();
    } else if (sk.id==="dragon") {
      for(const d of [-1,1]){
        oval(g,d*.39,-.248,.123,.066,"#16734d");
        oval(g,d*.405,-.251,.086,.036,"#a4ef4d");
      }
      oval(g,0,-.347,.068,.089,"#fff5a9");oval(g,0,-.353,.046,.066,"#ff6633");
    }
  }
  function star(g,x,y,r,color) {
    g.beginPath();
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5, size=i%2?r*.5:r;
      g.lineTo(x+Math.sin(a)*size,y-Math.cos(a)*size);
    }
    g.closePath();g.fillStyle=color;g.fill();
  }
  function head(g, x, y, size, sk, dx, dy, time, joy, tilt, player) {
    g.save(); g.translate(x, y); g.rotate(tilt || 0);
    const breath = Math.sin(time / 440) * .018;
    g.scale(size * (1 + joy * .07 - breath), size * (1 + breath - joy * .06));
    if(sk.price) ears(g,sk,time);
    const grad = g.createRadialGradient(-.17,-.27,.025,-.035,-.045,.54);
    grad.addColorStop(0, sk.hi||sk.light); grad.addColorStop(.26, sk.light);
    grad.addColorStop(.65,sk.mid); grad.addColorStop(1, sk.deep);
    oval(g, 0, 0, .48, .442, sk.edge);
    oval(g, 0, -.006, .454, .408, grad);
    oval(g, 0, .22, .32, .16, "rgba(255,253,180,.63)");
    oval(g, .11, -.342, .055, .034, sk.deep);
    oval(g, .224, -.298, .038, .025, sk.deep);
    oval(g, -.13, -.322, .118, .038, "rgba(255,255,255,.55)");
    g.translate(dx * .065, dy * .06);
    const blink = (time + 350 * (player || 0)) % 3380 < 108;
    for (let i = -1; i <= 1; i += 2) {
      const ex = i * .184;
      if (sk.id==="panda") oval(g,ex,-.02,.161,.184,"#383244");
      oval(g, i * .282, .126, .094, .065, "#ff9383");
      if (blink || joy > .55) {
        g.beginPath(); g.arc(ex, .006, .085, 3.38, 6.04);
        g.strokeStyle = sk.id==="panda" ? "#fff9da" : "#492b22"; g.lineWidth = .045; g.lineCap = "round"; g.stroke();
      } else {
        oval(g, ex, -.039, .119, .147, "#fffdf0");
        oval(g, ex + dx * .021, -.036 + dy * .025, .089, .117, "#42251f");
        oval(g, ex + dx * .021 + .024, -.084 + dy * .025, .038, .038, "white");
        oval(g, ex + dx * .021 - .03, .005 + dy * .025, .014, .014, "#ffe6b1");
      }
    }
    g.fillStyle = "#73282a"; g.beginPath(); g.moveTo(-.103, .098);
    g.quadraticCurveTo(0, .15 - joy * .08, .103, .098);
    g.bezierCurveTo(.08, .27 + joy * .08, -.08, .27 + joy * .08, -.103, .098); g.fill();
    oval(g, 0, .198 + joy * .035, .052, .026, "#ff8479");
    g.translate(-dx * .065, -dy * .06);
    hat(g,sk,player);
    g.restore();
  }

  // Slide the two ends along the previous grid path. Interior corners stay
  // anchored until the tail reaches them, even on consecutive 90 degree turns.
  function ribbon(g, pts, w, sk) {
    if (pts.length < 2) return;
    g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      if (!c) { g.lineTo(b.x, b.y); break; }
      const r = Math.min(.32, Math.hypot(a.x-b.x, a.y-b.y)/2, Math.hypot(c.x-b.x, c.y-b.y)/2);
      if (r > 0) g.arcTo(b.x, b.y, c.x, c.y, r);
      else g.lineTo(b.x, b.y);
    }
    g.lineWidth = w; g.strokeStyle = sk.edge; g.stroke();
    g.lineWidth = w * .91; g.strokeStyle = sk.deep; g.stroke();
    g.translate(0, -w * .065); g.lineWidth = w * .77; g.strokeStyle = sk.mid; g.stroke();
    g.translate(0, -w * .165); g.lineWidth = w * .2; g.strokeStyle = sk.light; g.stroke();
    g.restore();
  }
  function snake(g, s, sk, size, ox, oy, time, player, classic) {
    const f = Math.max(0, Math.min(1, (time - s.animAt) / s.animDur));
    const t = f * f * (3 - 2 * f);
    const now = s.cells, old = s.prev;
    function slide(i) {
      const a = old[Math.min(i, old.length - 1)], b = now[i];
      return { x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t };
    }
    const h = slide(0), pts = [h];
    if (s.falling) {
      for (let i=1; i<now.length; i++) pts.push(slide(i));
    } else if (now.length > 1) {
      for (let i=1; i<now.length; i++) pts.push(now[i]);
      if (old.length === now.length && t < 1) pts.push(slide(now.length-1));
    }
    const d = s.dir, last = s.prevDir || d;
    const dx = last.dx + (d.dx - last.dx)*t, dy = last.dy + (d.dy - last.dy)*t;
    const age = time - s.ateAt;
    const joy = age >= 0 && age < 390 ? Math.sin(age / 390 * Math.PI) : 0;
    const bump = time - s.bumpAt;
    g.save(); g.translate(ox + size/2, oy + size/2); g.scale(size, size);
    if (bump >= 0 && bump < 240) {
      const n = .10 * Math.sin(bump/240*Math.PI);
      g.translate(s.bump.dx*n, s.bump.dy*n);
    }
    if (s.homeAt != null) {
      const q = Math.min(1, Math.max(0, (time - s.homeAt) / 330));
      g.translate(h.x, h.y); g.scale(1-q,1-q); g.translate(-h.x,-h.y);
      if (q === 1) {g.restore(); return;}
    }
    if (now.length === 1) {
      // A coiled baby silhouette leaves its entire collision area inside one tile.
      g.save(); g.translate(h.x,h.y);
      if (dx<0) g.scale(-1,1);
      oval(g,-.06,.32,.42,.171,sk.edge);
      oval(g,-.06,.31,.395,.148,sk.deep);
      oval(g,-.065,.287,.373,.139,sk.mid);
      oval(g,.063,.31,.17,.134,"#fff3b4");
      g.lineCap="round";
      for(const stroke of [[.18,sk.edge],[.14,sk.mid]]) {
        g.strokeStyle=stroke[1];g.lineWidth=stroke[0];g.beginPath();
        g.moveTo(-.16,.35);g.quadraticCurveTo(-.45,.37,-.41,.145+.026*Math.cos(time/260));g.stroke();
      }
      oval(g,-.32,.27,.054,.036,sk.light);g.restore();
    } else ribbon(g, pts, .62, sk);
    if (now.length>1) {
      for (let i=1; i<now.length; i++) {
        const c=slide(i);
        oval(g,c.x-.03,c.y+.066,.085,.056,sk.deep);
      }
    }
    if (age>=0 && age<650 && now.length>1) {
      const u = (now.length-1)*age/650, i = Math.floor(u);
      const a = slide(i), b = slide(i+1);
      oval(g, a.x+(b.x-a.x)*(u-i), a.y+(b.y-a.y)*(u-i), .336,.336,sk.mid);
    }
    const newborn=now.length===1?1:old.length===1?1-t:0;
    const face = 1-.105*newborn;
    if(classic) {
      oval(g,h.x,h.y+.39,.46,.12,"#4a420d33");
      oval(g,h.x,h.y-.06*newborn,face*.55,face*.51,"#fffefa");
    }
    head(g,h.x+dx*.06*newborn,h.y-.078*newborn,face*(classic?1.08:1),sk,dx,dy,time,joy,dx*.07,player);
    g.restore();
  }
  return {head, snake, flower, ribbon, oval};
})();
