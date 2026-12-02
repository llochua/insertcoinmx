# Insert Coin MX — Protocolo de desarrollo y cierre

**Vigente como decisión de trabajo desde el 30 de noviembre de 2026.**
Aplica a colaboradores humanos y agentes que trabajen en este repositorio.
Complementa [el registro de decisiones](docs/DECISIONES_APROBADAS.md) y sus reglas de autorización. No concede permiso para publicar, borrar o reescribir historial.

## 1. Una funcionalidad, una rama, una PR

- Antes de crear una rama, revisar las PR abiertas y reutilizar la rama vigente de la misma funcionalidad cuando sea viable.
- Partir de main actualizado. Conservar el LAB permanente y su aislamiento; no sustituirlo por un prototipo desfasado.
- Iterar con commits en la misma rama. Crear otra solo por una dependencia real, trabajo independiente o aislamiento necesario; registrar su propósito y relación con la anterior.
- Una PR borrador representa trabajo activo, no un archivo de cada iteración. Si una propuesta queda descartada o sustituida, cerrar su PR con la razón y el enlace a la sucesora. No fusionar prototipos obsoletos.

## 2. Validación e integración

1. Definir alcance, decisión de producto, archivos afectados y comportamiento que debe conservarse.
2. Implementar y probar en LAB con datos ficticios, sin modificar cuentas ni progreso real. Comparar con main vigente.
3. Obtener aprobación visual/funcional del propietario cuando aplique. Los checks verdes no son aprobación de producto ni autorización de merge.
4. Revisar el diff contra main actual: integrar únicamente los cambios aprobados, nunca arrastrar el LAB entero ni deshacer mejoras de otros trabajos.
5. Obtener autorización expresa de fusión y ejecutar los checks requeridos. No activar auto-merge por defecto.
6. Verificar el SHA publicado, el despliegue de Pages y las regresiones relevantes en producción. No escribir datos reales durante QA sin autorización.

## 3. Cierre obligatorio del ciclo (Definition of Done)

Una mejora no se considera terminada solo por estar en main. El responsable de la integración debe:

- Confirmar publicación y evidencia de QA posterior al merge.
- Verificar que la PR integrada figure como merged.
- Localizar las PR alternativas, duplicadas y sustituidas; comprobar su alcance, dependencias y posibles cambios únicos. Cerrar las obsoletas con referencia a la PR publicada. Si contienen trabajo aún útil, conservarlo como pendiente explícito.
- Revisar las ramas temporales: solo son candidatas a eliminación si no son main, LAB permanente, respaldo necesario, base de otra PR o rama con trabajo único vigente. Verificar respaldo y dependencias antes de cualquier borrado.
- Eliminar ramas temporales únicamente bajo autorización aplicable del propietario; si no existe, registrar la candidata y el motivo, sin eliminarla. No dejar solicitudes obsoletas abiertas por falta de autorización de borrado.
- Reportar PR publicada, SHA, QA, PR cerradas, ramas retiradas o conservadas y cualquier pendiente real. No afirmar cierre completo si faltan verificaciones.

Cerrar una PR no borra su rama ni libera espacio significativo. La compactación de historial, force-push y eliminación de referencias requieren procedimiento separado, respaldo externo verificado, evaluación de PR activas y autorización específica.

## 4. Mantenimiento preventivo

Al iniciar y cerrar cada funcionalidad, revisar las PR abiertas relacionadas. Revisar periódicamente el inventario de ramas, referencias, artefactos temporales y tamaño del sitio publicado y del historial Git. No crear una nueva PR para cada corrección menor dentro de un trabajo activo.

Mantener un único flujo claro: desarrollo → iteración → validación LAB → autorización → integración selectiva → verificación de producción → cierre.

**Regla de trabajo:** la limpieza es parte de la implementación, no una tarea que el propietario tenga que recordar cada vez.
