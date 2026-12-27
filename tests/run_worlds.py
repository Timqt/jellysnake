"""Check offline world art, touch targets and navigation in Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

WWW = Path(__file__).resolve().parents[1] / "app/src/main/assets/www"
SCENES = {"classic": ["classic"] * 14,
          "flight": ["flight", "flight", "night"],
          "landing": ["meadow", "landing", "night"]}


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(has_touch=True)
        page.set_default_timeout(4000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("requestfailed", lambda req: errors.append(req.url))
        page.goto((WWW / "index.html").as_uri())
        ev = page.evaluate
        tap = page.tap
        tap("#gardenMore")
        assert ev("""async () => {
            for (const key of ["cast","items","classic","flight","landing","night","meadow"]) {
                const im = new Image();
                im.src = "assets/worlds/" + key + ".webp";
                await im.decode();
                if (im.naturalWidth < 1200) return false;
            }
            return true;
        }""")

        def visible_inside(selector):
            assert ev("""selector => {
                const bounds = wrap.getBoundingClientRect();
                const targets = Array.from(document.querySelectorAll(selector))
                    .map(el=>el.getBoundingClientRect()).filter(r=>r.width>0);
                return targets.length>0 && targets.every(r =>
                    r.x>=bounds.x-1 && r.right<=bounds.right+1 &&
                    r.y>=bounds.y-1 && r.bottom<=bounds.bottom+1);
            }""", selector), selector

        for w,h in [(640,320), (844,390), (1280,720), (1024,768)]:
            page.set_viewport_size({"width": w, "height": h})
            ev("fit()")
            for mode in SCENES:
                tap(f"[data-mode={mode}]")
                visible_inside("#homeScreen button")
                assert ev("wrap.dataset.world") == mode
                tap("#btnHelp")
                visible_inside(".guide, #btnHelpBack")
                assert page.locator(".instructions:visible").count() == 1
                tap("#btnHelpBack")
                tap("#btnPlay")
                visible_inside("#gameUI button, #arcadeUI button")
                tap("#btnPause" if mode == "classic" else "#arcPause")
                visible_inside("#pauseScreen .overlay-card")
                tap("#btnResume")
                assert not ev("paused")
                tap("#btnPause" if mode == "classic" else "#arcPause")
                tap("#btnPauseHome")
                assert ev("screen==='home' && Arcade.getHomeMode()") == mode
            print("Navigation and bounds passed", w, h)
        for mode, scenes in SCENES.items():
            tap(f"[data-mode={mode}]")
            for i, scene in enumerate(scenes):
                if mode == "classic":
                    ev("i => {loadLevel(i);draw(gameNow,16)}", i)
                else:
                    ev("""args => {
                        Arcade.start(...args);
                        for(let j=0;j<230;j++) Arcade.step(1/60);
                        Arcade.render();
                    }""", [mode, i])
                assert ev("stage.dataset.scene") == scene
                visible_inside("#gameUI button, #arcadeUI button")
            if mode != "classic":
                ev("for(let j=0;j<3000&&!Arcade.isResultShown();j++) Arcade.step(1/60)")
                visible_inside("#arcResult .overlay-card,#arcResIco")
                tap("#arcResReplay")
                assert ev("!Arcade.isResultShown() && Arcade.isActive()")
            ev("showScreen('home')")
        tap("#moreBack")
        assert ev("screen==='welcome' && !stage.dataset.scene")
        assert not errors, errors[:5]
        print("All 20 levels rendered. Scene and result checks passed.")
        browser.close()


if __name__ == "__main__":
    run()
