(function () {
  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/[^/]*$/, "") : "";
  const assets = {
    "mint-head-right": "svg/snake/mint-head-right.svg",
    "mint-head-down": "svg/snake/mint-head-down.svg",
    "mint-head-left": "svg/snake/mint-head-left.svg",
    "mint-head-up": "svg/snake/mint-head-up.svg",
    "mint-body-h": "svg/snake/mint-body-h.svg",
    "mint-body-v": "svg/snake/mint-body-v.svg",
    "mint-corner-lb": "svg/snake/mint-corner-lb.svg",
    "mint-corner-tl": "svg/snake/mint-corner-tl.svg",
    "mint-corner-tr": "svg/snake/mint-corner-tr.svg",
    "mint-corner-br": "svg/snake/mint-corner-br.svg",
    "mint-tail-right": "svg/snake/mint-tail-right.svg",
    "mint-tail-down": "svg/snake/mint-tail-down.svg",
    "mint-tail-left": "svg/snake/mint-tail-left.svg",
    "mint-tail-up": "svg/snake/mint-tail-up.svg",
    "violet-head-right": "svg/snake/violet-head-right.svg",
    "violet-head-down": "svg/snake/violet-head-down.svg",
    "violet-head-left": "svg/snake/violet-head-left.svg",
    "violet-head-up": "svg/snake/violet-head-up.svg",
    "violet-body-h": "svg/snake/violet-body-h.svg",
    "violet-body-v": "svg/snake/violet-body-v.svg",
    "violet-corner-lb": "svg/snake/violet-corner-lb.svg",
    "violet-corner-tl": "svg/snake/violet-corner-tl.svg",
    "violet-corner-tr": "svg/snake/violet-corner-tr.svg",
    "violet-corner-br": "svg/snake/violet-corner-br.svg",
    "violet-tail-right": "svg/snake/violet-tail-right.svg",
    "violet-tail-down": "svg/snake/violet-tail-down.svg",
    "violet-tail-left": "svg/snake/violet-tail-left.svg",
    "violet-tail-up": "svg/snake/violet-tail-up.svg",
    "apple": "svg/items/apple.svg",
    "key": "svg/items/key.svg",
    "door-closed": "svg/items/door-closed.svg",
    "door-open": "svg/items/door-open.svg",
    "spike": "svg/items/spike.svg",
    "bomb": "svg/items/bomb.svg",
    "bomb-lit-a": "svg/items/bomb-lit-a.svg",
    "bomb-lit-b": "svg/items/bomb-lit-b.svg",
    "bomb-lit-c": "svg/items/bomb-lit-c.svg",
    "dual": "svg/items/dual.svg",
    "portal-glow": "svg/items/portal-glow.svg",
    "floor-a": "svg/terrain/floor-a.svg",
    "floor-b": "svg/terrain/floor-b.svg",
    "wall-a": "svg/terrain/wall-a.svg",
    "wall-b": "svg/terrain/wall-b.svg",
    "board-corner": "svg/terrain/board-corner.svg",
    "bubble-s": "svg/terrain/bubble-s.svg",
    "bubble-l": "svg/terrain/bubble-l.svg",
    "ic-apple": "svg/ui/ic-apple.svg",
    "ic-key": "svg/ui/ic-key.svg",
    "ic-coin": "svg/ui/ic-coin.svg",
    "ic-sound-on": "svg/ui/ic-sound-on.svg",
    "ic-sound-off": "svg/ui/ic-sound-off.svg",
    "ic-restart": "svg/ui/ic-restart.svg",
    "ic-home": "svg/ui/ic-home.svg",
    "ic-pause": "svg/ui/ic-pause.svg",
    "ic-play": "svg/ui/ic-play.svg",
    "ic-trophy": "svg/ui/ic-trophy.svg",
    "ic-lock": "svg/ui/ic-lock.svg",
    "ic-star": "svg/ui/ic-star.svg",
    "ic-arrow-up": "svg/ui/ic-arrow-up.svg",
    "ic-arrow-down": "svg/ui/ic-arrow-down.svg",
    "ic-arrow-left": "svg/ui/ic-arrow-left.svg",
    "ic-arrow-right": "svg/ui/ic-arrow-right.svg",
    "ic-close": "svg/ui/ic-close.svg",
    "ic-download": "svg/ui/ic-download.svg",
    "ic-info": "svg/ui/ic-info.svg",
    "ic-grid": "svg/ui/ic-grid.svg",
    "ic-sparkle": "svg/ui/ic-sparkle.svg",
    "ic-palette": "svg/ui/ic-palette.svg",
    "ic-check": "svg/ui/ic-check.svg",
    "spark": "svg/fx/spark.svg",
    "burst": "svg/fx/burst.svg",
    "ring": "svg/fx/ring.svg",
    "smoke": "svg/fx/smoke.svg",
    "explosion-a": "svg/fx/explosion-a.svg",
    "explosion-b": "svg/fx/explosion-b.svg",
    "explosion-c": "svg/fx/explosion-c.svg",
    "confetti": "svg/fx/confetti.svg",
    "emblem": "svg/brand/emblem.svg",
    "wordmark": "svg/brand/wordmark.svg"
  };
  const cache = new Map();
  function resolve(name) {
    const file = assets[name];
    return file ? base + file : "";
  }
  function load(name) {
    if (cache.has(name)) return cache.get(name);
    const url = resolve(name);
    const job = new Promise(function (resolve, reject) {
      if (!url) { reject(new Error("Unknown jelly asset: " + name)); return; }
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Failed to load " + url)); };
      img.src = url;
    });
    cache.set(name, job);
    return job;
  }
  function preload(names) {
    return Promise.all((names || Object.keys(assets)).map(load));
  }
  window.JellySnakeAssets = { assets: assets, base: base, resolve: resolve, load: load, preload: preload };
})();
