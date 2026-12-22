#!/usr/bin/env python3
"""Turn a Kiwix ZIM file into gzipped pages the kinderweb encyclopedia can read.

The ESP32 can't open ZIM files itself (they need megabytes of RAM to
decompress), so this runs on a PC and writes plain files to the SD card:

  www/wiki/meta.json.gz        source name, date, licence, counts
  www/wiki/cards.json.gz       a one-line summary and first picture per article (build_wiki_cards.py)
  www/wiki/index.json.gz       {"t": [titles...], "r": [[redirect, n]...]}
  www/wiki/wiki.pack           every article and picture in one file (wiki_pack.py), as:
    a/<xx>/<n>.html.gz         article n as a cleaned-up HTML fragment
    m/<xx>/<n>.<ext>           pictures, shared between articles

<xx> is n % 256 in hex. The articles are written as folders first, then packed, because
thousands of small files copy onto an SD card very slowly. The web server sends <name>.gz
with Content-Encoding: gzip whenever <name> is asked for, so the browser unpacks everything
itself. Pass --no-pack to keep the folders.

Default source is Vikidia (en.vikidia.org, written for ages 8-13):
  https://download.kiwix.org/zim/vikidia/vikidia_en_all_maxi_<date>.zim
Other MediaWiki ZIMs made by mwoffliner work too (for example
Wikipedia for Schools or Simple English Wikipedia).

Needs: pip install libzim beautifulsoup4
Usage: python3 tools/import_zim.py vikidia_en_all_maxi_2026-12.zim [--out sd/www/wiki]
"""
import argparse
import gzip
import html
import json
import os
import posixpath
import re
import shutil
import sys
import time
import urllib.parse

from bs4 import BeautifulSoup, Comment, NavigableString
from libzim.reader import Archive

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wiki_text import clean_templates  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MARKER = 'kinderweb-wiki'
OLD_MARKER = 'kinternet-wiki'  # folders made before the rename to kinderweb

KEEP = {
    'p', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'b', 'strong', 'i', 'em', 'u',
    's', 'sub', 'sup', 'br', 'hr', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
    'figure', 'figcaption', 'img', 'a', 'blockquote', 'small', 'code', 'pre', 'abbr', 'div', 'q', 'kbd',
}
DROP_TAGS = {'script', 'style', 'link', 'meta', 'noscript', 'iframe', 'object', 'embed', 'video', 'audio',
             'form', 'input', 'button', 'select', 'textarea', 'svg', 'math', 'h1', 'map', 'area'}
DROP_SEL = ['.mw-editsection', '.multi-banner', '.navbox', '.vertical-navbox', '.metadata', '.noprint',
            '.mw-empty-elt', 'sup.reference', '.mw-cite-backlink', '.catlinks', '.printfooter',
            '.mw-indicators', '.portal-bar', '#toc', '.toc', '.mw-references-wrap', 'ol.references',
            '.reflist', '.hatnote.navigation-not-searchable', '.sisterproject', '.plainlinks.mbox-small']
CLASS_KEEP = {'infobox', 'wikitable', 'gallery', 'gallerybox', 'thumb', 'center'}
ATTRS = {'img': {'alt', 'width', 'height'}, 'td': {'colspan', 'rowspan'}, 'th': {'colspan', 'rowspan', 'scope'},
         'ol': {'start'}, 'abbr': {'title'}}
MEDIA_EXT = {'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg'}
# Notes written for the wiki's editors, not its readers.
EDITOR_BOX = re.compile(
    r'Maintenance of this page has been requested|does not have (any|many) mainspace categories|'
    r'created or expanded as part of a class project|'
    r'Help to improve this article|This article needs proofreading|this page is protected|'
    r'has been selected as a star article|needs to be completed|[Pp]lease improve it|You can help (by|Vikidia)|^Template:|[Pp]ortal\s*[\u2014-]\s*(All|Everything|The entire|Every)', re.S)
# Categories that are wiki housekeeping rather than subjects.
HOUSEKEEPING = re.compile(r'^(Stubs|Orphan article|Disambiguation|Poorly formatted articles|Dead-end articles|'
                          r'Protected pages|Lists|Living people)$|^(Pages|Articles) |:|[Tt]emplate|[Hh]idden', re.S)
SKIP_TITLE = re.compile(r'^(Category|Portal|Template|File|Help|Special|Vikidia|Wikipedia|Main Page)(:|$)', re.I)


def shard(n):
    return '%02x' % (n % 256)


def write_gz(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with gzip.GzipFile(path, 'wb', compresslevel=9, mtime=0) as f:
        f.write(text.encode('utf-8'))


def item_text(entry):
    it = entry.get_item()
    return bytes(it.content).decode('utf-8', 'replace')


def resolve(arc, path):
    """Follow redirects; return the final entry or None."""
    try:
        e = arc.get_entry_by_path(path)
    except KeyError:
        return None
    for _ in range(8):
        if not e.is_redirect:
            return e
        e = e.get_redirect_entry()
    return None


# Per-picture credits from tools/wiki_pic_credits.json (made by fetch_wiki_pic_credits.py), if it's there.
PIC_CREDITS_FILE = os.path.join(ROOT, 'tools', 'wiki_pic_credits.json')
PIC_CREDITS = json.load(open(PIC_CREDITS_FILE, encoding='utf-8')) if os.path.exists(PIC_CREDITS_FILE) else {}


def picture_credits(zim_paths):
    """A folded-up list under an article's credit line: each picture's name, author, licence and source."""
    if not zim_paths:
        return ''
    from fetch_wiki_pic_credits import file_name  # noqa: E402 (same folder)
    items = []
    for zp in zim_paths:
        name = file_name(zp)
        if not name:
            continue
        c = PIC_CREDITS.get(name) or {}
        who = c.get('artist') or 'unknown'
        if len(who) > 120:
            who = who[:118] + '…'
        lic = c.get('licence') or 'see its page'
        lic_url = c.get('licenceUrl') or ''
        page = c.get('page') or ('https://en.vikidia.org/wiki/File:' + urllib.parse.quote(name.replace(' ', '_')))
        items.append(f'<li>{html.escape(os.path.splitext(name)[0])}: by {html.escape(who)}, '
                     f'{html.escape(lic)}{" (" + html.escape(lic_url) + ")" if lic_url else ""}. '
                     f'Source: {html.escape(page)}</li>')
    if not items:
        return ''
    return (f'<details class="w-pics"><summary>Picture credits ({len(items)})</summary><ol>'
            + ''.join(items) + '</ol></details>')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('zim')
    ap.add_argument('--out', default=os.path.join(ROOT, 'sd', 'www', 'wiki'))
    ap.add_argument('--no-images', action='store_true', help='leave pictures out (much smaller)')
    ap.add_argument('--max-image-kb', type=int, default=400, help='skip pictures bigger than this')
    ap.add_argument('--limit', type=int, default=0, help='only import the first N articles (testing)')
    ap.add_argument('--no-pack', action='store_true', help='leave articles and pictures as folders instead of wiki.pack')
    args = ap.parse_args()

    arc = Archive(args.zim)
    meta = {}
    for k in ('Title', 'Description', 'LongDescription', 'Source', 'Date', 'Creator', 'Language', 'Name'):
        try:
            meta[k] = arc.get_metadata(k).decode('utf-8', 'replace')
        except Exception:
            pass
    main_path = arc.main_entry.get_redirect_entry().path if arc.has_main_entry and arc.main_entry.is_redirect else (
        arc.main_entry.path if arc.has_main_entry else '')

    # ---- pass 1: pick articles, give each a number ----
    print('Scanning', args.zim, '...', flush=True)
    arts, redirects = [], []
    for i in range(arc.all_entry_count):
        e = arc.get_entry_by_id(i)
        p = e.path
        if p.startswith(('_', '-/', 'M/', 'X/', 'I/', 'fulltext/', 'listing/')) or p == main_path:
            continue
        title = e.title or p
        if SKIP_TITLE.match(title):
            continue
        if e.is_redirect:
            redirects.append((title, p))
            continue
        if not e.get_item().mimetype.startswith('text/html'):
            continue
        arts.append((title, p))
    arts.sort(key=lambda a: a[0].casefold())
    print(f'{len(arts)} articles, {len(redirects)} redirects', flush=True)
    if args.limit:
        arts = arts[:args.limit]
    num = {p: n for n, (_, p) in enumerate(arts)}

    # Start clean, but only ever delete a folder this script made.
    if os.path.exists(args.out):
        marks = [os.path.join(args.out, '.' + m) for m in (MARKER, OLD_MARKER)]
        if not any(os.path.exists(m) for m in marks):
            sys.exit(f'{args.out} exists and was not made by this tool; pick another --out or remove it yourself')
        shutil.rmtree(args.out)
    os.makedirs(args.out)
    open(os.path.join(args.out, '.' + MARKER), 'w').close()

    media = {}  # ZIM path -> served URL (or None if skipped)
    media_bytes = 0
    lic_name, lic_url = 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/'
    source_host = (meta.get('Source') or '').strip() or 'the original wiki'

    def media_url(entry_path):
        nonlocal media_bytes
        if entry_path in media:
            return media[entry_path]
        media[entry_path] = None
        if args.no_images:
            return None
        e = resolve(arc, entry_path)
        if not e:
            return None
        it = e.get_item()
        ext = MEDIA_EXT.get(it.mimetype.split(';')[0].strip())
        if not ext or it.size > args.max_image_kb * 1024:
            return None
        n = len([v for v in media.values() if v])
        rel = f'm/{shard(n)}/{n}.{ext}'
        dst = os.path.join(args.out, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(bytes(it.content))
        media_bytes += it.size
        media[entry_path] = 'wiki/' + rel
        return media[entry_path]

    def link_target(base, href):
        """Map an href inside an article to a title we have, else None."""
        if not href or href.startswith(('#', 'http:', 'https:', '//', 'mailto:', 'javascript:', 'data:')):
            return None
        path = urllib.parse.unquote(href.split('#')[0].split('?')[0])
        path = posixpath.normpath(posixpath.join(posixpath.dirname(base), path))
        e = resolve(arc, path)
        if e is None or e.path not in num:
            return None
        return arts[num[e.path]][0]

    # ---- pass 2: clean and write every article ----
    t0 = time.time()
    raw_total = gz_total = 0
    topics, cats = {}, {}
    for n, (title, path) in enumerate(arts):
        soup = BeautifulSoup(item_text(arc.get_entry_by_path(path)), 'html.parser')
        footer = soup.select_one('.zim-footer')
        src_url, edited = '', ''
        if footer:
            for a in footer.find_all('a'):
                h = a.get('href', '')
                if 'creativecommons.org' in h or 'gnu.org' in h:
                    lic_url, lic_name = h, a.get_text(' ', strip=True)
            m = re.search(r'Last edited on (\d{4}-\d\d-\d\d)', str(footer))
            edited = m.group(1) if m else ''
        canon = soup.find('link', rel='canonical')
        src_url = canon['href'] if canon and canon.get('href') else ''

        body = soup.select_one('.mw-parser-output') or soup.select_one('#mw-content-text') or soup.body or soup
        for c in body.find_all(string=lambda s: isinstance(s, Comment)):
            c.extract()
        for t in body.find_all(DROP_TAGS):
            t.decompose()
        for sel in DROP_SEL:
            for t in body.select(sel):
                t.decompose()
        for t in body.find_all(['table', 'div', 'dl', 'p']):
            if getattr(t, 'decomposed', False) or t.parent is None:
                continue
            txt = t.get_text(' ', strip=True)
            limit = 700 if t.name in ('table', 'div') else 200
            if len(txt) < limit and EDITOR_BOX.search(txt[:240]) and 'licensed under' not in txt:
                t.decompose()

        # Subjects for browsing: Vikidia portals become topics, real categories stay categories.
        m = re.search(r'"wgCategories":(\[[^\]]*\])', str(soup.find('script', id='mwoffliner-jsConfigVars') or ''))
        for c in (json.loads(m.group(1)) if m else []):
            pm = re.match(r'Portal:(.+?)/Linked pages$', c)
            if pm:
                topics.setdefault(pm.group(1), []).append(n)
            elif not HOUSEKEEPING.search(c):
                cats.setdefault(c, []).append(n)

        pics = []  # the ZIM paths of this article's pictures, for its picture credits
        for t in list(body.find_all(True)):
            if getattr(t, 'decomposed', False) or t.parent is None:
                continue
            name = t.name
            if name == 'img':
                zp = posixpath.normpath(posixpath.join(posixpath.dirname(path), t.get('src', '')))
                url = media_url(zp)
                if not url:
                    t.decompose()
                    continue
                if zp not in pics:
                    pics.append(zp)
                keep = {k: t[k] for k in ATTRS['img'] if t.has_attr(k)}
                t.attrs = keep
                t['src'] = url
                t['loading'] = 'lazy'
                continue
            if name == 'a':
                tgt = link_target(path, t.get('href'))
                if tgt is None:
                    t.unwrap()
                else:
                    t.attrs = {'href': '#w/' + urllib.parse.quote(tgt, safe='')}
                continue
            if name not in KEEP:
                t.unwrap()
                continue
            cls = [c for c in (t.get('class') or []) if c in CLASS_KEEP]
            t.attrs = {k: v for k, v in t.attrs.items() if k in ATTRS.get(name, ())}
            if cls:
                t['class'] = ['w-' + c for c in cls]

        # A figure whose picture was skipped would be a lonely caption.
        for t in body.find_all('figure'):
            if not t.find('img'):
                t.decompose()
        # Tidy: remove empty paragraphs/divs left behind.
        for t in body.find_all(['p', 'div', 'li', 'figure', 'span']):
            if not t.get_text(strip=True) and not t.find('img'):
                t.decompose()

        inner = ''.join(str(c) for c in body.contents).strip()
        inner = re.sub(r'\n\s*\n+', '\n', inner)
        inner = clean_templates(inner)
        credit = (f'<footer class="w-src">This article comes from {html.escape(meta.get("Title", "the wiki"))} '
                  f'({html.escape(src_url or source_host)}){", last edited " + edited if edited else ""}. '
                  f'Text by its contributors, under <b>{html.escape(lic_name)}</b> ({html.escape(lic_url)}); '
                  f'reformatted for kinderweb. Pictures have their own licences.{picture_credits(pics)}</footer>')
        frag = inner + '\n' + credit
        dst = os.path.join(args.out, 'a', shard(n), f'{n}.html.gz')
        write_gz(dst, frag)
        raw_total += len(frag.encode())
        gz_total += os.path.getsize(dst)
        if n % 500 == 0:
            print(f'  {n}/{len(arts)}  {title[:40]}', flush=True)

    # ---- index and meta ----
    red = []
    for title, p in redirects:
        e = resolve(arc, p)
        if e is not None and e.path in num and title != arts[num[e.path]][0]:
            red.append([title, num[e.path]])
    red.sort(key=lambda r: r[0].casefold())
    write_gz(os.path.join(args.out, 'index.json.gz'),
             json.dumps({'t': [a[0] for a in arts], 'r': red}, ensure_ascii=False, separators=(',', ':')))
    keep = lambda d, least: {k: v for k, v in sorted(d.items(), key=lambda kv: kv[0].casefold()) if len(v) >= least}
    subjects = {'topics': keep(topics, 5), 'cats': keep(cats, 4)}
    write_gz(os.path.join(args.out, 'subjects.json.gz'), json.dumps(subjects, ensure_ascii=False, separators=(',', ':')))
    info = {
        'title': meta.get('Title', ''), 'about': meta.get('LongDescription') or meta.get('Description', ''),
        'source': source_host, 'date': meta.get('Date', ''), 'license': lic_name, 'licenseUrl': lic_url,
        'articles': len(arts), 'topics': len(subjects['topics']), 'categories': len(subjects['cats']), 'redirects': len(red), 'pictures': len([v for v in media.values() if v]),
        'zim': os.path.basename(args.zim), 'imported': time.strftime('%Y-%m-%d'),
    }
    write_gz(os.path.join(args.out, 'meta.json.gz'), json.dumps(info, ensure_ascii=False))
    print(json.dumps(info, indent=1))
    import build_wiki_cards                     # summaries and thumbnails for cards and previews
    build_wiki_cards.build(args.out)
    if not args.no_pack:
        import wiki_pack
        wiki_pack.pack(args.out)
    print(f'articles: {raw_total / 1e6:.1f} MB raw -> {gz_total / 1e6:.1f} MB gzipped; '
          f'pictures: {media_bytes / 1e6:.1f} MB; {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
