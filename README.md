# 果冻蛇（JellySnake）v2

单机网格**步进制**解谜贪吃蛇，安卓 App。全部代码与美术为原创实现。
玩法规格通过对原版（B站《球球贪吃蛇》=微信《贪吃的苹果蛇》，Cocos Creator 2.x）的逆向分析
（rea analyze-javascript-application + 532 模块切片精读）对齐；代码、美术、关卡均为原创，不含原作素材。

## 玩法规格（对齐原版经典模式）

- **点一下走一格**：滑动屏幕或按方向键，蛇移动一格；长按也只走一格；不输入就不动；输入 180ms 节流 + 缓冲（原版 `TryMove`/`protectedTime≈200ms`/`inputList`）
- **生命值**：10 颗心，撞墙/撞边界/碰尖刺各扣 1 颗（受伤后 0.9 秒无敌帧防连扣），心耗尽才判负；自咬、炸弹爆点、坠出场地仍直接失败（双人共用生命）
- **禁止 180° 回头**
- 棋盘 **23×11**（原版默认 `size:{x:23,y:11}`），吃光苹果开门；钥匙关需先拿钥匙
- **炸弹**：连通簇链爆（对应原版 `ComputeBombConnected/ExplodeBomb`），5 秒倒计时（棋盘环形读秒 + HUD 进度条 + 加速闪烁与滴答声），掀掉簇+相邻墙；站在爆点会死
- **重力关**：关卡带 `gravity:true` 标志（对应原版 `DropSnake`/`isAnyNodeDropping`/`dropLimit`）——每走一步（及开局）蛇整体下坠到支撑面，约 90ms/格，坠落中锁输入；摔上尖刺扣 1 颗心、坠出场地即死；下坠途中可吃苹果
- **双头关 = 本地双人**：玩家1 用 WASD/左侧摇杆，玩家2 用方向键/右侧摇杆（对应原版 `OnOtherOnceDown`/`otherCtrlObjs`/WASD+箭头键位），任一头进门即胜，任一头死亡即败
- 原版经典模式**没有**跳跃/下蹲（那是冒险模式英雄技能 `adventureHeroBase`，物理驱动）——本作经典模式同样不做

## 与原版的差异（声明）

- 美术/音效/关卡布局为原创设计（原作关卡布局属于其创作表达，不复刻）
- 未实现原版的冒险模式（英雄系统）、皮肤/体力/签到等运营层、联机（应需求移除）

## 工程

```
jellysnake/
├─ app/src/main/assets/www/index.html   # 游戏本体（单文件 Canvas，零依赖）
├─ app/src/main/assets/www/assets/      # 果冻蛇视觉素材包（79 个 SVG + 加载器/清单）
├─ app/src/main/java/.../MainActivity.kt # WebView 全屏壳（沉浸式横屏，返回键接游戏）
└─ app/src/main/AndroidManifest.xml
```

## 花园童话主题

界面与棋盘已切换为「花园童话」：

- **场景**：奶油色天空、笑脸太阳、云朵、草坡、小花、蝴蝶、蘑菇，全部由 Canvas 绘制
- **棋盘**：木质边框 + 奶油/鼠尾草绿格子、树篱墙块、木门与暖光出口
- **界面**：HUD、主页、暂停/胜负、编辑器统一为奶油 + 叶绿配色
- **布局**：棋盘仍为 23×11、格宽 34，四周留出花园边框；方向键下移到棋盘下方，避免遮挡格子
- 素材包 `www/assets/svg/` 完整保留；蛇身、苹果、钥匙、尖刺、炸弹、双头果、UI 图标、特效和品牌继续使用，旧的深色地板/墙/门/气泡/角饰由花园场景取代

另含暂停（HUD 暂停键 / P / Esc）、5 秒炸弹倒计时（棋盘环形读秒 + HUD 进度条 + 加速闪烁）与「玩法」面板。

## 构建 / 运行

```bash
# 调试包
./gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk

# 正式签名包
./gradlew.bat assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk

adb shell am start -n com.timq.jellysnake/.MainActivity
```

- 包名：`com.timq.jellysnake`，版本 `1.0.1`（versionCode 2）
- 发布签名：`keystore/jellysnake-release.jks`，别名 `jellysnake`；口令在 `keystore.properties`，两者都不要删除或提交到公开仓库，否则后续无法覆盖升级
- AGP 8.7.3 / Gradle 8.14.3 wrapper / JDK 17（kotlinOptions.jvmTarget=17 已对齐）
- 兼容旧版 WebView：页面不使用 CSS `inset` 简写、flex `gap`、`display:grid`、`??`、对象展开等新特性（部分平板系统 WebView 较旧，曾导致主页只露出底部 logo 的白屏）
- 启动脚本若抛错会在屏幕底部显示红色错误条，方便在真机上定位 WebView 兼容问题
- 浏览器调试：直接开 `index.html`；键盘 WASD=P1、方向键=P2（双人关）、P/Esc 暂停、R 重开、N 下一关

## 关卡

14 关：热身 → 转弯 → 尖刺回廊 → 钥匙 → 引爆 → 贪吃长龙 → 密室 → 双头协作（双人）→ 炸弹迷宫 → 大师（双人）→ 重力初现 → 竖井尖刺 → 双头重力（双人+重力）→ 重力大师。
编辑器支持 23×11 全尺寸绘制、重力开关、试玩、保存、JSON 导出/导入。
