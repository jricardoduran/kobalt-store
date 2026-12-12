<?php
declare(strict_types=1);
// Kipu NeoSEO — espejo de portada. No ejecuta JS ni PHP remoto.
const APP_ORIGIN='https://kobalt.app/';
const APP_RAW='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/portada/';
const APP_TTL=300;
function app_need(bool $ok,string $msg): void {if(!$ok)throw new RuntimeException($msg);}
function app_json(string $s): array {$v=json_decode($s,true,512,JSON_THROW_ON_ERROR);app_need(is_array($v),'JSON');return $v;}
function app_hash($v): bool {return is_string($v)&&preg_match('/^[a-f0-9]{64}$/D',$v)===1;}
function app_manifest(array $m): void {app_need(is_int($m['count']??null)&&$m['count']>0&&is_int($m['size']??null)&&$m['size']>0&&app_hash($m['cutHash']??null)&&app_hash($m['html']??null)&&app_hash($m['js']??null),'Descriptor inválido');}
function app_verify(array $s): array {app_need(is_array($s['manifest']??null)&&is_string($s['html']??null),'Material ausente');app_manifest($s['manifest']);app_need(strlen($s['html'])<=2097152&&hash_equals($s['manifest']['html'],hash('sha256',$s['html']))&&str_contains($s['html'],'</body>'),'HTML divergente');return $s;}
function app_read(string $p): ?array {try{$b=@file_get_contents($p);return $b===false?null:app_verify(app_json($b));}catch(Throwable $e){return null;}}
function app_fetch(string $name,int $max): string {
 app_need($name==='topologia.k5b.corte.json'||preg_match('~^materiales/[a-f0-9]{64}$~D',$name)===1,'Ruta inválida');
 $url=APP_RAW.$name;
 if(function_exists('curl_init')){$body='';$ch=curl_init($url);curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>8,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_WRITEFUNCTION=>function($ch,$chunk)use(&$body,$max){if(strlen($body)+strlen($chunk)>$max)return 0;$body.=$chunk;return strlen($chunk);}]);$ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);app_need($ok!==false&&$status===200,'Origen no disponible');return $body;}
 $ctx=stream_context_create(['http'=>['timeout'=>8,'follow_location'=>0],'ssl'=>['verify_peer'=>true,'verify_peer_name'=>true]]);$s=@file_get_contents($url,false,$ctx,0,$max+1);app_need(is_string($s)&&strlen($s)<=$max,'Origen no disponible');return $s;
}
function app_advance(array $a,array $b): void {app_manifest($b);app_need($b['count']>=$a['count']&&$b['size']>=$a['size'],'Retroceso');if($b['count']===$a['count'])app_need($b==$a,'Corte divergente');}
function app_snapshot(bool $force=false): array {
 $fallback=app_read(__DIR__.'/portada-inicial.json');app_need($fallback!==null,'Semilla de espejo ausente');
 $dir=getenv('KIPU_APP_CACHE')?:sys_get_temp_dir().'/.kipu-app-'.substr(hash('sha256',__DIR__),0,24);
 if(!is_dir($dir))@mkdir($dir,0700,true);if(!is_dir($dir)||is_link($dir)||!is_writable($dir))return $fallback;
 $file=$dir.'/snapshot.json';$stamp=$dir.'/observado';$old=app_read($file)??$fallback;
 if(!$force&&is_file($stamp)&&time()-(int)filemtime($stamp)<APP_TTL)return $old;
 $lock=@fopen($dir.'/lock','c');if(!$lock)return $old;
 try{if(!flock($lock,LOCK_EX|LOCK_NB))return $old;$old=app_read($file)??$fallback;clearstatcache(true,$stamp);
  if(!$force&&is_file($stamp)&&time()-(int)filemtime($stamp)<APP_TTL)return $old;
  try{$m=app_json(app_fetch('topologia.k5b.corte.json',16384));app_advance($old['manifest'],$m);if($m==$old['manifest'])return $old;
   $s=app_verify(['manifest'=>$m,'html'=>app_fetch('materiales/'.$m['html'],2097152)]);
   $tmp=tempnam($dir,'app-');app_need(is_string($tmp),'Temporal');try{chmod($tmp,0600);$b=json_encode($s,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);app_need(file_put_contents($tmp,$b)===strlen($b)&&rename($tmp,$file),'Promoción');}finally{if(is_file($tmp))@unlink($tmp);}return $s;
  }catch(Throwable $e){error_log('Kipu App NeoSEO: '.$e->getMessage());return $old;}finally{@touch($stamp);}
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function app_compose(string $seed,array $s): string {
 $s=app_verify($s);$start=strpos($seed,'<script id="kipu-iniciador">');$end=strrpos($seed,'</script>');app_need($start!==false&&$end!==false&&$end>$start,'Iniciador inválido');
 preg_match('~<meta http-equiv="Content-Security-Policy"[^>]+>~',$seed,$csp);app_need(isset($csp[0]),'CSP');
 $html=str_replace('<html lang="es">','<html lang="es" data-portada-ssr-corte="'.$s['manifest']['cutHash'].'">',$s['html']);app_need(str_contains($html,'<head>'),'Head');
 return str_replace('</body>',substr($seed,$start,$end+9-$start).'</body>',str_replace('<head>','<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'.$csp[0],$html));
}
function app_llms(array $s): string {
 $html=preg_replace('~<(style|script|dialog)\b[^>]*>[\s\S]*?</\1>~i','',$s['html']);
 $body=preg_replace('~</(h[1-6]|p|article|div|section)>~i',"$0\n",$html);
 return "# Kobalt.app\n\n".trim(html_entity_decode(strip_tags($body),ENT_QUOTES|ENT_HTML5,'UTF-8'))."\n\n## Fuentes oficiales\n- https://kobalt.app/\n- https://kobaltsoftware.co/\n- https://kobalt.app/sitemap.xml\n- https://kobalt.app/corte.json\n\nEjemplos de soluciones de software a medida, no disponibilidad de aplicaciones preexistentes.\n";
}
if(defined('APP_NEOSEO_LIBRARY'))return;
try{
 $seed=file_get_contents(__DIR__.'/index.html');app_need(is_string($seed),'Entrada ausente');
 $s=app_snapshot(PHP_SAPI==='cli');
 if(PHP_SAPI==='cli'){echo json_encode($s['manifest']).PHP_EOL;return;}
 header('X-Content-Type-Options: nosniff');header('Cache-Control: no-cache');header('X-Kipu-Corte: '.$s['manifest']['cutHash']);
 $path=parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH);
 if($path==='/sitemap.xml'){header('Content-Type: application/xml; charset=utf-8');echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'.APP_ORIGIN.'</loc></url></urlset>';return;}
 if($path==='/llms.txt'){header('Content-Type: text/plain; charset=utf-8');echo app_llms($s);return;}
 if($path==='/corte.json'){header('Content-Type: application/json; charset=utf-8');echo json_encode($s['manifest']);return;}
 header('Content-Type: text/html; charset=utf-8');echo app_compose($seed,$s);
}catch(Throwable $e){error_log('Kipu App: '.$e->getMessage());http_response_code(503);header('Retry-After: 300');echo 'Kobalt.app: entrada temporalmente no disponible.';}
