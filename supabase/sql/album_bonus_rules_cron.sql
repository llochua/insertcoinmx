-- PROYECTO DEL ÁLBUM. Después de album_bonus_rules.sql. Conciliación de premios cada 5 minutos.
select cron.schedule('icmx-free-reconcile','*/5 * * * *','select private_sync.bonus_free_reconcile()');
