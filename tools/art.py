#!/usr/bin/env python3
"""Illustration pipeline: raw PNGs -> optimised WebP -> markup in the pages.

    python3 tools/art.py convert <raw_dir>   # <slug>.png -> images/art/<slug>-{700,1400}.webp
    python3 tools/art.py insert              # (re)write the illustration blocks in the pages
    python3 tools/art.py insert --check      # exit 1 if a page is out of date

Blog covers only. Raw images come from Hermes `image_generate` (provider openai-codex,
gpt-image-2-high) on the bsh server. Slugs: blog-<post>-{light,dark}. Light variants show
to non-profit visitors, dark to business. Service, industry, home and hub pages carry no
generated art: their hero already holds a product view.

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


def have(slug):
    return all((ART / f"{slug}-{w}.webp").exists() for w in WIDTHS)


def img(slug, alt, aud=None, eager=False):
    srcset = ", ".join(f"/images/art/{slug}-{w}.webp {w}w" for w in WIDTHS)
    a = f' data-aud="{aud}"' if aud else ""
    load = "" if eager else ' loading="lazy"'
    return (f'<img{a} src="/images/art/{slug}-1400.webp" srcset="{srcset}" sizes="{SIZES}" '
            f'width="1400" height="788" alt="{alt}"{load} decoding="async">')


def blog_block(name):
    s_l, s_d = f"blog-{name}-light", f"blog-{name}-dark"
    if not (have(s_l) and have(s_d)):
        return None
    inner = img(s_l, BLOGS[name], "np", eager=True) + img(s_d, BLOGS[name], "co", eager=True)
    return (f'<!-- @art -->\n        <figure class="art-card art-cover">{inner}</figure>\n'
            f'        <!-- /@art -->\n')


def place_in_article(src, block):
    m = re.search(r'<article class="card prose"[^>]*>\n', src)
    if not m:
        return None
    return src[:m.end()] + "        " + block + src[m.end():]


def strip(src):
    return BLOCK.sub("", src)


def targets():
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
