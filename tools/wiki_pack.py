#!/usr/bin/env python3
"""Pack the encyclopedia's thousands of small files into one wiki.pack.

Copying 12,000 tiny files onto the SD card over USB crawls (every file costs several small writes),
while one big file copies at full speed. The dongle reads articles and pictures straight out of the
pack, so page URLs don't change: wiki/a/xx/n.html is still wiki/a/xx/n.html.

  python3 tools/wiki_pack.py [sd/www/wiki]            pack a/ and m/ into wiki.pack, then remove them
  python3 tools/wiki_pack.py --unpack [sd/www/wiki]   turn wiki.pack back into folders, to edit by hand

Format (all numbers little-endian):
  8 bytes   b'KNWPACK1'
  u32       count
  u32[256]  fanout: fanout[b] = number of entries whose hash's top byte is <= b
  count x   { u64 hash, u32 offset, u32 length }  sorted by hash; offset is from the start of the file
  ...       file data
hash is 64-bit FNV-1a of the path inside wiki/, e.g. 'a/3f/1087.html.gz' or 'm/00/0.webp'.
"""
import argparse
import os
import shutil
import struct
import sys

MAGIC = b'KNWPACK1'
NAME = 'wiki.pack'
DIRS = ('a', 'm')


def fnv1a64(s):
    h = 0xcbf29ce484222325
    for b in s.encode('utf-8'):
        h = ((h ^ b) * 0x100000001b3) & 0xFFFFFFFFFFFFFFFF
    return h


def pack(wiki_dir, remove=True):
    files = []
    for d in DIRS:
        for root, _, names in os.walk(os.path.join(wiki_dir, d)):
            for n in names:
                full = os.path.join(root, n)
                files.append((os.path.relpath(full, wiki_dir).replace(os.sep, '/'), full))
    if not files:
        sys.exit(f'nothing to pack in {wiki_dir}/a or {wiki_dir}/m')
    entries = sorted(((fnv1a64(rel), rel, full) for rel, full in files))
    for (h1, r1, _), (h2, r2, _) in zip(entries, entries[1:]):
        if h1 == h2:
            sys.exit(f'hash clash between {r1} and {r2}; rename one of them')
    fanout = [0] * 256
    for h, _, _ in entries:
        fanout[h >> 56] += 1
    for i in range(1, 256):
        fanout[i] += fanout[i - 1]

    tmp = os.path.join(wiki_dir, NAME + '.tmp')
    head = 8 + 4 + 256 * 4 + 16 * len(entries)
    with open(tmp, 'wb') as out:
        out.write(b'\0' * head)
        table = []
        for h, rel, full in entries:
            with open(full, 'rb') as f:
                data = f.read()
            table.append(struct.pack('<QII', h, out.tell(), len(data)))
            out.write(data)
        if out.tell() >= 1 << 32:
            sys.exit('pack is over 4 GB, too big for the SD card format')
        out.seek(0)
        out.write(MAGIC + struct.pack('<I', len(entries)) + struct.pack('<256I', *fanout) + b''.join(table))
    os.replace(tmp, os.path.join(wiki_dir, NAME))
    if remove:
        for d in DIRS:
            shutil.rmtree(os.path.join(wiki_dir, d), ignore_errors=True)
    size = os.path.getsize(os.path.join(wiki_dir, NAME))
    print(f'packed {len(entries)} files into {NAME} ({size / 1e6:.1f} MB)')


class Reader:
    """Read files from wiki.pack, or from loose a/ and m/ folders if there is no pack."""

    def __init__(self, wiki_dir):
        self.dir = wiki_dir
        self.path = os.path.join(wiki_dir, NAME)
        self.index = None
        if os.path.exists(self.path):
            with open(self.path, 'rb') as f:
                if f.read(8) != MAGIC:
                    raise ValueError(f'{self.path} is not a wiki pack')
                (count,) = struct.unpack('<I', f.read(4))
                f.read(256 * 4)
                raw = f.read(16 * count)
            self.index = {h: (o, n) for h, o, n in struct.iter_unpack('<QII', raw)}

    def get(self, rel):
        if self.index is None:
            p = os.path.join(self.dir, *rel.split('/'))
            return open(p, 'rb').read() if os.path.isfile(p) else None
        hit = self.index.get(fnv1a64(rel))
        if hit is None:
            return None
        with open(self.path, 'rb') as f:
            f.seek(hit[0])
            return f.read(hit[1])

    def mtime(self):
        return os.path.getmtime(self.path) if self.index is not None else 0


def unpack(wiki_dir):
    # Hashes can't be turned back into names, so rebuild the names the importer uses.
    import gzip
    import json
    import re
    r = Reader(wiki_dir)
    if r.index is None:
        sys.exit('no wiki.pack here')
    with gzip.open(os.path.join(wiki_dir, 'index.json.gz'), 'rt', encoding='utf-8') as f:
        count = len(json.load(f)['t'])
    found, pics = 0, set()
    for n in range(count):
        rel = f'a/{n % 256:02x}/{n}.html.gz'
        data = r.get(rel)
        if data is None:
            continue
        found += 1
        pics.update(re.findall(r'wiki/(m/[0-9a-f]{2}/\d+\.\w+)', gzip.decompress(data).decode('utf-8', 'replace')))
        _write(wiki_dir, rel, data)
    for rel in pics:
        data = r.get(rel)
        if data is not None:
            found += 1
            _write(wiki_dir, rel, data)
    if found != len(r.index):
        print(f'warning: found {found} of {len(r.index)} files; wiki.pack kept', file=sys.stderr)
        return
    os.remove(r.path)
    print(f'unpacked {found} files')


def _write(wiki_dir, rel, data):
    p = os.path.join(wiki_dir, *rel.split('/'))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as f:
        f.write(data)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('wiki_dir', nargs='?', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sd', 'www', 'wiki'))
    ap.add_argument('--unpack', action='store_true')
    a = ap.parse_args()
    unpack(a.wiki_dir) if a.unpack else pack(a.wiki_dir)
