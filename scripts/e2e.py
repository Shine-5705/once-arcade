# End-to-end check + screenshots. Drives the real built game in headless Chrome with real mouse clicks.
# usage: npm run build && npx vite preview --port 4317 &   then   python3 scripts/e2e.py [base_url]
# The "player" here is a script: it clicks targets it has not hit yet after ~380 ms and, on purpose,
# taps some burned ones so the penalty path is exercised. Its score is not a human benchmark.
import asyncio, sys, json
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4317/"
OUT = "docs/screenshots"
STATE = """() => { const o = window.__once; if (!o.game) return {screen: o.screen};
  const g = o.game, t = performance.now() - o.startedAt;
  return {screen: o.screen, phase: g.phase(t), r: o.rect, alive: g.alive(t).map(s => ({i: s.idx, x: s.x, y: s.y, b: g.isBurned(s.sigil), age: t - s.at}))} }"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--hide-scrollbars"])
        pg = await b.new_page(viewport={"width": 1600, "height": 900})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(BASE + "?seed=e2e-2026-12-01")
        await pg.evaluate("localStorage.clear()")
        await pg.reload()
        await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f"{OUT}/1-attract.png")
        await pg.keyboard.press("Space"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f"{OUT}/2-howto.png")
        await pg.keyboard.press("Space")
        done, shots, clicked = set(), {}, set()
        while True:
            st = await pg.evaluate(STATE)
            if st["screen"] != "play" or "alive" not in st:
                if st["screen"] == "results": break
                await pg.wait_for_timeout(20); continue
            r = st["r"]
            for a in st["alive"]:
                if a["i"] in clicked: continue
                if (not a["b"] and a["age"] > 380) or (a["b"] and a["i"] % 7 == 0 and a["age"] > 300):
                    clicked.add(a["i"])
                    await pg.mouse.click(r["x"] + a["x"] * r["w"], r["y"] + a["y"] * r["h"])
            key = st["phase"]
            if key == "intro" and "3-countdown" not in done:
                done.add("3-countdown"); await pg.screenshot(path=f"{OUT}/3-countdown.png")
            if key == "play" and len(st["alive"]) >= 3 and "4-play" not in done and len(clicked) > 30:
                done.add("4-play"); await pg.screenshot(path=f"{OUT}/4-play.png")
            if key == "gap" and "5-between-games" not in done:
                await pg.wait_for_timeout(400); done.add("5-between-games"); await pg.screenshot(path=f"{OUT}/5-between-games.png")
            await pg.wait_for_timeout(15)
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=f"{OUT}/6-results.png")
        res = {"score": await pg.inner_text(".big")}
        for k in "ZZZ": await pg.keyboard.press(k)
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/7-board.png")
        assert "ZZZ" in await pg.inner_text("#side"), "saved initials not on board"
        await pg.mouse.click(200, 800); await pg.wait_for_timeout(800)
        assert (await pg.evaluate("window.__once.screen")) == "attract"
        assert "ZZZ" in await pg.inner_text(".board"), "board not on attract screen"
        await pg.keyboard.press("Shift+O"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{OUT}/8-operator.png")
        await b.close()
        res["errors"] = errs
        print(json.dumps(res))
        if errs: sys.exit(1)
asyncio.run(main())
