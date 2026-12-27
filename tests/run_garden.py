"""Orchard input, progress, rendering, and arcade regression tests."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'app/src/main/assets/www/index.html').as_uri()
SOLUTION = json.loads((ROOT / 'tests/fixtures/classic_solutions.json').read_text())["8"]


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--allow-file-access-from-files'])
        p = browser.new_page(viewport={'width': 844, 'height': 390}, has_touch=True, device_scale_factor=2)
        p.set_default_timeout(4000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        p.goto(URL)
        ev = p.evaluate
        p.tap("#gardenSound")
        p.tap("#gardenPlay")
        p.wait_for_selector("[data-go=right].hint")
        # Touch the fruit itself, using canvas coordinates on a letterboxed viewport.
        r = p.locator("#cv").bounding_box()
        p.touchscreen.tap(r["x"] + (65 + 2.5 * 84) * r["width"] / 1024,
                          r["y"] + (103 + 2.5 * 84) * r["height"] / 576)
        assert ev("!gardenUndo.disabled")
        p.tap("#gardenUndo")
        assert ev("gardenUndo.disabled")
        p.tap("[data-go=right]")
        p.wait_for_timeout(350)
        p.tap("[data-go=left]")
        assert ev("!gardenUndo.disabled")
        p.tap("#gardenPause")
        assert ev("onBackKey() === 'handled' && gardenModal.classList.contains('hidden')")
        ev("window.dispatchEvent(new Event('blur'))")
        p.tap("#gardenHome")
        p.tap("#gardenWardrobe")
        p.tap("#skinGrid button:nth-child(4)")
        p.tap("#btnSkinBack")
        assert ev("screen==='welcome' && save.skin==='ocean'")
        for w,h in [(640,360),(740,320),(844,390),(1024,768),(1280,720)]:
            p.set_viewport_size(dict(width=w,height=h))
            assert ev("""() => {
                fit();
                const inside = el => {
                    const b=el.getBoundingClientRect();
                    return b.width>=42 && b.left>=0 && b.top>=0 && b.bottom<=innerHeight+1 && b.right<=innerWidth+1;
                };
                const cover=Array.from(document.querySelectorAll('#welcome button')).every(inside);
                gardenPlay.click();
                const controls=Array.from(document.querySelectorAll('#gardenControls button')).every(inside);
                onBackKey();gardenHome.click();gardenAlbum.click();
                const album=Array.from(document.querySelectorAll('#gardenModal button')).every(inside);
                gardenClose.click();
                return cover && controls && album;
            }"""), (w,h)
        print("Touch, undo, blocked direction, background pause, skins and 5 layouts passed")
        # Drive the actual visual hints and DOM buttons. No fixture for garden routes.
        for n in range(1,10):
            path = ev("""n => {
                if(n===1) gardenPlay.click(); else gardenNext.click();
                let path=[];
                for(let i=0;i<65;i++){
                    Garden.frame(1500);
                    if (!gardenModal.classList.contains("hidden")) break;
                    const b=document.querySelector("#gardenPad .hint");
                    if (!b) throw Error("no hint "+n+"/"+path.join(","));
                    path.push(b.dataset.go);
                    b.click(); Garden.frame(260);
                }
                if(!document.getElementById("gardenNext")) throw Error("no finish "+n);
                return path;
            }""",n)
            assert ev("Number(localStorage.jelly_orchard_v1)") == n
            assert ev("save.coins") == 10*n
            assert n != 1 or path == ["right"] * 3
            print("Garden",n,"completed in",len(path),"steps")
        p.tap("#gardenNext")
        assert p.locator("#gardenLevels .cleared").count() == 9
        p.reload()
        assert ev("save.muted && save.skin==='ocean' && save.unlocked===1 && save.coins===90")
        p.tap("#gardenAlbum")
        assert p.locator("#gardenLevels .cleared").count() == 9
        p.tap("#gardenLevels button:nth-child(5)")
        # Enter the one-cell corridor beside the closed house. Capture the real
        # paint calls to verify automatic recovery restores both body and position.
        assert ev("""() => {
            const original=Jelly.snake;
            let cells;
            Jelly.snake=(g,s,...rest)=>{cells=JSON.stringify(s.cells);original(g,s,...rest);};
            try {
                for (const k of "rrrurrddd") {
                    const before=cells;
                    const d=({r:"right",u:"up",d:"down"})[k];
                    document.querySelector('[data-go="'+d+'"]').click();
                    Garden.frame(280);
                    const after=cells;
                    Garden.frame(300);
                    if (after!==cells && before===cells) {
                        Garden.frame(1600);
                        return !!document.querySelector('#gardenPad .hint');
                    }
                }
                return false;
            } finally {Jelly.snake=original;}
        }""")
        p.tap("#gardenPause")
        p.tap("#gardenHome")
        print("Dead end recovery restores the last safe position and body")
        p.tap("#gardenMore")
        p.tap("#btnPlay")
        assert ev("""() => {
            for(let i=0;i<7;i++) {gameNow+=200; doStep(0,DIRS.right);}
            const pending=snakes[0].bite && hudAppleNum.textContent==="3";
            draw(gameNow,0);
            gameNow+=140; finishBite(snakes[0]); draw(gameNow,16);
            return !!pending && hudAppleNum.textContent==="2";
        }""")
        assert ev("""seq => {
            loadLevel(7);
            for (const [i,d] of seq){gameNow+=200;doStep(i,DIRS[d]);}
            let count=0;
            for(let i=0;i<40;i++){
                frameBody(lastT+16.667);
                if(lastT===lastPaint) count++;
            }
            return winner===snakes[1] && celebrated && count>=35 && won;
        }""", SOLUTION)
        assert ev("onBackKey()==='handled' && screen==='home'")
        print("Classic animation timing, player 2 celebration and exit passed")
        assert ev("""() => {
            for(const mode of ["flight","landing"]) for(let i=0;i<3;i++){
                Arcade.start(mode,i);
                for(let k=0;k<2200&&!Arcade.isResultShown();k++){
                    Arcade.step(1/60);
                    if(k%90===0) Arcade.render();
                }
                if(!Arcade.isResultShown() || Arcade.debug()[mode].lockedStars!==1) return false;
            }
            return true;
        }""")
        print("Six arcade levels render and idle runs no longer collect extra stars")
        assert not errors,errors[:5]
        browser.close()


if __name__ == "__main__":
    run()
