#!/usr/bin/env python3
"""Serve flasher-site/ over https so browsers allow Web Serial (they refuse it on plain http).

Uses a self-signed certificate made on first run; the browser warns once ("Advanced, Proceed").
  python3 tools/serve_flasher.py --host 192.168.1.180 --port 8443
"""
import argparse
import functools
import http.server
import os
import ssl
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, 'flasher-site')
CERT_DIR = os.path.join(ROOT, '.flasher-cert')


def cert(host):
    os.makedirs(CERT_DIR, exist_ok=True)
    crt, key = os.path.join(CERT_DIR, 'cert.pem'), os.path.join(CERT_DIR, 'key.pem')
    if not os.path.exists(crt):
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650',
                        '-keyout', key, '-out', crt, '-subj', '/CN=kinderweb flasher',
                        '-addext', f'subjectAltName=IP:{host},DNS:localhost'], check=True, capture_output=True)
    return crt, key


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.json': 'application/json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--host', default='0.0.0.0')
    ap.add_argument('--port', type=int, default=8443)
    a = ap.parse_args()
    crt, key = cert(a.host if a.host[0].isdigit() and a.host != '0.0.0.0' else '127.0.0.1')
    httpd = http.server.ThreadingHTTPServer((a.host, a.port), functools.partial(Handler, directory=SITE))
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(crt, key)
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
    print(f'kinderweb flasher on https://{a.host}:{a.port}/', flush=True)
    httpd.serve_forever()


if __name__ == '__main__':
    main()
