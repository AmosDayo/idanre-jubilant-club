alter table public.club_automation_runs
  drop constraint club_automation_runs_job_check,
  add constraint club_automation_runs_job_check
    check (job in ('daily-club', 'billing-retry'));
