# Navidad Gamer · integración aislada

Estado: borrador, desactivado. No cambia index.html, inventarios, pool de producción ni Supabase. Base: main ecb20bb8c0b11a3176686bb1b58ad93517fa6fbc.

- Subir los 20 WebP originales optimizados a assets/events/navidad-gamer/ con nombres del manifest.
- Generar marcos/shells y entradas editoriales según el pipeline actual; conservar IDs de playeras, rarezas y seriales existentes.
- Verificar la variante Full de navidadgamer (main presenta b/e/r; no se encontró Full). No duplicar ni sustituir las variantes anteriores.
- Acordar packShare. Seleccionar el grupo después de determinar rareza; mantener los cinco slots y reglas actuales. Alinear servidor e invitado. No aplicar SQL de laboratorio ni migraciones sin revisar función desplegada y pruebas.
- Cablear vista de evento en menú, anuncio una sola vez después de onboarding, colección separada, estado histórico post-evento. No alterar avance PLAYER 1 ni temporizadores.
- Ejecutar regresión de cuentas, canje, sobres, sincronización, historial, Tier, Récords y fechas. Probar invitados y registrados en LAB existente antes de publicar. 

Pruebas puras: node qa/navidad-gamer/rules.test.mjs. Este borrador no está conectado al juego ni desplegado.
