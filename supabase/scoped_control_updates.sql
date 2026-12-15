-- Upgrade existing databases after operations.sql. Keep deployed function
-- attributes, grants, audit checks and any unrelated later changes intact.
do $migration$
declare
 fn regprocedure;
 old_def text;
 new_def text;
 assignment text;
begin
 foreach fn in array array['club_ops.finance_post(jsonb,uuid)'::regprocedure,
    'public.club_action(jsonb)'::regprocedure,'public.club_daily()'::regprocedure] loop
   old_def := pg_get_functiondef(fn);
   new_def := old_def;
   foreach assignment in array array['secretary=m','closed=d','revision=revision+1'] loop
     new_def := replace(new_def,'update public.finance_control set '||assignment||';',
       'update public.finance_control set '||assignment||' where singleton is true;');
   end loop;
   if new_def ~* 'update\s+public\.finance_control\s+set[^;]+;' and
      regexp_replace(new_def,'update\s+public\.finance_control\s+set[^;]+where singleton is true(?:\s+and[^;]*)?;', '', 'gi')
        ~* 'update\s+public\.finance_control\s+set' then
     raise exception 'Unrecognized control update in %',fn;
   end if;
   if new_def <> old_def then execute new_def; end if;
 end loop;
end $migration$;
