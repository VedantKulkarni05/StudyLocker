-- After API deployment, enable pg_cron and pg_net in Supabase Integrations.
-- Add `studylocker_api_url` (https://your-api.vercel.app) and
-- `studylocker_cleanup_secret` to Supabase Vault using its dashboard.
-- The secret must equal CLEANUP_SECRET on the API project. Do not commit it.
select cron.schedule('studylocker-cleanup','*/5 * * * *', $$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='studylocker_api_url') || '/api/internal/cleanup',
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='studylocker_cleanup_secret')),
  body := '{}'::jsonb,
  timeout_milliseconds := 60000
 );
$$);
