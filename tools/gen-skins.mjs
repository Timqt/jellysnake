// 皮肤生成器：以薄荷（mint）14 件部件为模板，替换五色调色板生成新皮肤 SVG，
// 并把新条目追加进 assets/snake-assets.js 的素材映射。
// 用法：node tools/gen-skins.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const snakeDir = join(root, "app/src/main/assets/www/assets/svg/snake");
const loaderPath = join(root, "app/src/main/assets/www/assets/snake-assets.js");

// 模板调色板（mint 的五色：最浅高光 → 浅 → 主色 → 深 → 描边）
const MINT = { hi: "#D8FFEC", light: "#8CF6C5", mid: "#45DE9B", deep: "#16A96B", edge: "#074532" };

// 新皮肤：与薄荷同结构，换一套色相
const PALETTES = [
  { id: "cherry",    name: "樱桃",  hi: "#FFEDF4", light: "#FFC1D9", mid: "#F27BA5", deep: "#D14E80", edge: "#5C1030" },
  { id: "sunflower", name: "向日葵", hi: "#FFF8D9", light: "#FFE68A", mid: "#FFC94F", deep: "#EFA32B", edge: "#6B440A" },
  { id: "ocean",     name: "海盐",  hi: "#E8F7FF", light: "#A8DEFF", mid: "#5BBAF2", deep: "#2E8BC9", edge: "#0D3A5C" },
  { id: "sunset",    name: "落日",  hi: "#FFF0E2", light: "#FFC9A0", mid: "#FF9E64", deep: "#E8723C", edge: "#6E2A10" },
];

const PARTS = [
  "head-right", "head-down", "head-left", "head-up",
  "body-h", "body-v",
  "corner-lb", "corner-tl", "corner-tr", "corner-br",
  "tail-right", "tail-down", "tail-left", "tail-up",
];

function recolor(svg, pal) {
  let out = svg;
  for (const key of ["hi", "light", "mid", "deep", "edge"]) {
    out = out.replace(new RegExp(MINT[key], "gi"), pal[key]);
  }
  out = out.split("snk-mint-").join(`snk-${pal.id}-`);
  out = out.split("薄荷").join(pal.name);
  return out;
}

let svgCount = 0;
for (const pal of PALETTES) {
  for (const part of PARTS) {
    const src = readFileSync(join(snakeDir, `mint-${part}.svg`), "utf8");
    writeFileSync(join(snakeDir, `${pal.id}-${part}.svg`), recolor(src, pal));
    svgCount++;
  }
}

let added = 0;
let loader = readFileSync(loaderPath, "utf8");
const anchor = `    "violet-tail-up": "svg/snake/violet-tail-up.svg",`;
if (!loader.includes(anchor)) throw new Error("snake-assets.js 里找不到 violet-tail-up 锚点");
for (const pal of PALETTES) {
  for (const part of PARTS) {
    if (loader.includes(`"${pal.id}-${part}"`)) continue;
    loader = loader.replace(
      anchor,
      `${anchor}\n    "${pal.id}-${part}": "svg/snake/${pal.id}-${part}.svg",`
    );
    added++;
  }
}
writeFileSync(loaderPath, loader);
console.log(`生成 ${svgCount} 个 SVG，追加 ${added} 条素材映射`);
