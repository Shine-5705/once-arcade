# Records the captioned demo video from the real game in headless Chrome (Playwright video, real time).
# usage: npm run build && npx vite preview --port 4317 &   then   python3 scripts/record-demo.py
# Gameplay input comes from a script that clicks targets (stated on screen); it is not a human player.
import asyncio, glob, os, shutil, subprocess, sys
from playwright.async_api import async_playwright
BASE = os.environ.get("BASE", "http://localhost:4317/")
W, H = 1920, 1080
TMP = "/tmp/once-rec"
OUT = "media/ONCE_demo.mp4"
INIT = r"""
window.addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div'); c.id='__cur';
  c.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid rgba(255,255,255,.9);box-shadow:0 0 0 1px rgba(0,0,0,.4);pointer-events:none;z-index:99998;transition:transform .08s';
  document.body.appendChild(c);
  addEventListener('pointermove', e => { c.style.left=e.clientX+'px'; c.style.top=e.clientY+'px' }, true);
  addEventListener('pointerdown', e => { c.style.left=e.clientX+'px'; c.style.top=e.clientY+'px'; c.style.transform='scale(.6)'; setTimeout(()=>c.style.transform='',90) }, true);
});
window.cap = (t, sub) => {
  let d = document.getElementById('__cap');
  if (!d) { d = document.createElement('div'); d.id='__cap';
    d.style.cssText='position:fixed;left:50%;top:132px;transform:translateX(-50%);max-width:1400px;padding:14px 24px;border-radius:12px;background:rgba(232,237,246,.96);color:#070b16;font:600 26px/1.35 Inter,system-ui,sans-serif;z-index:99999;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.35);transition:opacity .25s';
    document.body.appendChild(d); }
  d.style.opacity = t ? 1 : 0; d.innerHTML = t ? t + (sub ? '<div style="font-weight:500;font-size:19px;color:#475569;margin-top:4px">'+sub+'</div>' : '') : '';
};
"""
CARD = """<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#070b16;color:#e8edf6;font-family:Inter,system-ui,sans-serif">
<div style="max-width:1400px;padding:60px">%s</div></body></html>"""
H1 = '<div style="font-size:30px;letter-spacing:.24em;font-weight:700;color:#8a96ad;margin-bottom:28px">%s</div>'
STATE = """() => { const o = window.__once; if (!o.game) return {screen: o.screen};
  const g = o.game, t = performance.now() - o.startedAt;
  return {screen: o.screen, phase: g.phase(t), round: g.round(t), r: o.rect, alive: g.alive(t).map(s => ({i: s.idx, x: s.x, y: s.y, b: g.isBurned(s.sigil), age: t - s.at}))} }"""

async def main():
    shutil.rmtree(TMP, ignore_errors=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--hide-scrollbars"])
        ctx = await b.new_context(viewport={"width": W, "height": H}, record_video_dir=TMP, record_video_size={"width": W, "height": H})
        await ctx.add_init_script(INIT)
        pg = await ctx.new_page()
        w = pg.wait_for_timeout
        cap = lambda t, s="": pg.evaluate("([t,s]) => window.cap(t,s)", [t, s])
        async def card(html, ms):
            await pg.set_content(CARD % html); await w(ms)

        await card(H1 % "ONCE" + '<div style="font-size:88px;font-weight:750;letter-spacing:-.03em;line-height:1.02">Hit every sigil once.<br/><span style="color:#8a96ad">Never twice.</span></div><div style="font-size:30px;color:#8a96ad;margin-top:34px">A 60-second arcade game built to run unattended at a Cloud9 booth.<br/>Category 3, Event Mini Game · built with JetBrains WebStorm</div>', 6000)
        await card(H1 % "THE PROBLEM" + '<div style="font-size:52px;font-weight:700;line-height:1.25;letter-spacing:-.02em">A booth game has about five seconds to explain itself.</div><div style="font-size:32px;color:#8a96ad;margin-top:30px;line-height:1.55">Then it has to keep a line moving, keep a fair leaderboard,<br/>run with nobody minding it, and survive venue Wi-Fi.</div>', 7500)

        await pg.goto(BASE + "?seed=2026-12-01")
        await pg.evaluate("localStorage.clear(); localStorage.setItem('once.board.v1', '[]')")
        await pg.goto(BASE + "?seed=2026-12-01"); await w(1200)
        await cap("Attract mode: a scripted bot plays a dimmed demo behind the title", "Everyone plays today's pattern, so the board is a fair comparison")
        await w(7000)
        await pg.mouse.move(380, 760); await w(300); await pg.mouse.click(380, 760)  # CTA button area
        if (await pg.evaluate("window.__once.screen")) == "attract":
            await pg.keyboard.press("Space")
        await cap("One rule, three cards. The how-to screen starts the game by itself.")
        await w(5200)
        await cap("")
        await pg.keyboard.press("Space")
        await w(300)
        await cap("Gameplay input in this video comes from a script clicking targets, not a person", "")
        clicked, said = set(), set()
        repeats_wanted = {0: 2, 1: 2, 2: 2}
        while True:
            st = await pg.evaluate(STATE)
            if st["screen"] != "play" or "alive" not in st:
                if st["screen"] == "results": break
                await w(15); continue
            r, ph, rd = st["r"], st["phase"], st["round"]
            key = f"{ph}{rd}"
            if key not in said:
                said.add(key)
                msg = {"play0": ("Game 1: hit a sigil once to burn it. Faster hits score more.", "It flies into the burn tray at the bottom"),
                       "gap0": ("Between games: your burns stay burned, 8 new sigils join", "Just like Fearless Draft, where a champion used once is gone for the series"),
                       "play1": ("Game 2: old sigils come back. Burned ones are traps.", "Hit one again: −150, the streak resets and its tray slot flashes red"),
                       "gap1": ("Game 3 is the fastest: shorter lifetimes, more traps on screen", ""),
                       "play2": ("Your eyes hunt for the few sigils you haven't used yet", "Clean streaks push the multiplier up to ×3")}.get(key)
                if msg: await cap(*msg)
            for a in st["alive"]:
                if a["i"] in clicked: continue
                fresh_ok = not a["b"] and a["age"] > 360
                trap = a["b"] and a["age"] > 420 and repeats_wanted.get(rd, 0) > 0 and ph == "play" and (a["i"] % 5 == 0)
                if fresh_ok or trap:
                    clicked.add(a["i"])
                    if trap: repeats_wanted[rd] -= 1
                    x, y = r["x"] + a["x"] * r["w"], r["y"] + a["y"] * r["h"]
                    await pg.mouse.move(x, y, steps=3); await pg.mouse.down(); await pg.mouse.up()
            await w(12)
        await cap("Results: score, title, rank today, and where the points came from", "Average reaction time is measured from the taps, not estimated")
        await w(5500)
        await cap("Three-letter arcade initials, with a blocklist for the big screen")
        for k in "SKY":
            await pg.keyboard.press(k); await w(450)
        await pg.keyboard.press("Enter"); await w(3500)
        await cap("")
        await pg.mouse.click(300, 950); await w(1500)
        await cap("Back on the start screen, the new score is on today's board", "It returns here by itself after 30 seconds idle")
        await w(4500)
        await pg.keyboard.press("Shift+O"); await w(600)
        await cap("Hidden operator panel: Shift+O or five taps in a corner", "Daily or session-code pattern · 40 s quick mode · sound · reduced motion · CSV export · clear board")
        await w(8000)
        await cap("")
        await card(H1 % "UNDER THE HOOD" + '<div style="font-size:38px;line-height:1.7"><b>Pure, seeded rules engine</b> <span style="color:#8a96ad">· same seed + same taps = same score</span><br/><b>13 tests</b> <span style="color:#8a96ad">· schedule invariants checked over 60 seeds</span><br/><b>End-to-end in real Chrome</b> <span style="color:#8a96ad">· a full series with real clicks, 0 console errors</span><br/><b>JetBrains WebStorm inspections</b> <span style="color:#8a96ad">· 24 findings → 3 false positives,<br/>including a CSS bug browsers were silently dropping</span><br/><b>No backend, offline-capable, 28 kB</b> <span style="color:#8a96ad">· original art and synthesized sound</span></div>', 11000)
        await card(H1 % "PLAY IT NOW" + '<div style="font-size:64px;font-weight:750;letter-spacing:-.02em">shine-5705.github.io/once-arcade</div><div style="font-size:32px;color:#8a96ad;margin-top:26px">Code (MIT): github.com/Shine-5705/once-arcade</div>', 5500)
        vpath = await pg.video.path()
        await ctx.close(); await b.close()
    os.makedirs("media", exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", vpath, "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-movflags", "+faststart", "-an", OUT], check=True)
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", OUT], capture_output=True, text=True).stdout.strip()
    print(OUT, d, "s", os.path.getsize(OUT) // 1024, "kB")
asyncio.run(main())
