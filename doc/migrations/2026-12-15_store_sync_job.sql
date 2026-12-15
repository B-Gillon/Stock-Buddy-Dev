-- Scheduled syncs: a background job that runs each store's own sync schedule (Settings -> Scheduler -> Sync).
-- It checks every 5 minutes; each store's settings decide whether a full or incremental sync is due.
insert into public.scheduled_jobs (job_key, path, enabled, interval_minutes)
values ('store_sync', '/api/cron/store-sync', true, 5)
on conflict (job_key) do nothing;
