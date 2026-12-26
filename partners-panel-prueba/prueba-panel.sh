#!/usr/bin/env bash
set -euo pipefail
SRC_DIR="${1:-$(cd "$(dirname "$0")/.." && pwd)/admin}"
TMP_DIR="$(mktemp -d)"
PHP_PID=''; NODE_PID=''
cleanup(){ [ -z "$PHP_PID" ] || kill "$PHP_PID" 2>/dev/null || true; [ -z "$NODE_PID" ] || kill "$NODE_PID" 2>/dev/null || true; rm -rf "$TMP_DIR"; }
trap cleanup EXIT
php -l "$SRC_DIR/panel-plantilla.php"
python3 - "$SRC_DIR/panel-plantilla.php" "$TMP_DIR/panel.php" <<'PY'
import hashlib,pathlib,sys
s=pathlib.Path(sys.argv[1]).read_text()
salt='sal-de-prueba'; password='password-de-prueba'
digest=hashlib.pbkdf2_hmac('sha256',password.encode(),salt.encode(),210000,32).hex()
s=s.replace('__PANEL_SALT__',salt).replace('__PANEL_PASSWORD_HASH__',digest).replace('__PANEL_BEARER__','a'*64)
s=s.replace('https://kobalt-partners.jricardoduran.workers.dev/admin/respuestas','http://127.0.0.1:18766/admin/respuestas')
pathlib.Path(sys.argv[2]).write_text(s)
PY
cat > "$TMP_DIR/mock.cjs" <<'JS'
require('http').createServer((req,res)=>{if(req.headers.authorization!=='Bearer '+'a'.repeat(64)){res.writeHead(401);return res.end()}res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,trayectoria:{corte:'test'},registros:[{id:'test-1',fecha:'2026-12-26T02:35:00Z',corte:'abc',disponible:true,respuestas:{nombre:'<img src=x onerror=alert(1)>',whatsapp:'3001234567',edad:22,estudios:'Universidad',programa:'=2+2',ciudad:'Bucaramanga',consentimiento:true}}]}))}).listen(18766,'127.0.0.1');
JS
node "$TMP_DIR/mock.cjs" >"$TMP_DIR/node.log" 2>&1 & NODE_PID=$!
KOBALT_LOCAL_TEST=1 php -S 127.0.0.1:18765 -t "$TMP_DIR" >"$TMP_DIR/php.log" 2>&1 & PHP_PID=$!
for i in $(seq 1 50); do if curl -fsS http://127.0.0.1:18765/panel.php -c "$TMP_DIR/cookies" -o "$TMP_DIR/login"; then break; fi; sleep .1; done
grep -q 'Contraseña del panel' "$TMP_DIR/login"
curl -fsS -b "$TMP_DIR/cookies" 'http://127.0.0.1:18765/panel.php?export=json' -o "$TMP_DIR/unauth"
grep -q 'Contraseña del panel' "$TMP_DIR/unauth"
CSRF="$(python3 - "$TMP_DIR/login" <<'PY'
import re,sys
s=open(sys.argv[1]).read(); print(re.search(r'name="csrf" value="([^"]+)',s).group(1))
PY
)"
curl -fsS -b "$TMP_DIR/cookies" -c "$TMP_DIR/cookies" -d "action=login&csrf=$CSRF&password=password-de-prueba" -L http://127.0.0.1:18765/panel.php -o "$TMP_DIR/panel"
grep -q 'Personas interesadas' "$TMP_DIR/panel"
grep -q '&lt;img src=x onerror=alert(1)&gt;' "$TMP_DIR/panel"
grep -q 'https://wa.me/573001234567?' "$TMP_DIR/panel"
curl -fsS -b "$TMP_DIR/cookies" 'http://127.0.0.1:18765/panel.php?export=csv' -o "$TMP_DIR/registros.csv"
python3 - "$TMP_DIR/registros.csv" <<'PY'
import csv,sys
with open(sys.argv[1],encoding='utf-8-sig',newline='') as f:
 data=list(csv.reader(f,delimiter=';'))
assert len(data)==2 and "'=2+2" in data[1], data
assert '3001234567' in data[1]
PY
curl -fsS -b "$TMP_DIR/cookies" 'http://127.0.0.1:18765/panel.php?export=json' -o "$TMP_DIR/registros.json"
python3 - "$TMP_DIR/registros.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]));assert d['registros'][0]['respuestas']['programa']=='=2+2'
PY
echo 'PHP: acceso privado, consulta simulada, HTML escapado, WhatsApp, CSV seguro y JSON verificados.'
