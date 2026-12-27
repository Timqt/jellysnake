/* Costs are paid from the same local save as classic level progress. */
const Wardrobe = (() => {
  "use strict";
  const el = id => document.getElementById(id);
  const mirror = el("skinMirror").getContext("2d");
  const grid = el("skinGrid"), dialog = el("buyOverlay");
  let selected, pending, lastPaint=0, happyAt=-1000;

  function portrait(canvas,sk) {
    const g=canvas.getContext("2d"), n=canvas.width;
    g.clearRect(0,0,n,n);
    Jelly.head(g,n/2,n*.61,n*.84,sk,0,0,450,0,0);
  }
  function syncPortraits() {
    for (const badge of document.querySelectorAll(".result .cast,#arcLevel .cast")) {
      const custom=save.skin!=="mint";
      badge.classList.toggle("dressed",custom);
      if (!custom) {badge.textContent="";continue;}
      if (badge.firstChild && badge.dataset.skin===save.skin) continue;
      const cv=document.createElement("canvas");
      cv.width=cv.height=390;
      portrait(cv,registry.get(save.skin));
      badge.textContent="";
      badge.appendChild(cv);
      badge.dataset.skin=save.skin;
    }
  }
  function frame(time) {
    if (!selected || pending || time-lastPaint<33) return;
    lastPaint=time;
    const g=mirror, sk=selected;
    g.setTransform(2,0,0,2,0,0);
    g.clearRect(0,0,352,318);
    const t=time/1000, sway=Math.sin(t*1.8), jump=Math.max(0,1-(time-happyAt)/720);
    const joy=Math.sin(Math.PI*jump);
    Jelly.oval(g,176,270,148,37,"#83432742");
    Jelly.oval(g,176,261,146,39,"#c78345");
    Jelly.oval(g,176,253,146,40,Worlds.fade(g,214,79,"#fffbe0","#ffc565"));
    Jelly.oval(g,176,246,137,37,"#fffbe6");
    Jelly.oval(g,176,246,125,30,sk.light);
    Jelly.oval(g,176,246,101,23,"#49233135");
    g.save();
    g.translate(0,-joy*19);
    // Coil, curled tail and face use the same colour stops as the moving player.
    const bob=sway*3;
    Jelly.oval(g,176,222,96,39,sk.edge);
    Jelly.oval(g,176,220,91,36,Worlds.fade(g,184,72,sk.light,sk.mid,sk.deep));
    Jelly.oval(g,209,220,47,33,"#ffefab");
    const tail=[{x:147,y:233},{x:102,y:227},{x:69,y:208+bob},{x:57,y:184+bob*3}];
    Jelly.ribbon(g,tail,35,sk);
    for(const p of tail.slice(1,3)) Jelly.oval(g,p.x,p.y,7,5,sk.deep);
    Jelly.head(g,189+4*sway,147+bob,172,sk,.18,0,time,joy,.04*sway);
    g.restore();
    for(let j=0;j<5;j++){
      const x=[46,98,298,272,318][j], y=[119,56,85,219,165][j];
      Worlds.sparkle(g,x,y,7+4*Math.sin(t*3+j)+joy*7,j%2?"#fffef7":"#ffd343");
    }
  }
  function refresh() {
    const fancy=!!selected.price, owned=owns(selected), gap=(selected.price||0)-save.coins;
    el("baseSkins").setAttribute("aria-pressed",String(!fancy));
    el("fancySkins").setAttribute("aria-pressed",String(fancy));
    grid.textContent="";
    for (const sk of registry.list.filter(s=>!!s.price===fancy)) {
      const b=document.createElement("button");
      b.type="button";
      b.className="skin-opt";
      b.dataset.skin=sk.id;
      b.setAttribute("aria-pressed",String(sk===selected));
      const cv=document.createElement("canvas");
      cv.width=cv.height=186;
      portrait(cv,sk);
      const name=document.createElement("span");
      name.textContent=sk.name;
      const tag=document.createElement("small");
      if (sk.id===save.skin) {
        tag.textContent="✓ 穿着呢";
        b.classList.add("wearing");
      } else if (owns(sk)) tag.textContent="点我换上";
      else {
        tag.innerHTML='<i class="toy coin"></i>'+sk.price;
        b.classList.add("locked");
      }
      b.append(cv,name,tag);
      b.onclick=()=>{
        if(pending) return;
        selected=sk;
        if(owns(sk) && sk.id!==save.skin) wear(sk);
        else refresh();
      };
      grid.appendChild(b);
    }
    el("skinName").textContent=selected.name;
    const action=el("skinAction");
    action.disabled=!owned && gap>0;
    action.classList.toggle("locked",!owned);
    if (owned) action.textContent=selected.id===save.skin ? "穿好啦，返回" : "换上它";
    else if (gap>0) action.innerHTML='还差 <i class="toy coin"></i>'+gap;
    else action.innerHTML='<i class="toy coin"></i>'+selected.price+"　解锁";
    el("skinHint").textContent=fancy ? "过关赚金币，解锁后随时换" : "点小蛇换颜色，所有玩法都能穿";
    lastPaint=-1000;
    frame(performance.now());
  }
  function switchPage(fancy) {
    if(pending) return;
    const choices=registry.list.filter(sk=>!!sk.price===fancy);
    selected=choices.find(sk=>sk.id===save.skin) || choices.find(sk=>!owns(sk)) || choices[0];
    refresh();
  }
  function open() {
    pending=null;
    dialog.classList.add("hidden");
    happyAt=-1000;
    switchPage(!!registry.get(save.skin).price);
  }
  function cancel() {
    pending=null;
    dialog.classList.add("hidden");
    el("skinAction").focus();
  }
  function back() {
    if(pending) cancel();
    else showScreen(skinReturn);
  }
  function wear(sk,buy=false) {
    if(screen!=="skin" || sk!==selected) return;
    if (buy) {
      if(!sk.price || owns(sk) || save.coins<sk.price) return;
    } else if (!owns(sk)) return;
    // Save balance, ownership and selection together. Roll back on storage failure.
    const previous=save;
    save={...save,skin:sk.id};
    if (buy) {
      save.coins-=sk.price;
      save.owned=save.owned.concat(sk.id);
    }
    if (!persist()) {
      save=previous;
      refresh();
      toast("没能保存，请检查存储空间");
      return;
    }
    happyAt=performance.now();
    refreshWallet();
    refresh();
    sfx.key();
    toast((buy?"已解锁并换上":"已换上")+"「"+sk.name+"」");
  }
  el("skinAction").onclick=()=>{
    if(pending || screen!=="skin") return;
    if(selected.id===save.skin) return back();
    if(owns(selected)) return wear(selected);
    if(save.coins<selected.price) return;
    el("toast").style.opacity=0;
    pending=selected;
    portrait(el("buyFace"),pending);
    el("buyQuestion").textContent="解锁「"+pending.name+"」吗？";
    el("buyCost").textContent="用 "+pending.price+" 枚，还剩 "+(save.coins-pending.price)+" 枚";
    dialog.classList.remove("hidden");
    el("buyCancel").focus();
  };
  el("buyConfirm").onclick=()=>{
    if(!pending) return;
    const sk=pending;
    cancel();
    wear(sk,true);
  };
  dialog.addEventListener("keydown",e=>{
    if(e.key==="Tab") {
      e.preventDefault();
      (e.target===el("buyCancel")?el("buyConfirm"):el("buyCancel")).focus();
    }
  });
  el("buyCancel").onclick=cancel;
  el("baseSkins").onclick=()=>switchPage(false);
  el("fancySkins").onclick=()=>switchPage(true);
  el("btnSkinBack").onclick=back;
  el("btnSkin").onclick=()=>showScreen("skin");
  el("welcomeCoins").onclick=el("homeCoins").onclick=()=>{
    showScreen("skin");
    switchPage(true);
  };
  return {open,back,frame,syncPortraits};
})();
