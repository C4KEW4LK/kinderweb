#!/usr/bin/env python3
"""Look up the author and licence of every picture in a Vikidia ZIM, for per-picture credits.

The ZIM keeps each picture under its original file name (_assets_/<hash>/<File name>). This asks
the wiki's API (which also answers for the Wikimedia Commons files the wiki uses) about 50 files at
a time, one request after another, and saves tools/wiki_pic_credits.json:
  {"File name.jpg": {"artist": "...", "licence": "CC BY-SA 4.0", "licenceUrl": "...", "page": "..."}}
Files already in that file are skipped, so it can be stopped and run again. import_zim.py reads it.

Needs: pip install libzim
Usage: python3 tools/fetch_wiki_pic_credits.py vikidia_en_all_maxi_2026-12.zim [--api https://en.vikidia.org/w/api.php]
"""
import argparse
import html
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

from libzim.reader import Archive

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'wiki_pic_credits.json')
UA = 'kinderweb-photo-fetcher/1.0 (offline kids project)'
PIC = re.compile(r'\.(jpe?g|png|gif|svg|webp|tiff?)$', re.I)


def file_name(zim_path):
    """The wiki file name a ZIM picture came from, or None if it isn't a picture."""
    if not zim_path.startswith('_assets_/'):
        return None
    name = urllib.parse.unquote(zim_path.rsplit('/', 1)[-1])
    if name.lower().endswith('.webp') and PIC.search(name[:-5]):
        name = name[:-5]  # mwoffliner adds .webp to pictures it converted
    if re.search(r'\.svg\.png$', name, re.I):
        name = name[:-4]  # a drawing the wiki turned into a PNG: its page is the .svg
    return name.replace('_', ' ') if PIC.search(name) else None


def text(v):
    """Plain text from the API's HTML snippets."""
    v = re.sub(r'<[^>]+>', ' ', v or '')
    return re.sub(r'\s+', ' ', html.unescape(v)).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('zim')
    ap.add_argument('--api', default='https://en.vikidia.org/w/api.php')
    args = ap.parse_args()
    arc = Archive(args.zim)
    names = sorted({n for i in range(arc.all_entry_count) if (n := file_name(arc.get_entry_by_id(i).path))})
    done = json.load(open(OUT)) if os.path.exists(OUT) else {}
    todo = [n for n in names if n not in done]
    print(f'{len(names)} pictures, {len(todo)} to look up', flush=True)
    for i in range(0, len(todo), 50):
        batch = todo[i:i + 50]
        q = urllib.parse.urlencode({
            'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'extmetadata|url',
            'iiextmetadatafilter': 'Artist|LicenseShortName|LicenseUrl|Credit',
            'titles': '|'.join('File:' + n for n in batch)})
        for attempt in range(5):
            try:
                req = urllib.request.Request(args.api + '?' + q, headers={'User-Agent': UA})
                data = json.load(urllib.request.urlopen(req, timeout=60))
                break
            except urllib.error.HTTPError as e:
                wait = int(e.headers.get('Retry-After') or 30)
                print(f'  {e.code}: waiting {wait} s', flush=True)
                time.sleep(wait)
            except Exception as e:  # network hiccup
                print(f'  {e}: waiting 20 s', flush=True)
                time.sleep(20)
        else:
            sys.exit('Giving up; run again later to carry on')
        norm = {x['to']: x['from'] for x in data['query'].get('normalized', [])}
        for page in data['query']['pages'].values():
            title = norm.get(page['title'], page['title'])[5:].replace('_', ' ')
            info = (page.get('imageinfo') or [{}])[0]
            m = info.get('extmetadata') or {}
            if not isinstance(m, dict):
                m = {}
            get = lambda k: text(m.get(k, {}).get('value'))
            done[title] = {'artist': get('Artist') or get('Credit'), 'licence': get('LicenseShortName'),
                           'licenceUrl': m.get('LicenseUrl', {}).get('value', ''), 'page': info.get('descriptionurl', '')}
        for n in batch:
            done.setdefault(n, {})  # not found: remember, so it isn't asked again
        json.dump(done, open(OUT, 'w'), indent=0, ensure_ascii=False, sort_keys=True)
        print(f'  {min(i + 50, len(todo))}/{len(todo)}', flush=True)
        time.sleep(2)


if __name__ == '__main__':
    main()
