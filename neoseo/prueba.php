<?php
ob_start();
define('NEOSEO_LIBRARY',true);
require __DIR__.'/servidor/neoseo.php';
$m=dec(file_get_contents(__DIR__.'/public/corte.json'));
$b=file_get_contents(__DIR__.'/public/catalogo.json');
$d=verified($m,$b);
need(count($d['productos'])===$m['productos'],'Conteo');
try{verified($m,$b.'x');throw new LogicException('Se aceptó material alterado');}catch(RuntimeException $e){}
$dir=sys_get_temp_dir().'/neoseo-test-'.bin2hex(random_bytes(8));mkdir($dir,0700);
try{promote($dir,$m,$b);$s=cached($dir);need($s!==null&&$s['manifest']===$m,'Caché');advances($m,$m);
 $bad=$m;$bad['corte']['count']--;try{advances($m,$bad);throw new LogicException('Se aceptó retroceso');}catch(RuntimeException $e){}
 $p=$d['productos'][0];$_GET=['producto'=>$p['id']];ob_start();render($s);$html=ob_get_clean();need(str_contains($html,h($p['nombre']))&&str_contains($html,'application/ld+json')&&str_contains($html,h(localUrl($p['id'],$d['trayectoria']))),'HTML');
 $_GET=['formato'=>'sitemap'];ob_start();render($s);$xml=ob_get_clean();need(str_contains($xml,productUrl($p['id']))&&!str_contains($xml,'#/producto'),'Sitemap');
 $_GET=['formato'=>'json'];ob_start();render($s);$json=dec(ob_get_clean());need(count($json['productos'])===count($d['productos'])&&$json['productos'][0]['url']===productUrl($p['id']),'JSON');
 need(localUrl($p['id'],$d['trayectoria'])===BASE.'#/producto/'.rawurlencode($p['id']),'Ruta local mínima');
 echo 'PASS: material, alteración, retroceso, promoción, HTML, sitemap, JSON'.PHP_EOL;
}finally{foreach(glob($dir.'/*')?:[] as $f)unlink($f);rmdir($dir);}

define('NEOSEO_ENTRY_LIBRARY',true);
require __DIR__.'/servidor/index.php';
$html=file_get_contents(__DIR__.'/servidor/index.html');
need(str_contains($html,'href="/seo/"')&&str_contains($html,'application/ld+json')&&str_contains($html,'<!-- NEOSEO_PROYECCION -->'),'Entrada semántica');
$original=file_get_contents(__DIR__.'/../laboratorio-topologia-estricta/index.html');
$marker='<script>/* Qipu';
need(substr($html,strpos($html,$marker))===substr($original,strpos($original,$marker)),'Núcleo modificado');
need(composeEntry($html,null)===$html,'Entrada sin caché');
$composed=composeEntry($html,$s);
need(str_contains($composed,'490 productos')||str_contains($composed,count($d['productos']).' productos'),'Proyección');
$_SERVER['REQUEST_METHOD']='GET';$_SERVER['HTTP_ACCEPT']='text/html';$_SERVER['HTTP_SEC_FETCH_DEST']='document';
ob_start();recovery(404);$err=ob_get_clean();need(http_response_code()===404&&str_contains($err,'location.replace("/")'),'404 navegador');
$_SERVER['HTTP_SEC_FETCH_DEST']='script';ob_start();recovery(404);$err=ob_get_clean();need(http_response_code()===404&&!str_contains($err,'location.replace'),'404 recurso');
$_SERVER['HTTP_SEC_FETCH_DEST']='document';ob_start();recovery(503);$err=ob_get_clean();need(http_response_code()===503&&!str_contains($err,'location.replace'),'503');
echo 'PASS: entrada, equivalencia del núcleo, recuperación HTTP'.PHP_EOL;
