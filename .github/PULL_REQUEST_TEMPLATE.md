## Objetivo y decisión aprobada

- ¿Qué problema resuelve este PR?
- Referencia a decisión aprobada, issue, captura o auditoría:
- Alcance explícito (qué cambia y qué se preserva):

## Protección de experiencia publicada

- [ ] No cambio ilustraciones, fondos sólidos, avatares, variantes o arte sin autorización visual.
- [ ] No activo reinicio de edición, borrado, migraciones destructivas ni altero colecciones/cuentas.
- [ ] Uso datos ficticios o entorno aislado; no consumo sobres ni cambio progreso de usuarios reales.
- [ ] No incorporo código o privilegios exclusivos de un laboratorio al juego publicado.
- [ ] Compruebo que no se alteren Auth, sincronización, álbum, Reta, Récords y rankings accidentalmente.

## Evidencia de validación

- [ ] Check `Main · conservación sin reinicio` aprobado.
- [ ] Check `Catálogo, integridad de imágenes y UI` aprobado.
- [ ] Check `Chromium · 5, 7 y 8 diseños (390px y 320px)` aprobado.
- [ ] Check `Chromium · dos sesiones · nube simulada` aprobado.
- [ ] Si cambié UI o arte: adjunto comparación con `main` en móvil y escritorio.
- [ ] Los riesgos que no cubren las pruebas están documentados.

## Autorización

**Estado:** pendiente de aprobación expresa del propietario. Los checks verdes no autorizan el merge.

- [ ] El propietario validó el diseño (cuando aplique).
- [ ] El propietario autorizó explícitamente la fusión de este PR.

**No activar auto-merge, no fusionar y no reiniciar nada por defecto.**

## Cierre de desarrollo (después del merge)

Protocolo: [AGENTS.md](../AGENTS.md).

- [ ] Se reutilizó la rama de la funcionalidad o se justificó crear una nueva.
- [ ] Se verificó el SHA publicado y el resultado de QA/despliegue.
- [ ] La PR integrada figura como merged.
- [ ] Se cerraron las PR sustituidas con referencia a la versión publicada.
- [ ] Se revisaron dependencias, respaldo y trabajo único de las ramas temporales.
- [ ] Se retiraron solo las ramas autorizadas o se registraron las candidatas pendientes; main y LAB permanente se conservan.

**Evidencia de cierre:** SHA / despliegue / PR cerradas / ramas retiradas o conservadas / pendientes.
