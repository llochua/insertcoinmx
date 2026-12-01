# Release Navidad Gamer — pendiente de aprobación técnica
Base: e1cf26893e12602b816ef77a9efba14264899128. LAB: 059caaeaa9d04303d8b860fc6d7f44da669a8fa4.

- No publicar el HTML de LAB: contiene cuotas ilimitadas y persistencia local.
- SQL STAGED: registro independiente, RPC autenticadas, revisión e idempotencia, canje y ranking unificado. No ejecutado en producción.
- Ventana: 1 dic 00:00 a 1 ene 00:00 America/Monterrey. La lectura continúa después del evento.
- Falta: conectar RPC con el controlador autenticado y la UI real; validar sincronización en dos dispositivos, salida de cuenta, final del evento, ranking, permisos y compartir. Las expansiones >50 necesitan paridad servidor/cliente y revisión de catálogo.
- No fusionar a MAIN ni ejecutar SQL sin preflight. No hay publicación automática configurada.
