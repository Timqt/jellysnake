"""Wallet migration, reward timing, offline purchases and touch layout."""
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parents[1] / "app/src/main/assets/www/index.html").as_uri()


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        p = browser.new_page(has_touch=True, viewport={"width": 844, "height": 390})
        p.set_default_timeout(4000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("requestfailed", lambda req: errors.append(req.url))
        ev, tap = p.evaluate, p.tap

        def seed(data):
            ev("s=>localStorage.setItem('jelly_v2',JSON.stringify(s))",data)
            p.reload()

        p.goto(URL)
        seed(dict(skin="ocean",coins=9,unlocked=5,muted=True))
        assert ev("save.skin==='ocean' && save.unlocked===5 && save.coins===9 && !save.owned.length")
        tap("#welcomeCoins")
        assert ev("skinAction.disabled && skinAction.innerText.includes('1')")
        tap("[data-skin=dragon]")
        assert ev("save.coins===9 && save.skin==='ocean'")
        tap("#btnSkinBack")
        tap("#gardenPlay")
        ev("""()=>{for(let i=0;i<3;i++){
              document.querySelector('[data-go=right]').click(); Garden.frame(300);
            }
            Garden.frame(1500);Garden.frame(1500);
        }""")
        assert ev("save.coins===19 && gardenReward.innerText.includes('+10')")
        tap("#gardenHome")
        tap("#welcomeCoins")
        tap("#skinAction")
        ev("onBackKey()")
        assert ev("screen==='skin' && save.coins===19 && !save.owned.length")
        tap("#skinAction")
        tap("#buyCancel")
        assert ev("save.coins===19")
        tap("#skinAction")
        ev("""()=>{
            const original=Storage.prototype.setItem;
            Storage.prototype.setItem=()=>{throw Error('full')};
            buyConfirm.click();
            Storage.prototype.setItem=original;
        }""")
        assert ev("save.coins===19 && !save.owned.length && save.skin==='ocean'")
        tap("#skinAction")
        ev("buyConfirm.click();buyConfirm.click()")
        assert ev("save.coins===9 && save.skin==='bunny' && save.owned.join()==='bunny'")
        p.reload()
        assert ev("save.coins===9 && save.skin==='bunny' && save.owned.join()==='bunny'")
        tap("#gardenWardrobe")
        tap("#baseSkins")
        tap("[data-skin=violet]")
        tap("#fancySkins")
        tap("[data-skin=bunny]")
        assert ev("save.coins===9 && save.skin==='bunny'")
        print("Migration, garden payout, cancellation, write failure, repeat tap and saved ownership passed")

        seed(dict(skin="wizard",owned=["bunny","bunny","bad",None],coins=-10))
        assert ev("save.skin==='mint' && !save.coins && save.owned.join()==='bunny'")
        ev("loadLevel(0);win();win();showScreen('home')")
        assert ev("save.coins===10")
        ev("startLevel({...LEVELS[0],reward:999},-1);win();showScreen('home')")
        assert ev("save.coins===15")
        for m in ["flight","landing"]:
            assert ev("""m=>{
                const n=save.coins;
                Arcade.start(m,0);
                for(let j=0;j<2400 && Arcade.debug()[m].finishAt<0;j++) Arcade.step(1/60);
                const run=Arcade.debug()[m], expected=n+5+5*run.lockedStars;
                if(run.finishAt<0 || save.coins!==expected || Arcade.isResultShown()) return false;
                for(let j=0;j<180;j++) Arcade.step(1/60);
                if(!Arcade.isResultShown() || save.coins!==expected) return false;
                showScreen("home");
                return JSON.parse(localStorage.jelly_v2).coins===expected;
            }""",m)
        print("Broken save recovery and single payouts for classic, custom, flight and landing passed")

        seed(dict(skin="mint",coins=210))
        tap("#welcomeCoins")
        for w,h in [(640,320),(844,390),(1024,768),(1280,720)]:
            p.set_viewport_size(dict(width=w,height=h))
            ev("fit()")
            tap("#skinAction")
            assert ev("""()=>[...skinScreen.querySelectorAll('button,canvas,#skinHint')].every(e=>{
                const r=e.getBoundingClientRect();
                return r.top>=0 && r.bottom<=innerHeight+1 && r.left>=0 && r.right<=innerWidth+1;
            })"""),(w,h)
            tap("#buyCancel")
        for sk in ["bunny","bear","panda","royal","wizard","dragon"]:
            tap(f"[data-skin={sk}]")
            tap("#skinAction")
            tap("#buyConfirm")
            assert ev("save.skin") == sk
            tap("#btnSkinBack")
            ev("""()=>{
                loadLevel(7);draw(gameNow,16);
                for (const m of ["flight","landing"]) {
                    Arcade.start(m,0);Arcade.render();
                }
                showScreen('home');
            }""")
            tap("#homeCoins")
        p.reload()
        assert ev("save.coins===0 && save.owned.length===6 && save.skin==='dragon'")
        assert not errors, errors[:5]
        print("Four viewport sizes and all six unlocks passed")
        browser.close()


if __name__ == "__main__":
    run()
