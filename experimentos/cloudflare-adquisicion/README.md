# Prueba aislada de adquisición R2

Esta rama contiene una prueba, no una versión de producción.

- Raíz topológica y trayectoria comercial: GitHub, como hasta ahora.
- Materiales exactos: R2 primero; GitHub si falla la adquisición individual.
- Imágenes: R2 primero; GitHub como respaldo.
- Paquetes de imágenes: R2; el flujo de paquetes de esta versión no tiene respaldo propio cuando falla el paquete.
- La copia pública de prueba está en https://archivos.kobalt.store/pruebas-r2/index.html.

El bucket kobalt-store-publico contiene una copia de las trayectorias, 60 materiales y una copia parcial de imágenes individuales. Las trayectorias almacenadas en R2 son una instantánea; no existe sincronización automática configurada. La muestra manual mostró el catálogo de 490 productos y algunas imágenes cargadas; no se ha validado la cobertura total, el retorno de cada fuente, la migración de localidades existentes ni el funcionamiento en el dominio de producción. La semilla publicada en kobalt.store no se cambió.

Antes de aplicar en producción: completar y verificar copias; diseñar y probar sincronización y orden de publicación sin sustituir la continuidad; probar fallback, rangos, CORS y CSP desde el dominio real; verificar actualización de la semilla y del service worker y resolver cómo desplegar en el hosting. El destino de una adquisición debe venir de una política topológica compatible, no quedar limitado a las constantes de esta prueba.
