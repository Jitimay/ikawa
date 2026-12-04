-- Run in the SQL editor as a project owner after creating staff in Auth.
-- Default station is fictional. Use sample data only for the hackathon.
insert into public.ikawa_stations (id, data) values (
  'kibira-hills', '{"name":"Kibira Hills · Burundi","sample":true,"receipts":{},"lots":{},"requests":{}}'
) on conflict do nothing;

-- Replace the UUID placeholders with the corresponding Supabase Auth user IDs.
-- insert into public.ikawa_staff (user_id, station, role, display_name) values
--   ('CLERK_AUTH_USER_UUID', 'kibira-hills', 'clerk', 'Jean N.'),
--   ('MANAGER_AUTH_USER_UUID', 'kibira-hills', 'manager', 'Claudine N.');
