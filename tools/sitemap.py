#!/usr/bin/env python3
"""Generate sitemap.xml from the HTML pages.

    python3 tools/sitemap.py          # write sitemap.xml
    python3 tools/sitemap.py --check  # exit 1 if sitemap.xml is out of date

Rules (Google sitemap guidance):
  * only indexable pages: no noindex, canonical must equal the page's own URL
  * <lastmod> is the date of the last git commit touching the file, falling back
    to today for files not committed yet, so it reflects real changes
  * <priority> and <changefreq> are ignored by Google, so they are left out
"""
import datetime
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = "https://bshtechnologies.in"
SKIP = {"partials", "sanity-cms", "node_modules", ".git", "tools", "includes"}
NON_PUBLIC = {"admin-login.html", "admin-dashboard.html", "admin-jobs.html",
              "analytics-setup.html", "test-contact-form.html", "404.html", "job-detail.html"}


def url_for(rel):
    s = rel.as_posix()
    if s == "index.html":
        return HOST + "/"
    if s.endswith("/index.html"):
        return HOST + "/" + s[:-len("/index.html")]     # directory hub: /services (vercel.json trailingSlash:false redirects /services/ here)
    return HOST + "/" + re.sub(r"\.html$", "", s)


def lastmod(rel):
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(rel)],
                             cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        if out:
            return out
    except Exception:
        pass
    return datetime.date.today().isoformat()


def pages():
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT)
        if SKIP & set(rel.parts) or rel.name in NON_PUBLIC:
            continue
        src = p.read_text()
        robots = re.search(r'<meta[^>]+name="robots"[^>]+content="([^"]*)"', src)
        if robots and "noindex" in robots.group(1).lower():
            continue
        canon = re.search(r'<link[^>]+rel="canonical"[^>]+href="([^"]*)"', src)
        if canon and canon.group(1) != url_for(rel):
            continue    # duplicate pointing elsewhere
        yield rel


def build():
    rels = sorted(pages(), key=lambda r: (r.as_posix() != "index.html", r.as_posix()))
    rows = [f"  <url><loc>{url_for(r)}</loc><lastmod>{lastmod(r)}</lastmod></url>" for r in rels]
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(rows) + "\n</urlset>\n"), len(rels)


def main():
    xml, n = build()
    target = ROOT / "sitemap.xml"
    if "--check" in sys.argv:
        stale = (not target.is_file()) or target.read_text() != xml
        print("sitemap.xml is " + ("out of date" if stale else "current") + f" ({n} URLs)")
        sys.exit(1 if stale else 0)
    target.write_text(xml)
    print(f"wrote sitemap.xml ({n} URLs)")


if __name__ == "__main__":
    main()
