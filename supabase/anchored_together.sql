-- Anchored Together (app id "at"): a weekly check-in for married couples, on the shared Elora Radiance database.
-- Two accounts make a couple. Everything a couple writes is visible to those two accounts only.
-- The browser never touches these tables: row-level security is on with no policies, and every read
-- and write goes through the at_* functions below, which check that the caller belongs to the couple.

create table if not exists public.at_couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  checkin_day smallint not null default 0 check (checkin_day between 0 and 6),   -- 0 = Sunday
  created_at timestamptz not null default now()
);
create table if not exists public.at_members (
  couple_id uuid not null references public.at_couples(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,      -- one couple per account
  name text not null check (char_length(name) between 1 and 40),
  role text not null check (role in ('husband', 'wife')),
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id),
  unique (couple_id, role)
);
create table if not exists public.at_checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.at_couples(id) on delete cascade,
  week int not null check (week between 1 and 52),
  started_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  unique (couple_id, week)
);
create table if not exists public.at_answers (
  checkin_id uuid not null references public.at_checkins(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (checkin_id, user_id)
);
create index if not exists at_answers_user_idx on public.at_answers (user_id);
create table if not exists public.at_items (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.at_couples(id) on delete cascade,
  kind text not null check (kind in ('prayer', 'thanks', 'date')),
  body text not null check (char_length(body) between 1 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_note text check (done_note is null or char_length(done_note) <= 1000)
);
create index if not exists at_items_couple_idx on public.at_items (couple_id, kind, created_at desc);
create index if not exists at_items_created_by_idx on public.at_items (created_by);
create index if not exists at_checkins_started_by_idx on public.at_checkins (started_by);
create index if not exists at_couples_created_by_idx on public.at_couples (created_by);

alter table public.at_couples  enable row level security;
alter table public.at_members  enable row level security;
alter table public.at_checkins enable row level security;
alter table public.at_answers  enable row level security;
alter table public.at_items    enable row level security;
revoke all on public.at_couples, public.at_members, public.at_checkins, public.at_answers, public.at_items from anon, authenticated;

-- A couple with nobody left in it is removed (account deletion or leaving).
create or replace function public.at_drop_empty_couple() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.at_couples c where c.id = old.couple_id
    and not exists (select 1 from public.at_members m where m.couple_id = c.id);
  return null;
end $$;
drop trigger if exists at_members_after_delete on public.at_members;
create trigger at_members_after_delete after delete on public.at_members
  for each row execute function public.at_drop_empty_couple();

-- Purchases and reminders learn the new app id.
alter table public.purchases drop constraint purchases_app_check;
alter table public.purchases add constraint purchases_app_check
  check (app = any (array['as1', 'as2', 'aa', 'bundle', 'both', 'at']));
alter table public.push_subscriptions drop constraint push_subscriptions_app_check;
alter table public.push_subscriptions add constraint push_subscriptions_app_check
  check (app = any (array['aa', 'as1', 'as2', 'rl', 'at']));

-- ── internal helpers (not callable from the browser) ─────────────────────────────────────────
create or replace function public.at_couple_of(p_uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select couple_id from public.at_members where user_id = p_uid;
$$;

-- One account has paid: its own $49.99 purchase, an active All-Access membership, or complimentary access.
create or replace function public.at_user_paid(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_uid is not null and (
    exists (select 1 from public.purchases p where p.app = 'at' and p.user_id = p_uid and p.claimed_at is not null)
    or public.has_membership(p_uid)
    or exists (select 1 from public.comp_access g join auth.users u on lower(u.email) = g.email
                where u.id = p_uid and 'at' = any (g.apps)));
$$;
-- A couple is unlocked when either spouse has paid. A person not yet in a couple counts alone.
create or replace function public.at_paid(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.at_user_paid(p_uid) or exists (
    select 1 from public.at_members me join public.at_members o on o.couple_id = me.couple_id
     where me.user_id = p_uid and o.user_id <> p_uid and public.at_user_paid(o.user_id));
$$;

-- Sends a notification to every device one person has turned notifications on for.
-- The words never include what was written: only that something was added.
create or replace function public.at_notify(p_to uuid, p_body text, p_tag text default 'together') returns void
language plpgsql security definer set search_path = '' as $$
declare items jsonb;
begin
  if p_to is null then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'app', 'at',
                                      'title', 'Anchored Together', 'body', p_body, 'tag', p_tag))
    into items
  from public.push_subscriptions s where s.user_id = p_to and s.app = 'at' and s.enabled;
  if items is null then return; end if;
  begin
    perform public.dispatch_push('notify', items);
  exception when others then null;   -- a notification that can't be sent never blocks the save
  end;
end $$;

create or replace function public.at_spouse_of(p_uid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select o.user_id from public.at_members me join public.at_members o on o.couple_id = me.couple_id
   where me.user_id = p_uid and o.user_id <> p_uid;
$$;
-- "Your wife" / "Your husband", as the other spouse reads it.
create or replace function public.at_called(p_uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select 'Your ' || role from public.at_members where user_id = p_uid), 'Your spouse');
$$;

-- Everything the signed-in person may see, in one answer. A spouse's check-in answers are included
-- only when both have finished that week (sealed answers).
create or replace function public.at_state_for(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cid uuid := public.at_couple_of(p_uid); sp uuid := public.at_spouse_of(p_uid); em text;
begin
  select email into em from auth.users where id = p_uid;
  return jsonb_build_object(
    'user', jsonb_build_object('id', p_uid, 'email', em),
    'paid', public.at_paid(p_uid),
    'couple', (select jsonb_build_object('id', c.id, 'code', c.invite_code, 'checkin_day', c.checkin_day, 'created_at', c.created_at,
                 'members', (select jsonb_agg(jsonb_build_object('name', m.name, 'role', m.role, 'me', m.user_id = p_uid) order by m.joined_at)
                               from public.at_members m where m.couple_id = c.id))
                 from public.at_couples c where c.id = cid),
    'checkins', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', k.id, 'week', k.week, 'started_at', k.started_at,
                   'mine', (select jsonb_build_object('answers', a.answers, 'submitted_at', a.submitted_at)
                              from public.at_answers a where a.checkin_id = k.id and a.user_id = p_uid),
                   'spouse', (select jsonb_build_object('submitted', s.submitted_at is not null, 'submitted_at', s.submitted_at,
                                'answers', case when s.submitted_at is not null and exists (
                                    select 1 from public.at_answers mine where mine.checkin_id = k.id and mine.user_id = p_uid and mine.submitted_at is not null)
                                  then s.answers else null end)
                              from public.at_answers s where s.checkin_id = k.id and s.user_id = sp)
                 ) order by k.week) from public.at_checkins k where k.couple_id = cid), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', i.id, 'kind', i.kind, 'body', i.body, 'by_me', i.created_by = p_uid,
                   'created_at', i.created_at, 'done_at', i.done_at, 'done_note', i.done_note) order by i.created_at desc)
                 from public.at_items i where i.couple_id = cid), '[]'::jsonb));
end $$;

create or replace function public.at_new_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; code text; i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.at_couples where invite_code = code);
  end loop;
  return code;
end $$;

-- ── what the app calls ───────────────────────────────────────────────────────────────────────
-- Opens the app: applies a purchase made with this account, this email or the checkout just finished.
create or replace function public.at_load(checkout_session text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); em text;
begin
  if uid is null then return null; end if;
  select email into em from auth.users where id = uid;
  update public.purchases set user_id = uid, claimed_at = now()
   where app = 'at' and claimed_at is null and (user_id is null or user_id = uid)
     and (user_id = uid or (em is not null and lower(email) = lower(em))
          or (checkout_session is not null and stripe_session_id = checkout_session));
  perform public.membership_link(uid, checkout_session);
  return public.at_state_for(uid);
end $$;

create or replace function public.at_create_couple(p_name text, p_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; nm text := btrim(coalesce(p_name, ''));
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_role not in ('husband', 'wife') then raise exception 'choose husband or wife'; end if;
  if nm = '' then raise exception 'name required'; end if;
  if public.at_couple_of(uid) is not null then raise exception 'already paired'; end if;
  insert into public.at_couples (invite_code, created_by) values (public.at_new_code(), uid) returning id into cid;
  insert into public.at_members (couple_id, user_id, name, role) values (cid, uid, left(nm, 40), p_role);
  return public.at_state_for(uid);
end $$;

create or replace function public.at_join(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; other public.at_members%rowtype; n int; nm text := btrim(coalesce(p_name, ''));
        code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if uid is null then raise exception 'not signed in'; end if;
  if nm = '' then raise exception 'name required'; end if;
  if public.at_couple_of(uid) is not null then raise exception 'already paired'; end if;
  select id into cid from public.at_couples where invite_code = code for update;
  if cid is null then raise exception 'code not found'; end if;
  select count(*) into n from public.at_members where couple_id = cid;
  if n <> 1 then raise exception 'code already used'; end if;
  select * into other from public.at_members where couple_id = cid;
  insert into public.at_members (couple_id, user_id, name, role)
  values (cid, uid, left(nm, 40), case when other.role = 'husband' then 'wife' else 'husband' end);
  perform public.at_notify(other.user_id, public.at_called(uid) || ' joined you in Anchored Together.', 'joined');
  return public.at_state_for(uid);
end $$;

-- Leaves the couple and takes this person's own check-in answers with them. What they added to the
-- shared lists stays for the other spouse.
create or replace function public.at_leave() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then return public.at_state_for(uid); end if;
  delete from public.at_answers a using public.at_checkins k where a.checkin_id = k.id and k.couple_id = cid and a.user_id = uid;
  delete from public.at_members where user_id = uid;
  return public.at_state_for(uid);
end $$;

create or replace function public.at_set(p_name text default null, p_checkin_day int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then raise exception 'not paired'; end if;
  if p_name is not null and btrim(p_name) <> '' then
    update public.at_members set name = left(btrim(p_name), 40) where user_id = uid;
  end if;
  if p_checkin_day is not null and p_checkin_day between 0 and 6 then
    update public.at_couples set checkin_day = p_checkin_day where id = cid;
  end if;
  return public.at_state_for(uid);
end $$;

-- Opens the next week. Weeks go in order. Week 1 is free; later weeks need the couple to be unlocked.
-- The next week opens once both have finished the last one, or six days after it was opened.
create or replace function public.at_start_week() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; last public.at_checkins%rowtype; done int; nxt int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then raise exception 'not paired'; end if;
  perform 1 from public.at_couples where id = cid for update;
  select * into last from public.at_checkins where couple_id = cid order by week desc limit 1;
  if last.id is null then nxt := 1;
  else
    select count(*) into done from public.at_answers where checkin_id = last.id and submitted_at is not null;
    if done < 2 and last.started_at > now() - interval '6 days' then raise exception 'finish this week first'; end if;
    nxt := last.week + 1;
  end if;
  if nxt > 52 then raise exception 'all weeks done'; end if;
  if nxt > 1 and not public.at_paid(uid) then raise exception 'locked'; end if;
  insert into public.at_checkins (couple_id, week, started_by) values (cid, nxt, uid);
  if nxt > 1 then
    perform public.at_notify(public.at_spouse_of(uid), 'Week ' || nxt || ' is open. Take a few minutes for your check-in.', 'week');
  end if;
  return public.at_state_for(uid);
end $$;

-- Saves this person's answers for a week. Once finished they are sealed: no more changes.
create or replace function public.at_save_answers(p_checkin uuid, p_answers jsonb, p_submit boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; sp uuid; cur public.at_answers%rowtype; sp_done boolean; who text; other text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null or not exists (select 1 from public.at_checkins where id = p_checkin and couple_id = cid) then
    raise exception 'not your check-in';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or pg_column_size(p_answers) > 30000 then raise exception 'bad answers'; end if;
  select * into cur from public.at_answers where checkin_id = p_checkin and user_id = uid for update;
  if cur.submitted_at is not null then raise exception 'already finished'; end if;
  insert into public.at_answers (checkin_id, user_id, answers, submitted_at)
  values (p_checkin, uid, p_answers, case when p_submit then now() end)
  on conflict (checkin_id, user_id) do update
    set answers = excluded.answers, submitted_at = excluded.submitted_at, updated_at = now();
  if p_submit then
    sp := public.at_spouse_of(uid);
    select exists (select 1 from public.at_answers where checkin_id = p_checkin and user_id = sp and submitted_at is not null) into sp_done;
    who := public.at_called(uid);
    other := case when who = 'Your wife' then 'hers' when who = 'Your husband' then 'his' else 'theirs' end;
    perform public.at_notify(sp, case when sp_done
      then who || ' finished this week''s check-in. Both of your answers are open.'
      else who || ' finished this week''s check-in. Finish yours to read ' || other || '.' end, 'checkin');
  end if;
  return public.at_state_for(uid);
end $$;

create or replace function public.at_add_item(p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; txt text := btrim(coalesce(p_body, '')); who text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then raise exception 'not paired'; end if;
  if p_kind not in ('prayer', 'thanks', 'date') then raise exception 'unknown kind'; end if;
  if txt = '' then raise exception 'empty'; end if;
  if (select count(*) from public.at_items where couple_id = cid) >= 2000 then raise exception 'list full'; end if;
  insert into public.at_items (couple_id, kind, body, created_by) values (cid, p_kind, left(txt, 2000), uid);
  who := public.at_called(uid);
  perform public.at_notify(public.at_spouse_of(uid), case p_kind
    when 'prayer' then 'New prayer request from ' || lower(left(who, 1)) || substr(who, 2) || '.'
    when 'thanks' then who || ' left you a thank-you note.'
    else who || ' added a date idea.' end, p_kind);
  return public.at_state_for(uid);
end $$;

-- p_done: true marks a prayer answered / a date done, false reopens it, null leaves it. Only the
-- person who wrote an entry can change its words.
create or replace function public.at_update_item(p_id uuid, p_body text default null, p_done boolean default null, p_done_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; it public.at_items%rowtype; who text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  select * into it from public.at_items where id = p_id and couple_id = cid for update;
  if it.id is null then raise exception 'not found'; end if;
  if p_body is not null and btrim(p_body) <> '' then
    if it.created_by is distinct from uid then raise exception 'not yours'; end if;
    update public.at_items set body = left(btrim(p_body), 2000) where id = p_id;
  end if;
  if p_done is not null then
    update public.at_items set done_at = case when p_done then coalesce(done_at, now()) end,
           done_note = case when p_done then nullif(left(btrim(coalesce(p_done_note, done_note, '')), 1000), '') end
     where id = p_id;
    if p_done and it.done_at is null and it.kind = 'prayer' then
      who := public.at_called(uid);
      perform public.at_notify(public.at_spouse_of(uid), who || ' marked a prayer as answered.', 'prayer');
    end if;
  end if;
  return public.at_state_for(uid);
end $$;

create or replace function public.at_delete_item(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  delete from public.at_items where id = p_id and couple_id = cid and (created_by = uid or created_by is null);
  if not found then raise exception 'not yours'; end if;
  return public.at_state_for(uid);
end $$;

-- Who may call what.
revoke all on function public.at_drop_empty_couple(), public.at_couple_of(uuid), public.at_user_paid(uuid), public.at_paid(uuid),
  public.at_notify(uuid, text, text), public.at_spouse_of(uuid), public.at_called(uuid), public.at_state_for(uuid), public.at_new_code()
  from public, anon, authenticated;
revoke all on function public.at_load(text), public.at_create_couple(text, text), public.at_join(text, text), public.at_leave(),
  public.at_set(text, int), public.at_start_week(), public.at_save_answers(uuid, jsonb, boolean), public.at_add_item(text, text),
  public.at_update_item(uuid, text, boolean, text), public.at_delete_item(uuid) from public, anon;
grant execute on function public.at_load(text), public.at_create_couple(text, text), public.at_join(text, text), public.at_leave(),
  public.at_set(text, int), public.at_start_week(), public.at_save_answers(uuid, jsonb, boolean), public.at_add_item(text, text),
  public.at_update_item(uuid, text, boolean, text), public.at_delete_item(uuid) to authenticated;

-- ── reminders ────────────────────────────────────────────────────────────────────────────────
-- Devices register through the same function as the other apps; it now accepts "at".
create or replace function public.save_push_subscription(p_app text, p_endpoint text, p_p256dh text, p_auth text, p_time time without time zone, p_timezone text, p_enabled boolean default true)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare tz text := p_timezone;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_app not in ('aa','as1','as2','rl','at') then raise exception 'unknown app'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' then raise exception 'bad endpoint'; end if;
  if tz is null or not exists (select 1 from pg_timezone_names where name = tz) then tz := 'America/Chicago'; end if;
  insert into public.push_subscriptions as s (user_id, app, endpoint, p256dh, auth, remind_time, timezone, enabled)
  values (auth.uid(), p_app, p_endpoint, p_p256dh, p_auth, p_time, tz, coalesce(p_enabled, true))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, app = excluded.app, p256dh = excluded.p256dh, auth = excluded.auth,
        remind_time = excluded.remind_time, timezone = excluded.timezone, enabled = excluded.enabled,
        last_sent_on = case when s.remind_time is distinct from excluded.remind_time then null else s.last_sent_on end,
        updated_at = now();
end;
$function$;

-- The other apps remind every day. Anchored Together reminds once a week, on the couple's check-in day.
create or replace function public.claim_due_push_reminders()
 returns table(id uuid, user_id uuid, app text, endpoint text, p256dh text, auth text, remind_time time without time zone, timezone text)
 language sql security definer set search_path to 'public' as $function$
  with candidates as (
    select s.id,
      ((extract(hour from (now() at time zone s.timezone))::int * 60 + extract(minute from (now() at time zone s.timezone))::int)
        - (extract(hour from s.remind_time)::int * 60 + extract(minute from s.remind_time)::int) + 1440) % 1440 as mins_after
    from public.push_subscriptions s
    where s.enabled
  ), due as (
    select c.id, ((now() at time zone s.timezone) - make_interval(mins => c.mins_after))::date as remind_date
    from candidates c join public.push_subscriptions s on s.id = c.id
    where c.mins_after < 60
      and (s.app <> 'at' or exists (
            select 1 from public.at_members m join public.at_couples k on k.id = m.couple_id
             where m.user_id = s.user_id
               and k.checkin_day = extract(dow from ((now() at time zone s.timezone) - make_interval(mins => c.mins_after)))::int))
  )
  update public.push_subscriptions s
     set last_sent_on = d.remind_date
    from due d
   where s.id = d.id and s.last_sent_on is distinct from d.remind_date
  returning s.id, s.user_id, s.app, s.endpoint, s.p256dh, s.auth, s.remind_time, s.timezone;
$function$;

-- ── important dates (2026-12-23) ─────────────────────────────────────────────────────────────
-- A shared calendar of the days that matter to the couple: anniversary, birthdays, date nights, anything else.
-- Either spouse can add, change or remove a date. Reminders go to both: a week before (yearly dates),
-- the day before and the morning of.
create table if not exists public.at_dates (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.at_couples(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'other' check (kind in ('anniversary', 'birthday', 'date', 'other')),
  on_date date not null,
  yearly boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists at_dates_couple_idx on public.at_dates (couple_id, on_date);
create index if not exists at_dates_created_by_idx on public.at_dates (created_by);
alter table public.at_dates enable row level security;
revoke all on public.at_dates from anon, authenticated;

-- The whole state now carries the couple's dates.
create or replace function public.at_state_for(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cid uuid := public.at_couple_of(p_uid); sp uuid := public.at_spouse_of(p_uid); em text;
begin
  select email into em from auth.users where id = p_uid;
  return jsonb_build_object(
    'user', jsonb_build_object('id', p_uid, 'email', em),
    'paid', public.at_paid(p_uid),
    'couple', (select jsonb_build_object('id', c.id, 'code', c.invite_code, 'checkin_day', c.checkin_day, 'created_at', c.created_at,
                 'members', (select jsonb_agg(jsonb_build_object('name', m.name, 'role', m.role, 'me', m.user_id = p_uid) order by m.joined_at)
                               from public.at_members m where m.couple_id = c.id))
                 from public.at_couples c where c.id = cid),
    'checkins', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', k.id, 'week', k.week, 'started_at', k.started_at,
                   'mine', (select jsonb_build_object('answers', a.answers, 'submitted_at', a.submitted_at)
                              from public.at_answers a where a.checkin_id = k.id and a.user_id = p_uid),
                   'spouse', (select jsonb_build_object('submitted', s.submitted_at is not null, 'submitted_at', s.submitted_at,
                                'answers', case when s.submitted_at is not null and exists (
                                    select 1 from public.at_answers mine where mine.checkin_id = k.id and mine.user_id = p_uid and mine.submitted_at is not null)
                                  then s.answers else null end)
                              from public.at_answers s where s.checkin_id = k.id and s.user_id = sp)
                 ) order by k.week) from public.at_checkins k where k.couple_id = cid), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', i.id, 'kind', i.kind, 'body', i.body, 'by_me', i.created_by = p_uid,
                   'created_at', i.created_at, 'done_at', i.done_at, 'done_note', i.done_note) order by i.created_at desc)
                 from public.at_items i where i.couple_id = cid), '[]'::jsonb),
    'dates', coalesce((select jsonb_agg(jsonb_build_object(
                   'id', d.id, 'title', d.title, 'kind', d.kind, 'on_date', d.on_date, 'yearly', d.yearly, 'note', d.note,
                   'by_me', d.created_by = p_uid) order by d.on_date)
                 from public.at_dates d where d.couple_id = cid), '[]'::jsonb));
end $$;

-- p_id null adds a date; otherwise changes that one. Either spouse may change any date.
create or replace function public.at_save_date(p_id uuid, p_title text, p_on date, p_kind text default 'other', p_yearly boolean default false, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; ttl text := btrim(coalesce(p_title, '')); nt text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then raise exception 'not paired'; end if;
  if ttl = '' then raise exception 'title required'; end if;
  if p_on is null or p_on < date '1900-01-01' or p_on > date '2200-01-01' then raise exception 'date required'; end if;
  if p_kind not in ('anniversary', 'birthday', 'date', 'other') then raise exception 'unknown kind'; end if;
  if p_id is null then
    if (select count(*) from public.at_dates where couple_id = cid) >= 300 then raise exception 'list full'; end if;
    insert into public.at_dates (couple_id, title, kind, on_date, yearly, note, created_by)
    values (cid, left(ttl, 80), p_kind, p_on, coalesce(p_yearly, false), nt, uid);
    perform public.at_notify(public.at_spouse_of(uid), public.at_called(uid) || ' added an important date.', 'date');
  else
    update public.at_dates set title = left(ttl, 80), kind = p_kind, on_date = p_on, yearly = coalesce(p_yearly, false), note = nt
     where id = p_id and couple_id = cid;
    if not found then raise exception 'not found'; end if;
  end if;
  return public.at_state_for(uid);
end $$;

create or replace function public.at_delete_date(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  delete from public.at_dates where id = p_id and couple_id = cid;
  if not found then raise exception 'not found'; end if;
  return public.at_state_for(uid);
end $$;

-- The next time a date falls on or after p_from (a yearly date comes round every year; Feb 29 falls on Feb 28
-- in other years). A one-time date in the past has no next time.
create or replace function public.at_next_occurrence(p_on date, p_yearly boolean, p_from date) returns date
language sql immutable set search_path = '' as $$
  select case
    when not p_yearly then case when p_on >= p_from then p_on end
    when p_on >= p_from then p_on
    else (select min(d) from (values
            ((p_on + make_interval(years => (extract(year from p_from) - extract(year from p_on))::int))::date),
            ((p_on + make_interval(years => (extract(year from p_from) - extract(year from p_on))::int + 1))::date)) v(d)
          where d >= p_from)
  end;
$$;

-- Runs every hour. Each device hears at 8 in the morning its own time: today's dates, tomorrow's, and yearly
-- dates one week out. These go to both spouses and name the date (it is their own shared calendar).
create or replace function public.at_run_date_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare items jsonb;
begin
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'app', 'at',
           'title', 'Anchored Together', 'tag', 'date-' || d.id::text,
           'body', case x.next - x.today when 0 then 'Today: ' when 1 then 'Tomorrow: ' else 'One week until ' end || left(d.title, 70)
                   || case when x.next - x.today = 7 then '.' else '' end))
    into items
  from public.push_subscriptions s
  join public.at_members m on m.user_id = s.user_id
  join public.at_dates d on d.couple_id = m.couple_id
  cross join lateral (select (now() at time zone s.timezone)::date as today,
                             public.at_next_occurrence(d.on_date, d.yearly, (now() at time zone s.timezone)::date) as next) x
  where s.app = 'at' and s.enabled
    and extract(hour from (now() at time zone s.timezone))::int = 8
    and (x.next - x.today in (0, 1) or (d.yearly and x.next - x.today = 7));
  if items is null then return 0; end if;
  perform public.dispatch_push('notify', items);
  return jsonb_array_length(items);
end $$;

revoke all on function public.at_next_occurrence(date, boolean, date), public.at_run_date_reminders() from public, anon, authenticated;
revoke all on function public.at_save_date(uuid, text, date, text, boolean, text), public.at_delete_date(uuid) from public, anon;
grant execute on function public.at_save_date(uuid, text, date, text, boolean, text), public.at_delete_date(uuid) to authenticated;
-- Scheduled once: select cron.schedule('at-date-reminders', '5 * * * *', 'select public.at_run_date_reminders()');

-- ── Just Us: private notes between husband and wife (2026-12-23) ─────────────────────────────
-- A fourth kind of shared entry. Words only. The notification says only that a private note was left.
-- Either spouse can delete any private note, and they are all removed if either spouse leaves the couple
-- or deletes their account: private notes do not outlive the pairing.
alter table public.at_items drop constraint at_items_kind_check;
alter table public.at_items add constraint at_items_kind_check check (kind in ('prayer', 'thanks', 'date', 'intimate'));

create or replace function public.at_add_item(p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid; txt text := btrim(coalesce(p_body, '')); who text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  if cid is null then raise exception 'not paired'; end if;
  if p_kind not in ('prayer', 'thanks', 'date', 'intimate') then raise exception 'unknown kind'; end if;
  if txt = '' then raise exception 'empty'; end if;
  if (select count(*) from public.at_items where couple_id = cid) >= 2000 then raise exception 'list full'; end if;
  insert into public.at_items (couple_id, kind, body, created_by) values (cid, p_kind, left(txt, 2000), uid);
  who := public.at_called(uid);
  perform public.at_notify(public.at_spouse_of(uid), case p_kind
    when 'prayer' then 'New prayer request from ' || lower(left(who, 1)) || substr(who, 2) || '.'
    when 'thanks' then who || ' left you a thank-you note.'
    when 'intimate' then who || ' left you a private note.'
    else who || ' added a date idea.' end, p_kind);
  return public.at_state_for(uid);
end $$;

create or replace function public.at_delete_item(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  cid := public.at_couple_of(uid);
  delete from public.at_items where id = p_id and couple_id = cid and (created_by = uid or created_by is null or kind = 'intimate');
  if not found then raise exception 'not yours'; end if;
  return public.at_state_for(uid);
end $$;

create or replace function public.at_drop_empty_couple() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.at_items i where i.couple_id = old.couple_id and i.kind = 'intimate';
  delete from public.at_couples c where c.id = old.couple_id
    and not exists (select 1 from public.at_members m where m.couple_id = c.id);
  return null;
end $$;
