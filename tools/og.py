#!/usr/bin/env python3
"""Generate 1200x630 social preview images, one per public page, into images/og/.

    python3 tools/og.py                 # every public page (skips files that are up to date)
    python3 tools/og.py --force         # regenerate everything
    python3 tools/og.py services/it-support.html

The card reads the page <title> and meta description, so re-run it after copy changes.
Slug = page path with slashes turned into dashes (services/it-support -> services-it-support,
index -> home). Uses headless Chrome; needs network once for the Figtree font.
"""
import html
import pathlib
import re
import subprocess
import sys
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "images" / "og"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SKIP = {"partials", "sanity-cms", "node_modules", ".git", "tools", "includes"}
NON_PUBLIC = {"admin-login.html", "admin-dashboard.html", "admin-jobs.html", "analytics-setup.html",
              "test-contact-form.html", "404.html", "job-detail.html"}
KIND = (("services/", "Service"), ("industries/", "Industry"), ("blog/", "Guide"),
        ("msp/", "Local IT support"), ("use-cases/", "Use case"))

CARD = """<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;700;800&display=swap">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#ECECEA;font-family:"Figtree",system-ui,sans-serif;color:#141414;padding:48px}
.card{width:100%;height:100%;background:#FBFBFA;border-radius:40px;padding:56px 64px;display:flex;flex-direction:column;
  box-shadow:0 1px 2px rgba(20,20,20,.03),0 20px 48px -12px rgba(28,25,23,.12)}
.top{display:flex;align-items:center;justify-content:space-between}
.top img{height:52px}
.chip{font-size:22px;font-weight:700;color:#625F5B;background:#F4F4F2;padding:10px 22px;border-radius:999px;
  box-shadow:inset 0 2px 6px rgba(20,20,20,.10),inset 0 -1px 1px rgba(255,255,255,.7)}
h1{font-size:@size@px;line-height:1.04;font-weight:800;letter-spacing:-.03em;margin-top:auto;max-width:980px}
p{font-size:28px;line-height:1.35;color:#625F5B;margin-top:22px;max-width:960px;font-weight:500}
.foot{margin-top:30px;display:flex;align-items:center;gap:14px;font-size:24px;font-weight:700}
.dot{width:14px;height:14px;border-radius:50%;background:#0F45CF}
</style>
<div class="card">
  <div class="top"><img src="file://@logo@" alt=""><span class="chip">@kind@</span></div>
  <h1>@title@</h1>
  <p>@desc@</p>
  <div class="foot"><span class="dot"></span>bshtechnologies.in</div>
</div>"""


def slug_for(rel):
    s = rel.as_posix()
    if s == "index.html":
        return "home"
    return re.sub(r"(/index)?\.html$", "", s).replace("/", "-")


def pages(only):
    if only:
        return [pathlib.Path(o).resolve() for o in only]
    return [p for p in sorted(ROOT.rglob("*.html"))
            if not (SKIP & set(p.relative_to(ROOT).parts)) and p.name not in NON_PUBLIC]


def meta(src, name):
    m = re.search(r'<meta[^>]+name="%s"[^>]+content="([^"]*)"' % name, src)
    return html.unescape(m.group(1)) if m else ""


def render(page, force):
    rel = page.relative_to(ROOT)
    out = OUT / (slug_for(rel) + ".png")
    if out.exists() and not force and out.stat().st_mtime >= page.stat().st_mtime:
        return "skip", out
    src = page.read_text()
    t = re.search(r"<title>(.*?)</title>", src, re.S)
    title = html.unescape(re.sub(r"\s+", " ", t.group(1)).strip()) if t else "BSH Technologies"
    title = re.sub(r"\s*[|\-]\s*BSH Technologies\s*$", "", title)
    desc = meta(src, "description")
    if len(desc) > 150:
        desc = desc[:147].rsplit(" ", 1)[0] + "..."
    kind = next((k for p, k in KIND if rel.as_posix().startswith(p)), "BSH Technologies")
    if rel.as_posix() == "business.html":
        kind = "For businesses"
    size = 76 if len(title) <= 38 else 64 if len(title) <= 55 else 54
    doc = CARD
    for key, val in (("size", str(size)), ("logo", str(ROOT / "images" / "bsh-logo.png")),
                     ("kind", html.escape(kind)), ("title", html.escape(title)), ("desc", html.escape(desc))):
        doc = doc.replace("@" + key + "@", val)
    with tempfile.TemporaryDirectory() as d:
        f = pathlib.Path(d) / "card.html"
        f.write_text(doc)
        OUT.mkdir(parents=True, exist_ok=True)
        if out.exists():
            out.unlink()
        proc = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                                 f"--user-data-dir={d}/prof", "--window-size=1200,630", "--virtual-time-budget=6000",
                                 f"--screenshot={out}", f"file://{f}"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(80):
            if out.exists() and out.stat().st_size > 0:
                time.sleep(0.4)
                break
            time.sleep(0.5)
        proc.kill()
    return ("ok" if out.exists() else "FAILED"), out


def main():
    force = "--force" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    ok = bad = 0
    for p in pages(only):
        status, out = render(p, force)
        print(f"{status:6} {out.relative_to(ROOT)}")
        bad += status == "FAILED"
        ok += status == "ok"
    print(f"generated {ok}, failed {bad}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
