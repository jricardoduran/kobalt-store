# Kobalt Partners · trayectorias públicas

Esta carpeta contiene la topología de la página y el corte público inicial del formulario. Las respuestas personales no se publican en GitHub.

La entrada instalable necesita únicamente `index.html` y `resolvedor.js`. En `index.html`, la meta `kipu-raiz` identifica la trayectoria de entrada. El resolutor suministrado interpreta el perfil Kipu de esta carpeta: `Raiz/entrada/r` pregunta la tabla `Actual` y obtiene los roles vigentes `portada`, `comportamiento` y `formulario`. Los dos primeros son EMIT exactos; el tercero es una referencia a la trayectoria del formulario. Los materiales se adquieren bajo `materiales/<sha256>`.

`Actual` es la tabla FOLLOW de la publicación, no un manifiesto duplicado. Kipu conserva las asignaciones anteriores; una nueva asignación cambia la vista vigente y permite reconstruir un corte histórico. El formulario se referencia con su corte para mantener una versión coherente de la página.

La trayectoria raíz también contiene la fila `Configuracion/portada`. El JavaScript de la interfaz la consulta mediante `window.KipuWeb.preguntar(...)` para obtener la comisión mostrada, la versión de reglas, la meta semanal y el teléfono. Las preguntas y el endpoint de envío siguen viviendo en la trayectoria referenciada `formulario.k5b`; no se mantiene una copia alternativa en el material de la interfaz.

El navegador persiste los bytes antes de reconocer y utilizar. Las actualizaciones deben extender la historia reconocida; si el origen diverge se conserva la copia local. Las respuestas se admiten por la autoridad independiente y no se consultan desde el navegador público.

La huella de un material comprueba su identidad respecto a la referencia; no autoriza por sí sola a quien la publica. Utiliza únicamente trayectorias y materiales de origen confiable: el JavaScript referido se ejecuta en el origen que aloja el iniciador.

El servicio reconoce el corte vigente y el primer corte compatible, para no interrumpir una inscripción iniciada antes de la actualización. La evolución coordinada del formulario público y de la historia privada con respuestas requiere una publicación autorizada y una proyección pública que no contenga datos personales; no está automatizada en esta versión.
