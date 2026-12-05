<?php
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
 echo 'PASS: material, alteración, retroceso, promoción, HTML, sitemap, JSON'.PHP_EOL;
}finally{foreach(glob($dir.'/*')?:[] as $f)unlink($f);rmdir($dir);}
