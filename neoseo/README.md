# Kipu NeoSEO 0.2
Instalación GoDaddy: extraer los seis archivos del paquete directamente en el document root de kobalt.store. Requiere Apache/mod_rewrite o equivalente, PHP 8+, HTTPS y salida HTTPS a raw.githubusercontent.com (cURL o allow_url_fopen). Respaldar y revisar cualquier .htaccess existente; desactivar reglas de WordPress que intercepten estas rutas.
- / y /index.html: iniciador original y localidad Kipu, sin PHP.
- /producto/W-45917/: representación HTML lógica, igual para robots y personas, con enlace al producto de la aplicación local.
- /seo/, /catalogo.json, /sitemap.xml, /corte.json, /robots.txt, /llms.txt.
- Si no hay mod_rewrite: /neoseo.php?formato=json o /neoseo.php?producto=W-45917 permiten verificar PHP; habilitar rutas limpias antes de anunciar el sitemap.
- El servidor adquiere la proyección verificada en GitHub cuando se consulta el espejo, como máximo una comprobación por 300 segundos con caché válida. Guarda una copia privada atómica. Opcional cron cada cinco minutos: ruta al PHP CLI + ruta absoluta a neoseo.php; no es necesario para la actualización bajo demanda. KIPU_NEOSEO_CACHE puede señalar un directorio privado persistente, nunca el document root.
- El generador reconoce la topología y trayectoria con el núcleo JavaScript publicado; no reescribe K5B. PHP verifica los bytes contra el descriptor de la proyección, no demuestra por sí mismo su equivalencia semántica con K5B. El productor de la proyección es el repositorio confiable.
- No hay redirección automática ni contenido diferenciado por User-Agent. La navegación normal nunca pasa por el espejo. El resultado externo puede abrir el producto local mediante un enlace.
- Product JSON-LD sin Offer: no se garantiza disponibilidad ni una oferta actual. No garantiza indexación ni resultados enriquecidos.
- El flujo de generación se ejecuta al cambiar la trayectoria/topología o manualmente. No hay que volver a subir archivos raíz por cambios comerciales. Un cambio incompatible del contrato de proyección o del iniciador sí requiere despliegue.
