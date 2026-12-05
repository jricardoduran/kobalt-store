<?php
declare(strict_types=1);
// Kipu NeoSEO 0.2: espejo público de solo lectura. No ejecuta código remoto.
const BASE='https://kobalt.store/';
const SOURCE='https://raw.githubusercontent.com/jricardoduran/kobalt-store/main/neoseo/public/';
const SCHEMA='kipu-neoseo/0.2';
const TTL=300;
const MAX_BYTES=33554432;
function need(bool $ok,string $msg): void { if(!$ok) throw new RuntimeException($msg); }
function enc($x): string { return json_encode($x,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR); }
function dec(string $s): array { $a=json_decode($s,true,512,JSON_THROW_ON_ERROR);need(is_array($a),'JSON inválido');return $a; }
function cut($c): bool { return is_array($c)&&is_int($c['count']??null)&&$c['count']>=0&&is_int($c['size']??null)&&$c['size']>=0&&is_string($c['cutHash']??null)&&preg_match('/^[a-f0-9]{64}$/D',$c['cutHash'])===1; }
function manifest(array $m): void {
 need(($m['schema']??null)===SCHEMA&&is_int($m['size']??null)&&$m['size']>0&&$m['size']<=MAX_BYTES&&is_string($m['sha256']??null)&&preg_match('/^[a-f0-9]{64}$/D',$m['sha256'])===1&&is_string($m['trayectoria']??null)&&cut($m['corte']??null)&&cut($m['topologia']??null)&&is_int($m['productos']??null)&&$m['productos']>0,'Descriptor inválido');
}
function verified(array $m,string $body): array {
 manifest($m);need(strlen($body)===$m['size']&&hash_equals($m['sha256'],hash('sha256',$body)),'Material divergente');
 $d=dec($body);need(($d['schema']??null)===SCHEMA&&($d['trayectoria']??null)===$m['trayectoria']&&($d['corte']??null)==$m['corte']&&($d['topologia']??null)==$m['topologia']&&($d['moneda']??null)==='COP'&&is_array($d['productos']??null)&&count($d['productos'])===$m['productos'],'Proyección incoherente');
 $ids=[];foreach($d['productos'] as $p){
  need(is_array($p)&&is_string($p['id']??null)&&preg_match('/^W-[1-9][0-9]*$/D',$p['id'])===1&&!isset($ids[$p['id']])&&is_string($p['nombre']??null)&&$p['nombre']!==''&&array_key_exists('precioCOP',$p)&&($p['precioCOP']===null||(is_int($p['precioCOP'])&&$p['precioCOP']>=0))&&is_array($p['categorias']??null)&&is_array($p['imagenes']??null),'Producto inválido');
  $ids[$p['id']]=true;
  foreach($p['categorias'] as $c)need(is_string($c),'Categoría inválida');
  foreach($p['imagenes'] as $u)need(is_string($u)&&preg_match('~^https://raw\.githubusercontent\.com/jricardoduran/kobalt-store/main/imagenes/kobalt_[a-f0-9]{64}\.webp$~D',$u)===1,'Imagen inválida');
  foreach(['sku','descripcion'] as $k)if(isset($p[$k]))need(is_string($p[$k]),'Texto inválido');
 }
 return $d;
}
function cacheDir(): string {
 // Fuera del document root; opcionalmente el administrador fija un directorio privado persistente.
 $d=getenv('KIPU_NEOSEO_CACHE')?:sys_get_temp_dir().'/.kipu-neoseo-'.substr(hash('sha256',__DIR__),0,24);
 if(!is_dir($d))@mkdir($d,0700,true);
 need(is_dir($d)&&!is_link($d)&&is_writable($d),'Caché privada no disponible');return $d;
}
function fetchPublic(string $name,int $max): string {
 need(in_array($name,['corte.json','catalogo.json'],true),'Ruta no autorizada');
 $u=SOURCE.$name;
 if(function_exists('curl_init')){
  $body='';$ch=curl_init($u);
  curl_setopt_array($ch,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>15,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json','Cache-Control: no-cache'],CURLOPT_WRITEFUNCTION=>function($ch,$chunk)use(&$body,$max){if(strlen($body)+strlen($chunk)>$max)return 0;$body.=$chunk;return strlen($chunk);}]);
  $ok=curl_exec($ch);$status=curl_getinfo($ch,CURLINFO_HTTP_CODE);curl_close($ch);
  need($ok!==false&&$status===200,'Origen no disponible');return $body;
 }
 $ctx=stream_context_create(['http'=>['timeout'=>15,'follow_location'=>0,'header'=>"Accept: application/json\r\nCache-Control: no-cache\r\n"],'ssl'=>['verify_peer'=>true,'verify_peer_name'=>true]]);
 $s=@file_get_contents($u,false,$ctx,0,$max+1);need(is_string($s)&&strlen($s)<=$max,'Origen no disponible');return $s;
}
function cached(string $dir): ?array {
 try{$s=@file_get_contents($dir.'/snapshot.json');if($s===false)return null;$a=dec($s);$m=$a['manifest'];$b=$a['body'];need(is_array($m)&&is_string($b),'Caché inválida');return ['manifest'=>$m,'data'=>verified($m,$b),'body'=>$b];}catch(Throwable $e){return null;}
}
function advances(array $old,array $new): void {
 need($old['trayectoria']===$new['trayectoria'],'Identidad comercial distinta');
 foreach(['corte','topologia'] as $k){$a=$old[$k];$b=$new[$k];need($b['count']>=$a['count']&&$b['size']>=$a['size'],'Corte anterior');if($b['count']===$a['count'])need($b['cutHash']===$a['cutHash']&&$b['size']===$a['size'],'Corte divergente');}
}
function promote(string $dir,array $m,string $body): void {
 $tmp=tempnam($dir,'neo-');need(is_string($tmp),'Temporal no disponible');
 try{chmod($tmp,0600);$out=enc(['manifest'=>$m,'body'=>$body]);need(file_put_contents($tmp,$out)===strlen($out),'Escritura incompleta');need(rename($tmp,$dir.'/snapshot.json'),'Promoción no realizada');}finally{if(is_file($tmp))@unlink($tmp);}
}
function acquire(bool $force=false): array {
 $dir=cacheDir();$old=cached($dir);$stamp=$dir.'/observado';clearstatcache(true,$stamp);
 if(!$force&&$old&&is_file($stamp)&&time()-(int)filemtime($stamp)<TTL)return $old;
 $lock=fopen($dir.'/lock','c');need(is_resource($lock),'Lock no disponible');
 try{
  if(!flock($lock,LOCK_EX|LOCK_NB)){if($old)return $old;need(flock($lock,LOCK_EX),'Lock no disponible');}
  $old=cached($dir);clearstatcache(true,$stamp);if(!$force&&$old&&is_file($stamp)&&time()-(int)filemtime($stamp)<TTL)return $old;
  try{
   $m=dec(fetchPublic('corte.json',16384));manifest($m);if($old)advances($old['manifest'],$m);
   if($old&&$old['manifest']['sha256']===$m['sha256'])return $old;
   $b=fetchPublic('catalogo.json',$m['size']);$d=verified($m,$b);
   promote($dir,$m,$b);return ['manifest'=>$m,'data'=>$d,'body'=>$b];
  }catch(Throwable $e){error_log('Kipu NeoSEO: '.$e->getMessage());if($old)return $old;throw $e;}
  finally{@touch($stamp);}
 }finally{flock($lock,LOCK_UN);fclose($lock);}
}
function h($s): string {return htmlspecialchars((string)$s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function productUrl(string $id): string {return BASE.'producto/'.rawurlencode($id).'/';}
function localUrl(string $id,string $identity): string {return BASE.'#/producto/'.rawurlencode($id).'?t='.rawurlencode($identity);}
function price(array $p): string {return $p['precioCOP']===null?'Precio por consultar':'$'.number_format($p['precioCOP'],0,',','.').' COP';}
function page(string $title,string $canonical,string $desc,string $content,array $ld=[]): void {
 header('Content-Type: text/html; charset=utf-8');
 echo '<!doctype html><html lang="es-CO"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.h($title).'</title><meta name="description" content="'.h($desc).'"><link rel="canonical" href="'.h($canonical).'">';
 if($ld)echo '<script type="application/ld+json">'.json_encode($ld,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_HEX_TAG|JSON_THROW_ON_ERROR).'</script>';
 echo '<style>body{font:16px/1.6 system-ui,sans-serif;max-width:900px;margin:auto;padding:24px;color:#182234}a{color:#075e9b}img{max-width:min(400px,100%);height:auto}h1{line-height:1.2}small{overflow-wrap:anywhere}li{margin:.5rem 0}.cta{display:inline-block;padding:10px 16px;background:#075e9b;color:white;border-radius:8px;text-decoration:none}</style></head><body><header><a href="'.BASE.'">Kobalt Store</a> · <a href="'.BASE.'seo/">Catálogo público</a></header><main>'.$content.'</main></body></html>';
}

function recovery(int $status): void {
 http_response_code($status);header('Cache-Control: no-store');header('X-Robots-Tag: noindex');header('X-Content-Type-Options: nosniff');
 $method=$_SERVER['REQUEST_METHOD']??'GET';$dest=$_SERVER['HTTP_SEC_FETCH_DEST']??'';$accept=$_SERVER['HTTP_ACCEPT']??'';
 $human=($method==='GET'||$method==='HEAD')&&($dest==='document'||($dest===''&&str_contains($accept,'text/html')));
 if(!$human){header('Content-Type: text/plain; charset=utf-8');echo $status===404?'Recurso no encontrado':'Solicitud no disponible';return;}
 header('Content-Type: text/html; charset=utf-8');
 echo '<!doctype html><html lang="es-CO"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.($status===404?'Dirección no encontrada':'Solicitud no disponible').' | Kobalt Store</title><meta name="robots" content="noindex"></head><body><main><h1>Kobalt Store</h1><p>'.($status===404?'Esta dirección no existe. Te llevamos a la tienda.':'No pudimos atender esta solicitud. Puedes volver a la tienda.').'</p><p><a href="/">Abrir Kobalt Store</a> · <a href="/seo/">Consultar catálogo público</a></p></main>';
 if($status===404&&$method==='GET')echo '<script>location.replace("/")</script>';
 echo '</body></html>';
}

function render(array $s): void {
 $d=$s['data'];$m=$s['manifest'];$fmt=$_GET['formato']??'html';$id=$_GET['producto']??null;
 if(!is_string($fmt)||($id!==null&&!is_string($id))){recovery(400);return;}
 header('Cache-Control: public, max-age=60, must-revalidate');header('X-Kipu-Corte: '.$d['corte']['cutHash']);header('X-Content-Type-Options: nosniff');
 $note='<p><small>Precio según corte reconocido; disponibilidad por confirmar. Corte: '.h($d['corte']['cutHash']).'.</small></p>';
 if($fmt==='corte'){header('Content-Type: application/json; charset=utf-8');echo enc($m);return;}
 if($fmt==='sitemap'){header('Content-Type: application/xml; charset=utf-8');echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';foreach([BASE,BASE.'seo/'] as $u)echo '<url><loc>'.h($u).'</loc></url>';foreach($d['productos'] as $p)echo '<url><loc>'.h(productUrl($p['id'])).'</loc></url>';echo '</urlset>';return;}
 if($fmt==='json'){header('Content-Type: application/json; charset=utf-8');foreach($d['productos'] as &$p){$p['url']=productUrl($p['id']);$p['urlTienda']=localUrl($p['id'],$d['trayectoria']);}unset($p);echo enc($d);return;}
 if($fmt!=='html'){recovery(400);return;}
 if($id!==null){
  $p=null;foreach($d['productos'] as $x)if($x['id']===$id){$p=$x;break;}
  if(!$p){recovery(404);return;}
  $url=productUrl($id);$local=localUrl($id,$d['trayectoria']);
  $ld=['@context'=>'https://schema.org','@type'=>'Product','@id'=>$url,'url'=>$url,'name'=>$p['nombre'],'productID'=>$id];
  if(isset($p['sku']))$ld['sku']=$p['sku'];if(isset($p['descripcion']))$ld['description']=$p['descripcion'];if($p['imagenes'])$ld['image']=$p['imagenes'];if($p['categorias'])$ld['category']=implode(' / ',$p['categorias']);
  // No se declara Offer ni disponibilidad: no se ha constituido una garantía de venta o existencias actuales.
  $body='<h1>'.h($p['nombre']).'</h1><p>Referencia: '.h($id).(isset($p['sku'])?' · SKU '.h($p['sku']):'').'</p>';
  if($p['imagenes'])$body.='<img src="'.h($p['imagenes'][0]).'" alt="'.h($p['nombre']).'">';
  $body.='<p><strong>'.h(price($p)).'</strong></p><p>'.h($p['descripcion']??'').'</p><p>'.h(implode(' · ',$p['categorias'])).'</p><p><a class="cta" href="'.h($local).'">Consultar en la tienda interactiva</a></p>'.$note;
  page($p['nombre'].' | Kobalt Store',$url,$p['nombre'].' · '.price($p),$body,$ld);return;
 }
 $body='<h1>Catálogo público de Kobalt Store</h1><p>'.count($d['productos']).' productos · <a href="'.BASE.'catalogo.json">JSON</a> · <a href="'.BASE.'">Tienda interactiva</a></p><ul>';
 foreach($d['productos'] as $p)$body.='<li><a href="'.h(productUrl($p['id'])).'">'.h($p['nombre']).'</a> — '.h(price($p)).'</li>';
 page('Catálogo público | Kobalt Store',BASE.'seo/','Catálogo comercial de Kobalt Store, Colombia.',$body.'</ul>'.$note,['@context'=>'https://schema.org','@type'=>'CollectionPage','name'=>'Catálogo público de Kobalt Store','url'=>BASE.'seo/']);
}
if(defined('NEOSEO_LIBRARY'))return;
try{
 $cli=PHP_SAPI==='cli';$s=acquire($cli);
 if($cli){echo enc(['ok'=>true,'corte'=>$s['manifest']['corte'],'productos'=>$s['manifest']['productos']]).PHP_EOL;exit(0);}
 render($s);
}catch(Throwable $e){
 error_log('Kipu NeoSEO: '.$e->getMessage());
 if(PHP_SAPI==='cli'){fwrite(STDERR,"No se pudo reconocer la proyección.\n");exit(1);}
 http_response_code(503);header('Retry-After: 300');header('Cache-Control: no-store');header('Content-Type: text/plain; charset=utf-8');echo "Catálogo público temporalmente no disponible. Tienda: ".BASE;
}
