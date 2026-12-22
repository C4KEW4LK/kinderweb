#!/usr/bin/env python3
"""Local stand-in for the kinderweb firmware, for working on the pages on a PC.

Serves sd/www and imitates the device's /api endpoints in memory, so pages
can be opened at http://localhost:8080/ without flashing anything.

  python3 tools/mock_server.py [--port 8080] [--autologin]

--autologin treats every visitor without a session as kid 1 (handy for
headless browser checks). Data is not saved between runs.
"""
import argparse, json, os, random, re, secrets, sys, time, urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sd')
WWW = os.path.join(ROOT, 'www')
LIC = os.path.join(ROOT, 'licenses')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wiki_pack  # noqa: E402
WIKI = None  # wiki_pack.Reader, reloaded when wiki.pack changes
GAL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', '.mock_gallery')

S = {
    'set': {'ssid': 'kinderweb', 'pass': '', 'ppin': '1234', 'pinChanged': False, 'open': 0, 'close': 0, 'wind': 10, 'tz': 0, 'led': 2, 'lcd': 4, 'lan': False, 'lanSsid': '', 'lanPass': ''},
    'prof': {
        1: dict(id=1, name='Mia', pin='1111', avatar='🦊', color='#ff8a3d', wings=127, limit=0, used=0, eggs=0, stamps=0, widgets=63, note='', satchel=[], pets=[], read=0, seen=0),
        2: dict(id=2, name='Leo', pin='2222', avatar='🐼', color='#4cc3ff', wings=127, limit=60, used=0, eggs=0, stamps=0, widgets=63, note='', satchel=[], pets=[], read=0, seen=0),
    },
    'notes': [], 'gallery': [], 'nextId': 1,
    'bubbles': [0] * 120, 'bubblesRev': 0, 'sheets': 0, 'magnetRev': 1,
    'today': dict(notes=0, adopts=0, pops=0, made=0, magnets=0, eggs=0),
}
mags = [chr(c) for c in range(65, 91)] * 2 + [str(d) for d in range(10)] + list('AEIOURSTNL!?&') + ['❤', '★', '☀', '🐱', '🌈', '🍕', '🐶', '🌙']
S['mag'] = [[m, 24 + (i % 18) * 52 + random.randint(0, 9), 400 + (i // 18) * 52 + random.randint(0, 7), random.randint(0, 5)] for i, m in enumerate(mags)]
SESS, PSESS, BEAT = {}, set(), {}
ARGS = None


def nid():
    S['nextId'] += 1
    return S['nextId'] - 1


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=WWW, **k)

    def log_message(self, fmt, *args):
        pass

    # ---------- helpers ----------
    def cookie(self, name):
        m = re.search(r'(?:^|;\s*)' + name + r'=([0-9a-f]{16})', self.headers.get('Cookie', ''))
        return m.group(1) if m else None

    def kid(self):
        pid = SESS.get(self.cookie('kn'))
        if pid is None and ARGS.autologin:
            pid = 1
        return S['prof'].get(pid)

    def parent(self):
        return self.cookie('kp') in PSESS or ARGS.autologin

    def send_json(self, obj, code=200, headers=None):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store')
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def err(self, code, msg):
        self.send_json({'error': msg}, code)

    def params(self):
        u = urllib.parse.urlparse(self.path)
        p = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        self._raw = b''
        if self.command == 'POST':
            n = int(self.headers.get('Content-Length', 0) or 0)
            self._raw = self.rfile.read(n) if n else b''
            if 'x-www-form-urlencoded' in self.headers.get('Content-Type', ''):
                p.update({k: v[0] for k, v in urllib.parse.parse_qs(self._raw.decode(), keep_blank_values=True).items()})
        return u.path, p

    # ---------- routing ----------
    def send_bytes(self, data, ctype):
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path, p = self.params()
        if path.startswith('/api/'):
            return self.api(path, p)
        if path.startswith('/gallery/'):
            f = os.path.join(GAL, os.path.basename(path))
            if os.path.exists(f):
                data = open(f, 'rb').read()
                self.send_response(200)
                self.send_header('Content-Type', 'image/png' if f.endswith('.png') else 'application/json')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            return self.send_error(404)
        if path == '/rescue':
            # The same page the firmware serves from flash, read out of its source file.
            src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'firmware', 'src', 'rescue_page.h'), encoding='utf-8').read()
            data = src[src.index('R"KWRESCUE(') + len('R"KWRESCUE('):src.index(')KWRESCUE"')].encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)
            return
        if path.rstrip('/') == '/licenses':
            if path == '/licenses':
                self.send_response(302); self.send_header('Location', '/licenses/'); self.end_headers(); return
            names = sorted((n for n in os.listdir(LIC) if os.path.isfile(os.path.join(LIC, n))), key=str.lower)
            data = ("<!DOCTYPE html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
                    "<title>Licences</title><body style='font-family:sans-serif'><h1>Licences</h1><ul>"
                    + ''.join(f"<li><a href='{n}'>{n}</a></li>" for n in names) + '</ul>').encode('utf-8')
            return self.send_bytes(data, 'text/html; charset=utf-8')
        if path.startswith('/licenses/'):
            f = os.path.join(LIC, os.path.basename(path))
            if not os.path.isfile(f): return self.send_error(404)
            return self.send_bytes(open(f, 'rb').read(), 'text/plain; charset=utf-8')
        if path.startswith(('/wiki/a/', '/wiki/m/')):
            return self.wiki(path[6:])
        # Like the device: serve X.gz (Content-Encoding: gzip) when X is asked for.
        f = self.translate_path(path)
        if not os.path.exists(f) and os.path.isfile(f + '.gz'):
            data = open(f + '.gz', 'rb').read()
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(f))
            self.send_header('Content-Encoding', 'gzip')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        return super().do_GET()

    def wiki(self, rel):
        # Like the device: articles and pictures come out of wiki.pack (or loose folders if not packed).
        global WIKI
        w = os.path.join(WWW, 'wiki')
        if WIKI is None or WIKI.mtime() != (os.path.getmtime(os.path.join(w, wiki_pack.NAME)) if os.path.exists(os.path.join(w, wiki_pack.NAME)) else 0):
            WIKI = wiki_pack.Reader(w)
        rel = urllib.parse.unquote(rel)
        data, gz = WIKI.get(rel), False
        if data is None:
            data, gz = WIKI.get(rel + '.gz'), True
        if data is None:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(rel))
        if gz:
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'max-age=86400')
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path, p = self.params()
        return self.api(path, p)

    def api(self, path, p):
        k = self.kid()
        if 't' in p and p['t'].isdigit():
            pass  # the real device sets its clock here
        if path == '/api/profiles':
            return self.send_json([dict(id=q['id'], name=q['name'], avatar=q['avatar'], color=q['color']) for q in S['prof'].values()])
        if path == '/api/login':
            q = S['prof'].get(int(p.get('id', 0)))
            if not q:
                return self.err(404, 'no such kid')
            if p.get('pin') != q['pin']:
                return self.err(403, 'wrong pin')
            tok = secrets.token_hex(8)
            SESS[tok] = q['id']
            return self.send_json({'ok': True}, headers={'Set-Cookie': f'kn={tok}; Path=/; Max-Age=31536000; SameSite=Lax'})
        if path == '/api/logout':
            SESS.pop(self.cookie('kn'), None)
            return self.send_json({'ok': True}, headers={'Set-Cookie': 'kn=; Path=/; Max-Age=0'})
        if path == '/api/accept':
            return self.send_json({'ok': True})
        if path == '/api/stats':
            newest = S['gallery'][-1] if S['gallery'] else None
            return self.send_json(dict(today=S['today'], yesterday=dict(notes=3, adopts=1, pops=12, made=2, magnets=9, eggs=0),
                                       kids=len(S['prof']), pets=sum(len(q['pets']) for q in S['prof'].values()), popped=sum(S['bubbles']), sheets=S['sheets'],
                                       gallery=len(S['gallery']), notesTotal=len(S['notes']), magnetLine='HI MOM',
                                       newest=dict(title=newest['title'], kind=newest['kind'], owner=newest['owner'], id=newest['id'], ext=newest['ext']) if newest else None))
        if path == '/api/ls':
            d = {'games': 'games', 'sky': 'media/sky'}.get(p.get('d'), 'media/family')
            full = os.path.join(WWW, d)
            out = []
            if os.path.isdir(full):
                for n in sorted(os.listdir(full)):
                    if not n.startswith('.'):
                        fp = os.path.join(full, n)
                        out.append(dict(name=n, size=os.path.getsize(fp), dir=os.path.isdir(fp)))
            return self.send_json(out)
        if path == '/api/magnets' and self.command == 'GET':
            if p.get('rev') == str(S['magnetRev']):
                return self.send_json({'rev': S['magnetRev']})
            return self.send_json({'rev': S['magnetRev'], 'm': S['mag']})
        if path == '/api/bubbles' and self.command == 'GET':
            return self.send_json(self.bubbles(p))
        if path == '/api/gallery' and self.command == 'GET':
            return self.send_json(list(reversed(S['gallery'])))
        if path.startswith('/api/parent/'):
            return self.parent_api(path, p)
        if not k:
            return self.err(401, 'login')
        if path == '/api/me':
            now = int(time.time())
            last = BEAT.get(k['id'], now)
            k['used'] += min(max(now - last, 0), 90)
            BEAT[k['id']] = now
            k['seen'] = now
            left, mode = -1, 'ok'
            if k['limit']:
                left = k['limit'] * 60 - k['used']
                mode = 'closed' if left <= 0 else 'warn' if left <= S['set']['wind'] * 60 else 'ok'
            unread = sum(1 for b in S['notes'] if (b['to'] in (0, k['id'])) and b['from'] != k['id'] and b['id'] > k['read'])
            d = dict(id=k['id'], name=k['name'], avatar=k['avatar'], color=k['color'], wings=k['wings'], widgets=k['widgets'],
                     note=k['note'], eggs=k['eggs'], stamps=format(k.get('stamps', 0), 'x'), satchel=k['satchel'], pets=k['pets'], mode=mode, left=left, why='limit',
                     windDown=S['set']['wind'], now=now, day=(now // 60 - S['set']['tz']) // 1440, unread=unread,
                     magnetRev=S['magnetRev'], bubblesRev=S['bubblesRev'],
                     kids=[dict(id=q['id'], name=q['name'], avatar=q['avatar'], color=q['color'], online=now - q['seen'] < 60) for q in S['prof'].values()])
            return self.send_json(d)
        if path == '/api/satchel':
            k['satchel'] = [b for b in k['satchel'] if b['url'] != p.get('url')]
            if p.get('op') == 'add':
                k['satchel'].append(dict(title=p.get('title', ''), url=p.get('url', ''), icon=p.get('icon', '')))
            return self.send_json({'ok': True})
        if path == '/api/widgets':
            if 'widgets' in p:
                k['widgets'] = int(p['widgets'])
            if 'note' in p:
                k['note'] = p['note'][:200]
            return self.send_json({'ok': True})
        if path == '/api/egg':
            n = int(p.get('n', -1))
            fresh = not (k['eggs'] >> n) & 1
            k['eggs'] |= 1 << n
            return self.send_json({'fresh': fresh, 'eggs': k['eggs']})
        if path == '/api/stamp':
            n = int(p.get('n', -1))
            if not 0 <= n <= 63:
                return self.err(400, 'bad')
            fresh = not (k.get('stamps', 0) >> n) & 1
            k['stamps'] = k.get('stamps', 0) | (1 << n)
            return self.send_json({'fresh': fresh, 'stamps': format(k['stamps'], 'x')})
        if path == '/api/pet':
            kind, op, now = int(p.get('kind', -1)), p.get('op'), int(time.time())
            pet = next((x for x in k['pets'] if x['kind'] == kind), None)
            if op == 'adopt' and not pet:
                k['pets'].append(dict(kind=kind, name=p.get('name', ''), fed=now, played=now, born=now))
                S['today']['adopts'] += 1
            elif pet and op == 'feed':
                pet['fed'] = now
            elif pet and op == 'play':
                pet['played'] = now
            elif pet and op == 'name':
                pet['name'] = p.get('name', '')[:16]
            return self.send_json({'ok': True})
        if path == '/api/notes' and self.command == 'GET':
            msgs = [b for b in S['notes'] if b['to'] == 0 or k['id'] in (b['to'], b['from'])][-80:]
            if S['notes'] and 'peek' not in p:
                k['read'] = S['notes'][-1]['id']
            return self.send_json({'msgs': msgs})
        if path == '/api/notes':
            to = int(p.get('to', 0))
            re_ = int(p.get('re', 0) or 0)
            if re_:
                par = next((b for b in S['notes'] if b['id'] == re_), None)
                if not par:
                    return self.err(404, 'That note has been taken down')
                to = 0 if par['to'] == 0 else (par['to'] if par['from'] == k['id'] else par['from'])
            S['notes'].append(dict(id=nid(), ts=int(time.time()), to=to, **({'re': re_} if re_ else {}), text=p.get('text', '')[:140], sticker=p.get('sticker', ''), **({'link': p['link']} if p.get('link') else {}), **{'from': k['id']}))
            S['today']['notes'] += 1
            return self.send_json({'ok': True})
        if path == '/api/notes/del':
            S['notes'] = [b for b in S['notes'] if not (b['id'] == int(p.get('id', 0)) and b['from'] == k['id'])]
            return self.send_json({'ok': True})
        if path == '/api/magnets':
            i = int(p.get('i', -1))
            S['mag'][i][1], S['mag'][i][2] = int(p['x']), int(p['y'])
            S['magnetRev'] += 1
            return self.send_json({'rev': S['magnetRev']})
        if path == '/api/bubbles':
            i = int(p.get('i', -1))
            if not 0 <= i < 120:
                return self.err(400, 'bad')
            done = False
            if not S['bubbles'][i]:
                S['bubbles'][i] = 1
                S['today']['pops'] += 1
                if all(S['bubbles']):
                    S['bubbles'] = [0] * 120
                    S['sheets'] += 1
                    done = True
                S['bubblesRev'] += 1
            return self.send_json(dict(self.bubbles({}), done=done))
        if path == '/api/gallery':
            os.makedirs(GAL, exist_ok=True)
            g = dict(id=nid(), ts=int(time.time()), owner=k['id'], kind=p.get('kind', ''), title=p.get('title', 'Untitled')[:32], ext=p.get('ext', 'png'), size=len(self._raw))
            open(os.path.join(GAL, f"{g['id']}.{g['ext']}"), 'wb').write(self._raw)
            S['gallery'].append(g)
            S['today']['made'] += 1
            return self.send_json({'id': g['id']})
        if path == '/api/gallery/del':
            S['gallery'] = [g for g in S['gallery'] if not (g['id'] == int(p.get('id', 0)) and g['owner'] == k['id'])]
            return self.send_json({'ok': True})
        return self.err(404, 'no such api')

    def bubbles(self, p):
        if p.get('rev') == str(S['bubblesRev']):
            return {'rev': S['bubblesRev']}
        bits = bytearray(15)
        for i, v in enumerate(S['bubbles']):
            if v:
                bits[i // 8] |= 1 << (i % 8)
        return {'rev': S['bubblesRev'], 'bits': bits.hex(), 'count': sum(S['bubbles']), 'sheet': S['sheets'], 'size': 120}

    def parent_api(self, path, p):
        if path == '/api/parent/login':
            if p.get('pin') != S['set']['ppin']:
                return self.err(403, 'wrong pin')
            tok = secrets.token_hex(8)
            PSESS.add(tok)
            return self.send_json({'ok': True}, headers={'Set-Cookie': f'kp={tok}; Path=/; Max-Age=86400; SameSite=Strict'})
        if not self.parent():
            return self.err(401, 'login')
        st = S['set']
        if path == '/api/parent/speed' and self.command == 'GET':
            n = max(1, min(int(p.get('n', 1)), 32 << 20))
            self.send_response(200)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('Content-Length', str(n))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(b'k' * n)
            return
        if path == '/api/parent/state':
            now = int(time.time())
            return self.send_json(dict(
                settings=dict(ssid=st['ssid'], pinChanged=st['pinChanged'], open=st['open'], close=st['close'], windDown=st['wind'], tz=st['tz'], led=st['led'], lcd=st['lcd'], lanOn=st['lan'], lanSsid=st['lanSsid'], lanPassSet=bool(st['lanPass']), **{'pass': st['pass']}),
                profiles=[dict(id=q['id'], name=q['name'], avatar=q['avatar'], color=q['color'], pin=q['pin'], wings=q['wings'], limit=q['limit'], anyHours=q.get('anyHours', False),
                               usedSec=q['used'], lastSeen=q['seen'], pets=len(q['pets']), eggs=bin(q['eggs']).count('1'), stamps=bin(q.get('stamps', 0)).count('1'), satchel=len(q['satchel']),
                               online=now - q['seen'] < 60) for q in S['prof'].values()],
                notes=S['notes'], now=now, clockSet=True, heap=180000, uptime=1234, fw='Dec 22 2026 10:52:00', sd=True, sdTotal=32e9, sdUsed=1.2e9, sdCard=32e9,
                lanIp='192.168.1.57' if st['lan'] else '', lanStatus='connected' if st['lan'] else 'off'))
        if path == '/api/parent/wifiscan':  # POST starts a scan, GET reads it (about 2.5 s, like the dongle)
            if self.command == 'POST':
                S['scanAt'] = time.time()
                return self.send_json({'ok': True})
            if time.time() - S.get('scanAt', 0) < 2.5:
                return self.send_json({'scanning': True})
            return self.send_json({'networks': [dict(ssid='Wood Family', rssi=-48, open=False), dict(ssid='Wood Family 5G', rssi=-61, open=False),
                                                dict(ssid='Neighbour <b>Net</b>', rssi=-74, open=False), dict(ssid='Cafe Free WiFi', rssi=-83, open=True)]})
        if path == '/api/parent/settings':
            for a, b in (('ssid', 'ssid'), ('pass', 'pass'), ('open', 'open'), ('close', 'close'), ('windDown', 'wind'), ('led', 'led'), ('lcd', 'lcd')):
                if a in p:
                    st[b] = int(p[a]) if b in ('open', 'close', 'wind', 'led') else p[a]
            if 'lanSsid' in p:  # same rules as the firmware
                v, pw = p['lanSsid'].strip(), p.get('lanPass', '')
                if pw and len(pw) < 8:
                    return self.err(400, 'Wi-Fi passwords have at least 8 characters')
                if pw:
                    st['lanPass'] = pw
                elif v != st['lanSsid']:
                    st['lanPass'] = ''
                st['lanSsid'] = v
            if 'lanOn' in p:
                if p['lanOn'] == '1' and not st['lanSsid']:
                    return self.err(400, "Type the home network's name")
                st['lan'] = p['lanOn'] == '1'
            if 'parentPin' in p:
                if not re.fullmatch(r'\d{4,12}', p['parentPin']):
                    return self.err(400, 'PIN must be 4 to 12 digits')
                st['ppin'], st['pinChanged'] = p['parentPin'], True
            return self.send_json({'ok': True})
        if path == '/api/parent/profile':
            pid = int(p.get('id', 0)) or (max(S['prof'] or [0]) + 1)
            q = S['prof'].setdefault(pid, dict(id=pid, used=0, eggs=0, widgets=63, note='', satchel=[], pets=[], read=0, seen=0))
            q.update(name=p['name'], pin=p['pin'], avatar=p.get('avatar', ''), color=p.get('color', '#ff8a3d'), wings=int(p.get('wings', 127)), limit=int(p.get('limit', 0)), anyHours=p.get('anyHours', '0') not in ('0', '', 'false'))
            return self.send_json({'id': pid})
        if path == '/api/parent/profile/del':
            S['prof'].pop(int(p.get('id', 0)), None)
            return self.send_json({'ok': True})
        if path == '/api/parent/action':
            w = p.get('what')
            if w == 'noteDel':
                S['notes'] = [b for b in S['notes'] if b['id'] != int(p['id'])]
            elif w == 'notesClear':
                S['notes'] = []
            elif w == 'galleryDel':
                S['gallery'] = [g for g in S['gallery'] if g['id'] != int(p['id'])]
            elif w == 'bubbles':
                S['bubbles'] = [0] * 120
                S['sheets'] += 1
                S['bubblesRev'] += 1
            elif w in ('resetTime', 'bonus'):
                q = S['prof'].get(int(p['id']))
                if q:
                    q['used'] = 0 if w == 'resetTime' else max(0, q['used'] - int(p.get('minutes', 15)) * 60)
            return self.send_json({'ok': True})
        if path == '/api/parent/upload':
            return self.send_json({'ok': True})
        if path == '/api/parent/speed':
            return self.send_json({'ok': True})
        if path == '/api/parent/sdzip':
            # Checks the zip the way the device does, but doesn't write anything.
            import io, zipfile
            raw = self._raw
            i = raw.find(b'\r\n\r\n')
            j = raw.rfind(b'\r\n--')
            try:
                z = zipfile.ZipFile(io.BytesIO(raw[i + 4:j]))
                infos = z.infolist()
            except Exception:
                return self.err(400, "That isn't a zip file")
            n = 0
            for zi in infos:
                if zi.flag_bits & 8:
                    return self.err(400, "kinderweb can't read this kind of zip; use the one from the flasher page")
                if zi.filename.endswith('/') or not zi.filename.startswith(('www/', 'licenses/')):
                    continue
                if '..' in zi.filename or '\\' in zi.filename or '//' in zi.filename or ':' in zi.filename:
                    return self.err(400, 'The zip has a file with a strange name: ' + zi.filename)
                n += 1
            return self.send_json({'ok': True, 'files': n})
        if path == '/api/parent/firmware':
            # Same check as the device: an ESP32-S3 app image, not the full USB image.
            raw = self._raw
            i = raw.find(b'\r\n\r\n')
            d = raw[i + 4:i + 40] if i >= 0 else b''
            if not (len(d) >= 36 and d[0] == 0xE9 and d[12] == 9 and d[32:36] == bytes([0x32, 0x54, 0xCD, 0xAB])):
                return self.err(400, 'That is not a kinderweb update file (use kinderweb-update.bin)')
            return self.send_json({'ok': True})
        return self.err(404, 'no such api')


def main():
    global ARGS
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--host', default='127.0.0.1', help='address to listen on, e.g. 0.0.0.0 for the whole LAN')
    ap.add_argument('--autologin', action='store_true')
    ARGS = ap.parse_args()
    print(f'kinderweb mock on http://{ARGS.host}:{ARGS.port}/  (kids: Mia 1111, Leo 2222; caregiver PIN 1234)')
    ThreadingHTTPServer((ARGS.host, ARGS.port), H).serve_forever()


if __name__ == '__main__':
    main()
