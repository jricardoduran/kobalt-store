#!/usr/bin/env python3
"""Prueba de integración con datos sintéticos; requiere PHP 8.1+ con cURL."""
import contextlib
import csv
import hashlib
import http.cookiejar
import http.server
import io
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request


def unused_port():
    with contextlib.closing(socket.socket()) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


class MockAuthority(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Authorization') != 'Bearer ' + 'a' * 64:
            self.send_response(401); self.end_headers(); return
        data = {'ok': True, 'trayectoria': {'corte': 'test'}, 'registros': [{
            'id': 'sintetico-1', 'fecha': '2026-12-26T02:35:00Z', 'corte': 'abc', 'disponible': True,
            'respuestas': {'nombre': '<img src=x onerror=alert(1)>', 'whatsapp': '3001234567',
                           'edad': 22, 'estudios': 'Universidad', 'programa': '=2+2',
                           'ciudad': 'Bucaramanga', 'consentimiento': True}}]}
        body = json.dumps(data).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *args):
        pass


def csrf(html):
    m = re.search(r'name="csrf" value="([0-9a-f]+)"', html)
    assert m, 'Falta CSRF'
    return m.group(1)


def client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(c, url, data=None):
    payload = None if data is None else urllib.parse.urlencode(data).encode()
    try:
        with c.open(url, payload, timeout=25) as r:
            return r.status, r.read(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers


def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else 'partners-src/admin/panel-pnr-plantilla.php')
    subprocess.run(['php', '-l', str(src)], check=True)
    setup = 'c' * 64; a = 'una-clave-larga-para-prueba'; b = '1a' * 32
    with tempfile.TemporaryDirectory(prefix='panel-pnr-') as tmp:
        base = Path(tmp); web = base/'web'; web.mkdir(); private = base/'private'
        mock = http.server.ThreadingHTTPServer(('127.0.0.1', 0), MockAuthority)
        thread = threading.Thread(target=mock.serve_forever, daemon=True); thread.start()
        content = src.read_text().replace('__PANEL_BEARER__', 'a'*64)
        content = content.replace('__PANEL_SETUP_HASH__', hashlib.sha256(setup.encode()).hexdigest())
        content = content.replace('https://kobalt-partners.jricardoduran.workers.dev/admin/respuestas',
                                  f'http://127.0.0.1:{mock.server_port}/admin/respuestas')
        (web/'panel.php').write_text(content)
        port = unused_port(); url = f'http://127.0.0.1:{port}/panel.php'
        env = dict(os.environ, KOBALT_LOCAL_TEST='1', KOBALT_PARTNERS_DATA_DIR=str(private))
        with open(base/'php.log', 'w+') as log:
            php = subprocess.Popen(['php', '-S', f'127.0.0.1:{port}', '-t', str(web)], env=env, stdout=log, stderr=log)
            try:
                c = client()
                for _ in range(100):
                    try:
                        status, data, _ = request(c, url); break
                    except urllib.error.URLError:
                        time.sleep(.1)
                else:
                    raise AssertionError('PHP no inició')
                text = data.decode(); assert status == 200 and 'Configura tu acceso' in text
                assert request(c, url+'?export=json')[1].decode().find('Configura tu acceso') >= 0
                token = csrf(text)
                post = {'csrf':token, 'action':'setup', 'setup_code':'incorrecto', 'secret_a':a, 'confirm_a':a, 'secret_b':b}
                status, data, _ = request(c, url, post)
                assert status == 200 and 'código de instalación no coincide' in data.decode()
                assert json.loads((private/'state.json').read_text())['state'] == 'pending'
                post['setup_code'] = setup
                status, data, _ = request(c, url, post); text = data.decode()
                assert status == 200 and 'Personas interesadas' in text
                assert '&lt;img src=x onerror=alert(1)&gt;' in text and 'https://wa.me/573001234567?' in text
                state = json.loads((private/'state.json').read_text()); assert state['state'] == 'registered'
                records = list(private.glob('record-*.json')); assert len(records) == 1
                raw = records[0].read_text(); rec = json.loads(raw)
                assert rec['version']=='PNR/0.2.0' and len(rec['negative'])==2 and len(rec['verifier'])==64
                assert a not in raw and b not in raw and setup not in raw
                anonymous = client(); assert b'Configura tu acceso' not in request(anonymous, url)[1]
                token = csrf(text)
                status, out, _ = request(c, url+'?export=json'); assert status == 200 and json.loads(out)['registros'][0]['respuestas']['programa']=='=2+2'
                status, out, _ = request(c, url+'?export=csv'); assert status == 200
                rows = list(csv.reader(io.StringIO(out.decode('utf-8-sig')), delimiter=';'))
                assert len(rows)==2 and "'=2+2" in rows[1] and '3001234567' in rows[1]
                status, data, _ = request(c, url, {'csrf':token,'action':'logout'})
                text=data.decode(); assert 'Accede a tus registros' in text
                token=csrf(text)
                status, data, _=request(c,url,{'csrf':token,'action':'login','secret_a':a+'x','secret_b':b})
                assert status==200 and 'clave o la llave no coinciden' in data.decode()
                status, data, _=request(c,url,{'csrf':token,'action':'login','secret_a':a,'secret_b':'2b'*32})
                assert status==200 and 'clave o la llave no coinciden' in data.decode()
                status, data, _=request(c,url,{'csrf':token,'action':'login','secret_a':a,'secret_b':b})
                assert status==200 and 'Personas interesadas' in data.decode()
                # La ausencia o alteración de la historia de acceso no debe reabrir el alta.
                os.chmod(records[0],0o600); records[0].write_text(raw+' ')
                status, data, _=request(c,url); assert status==503 and b'Configura tu acceso' not in data
                records[0].write_text(raw)
                assert request(c,url)[0]==200
                (private/'state.json').unlink()
                status, data, _=request(c,url); assert status==503 and b'Configura tu acceso' not in data
                shutil.rmtree(private)
                status, data, _=request(c,url); assert status==503 and not private.exists()
                print('PNR: alta única, código de instalación, dos secretos, sesión, datos privados, CSV/JSON y fallo cerrado verificados.')
            finally:
                php.terminate()
                try: php.wait(timeout=5)
                except subprocess.TimeoutExpired: php.kill(); php.wait()
                mock.shutdown(); mock.server_close()


if __name__ == '__main__':
    main()
