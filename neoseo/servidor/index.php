<?php
declare(strict_types=1);
// Entrada HTTP: no descarga el núcleo ni requiere red para abrir la localidad.
if(!defined('NEOSEO_LIBRARY'))define('NEOSEO_LIBRARY',true);
require_once __DIR__.'/neoseo.php';
function composeEntry(string $html,?array $s): string {
 if(!$s)return $html;
 $d=$s['data'];$cats=[];foreach($d['productos'] as $p)foreach($p['categorias'] as $c)$cats[$c]=true;
 $summary='<section aria-label="Vista del último corte comercial"><h2>Catálogo público</h2><p>'.count($d['productos']).' productos en la última proyección reconocida. Categorías: '.h(implode(', ',array_keys($cats))).'. Precios y disponibilidad por confirmar.</p><ul>';
 foreach(array_slice($d['productos'],0,8) as $p)$summary.='<li><a href="'.h(productUrl($p['id'])).'">'.h($p['nombre']).'</a> — '.h(price($p)).'</li>';
 $summary.='</ul><p><a href="/seo/">Ver todos los productos</a></p><p><small>Corte: '.h($d['corte']['cutHash']).'</small></p></section>';
 return str_replace('<!-- NEOSEO_PROYECCION -->',$summary,$html);
}
if(defined('NEOSEO_ENTRY_LIBRARY'))return;
$status=(int)($_SERVER['REDIRECT_STATUS']??200);
if($status>=400){recovery($status);return;}
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-cache');header('X-Content-Type-Options: nosniff');
$html=@file_get_contents(__DIR__.'/index.html');
if($html===false){http_response_code(503);header('Retry-After: 300');echo 'Entrada temporalmente no disponible.';return;}
// Nunca esperar a GitHub para abrir la tienda. El espejo se actualiza por separado.
$s=null;try{$s=cached(cacheDir());}catch(Throwable $e){error_log('Kipu NeoSEO entrada: '.$e->getMessage());}
echo composeEntry($html,$s);
