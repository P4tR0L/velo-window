-- Update and delete policies for saved routes.
-- The first migration's "update/delete arrive with S-05" note is now fulfilled.
-- A rider can change and remove only their own rows. anon has no policies.
-- with check on update stops a row from being reassigned to another user.
-- Existing check constraints and the unique index still guard updated rows.

create policy saved_routes_update_own
  on public.saved_routes
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy saved_routes_delete_own
  on public.saved_routes
  for delete
  to authenticated
  using (user_id = (select auth.uid()));
