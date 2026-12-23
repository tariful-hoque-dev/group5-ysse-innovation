-- The free plan has no always-running worker. Once a minute the database checks for reports
-- that were left behind and wakes the server. The address needs no key: it can only ask the
-- server to continue work that is already saved.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('resqnet-pick-up', '* * * * *', $$
  select net.http_post(url := 'https://resqnet-bd.vercel.app/api/process', body := '{}'::jsonb)
  where exists (select 1 from public.processing_queue where state = 'waiting' and next_try_at <= now())
     -- Waiting makes a case more urgent, so open cases are scored again every five minutes.
     or (extract(minute from now())::int % 5 = 0 and exists (select 1 from public.incidents where status in ('open', 'assigned')))
$$);
