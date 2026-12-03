#!/usr/bin/env python3
"""Build the minified, content-hashed CSS and JS the pages load.

    python3 tools/build_assets.py            # minify, hash, rewrite every reference, then run stamp.py
    python3 tools/build_assets.py --check    # exit 1 if a built file or a ?v= reference is out of date

Sources stay readable (css/*.css, js/*.js). Pages load the built files:

    css/site.min.css   = fonts + cumulus + unslop + the component sheets (lab, belt, receipt, ticket, flip):
                         one render-blocking request instead of eight plus Google Fonts
    js/<name>.min.js   = cumulus, swarm-build, belt, receipt

Each reference carries ?v=<hash of the built file>, so vercel.json can cache them for a year (immutable) and a changed
file still reaches visitors on the next deploy. cumulus.js loads swarm-build lazily; its built copy is given the swarm's
hashed path before minifying, so cumulus.min.js changes whenever the engine does.

Needs `npx` (esbuild is fetched on first run). Run it after editing any css/ or js/ source, then commit the output.
"""
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ESBUILD = ["npx", "--yes", "esbuild@0.24"]

CSS_BUNDLES = {
    "css/site.min.css": ["css/fonts.css", "css/cumulus.css", "css/unslop.css",
                         "css/lab.css", "css/belt.css", "css/receipt.css", "css/ticket.css", "css/flip.css"],
}
JS_FILES = {
    "js/swarm-build.min.js": "js/swarm-build.js",
    "js/belt.min.js": "js/belt.js",
    "js/receipt.min.js": "js/receipt.js",
    "js/cumulus.min.js": "js/cumulus.js",      # built last: it embeds the swarm's hashed path
}
SWARM_SRC = "'/js/swarm-build.js'"
REF = re.compile(r"(/(?:css|js)/[a-z-]+\.min\.(?:css|js))(\?v=[0-9a-f]+)?")


def minify(source, loader):
    return subprocess.run(ESBUILD + [f"--loader={loader}", "--minify", "--charset=utf8", "--legal-comments=none"],
                          input=source, capture_output=True, text=True, check=True).stdout


def short_hash(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:8]


def build():
    """Return {built path: (content, hash)} without writing anything."""
    out = {}
    for dest, sources in CSS_BUNDLES.items():
        css = "\n".join((ROOT / s).read_text() for s in sources)
        text = minify(css, "css")
        out[dest] = (text, short_hash(text))
    for dest, src in JS_FILES.items():
        source = (ROOT / src).read_text()
        if dest == "js/cumulus.min.js":
            assert SWARM_SRC in source, "cumulus.js no longer names the swarm engine"
            swarm_hash = out["js/swarm-build.min.js"][1]
            source = source.replace(SWARM_SRC, f"'/js/swarm-build.min.js?v={swarm_hash}'", 1)
        text = minify(source, "js")
        out[dest] = (text, short_hash(text))
    return out


def rewrite_refs(built):
    """Point every page and partial at the current hashed file. Returns the files that changed."""
    changed = []
    hashes = {"/" + k: v[1] for k, v in built.items()}
    targets = list(ROOT.glob("*.html")) + [p for d in ("blog", "industries", "msp", "services", "use-cases", "partials") for p in (ROOT / d).glob("*.html")]
    for p in targets:
        text = p.read_text()
        new = REF.sub(lambda m: f"{m.group(1)}?v={hashes[m.group(1)]}" if m.group(1) in hashes else m.group(0), text)
        if new != text:
            changed.append(p)
            if not CHECK:
                p.write_text(new)
    return changed


CHECK = "--check" in sys.argv

if __name__ == "__main__":
    built = build()
    stale = []
    for dest, (text, _) in built.items():
        path = ROOT / dest
        if not path.exists() or path.read_text() != text:
            stale.append(dest)
            if not CHECK:
                path.write_text(text)
    refs = rewrite_refs(built)
    for dest, (text, h) in built.items():
        print(f"{'stale ' if dest in stale else 'ok    '} {dest}  {len(text.encode()) // 1024 or 1} KB  ?v={h}")
    for p in refs:
        print(("stale ref " if CHECK else "updated ") + str(p.relative_to(ROOT)))
    if CHECK:
        sys.exit(1 if (stale or refs) else 0)
    subprocess.run([sys.executable, str(ROOT / "tools/stamp.py")], check=True, stdout=subprocess.DEVNULL)
    print("stamped pages from partials")
