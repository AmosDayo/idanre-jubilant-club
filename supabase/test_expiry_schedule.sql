create extension if not exists pg_cron;
select cron.schedule('club-test-expiry','*/15 * * * *','select club_ops.run_test_expiry();');