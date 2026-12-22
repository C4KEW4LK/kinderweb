#!/usr/bin/env python3
"""Make www/wiki/cards.json.gz: a one-line summary and the first picture of every imported article.

The encyclopedia uses it for picture cards, search results and link previews, so it never has to
open an article just to show a preview. import_zim.py runs this at the end; you can also run it on
its own:  python3 tools/build_wiki_cards.py [sd/www/wiki]
"""
import gzip
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wiki_text import clean_templates  # noqa: E402
from wiki_pack import Reader  # noqa: E402

TAG = re.compile(r'<[^>]+>')
PARA = re.compile(r'<p\b[^>]*>(.*?)</p>', re.S)
IMG = re.compile(r'<img\b[^>]*>')
ATTR = lambda name: re.compile(name + r'="([^"]*)"')
SRC, WIDTH = ATTR('src'), ATTR('width')


def summary(page):
    """The first real paragraph, cut at a sentence end near 170 characters."""
    for m in PARA.finditer(page):
        text = ' '.join(html.unescape(TAG.sub('', m.group(1))).split())
        text = re.sub(r'\s*\[\d+\]', '', text)
        if len(text) < 40:
            continue
        if len(text) <= 170:
            return text
        cut = max(text.rfind('. ', 0, 170), text.rfind('! ', 0, 170), text.rfind('? ', 0, 170))
        return text[:cut + 1] if cut > 60 else text[:160].rsplit(' ', 1)[0] + '…'
    return ''


def picture(page):
    """The first picture big enough to be worth a thumbnail, as 'xx/n' (from wiki/m/xx/n.webp)."""
    for tag in IMG.findall(page):
        src, w = SRC.search(tag), WIDTH.search(tag)
        if not src or not src.group(1).startswith('wiki/m/'):
            continue
        if w and w.group(1).isdigit() and int(w.group(1)) < 100:
            continue
        return src.group(1)[len('wiki/m/'):].rsplit('.', 1)[0]
    return ''


def write_gz(path, text):
    with gzip.GzipFile(path, 'wb', compresslevel=9, mtime=0) as f:
        f.write(text.encode('utf-8'))


def build(wiki_dir):
    with gzip.open(os.path.join(wiki_dir, 'index.json.gz'), 'rt', encoding='utf-8') as f:
        count = len(json.load(f)['t'])
    s, p, z = [], [], []
    pack = Reader(wiki_dir)
    for n in range(count):
        data = pack.get(f'a/{n % 256:02x}/{n}.html.gz')
        page = clean_templates(gzip.decompress(data).decode('utf-8')) if data else ''
        s.append(summary(page))
        p.append(picture(page))
        z.append(round(len(TAG.sub('', page)) / 1000))   # rough length in thousands of characters
    write_gz(os.path.join(wiki_dir, 'cards.json.gz'), json.dumps({'s': s, 'p': p, 'z': z}, ensure_ascii=False, separators=(',', ':')))
    print(f'cards: {count} articles, {sum(1 for x in p if x)} with pictures, {sum(1 for x in s if x)} with summaries')


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'sd', 'www', 'wiki'))
