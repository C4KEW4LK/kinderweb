#!/usr/bin/env python3
"""Fetch the Music Explorer's clips from Wikimedia Commons.

Each track is a free recording (public domain, CC0, CC BY or CC BY-SA). The tool takes the first
CLIP seconds (or from `start`), fades the ends, evens out the loudness and saves a small MP3 to
sd/www/data/music/<id>.mp3. Credits go to tools/music_credits.json and sd/licenses/MUSIC_CREDITS.md.

    python3 tools/fetch_music.py            # fetch what is missing
    python3 tools/fetch_music.py id...      # (re)fetch these
Needs ffmpeg. Wikimedia asks for one request at a time, so this is slow on purpose.
"""
import html, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'sd', 'www', 'data', 'music')
META = os.path.join(ROOT, 'tools', 'music_credits.json')
CREDITS = os.path.join(ROOT, 'sd', 'licenses', 'MUSIC_CREDITS.md')
UA = 'kinderweb-photo-fetcher/1.0 (offline kids project)'
CLIP = 50
OK_LICENCES = re.compile(r'^(Public domain|PD|CC0|CC BY(-SA)? [0-9.]+( [a-z]+)?)$', re.I)

# id: (Commons file name, start second)
TRACKS = {
    'cl-mendelssohn': ("A Midsummer Night's Dream Op. 61 Dance of Clowns (Mendelssohn) European Archive.ogg", 0),
    'cl-bach': ('Bach, BWV 147, 10. Jesus bleibet meine Freude.ogg', 0),
    'mar-sousa': ('The Stars and Stripes Forever – John Philip Sousa.webm', 0),
    'rag-turpin': ('"A Ragtime Nightmare" (1900), by Tom Turpin.oga', 0),
    'rag-kelley': ('"A Certain Party Rag" (1910), by Tom Kelley.oga', 5),
    'jazz-coastguard': ("After You've Gone - U.S. Coast Guard Band.ogg", 0),
    'jazz-sandman': ('"The Japanese Sandman" (1920), by Paul Whiteman and His Ambassador Orchestra.mp3', 0),
    'blues-huber': ('Blues No1 by Michael Huber.ogg', 0),
    'blues-handy': ('"Aunt Hagar\'s Children Blues" by W.C. Handy (1920).mp3', 0),
    'choro-cortajaca': ('Corta jaca 1912.ogg', 0),
    'choro-pixinguinha': ('Sofres porque queres - Pixinguinha 1919.ogg', 0),
    'country-robertson': ('SallieJohnson&BillyInTheLowground.ogg', 0),
    'country-bluegrass': ('Rp cherokeeshuffle vbr.ogg', 0),
    'country-free': ('Free Man - Wild Blue Country - United States Air Force Academy Band.mp3', 0),
    'folk-arkansas': ('Arkansas Traveler.ogg', 0),
    'folk-fiddles': ('Fiddles McGinty (ISRC USUAN1400051).mp3', 0),
    'flam-guitar': ('Flamenco.oga', 0),
    'flam-alegrias': ('Alegrias silencio.ogg', 0),
    'rock-big': ('Big Rock (ISRC USUAN1100305).mp3', 0),
    'rock-cool': ('Cool Rock (ISRC USUAN1100279).mp3', 0),
    'reggae-tea': ('Tea Roots (ISRC USUAN1100472).mp3', 0),
    'funk-sax': ('Infraction - Sax Beat (Funk Retro Upbeat).opus', 0),
    'elec-8bit': ('8-bit Music for GameDev - 01. Slay The Evil.opus', 0),
    'elec-eighties': ('Eighties Action (ISRC USUAN1100243).mp3', 0),
    'hiphop-happy': ('Happy.ogg', 0),
    'hiphop-ballerina': ('Tiny Ballerina.ogg', 0),
}


def api(**p):
    p['format'] = 'json'
    url = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                d = json.load(r)
            if 'error' in d:
                raise RuntimeError(d['error'].get('code'))
            return d
        except Exception as e:
            print(f'  retry ({e})', file=sys.stderr)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('Commons did not answer')


def text(v):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', v or ''))).strip()


def info(file):
    d = api(action='query', titles='File:' + file, prop='imageinfo', iiprop='url|size|extmetadata',
            iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|Credit|ObjectName')
    page = next(iter(d['query']['pages'].values()))
    if 'imageinfo' not in page:
        raise RuntimeError('no such file')
    ii = page['imageinfo'][0]
    em = {k: text(v.get('value')) for k, v in ii.get('extmetadata', {}).items()}
    lic = em.get('LicenseShortName', '')
    if not OK_LICENCES.match(lic):
        raise RuntimeError(f'licence not allowed: {lic!r}')
    return {'file': 'File:' + file, 'url': ii['url'], 'size': ii.get('size', 0), 'length': ii.get('duration', 0), 'page': ii['descriptionurl'], 'licence': lic,
            'licenceUrl': em.get('LicenseUrl', ''), 'author': em.get('Artist', '') or em.get('Credit', '')}


def download(url, path, nbytes=None):
    """One plain request (ffmpeg's many small ones get rate-limited). Only the start of big files."""
    headers = {'User-Agent': UA}
    if nbytes:
        headers['Range'] = f'bytes=0-{nbytes - 1}'
    for attempt in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=120) as r, open(path, 'wb') as f:
                while chunk := r.read(1 << 16):
                    f.write(chunk)
            return
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get('Retry-After') or 0) or 30 * (attempt + 1)
            print(f'  HTTP {e.code}, waiting {wait} s', file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError('download failed')


def clip(src_url, start, out, size, length):
    tmp = out + '.part.mp3'
    src = out + '.src'
    # Enough of the file to cover the clip, with room to spare (whole file when it is small).
    need = None if size < 12_000_000 else int(size * min(1, (start + CLIP + 15) / length)) if length else 40_000_000
    download(src_url.split('?')[0], src, need)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', str(start), '-t', str(CLIP), '-i', src,
           '-vn', '-ac', '2', '-ar', '44100',
           '-af', f'loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.3,afade=t=out:st={CLIP - 3}:d=3',
           '-c:a', 'libmp3lame', '-b:a', '96k', tmp]
    try:
        subprocess.run(cmd, check=True, timeout=600)
    finally:
        if os.path.exists(src):
            os.remove(src)
    os.replace(tmp, out)


def write_credits(metas):
    lines = ['# Music credits', '',
             'The Music Explorer plays short clips of these recordings from Wikimedia Commons. Each clip is up to',
             f'{CLIP} seconds from the start of the recording, faded in and out, made evenly loud and saved as MP3.',
             'Each keeps the licence of its recording; the CC BY-SA clips are shared under the same licence.', '']
    for k in TRACKS:
        m = metas.get(k)
        if not m:
            continue
        lic = f"[{m['licence']}]({m['licenceUrl']})" if m.get('licenceUrl') else m['licence']
        lines.append(f"- `{k}.mp3`: {m['file'][5:]}, by {m['author'] or 'unknown'}, {lic}. Source: {m['page']}")
    with open(CREDITS, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    names = sys.argv[1:]
    os.makedirs(OUT, exist_ok=True)
    metas = json.load(open(META)) if os.path.exists(META) else {}
    metas = {k: v for k, v in metas.items() if k in TRACKS}
    failed = []
    for k, (file, start) in TRACKS.items():
        out = os.path.join(OUT, k + '.mp3')
        if names and k not in names:
            continue
        if not names and os.path.exists(out) and k in metas:
            continue
        try:
            m = info(file)
            clip(m['url'], start, out, m.pop('size'), m.pop('length'))
            m.pop('url')
            metas[k] = m
            print(f"ok    {k}: {m['licence']} ({os.path.getsize(out) // 1000} kB)")
        except Exception as e:
            failed.append(k)
            print(f'FAIL  {k}: {e}', file=sys.stderr)
        time.sleep(12)
    for f in os.listdir(OUT):
        if f.endswith('.mp3') and f[:-4] not in TRACKS:
            os.remove(os.path.join(OUT, f))
    with open(META, 'w', encoding='utf-8') as f:
        json.dump(metas, f, ensure_ascii=False, indent=1, sort_keys=True)
    write_credits(metas)
    if failed:
        sys.exit(f'{len(failed)} failed: {" ".join(failed)}')


if __name__ == '__main__':
    main()
