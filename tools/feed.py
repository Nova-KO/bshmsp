#!/usr/bin/env python3
"""Generate feed.xml (RSS 2.0) from the blog posts' BlogPosting JSON-LD.

    python3 tools/feed.py          # write feed.xml
    python3 tools/feed.py --check  # exit 1 if feed.xml is out of date

Each post supplies its own headline, description, URL and datePublished, so the feed never
drifts from the page. Run it after adding or editing a post, then commit feed.xml.
"""
import datetime
import email.utils
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = "https://bshtechnologies.in"


def posts():
    out = []
    for f in sorted((ROOT / "blog").glob("*.html")):
        text = f.read_text(encoding="utf-8")
        for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>', text, re.S):
            data = json.loads(raw)
            for node in data.get("@graph", [data]):
                if node.get("@type") == "BlogPosting":
                    out.append(node)
    # a few older posts only carry dateModified; use it for the feed rather than inventing a publish date
    for n in out:
        n.setdefault("datePublished", n["dateModified"])
    out.sort(key=lambda n: (n["datePublished"], n["headline"]), reverse=True)
    return out


def rfc822(day):
    d = datetime.datetime.strptime(day, "%Y-%m-%d").replace(hour=9, tzinfo=datetime.timezone.utc)
    return email.utils.format_datetime(d)


def build():
    items = posts()
    esc = lambda s: html.escape(s, quote=False)
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
        "<channel>",
        "<title>BSH Technologies blog</title>",
        f"<link>{HOST}/blog</link>",
        "<description>Plain-language guides on managed IT, security and compliance for non-profits and growing teams in India.</description>",
        "<language>en-IN</language>",
        f"<lastBuildDate>{rfc822(items[0].get('dateModified', items[0]['datePublished']))}</lastBuildDate>",
        f'<atom:link href="{HOST}/feed.xml" rel="self" type="application/rss+xml"/>',
    ]
    for n in items:
        url = n["url"]
        lines += [
            "<item>",
            f"<title>{esc(n['headline'])}</title>",
            f"<link>{url}</link>",
            f'<guid isPermaLink="true">{url}</guid>',
            f"<pubDate>{rfc822(n['datePublished'])}</pubDate>",
            f"<category>{esc(n.get('articleSection', 'Blog'))}</category>",
            f"<description>{esc(n['description'])}</description>",
            "</item>",
        ]
    lines += ["</channel>", "</rss>", ""]
    return "\n".join(lines)


if __name__ == "__main__":
    xml = build()
    path = ROOT / "feed.xml"
    if "--check" in sys.argv:
        sys.exit(0 if path.exists() and path.read_text(encoding="utf-8") == xml else 1)
    path.write_text(xml, encoding="utf-8")
    print(f"feed.xml: {xml.count('<item>')} posts")
