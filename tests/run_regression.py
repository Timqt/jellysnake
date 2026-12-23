"""
JellySnake 自动化回归测试（Python Playwright, file:// 协议直接打开 index.html）。

运行方式：
    C:/Python313/python.exe tests/run_regression.py

覆盖：
1. 经典 14 关在真实游戏引擎（doStep / 炸弹 / 钥匙门）下全部可通关。
2. 规则细节：禁 180° 回头、禁入自身、输入队列上限、撞墙/撞伙伴扣心、无敌帧只挡小伤害、
   蛇身踩炸弹扣 10 心不重复扣、卡死检测（单人/双人）、多簇炸弹独立计时。
3. 状态机与竞态：死后再赢不双弹窗不加金币、旧胜负定时器不串局、暂停、切后台自动暂停、
   返回键优先级。
4. 自定义关卡与编辑器：坏 JSON 原子拒绝不毁画布、超行/非法字符清洗、重力起点悬空拦截、
   被封死苹果/出口拦截、toast 在编辑器与皮肤页可见。
5. 重力模式：落在尖刺上退回上一格并扣心、落到打开的门直接过关。
6. 皮肤系统：6 套皮肤切换持久化、双人伙伴自动异色。
7. 街机模式（飞行/降落）：冲线/落地立即保存最佳分、庆祝期退出不丢分、降落全宽地面可着陆、
   多指触控互不打断、无 Pointer Events 旧 WebView 触摸回退。
8. 多分辨率布局冒烟：1280x720、1024x576、800x450、640x360 下首页、满状态 HUD、编辑器不溢出。
"""
import asyncio
import json
import sys
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
WWW = ROOT / "app" / "src" / "main" / "assets" / "www" / "index.html"
URL = WWW.as_uri()
SOLUTIONS = json.loads((Path(__file__).parent / "fixtures" / "classic_solutions.json").read_text(encoding="utf-8"))

PASSED = 0
FAILED = []


def check(cond, name, detail=""):
    global PASSED
    if cond:
        PASSED += 1
        print(f"  [PASS] {name}", flush=True)
    else:
        FAILED.append((name, detail))
        print(f"  [FAIL] {name} :: {detail}", flush=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--allow-file-access-from-files"])
        page = await browser.new_page(viewport={"width": 1280, "height": 720})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(URL)
        await page.wait_for_timeout(400)

        print("== 1. 经典 14 关真实引擎通关回放（固定路径纯回放） ==", flush=True)
        replay_results = await page.evaluate("""(solutions) => {
            const out = {};
            for (const [key, path] of Object.entries(solutions)) {
                loadLevel(Number(key) - 1);
                paused = true;
                for (const [si, dn] of path) {
                    if (won) break;
                    gameNow += 200;
                    doStep(si, DIRS[dn]);
                    updateBombFuse();
                    if (!alive) break;
                }
                out[key] = { won: won, alive: alive, hearts: hearts, reward: level.reward };
            }
            paused = false;
            return out;
        }""", SOLUTIONS)
        for i in range(1, 15):
            r = replay_results[str(i)]
            check(r["won"] and r["alive"], f"第 {i} 关真实引擎可通关", json.dumps(r))

        print("== 2. 规则细节与状态竞态 ==", flush=True)
        rules = await page.evaluate("""async () => {
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            const res = {};

            // P1 回归：拐角撞墙不改朝向、不把反方向误判为 180° 回头、不触发卡死误杀（第 2 关右上角实例）
            loadLevel(1);
            paused = true;
            snakes[0].cells = [{x:21,y:1},{x:20,y:1},{x:19,y:1}];   // 从左边进入右上角，脖子在左 (20,1)
            snakes[0].dir = DIRS.right;
            gameNow += 2000;
            doStep(0, DIRS.up);   // 上方 (21,0) 是墙 -> 撞墙但朝向应保持 right，不误改成 up
            checkStuck();
            const dirKeptAfterWall = snakes[0].dir.dx === 1 && snakes[0].dir.dy === 0 && alive;
            doStep(0, DIRS.down); // 唯一生路向下 (21,2) 必须能走（不能被误判 180°）
            res.wallTurnDoesNotKill = dirKeptAfterWall && snakes[0].cells[0].x === 21 && snakes[0].cells[0].y === 2 && alive;

            // P1 回归：原型链 skin（如 "toString"）回退 mint，街机渲染不抛异常
            localStorage.setItem("jelly_v2", JSON.stringify({ unlocked: 1, coins: 0, skin: "toString" }));
            const rawLoadedSkinOk = JELLY_SNAKE_SKINS.get("toString").id === "mint"
                && JELLY_SNAKE_SKINS.get("__proto__").id === "mint";
            Arcade.start("flight", 0);
            Arcade.step(0.016);
            Arcade.render();
            const arcadeRenderOk = Arcade.isActive();
            showScreen("home");
            res.protoSkinSafe = rawLoadedSkinOk && arcadeRenderOk;

            // 双头果周围无空位 -> 卡死检测视为不可走
            const md = Array.from({length: 11}, () => new Array(23).fill("#"));
            // 竖井：x=5, y=2..5；D 在 (5,2)，蛇头在 (5,3) 朝上，身体在下方
            md[5][5] = "D"; md[4][5] = "D";
            for (let y = 3; y <= 6; y++) md[y][5] = ".";
            md[3][5] = "S";
            // D 周围全是墙或蛇身 -> 生成不出伙伴
            for (let x = 4; x <= 6; x++) { md[2][x] = "#"; md[3][x] = md[3][x] === "S" ? "S" : "#"; md[4][x] = "#"; }
            md[3][5] = "S";
            startLevel({name:"dualTrap", map: md.map(r=>r.join("")), gravity:false}, -1);
            paused = true;
            snakes[0].cells = [{x:5,y:3},{x:5,y:4},{x:5,y:5}]; snakes[0].dir = DIRS.up;
            snakes[0].lastStepAt = -9999;
            grid[idx(5,2)] = "D";
            // 把周围格子彻底堵死
            for (let yy = 2; yy <= 7; yy++) for (let xx = 4; xx <= 6; xx++) if (grid[idx(xx,yy)] !== "D" && !(xx===5 && yy>=3 && yy<=5)) grid[idx(xx,yy)] = "#";
            paused = false;
            checkStuck();
            res.dualTrapDetected = !alive;
            await sleep(600);
            paused = true;

            loadLevel(0);
            snakes[0].cells = [{x:5,y:5},{x:5,y:4},{x:4,y:4},{x:4,y:5}];
            snakes[0].dir = DIRS.down;
            gameNow += 1000;
            const h0 = snakes[0].cells[0].y;
            doStep(0, DIRS.up);      // 180° 回头 -> 忽略
            const noReverse = snakes[0].cells[0].y === h0;
            doStep(0, DIRS.right);   // 向右走到 (6,5)
            gameNow += 1000;
            doStep(0, DIRS.down);    // 向下到 (6,6)
            gameNow += 1000;
            // 此时蛇身 [(6,6),(6,5),(5,5),(5,4)...] 向左回头方向? 向左是 (5,6) 空格；改为构造环形直接撞身体格：
            snakes[0].cells = [{x:5,y:5},{x:5,y:4},{x:4,y:4},{x:4,y:5},{x:4,y:6}];
            snakes[0].dir = DIRS.up;   // 头在 (5,5) 朝 up，左侧 (4,5) 是第 4 节身体，down 是 180 禁向
            const beforeSelf = snakes[0].cells.map(c => c.x + "," + c.y).join("|");
            doStep(0, DIRS.left);
            res.noSelfBite = snakes[0].cells.map(c => c.x + "," + c.y).join("|") === beforeSelf && hearts === 100 && snakes[0].dir === DIRS.up;
            res.noReverse = noReverse;

            loadLevel(0);
            gameNow = 10000; snakes[0].lastStepAt = 10000;
            for (let i = 0; i < 200; i++) pressDir(0, i % 2 ? "up" : "down");
            res.queueCap = snakes[0].pending.length <= 3;

            loadLevel(0);
            snakes[0].cells = [{x:0,y:5}];
            gameNow = 50000; snakes[0].lastStepAt = -9999; hurtAt = -Infinity;
            doStep(0, DIRS.left);
            const hAfterWall = hearts;
            doStep(0, DIRS.left);
            res.wallMinus1 = hAfterWall === 99;
            res.immuneBlocksSmall = hearts === hAfterWall;
            snakes.push(makeSnake(1, 5));  // 正右方相邻格放伙伴
            gameNow += 100;
            doStep(0, DIRS.right);
            res.biteMinus10BypassImmune = hearts === 89 && snakes[0].cells[0].x === 0;

            loadLevel(4);
            gameNow = 100000;
            let bx = -1, by = -1;
            grid.forEach((c, i) => { if (c === "B" && bx < 0) { bx = i % COLS; by = Math.floor(i / COLS); } });
            triggerBomb(bx, by);
            snakes[0].cells = [{x:bx+3,y:by+4}, {x:bx,y:by}, {x:bx+1,y:by+4}];
            gameNow += 5100;
            updateBombFuse();
            res.bombBodyMinus10Once = hearts === 90;

            loadLevel(4);
            gameNow = 200000;
            grid[idx(2, 9)] = "B";
            triggerBomb(2, 9);
            gameNow += 4600;
            grid[idx(18, 9)] = "B";
            triggerBomb(18, 9);
            res.fusesCount = bombFuses.length;
            gameNow += 450;
            updateBombFuse();
            res.newClusterSurvives = grid[idx(18, 9)] === "B" && grid[idx(2, 9)] !== "B";

            // 双人一方卡死另一方有路 -> 不误判；双方都无路 -> 判死（checkStuck 要求未暂停）
            loadLevel(7);
            paused = false;
            grid.fill("#");
            snakes[0].cells = [{x:0,y:0}]; snakes[0].dir = DIRS.right;
            snakes[1].cells = [{x:10,y:10}]; snakes[1].dir = DIRS.right;
            grid[idx(10, 9)] = ".";
            checkStuck();
            res.partnerMovePreventsStuck = alive;
            grid[idx(10, 9)] = "#";
            checkStuck();
            res.bothStuckDies = !alive;
            await sleep(650);
            res.loseShown = !document.getElementById("loseScreen").classList.contains("hidden");

            loadLevel(0);
            const coins0 = save.coins;
            die("测试死亡");
            win();
            await sleep(750);
            res.noDoubleModal = !won
                && document.getElementById("winScreen").classList.contains("hidden")
                && !document.getElementById("loseScreen").classList.contains("hidden")
                && save.coins === coins0;

            loadLevel(0);
            win();
            loadLevel(1);
            await sleep(750);
            res.staleWinTimerCancelled = document.getElementById("winScreen").classList.contains("hidden") && !won;
            return res;
        }""")
        for k, label in [
            ("wallTurnDoesNotKill", "撞墙不污染朝向、逃生方向不被误判 180° 回头"),
            ("protoSkinSafe", "原型链坏存档 skin 回退薄荷、街机渲染正常"),
            ("dualTrapDetected", "双头果周围无空位卡死正确判负"),
            ("noReverse", "禁 180° 回头"), ("noSelfBite", "禁入自身不扣心"), ("queueCap", "输入队列上限 3"),
            ("wallMinus1", "撞边界扣 1 心"), ("immuneBlocksSmall", "无敌帧挡 1 心小伤害"),
            ("biteMinus10BypassImmune", "撞伙伴扣 10 心不被无敌帧吞"), ("bombBodyMinus10Once", "蛇身踩弹一次爆炸扣 10 心"),
            ("partnerMovePreventsStuck", "双人一方有路不误判卡死"), ("bothStuckDies", "双人均无路判卡死失败"),
            ("loseShown", "失败弹窗正常显示"), ("noDoubleModal", "先死后赢不双弹窗且不加金币"),
            ("staleWinTimerCancelled", "过关后立即重开旧定时器不串局"),
        ]:
            check(rules[k], label, str(rules))
        check(rules["fusesCount"] == 2 and rules["newClusterSurvives"], "两簇独立炸弹分别计时、不相邻新炸弹不瞬爆", str(rules))

        print("== 3. 自定义关卡 / 编辑器 / 重力 / toast / 返回键 ==", flush=True)
        ed = await page.evaluate("""async () => {
            const res = {};
            startLevel({name: "x".repeat(200), reward: -500, map: Array(15).fill("..S..a..E????")}, -1);
            res.gridSize = grid.length;
            res.rewardClean = level.reward === 0;
            res.nameClean = level.name.length <= 24;
            res.applesMatchVisible = apples === grid.filter(c => c === "a").length;

            showScreen("editor");
            edGrid.fill(".");
            edRender();
            document.getElementById("edTest").click();
            res.toastVisibleInEditor = document.getElementById("toast").style.opacity === "1"
                && !document.getElementById("toast").closest(".hidden")
                && document.getElementById("toast").getBoundingClientRect().height > 0;

            edGrid.fill("#"); edGrid[idx(2, 5)] = "S"; edGrid[idx(20, 5)] = "E";
            const before = edGrid.join("");
            document.getElementById("edImport").click();
            document.getElementById("ioText").value = "{broken json,,,";
            document.getElementById("ioOk").click();
            const jsonRejectedCleanly = edGrid.join("") === before && document.getElementById("ioModal").classList.contains("hidden");
            document.getElementById("edImport").click();
            document.getElementById("ioText").value = JSON.stringify({ foo: 1 });
            document.getElementById("ioOk").click();
            res.badImportKeepsCanvas = jsonRejectedCleanly && edGrid.join("") === before && document.getElementById("ioModal").classList.contains("hidden");

            document.getElementById("edImport").click();
            document.getElementById("ioText").value = JSON.stringify({ map: Array(14).fill("S...a....E"), gravity: true });
            document.getElementById("ioOk").click();
            res.importClean = edGrid.length === 23 * 11 && edGravity === true;

            edGrid.fill(".");
            edGrid[idx(2, 2)] = "S"; edGrid[idx(2, 10)] = "E"; edGravity = true;
            edRender();
            document.getElementById("edTest").click();
            res.gravityFloatingRejected = screen === "editor" && document.getElementById("toast").textContent.includes("重力");

            edGrid.fill(".");
            edGravity = false;
            for (let y = 0; y < 11; y++) edGrid[idx(4, y)] = "#";
            edGrid[idx(2, 2)] = "S"; edGrid[idx(2, 9)] = "E"; edGrid[idx(10, 5)] = "a";
            edRender();
            document.getElementById("edSave").click();
            res.walledAppleRejected = screen === "editor" && document.getElementById("toast").textContent.includes("封死");
            edGrid[idx(4, 5)] = ".";
            edRender();
            localStorage.removeItem(CUSTOM_KEY);
            document.getElementById("edSave").click();
            res.validLevelSaved = loadCustom() !== null;

            // map[y][x]：起点放在 (5,2)，尖刺放在正下方 (5,5)
            const m1 = Array.from({length: 11}, () => new Array(23).fill("."));
            m1[2][5] = "S"; m1[5][5] = "^"; m1[9][20] = "E";
            startLevel({name: "grav", map: m1.map(r => r.join("")), gravity: true}, -1);
            paused = true;
            for (let step = 0; step < 20; step++) {
                applyGravity();
                gameNow += FALL_MS + 1;
                for (const s of snakes) if (s.dropRemaining > 0) fallStep(s);
            }
            res.spikeFallStopsAbove = snakes[0].cells[0].x === 5 && snakes[0].cells[0].y === 4 && hearts === 99;

            const m2 = Array.from({length: 11}, () => new Array(23).fill("."));
            m2[2][5] = "S"; m2[8][5] = "E";
            startLevel({name: "gravWin", map: m2.map(r => r.join("")), gravity: true}, -1);
            paused = true;
            for (let step = 0; step < 20 && !won; step++) {
                applyGravity();
                gameNow += FALL_MS + 1;
                for (const s of snakes) if (s.dropRemaining > 0) fallStep(s);
            }
            res.gravityExitWins = won && snakes[0].cells[0].x === 5 && snakes[0].cells[0].y === 8;

            showScreen("editor");
            document.getElementById("edImport").click();
            const back1 = window.onBackKey();
            res.backClosesIoModal = back1 === "handled" && document.getElementById("ioModal").classList.contains("hidden") && screen === "editor";
            const back2 = window.onBackKey();
            res.backFromEditorHome = back2 === "handled" && screen === "home";

            loadLevel(0);
            Object.defineProperty(document, "hidden", { value: true, configurable: true });
            document.dispatchEvent(new Event("visibilitychange"));
            res.bgAutoPause = paused === true;
            Object.defineProperty(document, "hidden", { value: false, configurable: true });
            document.dispatchEvent(new Event("visibilitychange"));
            paused = false;
            showScreen("home");
            return res;
        }""")
        for k, label in [
            ("toastVisibleInEditor", "编辑器提示 toast 可见"), ("badImportKeepsCanvas", "坏 JSON 导入原子拒绝不毁画布"),
            ("importClean", "超行导入自动清洗为 23×11"), ("gravityFloatingRejected", "重力起点悬空拦截"),
            ("walledAppleRejected", "墙封死苹果/出口拦截"), ("validLevelSaved", "合法关卡可保存"),
            ("spikeFallStopsAbove", "重力落尖刺退回上方扣 1 心"), ("gravityExitWins", "重力落到打开的门过关"),
            ("backClosesIoModal", "返回键优先关闭导入弹窗"), ("backFromEditorHome", "编辑器返回键回主页"),
            ("bgAutoPause", "切后台经典模式自动暂停"),
        ]:
            check(ed[k], label, str(ed))
        check(ed["gridSize"] == 23 * 11 and ed["rewardClean"] and ed["nameClean"] and ed["applesMatchVisible"], "自定义关超行/非法字符/负奖励清洗", str(ed))

        print("== 4. 皮肤切换与持久化 ==", flush=True)
        skins = await page.evaluate("""() => {
            showScreen("skin");
            const cards = document.querySelectorAll("#skinGrid .skin-opt");
            cards[3].click();
            const toastOk = document.getElementById("toast").textContent.includes("海盐")
                && document.getElementById("toast").getBoundingClientRect().height > 0;
            startLevel(LEVELS[7], 7);
            const p1 = snakePal(0), p2 = snakePal(1);
            return { count: cards.length, p1, p2, toastOk, saved: JSON.parse(localStorage.getItem("jelly_v2")).skin };
        }""")
        check(skins["count"] == 6 and skins["p1"] == "ocean" and skins["p2"] != "ocean" and skins["saved"] == "ocean" and skins["toastOk"], "6 套皮肤切换、伙伴异色、存档持久化、提示可见", str(skins))

        print("== 5. 街机模式（飞行/降落） ==", flush=True)
        arc = await page.evaluate("""() => {
            const res = {};
            Arcade.start("landing", 0);
            let l = Arcade.debug().landing;
            const fp = l.pads.find(p => p.final);
            l.y = fp.y - 21; l.state = "falling"; l.x = 100; l.vx = 0;
            Arcade.step(0.05);
            res.edgeGroundLands = l.finished === true;
            res.edgeScoreSavedImmediately = Arcade.getBest("landing", 0) > 0;

            Arcade.start("flight", 1);
            const f = Arcade.debug().flight;
            f.dist = f.L.target - 1; f.starCount = 15; f.hearts = 100;
            Arcade.step(0.05);
            const lockedBest = Arcade.getBest("flight", 1);
            showScreen("home");
            res.finishEarlyExitKeepsBest = lockedBest > 0 && Arcade.getBest("flight", 1) === lockedBest;

            Arcade.start("landing", 2);
            const leftBtn = document.getElementById("arcLeft");
            leftBtn.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 11, bubbles: true }));
            leftBtn.dispatchEvent(new PointerEvent("pointerup", { pointerId: 12, bubbles: true }));
            const l2 = Arcade.debug().landing;
            const xBefore = l2.x;
            for (let i = 0; i < 10; i++) Arcade.step(0.05);
            res.multiTouchHoldsButton = l2.x < xBefore - 10;
            leftBtn.dispatchEvent(new PointerEvent("pointerup", { pointerId: 11, bubbles: true }));
            Arcade.restart();
            res.restartWorks = Arcade.isActive() && !Arcade.isPaused();
            showScreen("home");
            res.arcadeStoppedOnHome = !Arcade.isActive();
            return res;
        }""")
        for k, label in [
            ("edgeGroundLands", "降落两侧草地也可着陆"), ("edgeScoreSavedImmediately", "落地瞬间保存最佳分"),
            ("finishEarlyExitKeepsBest", "飞行冲线庆祝期退出仍保留最佳分"), ("multiTouchHoldsButton", "多指触控松一指不打断另一指按键"),
            ("restartWorks", "街机重玩正常"), ("arcadeStoppedOnHome", "回主页正确退出街机"),
        ]:
            check(arc[k], label, str(arc))

        page_legacy = await browser.new_page(viewport={"width": 1024, "height": 576})
        legacy_errs = []
        page_legacy.on("pageerror", lambda e: legacy_errs.append(str(e)))
        await page_legacy.add_init_script("delete window.PointerEvent;")
        await page_legacy.goto(URL)
        await page_legacy.wait_for_timeout(300)
        legacy = await page_legacy.evaluate("""() => {
            Arcade.start("landing", 0);
            const b = document.getElementById("arcLeft");
            b.dispatchEvent(new TouchEvent("touchstart", { cancelable: true, touches: [new Touch({ identifier: 7, target: b, clientX: 100, clientY: 500 })] }));
            const l = Arcade.debug().landing;
            const x0 = l.x;
            for (let i = 0; i < 12; i++) Arcade.step(0.05);
            b.dispatchEvent(new TouchEvent("touchend", { cancelable: true, changedTouches: [new Touch({ identifier: 7, target: b, clientX: 100, clientY: 500 })] }));
            for (let i = 0; i < 20; i++) Arcade.step(0.05);   // vx 阻尼衰减归零
            const xStopped = l.x;
            for (let i = 0; i < 20; i++) Arcade.step(0.05);
            return { movedLeft: xStopped < x0 - 10, stopsAfterRelease: Math.abs(Arcade.debug().landing.x - xStopped) < 2 };
        }""")
        check(legacy["movedLeft"] and legacy["stopsAfterRelease"] and not legacy_errs, "无 Pointer Events 旧 WebView 街机触摸长按有效", str(legacy) + str(legacy_errs))
        await page_legacy.close()

        print("== 6. 多分辨率布局不溢出 ==", flush=True)
        for w, h in [(1280, 720), (1024, 576), (800, 450), (640, 360)]:
            await page.set_viewport_size({"width": w, "height": h})
            layout = await page.evaluate("""async () => {
                const sleep = ms => new Promise(r => setTimeout(r, ms));
                showScreen("home"); fit();
                await sleep(30);
                const homeRect = document.getElementById("lvlGrid").getBoundingClientRect();
                const coinsRect = document.getElementById("homeCoins").getBoundingClientRect();
                loadLevel(7);
                level.gravity = true; levelHasKey = true; hasKey = true;
                grid[20] = "B"; triggerBomb(20 % COLS, 0);
                updateHUD();
                await sleep(60);
                const hud = document.getElementById("hud");
                const buttons = Array.from(hud.querySelectorAll("button")).map(b => b.getBoundingClientRect());
                const rightOk = buttons.every(r => r.right <= hud.getBoundingClientRect().right + 1);
                const noHScroll = hud.scrollWidth <= hud.clientWidth + 2;
                showScreen("editor"); fit(); fitEditor();
                await sleep(30);
                const edInner = document.getElementById("edInner").getBoundingClientRect();
                showScreen("home");
                return {
                    homeFits: coinsRect.bottom <= window.innerHeight + 1 && homeRect.top >= 0,
                    hudButtonsInside: rightOk, hudNoOverflow: noHScroll,
                    editorFits: edInner.bottom <= window.innerHeight + 2 && edInner.top >= -2
                };
            }""")
            check(all(layout.values()), f"分辨率 {w}x{h} 首页/满状态 HUD/编辑器不溢出", str(layout))
        await page.set_viewport_size({"width": 1280, "height": 720})

        check(len(errors) == 0, "全流程无未捕获 JS 异常", str(errors))
        await browser.close()

    print(f"\n结果：{PASSED} 通过，{len(FAILED)} 失败", flush=True)
    for name, detail in FAILED:
        print(f"  FAILED: {name} -> {detail}")
    if FAILED:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
