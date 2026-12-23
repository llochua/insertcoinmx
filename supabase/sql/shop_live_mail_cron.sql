-- Revisa cada minuto si hay correos pendientes o apartados vencidos. Aplicar después de shop_live_mail.sql y de publicar la función shop-live-mail.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('icmx-live-mail','* * * * *',$$select net.http_post(url:='https://ncsloozpsjhflujpwqoi.supabase.co/functions/v1/shop-live-mail',body:='{}'::jsonb,headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=20000) where shop_live.mail_due()$$);
