-- One-time upgrade: adds display names. Paste into Supabase -> SQL Editor -> Run.
alter table profiles add column if not exists display_name text;
-- Existing users keep display_name empty on purpose: the app asks them for one on their next visit.
alter table profiles drop constraint if exists display_name_len;
alter table profiles add constraint display_name_len check (char_length(btrim(display_name)) between 1 and 30);

drop function if exists claim_username(text);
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

create or replace function complete_task(p_task uuid) returns void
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

create or replace function set_display_name(p_display text) returns void
language plpgsql security definer set search_path = public as $$
begin
  p_display := btrim(p_display);
  if char_length(p_display) < 1 or char_length(p_display) > 30 then raise exception 'Display names need 1 to 30 characters.'; end if;
  update profiles set display_name = p_display where id = auth.uid();
end $$;
