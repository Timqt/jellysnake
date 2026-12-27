/* Offline artwork. All coordinates below are in the game's 1024 × 576 space. */
const Worlds = (() => {
  const images = {};
  function load(name) {
    if (!images[name]) {
      const im = images[name] = new Image();
      im.src = "assets/worlds/" + name + ".webp";
    }
    return images[name];
  }
  load("items");
  function select(mode,scene=mode) {
    document.getElementById("wrap").dataset.world = mode;
    document.getElementById("stage").dataset.scene = scene;
    load(scene);
  }
  // Slightly asymmetric gutters in the 1254px atlas.
  const cells = {
    apple:[16,15,384,384], star:[432,14,386,386], bird:[837,15,410,410],
    storm:[10,421,407,407], key:[427,420,398,398], heart:[838,421,405,405],
    house:[4,825,414,414], coin:[426,825,386,414], cup:[823,825,430,414]
  };
  function item(g, name, x, y, size) {
    const im = images.items;
    if (!im.complete || !im.naturalWidth) return false;
    if (size > 0) g.drawImage(im, ...cells[name], x-size/2, y-size/2, size, size);
    return true;
  }
  function fade(g, y, height, ...colors) {
    const f = g.createLinearGradient(0,y,0,y+height);
    colors.forEach((c,i) => f.addColorStop(i/(colors.length-1), c));
    return f;
  }
  function box(g,x,y,w,h,r,color) {
    g.fillStyle=color; rr(g,x,y,w,h,r); g.fill();
  }
  function backdrop(g,name) {
    const im=load(name);
    if (im.complete && im.naturalWidth) g.drawImage(im,0,0,W,H);
    else {
      g.fillStyle = name==="night" ? "#534893" : name==="classic" ? "#a5da82" : "#95daff";
      g.fillRect(0,0,W,H);
    }
  }
  function sparkle(g,x,y,r,color) {
    g.save(); g.translate(x,y); g.fillStyle=color; g.beginPath();
    g.moveTo(0,-r);
    for(let i=0;i<4;i++) {
      g.quadraticCurveTo(r*.12,-r*.12,r,0); g.rotate(Math.PI/2);
    }
    g.fill(); g.restore();
  }
  function doorway(g,x,y,size,open,t) {
    if(!images.items.naturalWidth) return false;
    g.save();
    Jelly.oval(g,x,y+size*.4,size*.43,size*.12,"#63433642");
    if (open) {
      const r=size*(.88+.07*Math.sin(t*4));
      const aura=g.createRadialGradient(x,y,0,x,y,r);
      aura.addColorStop(0,"#fff");aura.addColorStop(.5,"#ffeb65");aura.addColorStop(1,"#ffec5400");
      Jelly.oval(g,x,y,r,r,aura);
    }
    item(g,"house",x,y,size);
    if (open) {
      box(g,x-size*.106,y+size*.085,size*.212,size*.32,size*.09,"#fff5a2");
      for(let j=0;j<3;j++) sparkle(g,x+Math.cos(t+j*2.1)*size*.52,y+Math.sin(t+j*2.1)*size*.52,size*.16,"white");
    } else {
      g.lineWidth=3;g.strokeStyle="#392d58";g.beginPath();g.arc(x,y+4,4,Math.PI,0);g.stroke();
      box(g,x-7,y+4,14,11,3,"#392d58");
      Jelly.oval(g,x,y+9,2,2.6,"#fff4af");
    }
    g.restore();return true;
  }
  function wall(variant) {
    const c=document.createElement("canvas");
    c.width=c.height=CELL*3;
    const g=c.getContext("2d"); g.scale(3,3);
    box(g,.25,.5,33.5,33,8,"#84432a");
    box(g,1,1,32,30,7,fade(g,1,29,"#fff2ac","#ed9856","#ad532e"));
    box(g,2,2,30,25,6,fade(g,2,25,"#ffe595","#efaa59"));
    g.lineWidth=1.8;g.lineCap="round";
    for(let j=0;j<3;j++){
      const y=7+j*7;
      g.beginPath();g.moveTo(5,y);g.bezierCurveTo(13,y-4,19,y+4,29,y-1);
      g.strokeStyle=j===0 ? "#fff4b8" : "#d078386b";g.stroke();
    }
    if(variant) {
      Jelly.oval(g,17,15,8,5,"#d88844"); Jelly.oval(g,17,14,6,4,"#f5b963"); Jelly.oval(g,17,14,3,2,"#c86b36");
    }
    return c;
  }
  function board() {
    const c=document.createElement("canvas"); c.width=W*2;c.height=H*2;
    const g=c.getContext("2d");g.scale(2,2);
    const w=CELL*COLS,h=CELL*ROWS;
    g.translate(OX,TOP);
    box(g,-16,-7,w+32,h+30,30,"#54321857");
    box(g,-15,-14,w+30,h+33,28,"#863f1e");
    box(g,-14,-14,w+28,h+29,26,fade(g,-14,h+29,"#fff9b9","#ffc46a","#e58435","#ffbf5d"));
    box(g,-7,-7,w+14,h+15,21,"#ffdf87");
    box(g,-6,-6,w+12,h+12,19,fade(g,-6,h+12,"#834c27","#ae7639"));
    box(g,-3,-2,w+6,h+5,15,"#a9c577");
    for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++) {
      const x=i*CELL,y=j*CELL;
      box(g,x,y,CELL,CELL,4,(i+j)%2 ? "#daefab" : "#f0f8c6");
      if ((i*19+j*7)%13===2) {
        Jelly.oval(g,x+8,y+10,2,2,"#b9d785");Jelly.oval(g,x+13,y+7,1.3,1.3,"#b9d785");
      }
    }
    for(const x of [-8,w+8])for(const y of [-9,h+9]){
      Jelly.oval(g,x,y+3,16,15,"#84441c6e");
      Jelly.flower(g,x,y,15);
    }
    return c;
  }
  function thorns(g,x,y) {
    g.save();g.translate(x,y);
    for (let i=0;i<3;i++) {
      const u=7+i*10, top=i===1 ? 3 : 9;
      g.beginPath();g.moveTo(u-6,27);g.lineTo(u-2,top+2);
      g.quadraticCurveTo(u,top-2,u+2,top+2);g.lineTo(u+6,27);
      g.fillStyle=fade(g,top,23,"#ffac89","#ff5b47","#b62756");g.fill();
      g.strokeStyle="#a13738";g.lineWidth=1.3;g.stroke();
      Jelly.oval(g,u-1,top+7,1,2.6,"#fff2c2");
    }
    box(g,1,23,32,8,4,fade(g,23,8,"#947098","#554573","#392953"));
    g.restore();
  }
  function bomb(g,x,y,lit,t) {
    g.save();g.translate(x,y);
    g.strokeStyle="#75412e";g.lineWidth=3;g.beginPath();
    g.moveTo(17,10);g.quadraticCurveTo(18,0,26,5);g.stroke();
    box(g,12,6,10,7,2,"#804524");box(g,13,6,8,3,1,"#ffb02d");
    const f=g.createRadialGradient(12,15,1,16,19,15);
    f.addColorStop(0,lit?"#ffcc56":"#a197ca");
    f.addColorStop(.6,lit?"#ff5637":"#524575");f.addColorStop(1,lit?"#aa2437":"#292346");
    Jelly.oval(g,17,21,12.5,12,f);Jelly.oval(g,12,14,3,1.6,"#fff5dc");
    for(const dx of [-4,4]) Jelly.oval(g,17+dx,22,1.7,2.6,"#fffbee");
    if(lit) sparkle(g,26,5,7+Math.sin(t/105)*2,"#ff7a15");
    sparkle(g,26,5,lit?5:3,lit?"#ffffb5":"#e89426");
    g.restore();
  }
  return {select,item,backdrop,doorway,board,wall,fade,box,sparkle,thorns,bomb};
})();
