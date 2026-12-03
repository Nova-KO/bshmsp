#!/usr/bin/env python3
"""Page-level SEO and copy checks for the BSH site.

    python3 tools/seo_check.py                    # every public page
    python3 tools/seo_check.py services/it-support.html blog/x.html
    python3 tools/seo_check.py --strict industries/*.html   # warnings fail too
    python3 tools/seo_check.py --json             # machine-readable

Errors (exit 1): missing or malformed title/description/canonical/H1, broken
JSON-LD, HowTo markup, em or en dashes in copy, broken internal links, images
without alt text, descriptions that restate the title.
Warnings: length bands, banned vocabulary, word-count floors, title-case
headings, curly quotes, thin internal linking, FAQPage on audience-varying pages.

Audience variants (data-aud="np" | "co") are checked per audience: each audience
must see exactly one H1 and must meet the word floor on its own.
"""
import json
import pathlib
import re
import sys
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST = "https://bshtechnologies.in"
SKIP = {"partials", "sanity-cms", "node_modules", ".git", "tools", "includes"}
NON_PUBLIC = {"admin-login.html", "admin-dashboard.html", "admin-jobs.html",
              "analytics-setup.html", "test-contact-form.html", "404.html"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta",
        "param", "source", "track", "wbr"}

TITLE_BAND = (50, 60)
DESC_BAND = (130, 155)

# floors are topical-coverage minimums, not targets (seo-content)
WORD_FLOORS = (
    ("blog/", 1200), ("services/", 700), ("industries/", 700), ("business.html", 700),
    ("msp/", 450), ("use-cases/", 400), ("index.html", 450),
)

BANNED = [
    r"empower\w*", r"seamless\w*", r"robust", r"cutting[- ]edge", r"state[- ]of[- ]the[- ]art",
    r"world[- ]class", r"best[- ]in[- ]class", r"holistic\w*", r"unlock\w*", r"elevate\w*",
    r"streamlin\w*", r"leverag\w*", r"game[- ]chang\w*", r"delve\w*", r"pivotal", r"tapestry",
    r"testament", r"vibrant", r"in today'?s (digital|fast[- ]paced|modern)", r"mission[- ]critical",
    r"next[- ]level", r"unparalleled", r"peace of mind", r"tailored (solutions|to)",
    r"we pride ourselves", r"passionate about", r"synerg(?!yscape)\w*", r"end[- ]to[- ]end solutions?",
    r"one[- ]stop[- ]shop", r"ever[- ]evolving", r"rapidly evolving",
]
BANNED_RE = re.compile(r"\b(" + "|".join(BANNED) + r")\b", re.I)
PATTERNS = [
    (re.compile(r"\bnot (only|just|merely)\b[^.]{0,80}\bbut( also)?\b", re.I), "'not just X but Y' construction"),
    (re.compile(r"\bit'?s not [^.]{3,60}, it'?s\b", re.I), "'it's not X, it's Y' construction"),
    (re.compile(r"\b(here'?s the thing|let'?s be honest|honestly\?|real talk)\b", re.I), "fake-candid opener"),
    (re.compile(r"\b(let'?s dive in|without further ado|in conclusion)\b", re.I), "announcement filler"),
]
DASH_RE = re.compile("[—–]|\\s--\\s")
CURLY_RE = re.compile("[‘’“”]")


class Page(HTMLParser):
    """Collect visible text and structure, filtered to one audience."""

    def __init__(self, audience):
        super().__init__(convert_charrefs=True)
        self.audience = audience
        self.stack = []          # (tag, skipping)
        self.text = []
        self.h1 = []
        self.headings = []       # (level, text)
        self.links = []          # (href, text)
        self.images = []         # attrs dict
        self.jsonld = []
        self._buf = None
        self._buf_tag = None
        self._ld = None

    def skipping(self):
        return any(s for _, s in self.stack)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("type") == "application/ld+json":
            self._ld = []
        skip = tag in ("script", "style", "noscript", "template", "svg")
        cls = a.get("class", "")
        if (tag == "header" and "site-head" in cls) or (tag == "footer" and "site-foot" in cls):
            skip = True   # shared chrome is checked once via the partials, not per page
        aud = a.get("data-aud")
        if aud in ("np", "co") and aud != self.audience:
            skip = True
        if tag not in VOID:
            self.stack.append((tag, skip))
        if self.skipping() and self._ld is None:
            return
        if tag == "img":
            self.images.append(a)
        if tag in ("h1", "h2", "h3", "h4", "a"):
            self._buf, self._buf_tag = [], (tag, a)

    def handle_endtag(self, tag):
        if tag == "script" and self._ld is not None:
            raw = "".join(self._ld).strip()
            self.jsonld.append(raw)
            self._ld = None
        if self._buf is not None and self._buf_tag and self._buf_tag[0] == tag:
            text = re.sub(r"\s+", " ", "".join(self._buf)).strip()
            t, a = self._buf_tag
            if t == "h1":
                self.h1.append(text)
            elif t in ("h2", "h3", "h4"):
                self.headings.append((int(t[1]), text))
            elif t == "a":
                self.links.append((a.get("href", ""), text))
            self._buf, self._buf_tag = None, None
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        if self._ld is not None:
            self._ld.append(data)
            return
        if self.skipping():
            return
        self.text.append(data)
        if self._buf is not None:
            self._buf.append(data)


def public_pages(only):
    if only:
        return [pathlib.Path(o).resolve() for o in only]
    out = []
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT)
        if SKIP & set(rel.parts) or rel.name in NON_PUBLIC:
            continue
        out.append(p)
    return out


def clean_url(rel):
    s = str(rel).replace("\\", "/")
    if s == "index.html":
        return HOST + "/"
    if s.endswith("/index.html"):
        return HOST + "/" + s[:-len("/index.html")]     # directory hub: /services (vercel.json trailingSlash:false redirects /services/ here)
    return HOST + "/" + re.sub(r"\.html$", "", s)


def meta(src, name=None, prop=None):
    if prop:
        m = re.search(r'<meta[^>]+property="%s"[^>]+content="([^"]*)"' % re.escape(prop), src) or \
            re.search(r'<meta[^>]+content="([^"]*)"[^>]+property="%s"' % re.escape(prop), src)
    else:
        m = re.search(r'<meta[^>]+name="%s"[^>]+content="([^"]*)"' % re.escape(name), src) or \
            re.search(r'<meta[^>]+content="([^"]*)"[^>]+name="%s"' % re.escape(name), src)
    return m.group(1) if m else None


def planned():
    f = ROOT / "tools" / "planned-urls.txt"
    if not f.is_file():
        return set()
    return {l.strip() for l in f.read_text().splitlines() if l.strip() and not l.startswith("#")}


def local_target(href):
    """Map an internal href to a file path, or None if external/anchor."""
    if not href or href.startswith(("#", "mailto:", "tel:", "javascript:", "http://", "https://", "//")):
        if href.startswith(HOST):
            href = href[len(HOST):] or "/"
        else:
            return None
    path = href.split("#")[0].split("?")[0]
    if not path.startswith("/"):
        return "relative"
    if path == "/":
        return ROOT / "index.html"
    p = path.strip("/")
    for cand in (ROOT / (p + ".html"), ROOT / p, ROOT / p / "index.html"):
        if cand.is_file():
            return cand
    return False


def title_case_heading(text):
    words = [w for w in re.findall(r"[A-Za-z][A-Za-z'&-]*", text)]
    if len(words) < 4:
        return False
    small = {"a", "an", "the", "and", "or", "of", "in", "on", "for", "to", "with", "at", "by", "vs"}
    caps = [w for w in words[1:] if w[0].isupper() and w.lower() not in small]
    return len(caps) >= max(3, int(0.6 * (len(words) - 1)))


def check(path):
    rel = path.relative_to(ROOT)
    src = path.read_text()
    res = {"page": str(rel), "errors": [], "warnings": [], "info": {}}
    E, W = res["errors"].append, res["warnings"].append

    title = re.search(r"<title>(.*?)</title>", src, re.S)
    title = re.sub(r"\s+", " ", title.group(1)).strip() if title else ""
    desc = meta(src, name="description") or ""
    res["info"]["title_len"], res["info"]["desc_len"] = len(title), len(desc)
    if not title:
        E("missing <title>")
    elif not TITLE_BAND[0] <= len(title) <= TITLE_BAND[1]:
        W(f"title is {len(title)} chars (aim {TITLE_BAND[0]}-{TITLE_BAND[1]})")
    if not desc:
        E("missing meta description")
    elif not DESC_BAND[0] <= len(desc) <= DESC_BAND[1]:
        W(f"description is {len(desc)} chars (aim {DESC_BAND[0]}-{DESC_BAND[1]})")
    if title and desc:
        head = re.sub(r"\W+", " ", title.split("|")[0]).strip().lower()
        if head and re.sub(r"\W+", " ", desc).strip().lower().startswith(head):
            E("description opens by repeating the title")
    for ch, label in ((DASH_RE, "title/description"),):
        if ch.search(title + " " + desc):
            E(f"dash in {label}")

    canon = re.findall(r'<link[^>]+rel="canonical"[^>]+href="([^"]*)"', src)
    expected = clean_url(rel)
    if len(canon) != 1:
        E(f"{len(canon)} canonical tags (need exactly 1)")
    elif canon[0] != expected and "noindex" not in (meta(src, name="robots") or ""):
        E(f"canonical {canon[0]} != {expected}")
    for p in ("og:title", "og:description", "og:image", "og:url"):
        if not meta(src, prop=p):
            W(f"missing {p}")
    ogi = meta(src, prop="og:image")
    if ogi:
        if not ogi.startswith(HOST + "/"):
            E("og:image is not an absolute bshtechnologies.in URL")
        elif not (ROOT / ogi[len(HOST) + 1:]).is_file():
            (W if "/images/og/" in ogi else E)(f"og:image file missing: {ogi}")
    if "bshmsp-lovat" in src or "meetjamie" in src.lower():
        E("template/staging host reference left in page")

    # JSON-LD
    audiences = ("np", "co") if re.search(r'data-aud="(np|co)"', src) else ("both",)
    first = None
    for aud in audiences:
        p = Page(aud)
        p.feed(src)
        if first is None:
            first = p
        res["info"]["h1_" + aud] = len(p.h1)
        if len(p.h1) != 1:
            E(f"{len(p.h1)} H1 elements visible for audience '{aud}' (need 1)")
        text = re.sub(r"\s+", " ", " ".join(p.text)).strip()
        words = len(re.findall(r"[A-Za-z0-9'&-]+", text))
        res["info"]["words_" + aud] = words
        floor = next((f for k, f in WORD_FLOORS if rel.as_posix().startswith(k) or rel.as_posix() == k), None)
        if floor and words < floor:
            W(f"{words} words for '{aud}' view (floor {floor})")
        if DASH_RE.search(text):
            n = len(DASH_RE.findall(text))
            E(f"{n} em/en dash(es) in '{aud}' copy")
        if CURLY_RE.search(text):
            W(f"curly quotes in '{aud}' copy")
        hits = sorted({m.group(0).lower() for m in BANNED_RE.finditer(text)})
        if hits:
            W(f"banned vocabulary in '{aud}' copy: {', '.join(hits)}")
        for rx, label in PATTERNS:
            if rx.search(text):
                W(f"{label} in '{aud}' copy")
        for lvl, h in p.headings:
            if title_case_heading(h):
                W(f"title-case heading: {h[:60]}")
        # links
        internal = 0
        for href, atext in p.links:
            tgt = local_target(href)
            if tgt is None:
                continue
            internal += 1
            if tgt is False:
                bare = "/" + href.replace(HOST, "").split("#")[0].split("?")[0].strip("/")
                if bare in planned():
                    W(f"link to planned page not built yet: {bare}")
                else:
                    E(f"broken internal link: {href}")
            if atext.lower() in ("click here", "read more", "here", "learn more") and "learn more" != atext.lower():
                W(f"vague anchor text: '{atext}'")
        per1k = internal / max(words, 1) * 1000
        res["info"]["links_" + aud] = internal
        if words > 300 and per1k < 2 and not rel.as_posix().startswith(("career", "job-detail")):
            W(f"thin internal linking for '{aud}': {internal} links / {words} words")
        for im in p.images:
            if "alt" not in im:
                E(f"image without alt: {im.get('src', '?')[:50]}")
            if not (im.get("width") and im.get("height")):
                W(f"image without width/height: {im.get('src', '?')[:50]}")

    types = []
    for raw in (first.jsonld if first else []):
        try:
            data = json.loads(raw)
        except Exception as ex:
            E(f"invalid JSON-LD: {ex}")
            continue
        items = data if isinstance(data, list) else data.get("@graph", [data])
        for it in items:
            t = it.get("@type")
            types.extend(t if isinstance(t, list) else [t])
        if '"@context"' not in raw:
            E("JSON-LD block without @context")
        for u in re.findall(r'"(?:url|@id|logo|image)"\s*:\s*"([^"]+)"', raw):
            if u.startswith("http") and not u.startswith(HOST) and "linkedin.com" not in u and "bshtech.net" not in u:
                W(f"JSON-LD points off-site: {u[:60]}")
    res["info"]["schema"] = sorted({t for t in types if t})
    if "HowTo" in types:
        E("HowTo schema is deprecated")
    if "FAQPage" in types and len(audiences) > 1:
        W("FAQPage JSON-LD on a page whose FAQs vary by audience (markup can't mirror both)")
    res["errors"] = list(dict.fromkeys(res["errors"]))
    planned_hits = [w for w in res["warnings"] if w.startswith("link to planned page")]
    rest = [w for w in dict.fromkeys(res["warnings"]) if not w.startswith("link to planned page")]
    if planned_hits:
        names = sorted({w.rsplit(": ", 1)[1] for w in planned_hits})
        rest.append(f"{len(names)} link(s) to planned pages not built yet: {', '.join(names)}")
    res["warnings"] = rest
    return res


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    strict, as_json = "--strict" in sys.argv, "--json" in sys.argv
    results = [check(p) for p in public_pages(args)]

    # duplicate metadata across the set
    seen = {}
    for r in results:
        src = (ROOT / r["page"]).read_text()
        t = re.search(r"<title>(.*?)</title>", src, re.S)
        d = meta(src, name="description")
        for k, v in (("title", t.group(1).strip() if t else None), ("description", d)):
            if v:
                seen.setdefault((k, v), []).append(r["page"])
    for (k, v), pages in seen.items():
        if len(pages) > 1:
            for r in results:
                if r["page"] in pages:
                    r["errors"].append(f"duplicate {k} shared with {', '.join(p for p in pages if p != r['page'])}")

    if as_json:
        print(json.dumps(results, indent=2))
    else:
        bad = 0
        for r in results:
            fail = r["errors"] or (strict and r["warnings"])
            bad += bool(fail)
            tag = "FAIL" if fail else ("warn" if r["warnings"] else " ok ")
            print(f"[{tag}] {r['page']}")
            for e in r["errors"]:
                print(f"       error: {e}")
            for w in r["warnings"]:
                print(f"       warn:  {w}")
        print(f"\n{len(results)} page(s), {bad} failing"
              f" ({sum(len(r['errors']) for r in results)} errors, "
              f"{sum(len(r['warnings']) for r in results)} warnings)")
    sys.exit(1 if any(r["errors"] or (strict and r["warnings"]) for r in results) else 0)


if __name__ == "__main__":
    main()
