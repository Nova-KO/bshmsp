#!/usr/bin/env python3
"""Illustration pipeline: raw PNGs -> optimised WebP -> markup in the pages.

    python3 tools/art.py convert <raw_dir>   # <slug>.png -> images/art/<slug>-{700,1400}.webp
    python3 tools/art.py insert              # (re)write the illustration blocks in the pages
    python3 tools/art.py insert --check      # exit 1 if a page is out of date

Raw images come from Hermes `image_generate` (provider openai-codex, gpt-image-2-high)
on the bsh server. Slugs: svc-<service>-{light,dark}, ind-<industry>, home-np, home-co,
business, blog-<post>-{light,dark}. Light variants show to non-profit visitors, dark to business.

Blocks are fenced with <!-- @art --> ... <!-- /@art --> so re-running replaces them.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ART = ROOT / "images" / "art"
WIDTHS = (700, 1400)
SIZES = "(min-width:1240px) 1176px, calc(100vw - 32px)"
BLOCK = re.compile(r"[ \t]*<!-- @art -->.*?<!-- /@art -->\n?", re.S)

SERVICES = {
    "it-support": "A headset, a laptop and a ticket card with a check mark, shown as clay-style 3D objects",
    "cybersecurity": "A shield with a check mark, a padlock and a laptop, shown as clay-style 3D objects",
    "cloud-services": "Layered clouds above server blocks and storage buckets, shown as clay-style 3D objects",
    "network-management": "A wifi router, a network switch and a small firewall wall, shown as clay-style 3D objects",
    "disaster-recovery": "A backup drive with a restore arrow, a cloud and a clock, shown as clay-style 3D objects",
    "devops-and-cloud-engineering": "Cubes moving along a pipeline into a cloud beside container boxes, shown as clay-style 3D objects",
    "compliance-readiness": "A clipboard with tick marks, a folder of documents and a padlock, shown as clay-style 3D objects",
    "identity-and-device-management": "A key, a phone with a toggle switch and a laptop with a padlock badge, shown as clay-style 3D objects",
}
INDUSTRIES = {
    "software-companies": "A laptop, stacked cubes and a branching graph of connected nodes, shown as clay-style 3D objects",
    "digital-marketing-agencies": "A megaphone, bar-chart blocks and a calendar tile, shown as clay-style 3D objects",
    "startups-and-smes": "A compact desk with two laptops, a plant, a key and a coffee cup, shown as clay-style 3D objects",
    "professional-services": "A briefcase, document folders and a locked filing cabinet, shown as clay-style 3D objects",
}
BLOGS = {
    "cloud-migration-guide-for-nonprofits": "A cloud receiving files from a stack of server boxes",
    "cybersecurity-best-practices-for-nonprofits": "A padlock on a laptop with a phishing hook deflected by a shield",
    "data-backup-strategies-nonprofits": "Two backup drives and a cloud with a circular sync arrow",
    "digital-transformation-nonprofits": "A paper folder turning into a tablet through an arc of small tiles",
    "network-management-nonprofits": "A wifi router with separate guest and staff network signals",
    "nonprofit-compliance-technology": "A clipboard with ticks, a shield and a small folder",
    "remote-work-technology-setup": "A laptop, headphones, webcam and desk lamp on a floating desk tile",
    "why-nonprofits-need-professional-it-support": "A toolbox with a laptop and a headset resting on it",
    "dpdp-act-checklist-for-small-businesses": "A clipboard with ticks, a padlock and a data cube in a case",
    "employee-onboarding-offboarding-it-checklist": "A laptop, a key being handed over and a checklist with ticks",
    "it-setup-for-digital-marketing-agencies": "A laptop, megaphone, shield and a cloud with a shared folder",
    "managed-it-vs-amc-india": "A balance scale with a wrench on one side and a monthly calendar tile on the other",
    "soc-2-readiness-for-small-software-companies-india": "A laptop, shield, evidence folders and a clipboard of ticks",
}
HOME = {
    "home-np": "A laptop, a shield, a cloud and a small community building block joined by thin lines, shown as clay-style 3D objects",
    "home-co": "A laptop, a pipeline of cubes, a shield and a cloud joined by glowing lines, shown as clay-style 3D objects",
    "business": "A ring of connected tiles showing a laptop, a cloud, a shield, a key and a server, shown as clay-style 3D objects",
}


def have(slug):
    return all((ART / f"{slug}-{w}.webp").exists() for w in WIDTHS)


def img(slug, alt, aud=None, eager=False):
    srcset = ", ".join(f"/images/art/{slug}-{w}.webp {w}w" for w in WIDTHS)
    a = f' data-aud="{aud}"' if aud else ""
    load = "" if eager else ' loading="lazy"'
    return (f'<img{a} src="/images/art/{slug}-1400.webp" srcset="{srcset}" sizes="{SIZES}" '
            f'width="1400" height="788" alt="{alt}"{load} decoding="async">')


def banner(inner, label):
    return (f'  <!-- @art -->\n  <section class="wrap art-sec" aria-label="{label}">\n'
            f'    <figure class="art-card">{inner}</figure>\n  </section>\n  <!-- /@art -->\n')


def service_block(name):
    s_l, s_d = f"svc-{name}-light", f"svc-{name}-dark"
    if not (have(s_l) and have(s_d)):
        return None
    alt = SERVICES[name]
    return banner(img(s_l, alt, "np") + img(s_d, alt, "co"), "Illustration")


def single_block(slug, alt):
    return banner(img(slug, alt), "Illustration") if have(slug) else None


def pair_block(np_slug, co_slug, alt_np, alt_co):
    if not (have(np_slug) and have(co_slug)):
        return None
    return banner(img(np_slug, alt_np, "np") + img(co_slug, alt_co, "co"), "Illustration")


def blog_block(name):
    s_l, s_d = f"blog-{name}-light", f"blog-{name}-dark"
    if not (have(s_l) and have(s_d)):
        return None
    inner = img(s_l, BLOGS[name], "np", eager=True) + img(s_d, BLOGS[name], "co", eager=True)
    return (f'<!-- @art -->\n        <figure class="art-card art-cover">{inner}</figure>\n'
            f'        <!-- /@art -->\n')


def place_after_hero(src, block):
    """Insert the banner after the first </section> that follows the hero section."""
    m = re.search(r'<section class="wrap (?:hero|hero-wide)[^"]*"', src)
    if not m:
        return None
    end = src.index("</section>", m.end()) + len("</section>\n")
    return src[:end] + block + src[end:]


def place_in_article(src, block):
    m = re.search(r'<article class="card prose"[^>]*>\n', src)
    if not m:
        return None
    return src[:m.end()] + "        " + block + src[m.end():]


def strip(src):
    return BLOCK.sub("", src)


def targets():
    for n in SERVICES:
        yield ROOT / f"services/{n}.html", service_block(n), place_after_hero
    for n, alt in INDUSTRIES.items():
        yield ROOT / f"industries/{n}.html", single_block(f"ind-{n}", alt), place_after_hero
    yield ROOT / "index.html", pair_block("home-np", "home-co", HOME["home-np"], HOME["home-co"]), place_after_hero
    yield ROOT / "business.html", single_block("business", HOME["business"]), place_after_hero
    for n in BLOGS:
        yield ROOT / f"blog/{n}.html", blog_block(n), place_in_article


def insert(check):
    stale = 0
    for path, block, place in targets():
        if block is None or not path.is_file():
            print(f"skip   {path.relative_to(ROOT)} (images or page missing)")
            continue
        src = path.read_text()
        base = strip(src)
        # blog posts that used a hotlinked photo get it replaced by the generated cover
        base = re.sub(r'[ \t]*<figure class="photo cover">.*?</figure>\n?', "", base, flags=re.S) if place is place_in_article else base
        out = place(base, block)
        if out is None:
            print(f"FAIL   {path.relative_to(ROOT)} (no anchor)")
            stale += 1
            continue
        if out != src:
            stale += 1
            if not check:
                path.write_text(out)
            print(("stale  " if check else "wrote  ") + str(path.relative_to(ROOT)))
    sys.exit(1 if (check and stale) else 0)


def convert(raw):
    from PIL import Image
    ART.mkdir(parents=True, exist_ok=True)
    for png in sorted(pathlib.Path(raw).glob("*.png")):
        slug = png.stem
        if slug.startswith("test"):
            continue
        im = Image.open(png).convert("RGB")
        for w in WIDTHS:
            h = round(im.height * w / im.width)
            im.resize((w, h), Image.LANCZOS).save(ART / f"{slug}-{w}.webp", "WEBP", quality=80, method=6)
        print(f"ok     {slug} ({(ART / f'{slug}-1400.webp').stat().st_size // 1024} KB at 1400w)")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "convert" and len(sys.argv) > 2:
        convert(sys.argv[2])
    elif cmd == "insert":
        insert("--check" in sys.argv)
    else:
        print(__doc__)
        sys.exit(2)
