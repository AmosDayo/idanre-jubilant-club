begin;

CREATE OR REPLACE FUNCTION club_ops.notify_finance_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e public.finance_events%rowtype; recipient uuid; label text; amount numeric; message text;
begin
 e:=new;
 if new.kind='Reverse' then select * into e from public.finance_events where seq=new.target; end if;
 recipient:=e.member;
 if recipient is null or new.kind not in ('Dues','Levy','Payment','Refund','Reverse') then return new; end if;
 -- The ledger retains former members' entries. A deleted profile has no inbox.
 perform 1 from public.profiles where id=recipient for key share;
 if not found then return new; end if;
 label:=case new.kind when 'Dues' then 'New dues charged' when 'Levy' then 'New levy charged' when 'Payment' then 'Payment recorded' when 'Refund' then 'Refund completed' else 'Financial transaction reversed' end;
 amount:=e.amount;
 message:='₦'||to_char(amount,'FM999,999,999,999,990.00')||case new.kind when 'Dues' then ' has been charged as dues.' when 'Levy' then ' has been charged as a levy.' when 'Payment' then ' has been posted to your statement.' when 'Refund' then ' has been recorded as a refund.' else ' from the original transaction has been reversed.' end||case when e.period is not null then ' Billing period: '||to_char(e.period,'Mon YYYY')||'.' else '' end||' Ledger reference: IJC-'||new.seq||'.';
 insert into public.notifications(user_id,type,related_id,title,body,href) values(recipient,'announcement',md5('finance-ledger-'||new.seq::text)::uuid,label,message,case when new.kind in ('Dues','Levy') then '/dashboard/payments?obligation='||new.seq::text||'#submit-payment' else '/dashboard/ledger' end) on conflict do nothing;
 return new;
end $function$;

commit;
