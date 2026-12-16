-- Secret Elf database schema for Supabase (free tier).
-- Run this whole file once in: Supabase dashboard -> SQL Editor -> New query -> Run.
-- Also set: Authentication -> Sign In / Providers -> Email: keep it enabled and turn OFF "Confirm email".
-- (Players sign in with a username + password; the app turns the username into a private
-- placeholder email behind the scenes, so no real email address is ever needed.)

create extension if not exists citext;

-- ---------- tables ----------
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username citext unique not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 30),
  created_at timestamptz not null default now()
);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 28),
  code text unique not null,
  owner_id uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

-- The Drive link lives in its own table with NO read/write policies:
-- only the functions below can touch it, and nobody can edit it after creation.
create table room_private (
  room_id uuid primary key references rooms(id) on delete cascade,
  drive_url text not null
);

create table room_members (
  room_id uuid not null references rooms(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- Tasks never store who gave them. The giver is kept in task_givers,
-- which only the giver can read, so no one else can ever find out.
create table tasks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  receiver_id uuid not null references profiles(id),
  title text not null check (char_length(title) between 1 and 120),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table task_givers (
  task_id uuid primary key references tasks(id) on delete cascade,
  giver_id uuid not null references profiles(id)
);

create table messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references rooms(id) on delete cascade,
  user_id uuid not null references profiles(id),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  room_id uuid references rooms(id) on delete cascade,
  kind text not null check (kind in ('new_task', 'task_done')),
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index on room_members (user_id);
create index on tasks (room_id, created_at desc);
create index on messages (room_id, created_at);
create index on notifications (user_id, created_at desc);

-- ---------- helper ----------
create function is_member(r uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from room_members where room_id = r and user_id = auth.uid())
$$;

-- ---------- row level security ----------
alter table profiles enable row level security;
alter table rooms enable row level security;
alter table room_private enable row level security;
alter table room_members enable row level security;
alter table tasks enable row level security;
alter table task_givers enable row level security;
alter table messages enable row level security;
alter table notifications enable row level security;

create policy "usernames are visible" on profiles for select to authenticated using (true);
create policy "members see their rooms" on rooms for select to authenticated using (is_member(id));
create policy "members see the member list" on room_members for select to authenticated using (is_member(room_id));
create policy "members see tasks" on tasks for select to authenticated using (is_member(room_id));
create policy "only the giver sees their own giving" on task_givers for select to authenticated using (giver_id = auth.uid());
create policy "members read chat" on messages for select to authenticated using (is_member(room_id));
create policy "members write chat" on messages for insert to authenticated
  with check (user_id = auth.uid() and is_member(room_id));
create policy "own notifications" on notifications for select to authenticated using (user_id = auth.uid());
create policy "mark own notifications read" on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Least privilege: browsers can only read, send chat, and mark notifications read.
-- Everything else goes through the functions below.
revoke all on all tables in schema public from anon, authenticated;
grant select on profiles, rooms, room_members, tasks, task_givers, messages, notifications to authenticated;
grant insert on messages to authenticated;
grant update (read) on notifications to authenticated;

-- ---------- functions (called from the app) ----------
create function username_available(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select p ~ '^[A-Za-z0-9_]{3,16}$' and not exists (select 1 from profiles where username = p::citext)
$$;
grant execute on function username_available(text) to anon, authenticated;

create function claim_username(p text, p_display text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if p !~ '^[A-Za-z0-9_]{3,16}$' then raise exception 'Use 3 to 16 letters, numbers or underscores.'; end if;
  p_display := btrim(p_display);
  if char_length(p_display) < 1 or char_length(p_display) > 30 then raise exception 'Display names need 1 to 30 characters.'; end if;
  if exists (select 1 from profiles where id = auth.uid()) then raise exception 'You already have a username.'; end if;
  begin
    insert into profiles (id, username, display_name) values (auth.uid(), p, p_display);
  exception when unique_violation then
    raise exception '@% is taken. Try another name.', p;
  end;
  return p;
end $$;

create function create_room(p_name text, p_drive text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_code text; v_id uuid;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Please sign in first.'; end if;
  p_name := btrim(p_name); p_drive := btrim(p_drive);
  if char_length(p_name) < 3 or char_length(p_name) > 28 then raise exception 'Room names need 3 to 28 characters.'; end if;
  if p_drive !~ '^https://(drive|docs)\.google\.com/' then raise exception 'Paste a Google Drive link that starts with https://drive.google.com/'; end if;
  loop
    v_code := upper(substr(translate(md5(random()::text), '0123456789', 'GHJKMNPQRS'), 1, 3)) || '-' || lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');
    exit when not exists (select 1 from rooms where code = v_code);
  end loop;
  insert into rooms (name, code, owner_id) values (p_name, v_code, auth.uid()) returning id into v_id;
  insert into room_private (room_id, drive_url) values (v_id, p_drive);
  insert into room_members (room_id, user_id) values (v_id, auth.uid());
  return v_id;
end $$;

create function join_room(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_room rooms;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then raise exception 'Please sign in first.'; end if;
  select * into v_room from rooms where code = upper(btrim(p_code));
  if not found then raise exception 'No room found with that code. Check it and try again.'; end if;
  if exists (select 1 from room_members where room_id = v_room.id and user_id = auth.uid()) then
    raise exception 'You are already in this room.';
  end if;
  insert into room_members (room_id, user_id) values (v_room.id, auth.uid());
  return v_room.id;
end $$;

create function leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from rooms where id = p_room and owner_id = auth.uid()) then
    raise exception 'You own this room, so you cannot leave it.';
  end if;
  delete from room_members where room_id = p_room and user_id = auth.uid();
end $$;

-- Returns the Drive link only to room members, only when they press the button.
create function get_drive_url(p_room uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if not is_member(p_room) then raise exception 'You are not in this room.'; end if;
  select drive_url into v from room_private where room_id = p_room;
  return v;
end $$;

create function create_task(p_room uuid, p_receiver uuid, p_title text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  p_title := btrim(p_title);
  if not is_member(p_room) then raise exception 'You are not in this room.'; end if;
  if p_receiver = auth.uid() then raise exception 'Choose someone else for this task.'; end if;
  if not exists (select 1 from room_members where room_id = p_room and user_id = p_receiver) then
    raise exception 'That person is not in this room.';
  end if;
  if char_length(p_title) < 1 or char_length(p_title) > 120 then raise exception 'Write a task of up to 120 characters.'; end if;
  insert into tasks (room_id, receiver_id, title) values (p_room, p_receiver, p_title) returning id into v_id;
  insert into task_givers (task_id, giver_id) values (v_id, auth.uid());
  insert into notifications (user_id, room_id, kind, body)
    values (p_receiver, p_room, 'new_task', 'A secret giver sent you: “' || p_title || '”.');
  return v_id;
end $$;

create function complete_task(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_task tasks; v_giver uuid; v_name text;
begin
  select * into v_task from tasks where id = p_task;
  if not found or v_task.receiver_id <> auth.uid() then raise exception 'Only the person given this task can complete it.'; end if;
  if v_task.done then return; end if;
  update tasks set done = true, completed_at = now() where id = p_task;
  select giver_id into v_giver from task_givers where task_id = p_task;
  select coalesce(display_name, username::text) into v_name from profiles where id = auth.uid();
  if v_giver is not null then
    insert into notifications (user_id, room_id, kind, body)
      values (v_giver, v_task.room_id, 'task_done', v_name || ' finished your task: “' || v_task.title || '”.');
  end if;
end $$;

create function set_display_name(p_display text) returns void
language plpgsql security definer set search_path = public as $$
begin
  p_display := btrim(p_display);
  if char_length(p_display) < 1 or char_length(p_display) > 30 then raise exception 'Display names need 1 to 30 characters.'; end if;
  update profiles set display_name = p_display where id = auth.uid();
end $$;

-- ---------- live updates ----------
alter publication supabase_realtime add table messages, tasks, notifications;
