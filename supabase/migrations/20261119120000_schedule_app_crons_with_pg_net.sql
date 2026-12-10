-- Drive the app's frequent cron routes from Supabase when Pinpoint runs on Vercel.
--
-- Vercel's Hobby plan only runs daily cron jobs, and the Cloudflare
-- notifications Worker does not exist there. pg_cron therefore calls the app
-- over HTTPS with pg_net, sending the same `Authorization: Bearer <CRON_SECRET>`
-- header the routes already check.
--
-- The jobs stay idle until both Vault secrets exist, so this migration is safe
-- to apply while production still runs on Cloudflare. Switching over is:
--   select vault.create_secret('https://<vercel production host>', 'pinpoint_app_url');
--   select vault.create_secret('<CRON_SECRET>', 'pinpoint_cron_secret');
-- then turn off the roomza-notifications Worker's cron trigger so the two
-- schedulers do not both run. Remove either secret to stop the jobs again.

create extension if not exists pg_net with schema extensions;

create or replace function private.call_app_cron(route text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  app_url text;
  cron_secret text;
begin
  if route !~ '^/api/cron/[a-z0-9/-]+$' then
    raise exception 'call_app_cron: unexpected route %', route;
  end if;

  select decrypted_secret into app_url from vault.decrypted_secrets where name = 'pinpoint_app_url';
  select decrypted_secret into cron_secret from vault.decrypted_secrets where name = 'pinpoint_cron_secret';
  if app_url is null or cron_secret is null then
    return null;
  end if;

  -- pg_net sends the request after this transaction commits and keeps the
  -- response in net._http_response for six hours.
  return net.http_post(
    url := rtrim(app_url, '/') || route,
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || cron_secret,
      'Content-Type', 'application/json'
    ),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function private.call_app_cron(text) from public, anon, authenticated;

comment on function private.call_app_cron(text) is
  'POSTs to a Pinpoint /api/cron route with the CRON_SECRET from Vault. Returns the pg_net request id, or null while the Vault secrets are unset.';

-- cron.schedule replaces an existing job with the same name.
select cron.schedule(
  'pinpoint-app-notification-sweep',
  '* * * * *',
  $$select private.call_app_cron('/api/cron/notifications/sweep')$$
);
select cron.schedule(
  'pinpoint-app-deposit-sweep',
  '*/5 * * * *',
  $$select private.call_app_cron('/api/cron/payments/sweep')$$
);
select cron.schedule(
  'pinpoint-app-notification-digest',
  '*/30 * * * *',
  $$select private.call_app_cron('/api/cron/notifications/digest')$$
);
