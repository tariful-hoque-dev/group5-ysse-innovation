-- ResQNet: tables, permissions and the few functions that write data.
-- Nobody writes to a table directly. The server writes through commit_patch().

create type app_mode as enum ('live', 'drill');

create table profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  role text not null default 'volunteer' check (role in ('admin', 'operator', 'responder', 'volunteer')),
  team_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table households (
  id uuid primary key, mode app_mode not null, code text not null,
  head_name text not null check (length(head_name) between 1 and 80), phone text not null, email text,
  contact_name text, contact_phone text,
  people int not null check (people between 1 and 100), children int not null default 0, elderly int not null default 0, sick int not null default 0,
  lat double precision, lng double precision, radius_m int, union_id text not null, address text,
  has_push boolean not null default false, last_answer text, last_answer_at timestamptz,
  created_by text, created_at timestamptz not null default now(),
  unique (code)
);
create table household_keys (household_id uuid primary key references households (id) on delete cascade, token_hash text not null);
create table push_subscriptions (
  endpoint text primary key, household_id uuid not null references households (id) on delete cascade,
  p256dh text not null, auth text not null, created_at timestamptz not null default now()
);

create table incidents (
  id uuid primary key, mode app_mode not null, code text not null, disaster_type text not null default 'flood',
  status text not null check (status in ('open', 'assigned', 'rescued', 'merged', 'false')),
  lat double precision, lng double precision, radius_m int, loc_source text not null, union_id text, place_text text,
  people int not null, people_known boolean not null, children int not null, elderly int not null, sick int not null,
  water_level int check (water_level between 0 and 5), danger text not null,
  reliability int not null, reliability_reasons jsonb not null, verify text not null, verified_by text, verified_at timestamptz,
  priority int not null, priority_raw double precision not null, priority_reasons jsonb not null, previous_priority int, priority_change text,
  report_count int not null, source_count int not null, rescued_count int not null,
  first_report_at timestamptz not null, last_report_at timestamptz not null, closed_at timestamptz,
  merged_into uuid references incidents (id), version int not null default 0,
  unique (mode, code)
);
create index incidents_open on incidents (mode, status);

create table reports (
  id uuid primary key, mode app_mode not null, channel text not null check (channel in ('app', 'sms', 'qr', 'call', 'volunteer', 'social')),
  raw_text text not null check (length(raw_text) <= 2000), created_at timestamptz not null, received_at timestamptz not null, carried_by text,
  sender_name text, phone text, household_code text,
  people int, children int, elderly int, sick int, water_level int, danger text,
  lat double precision, lng double precision, radius_m int, loc_source text not null, union_id text, place_text text,
  status text not null check (status in ('saved', 'linked', 'review', 'person', 'rejected')),
  incident_id uuid references incidents (id), suggested_incident_id uuid references incidents (id), match_score double precision,
  read_by text, flags text[] not null default '{}', text_key text, device_id text
);
create index reports_incident on reports (incident_id);
create index reports_recent on reports (mode, received_at desc);

create table incident_reports (
  id uuid primary key, mode app_mode not null, incident_id uuid not null references incidents (id), report_id uuid not null references reports (id),
  score double precision, linked_by text not null, linked_at timestamptz not null, removed_at timestamptz, removed_by text
);
create unique index one_active_link on incident_reports (report_id) where removed_at is null;

create table sms_messages (
  id uuid primary key, mode app_mode not null, sender text not null, body text not null, received_at timestamptz not null,
  via text not null, status text not null, report_id uuid references reports (id), dedupe_key text not null unique
);
create table processing_queue (
  report_id uuid primary key references reports (id), mode app_mode not null, urgent boolean not null default false, attempts int not null default 0,
  next_try_at timestamptz not null, state text not null check (state in ('waiting', 'done', 'person')), last_error text, created_at timestamptz not null
);
create index queue_waiting on processing_queue (urgent desc, created_at) where state = 'waiting';

create table teams (
  id uuid primary key, mode app_mode not null, name text not null, kind text not null check (kind in ('boat', 'truck', 'ambulance', 'foot')),
  capacity int not null check (capacity > 0), lat double precision not null, lng double precision not null,
  status text not null check (status in ('free', 'busy', 'offline')), phone text, can_treat boolean not null, version int not null default 0
);
alter table profiles add foreign key (team_id) references teams (id) on delete set null;
create table resources (
  id uuid primary key, mode app_mode not null, kind text not null, name text not null, qty int not null check (qty >= 0),
  team_id uuid references teams (id), lat double precision, lng double precision, status text not null, version int not null default 0
);
create table shelters (
  id uuid primary key, mode app_mode not null, name text not null, lat double precision not null, lng double precision not null,
  capacity int not null check (capacity > 0), occupied int not null check (occupied >= 0), reserved int not null check (reserved >= 0),
  status text not null check (status in ('open', 'closed')), has_medical boolean not null, version int not null default 0
);
create table assignments (
  id uuid primary key, mode app_mode not null, incident_id uuid not null references incidents (id), team_id uuid not null references teams (id),
  shelter_id uuid references shelters (id), people_planned int not null, people_rescued int,
  status text not null check (status in ('approved', 'on_way', 'blocked', 'arrived', 'done', 'cancelled')),
  minutes int not null, distance_m int not null, route jsonb not null, medkits_reserved int not null default 0, reasons jsonb not null,
  approved_by text not null, approved_at timestamptz not null, updated_at timestamptz not null, note text, version int not null default 0
);
create unique index one_job_per_team on assignments (team_id) where status in ('approved', 'on_way', 'blocked', 'arrived');
create table road_blocks (
  id uuid primary key, mode app_mode not null, lat double precision not null, lng double precision not null, radius_m int not null,
  affects text not null check (affects in ('road', 'water', 'both')), label text not null, marked_by text not null, marked_at timestamptz not null, cleared_at timestamptz
);
create table water_levels (
  id uuid primary key, mode app_mode not null, station text not null, lat double precision not null, lng double precision not null,
  level_m double precision not null, danger_m double precision not null, measured_at timestamptz not null, source_url text, entered_by text not null
);
create table checkins (
  id uuid primary key, mode app_mode not null, household_id uuid not null references households (id) on delete cascade, union_id text not null, round_at timestamptz not null,
  delivery text not null check (delivery in ('unknown', 'delivered', 'undelivered')), answer text check (answer in ('safe', 'help', 'water')), water_level int,
  answered_at timestamptz, step int not null default 0 check (step between 0 and 4), step_at timestamptz not null, note text
);
create index checkins_home on checkins (household_id, round_at desc);
create table area_status (
  id text primary key, mode app_mode not null, union_id text not null, asked int not null, answered int not null, delivered int not null, undelivered int not null,
  unknown int not null, help int not null, score double precision, level text not null, reasons jsonb not null, updated_at timestamptz not null
);
create table audit_log (
  id uuid primary key, mode app_mode not null, at timestamptz not null, actor text not null, action text not null, target text, detail text
);
create index audit_recent on audit_log (mode, at desc);

create table app_state (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table rate_hits (key text not null, slot bigint not null, n int not null default 1, at timestamptz not null default now(), primary key (key, slot));
create table worker_lease (one boolean primary key default true check (one), token uuid, expires_at timestamptz not null default 'epoch');
insert into worker_lease default values;

-- Live and Drill can never mix ------------------------------------------------
create function keep_mode() returns trigger language plpgsql set search_path = public as $$
begin
  if new.mode <> old.mode then raise exception 'mode cannot change'; end if;
  return new;
end $$;
create function same_mode() returns trigger language plpgsql set search_path = public as $$
declare a app_mode; b app_mode;
begin
  select mode into a from incidents where id = new.incident_id;
  if tg_table_name = 'incident_reports' then select mode into b from reports where id = new.report_id;
  else select mode into b from teams where id = new.team_id; end if;
  if a <> new.mode or b <> new.mode then raise exception 'live and drill cannot mix'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['households','incidents','reports','teams','resources','shelters','assignments','road_blocks','water_levels','checkins','sms_messages'] loop
    execute format('create trigger keep_mode before update on %I for each row execute function keep_mode()', t);
  end loop;
end $$;
create trigger same_mode before insert on incident_reports for each row execute function same_mode();
create trigger same_mode before insert on assignments for each row execute function same_mode();
-- The audit log can only grow.
create function no_change() returns trigger language plpgsql as $$ begin raise exception 'audit log cannot be changed'; end $$;
create trigger audit_fixed before update or delete on audit_log for each row execute function no_change();

-- Who may read what ----------------------------------------------------------
create function my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where user_id = auth.uid() and active $$;
create function my_team() returns uuid language sql stable security definer set search_path = public as
$$ select team_id from profiles where user_id = auth.uid() and active $$;
create function is_control() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where user_id = auth.uid() and active and role in ('admin', 'operator')) $$;
create function my_incident(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from assignments a join profiles p2 on p2.team_id = a.team_id
   where a.incident_id = p and p2.user_id = auth.uid() and p2.active and p2.role = 'responder' and a.status in ('approved', 'on_way', 'blocked', 'arrived')) $$;

do $$ declare t text; begin
  foreach t in array array['profiles','households','household_keys','push_subscriptions','incidents','reports','incident_reports','sms_messages','processing_queue','teams',
    'resources','shelters','assignments','road_blocks','water_levels','checkins','area_status','audit_log','app_state','rate_hits','worker_lease'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
  foreach t in array array['households','incidents','reports','incident_reports','sms_messages','processing_queue','teams','resources','shelters','assignments','road_blocks','water_levels','checkins','area_status','audit_log','app_state'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy control_reads on %I for select to authenticated using ((select is_control()))', t);
  end loop;
end $$;
grant select on profiles to authenticated;
create policy own_profile on profiles for select to authenticated using (user_id = (select auth.uid()) or (select my_role()) = 'admin');
create policy team_reads on teams for select to authenticated using (id = (select my_team()));
create policy team_reads on resources for select to authenticated using (team_id = (select my_team()));
create policy team_reads on assignments for select to authenticated using (team_id = (select my_team()));
create policy team_reads on incidents for select to authenticated using (my_incident(id));
create policy team_reads on reports for select to authenticated using (my_incident(incident_id));
create policy staff_reads on shelters for select to authenticated using ((select my_role()) is not null);
create policy staff_reads on road_blocks for select to authenticated using ((select my_role()) is not null);
create policy staff_reads on water_levels for select to authenticated using ((select my_role()) is not null);
create policy own_homes on households for select to authenticated using (created_by = (select auth.uid())::text and (select my_role()) = 'volunteer');

-- One picture of one mode. It runs with the caller's own rights, so RLS decides what is inside.
create function load_world(p_mode app_mode) returns jsonb language sql stable security invoker set search_path = public as $$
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
    'audit_log', coalesce((select jsonb_agg(to_jsonb(t)) from (select * from audit_log where mode = p_mode order by at desc limit 200) t), '[]')
  )
$$;

-- Writes a whole patch in one transaction. A row somebody else changed first is refused.
create function commit_patch(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare t text; k text; cols text; sets text; bad int;
begin
  foreach t in array array['households','teams','shelters','resources','incidents','reports','incident_reports','processing_queue','sms_messages','assignments','road_blocks','water_levels','checkins','area_status','audit_log'] loop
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

-- One worker at a time takes a small batch. Danger to life goes first.
create function claim_queue(p_token uuid, p_limit int) returns table (report_id uuid, mode app_mode) language plpgsql security definer set search_path = public as $$
begin
  update worker_lease set token = p_token, expires_at = now() + interval '45 seconds' where expires_at < now() or token = p_token;
  if not found then return; end if;
  return query select q.report_id, q.mode from processing_queue q
    where q.state = 'waiting' and q.next_try_at <= now()
      and q.mode = (select q2.mode from processing_queue q2 where q2.state = 'waiting' and q2.next_try_at <= now() order by q2.urgent desc, q2.created_at limit 1)
    order by q.urgent desc, q.created_at limit p_limit;
end $$;
create function release_worker(p_token uuid) returns void language sql security definer set search_path = public as
$$ update worker_lease set expires_at = 'epoch' where token = p_token $$;
create function fail_queue(p_ids uuid[], p_error text) returns void language plpgsql security definer set search_path = public as $$
begin
  update processing_queue set attempts = attempts + 1, last_error = left(p_error, 300),
    state = case when attempts + 1 >= 3 then 'person' else 'waiting' end,
    next_try_at = now() + (case attempts when 0 then interval '10 seconds' when 1 then interval '1 minute' else interval '5 minutes' end)
  where report_id = any (p_ids) and state = 'waiting';
  update reports r set status = 'person' from processing_queue q where q.report_id = r.id and q.report_id = any (p_ids) and q.state = 'person' and r.status = 'saved';
end $$;

-- Counts tries per key. True means "still allowed".
create function hit_limit(p_key text, p_max int, p_seconds int) returns boolean language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into rate_hits (key, slot) values (p_key, floor(extract(epoch from now()) / p_seconds)) on conflict (key, slot) do update set n = rate_hits.n + 1 returning n into c;
  if random() < 0.01 then delete from rate_hits where at < now() - interval '2 days'; end if;
  return c <= p_max;
end $$;

-- Clears the practice data only. The decision log stays, and Live rows are never touched.
create function reset_drill() returns void language plpgsql security definer set search_path = public as $$
declare t text;
begin
  foreach t in array array['checkins','area_status','processing_queue','sms_messages','incident_reports','assignments','reports','incidents','resources','road_blocks','water_levels','shelters','teams','households'] loop
    execute format('delete from %I where mode = %L', t, 'drill');
  end loop;
end $$;

revoke all on function reset_drill(), commit_patch(jsonb), claim_queue(uuid, int), release_worker(uuid), fail_queue(uuid[], text), hit_limit(text, int, int), load_world(app_mode) from public, anon, authenticated;
revoke all on function my_role(), my_team(), is_control(), my_incident(uuid) from public, anon;
grant execute on function my_role(), my_team(), is_control(), my_incident(uuid) to authenticated, service_role;
grant execute on function load_world(app_mode) to authenticated, service_role;
grant execute on function reset_drill(), commit_patch(jsonb), claim_queue(uuid, int), release_worker(uuid), fail_queue(uuid[], text), hit_limit(text, int, int) to service_role;
grant usage on schema public to authenticated, service_role;

alter publication supabase_realtime add table incidents, reports, assignments, teams, shelters, resources, road_blocks, water_levels, sms_messages, checkins, area_status, processing_queue;
