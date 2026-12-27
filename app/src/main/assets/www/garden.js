/* Orchard mode. Keep its board, progress and undo history independent of challenge saves. */
window.Garden = (function () {
  "use strict";
  const el = id => document.getElementById(id);
  const shell = el("gardenShell"), modal = el("gardenModal"), pad = el("gardenPad");
  const petals=["#ff9cbd","#8bdcfc","#d4a6fe","#ffaf75","#92e5b7","#ff8390","#8cb6fd","#f789df","#ffe977"];
  function blossom(canvas,n) {
    const g=canvas.getContext("2d");g.clearRect(0,0,92,92);
    Jelly.flower(g,46,46,41,petals[n]);
  }
  const key = "jelly_orchard_v1", stepMs = 245;
  const maps = [
    [".......",".......",".Sa.E..",".......","......."],
    [".......","...a.E.",".S.a...",".......","......."],
    [".......","..a..E.",".S.#...","...#a..","......."],
    ["..a...E","..#.#..","S.#.a..","..#.#..","......."],
    ["..a....",".###.a.",".S...#.","..##.#.","..a..E."],
    ["E..#..a","...#.#.",".#a..#.","...#...","a..#.S."],
    [".a...a.",".#.#...","...#..E",".#...#.",".S.#.a."],
    [".a.#..E","...#.a.",".#...#.","a..#...","..S#.a."],
    ["..a.a..",".#...#.","a..E..a",".#...#.","...S..."]
  ];
  const X=65, Y=103, C=84, directions=Object.keys(DIRS);
  const orchard = new Image();
  orchard.src="assets/garden/orchard.webp";
  let cleared=0, current=0, board, snake, left, total, history=[], clock=0;
  let reward=0;
  let panel="", finish=-1, lastAction=0, bite=null, hint="", gesture=null, queue="", autoBack=false;
  let spark=null, gateAt=-1000, nextHint=0;
  try {cleared = Math.max(0, Math.min(maps.length, parseInt(localStorage.getItem(key),10) || 0));} catch (_) {}
  function visible(id, on) { el(id).classList.toggle("hidden", !on); }
  function syncSound() {
    el("gardenSound").firstChild.src="assets/svg/ui/ic-sound-"+(save.muted?"off":"on")+".svg";
    el("gardenSound").setAttribute("aria-label",save.muted?"打开声音":"关闭声音");
  }
  function screenChanged(name) {
    panel=""; gesture=null; queue="";
    visible("gardenModal",false);
    visible("gardenShell",name==="welcome"||name==="garden");
    visible("welcome",name==="welcome");
    visible("gardenControls",name==="garden");
    if (name==="welcome") {
      blossom(el("albumFlower"),Math.max(0,cleared-1));
      el("gardenAlbum").querySelector("span").textContent="选关 "+cleared+"/"+maps.length;
    }
    syncSound();
  }
  function start(n) {
    current=n; board=maps[n].join("").split("");
    const a=board.indexOf("S"); board[a]=".";
    snake=makeSnake(a%7,Math.floor(a/7));
    left=total=board.filter(c=>c==="a").length;
    routeCache.clear();
    let bit=1;
    fruitBits=board.map(c=>{if(c!=="a")return 0; const v=bit;bit*=2;return v;});
    history=[]; clock=0; lastAction=0; finish=-1; bite=null; spark=null; gateAt=-1000;
    autoBack=false; hint=""; nextHint=0;
    showScreen("garden"); refresh(); render();
  }
  function cellAt(x,y) {return x<0||x>=7||y<0||y>=5 ? -1 : y*7+x;}
  function neighbor(h,dir) {
    const d=DIRS[dir]; return cellAt(h%7+d.dx,Math.floor(h/7)+d.dy);
  }
  function legal(to,body,remaining) {
    return to>=0 && board[to]!=="#" && (board[to]!=="E" || remaining===0) && body.indexOf(to)<0;
  }
  function ids() {return snake.cells.map(c=>c.y*7+c.x);}
  // A near apple can lead into a corner. Track both remaining fruit and body
  // positions until the exit is reachable; reuse the rest of that path on each step.
  let routeCache = new Map(), fruitBits = [];
  function route(target) {
    const head=ids();
    let mask=0;
    for(let i=0;i<board.length;i++) if(board[i]==="a") mask|=fruitBits[i];
    function code(body,m) {
      let k=m;
      for(let i=0;i<body.length;i++) k=k*36+body[i]+1;
      return k;
    }
    const startKey=code(head,mask);
    if(target==null && routeCache.has(startKey)) return routeCache.get(startKey);
    const states=[{body:head,mask:mask,key:startKey,parent:-1}], seen=new Set([startKey]);
    for(let i=0;i<states.length;i++) {
      const cur=states[i];
      for(const d of directions) {
        const to=neighbor(cur.body[0],d);
        if(!legal(to,cur.body,cur.mask)) continue;
        if(board[to]==="E" || to===target) {
          let choice=d, k=i;
          while(k>=0) {
            const prev=states[k];
            if(target==null) routeCache.set(prev.key,choice);
            if(prev.parent<0) break;
            choice=prev.direction; k=prev.parent;
          }
          return choice;
        }
        const grow=cur.mask & fruitBits[to];
        const body=[to].concat(grow?cur.body:cur.body.slice(0,-1));
        const next=cur.mask & ~fruitBits[to], id=code(body,next);
        if(!seen.has(id)) {
          seen.add(id);
          states.push({body,mask:next,key:id,parent:i,direction:d});
        }
      }
    }
    return "";
  }
  function refresh() {
    hint=finish<0?route():"";
    autoBack=finish<0&&!hint&&history.length>0;
    el("gardenUndo").disabled=!history.length||finish>=0;
    for (const b of pad.querySelectorAll("[data-go]")) b.classList.remove("hint");
    nextHint=clock+(history.length?1450:450);
  }
  function undo() {
    if (screen!=="garden"||finish>=0 || !history.length || panel) return;
    const s=history.pop();
    board=s.board; snake=makeSnake(s.cells[0].x,s.cells[0].y);
    snake.cells=s.cells; snake.prev=s.cells.map(copyCell); snake.dir=s.dir;
    left=s.left; bite=null; spark=null; queue=""; lastAction=clock;
    beep(380,.13,"sine",.064); refresh();
  }
  function bump(d) {
    snake.bumpAt=clock;snake.bump=d;queue="";nextHint=clock;
    beep(285,.12,"sine",.068);
  }
  function move(dir) {
    if (screen!=="garden" || panel || finish>=0 || !DIRS[dir]) return;
    if (autoBack) return;
    if (clock-snake.animAt<stepMs) {queue=dir;return;}
    const body=ids(), to=neighbor(body[0],dir), d=DIRS[dir];
    if (!legal(to,body,left)) {bump(d);return;}
    history.push({cells:snake.cells.map(copyCell),dir:snake.dir,board:board.slice(),left});
    if (history.length>120) history.shift();
    snake.prev=snake.cells.map(copyCell); snake.prevDir=snake.dir; snake.dir=d;
    snake.animAt=lastAction=clock; snake.animDur=stepMs; snake.bumpAt=-1000;
    snake.cells.unshift({x:to%7,y:Math.floor(to/7)});
    if (board[to]==="a") {
      board[to]=".";left--;bite={to,at:clock};
    } else snake.cells.pop();
    if (board[to]==="E") {
      finish=clock;snake.homeAt=clock+stepMs;queue="";
      cleared=Math.max(cleared,current+1);
      reward=awardCoins(10);
      try {localStorage.setItem(key,String(cleared));} catch (_) {}
    } else if (!bite) beep(330,.075,"sine",.047);
    refresh();
  }
  function action(id,label,icon,fn,primary) {
    const b=document.createElement("button"); b.id=id;
    b.setAttribute("aria-label",label);
    b.className=primary?"goGarden":"roundBtn";
    if (primary) b.innerHTML='<i class="playMark"></i>'+label;
    else b.innerHTML='<img alt="" src="assets/svg/ui/ic-'+icon+'.svg">';
    b.onclick=fn; el("gardenActions").appendChild(b);
  }
  function closePanel() {panel="";visible("gardenModal",false);}
  function home() {showScreen("welcome");}
  function popup(kind) {
    if (panel || (kind==="pause" && finish>=0)) return;
    panel=kind;queue="";gesture=null;
    visible("gardenModal",true);
    const levels=el("gardenLevels"), done=kind==="done", last=current===maps.length-1;
    levels.innerHTML="";el("gardenActions").innerHTML="";
    visible("gardenReward",done);
    if (done) el("gardenReward").querySelector("strong").textContent="+"+reward;
    visible("gardenLevels",kind==="levels");visible("gardenAward",done);
    if (kind==="levels") {
      el("gardenMessage").textContent="我的小花园";
      maps.forEach((_,n)=>{
        const b=document.createElement("button");b.disabled=n>cleared;
        b.className=n<cleared?"cleared":"";
        b.innerHTML=b.disabled?'<img src="assets/svg/ui/ic-lock.svg" alt="未开启">':String(n+1)+(n<cleared?'<canvas width="92" height="92" aria-label="已过关"></canvas>':"");
        if (n<cleared) blossom(b.lastChild,n);
        b.onclick=()=>start(n);levels.appendChild(b);
      });
      action("gardenClose","返回花园","home",closePanel,true);
      return;
    }
    el("gardenMessage").textContent=done?(last?"花园开满花啦！":"小蛇到家啦！"):"休息一下";
    if (done) {
      const g=el("gardenAward").getContext("2d");
      g.clearRect(0,0,300,220);
      Jelly.head(g,150,127,163,JELLY_SNAKE_SKINS.get(save.skin),0,0,500,.8,0);
      Jelly.flower(g,258,60,36,petals[current]);Jelly.flower(g,40,145,28,petals[current]);
    }
    action("gardenHome","回花园","home",home);
    action("gardenRetry","再玩一次","restart",()=>start(current));
    if (done) action("gardenNext",last?"看花园":"下一关","play",()=>{
      if (last) {home();popup("levels");} else start(current+1);
    },true);
    else action("gardenResume","继续","play",closePanel,true);
  }
  function back() {
    if (panel==="levels" || panel==="pause") closePanel();
    else if (panel==="done" || (screen==="garden"&&finish>=0)) home();
    else if (screen==="garden") popup("pause");
    else return "";
    return "handled";
  }
  function fruit(x,y,scale) {
    const size=C*.99*scale;
    if (!blit(ctx,"apple",x-size/2,y-size/2,size,size)) Jelly.oval(ctx,x,y,25*scale,24*scale,"#fa5245");
  }
  function box(x,y,w,h,r,fill) {rr(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();}
  function gate(x,y,open) {
    const g=ctx;
    g.save();g.translate(x,y);
    if (open) {
      const grow=Math.min(1,(clock-gateAt)/300);
      g.scale(1+Math.sin(grow*Math.PI)*.12,1+Math.sin(grow*Math.PI)*.12);
      Jelly.oval(g,0,0,40,40,"rgba(255,206,38,.5)");
    }
    const wall=g.createLinearGradient(0,-18,0,32);
    wall.addColorStop(0,"#ffbe64");wall.addColorStop(.5,"#ffedb1");wall.addColorStop(1,"#ffca78");
    box(-29,-15,58,50,10,"#9a5324");box(-26,-15,52,46,8,wall);
    box(12,-32,11,20,4,"#b85a2d");box(10,-33,15,6,3,"#ff9659");
    g.lineJoin="round";g.lineCap="round";
    for(const edge of [[10,"#923a26"],[7,open?"#ffac22":"#f45337"]]) {
      g.lineWidth=edge[0];g.strokeStyle=edge[1];g.fillStyle=edge[1];
      g.beginPath();g.moveTo(-32,-8);g.lineTo(0,-34);g.lineTo(32,-8);g.closePath();g.fill();g.stroke();
    }
    g.strokeStyle="#ffb481";g.lineWidth=3;g.beginPath();g.moveTo(-26,-13);g.lineTo(0,-34);g.lineTo(22,-16);g.stroke();
    box(-16,-4,32,38,13,"#a55d28");box(-13,-1,26,33,12,open?"#fffef3":"#703c25");
    if (open) {
      const aura=g.createRadialGradient(0,14,5,0,14,33);
      aura.addColorStop(0,"#fffef2"); aura.addColorStop(1,"rgba(255,236,68,0)");
      Jelly.oval(g,0,14,33,33,aura);
    }
    for(const side of [-1,1]) {
      Jelly.oval(g,side*24,29,11,8,"#568c2c");
      Jelly.oval(g,side*24,26,10,6,"#8dcc46");
      Jelly.flower(g,side*25,25,5,"#fff4d9");
    }
    if (open) {
      Jelly.flower(g,0,-15,11);
      for(let j=0;j<4;j++){
        const a=clock/580+j*Math.PI/2;
        Jelly.oval(g,35*Math.cos(a),34*Math.sin(a),4,4,"#fffcda");
      }
    } else fruit(0,13,.36);
    g.restore();
  }
  function hedge(x,y) {
    const g=ctx;
    box(x-37,y-29,74,66,20,"#376635");box(x-37,y-35,74,65,20,"#73ab39");
    box(x-34,y-32,68,50,17,"#94c747");
    for(let j=-1;j<=1;j++) {
      Jelly.oval(g,x+j*20,y-5+10*(j%2),11,9,"#75b137");
      Jelly.oval(g,x+j*20-2,y-10+10*(j%2),8,4,"#bdda65");
    }
    Jelly.flower(g,x+13,y+12,8);
  }
  function render() {
    const g=ctx, sk=JELLY_SNAKE_SKINS.get(save.skin);
    g.save();
    if (orchard.naturalWidth) g.drawImage(orchard,0,0,W,H);
    else box(0,0,W,H,0,"#d1f4d5");
    g.shadowColor="rgba(81,57,12,.25)";g.shadowBlur=20;g.shadowOffsetY=9;
    box(X-18,Y-16,7*C+36,5*C+38,36,"#ae632c");
    g.shadowColor="transparent";
    box(X-18,Y-20,7*C+36,5*C+35,34,"#ffbd61");
    box(X-13,Y-14,7*C+26,5*C+24,29,"#fff6d8");
    g.save(); rr(g,X,Y,7*C,5*C,19);g.clip();
    for (let j=0;j<35;j++) {
      const x=X+(j%7)*C,y=Y+Math.floor(j/7)*C;
      g.fillStyle=j%2?"#e4f3cd":"#fffcee";g.fillRect(x,y,C+1,C+1);
    }
    g.restore();
    const showHint=clock>=nextHint && !!hint && finish<0;
    const target=showHint?neighbor(ids()[0],hint):-1;
    for (let j=0;j<35;j++) {
      const x=X+(j%7+.5)*C,y=Y+(Math.floor(j/7)+.5)*C;
      if (j===target) {
        box(x-39,y-39,78,78,18,"#ffe385");
        if(board[j]===".") {
          const d=DIRS[hint];g.save();g.translate(x,y);g.rotate(Math.atan2(d.dy,d.dx));
          g.lineWidth=9;g.lineCap="round";g.lineJoin="round";g.strokeStyle="#e59023";
          g.beginPath();g.moveTo(-5,-14);g.lineTo(9,0);g.lineTo(-5,14);g.stroke();g.restore();
        }
      }
      if (board[j]==="#") hedge(x,y);
      if (board[j]==="E") gate(x,y,!left&&!bite);
      if (board[j]==="a") fruit(x,y+Math.sin(clock/340+j)*3,1);
      if (bite&&j===bite.to) fruit(x,y,Math.min(1,Math.max(.01,(180-clock+bite.at)/92)));
    }
    Jelly.snake(g,snake,sk,C,X,Y,clock,0);
    if (spark) {
      const a=(clock-spark.at)/600;
      if (a>=1) spark=null;
      else for (let j=0;j<7;j++) {
        const theta=j*6.28/7;
        Jelly.flower(g,spark.x+Math.cos(theta)*(36+a*51),spark.y+Math.sin(theta)*(36+a*51)-a*21,10*(1-a),j%2?"#ffe043":"#ffb8cf");
      }
    }
    box(53,13,218,57,28,"#fffbee");Jelly.flower(g,87,41,21,petals[current]);
    g.font="bold 28px sans-serif";g.textAlign="center";g.textBaseline="middle";g.fillStyle="#60502f";
    g.fillText("第 "+(current+1)+" 关",172,42);
    const w=total*52+29;box(X+7*C-w,13,w,57,29,"#fffbee");
    for (let i=0;i<total;i++) {
      const x=X+7*C-w+40+i*52;
      if(i<total-left-(bite?1:0)) Jelly.flower(g,x,41,19,petals[current]); else fruit(x,40,.52);
    }
    if (finish>=0 && clock-finish>stepMs) {
      const t=(clock-finish-stepMs)/950;
      for(let i=0;i<35;i++) Jelly.flower(g,40+(i*107)%935,((t*730+i*53)%760)-110,8+i%9,["#ffe485","#ff9eb4","#fffef7"][i%3]);
    }
    g.restore();
  }
  function frame(dt) {
    if (panel) return;
    clock+=dt;
    if (bite && clock-bite.at>=177) {
      spark={x:X+(bite.to%7+.5)*C,y:Y+(Math.floor(bite.to/7)+.5)*C,at:clock};
      bite=null; snake.ateAt=clock; sfx.eat(); if(!left) gateAt=clock;
    }
    if (finish>=0) {
      if (clock-finish>=stepMs && clock-dt-finish<stepMs) sfx.win();
      if (clock-finish>1210) popup("done");
    } else if (autoBack && clock-lastAction>490) undo();
    else if (queue && clock-lastAction>=stepMs) {const d=queue;queue="";move(d);}
    if(hint&&nextHint>=0&&clock>=nextHint) {
      pad.querySelector('[data-go="'+hint+'"]').classList.add("hint"); nextHint=-1;
    }
    render();
  }

  el("gardenPlay").onclick=()=>start(cleared%maps.length);
  el("gardenAlbum").onclick=()=>popup("levels");
  el("gardenPause").onclick=()=>popup("pause");
  el("gardenMore").onclick=()=>showScreen("home");
  el("gardenWardrobe").onclick=()=>showScreen("skin");
  el("gardenUndo").onclick=undo;
  el("moreBack").onclick=home;
  el("gardenSound").onclick=()=>{save.muted=!save.muted; persist(); syncSound(); beep(660,.1,"sine",.07);};
  for (const b of pad.querySelectorAll("[data-go]")) b.onclick=()=>move(b.dataset.go);
  onDown(cv,e=>{
    if(screen!=="garden"||panel||gesture) return;
    gesture=pointOf(e);
    if (e.pointerId!=null && cv.setPointerCapture) try {cv.setPointerCapture(e.pointerId);} catch (_) {}
  });
  onUp(cv,e=>{
    if (!gesture) return;
    const p=pointOf(e,gesture.pid);
    if(p.pid!==gesture.pid) return;
    const from=gesture;gesture=null;
    if(e.type.indexOf("cancel")!==-1||screen!=="garden"||panel) return;
    const dx=p.x-from.x,dy=p.y-from.y;
    if (Math.max(Math.abs(dx),Math.abs(dy))>=Math.max(14,curScale*24)) {
      move(Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up"));return;
    }
    const r=cv.getBoundingClientRect();
    const to=cellAt(Math.floor(((p.x-r.left)/curScale-X)/C), Math.floor(((p.y-r.top)/curScale-Y)/C));
    if (to<0) return;
    const h=ids()[0], adjacent=directions.find(d=>neighbor(h,d)===to);
    if (adjacent) move(adjacent);
    else if (board[to]==="a" || board[to]==="E") move(route(to)||hint);
    else nextHint=0;
  });
  window.addEventListener("keydown",e=>{
    if (e.defaultPrevented||e.repeat||e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT") return;
    if(e.key==="Escape"&&screen!=="game") {backOrReturn();return;}
    if (screen!=="garden"||panel) return;
    const d={ArrowRight:"right",ArrowLeft:"left",ArrowUp:"up",ArrowDown:"down",w:"up",s:"down",a:"left",d:"right"}[e.key];
    if (d) {e.preventDefault();move(d);}
    if (e.key==="Backspace"||e.key==="z") {e.preventDefault();undo();}
    if (e.key==="p") popup("pause");
  });
  function backOrReturn() {if(screen!=="editor") window.onBackKey();}
  function pause() {if(screen==="garden" && !panel && finish<0) popup("pause");}
  window.addEventListener("resize",()=>{if(screen==="garden") render();});

  screenChanged("welcome");
  return {screenChanged,frame,back,pause};
})();
