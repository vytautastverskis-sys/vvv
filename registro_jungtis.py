"""Nedidelė vietinė VMVT viešųjų duomenų jungtis. Paleisti: python registro_jungtis.py."""
import json
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, parse_qs, urlencode
from urllib.request import Request, urlopen
from urllib.error import URLError

HOST, PORT = '127.0.0.1', 8765
BASE = 'https://vetvaistai.vmvt.lt'
MAX_BODY = 2 * 1024 * 1024

def upstream_path(path, params):
    if path == '/registry/search':
        q = params.get('q', [''])[0].strip()
        page = params.get('page', ['1'])[0]
        if not 2 <= len(q) <= 180 or not re.fullmatch(r'[1-9][0-9]{0,2}', page):
            raise ValueError('Netinkama paieška.')
        return '/api/med?' + urlencode({'q': q, 'page': page, 'limit': 7, 'lang': 'lt'})
    if path == '/registry/card':
        ident = params.get('id', [''])[0]
        if not re.fullmatch(r'[0-9]{6,15}', ident):
            raise ValueError('Netinkamas registro identifikatorius.')
        return '/api/med/' + ident + '?lang=lt'
    raise ValueError('Nežinomas adresas.')

class RegistryHandler(BaseHTTPRequestHandler):
    def allowed(self):
        return (self.headers.get('Host') in (f'{HOST}:{PORT}', f'localhost:{PORT}')
                and self.headers.get('Origin') in (None, 'null', f'http://{HOST}:{PORT}', f'http://localhost:{PORT}'))

    def send_json(self, status, data):
        payload = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        if self.allowed():
            self.send_header('Access-Control-Allow-Origin', self.headers.get('Origin') or 'null')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        if not self.allowed():
            self.send_json(403, {'error': 'Prieiga neleidžiama.'})
            return
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', self.headers.get('Origin') or 'null')
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.end_headers()

    def do_GET(self):
        if not self.allowed():
            self.send_json(403, {'error': 'Prieiga neleidžiama.'})
            return
        try:
            u = urlsplit(self.path)
            path = upstream_path(u.path, parse_qs(u.query))
            req = Request(BASE + path, headers={'Accept': 'application/json', 'User-Agent': 'Veterinarine-programa-registro-jungtis/1.0'})
            with urlopen(req, timeout=15) as result:
                if urlsplit(result.geturl()).hostname != 'vetvaistai.vmvt.lt':
                    raise ValueError('Registro adresas pasikeitė.')
                body = result.read(MAX_BODY + 1)
                if len(body) > MAX_BODY:
                    raise ValueError('Registro atsakymas per didelis.')
                data = json.loads(body)
            self.send_json(200, data)
        except (URLError, TimeoutError, ValueError, OSError):
            self.send_json(502, {'error': 'VMVT registras nepateikė tinkamų duomenų.'})

    def log_message(self, fmt, *args):
        # Paieškos žurnalo nekaupiame.
        pass

if __name__ == '__main__':
    print(f'VMVT registro jungtis veikia http://{HOST}:{PORT}. Langą galima laikyti sumažintą.')
    try:
        HTTPServer((HOST, PORT), RegistryHandler).serve_forever()
    except KeyboardInterrupt:
        pass
