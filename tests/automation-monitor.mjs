import assert from "node:assert/strict";import {readFileSync} from "node:fs";const read=p=>readFileSync(p,"utf8");const cron=read("src/app/api/cron/event-reminders/route.ts"),sql=read("supabase/automation_monitor.sql");assert.match(cron,/authorization/);assert.match(cron,/club_automation_runs/);assert.match(cron,/club_daily_monitored/);assert.match(sql,/enable row level security/);assert.match(sql,/public.is_admin/);assert.match(sql,/grant execute.*service_role/);console.log("Automation monitor source contracts passed");
const retry = read("src/app/api/admin/automation/retry-billing/route.ts");
const retryMigration = read("supabase/migrations/20261221095258_automation_billing_retry_runs.sql");
assert.match(retry, /request.headers.get\("origin"\) !== request.nextUrl.origin/);
assert.match(retry, /await requireAdminAal2\(\)/);
assert.match(retry, /insert\(\{ job: "billing-retry", source: "manual" \}\)/);
assert.deepEqual([...retry.matchAll(/\.rpc\("([^"]+)"\)/g)].map(match => match[1]), ["club_daily_monitored"]);
assert.match(retryMigration, /'daily-club', 'billing-retry'/);
console.log("Billing retry gates, audit category, and billing-only scope passed");
