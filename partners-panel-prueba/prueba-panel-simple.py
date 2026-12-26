#!/usr/bin/env python3
"""Prueba funcional del primer ingreso y la consulta con datos ficticios."""
import contextlib
import csv
import http.cookiejar
import http.server
import io
import json
import os
from pathlib import Path
import re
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


class Authority(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Authorization') != 'Bearer ' + 'a' * 64:
            self.send_response(401); self.end_headers(); return
        data = {'ok': True, 'trayectoria': {'corte': 'test'}, 'registros': [{
            'id':'ficticio-1','fecha':'2026-12-26T02:35:00Z','corte':'abc','disponible':True,
            'respuestas': {'nombre':'<img src=x onerror=alert(1)>','whatsapp':'3001234567','edad':22,
                           'estudios':'Universidad','programa':'=2+2','ciudad':'Bucaramanga','consentimiento':True}}]}
        body=json.dumps(data).encode();self.send_response(200);self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def log_message(self, *args): pass


def client(): return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def request(c,url,data=None):
    payload=None if data is None else urllib.parse.urlencode(data).encode()
    try:
        with c.open(url,payload,timeout=25) as response: return response.status,response.read(),response.headers
    except urllib.error.HTTPError as e: return e.code,e.read(),e.headers
def csrf(data):
    m=re.search(r'name="csrf" value="([0-9a-f]+)"',data.decode());assert m,'Falta CSRF';return m.group(1)
def start(port,root,env,log):
    return subprocess.Popen(['php','-S',f'127.0.0.1:{port}','-t',str(root)],env=env,stdout=log,stderr=log)
def ready(url):
    for _ in range(100):
        try:return request(client(),url)
        except urllib.error.URLError:time.sleep(.1)
    raise AssertionError('El servidor PHP no inició')
def stop(proc):
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill();proc.wait()


def main():
    src=Path(sys.argv[1] if len(sys.argv)>1 else 'partners-src/admin/panel-simple-plantilla.php')
    subprocess.run(['php','-l',str(src)],check=True)
    password='mi-clave-suficientemente-larga'
    with tempfile.TemporaryDirectory(prefix='panel-simple-') as tmp:
        base=Path(tmp); web=base/'web'; web.mkdir(); state=web/'.estado.php'
        mock=http.server.ThreadingHTTPServer(('127.0.0.1',0),Authority)
        threading.Thread(target=mock.serve_forever,daemon=True).start()
        source=src.read_text().replace('__PANEL_BEARER__','a'*64)
        source=source.replace('https://kobalt-partners.jricardoduran.workers.dev/admin/respuestas',f'http://127.0.0.1:{mock.server_port}/admin/respuestas')
        (web/'panel.php').write_text(source);port=unused_port();url=f'http://127.0.0.1:{port}/panel.php'
        env=dict(os.environ,KOBALT_LOCAL_TEST='1',KOBALT_PARTNERS_AUTH_FILE=str(state))
        with open(base/'php.log','w+') as log:
            php=start(port,web,env,log)
            try:
                assert ready(url)[0]==200
                c=client(); status,data,_=request(c,url)
                assert status==200 and 'Crea tu contraseña' in data.decode()
                assert 'Crea tu contraseña' in request(c,url+'?export=json')[1].decode()
                assert request(c,f'http://127.0.0.1:{port}/.estado.php')[0]==404
                token=csrf(data)
                form={'csrf':token,'action':'register','password':password,'confirm_password':password+'x'}
                assert 'contraseñas no coinciden' in request(c,url,form)[1].decode()
                form['confirm_password']=password
                status,data,_=request(c,url,form)
                assert status==200 and 'Personas interesadas' in data.decode()
                assert '&lt;img src=x onerror=alert(1)&gt;' in data.decode()
                assert 'https://wa.me/573001234567?' in data.decode()
                stored=state.read_text();assert password not in stored
                contents=json.loads(stored.split('\n',1)[1]);assert contents['hash'].startswith('$2')
                other=client(); other_page=request(other,url)[1]
                assert 'Accede a tus registros' in other_page.decode()
                repeated={'csrf':csrf(other_page),'action':'register','password':password,'confirm_password':password}
                assert 'ya fue configurada' in request(other,url,repeated)[1].decode()
                assert json.loads(state.read_text().split('\n',1)[1])['hash']==contents['hash']
                status,out,_=request(c,url+'?export=json');assert status==200 and json.loads(out)['registros'][0]['respuestas']['programa']=='=2+2'
                status,out,_=request(c,url+'?export=csv');assert status==200
                rows=list(csv.reader(io.StringIO(out.decode('utf-8-sig')),delimiter=';'))
                assert len(rows)==2 and "'=2+2" in rows[1] and '3001234567' in rows[1]
                token=csrf(data);status,out,_=request(c,url,{'csrf':token,'action':'logout'})
                assert 'Accede a tus registros' in out.decode();token=csrf(out)
                status,out,_=request(c,url,{'csrf':token,'action':'login','password':password+'x'})
                assert status==200 and 'contraseña no coincide' in out.decode()
                status,out,_=request(c,url,{'csrf':token,'action':'login','password':password})
                assert status==200 and 'Personas interesadas' in out.decode()
                for _ in range(5):
                    one=client();page=request(one,url)[1]
                    assert 'contraseña no coincide' in request(one,url,{'csrf':csrf(page),'action':'login','password':password+'x'})[1].decode()
                blocked=client();page=request(blocked,url)[1]
                assert 'Demasiados intentos' in request(blocked,url,{'csrf':csrf(page),'action':'login','password':password})[1].decode()
                original=state.read_text();state.write_text('archivo incompleto')
                status,out,_=request(c,url);assert status==503 and 'Crea tu contraseña' not in out.decode()
                state.write_text(original);assert request(c,url)[0]==200
                # Sin configuración especial, guarda el único registro fuera de la raíz pública si es posible.
                port2=unused_port();url2=f'http://127.0.0.1:{port2}/panel.php'
                env2=dict(env);env2.pop('KOBALT_PARTNERS_AUTH_FILE')
                php2=start(port2,web,env2,log)
                try:
                    status,out,_=ready(url2);assert status==200 and 'Crea tu contraseña' in out.decode()
                    stores=list(base.glob('.kobalt-partners-*.php'));assert len(stores)==1
                    c2=client();page=request(c2,url2)[1];form={'csrf':csrf(page),'action':'register','password':password,'confirm_password':password}
                    assert 'Personas interesadas' in request(c2,url2,form)[1].decode()
                    (web/'panel.php').rename(web/'panel-nuevo.php')
                    renamed=f'http://127.0.0.1:{port2}/panel-nuevo.php'
                    assert 'Accede a tus registros' in request(client(),renamed)[1].decode()
                finally:stop(php2)
                print('Primer ingreso único, contraseña, sesiones, integridad, límite de intentos y CSV/JSON verificados.')
            finally:
                stop(php);mock.shutdown();mock.server_close()


if __name__=='__main__':main()
