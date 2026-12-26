<?php
declare(strict_types=1);
/* Panel de solo lectura para la trayectoria privada de Kobalt Partners. */
const PARTNERS_ENDPOINT = 'https://kobalt-partners.jricardoduran.workers.dev/admin/respuestas';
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
if (strpos(PARTNERS_BEARER, '__PANEL_') === 0) { http_response_code(503); exit('El panel aún no está configurado.'); }

ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
session_name('kobalt_partners_simple');
session_set_cookie_params(['lifetime'=>0, 'path'=>'/', 'secure'=>!$local, 'httponly'=>true, 'samesite'=>'Strict']);
if (!session_start()) { http_response_code(503); exit('No fue posible iniciar la sesión.'); }
if (empty($_SESSION['csrf'])) { $_SESSION['csrf'] = bin2hex(random_bytes(32)); }
$csrf = (string)$_SESSION['csrf'];
$now = time();
if (!empty($_SESSION['auth']) && ($now - (int)($_SESSION['last'] ?? 0)) > 1800) { unset($_SESSION['auth'], $_SESSION['record']); }
if (!empty($_SESSION['auth'])) { $_SESSION['last'] = $now; }

/** Un registro de acceso por carpeta. Nunca guarda la contraseña original. */
final class AccesoPartners {
    private const PREFIX = "<?php http_response_code(404); exit; ?>\n";
    private static function path(): string {
        $override = getenv('KOBALT_PARTNERS_AUTH_FILE');
        if (is_string($override) && $override !== '') {
            if ($override[0] !== DIRECTORY_SEPARATOR || substr($override, -4) !== '.php') { throw new RuntimeException('Ruta de acceso inválida.'); }
            return $override;
        }
        $name = '.kobalt-partners-'.substr(hash('sha256', __DIR__), 0, 20).'.php';
        $root = realpath((string)($_SERVER['DOCUMENT_ROOT'] ?? ''));
        $places = [];
        if ($root !== false && $root !== DIRECTORY_SEPARATOR) { $places[] = dirname($root); }
        $places[] = __DIR__; $places = array_values(array_unique($places));
        $found = [];
        foreach ($places as $place) {
            $path = $place.DIRECTORY_SEPARATOR.$name;
            if (is_link($path)) { throw new RuntimeException('Registro de acceso inválido.'); }
            if (file_exists($path)) { $found[] = $path; }
        }
        if (count($found) > 1) { throw new RuntimeException('Más de un registro de acceso.'); }
        if (count($found) === 1) { return $found[0]; }
        foreach ($places as $place) { if (is_dir($place) && is_writable($place)) { return $place.DIRECTORY_SEPARATOR.$name; } }
        throw new RuntimeException('No es posible guardar el acceso.');
    }
    private static function save($file, array $state): void {
        $raw = self::PREFIX.json_encode($state, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        rewind($file);
        if (!ftruncate($file, 0) || fwrite($file, $raw) !== strlen($raw) || !fflush($file)) { throw new RuntimeException('No se pudo guardar el acceso.'); }
        if (function_exists('fsync') && !fsync($file)) { throw new RuntimeException('No se pudo guardar el acceso.'); }
    }
    public static function withRecord(callable $operation) {
        $path = self::path();
        if (is_link($path)) { throw new RuntimeException('Registro de acceso inválido.'); }
        umask(0077); $file = @fopen($path, 'x+b'); $new = $file !== false;
        if (!$new) {
            if (!is_file($path) || is_link($path)) { throw new RuntimeException('Registro de acceso no disponible.'); }
            $file = @fopen($path, 'r+b');
        }
        if (!$file) { throw new RuntimeException('No se pudo abrir el registro de acceso.'); }
        if ($new) { @chmod($path, 0600); }
        try {
            if (!flock($file, LOCK_EX)) { throw new RuntimeException('No se pudo bloquear el registro.'); }
            if ($new) { self::save($file, ['version'=>1, 'hash'=>null, 'intentos'=>[]]); }
            rewind($file); $raw = stream_get_contents($file, 8193);
            if (!is_string($raw) || strlen($raw) > 8192 || strncmp($raw, self::PREFIX, strlen(self::PREFIX)) !== 0) { throw new RuntimeException('Registro de acceso incompleto.'); }
            $state = json_decode(substr($raw, strlen(self::PREFIX)), true, 512, JSON_THROW_ON_ERROR);
            if (!is_array($state) || ($state['version'] ?? null) !== 1 || !array_key_exists('hash', $state) || !is_array($state['intentos'] ?? null)) { throw new RuntimeException('Registro de acceso inválido.'); }
            if ($state['hash'] !== null && (!is_string($state['hash']) || (password_get_info($state['hash'])['algoName'] ?? 'unknown') !== 'bcrypt')) { throw new RuntimeException('Verificador de acceso inválido.'); }
            return $operation($file, $state);
        } finally { flock($file, LOCK_UN); fclose($file); }
    }
    public static function state(): array {
        return self::withRecord(static fn($file, $state)=>$state);
    }
    public static function register(string $password): string {
        return self::withRecord(static function($file, $state) use ($password) {
            if ($state['hash'] !== null) { throw new DomainException('La contraseña ya fue configurada. Ingresa con ella.'); }
            $hash = password_hash($password, PASSWORD_BCRYPT);
            if (!is_string($hash)) { throw new RuntimeException('No fue posible guardar la contraseña.'); }
            $state['hash'] = $hash; $state['intentos'] = []; self::save($file, $state);
            return hash('sha256', $hash);
        });
    }
    public static function login(string $password): ?string {
        return self::withRecord(static function($file, $state) use ($password) {
            if (!is_string($state['hash'])) { throw new DomainException('Primero crea tu contraseña.'); }
            $now = time();
            $state['intentos'] = array_values(array_filter($state['intentos'], static fn($x)=>is_int($x) && $x > $now - 60));
            if (count($state['intentos']) >= 5) { throw new DomainException('Demasiados intentos. Espera un minuto.'); }
            $state['intentos'][] = $now; self::save($file, $state);
            if (!password_verify($password, $state['hash'])) { return null; }
            $state['intentos'] = []; self::save($file, $state);
            return hash('sha256', $state['hash']);
        });
    }
}

function postText(string $name): string { $x = $_POST[$name] ?? ''; return is_string($x) ? $x : ''; }
$error = ''; $setupRequired = false; $storeReady = false;
try {
    $state = AccesoPartners::state(); $setupRequired = $state['hash'] === null; $storeReady = true;
    if (!empty($_SESSION['auth']) && ($setupRequired || !hash_equals(hash('sha256', (string)$state['hash']), (string)($_SESSION['record'] ?? '')))) { unset($_SESSION['auth'], $_SESSION['record']); }
} catch (Throwable $e) {
    http_response_code(503); unset($_SESSION['auth'], $_SESSION['record']);
    $error = 'No se pudo leer o guardar el acceso. Revisa los permisos del servidor y conserva el archivo de acceso existente.';
}
if ($storeReady && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!hash_equals($csrf, postText('csrf'))) { http_response_code(403); exit('La sesión expiró. Recarga la página.'); }
    $action = postText('action');
    if ($action === 'logout') { $_SESSION = []; session_destroy(); header('Location: '.basename((string)$_SERVER['SCRIPT_NAME'])); exit; }
    if ($action === 'register' || $action === 'login') {
        $password = postText('password');
        try {
            if (strlen($password) < 12 || strlen($password) > 72 || strpos($password, "\0") !== false) { throw new DomainException('Usa una contraseña de 12 a 72 bytes.'); }
            if ($action === 'register' && !hash_equals($password, postText('confirm_password'))) { throw new DomainException('Las contraseñas no coinciden.'); }
            $id = $action === 'register' ? AccesoPartners::register($password) : AccesoPartners::login($password);
            if ($id === null) { throw new DomainException('La contraseña no coincide.'); }
            session_regenerate_id(true); $_SESSION['auth'] = true; $_SESSION['last'] = $now; $_SESSION['record'] = $id; $_SESSION['csrf'] = bin2hex(random_bytes(32));
            header('Location: '.basename((string)$_SERVER['SCRIPT_NAME'])); exit;
        } catch (DomainException $e) {
            usleep(250000); $error = $e->getMessage();
            try { $setupRequired = AccesoPartners::state()['hash'] === null; } catch (Throwable $ignored) { $storeReady = false; http_response_code(503); }
        } catch (Throwable $e) { http_response_code(503); $error = 'No se pudo verificar el acceso. Revisa el archivo de acceso.'; $storeReady = false; }
        finally { $password = ''; }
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
*{box-sizing:border-box}body{margin:0;background:#f4f6fb;color:#172540;font:15px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:inherit}button,input{font:inherit}.wrap{max-width:1080px;margin:auto;padding:26px 20px 70px}.top{display:flex;align-items:center;justify-content:space-between;gap:12px}.brand{font-weight:850;letter-spacing:-.04em;display:flex;gap:9px;align-items:center}.logo{display:grid;place-items:center;width:32px;height:32px;background:#2e4fd3;color:white;border-radius:10px}.brand small{font-size:10px;letter-spacing:.12em;color:#778399}.logout{border:0;background:none;color:#5b6880;cursor:pointer}.heading{margin:55px 0 25px}.tag{font-size:11px;letter-spacing:.13em;font-weight:800;color:#4162ce}.heading h1{font-size:clamp(32px,5vw,46px);letter-spacing:-.055em;line-height:1.1;margin:8px 0}.muted{color:#718096}.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:24px 0}.search{flex:1;min-width:210px;border:1px solid #d8e0eb;border-radius:12px;padding:12px 14px;background:white}.btn{display:inline-flex;justify-content:center;align-items:center;padding:11px 15px;border:0;border-radius:11px;background:#e9edfa;color:#304cbd;text-decoration:none;font-weight:750;cursor:pointer}.btn.primary{background:#3155dd;color:#fff}.btn.wa{background:#e4f8e9;color:#12663f}.cards{display:grid;gap:13px}.card,.empty,.error,.login{background:white;border:1px solid #e4e9f1;border-radius:18px;padding:22px}.cardtop{display:flex;justify-content:space-between;align-items:start;gap:10px}.card h2{font-size:20px;letter-spacing:-.035em;margin:0}.date{font-size:12px;color:#77849a}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:15px;margin:19px 0}.item strong{display:block;color:#7b8798;font-size:11px;text-transform:uppercase;letter-spacing:.07em;margin-bottom:4px}.item span{overflow-wrap:anywhere}.id{color:#8a96a8;font:11px/1.4 ui-monospace,monospace;overflow-wrap:anywhere}.error{color:#983b30;background:#fff1ed;border-color:#f3d4ca;margin:20px 0}.login{max-width:440px;margin:14vh auto 0;padding:32px}.login h1{font-size:30px;letter-spacing:-.05em;margin:18px 0 8px}.login label{display:block;font-weight:750;margin-top:24px}.login input{width:100%;padding:13px;border:1px solid #d2dce9;border-radius:11px;margin:7px 0 12px}.login .btn{width:100%}.login small{display:block;color:#8390a2;margin-top:18px}.additional{margin:13px 0;color:#586a83}.additional summary{cursor:pointer;font-weight:700}.additional ul{padding-left:20px}@media(max-width:700px){.heading{margin-top:38px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.wrap{padding:20px 14px 45px}.card{padding:18px}.toolbar .btn{flex:1}.cardtop{align-items:start}}
</style></head><body><main class="wrap">
<?php if (!$authenticated): ?>
<section class="login"><div class="brand"><span class="logo">K</span>KOBALT <small>PARTNERS</small></div>
<?php if (!$storeReady): ?><h1>No fue posible abrir el panel.</h1><p class="error" role="alert"><?=h($error)?></p>
<?php elseif ($setupRequired): ?>
<h1>Crea tu contraseña.</h1><p class="muted">Este es el primer ingreso al panel. Crea una contraseña para proteger tus registros.</p>
<?php if ($error !== ''): ?><p class="error" role="alert"><?=h($error)?></p><?php endif; ?>
<form method="post"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="register">
<label for="password">Contraseña</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required autofocus>
<label for="confirm-password">Repite tu contraseña</label><input id="confirm-password" name="confirm_password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required>
<button class="btn primary" type="submit">Crear contraseña y entrar →</button></form><small>Usa al menos 12 caracteres y guárdala en un lugar seguro.</small>
<?php else: ?>
<h1>Accede a tus registros.</h1><p class="muted">Consulta las personas interesadas en Kobalt Partners.</p>
<?php if ($error !== ''): ?><p class="error" role="alert"><?=h($error)?></p><?php endif; ?>
<form method="post"><input type="hidden" name="csrf" value="<?=h($csrf)?>"><input type="hidden" name="action" value="login">
<label for="password">Contraseña del panel</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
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
