-- One-time upgrade: lets a notification open the exact task. Paste into Supabase -> SQL Editor -> Run.
alter table notifications add column if not exists task_id uuid references tasks(id) on delete cascade;

create or replace function create_task(p_room uuid, p_receiver uuid, p_title text) returns uuid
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
  insert into notifications (user_id, room_id, task_id, kind, body)
    values (p_receiver, p_room, v_id, 'new_task', 'A secret giver sent you: “' || p_title || '”.');
  return v_id;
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
    insert into notifications (user_id, room_id, task_id, kind, body)
      values (v_giver, v_task.room_id, p_task, 'task_done', v_name || ' finished your task: “' || v_task.title || '”.');
  end if;
end $$;

-- Best-effort link for notifications created before this upgrade.
update notifications n set task_id = t.id
from tasks t
where n.task_id is null and n.room_id = t.room_id
  and ((n.kind = 'new_task' and t.receiver_id = n.user_id and n.body like '%“' || t.title || '”%')
    or (n.kind = 'task_done' and exists (select 1 from task_givers g where g.task_id = t.id and g.giver_id = n.user_id) and n.body like '%“' || t.title || '”%'));
