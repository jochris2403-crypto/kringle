-- Optional hardening: removes the ability to leave a room even through the API.
drop function if exists leave_room(uuid);
