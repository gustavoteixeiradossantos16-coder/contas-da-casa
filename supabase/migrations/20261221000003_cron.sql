-- Agenda a função de lembretes a cada 15 minutos.
-- Troque <PROJECT_REF> e <PUBLISHABLE_KEY> pelos valores do seu projeto.
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.schedule('lembretes-push', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/lembretes',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer <PUBLISHABLE_KEY>', 'apikey', '<PUBLISHABLE_KEY>'),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$$);
