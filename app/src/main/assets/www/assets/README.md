# 果冻蛇 · 视觉素材包

为现有《果冻蛇》（`jellysnake`）重绘的一套原创素材。全部素材为 SVG，透明底、可按项目需要改色，不含逆向目录中的原作贴图。

- 素材总数：**135 个 SVG**
- 基础网格：**64 × 64**（界面图标为 24 × 24）
- 蛇身配色：薄荷 `mint` / 樱桃 `cherry` / 向日葵 `sunflower` / 海盐 `ocean` / 落日 `sunset` / 紫罗兰 `violet`
- 浏览入口：`index.html`

## 目录

```
assets/
├─ svg/
│  ├─ snake/      84 个：六套配色的头、身、转弯、尾巴
│  ├─ items/      11 个：苹果、钥匙、门、尖刺、炸弹、双人标记、出口光效
│  ├─ terrain/     7 个：地板、墙块、角饰、气泡
│  ├─ ui/         23 个：HUD 与操作图标
│  ├─ fx/          8 个：闪光、爆点、冲击波、烟雾、爆炸帧、彩带
│  └─ brand/       2 个：徽标、字标
├─ snake-assets.svg    全部素材的 symbol 合集
├─ snake-assets.js     素材路径映射 + Canvas 加载器
├─ asset-manifest.json 素材清单（名称、分类、尺寸、路径）
├─ manifest.js         供 index.html 直接使用的清单
├─ snake-assets.zip    完整素材压缩包
└─ fonts/              index.html 使用的开源展示字体
```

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

## 设计说明

- 头、尾与转角使用大圆角；外轮廓约 2–2.6px 深色收边，直身两端平口不封口，保证拼接无缝。
- 顶部白色高光负责“果冻”感；蛇身以同色实底为基底，按格拼接不会出现接缝。
- 道具与特效均为透明底，可叠加在任意棋盘位置。
- 界面图标统一 24 × 24、2.2px 圆头描边，不混用填充与线性风格。
- 页面展示字体为 ZCOOL KuaiLe（SIL Open Font License），字标素材使用系统中文回退。

## 重新生成

皮肤由 `tools/gen-skins.mjs` 生成（以薄荷部件为模板替换五色调色板）。新增色板后运行：

```bash
node tools/gen-skins.mjs
```

会同步更新 SVG、`snake-assets.svg`、`asset-manifest.json`、`manifest.js` 与 `snake-assets.js`。

## 说明

- 这套素材为本次原创绘制，可自由用于当前项目与后续迭代。
- 压缩包内不含字体文件；字体只服务于素材工作台页面。
- 如果项目需要 PNG，可按 4×（256px）从 SVG 导出，再按现有图集管线打包。
