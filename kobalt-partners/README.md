# Kobalt Partners · trayectorias públicas

Esta carpeta contiene la topología de la página y el corte público inicial del formulario. Las respuestas personales no se publican en GitHub.

La entrada instalable necesita únicamente `index.html` y `resolvedor.js`. En `index.html`, la meta `kipu-raiz` identifica la trayectoria de entrada. El resolutor suministrado interpreta el perfil Kipu de esta carpeta: la celda `Raiz/entrada/r` se recorre mediante la topología posicional y produce, en orden, un HTML exacto, un JavaScript exacto y una referencia a la trayectoria del formulario. Los materiales se adquieren bajo `materiales/<sha256>`.

El navegador persiste los bytes antes de reconocer y utilizar. Las actualizaciones deben extender la historia reconocida; si el origen diverge se conserva la copia local. Las respuestas se admiten por la autoridad independiente y no se consultan desde el navegador público.

La huella de un material comprueba su identidad respecto a la referencia; no autoriza por sí sola a quien la publica. Utiliza únicamente trayectorias y materiales de origen confiable: el JavaScript referido se ejecuta en el origen que aloja el iniciador.

El servicio reconoce el corte vigente y el primer corte compatible, para no interrumpir una inscripción iniciada antes de la actualización. La evolución coordinada del formulario público y de la historia privada con respuestas requiere una publicación autorizada y una proyección pública que no contenga datos personales; no está automatizada en esta versión.
