(function () {
  "use strict";
  /* 果冻蛇皮肤注册表：五色结构与 SVG 素材一一对应
     hi=最浅高光 light=浅 mid=主色 deep=深 edge=描边 */
  var list = [
    { id: "mint",      name: "薄荷",   hi: "#D8FFEC", light: "#8CF6C5", mid: "#45DE9B", deep: "#16A96B", edge: "#074532" },
    { id: "cherry",    name: "樱桃",   hi: "#FFEDF4", light: "#FFC1D9", mid: "#F27BA5", deep: "#D14E80", edge: "#5C1030" },
    { id: "sunflower", name: "向日葵", hi: "#FFF8D9", light: "#FFE68A", mid: "#FFC94F", deep: "#EFA32B", edge: "#6B440A" },
    { id: "ocean",     name: "海盐",   hi: "#E8F7FF", light: "#A8DEFF", mid: "#5BBAF2", deep: "#2E8BC9", edge: "#0D3A5C" },
    { id: "sunset",    name: "落日",   hi: "#FFF0E2", light: "#FFC9A0", mid: "#FF9E64", deep: "#E8723C", edge: "#6E2A10" },
    { id: "violet",    name: "紫罗兰", hi: "#F1DFFF", light: "#D6B1FF", mid: "#AE7AF2", deep: "#7642CD", edge: "#321B5B" }
  ];
  // The original six colours stay free. Costumes use the same palette and moving portrait.
  const costumes = [
    {id:"bunny", name:"桃桃兔", price:10, hi:"#fff2f7",light:"#ffe7fa",mid:"#ff9ec5",deep:"#ed599a",edge:"#91315c"},
    {id:"bear", name:"蜂蜜熊", price:20, hi:"#fff8dc",light:"#ffde97",mid:"#eda353",deep:"#c47731",edge:"#753813"},
    {id:"panda",name:"小熊猫", price:30, hi:"#ffffff",light:"#ffffff",mid:"#fff6de",deep:"#9ba3b2",edge:"#343345"},
    {id:"royal",name:"糖果王子",price:40, hi:"#ecfeff",light:"#a1f9ff",mid:"#39c9ed",deep:"#1685cf",edge:"#13497c"},
    {id:"wizard",name:"星星魔法师",price:50, hi:"#f8f3ff",light:"#e6cdff",mid:"#c090ff",deep:"#8058e0",edge:"#45317e"},
    {id:"dragon",name:"小青龙",price:60, hi:"#f4ffdd",light:"#d1ff91",mid:"#8bd951",deep:"#3d9c4b",edge:"#166448"}
  ];
  list.push(...costumes);
  var byId = {};
  for (var i = 0; i < list.length; i++) byId[list[i].id] = list[i];
  function get(id) { return (Object.prototype.hasOwnProperty.call(byId, id) && byId[id]) ? byId[id] : byId.mint; }
  /* 双人模式：伙伴固定用另一套配色 */
  function partnerOf(id) { return ["violet","wizard"].includes(get(id).id) ? "mint" : "violet"; }
  function hexRgb(hex) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) {
    var c = hexRgb(hex);
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  }
  window.JELLY_SNAKE_SKINS = { list: list, byId: byId, get: get, partnerOf: partnerOf, rgba: rgba };
})();
