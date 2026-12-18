import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const db=new PGlite(),one=crypto.randomUUID(),two=crypto.randomUUID();
try{
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
await db.query("insert into auth.users values($1),($2)",[one,two]);
await db.exec(readFileSync("supabase/member_accessibility_preferences.sql","utf8"));
await db.exec("set role authenticated;set app.uid='"+one+"';");
await db.query("insert into public.member_accessibility_preferences(member,preferences) values($1,$2)",[one,JSON.stringify({size:"extra"})]);
await assert.rejects(db.query("insert into public.member_accessibility_preferences(member,preferences) values($1,'{}')",[two]),/row-level security/);
await db.exec("set app.uid='"+two+"';");
assert.equal((await db.query("select * from public.member_accessibility_preferences")).rows.length,0);
assert.equal((await db.query("update public.member_accessibility_preferences set preferences='{}' where member=$1",[one])).affectedRows,0);
await db.exec("reset role;set role anon;");
await assert.rejects(db.query("select * from public.member_accessibility_preferences"),/permission denied/);
console.log("Accessibility account sync: migration, owner-only read/write and anonymous denial passed");
}finally{await db.close();}
