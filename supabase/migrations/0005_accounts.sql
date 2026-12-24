-- ResQNet 0005: accounts for everybody. A user, a volunteer with approval, their own SOS list, sharing of a place, flood areas and password reset.
-- It only adds. No row is changed or removed, so the version that runs now keeps working while this is put in.

-- 1. Accounts -----------------------------------------------------------------
-- 'citizen' has no right to any table. A volunteer who waits for approval is a citizen too, and becomes a 'responder' only when an admin says yes.
alter table profiles drop constraint profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('admin', 'operator', 'responder', 'volunteer', 'citizen'));
alter table profiles
  add column phone text, add column email text,
  add column contact_name text check (length(contact_name) <= 80), add column contact_phone text check (length(contact_phone) <= 20),
  add column place text check (length(place) <= 160), add column lat double precision, add column lng double precision,
  add column district text check (district ~ '^[0-9]{4}$'),
  add column kind text check (kind in ('boat', 'truck', 'ambulance', 'foot')), add column skills text[] not null default '{}', add column about text check (length(about) <= 300),
  add column volunteer_no text, add column approval text check (approval in ('pending', 'approved', 'rejected', 'suspended')),
  add column reviewed_by text, add column reviewed_at timestamptz;
create unique index profiles_phone on profiles (phone) where phone is not null;
create unique index profiles_volunteer_no on profiles (volunteer_no) where volunteer_no is not null;

-- Every rule that asks "is this somebody of the staff?" goes through my_role(). A citizen is not staff.
create or replace function my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where user_id = auth.uid() and active and role <> 'citizen' $$;
-- A volunteer who was stopped keeps the link to their team, but no right to look at it.
create or replace function my_team() returns uuid language sql stable security definer set search_path = public as
$$ select team_id from profiles where user_id = auth.uid() and active and role = 'responder' $$;

-- 2. An SOS belongs to the account that sent it, when there is one ------------
alter table reports add column user_id uuid references auth.users (id) on delete set null;
create index reports_user on reports (user_id, received_at desc) where user_id is not null;

create table user_push (
  endpoint text primary key, user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null, auth text not null, created_at timestamptz not null default now()
);
create index user_push_user on user_push (user_id);
-- Only a fingerprint of the code is kept, for half an hour, and five wrong tries end it.
create table reset_codes (
  user_id uuid primary key references auth.users (id) on delete cascade, asked_at timestamptz not null default now(),
  code_hash text, expires_at timestamptz, tries int not null default 0, issued_by text, used_at timestamptz
);

-- 3. A volunteer is a team of one ---------------------------------------------
-- `share` is the volunteer's own choice. Without it nobody but the control room knows a place, and that one is the area they gave.
alter table teams add column person boolean, add column share boolean, add column seen_at timestamptz;

-- 4. Floods -------------------------------------------------------------------
-- An area is red on the map only when the control room marked it as checked. The source is always there.
create table flood_marks (
  id uuid primary key, mode app_mode not null, level text not null check (level in ('flooded', 'watch')), verified boolean not null,
  name text not null check (length(name) between 1 and 120), lat double precision not null, lng double precision not null, radius_m int not null check (radius_m between 100 and 30000), union_id text,
  source text not null check (length(source) between 1 and 160), source_url text, note text check (length(note) <= 300),
  marked_by text not null, marked_at timestamptz not null, ended_at timestamptz
);
create index flood_marks_now on flood_marks (mode) where ended_at is null;
alter table public_alerts add column title_bn text check (length(title_bn) <= 120), add column title_en text check (length(title_en) <= 120),
  add column verified boolean, add column source_url text, add column steps_bn text check (length(steps_bn) <= 300), add column steps_en text check (length(steps_en) <= 300);

create trigger keep_mode before update on flood_marks for each row execute function keep_mode();
do $$ declare t text; begin
  foreach t in array array['user_push', 'reset_codes', 'flood_marks'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;
grant select on flood_marks to authenticated;
create policy control_reads on flood_marks for select to authenticated using ((select is_control()));
create policy staff_reads on flood_marks for select to authenticated using ((select my_role()) is not null);
alter publication supabase_realtime add table flood_marks;

-- 5. The functions, with the new parts ----------------------------------------
-- A volunteer sees open cases near them, without a name, phone, words or the exact place. The place is rounded to about one kilometre.
create or replace function team_board() returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select t.id, t.mode, t.lat, t.lng from teams t where t.id = my_team() and my_role() = 'responder')
  select jsonb_build_object(
    'open', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select i.id, i.code, i.union_id, i.danger, i.people, i.water_level, i.priority, i.first_report_at, i.verify, round(i.lat::numeric, 2) as lat, round(i.lng::numeric, 2) as lng,
        round(111.2 * sqrt(power(i.lat - me.lat, 2) + power((i.lng - me.lng) * cos(radians(me.lat)), 2))) as km
      from incidents i, me where i.mode = me.mode and i.status = 'open' order by i.priority desc limit 60) x), '[]'),
    'past', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select a.id, i.code, i.union_id, a.status, a.people_rescued, a.approved_at, a.updated_at, a.note from assignments a join incidents i on i.id = a.incident_id, me
      where a.team_id = me.id and a.status in ('done', 'cancelled') order by a.updated_at desc limit 50) x), '[]'))
$$;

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
    'verifications', coalesce((select jsonb_agg(to_jsonb(t)) from (select * from verifications where mode = p_mode order by at desc limit 500) t), '[]'),
    'flood_marks', coalesce((select jsonb_agg(to_jsonb(t)) from flood_marks t where mode = p_mode and ended_at is null), '[]')
  )
$$;

create or replace function commit_patch(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare t text; k text; cols text; sets text; bad int;
begin
  foreach t in array array['organizations','households','teams','shelters','resources','incidents','reports','incident_reports','processing_queue','sms_messages','assignments','road_blocks','water_levels','checkins','area_status','public_alerts','offers','verifications','flood_marks','audit_log'] loop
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
  foreach t in array array['flood_marks','verifications','offers','public_alerts','checkins','area_status','processing_queue','sms_messages','incident_reports','assignments','reports','incidents','resources','road_blocks','water_levels','shelters','teams','households','organizations'] loop
    -- An approved volunteer who practises in the Drill keeps their own place in it.
    if t = 'teams' then delete from teams where mode = 'drill' and person is not true;
    else execute format('delete from %I where mode = %L', t, 'drill'); end if;
  end loop;
  update teams set status = 'free', version = version + 1 where mode = 'drill' and person and status = 'busy';
end $$;
