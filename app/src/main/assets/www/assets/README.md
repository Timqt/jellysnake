# 果冻蛇 · 视觉素材包

`worlds/` 为经典、飞行、降落模式共用的离线 WebP 插画。五张场景为 `classic`、`flight`、`meadow`、`landing` 和 `night`。`cast.webp` 的三幅透明角色图从左到右为经典、飞行和降落，供选关、说明、暂停和结算使用。实际游戏中的小蛇按玩家皮肤和动作实时绘制。

`items.webp` 为 1254 × 1254 透明图集，按行依次是苹果、星星、小鸟，雷云、钥匙、红心，小屋、金币、奖杯。替换图集时同步核对 `../worlds.js` 的像素裁切和 `../worlds.css` 的背景位置。

`garden/` 存放首页插画、果园背景和透明标题，三张图片由图片生成工具绘制并编码为 WebP。动态角色和换装预览由 `../jelly.js` 读取 `skins.js` 的六套免费配色和六套金币装扮绘制。衣橱的本地背景为 `worlds/wardrobe.webp`，配饰与试穿预览使用同一套 Canvas 绘制函数。蛇身 SVG 作为兼容资源保留，启动时只预载道具和特效。

`svg/` 下共有 139 个独立 SVG。蛇身 84 个，道具 11 个，场景 7 个，界面 27 个，特效 8 个，品牌 2 个。

在仓库根目录运行 `node tools/gen-skins.mjs`，可从薄荷部件生成衍生配色并更新 `snake-assets.js` 的皮肤映射、`asset-manifest.json`、`manifest.js`。清单只统计独立 SVG，不含旧的 symbol 合集和 WebP。

## 蛇身的拼接规则

每套蛇身 14 件：

| 部件 | 文件 | 说明 |
|---|---|---|
| 蛇头 | `<palette>-head-left/right/up/down` | 方向为蛇头朝向，脖子在反方向 |
| 直身 | `<palette>-body-h` / `-body-v` | 横向 / 纵向，两端平口贴边，按 64px 网格平铺即无缝 |
| 转弯 | `<palette>-corner-lb/tl/tr/br` | 连接边：lb = 左+下，tl = 上+左，tr = 右+上，br = 下+右 |
| 蛇尾 | `<palette>-tail-left/right/up/down` | 方向为尾尖朝向 |

示例：一段从右往左再向下的蛇身，在转角格使用 `corner-br`（下 + 右），其余转角按实际连接边选择对应文件。

## 在 Canvas 中使用

引入映射脚本：

```html
<script src="assets/snake-assets.js"></script>
```

按名字加载：

```js
const img = await JellySnakeAssets.load("mint-head-right");
ctx.drawImage(img, x * CELL, y * CELL, CELL, CELL);
```

`JellySnakeAssets.preload([...])` 可以一次预载多张。素材路径按 `snake-assets.js` 所在目录解析：放在 `assets/` 下时指向 `assets/svg/...`，单独解压 ZIP 时也能直接指向包内的 `svg/...`，不需要构建工具。

`asset-manifest.json` 里保留的是项目根目录路径（`assets/svg/...`），方便网页直接使用；如果单独使用 ZIP，请以 `snake-assets.js` 的 `resolve()` 为准。

## 关卡字符对应

| 字符 | 用途 | 素材 |
|---|---|---|
| `a` | 苹果 | `items/apple.svg` |
| `k` | 钥匙 | `items/key.svg` |
| `#` | 墙块 | `terrain/wall-a.svg` / `wall-b.svg` |
| `^` | 尖刺 | `items/spike.svg` |
| `B` | 炸弹 | `items/bomb.svg` 与 `bomb-lit-a/b/c.svg` |
| `E` | 出口 | `items/door-closed.svg` / `door-open.svg` |
| `D` | 双人标记 | `items/dual.svg` |
| 蛇身 | 头 / 身 / 弯 / 尾 | `snake/<palette>-*` |
