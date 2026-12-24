-- A real SOS is always read before any practice report, however many practice reports are waiting.
create or replace function claim_queue(p_token uuid, p_limit int) returns table (report_id uuid, mode app_mode) language plpgsql security definer set search_path = public as $$
begin
  update worker_lease set token = p_token, expires_at = now() + interval '45 seconds' where expires_at < now() or token = p_token;
  if not found then return; end if;
  return query select q.report_id, q.mode from processing_queue q
    where q.state = 'waiting' and q.next_try_at <= now()
      and q.mode = (select q2.mode from processing_queue q2 where q2.state = 'waiting' and q2.next_try_at <= now() order by (q2.mode = 'live') desc, q2.urgent desc, q2.created_at limit 1)
    order by q.urgent desc, q.created_at limit p_limit;
end $$;
revoke all on function claim_queue(uuid, int) from public, anon, authenticated;
grant execute on function claim_queue(uuid, int) to service_role;
