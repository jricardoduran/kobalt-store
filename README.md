# Kobalt Store

Comercio independiente de sus interfaces. La trayectoria K5B es el material de continuidad; los recursos gráficos se identifican por contenido.

## Organización

- `trayectoria.k5b`: trayectoria comercial 05, con precios y categorías.
- `imagenes/`: archivos WebP originales, nombrados `kobalt_<SHA256>.webp`. El nombre permite verificar el contenido sin una firma ni autoridad externa.
- `README.md`: decisiones de organización y protocolo de trabajo, ampliables según necesidad.
- `.github/workflows/transferencia-inicial.yml`: mecanismo de migración, no componente constitutivo del comercio.

## Corte inicial

Origen: [kipu-lab, corte fijo](https://github.com/jricardoduran/kipu-lab/tree/ccb55efadef9604ecff323d92d3900fac85b4de4).
Trayectoria: 983065 bytes, SHA-256 `7de89375bb88cf3be8f9a6152937241d0b85f2d3a752a80cb0a26268ea70dc2d`.
Imágenes: 1650 archivos, 132664180 bytes, 2004 referencias documentadas en el origen.

## Reglas

La trayectoria no se regenera para cambiar el almacenamiento ni para crear interfaces. La continuidad se preserva por extensión de la historia lógica y verificación del prefijo. Las interfaces son reemplazables y pueden ser desarrolladas independientemente; deben reconocer el material y seguir un diseño local-first. No se incorpora JSON comercial paralelo ni se inventan valores ausentes. Este corte conserva datos históricos; la disponibilidad comercial actual no se presupone.

## Transferencias masivas

El ZIP es transporte, no dato constitutivo. El runner puede descargar un ZIP desde una URL autorizada (por ejemplo Google Drive), verificar su tamaño y SHA-256 esperado, validar inventario y rutas, extraer temporalmente, verificar cada hash, publicar solo archivos finales con un commit sin force y comprobar el árbol publicado. Nunca registrar el ZIP en Git. Para esta migración se crea el ZIP selectivo temporal directamente desde el corte público fijado de kipu-lab, sin intermediario Drive; se verifica la equivalencia de los objetos Git y SHA-256. No se modifica el origen.

No almacenar credenciales en este repositorio público.

## Primera interfaz comercial

`index.html` es la primera UI; `ui/` contiene su presentación y adaptador local, `kipu/` el runtime real de reconocimiento. Se sirve mediante GitHub Pages y lee solamente `trayectoria.k5b` e `imagenes/` por rutas relativas al sitio y, si el material no existe o no pasa la validación, desde el mismo repositorio por GitHub Raw. Las imágenes se resuelven por su hash con la misma política. Primero se utiliza el conocimiento local reconocido; si ninguna adquisición válida está disponible, se conserva el último corte local. Una ruta relativa válida no prueba actualidad respecto de GitHub. Por ahora se adquiere la trayectoria completa y no se consulta OID ni rangos; se optimizará en una etapa posterior. El mismo paquete `index.html`, `ui/` y `kipu/` funciona sin duplicar material comercial en el alojamiento de la interfaz. El modo de lectura no necesita token ni autoridad de escritura. Conserva el corte reconocido en IndexedDB, verifica el prefijo inicial y el contenido de las imágenes por SHA-256. La UI no escribe la trayectoria, ni depende operativamente de kipu-lab. Sin service worker no garantiza arranque en frío offline. Las siguientes interfaces pueden desarrollarse de forma independiente.

## Búsqueda local por términos

La búsqueda normaliza el texto (mayúsculas, tildes y separadores), deduplica las palabras y cuenta cuántas coinciden con nombre, SKU, identidad, posición o categorías de cada producto. Incluye la unión de coincidencias y ordena por cantidad de términos distintos, primero la intersección completa. El orden seleccionado (precio/nombre/posición) desempata dentro de cada nivel de relevancia. En modo agrupado, la puntuación corresponde al mejor miembro individual, no a la suma entre miembros. Los campos normalizados son derivados en memoria al reconocer el corte; no se escriben nuevos parámetros ni se modifica la trayectoria. Coincidencia de subcadena, no búsqueda semántica ni corrección ortográfica.

## Principio: personalización local sin complejidad constitutiva

La trayectoria registra solo hechos, decisiones y parámetros irreducibles. La geometría reconocida proporciona identidades, posiciones y valores; las interfaces construyen derivados según sus propias preguntas. La complejidad de presentación y personalización pertenece al consumidor, no obliga a ampliar la estructura de datos ni a escribir hechos ficticios. Ejemplos actuales: búsqueda por términos y relevancia, ordenamiento, filtros, porcentajes de descuento, y agrupación visual por similitud de nombres. `ui/agrupacion.js` normaliza nombres y usa similitud de Levenshtein con umbral del 80%; incorpora un producto a un grupo solo si alcanza el umbral con todos sus miembros. Cada producto conserva su identidad, posición, precio y referencias. La agrupación no prueba equivalencia comercial ni constituye variantes o una nueva entidad en la trayectoria. Puede cambiarse el algoritmo o la UI sin migrar datos. Los derivados se pueden materializar localmente cuando convenga, siempre que puedan reconstruirse desde el corte y la regla correspondiente. Solo una nueva decisión comercial irreducible necesita admisión por autoridad. Esta separación explica también la portabilidad demostrada en GitHub Pages y reportada por el usuario en GoDaddy: mismo código de lectura, misma trayectoria, distintas ubicaciones de alojamiento.
