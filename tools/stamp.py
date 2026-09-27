#!/usr/bin/env python3
"""Stamp shared partials into every public page.

Each page carries marker pairs; the content between them is replaced with the
matching file from partials/. Edit the partial, run this script, commit the
result. No runtime fetch, no build step on Vercel.

    <!-- @head -->   ... <!-- /@head -->     -> partials/head.html
    <!-- @header --> ... <!-- /@header -->   -> partials/header.html
    <!-- @footer --> ... <!-- /@footer -->   -> partials/footer.html

Usage:  python3 tools/stamp.py          (stamp in place)
        python3 tools/stamp.py --check  (exit 1 if any page is stale)
        python3 tools/stamp.py a.html b.html  (stamp only these pages)
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PARTIALS = ("head", "header", "footer")
SKIP_DIRS = {"partials", "includes", "sanity-cms", "node_modules", ".git", "tools"}


def pages(only=None):
    if only:
        yield from (pathlib.Path(o).resolve() for o in only)
        return
    for p in sorted(ROOT.rglob("*.html")):
        if SKIP_DIRS.intersection(p.relative_to(ROOT).parts):
            continue
        yield p


def stamp(text, name, body):
    pattern = re.compile(r"(<!-- @%s -->)(.*?)(<!-- /@%s -->)" % (name, name), re.S)
    return pattern.sub(lambda m: m.group(1) + "\n" + body.rstrip() + "\n" + m.group(3), text)


def main():
    check = "--check" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    bodies = {n: (ROOT / "partials" / f"{n}.html").read_text() for n in PARTIALS}
    stale = []
    for page in pages(only):
        original = page.read_text()
        if "<!-- @header -->" not in original:
            continue
        updated = original
        for name, body in bodies.items():
            updated = stamp(updated, name, body)
        if updated != original:
            stale.append(page.relative_to(ROOT))
            if not check:
                page.write_text(updated)
    verb = "stale" if check else "stamped"
    for p in stale:
        print(f"{verb}: {p}")
    print(f"{len(stale)} page(s) {verb}.")
    return 1 if (check and stale) else 0


if __name__ == "__main__":
    sys.exit(main())
