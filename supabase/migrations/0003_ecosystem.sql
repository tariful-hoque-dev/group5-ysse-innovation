-- ResQNet 0003: photos, organisations, public alerts, answers from rescue teams, and the history of checks.
-- It only adds. No row and no column that exists today is removed.

create table organizations (
  id uuid primary key, mode app_mode not null, name text not null check (length(name) between 1 and 120),
  kind text not null check (kind in ('government', 'ngo', 'volunteer', 'fire', 'medical', 'other')),
  phone text, verified boolean not null default false, created_at timestamptz not null default now()
);
create table public_alerts (
  id uuid primary key, mode app_mode not null, level text not null check (level in ('info', 'watch', 'danger')),
  bn text not null check (length(bn) between 1 and 300), en text check (length(en) <= 300), union_ids text[] not null default '{}',
  source text, created_by text not null, created_at timestamptz not null, ends_at timestamptz not null
);
create index alerts_now on public_alerts (mode, ends_at desc);
-- A rescue team says "we can take this". It is only an offer: the control room still decides.
create table offers (
  id uuid primary key, mode app_mode not null, incident_id uuid not null references incidents (id), team_id uuid not null references teams (id),
  by_name text not null, at timestamptz not null, state text not null check (state in ('open', 'used', 'gone'))
);
create index offers_open on offers (mode, at desc) where state = 'open';
-- Every check of a case is kept. A later check never replaces an earlier one.
create table verifications (
  id uuid primary key, mode app_mode not null, incident_id uuid not null references incidents (id),
  result text not null check (result in ('confirmed', 'no_answer', 'disputed', 'false')), by_name text not null, at timestamptz not null, note text check (length(note) <= 300)
);
create index verifications_case on verifications (incident_id, at desc);

alter table teams add column org_id uuid references organizations (id);
alter table reports add column org_id uuid references organizations (id), add column photo_path text;
alter table reports drop constraint reports_channel_check;
alter table reports add constraint reports_channel_check check (channel in ('app', 'sms', 'qr', 'call', 'volunteer', 'social', 'org'));
alter table assignments add column accepted_at timestamptz;

-- The photo comes a little later than the report. A slower writer must not wipe it out.
create function keep_photo() returns trigger language plpgsql set search_path = public as $$
begin new.photo_path := coalesce(new.photo_path, old.photo_path); return new; end $$;
create trigger keep_photo before update on reports for each row execute function keep_photo();
create function no_edit() returns trigger language plpgsql set search_path = public as $$ begin raise exception 'a check cannot be changed'; end $$;
create trigger checks_fixed before update on verifications for each row execute function no_edit();
create trigger same_mode before insert on offers for each row execute function same_mode();

do $$ declare t text; begin
  foreach t in array array['organizations', 'public_alerts', 'offers', 'verifications'] loop
    if t <> 'verifications' then execute format('create trigger keep_mode before update on %I for each row execute function keep_mode()', t); end if;
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('grant select on %I to authenticated', t);
    execute format('create policy control_reads on %I for select to authenticated using ((select is_control()))', t);
  end loop;
end $$;
create policy staff_reads on public_alerts for select to authenticated using ((select my_role()) is not null);
create policy team_reads on offers for select to authenticated using (team_id = (select my_team()));

-- What a rescue team may know besides its own task: open cases without a name, phone, words or exact place, and its own past work.
create function team_board() returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select t.id, t.mode from teams t where t.id = my_team() and my_role() = 'responder')
  select jsonb_build_object(
    'open', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select i.id, i.code, i.union_id, i.danger, i.people, i.water_level, i.priority, i.first_report_at from incidents i, me where i.mode = me.mode and i.status = 'open' order by i.priority desc limit 30) x), '[]'),
    'past', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select a.id, i.code, i.union_id, a.status, a.people_rescued, a.approved_at, a.updated_at, a.note from assignments a join incidents i on i.id = a.incident_id, me
      where a.team_id = me.id and a.status in ('done', 'cancelled') order by a.updated_at desc limit 50) x), '[]'))
$$;
revoke all on function team_board() from public, anon;
grant execute on function team_board() to authenticated, service_role;

create or replace function load_world(p_mode app_mode) returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'mode', p_mode,
    'incidents', coalesce((select jsonb_agg(to_jsonb(t)) from incidents t where mode = p_mode), '[]'),
    'reports', coalesce((select jsonb_agg(to_jsonb(t)) from reports t where mode = p_mode and (received_at > now() - interval '3 days' or status in ('saved', 'person', 'review'))), '[]'),
    'incident_reports', coalesce((select jsonb_agg(to_jsonb(t)) from incident_reports t where mode = p_mode and removed_at is null and linked_at > now() - interval '3 days'), '[]'),
    'households', coalesce((select jsonb_agg(to_jsonb(t)) from households t where mode = p_mode), '[]'),
    'checkins', coalesce((select jsonb_agg(to_jsonb(t)) from (select distinct on (household_id) * from checkins where mode = p_mode order by household_id, round_at desc) t), '[]'),
    'teams', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from teams t where mode = p_mode), '[]'),
    'resources', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from resources t where mode = p_mode), '[]'),
    'shelters', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from shelters t where mode = p_mode), '[]'),
    'assignments', coalesce((select jsonb_agg(to_jsonb(t)) from assignments t where mode = p_mode and (status in ('approved', 'on_way', 'blocked', 'arrived') or updated_at > now() - interval '3 days')), '[]'),
    'road_blocks', coalesce((select jsonb_agg(to_jsonb(t)) from road_blocks t where mode = p_mode and cleared_at is null), '[]'),
    'water_levels', coalesce((select jsonb_agg(to_jsonb(t)) from (select distinct on (station) * from water_levels where mode = p_mode order by station, measured_at desc) t), '[]'),
    'processing_queue', coalesce((select jsonb_agg(to_jsonb(t)) from processing_queue t where mode = p_mode and state = 'waiting'), '[]'),
    'sms_messages', coalesce((select jsonb_agg(to_jsonb(t)) from (select * from sms_messages where mode = p_mode order by received_at desc limit 300) t), '[]'),
    'area_status', coalesce((select jsonb_agg(to_jsonb(t)) from area_status t where mode = p_mode), '[]'),
    'audit_log', coalesce((select jsonb_agg(to_jsonb(t)) from (select * from audit_log where mode = p_mode order by at desc limit 200) t), '[]'),
    'organizations', coalesce((select jsonb_agg(to_jsonb(t) order by t.name) from organizations t where mode = p_mode), '[]'),
    'public_alerts', coalesce((select jsonb_agg(to_jsonb(t)) from public_alerts t where mode = p_mode and ends_at > now() - interval '1 day'), '[]'),
    'offers', coalesce((select jsonb_agg(to_jsonb(t)) from offers t where mode = p_mode and state = 'open' and at > now() - interval '6 hours'), '[]'),
    'verifications', coalesce((select jsonb_agg(to_jsonb(t)) from (select * from verifications where mode = p_mode order by at desc limit 500) t), '[]')
  )
$$;

create or replace function commit_patch(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare t text; k text; cols text; sets text; bad int;
begin
  foreach t in array array['organizations','households','teams','shelters','resources','incidents','reports','incident_reports','processing_queue','sms_messages','assignments','road_blocks','water_levels','checkins','area_status','public_alerts','offers','verifications','audit_log'] loop
    if jsonb_array_length(coalesce(p -> t, '[]')) = 0 then continue; end if;
    k := case t when 'processing_queue' then 'report_id' else 'id' end;
    if t in ('incidents', 'teams', 'shelters', 'resources', 'assignments') then
      execute format('select count(*) from jsonb_populate_recordset(null::%1$I, $1) n join %1$I o on o.id = n.id where o.version <> n.version - 1', t) into bad using p -> t;
      if bad > 0 then raise exception 'conflict' using errcode = '40001'; end if;
    end if;
    select string_agg(quote_ident(column_name), ', '), string_agg(format('%1$I = excluded.%1$I', column_name), ', ') filter (where column_name <> k)
      into cols, sets from information_schema.columns where table_schema = 'public' and table_name = t;
    if t = 'audit_log' then
      execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_recordset(null::%1$I, $1) on conflict do nothing', t, cols) using p -> t;
    elsif t = 'incident_reports' then
      -- Close old links before opening new ones, so a report is never on two incidents.
      execute format('update incident_reports o set removed_at = n.removed_at, removed_by = n.removed_by from jsonb_populate_recordset(null::incident_reports, $1) n where o.id = n.id') using p -> t;
      execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_recordset(null::%1$I, $1) order by removed_at nulls last on conflict (id) do nothing', t, cols) using p -> t;
    elsif t = 'assignments' then
      execute format('update assignments o set status = n.status from jsonb_populate_recordset(null::assignments, $1) n where o.id = n.id and n.status in (''done'', ''cancelled'')') using p -> t;
      execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_recordset(null::%1$I, $1) order by (status in (''done'', ''cancelled'')) desc on conflict (id) do update set %3$s', t, cols, sets) using p -> t;
    else
      execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_recordset(null::%1$I, $1) on conflict (%4$I) do update set %3$s', t, cols, sets, k) using p -> t;
    end if;
  end loop;
end $$;

create or replace function reset_drill() returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  foreach t in array array['verifications','offers','public_alerts','checkins','area_status','processing_queue','sms_messages','incident_reports','assignments','reports','incidents','resources','road_blocks','water_levels','shelters','teams','households','organizations'] loop
    execute format('delete from %I where mode = %L', t, 'drill');
  end loop;
end $$;

alter publication supabase_realtime add table organizations, public_alerts, offers, verifications;

-- A private place for photos. Nobody can open it directly: the server checks the person first.
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('sos-photos', 'sos-photos', false, 1000000, array['image/jpeg']) on conflict (id) do nothing;
  end if;
end $$;
