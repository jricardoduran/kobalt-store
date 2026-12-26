<?php
declare(strict_types=1);
/* Panel de solo lectura para la trayectoria privada de Kobalt Partners. */
const PARTNERS_ENDPOINT = 'https://kobalt-partners.jricardoduran.workers.dev/admin/respuestas';
const PARTNERS_SETUP_HASH = '__PANEL_SETUP_HASH__';
const PARTNERS_BEARER = '__PANEL_BEARER__';

header('Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0');
header('Pragma: no-cache');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");

$https = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== '' && strtolower((string)$_SERVER['HTTPS']) !== 'off';
$local = getenv('KOBALT_LOCAL_TEST') === '1' && in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true);
if (!$https && !$local) { http_response_code(403); exit('Abre este panel mediante HTTPS.'); }
if (strpos(PARTNERS_BEARER, '__PANEL_') === 0 || strpos(PARTNERS_SETUP_HASH, '__PANEL_') === 0) { http_response_code(503); exit('El panel aún no está configurado.'); }


/** Qipu PNR 0.2.0 — experimental; no HTTP, PAO or session adapter. */
final class QipuPNR
{
    public const VERSION = 'PNR/0.2.0';
    public const RECORD_BYTES = 49;
    private const PREFIX = "QIPU/PNR/0.2.0/";

    public const ITERATIONS = 600000;
    // Best effort only; PHP strings and runtime may retain copies.
    private static function wipe(string &$s): void {
        if (function_exists('sodium_memzero')) { sodium_memzero($s); } else { $s = ''; }
    }

    private static function frame(string $s): string
    {
        if (strlen($s) < 1 || strlen($s) > 4096) {
            throw new InvalidArgumentException('Credential length outside 1..4096 bytes');
        }
        return pack('N', strlen($s)) . $s;
    }

    private static function root(string $a, string $b, string $salt): string
    {
        $a = self::frame($a);
        $b = self::frame($b);
        $key = hash('sha256', self::PREFIX . "KEY\0" . $b, true);
        try {
            return hash_hmac('sha256', self::PREFIX . "ROOT\0" . $salt . $a, $key, true);
        } finally {
            self::wipe($a); self::wipe($b); self::wipe($key);
        }
    }

    private static function projection(string $root, string $salt): string
    {
        return substr(hash('sha256', self::PREFIX . "FILTER\0" . $salt . $root, true), 0, 1);
    }

    private static function verifier(string $root, string $salt): string
    {
        $material = hash_hkdf('sha256', $root, 256, self::PREFIX . 'GENERATE', $salt);
        try {
            $derived = hash_pbkdf2('sha256', $material, $salt, self::ITERATIONS, 32, true);
            try {
                return hash_hmac('sha256', self::PREFIX . "VERIFY\0" . $salt . $derived, $root, true);
            } finally { self::wipe($derived); }
        } finally { self::wipe($material); }
    }

    /** Returns salt (16 B) || projection (1 B) || verifier (32 B). */
    public static function register(string $a, string $b): string
    {
        $salt = random_bytes(16);
        $root = self::root($a, $b, $salt);
        try {
            return $salt . self::projection($root, $salt) . self::verifier($root, $salt);
        } finally { self::wipe($root); }
    }

    /** Only boolean result; caller must implement rate limits, timing policy and sessions. */
    public static function verify(string $a, string $b, string $record): bool
    {
        if (strlen($record) !== self::RECORD_BYTES) { return false; }
        $salt = substr($record, 0, 16);
        $root = self::root($a, $b, $salt);
        try {
            if (!hash_equals(substr($record, 16, 1), self::projection($root, $salt))) { return false; }
            return hash_equals(substr($record, 17, 32), self::verifier($root, $salt));
        } finally { self::wipe($root); }
    }
}

ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('kobalt_partners_panel_pnr');
session_set_cookie_params(['lifetime'=>0, 'path'=>'/', 'secure'=>!$local, 'httponly'=>true, 'samesite'=>'Strict']);
if (!session_start()) { http_response_code(503); exit('No fue posible iniciar la sesión.'); }
if (empty($_SESSION['csrf'])) { $_SESSION['csrf'] = bin2hex(random_bytes(32)); }
$csrf = (string)$_SESSION['csrf'];
$now = time();
if (!empty($_SESSION['auth']) && ($now - (int)($_SESSION['last'] ?? 0)) > 1800) { unset($_SESSION['auth'], $_SESSION['record']); }
if (!empty($_SESSION['auth'])) { $_SESSION['last'] = $now; }

/** Almacén independiente, de una sola autoridad, inspirado en Qipu PNR Autoridad 0.1.0. */
final class PartnersAuthStore {
    private static string $dir;
    private static function json(array $value): string { return json_encode($value, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
    private static function writeNew(string $path, string $bytes): void {
        $f = @fopen($path, 'xb');
        if (!$f) { throw new RuntimeException('No se pudo crear el almacenamiento de acceso.'); }
        try {
            if (fwrite($f, $bytes) !== strlen($bytes) || !fflush($f)) { throw new RuntimeException('No se pudo guardar el acceso.'); }
            if (function_exists('fsync') && !fsync($f)) { throw new RuntimeException('No se pudo consolidar el acceso.'); }
        } finally { fclose($f); }
        @chmod($path, 0600);
    }
    private static function replace(string $path, string $bytes): void {
        $tmp = $path.'.tmp-'.bin2hex(random_bytes(8));
        self::writeNew($tmp, $bytes);
        if (!@rename($tmp, $path)) { @unlink($tmp); throw new RuntimeException('No se pudo consolidar el acceso.'); }
    }
    public static function open(): void {
        $root = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
        if ($root === false || !is_dir($root)) { throw new RuntimeException('El servidor no informa una raíz web válida.'); }
        $configured = getenv('KOBALT_PARTNERS_DATA_DIR');
        $name = '.kobalt-partners-'.substr(hash('sha256', __FILE__.'|'.PARTNERS_BEARER), 0, 20);
        $target = is_string($configured) && $configured !== '' ? $configured : dirname($root).DIRECTORY_SEPARATOR.$name;
        if ($target === '' || $target[0] !== DIRECTORY_SEPARATOR) { throw new RuntimeException('El almacenamiento debe tener una ruta absoluta.'); }
        $parent = realpath(dirname($target));
        if ($parent === false || !is_dir($parent) || !is_writable($parent)) { throw new RuntimeException('El panel necesita un directorio privado escribible fuera de la raíz web.'); }
        $prefix = rtrim($root, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR;
        if ($root === DIRECTORY_SEPARATOR || $parent === $root || str_starts_with($parent.DIRECTORY_SEPARATOR, $prefix)) { throw new RuntimeException('El almacenamiento debe estar fuera de la raíz web.'); }
        $base = basename($target);
        if ($base === '.' || $base === '..' || $base === '') { throw new RuntimeException('Ruta de almacenamiento inválida.'); }
        $target = $parent.DIRECTORY_SEPARATOR.$base;
        $marker = $parent.DIRECTORY_SEPARATOR.$base.'.creado';
        if (is_link($target) || is_link($marker)) { throw new RuntimeException('Almacenamiento de acceso inválido.'); }
        umask(0077);
        if (!is_dir($target)) {
            if (file_exists($target) || file_exists($marker)) { throw new RuntimeException('Falta el almacenamiento anterior: restaura la copia privada.'); }
            // El marcador es independiente del directorio para no reabrir el alta si se borra el estado.
            self::writeNew($marker, 'kobalt-partners-pnr-v1');
            if (!@mkdir($target, 0700)) { throw new RuntimeException('No se pudo crear el directorio privado.'); }
            self::writeNew($target.'/state.json', self::json(['state'=>'pending', 'token_sha256'=>PARTNERS_SETUP_HASH]));
            // Crear el cerrojo al final impide que otra solicitud observe una inicialización incompleta.
            self::writeNew($target.'/lock', '');
        }
        $real = realpath($target);
        if ($real === false || $real !== $target || !is_file($marker) || !is_file($target.'/lock') || is_link($target.'/lock')) { throw new RuntimeException('Almacenamiento privado incompleto.'); }
        self::$dir = $target;
    }
    public static function locked(callable $fn) {
        $f = @fopen(self::$dir.'/lock', 'r+');
        if (!$f) { throw new RuntimeException('Bloqueo no disponible.'); }
        try {
            if (!flock($f, LOCK_EX)) { throw new RuntimeException('Bloqueo no disponible.'); }
            return $fn();
        } finally { flock($f, LOCK_UN); fclose($f); }
    }
    private static function read(string $path): string {
        if (!is_file($path) || is_link($path) || filesize($path) > 8192) { throw new RuntimeException('Estado de acceso ausente o inválido.'); }
        $value = @file_get_contents($path);
        if (!is_string($value)) { throw new RuntimeException('No se pudo leer el acceso.'); }
        return $value;
    }
    public static function state(): array {
        $state = json_decode(self::read(self::$dir.'/state.json'), true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($state)) { throw new RuntimeException('Estado de acceso inválido.'); }
        if (($state['state'] ?? null) === 'pending') {
            if (!is_string($state['token_sha256'] ?? null) || !hash_equals(PARTNERS_SETUP_HASH, $state['token_sha256']) || glob(self::$dir.'/record-*.json') !== []) { throw new RuntimeException('Estado de acceso incompleto; se requiere recuperación.'); }
            return $state;
        }
        $id = $state['sha256'] ?? null;
        if (($state['state'] ?? null) !== 'registered' || !is_string($id) || !preg_match('/\A[a-f0-9]{64}\z/', $id)) { throw new RuntimeException('Estado de acceso inválido.'); }
        $raw = self::read(self::$dir.'/record-'.$id.'.json');
        if (!hash_equals($id, hash('sha256', $raw))) { throw new RuntimeException('No se pudo verificar el acceso.'); }
        $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($data) || ($data['version'] ?? null) !== QipuPNR::VERSION) { throw new RuntimeException('Versión de acceso inválida.'); }
        foreach (['salt'=>32, 'negative'=>2, 'verifier'=>64] as $key=>$len) {
            if (!is_string($data[$key] ?? null) || strlen($data[$key]) !== $len || !ctype_xdigit($data[$key])) { throw new RuntimeException('Registro de acceso inválido.'); }
        }
        $record = hex2bin($data['salt'].$data['negative'].$data['verifier']);
        if ($record === false) { throw new RuntimeException('Registro de acceso inválido.'); }
        $state['record'] = $record;
        return $state;
    }
    public static function throttle(): void {
        $path = self::$dir.'/rate.json'; $now = time(); $times = [];
        if (file_exists($path)) {
            $data = json_decode(self::read($path), true, 512, JSON_THROW_ON_ERROR);
            if (!is_array($data)) { throw new RuntimeException('Control de intentos inválido.'); }
            $times = array_values(array_filter($data, static fn($x)=>is_int($x) && $x > $now - 60));
        }
        if (count($times) >= 5) { throw new DomainException('Demasiados intentos. Espera un minuto.'); }
        $times[] = $now; self::replace($path, self::json($times));
    }
    public static function clearRate(): void { self::replace(self::$dir.'/rate.json', '[]'); }
    public static function register(string $token, string $a, string $b): string {
        $state = self::state();
        if ($state['state'] !== 'pending') { throw new DomainException('La configuración inicial ya está cerrada.'); }
        if (!hash_equals($state['token_sha256'], hash('sha256', $token))) { throw new DomainException('El código de instalación no coincide.'); }
        $record = QipuPNR::register($a, $b);
        $json = self::json(['version'=>QipuPNR::VERSION, 'salt'=>bin2hex(substr($record,0,16)), 'negative'=>bin2hex(substr($record,16,1)), 'verifier'=>bin2hex(substr($record,17))]);
        $id = hash('sha256', $json); $path = self::$dir.'/record-'.$id.'.json';
        self::writeNew($path, $json); @chmod($path, 0400);
        self::replace(self::$dir.'/state.json', self::json(['state'=>'registered', 'sha256'=>$id]));
        return $id;
    }
}

function postText(string $name): string { $x = $_POST[$name] ?? ''; return is_string($x) ? $x : ''; }
$error = ''; $setupRequired = false; $storeReady = false; $storedState = null;
try {
    PartnersAuthStore::open();
    $storedState = PartnersAuthStore::locked(static fn()=>PartnersAuthStore::state());
    $setupRequired = $storedState['state'] === 'pending'; $storeReady = true;
    if (!empty($_SESSION['auth']) && ($setupRequired || !hash_equals((string)($storedState['sha256'] ?? ''), (string)($_SESSION['record'] ?? '')))) { unset($_SESSION['auth'], $_SESSION['record']); }
} catch (Throwable $e) { http_response_code(503); unset($_SESSION['auth'], $_SESSION['record']); $error = 'El almacenamiento privado no está disponible o está incompleto. Verifica la ruta y restaura el estado si corresponde.'; }

if ($storeReady && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!hash_equals($csrf, postText('csrf'))) { http_response_code(403); exit('La sesión expiró. Recarga la página.'); }
    $action = postText('action');
    if ($action === 'logout') { $_SESSION = []; session_destroy(); header('Location: '.basename((string)$_SERVER['SCRIPT_NAME'])); exit; }
    if ($action === 'setup' || $action === 'login') {
        $a = postText('secret_a'); $b = strtolower(trim(postText('secret_b')));
        try {
            if (strlen($a) < 12 || strlen($a) > 256 || strlen($b) !== 64 || !ctype_xdigit($b)) { throw new DomainException('Revisa tu clave y tu llave de acceso.'); }
            if ($action === 'setup' && $a !== postText('confirm_a')) { throw new DomainException('Las claves no coinciden.'); }
            $id = PartnersAuthStore::locked(static function() use ($action, $a, $b) {
                PartnersAuthStore::throttle();
                $s = PartnersAuthStore::state();
                if ($action === 'setup') { $id = PartnersAuthStore::register(trim(postText('setup_code')), $a, $b); }
                else {
                    if ($s['state'] !== 'registered' || !QipuPNR::verify($a, $b, $s['record'])) { throw new DomainException('La clave o la llave no coinciden.'); }
                    $id = $s['sha256'];
                }
                PartnersAuthStore::clearRate(); return $id;
            });
            session_regenerate_id(true); $_SESSION['auth'] = true; $_SESSION['last'] = $now; $_SESSION['record'] = $id; $_SESSION['csrf'] = bin2hex(random_bytes(32));
            header('Location: '.basename((string)$_SERVER['SCRIPT_NAME'])); exit;
        } catch (DomainException $e) { usleep(350000); $error = $e->getMessage(); }
        catch (Throwable $e) { http_response_code(503); $error = 'No se pudo verificar el acceso. Revisa el almacenamiento privado.'; }
        finally { $a = ''; $b = ''; }
    }
}

function h($value): string { return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function displayValue($value): string {
    if (is_bool($value)) { return $value ? 'Sí' : 'No'; }
    if ($value === null) { return ''; }
    if (is_scalar($value)) { return (string)$value; }
    $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    return $json === false ? '' : $json;
}
function csvValue($value): string {
    $text = displayValue($value);
    return preg_match('/^[\x00-\x20]*[=+\-@\t\r]/u', $text) === 1 ? "'".$text : $text;
}
function dateColombia($value): string {
    try { return (new DateTimeImmutable((string)$value))->setTimezone(new DateTimeZone('America/Bogota'))->format('d/m/Y g:i a'); }
    catch (Throwable $e) { return (string)$value; }
}
function whatsappUrl($value): string {
    $digits = preg_replace('/\D+/', '', (string)$value) ?? '';
    if (strlen($digits) === 10) { $digits = '57'.$digits; }
    return preg_match('/^[0-9]{10,15}$/D', $digits) ? 'https://wa.me/'.$digits.'?text='.rawurlencode('Hola, te escribimos de Kobalt Partners.') : '';
}
function fetchTrajectory(): array {
    if (!function_exists('curl_init')) { throw new RuntimeException('El servidor necesita la extensión cURL de PHP.'); }
    $ch = curl_init(PARTNERS_ENDPOINT);
    if ($ch === false) { throw new RuntimeException('No se pudo iniciar la consulta.'); }
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>10,CURLOPT_TIMEOUT=>30,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json','Authorization: Bearer '.PARTNERS_BEARER]]);
    $body = curl_exec($ch); $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    if (!is_string($body) || $status !== 200 || strlen($body) > 8000000) { throw new RuntimeException('No fue posible consultar los registros. Inténtalo nuevamente.'); }
    $data = json_decode($body, true);
    if (!is_array($data) || ($data['ok'] ?? false) !== true || !isset($data['registros']) || !is_array($data['registros'])) { throw new RuntimeException('La respuesta recibida no es válida.'); }
    return $data;
}
$labels = ['nombre'=>'Nombre','whatsapp'=>'WhatsApp','edad'=>'Edad','estudios'=>'Estudios','programa'=>'Carrera o grado','ciudad'=>'Ciudad','instagram'=>'Instagram','consentimiento'=>'Autorización'];
$authenticated = !empty($_SESSION['auth']); $data = null; $records = [];
if ($authenticated) {
    try { $data = fetchTrajectory(); $records = $data['registros']; }
    catch (Throwable $e) { $error = $e->getMessage(); }
}
if ($authenticated && $data !== null && isset($_GET['export'])) {
    $format = (string)$_GET['export']; $stamp = (new DateTimeImmutable('now', new DateTimeZone('America/Bogota')))->format('Y-m-d_Hi');
    if ($format === 'json') {
        header('Content-Type: application/json; charset=utf-8'); header('Content-Disposition: attachment; filename="kobalt-partners-'.$stamp.'.json"');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT); exit;
    }
    if ($format === 'csv') {
        header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="kobalt-partners-'.$stamp.'.csv"');
        $columns = array_keys($labels);
        foreach ($records as $row) { foreach (($row['respuestas'] ?? []) as $key=>$value) { if (!in_array((string)$key, $columns, true)) { $columns[] = (string)$key; } } }
        $stream = fopen('php://output', 'wb'); echo "\xEF\xBB\xBF";
        fputcsv($stream, array_map('csvValue', array_merge(['Fecha Colombia','ID','Corte','Disponible'], array_map(static function($k) use ($labels) { return $labels[$k] ?? $k; }, $columns))), ';', '"', '');
        foreach ($records as $row) {
            $values = [dateColombia($row['fecha'] ?? ''),$row['id'] ?? '',$row['corte'] ?? '',!empty($row['disponible']) ? 'Sí' : 'No'];
            foreach ($columns as $key) { $values[] = $row['respuestas'][$key] ?? ''; }
            fputcsv($stream, array_map('csvValue', $values), ';', '"', '');
        }
        fclose($stream); exit;
    }
    http_response_code(400); exit('Formato no disponible.');
}
usort($records, static function($a,$b) { return strcmp((string)($b['fecha'] ?? ''), (string)($a['fecha'] ?? '')); });
header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Registros · Kobalt Partners</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f6fb;color:#172540;font:15px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:inherit}button,input{font:inherit}.wrap{max-width:1080px;margin:auto;padding:26px 20px 70px}.top{display:flex;align-items:center;justify-content:space-between;gap:12px}.brand{font-weight:850;letter-spacing:-.04em;display:flex;gap:9px;align-items:center}.logo{display:grid;place-items:center;width:32px;height:32px;background:#2e4fd3;color:white;border-radius:10px}.brand small{font-size:10px;letter-spacing:.12em;color:#778399}.logout{border:0;background:none;color:#5b6880;cursor:pointer}.heading{margin:55px 0 25px}.tag{font-size:11px;letter-spacing:.13em;font-weight:800;color:#4162ce}.heading h1{font-size:clamp(32px,5vw,46px);letter-spacing:-.055em;line-height:1.1;margin:8px 0}.muted{color:#718096}.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:24px 0}.search{flex:1;min-width:210px;border:1px solid #d8e0eb;border-radius:12px;padding:12px 14px;background:white}.btn{display:inline-flex;justify-content:center;align-items:center;padding:11px 15px;border:0;border-radius:11px;background:#e9edfa;color:#304cbd;text-decoration:none;font-weight:750;cursor:pointer}.btn.primary{background:#3155dd;color:#fff}.btn.wa{background:#e4f8e9;color:#12663f}.cards{display:grid;gap:13px}.card,.empty,.error,.login{background:white;border:1px solid #e4e9f1;border-radius:18px;padding:22px}.cardtop{display:flex;justify-content:space-between;align-items:start;gap:10px}.card h2{font-size:20px;letter-spacing:-.035em;margin:0}.date{font-size:12px;color:#77849a}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px;margin:19px 0}.item strong{display:block;color:#7b8798;font-size:11px;text-transform:uppercase;letter-spacing:.07em;margin-bottom:4px}.item span{overflow-wrap:anywhere}.id{color:#8a96a8;font:11px/1.4 ui-monospace,monospace;overflow-wrap:anywhere}.error{color:#983b30;background:#fff1ed;border-color:#f3d4ca;margin:20px 0}.login{max-width:440px;margin:14vh auto 0;padding:32px}.login h1{font-size:30px;letter-spacing:-.05em;margin:18px 0 8px}.login label{display:block;font-weight:750;margin-top:24px}.login input{width:100%;padding:13px;border:1px solid #d2dce9;border-radius:11px;margin:7px 0 12px}.login .btn{width:100%}.setup-note{font-size:13px;color:#586a83}.login #generate-key{background:#e9edfa;color:#304cbd}.login small{display:block;color:#8390a2;margin-top:18px}.additional{margin:13px 0;color:#586a83}.additional summary{cursor:pointer;font-weight:700}.additional ul{padding-left:20px}@media(max-width:700px){.heading{margin-top:38px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap{padding:20px 14px 45px}.card{padding:18px}.toolbar .btn{flex:1}.cardtop{align-items:start}}
</style></head><body><main class="wrap">
<?php if (!$authenticated): ?>
<section class="login"><div class="brand"><span class="logo">K</span>KOBALT <small>PARTNERS</small></div>
<?php if (!$storeReady): ?><h1>No fue posible abrir el panel.</h1><p class="error" role="alert"><?=h($error)?></p>
<?php elseif ($setupRequired): ?>
<h1>Configura tu acceso.</h1><p class="muted">Elige tu clave y genera una llave privada. Necesitarás ambas para entrar.</p>
<?php if ($error !== ''): ?><p class="error" role="alert"><?=h($error)?></p><?php endif; ?>
<form method="post" autocomplete="off"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="setup">
<label for="setup-code">Código de instalación</label><input id="setup-code" name="setup_code" type="password" autocomplete="off" required>
<label for="secret-a">Tu clave</label><input id="secret-a" name="secret_a" type="password" autocomplete="new-password" minlength="12" maxlength="256" required>
<label for="confirm-a">Repite tu clave</label><input id="confirm-a" name="confirm_a" type="password" autocomplete="new-password" minlength="12" maxlength="256" required>
<label for="secret-b">Tu llave privada</label><input id="secret-b" name="secret_b" type="text" pattern="[0-9a-fA-F]{64}" minlength="64" maxlength="64" spellcheck="false" autocomplete="off" required>
<button class="btn" id="generate-key" type="button">Generar llave privada</button><p class="setup-note">Guarda esta llave en un lugar seguro antes de continuar. La necesitarás junto con tu clave cada vez que inicies sesión.</p>
<button class="btn primary" type="submit">Crear acceso y entrar →</button></form>
<script>document.getElementById('generate-key').addEventListener('click',()=>{const a=new Uint8Array(32);crypto.getRandomValues(a);document.getElementById('secret-b').value=Array.from(a,x=>x.toString(16).padStart(2,'0')).join('')});</script>
<?php else: ?>
<h1>Accede a tus registros.</h1><p class="muted">Consulta las personas interesadas en Kobalt Partners.</p>
<?php if ($error !== ''): ?><p class="error" role="alert"><?=h($error)?></p><?php endif; ?>
<form method="post" autocomplete="off"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="login">
<label for="secret-a">Tu clave</label><input id="secret-a" name="secret_a" type="password" autocomplete="current-password" required autofocus>
<label for="secret-b">Tu llave privada</label><input id="secret-b" name="secret_b" type="password" autocomplete="off" minlength="64" maxlength="64" required>
<button class="btn primary" type="submit">Entrar al panel →</button></form><small>Acceso privado para el equipo de Kobalt.</small>
<?php endif; ?></section>
<?php else: ?>
<header class="top"><div class="brand"><span class="logo">K</span>KOBALT <small>PARTNERS</small></div><form method="post"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="logout"><button class="logout" type="submit">Cerrar sesión</button></form></header>
<div class="heading"><span class="tag">TU COMUNIDAD</span><h1>Personas interesadas.</h1><p class="muted">Consulta los registros y conversa con cada persona por WhatsApp.</p></div>
<?php if ($error !== ''): ?><p class="error" role="alert"><?=h($error)?></p><?php else: ?>
<p><strong><?=count($records)?></strong> <?=count($records) === 1 ? 'registro recibido' : 'registros recibidos'?></p>
<div class="toolbar"><input id="search" class="search" type="search" placeholder="Buscar por nombre, ciudad o estudio" aria-label="Buscar registros"><a class="btn" href="?export=csv">Exportar CSV</a><a class="btn" href="?export=json">Exportar JSON</a></div>
<div class="cards" id="cards"><?php if (!$records): ?><div class="empty">Todavía no hay registros.</div><?php endif; ?>
<?php foreach ($records as $row): $answers=is_array($row['respuestas'] ?? null) ? $row['respuestas'] : []; $phone=whatsappUrl($answers['whatsapp'] ?? ''); ?>
<article class="card"><div class="cardtop"><div><h2><?=h($answers['nombre'] ?? 'Registro sin datos disponibles')?></h2><span class="date"><?=h(dateColombia($row['fecha'] ?? ''))?> · Colombia</span></div><?php if ($phone !== ''): ?><a class="btn wa" href="<?=h($phone)?>" target="_blank" rel="noopener noreferrer">Escribir ↗</a><?php endif; ?></div>
<?php if (empty($row['disponible'])): ?><p class="muted">La información de este registro no está disponible.</p><?php else: ?>
<div class="grid"><?php foreach (['whatsapp','edad','estudios','programa','ciudad','instagram','consentimiento'] as $field): if (!array_key_exists($field,$answers)) continue; ?><div class="item"><strong><?=h($labels[$field])?></strong><span><?=h(displayValue($answers[$field]))?></span></div><?php endforeach; ?></div>
<?php $extras=array_diff_key($answers,$labels); if ($extras): ?><details class="additional"><summary>Otros datos</summary><ul><?php foreach ($extras as $key=>$value): ?><li><strong><?=h($key)?>:</strong> <?=h(displayValue($value))?></li><?php endforeach; ?></ul></details><?php endif; ?>
<?php endif; ?><div class="id">Registro <?=h($row['id'] ?? '')?></div></article><?php endforeach; ?></div>
<p id="none" class="muted" hidden>No encontramos registros con esa búsqueda.</p>
<script>const q=document.getElementById('search'),cards=[...document.querySelectorAll('.card')],empty=document.getElementById('none');q.addEventListener('input',()=>{const s=q.value.trim().toLocaleLowerCase('es');let n=0;for(const card of cards){const show=card.textContent.toLocaleLowerCase('es').includes(s);card.hidden=!show;if(show)n++}empty.hidden=n!==0||!s});</script>
<?php endif; ?><?php endif; ?></main></body></html>
