# LAB 2026-12-21 — Perfil / sistema visual V3

Propuesta aislada en branch `lab/design-system-profile-20261221`. Sin cambio de motor, Auth, base, `main` ni recompensas. Base: snapshot QA publicado previamente (no certifica paridad con producción).

- Perfil: identidad + puntuación en ficha, progreso separado, acceso al álbum y cuenta/respaldos secundarios. IDs y controladores existentes preservados.
- Menú: flechas anterior/siguiente y foco/targets consistentes; conserva carrusel, selección, CTA, bloqueos y gesto.
- Tutorial: tres pasos orientados al uso; el último entra a sobres si la identidad ya existe; si falta identidad, mantiene el acceso existente. No abre ni gasta un sobre.
- Legal: recuperación de los tres borradores históricos de `lab/legal-20261130`, ahora visibles desde Perfil y alta simulada. NO son términos aprobados, no se registra consentimiento. Actualizar con operación actual álbum/tienda, revisar y aprobar antes de lanzamiento.

## Validación requerida

1. Perfil invitado, cuenta simulada, sin sincronizar y conflicto; editar identidad, avatares, volver, respaldo, acceso al álbum.
2. Probar ancho 320/390/768/desktop. Verificar foco, botones, posición de tarjeta menú, estados bloqueados, contador y tutorial. Consultar legal y volver.
3. Cotejar snapshot QA con MAIN antes de migrar. No copiar el LAB completo a producción.
